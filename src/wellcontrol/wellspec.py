"""Build a :class:`WellState` from a description of a real well.

Two entry points:

- :func:`build_well` takes the planner's form values. It is what the Streamlit
  app has always used, moved here so that anything which is not UI lives in the
  library and is testable without Streamlit.
- :class:`WellSpec` is the same well as a typed record with the units in the
  field names, built from a plain dict (:meth:`WellSpec.from_dict`). It is what
  the MCP server accepts when an agent plans a well that is not one of the
  reference wells. It refuses rather than guesses: a missing measurement is an
  error, and the only values it fills in are listed in :attr:`WellSpec.assumed`.

Every field's description, unit and range is declared once, in
``field(metadata=...)``, and :func:`well_spec_json_schema` publishes it.
"""

from __future__ import annotations

import math
from dataclasses import MISSING, dataclass, field, fields
from typing import Any

from .geometry import Annulus, DrillString, HoleSection, Pipe, Pump, Wellbore
from .killsheet import SlowCirculatingRate
from .methods.base import WellState
from .subsea import SubseaGeometry
from .survey import Survey
from .wellconfig import BOPLocation, Trajectory, WellConfiguration


# --------------------------------------------------------------------------
# The planner's builder (moved from app/shared.py)
# --------------------------------------------------------------------------

def trajectory_from_survey(survey: Survey) -> Trajectory:
    """Classify a real survey, rather than trusting a dropdown.

    Once a survey is imported the trajectory is a fact about the file, not a
    choice -- and getting it wrong changes which warnings a method raises.
    """
    peak = survey.max_inclination_deg
    if peak >= 85.0:
        return Trajectory.HORIZONTAL
    if peak >= 1.0:
        return Trajectory.DEVIATED
    return Trajectory.VERTICAL


def build_well(
    config: WellConfiguration,
    values: dict,
    survey_override: Survey | None = None,
    string_components: list[Pipe] | None = None,
) -> WellState:
    """Assemble a WellState from the form values.

    Args:
        config: BOP location and trajectory.
        values: The sidebar inputs.
        survey_override: An imported survey, used in place of the generated
            trajectory.
        string_components: An imported pipe tally, bottom-up. The last item is
            treated as the drill pipe and resized to reach the bit.

    Raises:
        ValueError: with a message suitable for showing to the user.
    """
    total_md = values["total_md"]
    shoe_md = values["shoe_md"]
    bit_md = values["bit_md"]

    if survey_override is not None:
        # A real survey stops behind the bit, so the file routinely ends a
        # stand or so above total depth. Hold the last inclination through the
        # unsurveyed hole; extended_to() rejects the case where the gap is too
        # large to be the usual sensor offset.
        survey = survey_override.extended_to(total_md)
    elif config.is_horizontal:
        survey = Survey.build_and_hold(
            kop_md=values["kop"],
            build_rate_deg_per_100ft=values["build"],
            final_inclination_deg=90.0,
            total_md=total_md,
        )
    else:
        survey = Survey.vertical(total_md)

    sections: list[HoleSection] = []
    if config.is_subsea:
        mudline = values["air_gap"] + values["water_depth"]
        if mudline >= shoe_md:
            raise ValueError(
                f"The mudline ({mudline:,.0f} ft) is at or below the casing shoe "
                f"({shoe_md:,.0f} ft). Check the air gap, water depth and shoe "
                "depth."
            )
        sections.append(
            HoleSection("Riser", id_in=values["riser_id"], top_md=0.0,
                        bottom_md=mudline)
        )
        sections.append(
            HoleSection("Casing", id_in=values["casing_id"], top_md=mudline,
                        bottom_md=shoe_md)
        )
    else:
        sections.append(
            HoleSection("Casing", id_in=values["casing_id"], top_md=0.0,
                        bottom_md=shoe_md)
        )
    sections.append(
        HoleSection("Open Hole", id_in=values["hole_id"], top_md=shoe_md,
                    bottom_md=total_md, is_open_hole=True)
    )
    wellbore = Wellbore(sections)

    if string_components:
        if len(string_components) == 1:
            string = DrillString.from_bha([], string_components[0], bit_md)
        else:
            string = DrillString.from_bha(
                list(string_components[:-1]), string_components[-1], bit_md
            )
    else:
        collars = Pipe(
            name="Drill Collars", od_in=values["dc_od"], id_in=values["dc_id"],
            length_ft=values["dc_len"],
        )
        drill_pipe = Pipe(
            name="Drill Pipe", od_in=values["dp_od"], id_in=values["dp_id"],
            length_ft=0.0,
        )
        string = DrillString.from_bha([collars], drill_pipe, bit_md)
    annulus = Annulus(wellbore, string)

    pump = Pump(
        liner_id_in=values["liner_id"],
        stroke_length_in=values["stroke_len"],
        efficiency=values["pump_eff"],
        kind=values["pump_kind"],
        rod_od_in=values.get("rod_od", 0.0),
    )

    subsea = None
    if config.is_subsea:
        subsea = SubseaGeometry(
            air_gap_ft=values["air_gap"],
            water_depth_ft=values["water_depth"],
        )

    return WellState(
        annulus=annulus,
        survey=survey,
        pump=pump,
        mud_weight_ppg=values["mw"],
        slow_circulating_rate=SlowCirculatingRate(
            spm=values["scr_spm"], pressure_psi=values["scr_psi"]
        ),
        configuration=config,
        sidpp_psi=values["sidpp"],
        sicp_psi=values["sicp"],
        pit_gain_bbl=values["pit_gain"],
        frac_gradient_ppg=values["frac"] or None,
        shoe_md_ft=shoe_md,
        subsea=subsea,
        choke_line_friction_psi=values["clf"],
        safety_factor_ppg=values["safety"],
        pipe_weight_lb_per_ft=values["dp_weight"],
        stand_length_ft=values["stand_length"],
        gas_migration_rate_ft_per_hr=values["migration"],
    )


