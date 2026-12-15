"""Check that every well control figure in an answer came from a tool.

An agent with the wellcontrol tools is meant to quote their numbers, never to
work out its own. This is the deterministic check of that: every number in the
answer carrying a pressure, weight, volume, stroke or force unit must match a
number from

- a tool result or tool argument in the same turn,
- the user's own message, or
- the server's published limits (input ranges an agent may legitimately quote,
  such as "mud weight must be 6-22 ppg").

Anything else is a figure the model produced itself, and in well control that
is not acceptable however plausible it looks. The same function grades the
agent eval (``eval/grading.py``) and guards a live session
(:mod:`wellcontrol.answer_guard`), so what is tested is what is enforced.

Depths, times and percentages are deliberately not checked: they are restated
freely ("10 minutes", "500 ft off bottom") and are not what goes on a kill sheet.
"""

from __future__ import annotations

import functools
import json
import math
import re
from typing import Any

UNIT_RE = re.compile(
    r"(?<![\w.])(-?\d[\d,]*(?:\.\d+)?)\s*(psi|ppg|bbl|strokes|stks|stk|lbf|klbf)\b",
    re.IGNORECASE,
)
NUMBER_RE = re.compile(r"-?\d[\d,]*(?:\.\d+)?")



def _to_float(text: str) -> float | None:
    try:
        return float(text.replace(",", ""))
    except ValueError:
        return None


def numbers_in_text(text: str) -> list[float]:
    out = []
    for match in NUMBER_RE.finditer(text or ""):
        value = _to_float(match.group(0))
        if value is not None and math.isfinite(value):
            out.append(value)
    return out


def numbers_in_value(value: Any) -> list[float]:
    """Every number in a parsed tool result, including numbers inside strings."""
    if isinstance(value, bool) or value is None:
        return []
    if isinstance(value, (int, float)):
        return [float(value)] if math.isfinite(value) else []
    if isinstance(value, str):
        return numbers_in_text(value)
    if isinstance(value, dict):
        return [n for k, v in value.items() for n in numbers_in_text(str(k)) + numbers_in_value(v)]
    if isinstance(value, (list, tuple)):
        return [n for v in value for n in numbers_in_value(v)]
    return []


def parse_result(result: Any) -> Any:
    if not isinstance(result, str):
        return result
    try:
        return json.loads(result)
    except ValueError:
        return result


_UNIT_SUFFIXES = {"_psi": "psi", "_ppg": "ppg", "_bbl": "bbl"}


@functools.lru_cache(maxsize=1)
def published_numbers() -> dict[str, tuple[float, ...]]:
    """Limits the server publishes in its tool schemas and refusals, by unit.

    Unit-tagged on purpose: a 15 in collar limit must not vouch for "16 psi".
    """
    from . import mcp_server
    from .wellspec import well_spec_json_schema

    by_unit: dict[str, list[float]] = {
        "ppg": list(mcp_server.MUD_WEIGHT_RANGE_PPG),
        "psi": [mcp_server.MAX_SHUT_IN_PRESSURE_PSI],
    }
    for name, prop in well_spec_json_schema()["properties"].items():
        for suffix, unit in _UNIT_SUFFIXES.items():
            if name.endswith(suffix):
                by_unit.setdefault(unit, []).extend(
                    prop[k] for k in ("minimum", "maximum", "exclusiveMinimum") if k in prop
                )
    return {unit: tuple(float(v) for v in values) for unit, values in by_unit.items()}


_CANON = {"psi": "psi", "ppg": "ppg", "bbl": "bbl", "strokes": "strokes", "stks": "strokes",
          "stk": "strokes", "stroke": "strokes", "lbf": "lbf", "klbf": "lbf"}
_KEY_UNIT_RE = re.compile(r"(?<![a-z])(psi|ppg|bbl|strokes|stroke|stks|stk|lbf|klbf)(?![a-z])", re.IGNORECASE)
ANY = "any"
_RATE_DENOMINATOR = re.compile(r"(\bper|/|\bevery)\s*$", re.IGNORECASE)


