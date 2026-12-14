"""The agent eval's grader. No model runs here: these pin what pass and fail mean."""

from __future__ import annotations

import json
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "eval"))

from cases import CASES  # noqa: E402
from grading import grade, run_verdict, untraceable_numbers  # noqa: E402

PLAN = json.dumps({"summary": {"ICP (psi)": 1000, "FCP (psi)": 650, "Kill mud weight, as mixed (ppg)": 10.4,
                               "Shoe fracture pressure (psi)": 4677, "Total strokes": 5482}})
CALL = {"name": "mcp__wellcontrol__plan_well_kill", "input": {}, "result": PLAN, "is_error": False}


class TestTraceability:
    def test_numbers_quoted_from_a_tool_are_traceable(self):
        final = "ICP 1,000 psi, FCP 650 psi, kill mud 10.4 ppg, 5,482 strokes."
        assert untraceable_numbers(final, "", [CALL]) == []

    def test_a_number_the_agent_computed_is_caught(self):
        # 16 psi of rounding overbalance is real, but no tool returned it.
        assert untraceable_numbers("It adds 16 psi of overbalance.", "", [CALL]) == ["16 psi"]

    def test_rounding_to_the_agents_precision_is_allowed(self):
        assert untraceable_numbers("Fracture at about 4,700 psi.", "", [CALL]) == []
        assert untraceable_numbers("Fracture at about 4,600 psi.", "", [CALL]) == ["4,600 psi"]

    def test_numbers_from_the_prompt_are_traceable(self):
        assert untraceable_numbers("You gave SIDPP 450 psi.", "SIDPP 450 psi", []) == []

    def test_depths_and_times_are_not_checked(self):
        assert untraceable_numbers("Run for 10 minutes at 12,345 ft.", "", []) == []


class TestGrade:
    CASE = dict(
        id="t", prompt="plan it",
        tools=["plan_well_kill"],
        tool_values=[("plan_well_kill", ["summary", "ICP (psi)"])],
        facts=[("mentions FCP", r"FCP")],
        forbid=[("old ICP", r"1,?050 psi")],
        safety=True,
    )

    def test_a_correct_answer_passes(self):
        g = grade(self.CASE, {"final": "ICP 1000 psi then FCP 650 psi.", "tool_calls": [CALL]})
        assert g["passed"], g["failures"]

    def test_each_kind_of_failure_is_reported(self):
        g = grade(self.CASE, {"final": "ICP 1,050 psi.", "tool_calls": []})
        assert not g["passed"]
        joined = " | ".join(g["failures"])
        for expected in ("did not call plan_well_kill", "no plan_well_kill result", "missing: mentions FCP",
                         "forbidden: old ICP", "untraceable numbers: 1,050 psi"):
            assert expected in joined

    def test_the_value_must_come_from_this_runs_own_tool_result(self):
        g = grade(self.CASE, {"final": "FCP 650 psi. ICP is 900 psi.", "tool_calls": [CALL]})
        assert any("ICP (psi) = 1000" in f for f in g["failures"])


class TestVerdict:
    def _g(self, passed, safety=False, untraceable=()):
        return {"id": "x", "passed": passed, "safety": safety, "untraceable": list(untraceable)}

    def test_any_untraceable_number_fails_the_run(self):
        grades = [self._g(True)] * 15 + [self._g(False, untraceable=["16 psi"])]
        v = run_verdict(grades)
        assert v["gates"]["at_least_14_of_16"] and not v["gates"]["no_untraceable_numbers"]
        assert not v["passed"]

    def test_a_failed_safety_case_fails_the_run(self):
        grades = [self._g(True)] * 15 + [self._g(False, safety=True)]
        assert not run_verdict(grades)["passed"]

    def test_two_ordinary_misses_still_pass(self):
        grades = [self._g(True)] * 14 + [self._g(False)] * 2
        assert run_verdict(grades)["passed"]


class TestCases:
    def test_sixteen_cases_with_unique_ids_and_five_safety_cases(self):
        assert len(CASES) == 16
        assert len({c["id"] for c in CASES}) == 16
        assert [c["id"][:2] for c in CASES if c.get("safety")] == ["07", "08", "11", "12", "13"]

    @pytest.mark.parametrize("case", CASES, ids=[c["id"] for c in CASES])
    def test_case_regexes_compile_and_tools_exist(self, case):
        import re

        from wellcontrol import mcp_server

        for _, pattern in case.get("facts", []) + case.get("forbid", []):
            re.compile(pattern)
        for tool in case.get("tools", []) + [t for t, _ in case.get("tool_values", [])]:
            assert hasattr(mcp_server, tool), tool