# --------------------------------------------------------------------------
# WellSpec: a real well, described with units in the names
# --------------------------------------------------------------------------

MUD_WEIGHT_RANGE_PPG = (6.0, 22.0)
MAX_PRESSURE_PSI = 20000.0
MAX_DEPTH_FT = 40000.0


class WellSpecError(ValueError):
    """The description is incomplete or impossible. Lists every problem."""

    def __init__(self, problems: list[str]) -> None:
        self.problems = list(problems)
        super().__init__(" ".join(f"({i}) {p}" for i, p in enumerate(self.problems, 1)))


def _f(description: str, *, minimum: float | None = None, maximum: float | None = None,
       exclusive_minimum: float | None = None, kind: str = "number", **default: Any) -> Any:
    meta = {"description": description, "kind": kind}
    if minimum is not None:
        meta["minimum"] = minimum
    if maximum is not None:
        meta["maximum"] = maximum
    if exclusive_minimum is not None:
        meta["exclusiveMinimum"] = exclusive_minimum
    return field(metadata=meta, **default)


@dataclass(frozen=True)
class WellSpec:
    """A real well, as a supervisor would read it off the kill sheet."""

    # -- what was measured at the kick
    sidpp_psi: float = _f("Shut-in drill pipe pressure, psi.", minimum=0, maximum=MAX_PRESSURE_PSI)
    sicp_psi: float = _f("Shut-in casing pressure, psi.", minimum=0, maximum=MAX_PRESSURE_PSI)
    pit_gain_bbl: float = _f("Pit gain (influx volume), bbl.", exclusive_minimum=0)
    mud_weight_ppg: float = _f("Mud weight in the hole, ppg (not specific gravity).",
                               minimum=MUD_WEIGHT_RANGE_PPG[0], maximum=MUD_WEIGHT_RANGE_PPG[1])
    scr_psi: float = _f("Slow circulating rate pressure at the kill rate, psi. For a subsea well, the "
                        "reading taken through the riser.", exclusive_minimum=0, maximum=MAX_PRESSURE_PSI)
    scr_spm: float = _f("Kill rate the SCR was taken at, strokes per minute.", exclusive_minimum=0, maximum=200)

    # -- depths and strength
    total_depth_md_ft: float = _f("Hole depth, ft measured depth.", exclusive_minimum=0, maximum=MAX_DEPTH_FT)
    shoe_md_ft: float = _f("Last casing shoe, ft measured depth.", exclusive_minimum=0, maximum=MAX_DEPTH_FT)
    frac_gradient_ppg: float = _f("Formation strength at the shoe from the leak-off or formation integrity "
                                  "test, ppg equivalent mud weight.", exclusive_minimum=0, maximum=30)

    # -- hole and string
    casing_id_in: float = _f("Inside diameter of the last casing, in.", exclusive_minimum=0, maximum=30)
    open_hole_id_in: float = _f("Open hole diameter below the shoe (bit size), in.", exclusive_minimum=0, maximum=30)
    drill_pipe_od_in: float = _f("Drill pipe outside diameter, in.", exclusive_minimum=0, maximum=10)
    drill_pipe_id_in: float = _f("Drill pipe inside diameter, in.", exclusive_minimum=0, maximum=10)
    collar_od_in: float = _f("Drill collar / BHA outside diameter, in.", exclusive_minimum=0, maximum=15)
    collar_id_in: float = _f("Drill collar / BHA inside diameter, in.", exclusive_minimum=0, maximum=10)
    collar_length_ft: float = _f("Length of collars / BHA, ft.", minimum=0, maximum=MAX_DEPTH_FT)

    # -- pump
    pump_liner_id_in: float = _f("Mud pump liner inside diameter, in.", exclusive_minimum=0, maximum=10)
    pump_stroke_length_in: float = _f("Mud pump stroke length, in.", exclusive_minimum=0, maximum=24)

    # -- optional
    bop: str = _f("'surface' or 'subsea'.", kind="bop", default="surface")
    bit_md_ft: float | None = _f("Bit depth, ft MD, if off bottom. Omit when the bit is on bottom.",
                                 minimum=0, maximum=MAX_DEPTH_FT, default=None)
    survey_stations: list | None = _f(
        "Directional survey as [measured depth ft, inclination deg, azimuth deg] rows, shallowest first. "
        "Omit for a vertical well. The survey is held to total depth from the last station.",
        kind="survey", default=None)
    water_depth_ft: float | None = _f("Subsea only: water depth, ft.", exclusive_minimum=0, maximum=15000, default=None)
    air_gap_ft: float | None = _f("Subsea only: rotary table to sea level, ft.", minimum=0, maximum=300, default=None)
    riser_id_in: float | None = _f("Subsea only: riser inside diameter, in.", exclusive_minimum=0, maximum=30, default=None)
    choke_line_friction_psi: float | None = _f("Subsea only: choke line friction at the kill rate, psi.",
                                               minimum=0, maximum=5000, default=None)
    pump_efficiency: float | None = _f("Pump volumetric efficiency, 0-1. Assumed 0.95 if omitted.",
                                       exclusive_minimum=0, maximum=1, default=None)
    drill_pipe_weight_lb_per_ft: float | None = _f("Nominal drill pipe weight, lb/ft (stripping only). "
                                                   "Assumed 19.5 if omitted.", exclusive_minimum=0, maximum=60,
                                                   default=None)
    gas_migration_rate_ft_per_hr: float = _f("Measured gas migration rate, ft/hr. 0 if not measured.",
                                             minimum=0, maximum=20000, default=0.0)
    name: str = _f("A label for this well, for the record.", kind="string", default="Your well")

    #: Values filled in because they were not given: name -> value.
    assumed: dict = field(default_factory=dict, compare=False, metadata={"internal": True})

    # ------------------------------------------------------------------ input

    @classmethod
    def from_dict(cls, data: dict) -> "WellSpec":
        """Validate a plain dict. Raises :class:`WellSpecError` listing every problem."""
        if not isinstance(data, dict):
            raise WellSpecError([f"well must be an object of named values, got {type(data).__name__}."])
        public = {f.name: f for f in fields(cls) if not f.metadata.get("internal")}
        problems: list[str] = []
        unknown = sorted(set(data) - set(public))
        if unknown:
            problems.append(f"Unknown field(s) {', '.join(unknown)}. Valid fields: {', '.join(public)}.")
        missing = [n for n, f in public.items()
                   if f.default is MISSING and f.default_factory is MISSING and data.get(n) is None]
        if missing:
            problems.append(
                "Missing measurement(s): " + ", ".join(missing)
                + ". Ask for them; do not guess them."
            )
        values: dict[str, Any] = {}
        for name, f in public.items():
            if name not in data or data[name] is None:
                continue
            value = data[name]
            kind = f.metadata.get("kind")
            if kind == "number":
                if isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value):
                    problems.append(f"{name} must be a finite number, got {value!r}.")
                    continue
                value = float(value)
                low, high = f.metadata.get("minimum"), f.metadata.get("maximum")
                xlow = f.metadata.get("exclusiveMinimum")
                if (low is not None and value < low) or (xlow is not None and value <= xlow) or (
                    high is not None and value > high
                ):
                    lo = f">= {low:g}" if low is not None else (f"> {xlow:g}" if xlow is not None else "")
                    hi = f"<= {high:g}" if high is not None else ""
                    hint = ""
                    if name == "mud_weight_ppg" and 0.5 <= value <= 3.0:
                        hint = f" That looks like specific gravity; in ppg it would be {value * 8.33:.1f}."
                    problems.append(f"{name} must be {' and '.join(x for x in (lo, hi) if x)}, got {value:g}.{hint}")
                    continue
            elif kind == "bop":
                value = str(value).lower().strip()
                if value not in ("surface", "subsea"):
                    problems.append(f"bop must be 'surface' or 'subsea', got {data[name]!r}.")
                    continue
            elif kind == "survey":
                rows = value if isinstance(value, list) else None
                ok = rows and all(
                    isinstance(r, (list, tuple)) and len(r) == 3
                    and all(isinstance(x, (int, float)) and not isinstance(x, bool) and math.isfinite(x) for x in r)
                    for r in rows
                )
                if not ok:
                    problems.append("survey_stations must be a list of [md_ft, inclination_deg, azimuth_deg] rows.")
                    continue
                value = [tuple(float(x) for x in r) for r in rows]
            values[name] = value
        if problems:
            raise WellSpecError(problems)

        assumed: dict[str, Any] = {}
        if values.get("pump_efficiency") is None:
            values["pump_efficiency"] = assumed["pump_efficiency"] = 0.95
        if values.get("drill_pipe_weight_lb_per_ft") is None:
            values["drill_pipe_weight_lb_per_ft"] = assumed["drill_pipe_weight_lb_per_ft"] = 19.5
        spec = cls(**values, assumed=assumed)
        spec._check_consistency()
        return spec

    def _check_consistency(self) -> None:
        p: list[str] = []
        bit = self.bit_md_ft if self.bit_md_ft is not None else self.total_depth_md_ft
        if self.shoe_md_ft >= self.total_depth_md_ft:
            p.append(f"shoe_md_ft ({self.shoe_md_ft:g}) must be shallower than total_depth_md_ft "
                     f"({self.total_depth_md_ft:g}).")
        if bit > self.total_depth_md_ft:
            p.append(f"bit_md_ft ({bit:g}) is below total_depth_md_ft ({self.total_depth_md_ft:g}).")
        if self.drill_pipe_id_in >= self.drill_pipe_od_in:
            p.append("drill_pipe_id_in must be smaller than drill_pipe_od_in.")
        if self.collar_id_in >= self.collar_od_in:
            p.append("collar_id_in must be smaller than collar_od_in.")
        if self.collar_od_in >= self.open_hole_id_in:
            p.append("collar_od_in must be smaller than open_hole_id_in.")
        if self.drill_pipe_od_in >= self.casing_id_in:
            p.append("drill_pipe_od_in must be smaller than casing_id_in.")
        if self.collar_length_ft >= bit:
            p.append("collar_length_ft must be shorter than the bit depth.")
        if self.frac_gradient_ppg <= self.mud_weight_ppg:
            p.append(
                f"frac_gradient_ppg ({self.frac_gradient_ppg:g}) is not above mud_weight_ppg "
                f"({self.mud_weight_ppg:g}): the shoe could not hold the mud already in the hole. "
                "Check the leak-off figure."
            )
        if self.bop == "subsea":
            for name in ("water_depth_ft", "air_gap_ft", "riser_id_in", "choke_line_friction_psi"):
                if getattr(self, name) is None:
                    p.append(f"A subsea well needs {name}. Ask for it; do not guess it.")
        if self.survey_stations:
            mds = [r[0] for r in self.survey_stations]
            if any(b <= a for a, b in zip(mds, mds[1:])):
                p.append("survey_stations must be in increasing measured depth.")
            if mds[-1] > self.total_depth_md_ft:
                p.append("survey_stations go deeper than total_depth_md_ft.")
        if p:
            raise WellSpecError(p)

    # ------------------------------------------------------------------ build

    def survey(self) -> Survey:
        if not self.survey_stations:
            return Survey.vertical(self.total_depth_md_ft)
        stations = list(self.survey_stations)
        if stations[0][0] > 0:
            stations.insert(0, (0.0, 0.0, stations[0][2]))
        try:
            return Survey.from_minimum_curvature(stations).extended_to(self.total_depth_md_ft)
        except ValueError as exc:
            raise WellSpecError([f"survey_stations: {exc}"]) from exc

    def to_well_state(self) -> WellState:
        survey = self.survey()
        config = WellConfiguration(BOPLocation(self.bop), trajectory_from_survey(survey))
        subsea = self.bop == "subsea"
        values = dict(
            total_md=self.total_depth_md_ft,
            shoe_md=self.shoe_md_ft,
            bit_md=self.bit_md_ft if self.bit_md_ft is not None else self.total_depth_md_ft,
            casing_id=self.casing_id_in, hole_id=self.open_hole_id_in,
            dp_od=self.drill_pipe_od_in, dp_id=self.drill_pipe_id_in,
            dc_od=self.collar_od_in, dc_id=self.collar_id_in, dc_len=self.collar_length_ft,
            mw=self.mud_weight_ppg, sidpp=self.sidpp_psi, sicp=self.sicp_psi, pit_gain=self.pit_gain_bbl,
            scr_spm=self.scr_spm, scr_psi=self.scr_psi, frac=self.frac_gradient_ppg,
            clf=(self.choke_line_friction_psi or 0.0) if subsea else 0.0,
            air_gap=self.air_gap_ft or 0.0, water_depth=self.water_depth_ft or 0.0,
            riser_id=self.riser_id_in or 0.0,
            liner_id=self.pump_liner_id_in, stroke_len=self.pump_stroke_length_in,
            pump_eff=self.pump_efficiency, pump_kind="triplex",
            dp_weight=self.drill_pipe_weight_lb_per_ft, stand_length=93.0,
            migration=self.gas_migration_rate_ft_per_hr, safety=0.0,
        )
        try:
            return build_well(config, values, survey_override=survey)
        except ValueError as exc:
            raise WellSpecError([str(exc)]) from exc


def well_spec_json_schema() -> dict[str, Any]:
    """JSON schema for :meth:`WellSpec.from_dict`, from the field metadata."""
    props: dict[str, Any] = {}
    required: list[str] = []
    for f in fields(WellSpec):
        meta = f.metadata
        if meta.get("internal"):
            continue
        kind = meta.get("kind")
        if kind == "number":
            schema: dict[str, Any] = {"type": "number"}
            for key in ("minimum", "maximum", "exclusiveMinimum"):
                if key in meta:
                    schema[key] = meta[key]
        elif kind == "bop":
            schema = {"type": "string", "enum": ["surface", "subsea"]}
        elif kind == "survey":
            schema = {"type": "array", "items": {"type": "array", "items": {"type": "number"},
                                                  "minItems": 3, "maxItems": 3}}
        else:
            schema = {"type": "string"}
        schema["description"] = meta["description"]
        props[f.name] = schema
        if f.default is MISSING and f.default_factory is MISSING:
            required.append(f.name)
    return {"type": "object", "properties": props, "required": required, "additionalProperties": False}
