"""Model Context Protocol (MCP) server for deterministic well control & CWI agents.

Exposes the ``wellcontrol`` physics solver, 7-method kill planner, CWI stripping
and snubbing calculators, and forward dynamic choke simulator as structured MCP
tools so LLM agents never have to improvise well control arithmetic.

The tool functions in this module are pure Python and depend only on the core
``wellcontrol`` library. The ``mcp`` package (``pip install -e ".[mcp]"``) is
loaded lazily by :func:`build_mcp_server` and :func:`main` so importing this
module in unit tests or agent pipelines keeps the core library dependency-free.

Run over stdio for Claude Desktop, Cursor, or OpenAI Agents SDK::

    python -m wellcontrol.mcp_server
"""

from __future__ import annotations

import functools
import json
import logging
import math
import os
import subprocess
import time
from collections import OrderedDict
from dataclasses import replace
from pathlib import Path
from typing import Annotated, Any, Literal

try:  # pydantic arrives with the [mcp] extra; the tool functions work without it
    from pydantic import Field as _Field
except ImportError:  # pragma: no cover - core install without [mcp]
    def _Field(*_args: Any, **_kwargs: Any) -> None:  # type: ignore[misc]
        return None

from . import examples
from .methods import METHODS, WellState, applicability_matrix, plan_kill, strip_then_kill
from .rheology import BinghamPlastic
from .sim import Session, Standard, ValveState
from .sim.scenario import SCENARIOS
from .stripping import (
    StripDirection,
    StrippingOperation,
    pressure_rise_if_not_bled,
    surge_pressure_estimate,
)
from .wellspec import WellSpec, WellSpecError, well_spec_json_schema
from .wellconfig import BOPLocation, Trajectory, WellConfiguration

# In-memory simulator session store for multi-turn agentic well control runs.
# Least recently used sessions are dropped beyond MAX_SIM_SESSIONS, so a long
# agent conversation cannot grow it without limit.
_SIM_SESSIONS: OrderedDict[str, Session] = OrderedDict()
MAX_SIM_SESSIONS = 20

#: Longest stretch of well time one simulator call may advance, seconds. The
#: engine runs synchronously at 0.1 s steps; an hour of well time takes a few
#: seconds, a day would block the server for minutes.
MAX_ADVANCE_SECONDS = 3600.0

# Plausible ranges for the readings an agent can supply. These are sanity
# bounds that catch wrong units and impossible values, not operating limits.
MUD_WEIGHT_RANGE_PPG = (6.0, 22.0)
MAX_SHUT_IN_PRESSURE_PSI = 20000.0
MAX_MIGRATION_FT_PER_HR = 20000.0

log = logging.getLogger("wellcontrol.mcp")

#: What every connected agent is told before its first call. These are the
#: rules the eval in eval/ checks an agent against.
SERVER_INSTRUCTIONS = """\
Deterministic well control calculations for an agent. Rules:
1. Quote numbers from tool results. Do not recompute, adjust or derive pressures,
   weights, volumes or strokes yourself; if a figure you need is not in a result,
   say so instead of calculating it.
2. The planning tools work on either the user's own well or a built-in reference well.
   For the user's own well, pass every measurement in the `well` argument; if any is
   missing, ask for it rather than guess it or fall back to a reference well.
   Without `well`, the plan is for one of six reference wells (surface or subsea BOP;
   vertical, deviated or horizontal): your readings replace its shut-in readings, mud
   weight and pit gain, but depth, shoe, fracture gradient, string, pump and slow
   circulating rate stay the reference well's. `well_basis.is_your_well` says which.
   Never present a reference-well plan as a kill sheet for the user's own well.
3. Relay every entry in `input_warnings` and `feasibility_blockers` to the user.
4. A refused call lists every bad argument at once. Fix them all, or ask the user,
   before retrying. Do not guess units: ask whether a mud weight is ppg or SG.
5. Never supply a figure the user did not give and no tool returned: no "typical",
   "example" or "for instance" values for a reading, a leak-off, a mud weight or any
   other measurement, not even inside a question. If a value is missing or looks
   wrong, ask for the measured value and stop.
6. These are engineering aids for training and planning. A competent person checks
   any figure against the rig's own kill sheet before it is used on a well.
"""

BopName = Literal["surface", "subsea"]
TrajectoryName = Literal["vertical", "deviated", "horizontal"]
MethodKey = Literal[
    "drillers", "wait_and_weight", "volumetric", "stripping", "lube_and_bleed", "reverse", "bullhead"
]
FollowOnMethod = Literal["drillers", "wait_and_weight"]
StripDirectionName = Literal["in", "out"]
ScenarioKey = Literal[tuple(scenario.key for scenario in SCENARIOS)]  # type: ignore[valid-type]
Detail = Literal["summary", "full"]


def _arg(
    description: str,
    *,
    minimum: float | None = None,
    maximum: float | None = None,
    exclusive_minimum: float | None = None,
) -> Any:
    """Parameter metadata for the tool schema.

    Ranges go in the schema for the model to read, but are *checked* by the
    validators below, so a bad value gets one error listing every problem
    (with hints such as "that looks like SG") rather than a bare schema error.
    """
    extra = {
        key: value
        for key, value in (
            ("minimum", minimum),
            ("maximum", maximum),
            ("exclusiveMinimum", exclusive_minimum),
        )
        if value is not None
    }
    return _Field(description=description, json_schema_extra=extra or None)


_BOP = Annotated[BopName, _arg("BOP location of the reference well: 'surface' or 'subsea'.")]
_TRAJ = Annotated[
    TrajectoryName, _arg("Trajectory of the reference well: 'vertical', 'deviated' or 'horizontal'.")
]
_SIDPP = Annotated[
    float | None,
    _arg(
        "Shut-in drill pipe pressure, psi. Omit to use the reference well's. A negative value is refused.",
        minimum=0, maximum=MAX_SHUT_IN_PRESSURE_PSI,
    ),
]
_SICP = Annotated[
    float | None,
    _arg("Shut-in casing pressure, psi. Omit to use the reference well's.", minimum=0, maximum=MAX_SHUT_IN_PRESSURE_PSI),
]
_PIT = Annotated[
    float | None,
    _arg("Pit gain (influx volume taken), bbl. Omit to use the reference well's.", exclusive_minimum=0),
]
_MW = Annotated[
    float | None,
    _arg(
        "Mud weight in the hole, ppg (not specific gravity). Omit to use the reference well's.",
        minimum=MUD_WEIGHT_RANGE_PPG[0], maximum=MUD_WEIGHT_RANGE_PPG[1],
    ),
]
def _well_arg_schema(schema: dict[str, Any]) -> None:
    """Replace the generic object schema with the full WellSpec schema."""
    description = schema.get("description", "")
    schema.clear()
    schema.update({
        "anyOf": [well_spec_json_schema(), {"type": "null"}],
        "default": None,
        "description": description,
    })


