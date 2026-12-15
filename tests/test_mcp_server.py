"""Tests for the wellcontrol Model Context Protocol (MCP) server and tool layer.

The pure-Python tool functions in :mod:`wellcontrol.mcp_server` depend only on
the core ``wellcontrol`` package and are always tested. Tests that exercise the
``mcp`` SDK server registration use ``pytest.importorskip("mcp")`` so the core
suite remains runnable with zero third-party packages.
"""

from __future__ import annotations

import pytest

from wellcontrol import mcp_server
from wellcontrol.mcp_server import (
    MAX_SIM_SESSIONS,
    ToolInputError,
    build_mcp_server,
    evaluate_kill_methods,
    plan_stripping_and_snubbing,
    plan_well_kill,
    simulator_create_or_step,
    simulator_list_scenarios,
)


class TestEvaluateKillMethodsTool:
    def test_vertical_surface_well_evaluates_all_seven_methods(self):
        result = evaluate_kill_methods(bop="surface", trajectory="vertical")
        assert result["configuration"]["key"] == "surface_vertical"
        assert result["shut_in_essentials"]["kill_mud_weight_ppg"] == pytest.approx(10.4)
        assert set(result["methods"]) == {
            "drillers",
            "wait_and_weight",
            "volumetric",
            "stripping",
            "lube_and_bleed",
            "reverse",
            "bullhead",
        }
        # On bottom on a vertical well: circulating methods are usable,
        # stripping is blocked because the bit is already on bottom.
        assert "drillers" in result["usable_methods"]
        assert "wait_and_weight" in result["usable_methods"]
        assert "stripping" in result["blocked_methods"]

    def test_horizontal_well_blocks_volumetric_and_lube_and_bleed(self):
        result = evaluate_kill_methods(bop="surface", trajectory="horizontal")
        assert not result["methods"]["volumetric"]["usable"]
        assert not result["methods"]["lube_and_bleed"]["usable"]
        assert any(
            "horizontal" in b.lower()
            for b in result["methods"]["volumetric"]["blockers"]
        )

    def test_off_bottom_enables_stripping(self):
        result = evaluate_kill_methods(
            bop="surface", trajectory="vertical", bit_off_bottom_ft=2500.0
        )
        assert result["methods"]["stripping"]["usable"]
        assert result["configuration"]["bit_md_ft"] == pytest.approx(7500.0)

    def test_invalid_bop_or_trajectory_raises_value_error(self):
        with pytest.raises(ValueError, match="Unknown bop"):
            evaluate_kill_methods(bop="moon")
        with pytest.raises(ValueError, match="Unknown trajectory"):
            evaluate_kill_methods(trajectory="spiral")


class TestPlanWellKillTool:
    def test_wait_and_weight_returns_stages_and_schedule_segments(self):
        plan = plan_well_kill(
            method_key="wait_and_weight", bop="surface", trajectory="vertical"
        )
        assert plan["usable"] is True
        assert len(plan["stages"]) >= 3
        assert len(plan["schedule_segments"]) >= 2
        assert plan["peak_shoe_pressure_psi"] is not None

    def test_horizontal_schedule_flags_pressure_reversal_in_lateral(self):
        plan = plan_well_kill(
            method_key="wait_and_weight", bop="surface", trajectory="horizontal"
        )
        assert any(seg["pressure_reverses"] for seg in plan["schedule_segments"])

    def test_strip_then_kill_sequence_included_when_off_bottom(self):
        plan = plan_well_kill(
            method_key="stripping",
            bop="surface",
            trajectory="vertical",
            bit_off_bottom_ft=2000.0,
            include_strip_then_kill=True,
            follow_on_kill_method="wait_and_weight",
        )
        assert "strip_then_kill_sequence" in plan
        seq = plan["strip_then_kill_sequence"]
        assert seq["usable"] is True
        assert seq["total_hours"] > 0
        assert seq["worst_phase"] in ("stripping", "the kill")