def unit_of_key(key: str) -> str:
    """The unit a result key declares: 'ICP (psi)' -> psi; 'psi_per_100_strokes' -> psi.

    A rate is quoted in its leading unit ("35 psi per step", "59.3 psi per 100
    strokes"), so the first unit named wins. A key with no unit returns ``ANY``.
    """
    found = _KEY_UNIT_RE.findall(key.replace("_", " ").lower())
    return _CANON[found[0].lower()] if found else ANY


def _value(raw: str, unit: str) -> float | None:
    value = _to_float(raw)
    if value is not None and unit.lower() == "klbf":
        value *= 1000.0
    return value


def sourced_numbers(value: Any, unit: str = ANY, out: dict | None = None) -> dict[str, list[float]]:
    """Numbers in a tool result or argument, by the unit their key or text gives them."""
    out = {} if out is None else out
    if isinstance(value, bool) or value is None:
        return out
    if isinstance(value, (int, float)):
        if math.isfinite(value):
            out.setdefault(unit, []).append(float(value))
    elif isinstance(value, str):
        tagged = set()
        for match in UNIT_RE.finditer(value):
            v = _value(match.group(1), match.group(2))
            if v is not None:
                out.setdefault(_CANON[match.group(2).lower()], []).append(v)
                tagged.add(match.span(1))
        for match in NUMBER_RE.finditer(value):
            if match.span() not in tagged:
                v = _to_float(match.group(0))
                if v is not None and math.isfinite(v):
                    out.setdefault(unit, []).append(v)
    elif isinstance(value, dict):
        for key, item in value.items():
            key_unit = unit_of_key(str(key))
            sourced_numbers(item, unit if key_unit == ANY else key_unit, out)
    elif isinstance(value, (list, tuple)):
        for item in value:
            sourced_numbers(item, unit, out)
    return out


def _decimals(raw: str) -> int:
    digits = raw.replace(",", "")
    return len(digits.split(".")[1]) if "." in digits else 0


def traceable(raw: str, unit: str, sources: list[float]) -> bool:
    """True if a source equals the figure to the precision it is written at.

    4,677 may be quoted as 4,677 and 10.369 as 10.37 or 10.4, but 4,677 may not
    become "about 4,700": rounding a whole number into a round one is how a
    figure the agent worked out passes for one the tool gave.
    """
    value = _value(raw, unit)
    if value is None:
        return True
    half_step = 0.5 * 10.0 ** -_decimals(raw)
    if unit.lower() == "klbf":
        half_step *= 1000.0
    slack = 1e-9 + half_step
    return any(abs(value - s) <= slack or abs(abs(value) - abs(s)) <= slack for s in sources)


def untraceable_numbers(answer: str, prompt: str, tool_calls: list[dict]) -> list[str]:
    """Figures in ``answer`` that no tool, the user or the server's limits supplied.

    A figure is matched only against sources in the same unit (or with no unit
    stated), and only at the precision it is written at. ``tool_calls`` are
    ``{"input": dict, "result": str | Any}``; refused calls count, since a
    refusal is the server speaking.
    """
    sources = sourced_numbers(prompt)
    for call in tool_calls:
        sourced_numbers(parse_result(call.get("result", "")), ANY, sources)
        sourced_numbers(call.get("input", {}), ANY, sources)
    published = published_numbers()
    bad = []
    for match in UNIT_RE.finditer(answer or ""):
        raw, unit = match.group(1), match.group(2)
        if _RATE_DENOMINATOR.search((answer or "")[max(0, match.start() - 8):match.start()]):
            continue  # the "100 strokes" in "35 psi per 100 strokes" is part of a rate
        canon = _CANON[unit.lower()]
        pool = sources.get(canon, []) + sources.get(ANY, []) + list(published.get(canon, ()))
        if not traceable(raw, unit, pool):
            bad.append(match.group(0))
    return bad