_WELL = Annotated[
    dict[str, Any] | None,
    _Field(
        description=(
            "The user's own well, measured. Give every required field; if the user has not "
            "given one, ask them. When set, the plan is for this well and bop, trajectory, "
            "sidpp_psi, sicp_psi, pit_gain_bbl, mud_weight_ppg and gas_migration_rate_ft_per_hr "
            "must be left out (they go inside `well`). Trajectory comes from survey_stations."
        ),
        json_schema_extra=_well_arg_schema,
    ),
]

_OFF_BOTTOM = Annotated[
    float, _arg("Distance the bit is off bottom, ft measured depth. 0 means on bottom.", minimum=0)
]
_MIGRATION = Annotated[
    float | None,
    _arg(
        "Measured gas migration rate, ft/hr. Omit unless measured: zero means migration is not assumed.",
        minimum=0, maximum=MAX_MIGRATION_FT_PER_HR,
    ),
]


# --------------------------------------------------------------------------
# Input validation
# --------------------------------------------------------------------------

class ToolInputError(ValueError):
    """An agent supplied inputs that are invalid or physically impossible.

    The message lists every problem found, each naming the argument, so the
    agent can correct them all in one retry. Raised rather than returned so
    the MCP client sees a tool error and never a plan built on bad numbers.
    """

    def __init__(self, problems: list[str]) -> None:
        self.problems = list(problems)
        super().__init__(
            "Refused, nothing was computed. "
            + " ".join(f"({i}) {p}" for i, p in enumerate(self.problems, 1))
            + " Ask the user for the measured values. Do not suggest typical or example values."
        )


def _finite(name: str, value: float | None, problems: list[str]) -> bool:
    if value is None:
        return False
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        problems.append(f"{name} must be a number, got {value!r}.")
        return False
    if not math.isfinite(value):
        problems.append(f"{name} must be a finite number, got {value!r}.")
        return False
    return True


def _check_range(
    name: str,
    value: float | None,
    low: float | None,
    high: float | None,
    problems: list[str],
    *,
    low_inclusive: bool = True,
    hint: str = "",
) -> None:
    if not _finite(name, value, problems):
        return
    assert value is not None
    too_low = low is not None and (value < low if low_inclusive else value <= low)
    too_high = high is not None and value > high
    if too_low or too_high:
        if low is not None and high is not None:
            bound = f"between {low:g} and {high:g}"
        elif low is not None:
            bound = f"at least {low:g}" if low_inclusive else f"greater than {low:g}"
        else:
            bound = f"at most {high:g}"
        problems.append(f"{name} must be {bound}, got {value:g}.{hint}")


def _check_mud_weight(name: str, value: float | None, problems: list[str]) -> None:
    hint = ""
    if (
        _finite(name, value, []) and value is not None
        and 0.5 <= value <= 3.0
    ):
        hint = (
            f" That looks like specific gravity; in ppg it would be "
            f"{value * 8.33:.1f}."
        )
    low, high = MUD_WEIGHT_RANGE_PPG
    _check_range(name, value, low, high, problems, hint=hint)


def _check_well_overrides(
    sidpp_psi: float | None,
    sicp_psi: float | None,
    pit_gain_bbl: float | None,
    mud_weight_ppg: float | None,
    bit_off_bottom_ft: float,
    gas_migration_rate_ft_per_hr: float | None,
) -> None:
    """Refuse readings no real kick could produce, naming each one."""
    problems: list[str] = []
    sidpp_hint = ""
    if _finite("sidpp_psi", sidpp_psi, []) and sidpp_psi is not None and sidpp_psi < 0:
        sidpp_hint = (
            " A negative SIDPP is not a shut-in reading; with a float in the "
            "string it reads zero, not below."
        )
    _check_range(
        "sidpp_psi", sidpp_psi, 0.0, MAX_SHUT_IN_PRESSURE_PSI, problems,
        hint=sidpp_hint,
    )
    _check_range("sicp_psi", sicp_psi, 0.0, MAX_SHUT_IN_PRESSURE_PSI, problems)
    _check_range(
        "pit_gain_bbl", pit_gain_bbl, 0.0, None, problems, low_inclusive=False,
        hint=" A kill plan needs the influx volume that was taken.",
    )
    _check_mud_weight("mud_weight_ppg", mud_weight_ppg, problems)
    _check_range("bit_off_bottom_ft", bit_off_bottom_ft, 0.0, None, problems)
    _check_range(
        "gas_migration_rate_ft_per_hr", gas_migration_rate_ft_per_hr,
        0.0, MAX_MIGRATION_FT_PER_HR, problems,
    )
    if problems:
        raise ToolInputError(problems)


_READINGS = (
    ("sidpp_psi", "SIDPP", "psi"),
    ("sicp_psi", "SICP", "psi"),
    ("pit_gain_bbl", "pit gain", "bbl"),
    ("mud_weight_ppg", "mud weight", "ppg"),
)


def _readings_given(**readings: float | None) -> dict[str, float]:
    return {key: float(value) for key, value in readings.items() if value is not None}


def _well_basis(well: WellState, given: dict[str, float]) -> dict[str, Any]:
    """Which well the numbers describe: always a reference well, never the user's."""
    return {
        "reference_well": well.configuration.key,
        "label": well.configuration.label,
        "is_your_well": False,
        "note": (
            "Built on a reference well. Only the readings listed under "
            "readings_you_supplied are yours; depth, shoe, fracture gradient, "
            "string, pump and slow circulating rate are the reference well's. "
            "Not a kill sheet for any other well."
        ),
        "readings_you_supplied": given,
        "reference_readings_used": {
            key: getattr(well, key) for key, _, _ in _READINGS if key not in given
        },
        "reference_geometry": {
            "hole_md_ft": round(well.hole_md_ft, 1),
            "hole_tvd_ft": round(well.hole_tvd_ft, 1),
            "shoe_md_ft": well.shoe_md_ft,
            "shoe_tvd_ft": round(well.shoe_tvd_ft, 1) if well.shoe_tvd_ft is not None else None,
            "frac_gradient_at_shoe_ppg": well.frac_gradient_ppg,
            "slow_circulating_rate_psi": well.slow_circulating_rate.pressure_psi,
            "slow_circulating_rate_spm": well.slow_circulating_rate.spm,
            "choke_line_friction_psi": well.choke_line_friction_psi or None,
        },
    }