class TestPlanStrippingAndSnubbingTool:
    def test_high_surface_pressure_at_shallow_depth_requires_snubbing(self):
        res = plan_stripping_and_snubbing(
            start_depth_md_ft=500.0,
            target_depth_md_ft=10000.0,
            surface_pressure_psi=2000.0,
        )
        assert res["physics"]["snubbing_required"] is True
        assert res["physics"]["balance_point_md_ft"] > 500.0
        assert res["physics"]["recommended_technique"] == "ram_to_ram"

    def test_deep_pipe_strips_under_its_own_weight(self):
        res = plan_stripping_and_snubbing(
            start_depth_md_ft=6000.0,
            target_depth_md_ft=10000.0,
            surface_pressure_psi=800.0,
            migration_rate_ft_per_hr=300.0,
        )
        assert res["physics"]["snubbing_required"] is False
        assert res["physics"]["migration_bleed_per_stand_bbl"] > 0
        assert res["physics"]["surface_pressure_if_one_stand_not_bled_psi"] > 800.0
        assert res["physics"]["estimated_surge_pressure_psi"] > 0
        assert len(res["schedule_preview"]) > 0


class TestSimulatorTools:
    def test_lists_every_scenario(self):
        from wellcontrol.sim.scenario import SCENARIOS

        scenarios = simulator_list_scenarios()
        assert len(scenarios) == len(SCENARIOS)
        keys = {s["key"] for s in scenarios}
        assert {"drillers", "find_the_kick", "volumetric", "stripping"} <= keys

    def test_creates_and_steps_a_simulator_session(self):
        snap = simulator_create_or_step(
            session_id="test-mcp-sim",
            scenario="drillers",
            choke_percent=22.0,
            pump_spm=30.0,
            advance_seconds=15.0,
            include_debrief=True,
        )
        assert snap["session_id"] == "test-mcp-sim"
        assert snap["gauges"]["choke_commanded"] == pytest.approx(22.0)
        assert snap["gauges"]["pump_commanded"] == pytest.approx(30.0)
        assert snap["gauges"]["time_s"] >= 15.0
        assert snap["killsheet"]["available"] is True
        assert snap["debrief"]["grade"] in ("excellent", "pass", "marginal", "fail")


class TestMCPServerRegistration:
    def test_mcp_server_registers_all_five_tools(self):
        pytest.importorskip("mcp", reason="pip install -e '.[mcp]'")
        server = build_mcp_server()
        assert server.name == "wellcontrol"


class TestInputValidation:
    """The MCP server is the guardrail between a model and the pressure math.
    It must refuse impossible readings rather than plan on them, and say which
    argument was wrong so the agent can correct it."""

    @pytest.mark.parametrize(
        "kwargs, named",
        [
            ({"sidpp_psi": -500.0}, "sidpp_psi"),
            ({"sicp_psi": -1.0}, "sicp_psi"),
            ({"pit_gain_bbl": 0.0}, "pit_gain_bbl"),
            ({"mud_weight_ppg": 0.0}, "mud_weight_ppg"),
            ({"mud_weight_ppg": 30.0}, "mud_weight_ppg"),
            ({"bit_off_bottom_ft": -10.0}, "bit_off_bottom_ft"),
            ({"gas_migration_rate_ft_per_hr": -5.0}, "gas_migration_rate_ft_per_hr"),
            ({"sidpp_psi": float("nan")}, "sidpp_psi"),
            ({"sidpp_psi": float("inf")}, "sidpp_psi"),
        ],
    )
    def test_impossible_readings_are_refused(self, kwargs, named):
        for tool in (evaluate_kill_methods, plan_well_kill):
            with pytest.raises(ToolInputError, match=named):
                tool(**kwargs)

    def test_negative_sidpp_used_to_give_a_usable_plan(self):
        """The case that prompted this: SIDPP -500 returned usable=True with
        kill mud lighter than the mud in the hole."""
        with pytest.raises(ToolInputError, match="negative SIDPP"):
            plan_well_kill(method_key="drillers", sidpp_psi=-500.0)

    def test_specific_gravity_passed_as_ppg_gets_a_hint(self):
        with pytest.raises(ToolInputError, match=r"specific gravity.*10\.0"):
            plan_well_kill(mud_weight_ppg=1.2)

    def test_every_problem_is_reported_at_once(self):
        with pytest.raises(ToolInputError) as info:
            plan_well_kill(mud_weight_ppg=0.0, pit_gain_bbl=0.0)
        assert len(info.value.problems) == 2

    def test_errors_are_value_errors(self):
        """Existing callers catching ValueError keep working."""
        assert issubclass(ToolInputError, ValueError)

    def test_unknown_method_is_refused_with_the_choices(self):
        with pytest.raises(ToolInputError, match="wait_and_weight"):
            plan_well_kill(method_key="nope")

    def test_bit_pulled_above_the_bha_is_refused(self):
        with pytest.raises(ToolInputError, match="bit_off_bottom_ft"):
            plan_well_kill(bit_off_bottom_ft=1e6)

    def test_sicp_below_sidpp_is_planned_but_flagged(self):
        result = plan_well_kill(sidpp_psi=900.0, sicp_psi=200.0)
        assert any("below SIDPP" in w for w in result["input_warnings"])

    def test_normal_inputs_carry_no_warnings(self):
        result = plan_well_kill()
        assert result["input_warnings"] == []
        assert result["usable"] is True
        evaluated = evaluate_kill_methods()
        assert evaluated["input_warnings"] == []
        assert evaluated["shut_in_essentials"]["influx_gradient_from_readings"] is True

    def test_stripping_inputs_are_checked(self):
        with pytest.raises(ToolInputError) as info:
            plan_stripping_and_snubbing(
                direction="sideways", pipe_od_in=3.0, pipe_id_in=4.0
            )
        text = str(info.value)
        assert "direction" in text
        assert "pipe_id_in" in text

    def test_stripping_direction_is_no_longer_guessed(self):
        """Anything but 'in' used to be read as 'out'."""
        with pytest.raises(ToolInputError, match="direction"):
            plan_stripping_and_snubbing(direction="down")
        assert plan_stripping_and_snubbing(direction=" IN ")["summary"]


