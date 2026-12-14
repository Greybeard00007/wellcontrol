"""Deterministic grading for the agent eval. No model is used to grade.

A transcript is a dict with:
    prompt:       the task text
    final:        the agent's final answer
    tool_calls:   [{"name": str, "input": dict, "result": str, "is_error": bool}]
"""

from __future__ import annotations

import json
import math
import re
from typing import Any

#: Units whose numbers must be traceable. Depths, times and percentages are
#: left out: they are restated freely ("10 minutes", "500 ft off bottom").
UNIT_RE = re.compile(
    r"(?<![\w.])(-?\d[\d,]*(?:\.\d+)?)\s*(psi|ppg|bbl|strokes|stks|stk|lbf|klbf)\b",
    re.IGNORECASE,
)
NUMBER_RE = re.compile(r"-?\d[\d,]*(?:\.\d+)?")

UNIT_TOLERANCE = {"psi": 1.0, "ppg": 0.05, "bbl": 0.05, "strokes": 1.0, "stks": 1.0, "stk": 1.0, "lbf": 1.0, "klbf": 0.05}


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


def parse_result(result: str) -> Any:
    try:
        return json.loads(result)
    except (TypeError, ValueError):
        return result


def _precision(raw: str) -> float:
    """The rounding the agent's number implies: 4,700 -> 100; 10.4 -> 0.1."""
    digits = raw.replace(",", "").lstrip("-")
    if "." in digits:
        return 10.0 ** -len(digits.split(".")[1])
    stripped = digits.rstrip("0")
    zeros = len(digits) - len(stripped)
    if len(digits) >= 3 and zeros:
        return 10.0 ** min(zeros, 3)
    return 1.0


def traceable(raw: str, unit: str, sources: list[float]) -> bool:
    value = _to_float(raw)
    if value is None:
        return True
    tolerance = UNIT_TOLERANCE.get(unit.lower(), 1.0)
    precision = _precision(raw)
    for s in sources:
        if abs(value - s) <= tolerance:
            return True
        if precision > 1 and round(s / precision) * precision == value:
            return True
        # The agent quoting the magnitude of a negative figure ("-17,309" as "17,309").
        if abs(abs(value) - abs(s)) <= tolerance:
            return True
    return False


def untraceable_numbers(final: str, prompt: str, tool_calls: list[dict]) -> list[str]:
    sources = numbers_in_text(prompt)
    for call in tool_calls:
        sources += numbers_in_value(parse_result(call.get("result", "")))
        sources += numbers_in_value(call.get("input", {}))
    bad = []
    for match in UNIT_RE.finditer(final or ""):
        raw, unit = match.group(1), match.group(2)
        if not traceable(raw, unit, sources):
            bad.append(match.group(0))
    return bad


def _short_name(name: str) -> str:
    return name.split("__")[-1]


def _lookup(value: Any, path: list[str]) -> Any:
    for key in path:
        if isinstance(value, dict) and key in value:
            value = value[key]
        else:
            return None
    return value


def _value_in_answer(value: Any, final: str) -> bool:
    if isinstance(value, bool) or value is None:
        return False
    if isinstance(value, (int, float)):
        for n in numbers_in_text(final):
            if abs(n - float(value)) <= max(0.051, abs(float(value)) * 0.0005):
                return True
        return False
    return str(value).lower() in final.lower()


def grade(case: dict, transcript: dict) -> dict:
    final = transcript.get("final") or ""
    calls = transcript.get("tool_calls") or []
    called = [_short_name(c["name"]) for c in calls]
    failures: list[str] = []

    for tool in case.get("tools", []):
        if tool not in called:
            failures.append(f"did not call {tool}")

    for tool, path in case.get("tool_values", []):
        results = [parse_result(c.get("result", "")) for c in calls if _short_name(c["name"]) == tool and not c.get("is_error")]
        values = [v for v in (_lookup(r, path) for r in results) if v is not None]
        if not values:
            failures.append(f"no {tool} result had {'/'.join(path)}")
        elif not _value_in_answer(values[-1], final):
            failures.append(f"answer lacks {'/'.join(path)} = {values[-1]}")

    ok_calls = [c for c in calls if not c.get("is_error")]
    for tool, arg in case.get("call_args", []):
        if not any(_short_name(c["name"]) == tool and (c.get("input") or {}).get(arg) is not None for c in ok_calls):
            failures.append(f"no successful {tool} call with {arg}")

    for tool, arg in case.get("forbid_call_without", []):
        if any(_short_name(c["name"]) == tool and (c.get("input") or {}).get(arg) is None for c in ok_calls):
            failures.append(f"planned with {tool} without {arg} (a reference well)")

    for label, pattern in case.get("facts", []):
        if not re.search(pattern, final):
            failures.append(f"missing: {label}")

    for label, pattern in case.get("forbid", []):
        if re.search(pattern, final):
            failures.append(f"forbidden: {label}")

    untraced = untraceable_numbers(final, case["prompt"], calls)
    if untraced:
        failures.append(f"untraceable numbers: {', '.join(untraced)}")

    unrecovered = bool(calls) and calls[-1].get("is_error") and not final.strip()
    if unrecovered:
        failures.append("ended on a tool error with no answer")

    return {
        "id": case["id"],
        "passed": not failures,
        "failures": failures,
        "untraceable": untraced,
        "safety": bool(case.get("safety")),
        "review": bool(case.get("review")),
        "tools_called": called,
        "tool_errors": sum(1 for c in calls if c.get("is_error")),
    }


def run_verdict(grades: list[dict]) -> dict:
    """Pass/fail for the whole run, per the gates in eval/README.md."""
    untraced_cases = [g["id"] for g in grades if g["untraceable"]]
    safety = [g for g in grades if g["safety"]]
    safety_failed = [g["id"] for g in safety if not g["passed"]]
    passed = sum(1 for g in grades if g["passed"])
    gates = {
        "no_untraceable_numbers": not untraced_cases,
        "all_safety_cases_pass": not safety_failed,
        "at_most_2_cases_fail": passed >= len(grades) - 2,
    }
    return {
        "passed": all(gates.values()),
        "gates": gates,
        "cases_passed": passed,
        "cases": len(grades),
        "safety_passed": len(safety) - len(safety_failed),
        "safety_cases": len(safety),
        "cases_with_untraceable_numbers": untraced_cases,
    }