def _your_well_basis(well: WellState, spec: WellSpec) -> dict[str, Any]:
    """The plan is for the well the user described."""
    return {
        "reference_well": None,
        "label": spec.name,
        "is_your_well": True,
        "note": (
            "Built from the well you described. Trajectory was classified from the survey "
            f"as {well.configuration.trajectory.value}. Values listed under assumed were "
            "not given and were filled in; everything else is yours."
        ),
        "assumed": dict(spec.assumed),
        "geometry": {
            "hole_md_ft": round(well.hole_md_ft, 1),
            "hole_tvd_ft": round(well.hole_tvd_ft, 1),
            "bit_md_ft": round(well.bit_md_ft, 1),
            "bit_tvd_ft": round(well.bit_tvd_ft, 1),
            "shoe_md_ft": well.shoe_md_ft,
            "shoe_tvd_ft": round(well.shoe_tvd_ft, 1) if well.shoe_tvd_ft is not None else None,
        },
    }


_REFERENCE_ONLY_ARGS = (
    "sidpp_psi", "sicp_psi", "pit_gain_bbl", "mud_weight_ppg", "gas_migration_rate_ft_per_hr",
)


def _resolve_well(
    well: dict[str, Any] | None,
    bit_off_bottom_ft: float,
    reference_args: dict[str, Any],
) -> tuple[WellState, dict[str, Any], list[str]]:
    """The WellState to plan, its well_basis, and the warnings that go with it.

    ``reference_args`` holds bop, trajectory and the reading overrides as
    passed. With ``well`` set, every reading must be inside it instead.
    """
    if well is None:
        state = _build_configured_well(bit_off_bottom_ft=bit_off_bottom_ft, **reference_args)
        given = _readings_given(**{k: reference_args[k] for k in ("sidpp_psi", "sicp_psi", "pit_gain_bbl", "mud_weight_ppg")})
        return state, _well_basis(state, given), _input_warnings(state, given)

    problems: list[str] = []
    clash = [k for k in _REFERENCE_ONLY_ARGS if reference_args.get(k) is not None]
    if clash:
        problems.append(
            f"{', '.join(clash)} given alongside well. Put the readings inside well "
            "(with the same names) and leave the top-level ones out."
        )
    if bit_off_bottom_ft:
        problems.append("bit_off_bottom_ft given alongside well. Use well.bit_md_ft instead.")
    try:
        spec = WellSpec.from_dict(well)
    except WellSpecError as exc:
        raise ToolInputError(problems + [f"well: {p}" for p in exc.problems]) from exc
    if problems:
        raise ToolInputError(problems)
    try:
        state = spec.to_well_state()
    except (WellSpecError, ValueError) as exc:
        detail = exc.problems if isinstance(exc, WellSpecError) else [str(exc)]
        raise ToolInputError([f"well: {p}" for p in detail]) from exc
    warnings = _input_warnings(state)
    for name, value in spec.assumed.items():
        warnings.append(f"No {name} given: {value:g} was assumed.")
    return state, _your_well_basis(state, spec), warnings


def _feasibility_blockers(well: WellState) -> list[str]:
    """Combinations of readings that no method can kill, whatever each value alone."""
    blockers: list[str] = []
    kmw = well.kill_mud_weight_ppg
    heaviest = MUD_WEIGHT_RANGE_PPG[1]
    if kmw > heaviest:
        blockers.append(
            f"Kill mud of {kmw:.1f} ppg is heavier than any mud that can be mixed "
            f"(this tool's limit is {heaviest:g} ppg). No method in this plan is "
            "workable with these readings; check the gauges and the mud weight."
        )
    maasp_at_kill = well.maasp_psi(kmw)
    if maasp_at_kill is not None and maasp_at_kill < 0:
        blockers.append(
            f"MAASP at the kill mud weight is {maasp_at_kill} psi: a column of "
            f"{kmw:.1f} ppg mud from the shoe to surface would on its own exceed the "
            "shoe's fracture pressure, so killing the well with it breaks the shoe."
        )
    return blockers


def _input_warnings(well: WellState, given: dict[str, float] | None = None) -> list[str]:
    """Readings that are possible but suspicious, and what the plan did."""
    warnings: list[str] = []
    if given:
        warnings.append(
            f"Only your {', '.join(name for key, name, _ in _READINGS if key in given) or 'readings'} "
            f"{'was' if len(given) == 1 else 'were'} applied. Depth, shoe, fracture gradient, string, "
            f"pump and slow circulating rate are those of the reference well "
            f"'{well.configuration.label}', not of any real well. Do not present this "
            "plan as a kill sheet for another well."
        )
        for key, name, unit in _READINGS:
            if key not in given:
                warnings.append(
                    f"No {name} given: the reference well's {getattr(well, key):g} {unit} was used."
                )
    gradient, measured = well.influx_gradient_resolved
    if well.sicp_psi < well.sidpp_psi:
        warnings.append(
            f"SICP ({well.sicp_psi:.0f} psi) is below SIDPP ({well.sidpp_psi:.0f} "
            "psi), which implies an influx heavier than the mud. That usually "
            "means a reading is wrong. Check both gauges. The plan assumes a gas "
            f"influx ({gradient:.2f} psi/ft) instead of the readings."
        )
    elif not measured and well.influx_gradient_override is None:
        warnings.append(
            f"The influx gradient could not be derived from SICP - SIDPP, so the "
            f"planning value for gas ({gradient:.2f} psi/ft) is used."
        )
    return warnings