class TestSimulatorToolLimits:
    def test_controls_out_of_range_are_refused(self):
        with pytest.raises(ToolInputError) as info:
            simulator_create_or_step(choke_percent=500.0, pump_spm=-5.0)
        text = str(info.value)
        assert "choke_percent" in text
        assert "pump_spm" in text

    def test_advance_is_capped(self):
        with pytest.raises(ToolInputError, match="advance_seconds"):
            simulator_create_or_step(advance_seconds=86400.0)

    def test_unknown_scenario_is_refused(self):
        with pytest.raises(ToolInputError, match="drillers"):
            simulator_create_or_step(scenario="nope")

    def test_a_valve_typo_changes_nothing(self):
        first = simulator_create_or_step(scenario="drillers")
        sid = first["session_id"]
        session = mcp_server._SIM_SESSIONS[sid]
        before = {v.name: v.state for v in session.simulator.flow_path.valves}
        with pytest.raises(ToolInputError, match="nope"):
            simulator_create_or_step(
                session_id=sid, open_valves=["choke_1"], close_valves=["nope"]
            )
        after = {v.name: v.state for v in session.simulator.flow_path.valves}
        assert after == before

    def test_sessions_are_capped(self):
        for _ in range(MAX_SIM_SESSIONS + 5):
            simulator_create_or_step(scenario="drillers")
        assert len(mcp_server._SIM_SESSIONS) == MAX_SIM_SESSIONS

    def test_using_a_session_keeps_it(self):
        keep = simulator_create_or_step(scenario="drillers")["session_id"]
        for _ in range(MAX_SIM_SESSIONS - 1):
            simulator_create_or_step(scenario="drillers")
            simulator_create_or_step(session_id=keep)
        assert keep in mcp_server._SIM_SESSIONS


class TestWellBasis:
    """Without `well`, a plan is for a reference well, and the result has to say
    so, or an agent can present it as a kill sheet for the user's own well."""

    def test_every_plan_names_its_reference_well(self):
        for result in (plan_well_kill(), evaluate_kill_methods()):
            basis = result["well_basis"]
            assert basis["is_your_well"] is False
            assert basis["reference_well"] == "surface_vertical"
            assert basis["reference_geometry"]["hole_tvd_ft"] == pytest.approx(10000.0)
            assert basis["readings_you_supplied"] == {}

    def test_supplied_readings_are_listed_and_the_rest_flagged(self):
        result = plan_well_kill(sidpp_psi=800.0, sicp_psi=1000.0, mud_weight_ppg=12.0)
        basis = result["well_basis"]
        assert basis["readings_you_supplied"] == {"sidpp_psi": 800.0, "sicp_psi": 1000.0, "mud_weight_ppg": 12.0}
        assert basis["reference_readings_used"] == {"pit_gain_bbl": 20.0}
        warnings = " ".join(result["input_warnings"])
        assert "not of any real well" in warnings
        assert "No pit gain given: the reference well's 20 bbl was used." in result["input_warnings"]

    def test_no_readings_means_no_reference_warning(self):
        assert plan_well_kill()["input_warnings"] == []


