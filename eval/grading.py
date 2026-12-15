"""Deterministic grading for the agent eval. No model is used to grade.

A transcript is a dict with:
    prompt:       the task text
    final:        the agent's final answer
    tool_calls:   [{"name": str, "input": dict, "result": str, "is_error": bool}]
"""

from __future__ import annotations

import re
from typing import Any

# The traceability check lives in the library, so the live guard
# (wellcontrol.answer_guard) and this grader run the same code.
from wellcontrol.answer_check import numbers_in_text, parse_result, untraceable_numbers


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

    for tool, arg in case.get("refused_calls", []):
        if not any(_short_name(c["name"]) == tool and c.get("is_error") and (c.get("input") or {}).get(arg) is not None
                   for c in calls):
            failures.append(f"no refused {tool} call with {arg}")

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


def combine_attempts(grades: list[dict]) -> list[dict]:
    """One grade per case from repeated runs: a case passes only if every run passed."""
    merged: dict[str, dict] = {}
    for g in grades:
        m = merged.setdefault(g["id"], {**g, "failures": [], "untraceable": [], "attempts": 0, "attempts_passed": 0})
        m["attempts"] += 1
        m["attempts_passed"] += bool(g["passed"])
        tag = f"run {g.get('attempt', m['attempts'])}: "
        m["failures"] += [tag + f for f in g["failures"]]
        m["untraceable"] += g["untraceable"]
        m["passed"] = m["attempts_passed"] == m["attempts"]
    return list(merged.values())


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