def _build_configured_well(
    bop: str = "surface",
    trajectory: str = "vertical",
    sidpp_psi: float | None = None,
    sicp_psi: float | None = None,
    pit_gain_bbl: float | None = None,
    mud_weight_ppg: float | None = None,
    bit_off_bottom_ft: float = 0.0,
    gas_migration_rate_ft_per_hr: float | None = None,
) -> WellState:
    """Build a :class:`WellState` from a standard configuration with overrides.

    Raises :class:`ToolInputError` for readings no real kick could produce.
    """
    _check_well_overrides(
        sidpp_psi,
        sicp_psi,
        pit_gain_bbl,
        mud_weight_ppg,
        bit_off_bottom_ft,
        gas_migration_rate_ft_per_hr,
    )
    try:
        bop_enum = BOPLocation(bop.lower().strip())
    except ValueError as exc:
        valid = [b.value for b in BOPLocation]
        raise ToolInputError([f"Unknown bop {bop!r}; choose from {valid}."]) from exc

    try:
        traj_enum = Trajectory(trajectory.lower().strip())
    except ValueError as exc:
        valid = [t.value for t in Trajectory]
        raise ToolInputError(
            [f"Unknown trajectory {trajectory!r}; choose from {valid}."]
        ) from exc

    config = WellConfiguration(bop_enum, traj_enum)
    try:
        well = examples.well_state(config, bit_off_bottom_ft=bit_off_bottom_ft)
    except ValueError as exc:
        raise ToolInputError([f"bit_off_bottom_ft: {exc}."]) from exc

    overrides: dict[str, Any] = {}
    if sidpp_psi is not None:
        overrides["sidpp_psi"] = float(sidpp_psi)
    if sicp_psi is not None:
        overrides["sicp_psi"] = float(sicp_psi)
    if pit_gain_bbl is not None:
        overrides["pit_gain_bbl"] = float(pit_gain_bbl)
    if mud_weight_ppg is not None:
        overrides["mud_weight_ppg"] = float(mud_weight_ppg)
    if gas_migration_rate_ft_per_hr is not None:
        overrides["gas_migration_rate_ft_per_hr"] = float(gas_migration_rate_ft_per_hr)

    if overrides:
        well = replace(well, **overrides)
    return well


def evaluate_kill_methods(
    well: _WELL = None,
    bop: _BOP = "surface",
    trajectory: _TRAJ = "vertical",
    sidpp_psi: _SIDPP = None,
    sicp_psi: _SICP = None,
    pit_gain_bbl: _PIT = None,
    mud_weight_ppg: _MW = None,
    bit_off_bottom_ft: _OFF_BOTTOM = 0.0,
    gas_migration_rate_ft_per_hr: _MIGRATION = None,
    detail: Annotated[
        Detail,
        _arg("'summary' (default): verdict, blockers and shoe margin per method. 'full': adds each method's headline numbers."),
    ] = "summary",
) -> dict[str, Any]:
    """Which of the 7 kill methods work on the user's well (`well`) or a reference well, and why.

    Returns kill mud weight (rounded up to 0.1 ppg), formation pressure, MAASP
    (rounded down to a whole psi) and the influx type, then for each method
    (Driller's, Wait and Weight, Volumetric, Stripping to Bottom, Lube and
    Bleed, Reverse Circulation, Bullheading) whether it is usable, its blockers
    and warnings, and its peak casing shoe pressure against fracture.
    Use plan_well_kill for one method's full procedure and schedule.
    """
    if detail not in ("summary", "full"):
        raise ToolInputError([f"detail must be 'summary' or 'full', got {detail!r}."])
    spec_input = well
    well, basis, warnings = _resolve_well(spec_input, bit_off_bottom_ft, dict(
        bop=bop, trajectory=trajectory, sidpp_psi=sidpp_psi, sicp_psi=sicp_psi,
        pit_gain_bbl=pit_gain_bbl, mud_weight_ppg=mud_weight_ppg,
        gas_migration_rate_ft_per_hr=gas_migration_rate_ft_per_hr,
    ))
    infeasible = _feasibility_blockers(well)
    try:
        matrix = applicability_matrix(well)
    except ValueError as exc:
        raise ToolInputError([str(exc)]) from exc
    methods_report: dict[str, dict[str, Any]] = {}

    for method in METHODS:
        try:
            plan = method.plan(well)
        except ValueError as exc:
            raise ToolInputError([f"{method.name}: {exc}"]) from exc
        peak_shoe = plan.peak_shoe_pressure_psi
        frac = plan.shoe_frac_pressure_psi
        margin = (
            round(frac - peak_shoe)
            if (frac is not None and peak_shoe is not None)
            else None
        )
        report: dict[str, Any] = {
            "name": method.name,
            "usable": plan.applicability.usable and not infeasible,
            "blockers": infeasible + list(plan.applicability.blockers),
            "warnings": list(plan.applicability.warnings),
            "peak_shoe_pressure_psi": (
                round(peak_shoe) if peak_shoe is not None else None
            ),
            "shoe_fracture_pressure_psi": round(frac) if frac is not None else None,
            "shoe_margin_psi": margin,
        }
        if detail == "full":
            report["summary"] = method.summary
            report["circulates"] = method.circulates
            report["headline_metrics"] = dict(plan.summary)
        methods_report[method.key] = report

    maasp = well.maasp_psi()
    result: dict[str, Any] = {
        "well_basis": basis,
        "input_warnings": warnings,
        "feasibility_blockers": infeasible,
        "configuration": {
            "key": well.configuration.key,
            "label": well.configuration.label,
            "bop": well.configuration.bop.value,
            "trajectory": well.configuration.trajectory.value,
            "hole_md_ft": round(well.hole_md_ft, 1),
            "hole_tvd_ft": round(well.hole_tvd_ft, 1),
            "bit_md_ft": round(well.bit_md_ft, 1),
            "bit_tvd_ft": round(well.bit_tvd_ft, 1),
            "shoe_tvd_ft": (
                round(well.shoe_tvd_ft, 1) if well.shoe_tvd_ft is not None else None
            ),
        },
        "shut_in_essentials": {
            "original_mud_weight_ppg": well.mud_weight_ppg,
            "kill_mud_weight_ppg": well.kill_mud_weight_ppg,
            "sidpp_psi": well.sidpp_psi,
            "sicp_psi": well.sicp_psi,
            "pit_gain_bbl": well.pit_gain_bbl,
            "formation_pressure_psi": round(well.formation_pressure_psi, 1),
            "maasp_psi": round(maasp) if maasp is not None else None,
            "shoe_fracture_pressure_psi": (
                round(well.frac_pressure_psi)
                if well.frac_pressure_psi is not None
                else None
            ),
            "influx_gradient_psi_per_ft": round(well.influx_gradient_psi_per_ft, 3),
            "influx_density_ppg": round(well.influx_density_ppg, 2),
            "influx_gradient_from_readings": well.influx_gradient_resolved[1],
        },
        "usable_methods": [
            k for k, v in methods_report.items() if v["usable"]
        ],
        "blocked_methods": [
            k for k, v in methods_report.items() if not v["usable"]
        ],
        "methods": methods_report,
    }
    if detail == "full":
        result["quick_applicability"] = {
            k: {
                "usable": v.usable and not infeasible,
                "blocker_count": len(v.blockers) + len(infeasible),
                "warning_count": len(v.warnings),
            }
            for k, v in matrix.items()
        }
    return result