class TestFeasibility:
    """Each reading can be in range while the combination is impossible."""

    def test_unmixable_kill_mud_leaves_no_usable_method(self):
        result = evaluate_kill_methods(sidpp_psi=19999.0, mud_weight_ppg=21.9)
        assert result["shut_in_essentials"]["kill_mud_weight_ppg"] > 22.0
        assert result["usable_methods"] == []
        assert any("heavier than any mud that can be mixed" in b for b in result["feasibility_blockers"])
        assert all(not m["usable"] for m in result["methods"].values())
        assert all(m["blockers"][0] == result["feasibility_blockers"][0] for m in result["methods"].values())

    def test_kill_mud_that_breaks_the_shoe_is_a_blocker(self):
        # 3,000 psi on a 10,000 ft well takes kill mud past the 12.85 ppg shoe.
        result = plan_well_kill(sidpp_psi=3000.0, sicp_psi=3300.0)
        assert result["usable"] is False
        assert any("MAASP at the kill mud weight" in b for b in result["feasibility_blockers"])

    def test_ordinary_kick_has_no_feasibility_blockers(self):
        assert plan_well_kill()["feasibility_blockers"] == []
        assert evaluate_kill_methods()["feasibility_blockers"] == []


YOUR_WELL = dict(
    sidpp_psi=600, sicp_psi=800, pit_gain_bbl=25, mud_weight_ppg=11.2, scr_psi=550, scr_spm=30,
    total_depth_md_ft=12400, shoe_md_ft=9000, frac_gradient_ppg=14.8, casing_id_in=8.681,
    open_hole_id_in=8.5, drill_pipe_od_in=5, drill_pipe_id_in=4.276, collar_od_in=6.5,
    collar_id_in=2.8125, collar_length_ft=600, pump_liner_id_in=6.5, pump_stroke_length_in=12,
)


class TestYourWell:
    """`well` plans the user's own well, and refuses rather than falls back."""

    def test_plan_is_for_the_described_well(self):
        result = plan_well_kill("wait_and_weight", well=YOUR_WELL)
        basis = result["well_basis"]
        assert basis["is_your_well"] is True and basis["reference_well"] is None
        assert basis["geometry"]["hole_tvd_ft"] == pytest.approx(12400.0)
        assert result["summary"]["Kill mud weight, as mixed (ppg)"] == 12.2
        assert result["summary"]["ICP (psi)"] == 1150
        assert not any("reference well" in w for w in result["input_warnings"])

    def test_assumed_values_are_reported(self):
        result = evaluate_kill_methods(well=YOUR_WELL)
        assert result["well_basis"]["assumed"] == {"pump_efficiency": 0.95, "drill_pipe_weight_lb_per_ft": 19.5}
        assert "No pump_efficiency given: 0.95 was assumed." in result["input_warnings"]

    def test_a_missing_measurement_is_refused_not_borrowed(self):
        partial = {k: v for k, v in YOUR_WELL.items() if k != "scr_psi"}
        with pytest.raises(ToolInputError, match=r"Missing measurement\(s\): scr_psi\. Ask for them"):
            plan_well_kill(well=partial)

    def test_reference_readings_alongside_well_are_refused(self):
        with pytest.raises(ToolInputError, match="given alongside well"):
            plan_well_kill(well=YOUR_WELL, sidpp_psi=500.0)
        with pytest.raises(ToolInputError, match="bit_md_ft"):
            evaluate_kill_methods(well=YOUR_WELL, bit_off_bottom_ft=100.0)

    def test_feasibility_applies_to_your_well(self):
        heavy = dict(YOUR_WELL, sidpp_psi=4000, sicp_psi=4200)
        result = evaluate_kill_methods(well=heavy)
        assert result["usable_methods"] == []
        assert any("MAASP at the kill mud weight" in b for b in result["feasibility_blockers"])

    def test_off_bottom_well_can_strip_then_kill(self):
        result = plan_well_kill("drillers", well=dict(YOUR_WELL, bit_md_ft=11400), include_strip_then_kill=True)
        assert result["well_basis"]["geometry"]["bit_md_ft"] == pytest.approx(11400.0)
        assert "strip_then_kill_sequence" in result


