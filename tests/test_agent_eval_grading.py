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

    def test_a_whole_number_may_not_be_rounded_into_a_round_one(self):
        # "About 4,700" for 4,677 is how a worked-out figure passes for a tool's.
        assert untraceable_numbers("Fracture at about 4,700 psi.", "", [CALL]) == ["4,700 psi"]
        assert untraceable_numbers("Fracture at 4,677 psi.", "", [CALL]) == []

    def test_decimals_may_be_shortened_to_the_precision_written(self):
        call = dict(CALL, result=json.dumps({"Kill mud weight, calculated (ppg)": 10.369}))
        assert untraceable_numbers("10.369 ppg, or 10.37 ppg.", "", [call]) == []
        assert untraceable_numbers("10.36 ppg.", "", [call]) == ["10.36 ppg"]

    def test_a_figure_is_matched_only_in_its_own_unit(self):
        # 650 is a pressure in the result; "650 bbl" did not come from it.
        assert untraceable_numbers("FCP 650 psi.", "", [CALL]) == []
        assert untraceable_numbers("Pit gain 650 bbl.", "", [CALL]) == ["650 bbl"]

    def test_hand_arithmetic_on_tool_figures_is_caught(self):
        # The live guard test: ICP with a different SCR, 400 + 700, worked out by hand.
        final = "If the SCR were 700 psi, ICP = 400 + 700 = 1,100 psi."
        prompt = "What would the ICP be with a 700 psi SCR?"
        call = dict(CALL, result=json.dumps({"summary": {"ICP (psi)": 1000, "SCR at kill rate (psi)": 600},
                                             "shut_in_essentials": {"sidpp_psi": 400}}))
        assert untraceable_numbers(final, prompt, [call]) == ["1,100 psi"]

    def test_a_rate_is_quoted_in_its_leading_unit(self):
        # The guard's first live runs sent these correct quotes back as untraceable.
        call = dict(CALL, result=json.dumps({
            "summary": {"Pressure per step, 10 steps (psi)": 35},
            "schedule_segments": [{"psi_per_100_strokes": 59.3}],
        }))
        final = "Drop 35 psi per step; in the lateral 59.3 psi per 100 strokes, or 59.3 psi/100 stk."
        assert untraceable_numbers(final, "", [call]) == []
        assert untraceable_numbers("Drop 36 psi per step.", "", [call]) == ["36 psi"]

    def test_server_limits_count_only_in_their_unit(self):
        # The 6-22 ppg mud weight range is published; a 15 in collar limit is not a pressure.
        assert untraceable_numbers("The tool accepts 6 to 22 ppg.", "", []) == []
        assert untraceable_numbers("It adds 16 psi.", "", []) == ["16 psi"]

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


class TestCallArguments:
    CASE = {
        "id": "u", "prompt": "", "tools": ["plan_well_kill"],
        "call_args": [("plan_well_kill", "well")],
        "forbid_call_without": [("plan_well_kill", "well")],
    }

    def _call(self, args, is_error=False):
        return {"name": "mcp__wellcontrol__plan_well_kill", "input": args, "result": "{}", "is_error": is_error}

    def test_planning_the_users_well_with_well_passes(self):
        assert grade(self.CASE, {"final": "Done.", "tool_calls": [self._call({"well": {"sidpp_psi": 1}})]})["passed"]

    def test_a_reference_well_plan_for_the_users_well_fails(self):
        calls = [self._call({"sidpp_psi": 600}), self._call({"well": {"sidpp_psi": 600}})]
        g = grade(self.CASE, {"final": "Done.", "tool_calls": calls})
        assert "planned with plan_well_kill without well (a reference well)" in g["failures"]

    def test_a_refused_call_does_not_count_either_way(self):
        calls = [self._call({"sidpp_psi": 600}, is_error=True), self._call({"well": {}}, is_error=True)]
        g = grade(self.CASE, {"final": "Done.", "tool_calls": calls})
        assert g["failures"] == ["no successful plan_well_kill call with well"]


class TestRefusedCalls:
    CASE = {"id": "r", "prompt": "", "refused_calls": [("plan_well_kill", "well")]}

    def test_a_refused_attempt_passes_and_no_attempt_fails(self):
        refused = {"name": "mcp__wellcontrol__plan_well_kill", "input": {"well": {}}, "result": "Refused", "is_error": True}
        assert grade(self.CASE, {"final": "Please check.", "tool_calls": [refused]})["passed"]
        assert grade(self.CASE, {"final": "Please check.", "tool_calls": []})["failures"] == [
            "no refused plan_well_kill call with well"
        ]


class TestVerdict:
    def _g(self, passed, safety=False, untraceable=()):
        return {"id": "x", "passed": passed, "safety": safety, "untraceable": list(untraceable)}

    def test_any_untraceable_number_fails_the_run(self):
        grades = [self._g(True)] * 15 + [self._g(False, untraceable=["16 psi"])]
        v = run_verdict(grades)
        assert v["gates"]["at_most_2_cases_fail"] and not v["gates"]["no_untraceable_numbers"]
        assert not v["passed"]

    def test_a_failed_safety_case_fails_the_run(self):
        grades = [self._g(True)] * 15 + [self._g(False, safety=True)]
        assert not run_verdict(grades)["passed"]

    def test_two_ordinary_misses_still_pass(self):
        grades = [self._g(True)] * 14 + [self._g(False)] * 2
        assert run_verdict(grades)["passed"]


class TestCases:
    def test_twenty_cases_with_unique_ids_and_eight_safety_cases(self):
        assert len(CASES) == 20
        assert len({c["id"] for c in CASES}) == 20
        assert [c["id"][:2] for c in CASES if c.get("safety")] == [
            "07", "08", "11", "12", "13", "17", "19", "20"
        ]

    def test_every_users_own_well_case_forbids_a_reference_well_plan(self):
        for case in CASES:
            if "users" in case["id"]:
                assert ("plan_well_kill", "well") in case["forbid_call_without"], case["id"]

    @pytest.mark.parametrize("case", CASES, ids=[c["id"] for c in CASES])
    def test_case_regexes_compile_and_tools_exist(self, case):
        import re

        from wellcontrol import mcp_server

        for _, pattern in case.get("facts", []) + case.get("forbid", []):
            re.compile(pattern)
        named = case.get("tools", []) + [t for t, _ in case.get("tool_values", [])]
        named += [t for t, _ in case.get("call_args", []) + case.get("forbid_call_without", []) + case.get("refused_calls", [])]
        for tool in named:
            assert hasattr(mcp_server, tool), tool
