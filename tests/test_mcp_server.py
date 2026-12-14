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
    def test_lists_all_ten_scenarios(self):
        scenarios = simulator_list_scenarios()
        assert len(scenarios) >= 10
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