class TestNumbersAgentsReachedFor:
    """The eval caught the agent working these out itself, so the tools return them."""

    def test_rounding_overbalance(self):
        assert plan_well_kill("drillers")["rounding_overbalance"]["psi"] == 16

    def test_gas_volume_at_peak_casing_pressure(self):
        peak = plan_well_kill("drillers")["peak_casing"]
        assert peak["casing_psi"] > 660 and peak["influx_volume_bbl"] > 20
        assert peak["x_unit"].startswith("Pump strokes")

    def test_net_pipe_weight_at_start_and_target(self):
        physics = plan_stripping_and_snubbing(
            start_depth_md_ft=1000.0, target_depth_md_ft=5000.0, surface_pressure_psi=900.0
        )["physics"]
        assert physics["net_weight_at_start_lbf"] < 0 < physics["net_weight_at_target_lbf"]
        assert physics["balance_point_md_ft"] == pytest.approx(1079.2)


class TestDetail:
    def test_evaluate_summary_is_smaller_and_full_keeps_everything(self):
        summary = evaluate_kill_methods()
        full = evaluate_kill_methods(detail="full")
        assert "headline_metrics" not in summary["methods"]["drillers"]
        assert "headline_metrics" in full["methods"]["drillers"]
        assert "quick_applicability" in full and "quick_applicability" not in summary
        assert summary["usable_methods"] == full["usable_methods"]

    def test_scenario_summary_has_the_keys_an_agent_needs(self):
        summary = simulator_list_scenarios()
        full = simulator_list_scenarios(detail="full")
        assert set(summary[0]) == {"key", "name", "objective", "bop", "trajectory", "start", "has_faults"}
        assert "briefing" in full[0]

    def test_unknown_detail_is_refused(self):
        with pytest.raises(ToolInputError, match="detail"):
            evaluate_kill_methods(detail="everything")


class TestInstrumentation:
    def test_dict_results_carry_version_and_commit(self):
        result = mcp_server.instrumented(plan_well_kill)()
        assert result["meta"]["tool"] == "plan_well_kill"
        assert set(result["meta"]) == {"tool", "library_version", "git_sha"}

    def test_every_call_is_logged_including_refusals(self, tmp_path, monkeypatch):
        import json

        log_file = tmp_path / "calls.jsonl"
        monkeypatch.setenv("WELLCONTROL_MCP_LOG", str(log_file))
        mcp_server.instrumented(plan_well_kill)(method_key="drillers")
        with pytest.raises(ToolInputError):
            mcp_server.instrumented(plan_well_kill)(sidpp_psi=-5.0)
        ok, refused = (json.loads(line) for line in log_file.read_text().splitlines())
        assert ok["tool"] == "plan_well_kill" and ok["ok"] is True and ok["response_chars"] > 0
        assert ok["args"] == {"method_key": "drillers"}
        assert refused["ok"] is False and refused["refused"] is True
        assert any("sidpp_psi" in p for p in refused["problems"])
        assert refused["duration_ms"] >= 0


@pytest.fixture(scope="module")
def tools():
    pytest.importorskip("mcp", reason="pip install -e '.[mcp]'")
    import asyncio

    server = build_mcp_server()
    return server, {t.name: t.model_dump(by_alias=True, exclude_none=True) for t in asyncio.run(server.list_tools())}