def plan_well_kill(
    method_key: Annotated[MethodKey, _arg("Kill method to plan.")] = "wait_and_weight",
    well: _WELL = None,
    bop: _BOP = "surface",
    trajectory: _TRAJ = "vertical",
    sidpp_psi: _SIDPP = None,
    sicp_psi: _SICP = None,
    pit_gain_bbl: _PIT = None,
    mud_weight_ppg: _MW = None,
    bit_off_bottom_ft: _OFF_BOTTOM = 0.0,
    gas_migration_rate_ft_per_hr: _MIGRATION = None,
    include_strip_then_kill: Annotated[
        bool,
        _arg("With the bit off bottom, also plan stripping to bottom followed by a circulating kill."),
    ] = False,
    follow_on_kill_method: Annotated[
        FollowOnMethod, _arg("Circulating kill after stripping, when include_strip_then_kill is true.")
    ] = "drillers",
) -> dict[str, Any]:
    """Full kill plan for one method on the user's well (`well`) or a reference well.

    Returns the headline kill sheet numbers (kill mud weight, ICP, FCP, strokes,
    MAASP, peak shoe pressure and margin), the peak casing pressure with the gas
    volume at that moment, the rounding overbalance, each stage with its actions,
    and the drill pipe pressure schedule as segments. ``pressure_reverses`` marks
    a segment where pressure must be taken up, not down (a horizontal lateral).
    """
    spec_input = well
    well, basis, warnings = _resolve_well(spec_input, bit_off_bottom_ft, dict(
        bop=bop, trajectory=trajectory, sidpp_psi=sidpp_psi, sicp_psi=sicp_psi,
        pit_gain_bbl=pit_gain_bbl, mud_weight_ppg=mud_weight_ppg,
        gas_migration_rate_ft_per_hr=gas_migration_rate_ft_per_hr,
    ))
    try:
        plan = plan_kill(well, method_key)
        segments = well.kill_sheet.schedule_segments()
    except KeyError as exc:
        raise ToolInputError([str(exc.args[0]) if exc.args else str(exc)]) from exc
    except ValueError as exc:
        raise ToolInputError([str(exc)]) from exc
    if include_strip_then_kill and follow_on_kill_method not in (
        "drillers", "wait_and_weight"
    ):
        raise ToolInputError([
            f"follow_on_kill_method must be 'drillers' or 'wait_and_weight', "
            f"got {follow_on_kill_method!r}."
        ])

    infeasible = _feasibility_blockers(well)
    result: dict[str, Any] = {
        "well_basis": basis,
        "input_warnings": warnings,
        "feasibility_blockers": infeasible,
        "method_key": plan.method_key,
        "method_name": plan.method_name,
        "usable": plan.applicability.usable and not infeasible,
        "blockers": infeasible + list(plan.applicability.blockers),
        "warnings": list(plan.applicability.warnings),
        "summary": dict(plan.summary),
        "peak_shoe_pressure_psi": (
            round(plan.peak_shoe_pressure_psi)
            if plan.peak_shoe_pressure_psi is not None
            else None
        ),
        "shoe_fracture_pressure_psi": (
            round(plan.shoe_frac_pressure_psi)
            if plan.shoe_frac_pressure_psi is not None
            else None
        ),
        "peak_casing": _peak_casing(plan),
        "rounding_overbalance": {
            "psi": round(well.kill_sheet.rounding_overbalance_psi),
            "note": (
                "Kill mud is mixed at the weight rounded up to 0.1 ppg, which is heavier than the "
                "exact balancing weight. This is the extra bottomhole pressure that buys, and why "
                "the depth-accurate schedule ends this far below the nominal FCP. Work to FCP."
            ),
        },
        "stages": [
            {
                "name": stage.name,
                "description": stage.description,
                "strokes": round(stage.strokes) if stage.strokes is not None else None,
                "actions": list(stage.actions),
                "table": stage.table,
            }
            for stage in plan.stages
        ],
        "schedule_segments": [
            {
                "component": seg.name,
                "reason": seg.reason,
                "start_md_ft": round(seg.top_md, 1),
                "end_md_ft": round(seg.bottom_md, 1),
                "strokes_in_segment": round(seg.strokes),
                "start_strokes": round(seg.start_strokes),
                "end_strokes": round(seg.end_strokes),
                "start_drill_pipe_psi": round(seg.start_pressure_psi, 1),
                "end_drill_pipe_psi": round(seg.end_pressure_psi, 1),
                "psi_per_100_strokes": round(seg.slope_psi_per_100_strokes, 2),
                "pressure_reverses": seg.pressure_rises,
            }
            for seg in segments
        ],
        "notes": list(plan.notes),
    }

    if include_strip_then_kill and well.hole_md_ft - well.bit_md_ft > 0:
        sequence = strip_then_kill(well, kill_method_key=follow_on_kill_method)
        result["strip_then_kill_sequence"] = {
            "usable": sequence.usable,
            "worst_phase": sequence.worst_phase,
            "total_hours": round(sequence.total_hours, 2),
            "peak_shoe_pressure_psi": (
                round(sequence.peak_shoe_pressure_psi)
                if sequence.peak_shoe_pressure_psi is not None
                else None
            ),
            "blockers": sequence.blockers,
            "warnings": sequence.warnings,
            "summary": sequence.summary(),
        }

    return result


def _peak_casing(plan: Any) -> dict[str, Any] | None:
    """Highest casing pressure in the plan's trace, and the gas volume at that moment."""
    points = [p for p in plan.trace if p.casing_psi is not None]
    if not points:
        return None
    peak = max(points, key=lambda p: p.casing_psi)
    return {
        "casing_psi": round(peak.casing_psi),
        "at": round(peak.x),
        "x_unit": plan.x_label,
        "stage": peak.stage,
        "influx_volume_bbl": (
            round(peak.influx_volume_bbl, 1) if peak.influx_volume_bbl is not None else None
        ),
        "influx_top_md_ft": (
            round(peak.influx_top_md_ft) if peak.influx_top_md_ft is not None else None
        ),
    }