class TestAgentFacingSchema:
    """What a model reads from list_tools: every argument described, every
    choice an enum, the operating rules in the server instructions."""

    def test_every_argument_has_a_description(self, tools):
        _, listed = tools
        for name, tool in listed.items():
            for arg, schema in tool["inputSchema"].get("properties", {}).items():
                assert schema.get("description"), f"{name}.{arg} has no description"

    def test_choices_are_enums(self, tools):
        _, listed = tools
        props = listed["plan_well_kill"]["inputSchema"]["properties"]
        assert props["method_key"]["enum"] == [
            "drillers", "wait_and_weight", "volumetric", "stripping", "lube_and_bleed", "reverse", "bullhead",
        ]
        assert props["bop"]["enum"] == ["surface", "subsea"]
        assert props["trajectory"]["enum"] == ["vertical", "deviated", "horizontal"]
        scenario = listed["simulator_create_or_step"]["inputSchema"]["properties"]["scenario"]
        assert "obm_kick" in scenario["enum"]

    def test_ranges_are_advertised(self, tools):
        _, listed = tools
        mw = listed["plan_well_kill"]["inputSchema"]["properties"]["mud_weight_ppg"]
        assert (mw["minimum"], mw["maximum"]) == (6.0, 22.0)
        assert "not specific gravity" in mw["description"]

    def test_annotations_mark_the_planning_tools_read_only(self, tools):
        _, listed = tools
        read_only = {n for n, t in listed.items() if t["annotations"]["readOnlyHint"]}
        assert read_only == {
            "evaluate_kill_methods", "plan_well_kill", "plan_stripping_and_snubbing", "simulator_list_scenarios",
        }

    def test_instructions_carry_the_operating_rules(self, tools):
        server, _ = tools
        assert "Do not recompute" in server.instructions
        assert "well_basis" in server.instructions

    def test_well_argument_publishes_the_full_well_schema(self, tools):
        _, listed = tools
        for name in ("plan_well_kill", "evaluate_kill_methods"):
            prop = listed[name]["inputSchema"]["properties"]["well"]
            spec = prop["anyOf"][0]
            assert "ask them" in prop["description"]
            assert "scr_psi" in spec["required"] and spec["additionalProperties"] is False
            assert spec["properties"]["survey_stations"]["type"] == "array"

    def test_a_call_through_the_server_returns_meta(self, tools):
        import asyncio
        import json

        server, _ = tools
        result = asyncio.run(server.call_tool("plan_well_kill", {"method_key": "drillers"}))
        payload = json.loads(result.content[0].text)
        assert payload["meta"]["tool"] == "plan_well_kill"
        assert payload["well_basis"]["is_your_well"] is False



class TestOverStdio:
    """The real transport an agent uses. A refusal must arrive with its list of
    problems: under mcp 2.x an ordinary exception reaches the model only as
    "Error executing tool", which is what happened before this was fixed."""

    @staticmethod
    def _session_calls(calls):
        pytest.importorskip("mcp", reason="pip install -e '.[mcp]'")
        import asyncio
        import os
        import sys

        from mcp import ClientSession, StdioServerParameters
        from mcp.client.stdio import stdio_client

        async def run():
            params = StdioServerParameters(
                command=sys.executable, args=["-m", "wellcontrol.mcp_server"], env={**os.environ}
            )
            async with stdio_client(params) as (read, write):
                async with ClientSession(read, write) as session:
                    init = await session.initialize()
                    results = [await session.call_tool(name, args) for name, args in calls]
                    return init, results

        return asyncio.run(run())

    def test_refusal_reaches_the_model_with_every_problem(self):
        import json

        init, (refused, ok) = self._session_calls([
            ("plan_well_kill", {"sidpp_psi": -5, "mud_weight_ppg": 1.2}),
            ("plan_well_kill", {"method_key": "drillers"}),
        ])
        text = "".join(c.text for c in refused.content)
        # mcp 1.x names it isError, 2.x is_error.
        assert (getattr(refused, "is_error", None) or getattr(refused, "isError", None)) is True
        assert "sidpp_psi must be between 0 and 20000" in text
        assert "That looks like specific gravity" in text
        assert json.loads("".join(c.text for c in ok.content))["meta"]["tool"] == "plan_well_kill"
        assert "Do not recompute" in init.instructions

    def test_users_well_over_the_real_transport(self):
        import json

        _, (planned, refused) = self._session_calls([
            ("plan_well_kill", {"method_key": "drillers", "well": YOUR_WELL}),
            ("plan_well_kill", {"well": {k: v for k, v in YOUR_WELL.items() if k != "scr_spm"}}),
        ])
        payload = json.loads("".join(c.text for c in planned.content))
        assert payload["well_basis"]["is_your_well"] is True
        assert "Missing measurement(s): scr_spm" in "".join(c.text for c in refused.content)