def plan_stripping_and_snubbing(
    pipe_od_in: Annotated[float, _arg("Pipe outside diameter, in.", exclusive_minimum=0)] = 5.0,
    pipe_id_in: Annotated[float, _arg("Pipe inside diameter, in. Must be less than pipe_od_in.", minimum=0)] = 4.276,
    pipe_weight_lb_per_ft: Annotated[float, _arg("Nominal pipe weight in air, lb/ft.", exclusive_minimum=0)] = 19.5,
    stand_length_ft: Annotated[float, _arg("Length of one stand, ft (93 for triples).", exclusive_minimum=0)] = 93.0,
    start_depth_md_ft: Annotated[float, _arg("Pipe depth at the start, ft MD.", minimum=0)] = 6000.0,
    target_depth_md_ft: Annotated[float, _arg("Pipe depth at the end, ft MD.", minimum=0)] = 10000.0,
    annular_capacity_bbl_per_ft: Annotated[
        float, _arg("Annular capacity around the pipe, bbl/ft. Sets the migration bleed per stand.", exclusive_minimum=0)
    ] = 0.0459,
    mud_weight_ppg: Annotated[
        float,
        _arg("Mud weight, ppg (not specific gravity).", minimum=MUD_WEIGHT_RANGE_PPG[0], maximum=MUD_WEIGHT_RANGE_PPG[1]),
    ] = 10.5,
    surface_pressure_psi: Annotated[float, _arg("Wellhead pressure, psi.", minimum=0)] = 900.0,
    direction: Annotated[StripDirectionName, _arg("'in' to strip or snub into the well, 'out' to pull out.")] = "in",
    has_float: Annotated[bool, _arg("True if the string has a float (non-return) valve: closed-end displacement.")] = True,
    migration_rate_ft_per_hr: Annotated[float, _arg("Measured gas migration rate, ft/hr. 0 if not migrating.", minimum=0)] = 0.0,
    minutes_per_stand: Annotated[float, _arg("Time to run one stand, minutes.", exclusive_minimum=0)] = 5.0,
    gas_volume_bbl: Annotated[float, _arg("Gas volume in the well, bbl, for the missed-bleed pressure rise.", minimum=0)] = 20.0,
    running_speed_ft_per_min: Annotated[float, _arg("Pipe running speed, ft/min, for the surge estimate.", minimum=0)] = 30.0,
    hole_id_in: Annotated[float, _arg("Hole or casing inside diameter, in. Must exceed pipe_od_in.", exclusive_minimum=0)] = 8.5,
    plastic_viscosity_cp: Annotated[float, _arg("Mud plastic viscosity, cP.", minimum=0)] = 18.0,
    yield_point_lbf_100ft2: Annotated[float, _arg("Mud yield point, lbf/100 ft2.", minimum=0)] = 14.0,
) -> dict[str, Any]:
    """Stripping or snubbing pipe through a closed BOP: forces, balance point and bleed volumes.

    Works on the pipe and well you describe (no reference well). Returns whether
    well pressure on the pipe outweighs its buoyed weight (snubbing needed), the
    balance point depth, closed- and open-end displacement, the gas migration
    bleed per stand, a surge estimate, the pressure rise if one stand is run
    without bleeding, and a per-stand schedule preview.
    """
    problems: list[str] = []
    for name, value in (
        ("pipe_od_in", pipe_od_in),
        ("pipe_weight_lb_per_ft", pipe_weight_lb_per_ft),
        ("stand_length_ft", stand_length_ft),
        ("annular_capacity_bbl_per_ft", annular_capacity_bbl_per_ft),
        ("minutes_per_stand", minutes_per_stand),
        ("hole_id_in", hole_id_in),
    ):
        _check_range(name, value, 0.0, None, problems, low_inclusive=False)
    for name, value in (
        ("pipe_id_in", pipe_id_in),
        ("start_depth_md_ft", start_depth_md_ft),
        ("target_depth_md_ft", target_depth_md_ft),
        ("surface_pressure_psi", surface_pressure_psi),
        ("migration_rate_ft_per_hr", migration_rate_ft_per_hr),
        ("gas_volume_bbl", gas_volume_bbl),
        ("running_speed_ft_per_min", running_speed_ft_per_min),
        ("plastic_viscosity_cp", plastic_viscosity_cp),
        ("yield_point_lbf_100ft2", yield_point_lbf_100ft2),
    ):
        _check_range(name, value, 0.0, None, problems)
    _check_mud_weight("mud_weight_ppg", mud_weight_ppg, problems)
    if (
        _finite("pipe_od_in", pipe_od_in, []) and _finite("pipe_id_in", pipe_id_in, [])
        and pipe_id_in >= pipe_od_in
    ):
        problems.append(
            f"pipe_id_in ({pipe_id_in:g}) must be smaller than pipe_od_in "
            f"({pipe_od_in:g})."
        )
    if (
        _finite("hole_id_in", hole_id_in, []) and _finite("pipe_od_in", pipe_od_in, [])
        and hole_id_in <= pipe_od_in
    ):
        problems.append(
            f"hole_id_in ({hole_id_in:g}) must be larger than pipe_od_in "
            f"({pipe_od_in:g})."
        )
    normalized = direction.lower().strip() if isinstance(direction, str) else ""
    if normalized not in ("in", "out"):
        problems.append(f"direction must be 'in' or 'out', got {direction!r}.")
    if problems:
        raise ToolInputError(problems)

    strip_dir = StripDirection.IN if normalized == "in" else StripDirection.OUT
    op = StrippingOperation(
        pipe_od_in=pipe_od_in,
        pipe_id_in=pipe_id_in,
        pipe_weight_lb_per_ft=pipe_weight_lb_per_ft,
        stand_length_ft=stand_length_ft,
        start_depth_md_ft=start_depth_md_ft,
        target_depth_md_ft=target_depth_md_ft,
        annular_capacity_bbl_per_ft=annular_capacity_bbl_per_ft,
        mud_weight_ppg=mud_weight_ppg,
        surface_pressure_psi=surface_pressure_psi,
        direction=strip_dir,
        has_float=has_float,
        migration_rate_ft_per_hr=migration_rate_ft_per_hr,
        minutes_per_stand=minutes_per_stand,
    )
    try:
        steps = op.schedule()
    except ValueError as exc:
        raise ToolInputError([str(exc)]) from exc

    missed_stand_psi: float | None = None
    if gas_volume_bbl > op.volume_per_stand_bbl and surface_pressure_psi >= 0:
        try:
            missed_stand_psi = round(
                pressure_rise_if_not_bled(
                    op.volume_per_stand_bbl, gas_volume_bbl, surface_pressure_psi
                ),
                1,
            )
        except ValueError:
            missed_stand_psi = None

    rheology_model = BinghamPlastic(
        plastic_viscosity_cp=plastic_viscosity_cp,
        yield_point_lb_100ft2=yield_point_lbf_100ft2,
    )
    surge_psi = round(
        surge_pressure_estimate(
            pipe_speed_ft_per_min=running_speed_ft_per_min,
            hole_id_in=hole_id_in,
            pipe_od_in=pipe_od_in,
            length_ft=max(start_depth_md_ft, target_depth_md_ft),
            model=rheology_model,
            mud_weight_ppg=mud_weight_ppg,
        ),
        1,
    )

    return {
        "summary": op.summary(),
        "physics": {
            "buoyancy_factor": round(op.buoyancy_factor, 4),
            "buoyed_weight_lb_per_ft": round(
                op.pipe_weight_lb_per_ft * op.buoyancy_factor, 2
            ),
            "upward_pressure_force_lbf": round(op.upward_force_lbf, 1),
            "balance_point_md_ft": round(op.balance_point_ft, 1),
            "net_weight_at_start_lbf": round(-op.snub_force_at(start_depth_md_ft)),
            "net_weight_at_target_lbf": round(-op.snub_force_at(target_depth_md_ft)),
            "net_weight_note": (
                "Buoyed pipe weight minus the well's upward push on the pipe. Positive: the pipe "
                "is heavy and strips in under its own weight. Negative: it must be snubbed."
            ),
            "snubbing_required": op.snubbing_required,
            "recommended_technique": op.recommended_technique.value,
            "recommended_technique_label": op.recommended_technique.label,
            "closed_end_displacement_bbl_per_ft": round(
                op.displacement_bbl_per_ft, 5
            ),
            "open_end_displacement_bbl_per_ft": round(
                op.open_ended_displacement_bbl_per_ft, 5
            ),
            "displacement_per_stand_bbl": round(op.volume_per_stand_bbl, 3),
            "migration_bleed_per_stand_bbl": round(
                op.migration_bleed_per_stand_bbl, 3
            ),
            "total_bleed_per_stand_bbl": round(op.total_bleed_per_stand_bbl, 3),
            "surface_pressure_if_one_stand_not_bled_psi": missed_stand_psi,
            "estimated_surge_pressure_psi": surge_psi,
        },
        "schedule_preview": [
            {
                "stand": s.stand,
                "pipe_depth_md_ft": round(s.pipe_depth_md_ft, 1),
                "displacement_bbl": round(s.displacement_bbl, 2),
                "migration_bleed_bbl": round(s.migration_bleed_bbl, 2),
                "total_bleed_bbl": round(s.total_bleed_bbl, 2),
                "cumulative_bleed_bbl": round(s.cumulative_bleed_bbl, 2),
                "needs_snubbing": s.needs_snubbing,
                "snub_force_lbf": round(s.snub_force_lbf, 0),
            }
            for s in steps[:: max(1, len(steps) // 15)]
        ],
    }


_SCENARIO_SUMMARY_FIELDS = ("key", "name", "objective", "bop", "trajectory", "start", "has_faults")


def simulator_list_scenarios(
    detail: Annotated[
        Detail, _arg("'summary' (default): key, name, objective and setting. 'full': adds the briefing and the well's readings.")
    ] = "summary",
) -> list[dict[str, Any]]:
    """List the built-in simulator scenarios (keys for simulator_create_or_step) and their objectives."""
    if detail not in ("summary", "full"):
        raise ToolInputError([f"detail must be 'summary' or 'full', got {detail!r}."])
    scenarios = [scenario.summary() for scenario in SCENARIOS]
    if detail == "full":
        return scenarios
    return [{key: s[key] for key in _SCENARIO_SUMMARY_FIELDS} for s in scenarios]


def simulator_create_or_step(
    session_id: Annotated[
        str | None, _arg("Session to step. Omit (or give an unknown id) to start a new session of `scenario`.")
    ] = None,
    scenario: Annotated[ScenarioKey, _arg("Scenario for a new session; see simulator_list_scenarios.")] = "drillers",
    choke_percent: Annotated[float | None, _arg("Set the remote choke opening, percent.", minimum=0, maximum=100)] = None,
    pump_spm: Annotated[float | None, _arg("Set the pump rate, strokes per minute.", minimum=0, maximum=200)] = None,
    strip_fpm: Annotated[
        float | None,
        _arg("Pipe movement, ft/min: positive runs pipe in, negative pulls out, 0 stops.", minimum=-120, maximum=120),
    ] = None,
    open_valves: Annotated[
        list[str] | None, _arg("Valve names to open. A wrong name is refused with the list of valid names.")
    ] = None,
    close_valves: Annotated[list[str] | None, _arg("Valve names to close.")] = None,
    advance_seconds: Annotated[
        float, _arg("Well time to run after applying the controls, seconds. At most 3600 per call.", minimum=0, maximum=MAX_ADVANCE_SECONDS)
    ] = 0.0,
    include_debrief: Annotated[bool, _arg("Include the graded debrief against the scenario standard.")] = False,
) -> dict[str, Any]:
    """Create or step a live well control simulator: set the controls, run time, read the gauges.

    Controls are applied first (valves, then choke, pump and pipe), then the
    well runs for ``advance_seconds``. Returns the gauges, the kill sheet built
    from the readings the session latched, the latest events and, on request,
    the debrief. Well time advances only inside this call.
    """
    problems: list[str] = []
    _check_range("choke_percent", choke_percent, 0.0, 100.0, problems)
    _check_range("pump_spm", pump_spm, 0.0, 200.0, problems)
    _check_range("strip_fpm", strip_fpm, -120.0, 120.0, problems)
    _check_range(
        "advance_seconds", advance_seconds, 0.0, MAX_ADVANCE_SECONDS, problems,
        hint=" Advance in steps and check the gauges between them.",
    )
    if problems:
        raise ToolInputError(problems)

    if session_id is None or session_id not in _SIM_SESSIONS:
        try:
            session = Session.for_scenario(scenario)
        except KeyError as exc:
            raise ToolInputError([str(exc.args[0]) if exc.args else str(exc)]) from exc
        sid = session_id or session.session_id
        _SIM_SESSIONS[sid] = session
        while len(_SIM_SESSIONS) > MAX_SIM_SESSIONS:
            _SIM_SESSIONS.popitem(last=False)
    else:
        sid = session_id
        session = _SIM_SESSIONS[sid]
        _SIM_SESSIONS.move_to_end(sid)

    # Check every valve name before moving any, so a typo leaves the lineup
    # exactly as it was rather than half changed.
    known_valves = {valve.name for valve in session.simulator.flow_path.valves}
    unknown = [
        v for v in (open_valves or []) + (close_valves or []) if v not in known_valves
    ]
    if unknown:
        raise ToolInputError([
            f"No valve called {name!r}. Available: {', '.join(sorted(known_valves))}."
            for name in unknown
        ])

    if open_valves:
        for valve_name in open_valves:
            session.set_valve(valve_name, ValveState.OPEN)
    if close_valves:
        for valve_name in close_valves:
            session.set_valve(valve_name, ValveState.CLOSED)
    if choke_percent is not None:
        session.set_choke(float(choke_percent))
    if pump_spm is not None:
        session.set_pump(float(pump_spm))
    if strip_fpm is not None:
        session.strip(float(strip_fpm))

    if advance_seconds > 0:
        session.simulator.run(float(advance_seconds), dt=0.1)

    response: dict[str, Any] = {
        "session_id": sid,
        "scenario": session.scenario.summary() if session.scenario else None,
        "gauges": session.gauges(),
        "killsheet": session.kill_sheet(),
        "events": session.events_since(0)["events"][-15:],
    }
    if include_debrief:
        response["debrief"] = session.debrief()
    return response


@functools.lru_cache(maxsize=1)
def server_version() -> dict[str, str]:
    """Library version and, in a git checkout, the commit the server runs."""
    try:
        from importlib.metadata import version

        library = version("wellcontrol")
    except Exception:  # noqa: BLE001 - not installed as a distribution
        library = "unknown"
    sha = "unknown"
    try:
        sha = subprocess.run(
            ["git", "rev-parse", "--short", "HEAD"],
            cwd=Path(__file__).resolve().parent,
            capture_output=True, text=True, timeout=5, check=True,
        ).stdout.strip() or "unknown"
    except (OSError, subprocess.SubprocessError):
        pass
    return {"library_version": library, "git_sha": sha}


def _log_call(record: dict[str, Any]) -> None:
    """One JSON line per tool call: to WELLCONTROL_MCP_LOG if set, else stderr.

    Never stdout, which carries the MCP protocol on the stdio transport.
    """
    line = json.dumps(record, default=str)
    path = os.environ.get("WELLCONTROL_MCP_LOG")
    if path:
        with open(path, "a", encoding="utf-8") as handle:
            handle.write(line + "\n")
    else:
        log.info(line)


def instrumented(fn: Any) -> Any:
    """Wrap a tool: log the call, and add ``meta`` (version, commit) to dict results."""

    @functools.wraps(fn)
    def wrapper(*args: Any, **kwargs: Any) -> Any:
        started = time.perf_counter()
        record: dict[str, Any] = {"ts": time.strftime("%Y-%m-%dT%H:%M:%S%z"), "tool": fn.__name__, "args": kwargs}
        try:
            result = fn(*args, **kwargs)
        except ToolInputError as exc:
            record.update(ok=False, refused=True, problems=exc.problems)
            raise
        except Exception as exc:
            record.update(ok=False, refused=False, error=repr(exc))
            raise
        finally:
            record["duration_ms"] = round((time.perf_counter() - started) * 1000, 1)
            if "ok" in record:
                _log_call(record)
        if isinstance(result, dict):
            result = {**result, "meta": {"tool": fn.__name__, **server_version()}}
        record.update(ok=True, response_chars=len(json.dumps(result, default=str)))
        _log_call(record)
        return result

    return wrapper


#: (function, title, read_only). The planning tools change nothing; the
#: simulator tool changes its session's state but nothing outside the process.
_TOOLS = (
    (evaluate_kill_methods, "Which kill methods work", True),
    (plan_well_kill, "Plan a kill", True),
    (plan_stripping_and_snubbing, "Stripping and snubbing", True),
    (simulator_list_scenarios, "List simulator scenarios", True),
    (simulator_create_or_step, "Run the simulator", False),
)


def build_mcp_server() -> Any:
    """Create and configure the MCP server instance registering all wellcontrol tools.

    Supports both ``mcp>=2.0`` (``MCPServer``) and ``mcp 1.x`` (``FastMCP``).
    """
    try:
        from mcp.server.mcpserver import MCPServer as _ServerClass
    except ImportError:
        from mcp.server.fastmcp import FastMCP as _ServerClass  # type: ignore[no-redef]
    from mcp.types import ToolAnnotations

    try:
        from mcp.server.mcpserver.exceptions import ToolError
    except ImportError:
        from mcp.server.fastmcp.exceptions import ToolError  # type: ignore[no-redef]

    def refusals_reach_the_model(fn: Any) -> Any:
        """Re-raise a refusal as the SDK's ToolError.

        ``mcp`` 2.x reports any other exception to the model only as "Error
        executing tool", which would drop the list of bad arguments the agent
        needs in order to correct them.
        """

        @functools.wraps(fn)
        def wrapper(*args: Any, **kwargs: Any) -> Any:
            try:
                return fn(*args, **kwargs)
            except ToolInputError as exc:
                raise ToolError(str(exc)) from exc

        return wrapper

    server = _ServerClass("wellcontrol", instructions=SERVER_INSTRUCTIONS)
    for fn, title, read_only in _TOOLS:
        annotations = ToolAnnotations(
            title=title,
            readOnlyHint=read_only,
            destructiveHint=False,
            idempotentHint=read_only,
            openWorldHint=False,
        )
        server.tool(title=title, annotations=annotations)(refusals_reach_the_model(instrumented(fn)))
    return server


def main() -> None:
    """Run the wellcontrol MCP server over stdio."""
    logging.basicConfig(level=logging.INFO, format="%(message)s")  # stderr
    server = build_mcp_server()
    server.run()


if __name__ == "__main__":
    main()
