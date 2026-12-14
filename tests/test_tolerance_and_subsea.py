"""Kick tolerance, MAASP and subsea correction tests."""

import pytest

from wellcontrol import examples
from wellcontrol.subsea import (
    SubseaGeometry,
    choke_line_friction_excess,
    choke_line_friction_measured,
    dynamic_casing_pressure,
    scr_through_riser_from_choke_line,
    subsea_initial_circulating_pressure,
    hydrostatic_loss_on_disconnect,
    pressure_at_wellhead,
    riser_margin_ppg,
    subsea_maasp,
)
from wellcontrol.tolerance import (
    KickTolerance,
    frac_gradient_from_leak_off,
    frac_pressure_at_shoe,
    maasp,
)


# --------------------------------------------------------------------------
# Formation strength
# --------------------------------------------------------------------------

class TestFormationStrength:
    def test_frac_gradient_from_lot(self):
        """9.0 ppg mud, 1400 psi leak-off at a 7000 ft shoe:
        9.0 + 1400 / (0.052 x 7000) = 9.0 + 3.846 = 12.846 ppg
        """
        assert frac_gradient_from_leak_off(9.0, 1400.0, 7000.0) == (
            pytest.approx(12.8462, abs=0.001)
        )

    def test_frac_pressure_cross_checks(self):
        """0.052 x 9.0 x 7000 + 1400 = 3276 + 1400 = 4676 psi"""
        fg = frac_gradient_from_leak_off(9.0, 1400.0, 7000.0)
        assert frac_pressure_at_shoe(fg, 7000.0) == pytest.approx(4676.0, abs=0.1)

    def test_zero_shoe_depth_is_rejected(self):
        with pytest.raises(ValueError, match="must be positive"):
            frac_gradient_from_leak_off(9.0, 1400.0, 0.0)


class TestMaasp:
    def test_maasp(self):
        """(12.846 - 9.6) x 0.052 x 7000 = 1181.6, reported as 1181.

        MAASP is a limit, so it rounds DOWN to a whole psi. Rounding up would
        claim margin the well does not have.
        """
        assert maasp(12.8462, 9.6, 7000.0) == 1181

    def test_maasp_returns_a_whole_number(self):
        assert isinstance(maasp(12.8462, 9.6, 7000.0), int)

    def test_max_allowable_mud_weight_rounds_down(self):
        """12.8462 gives an MAMW of 12.8, not 12.9."""
        from wellcontrol.tolerance import max_allowable_mud_weight

        assert max_allowable_mud_weight(12.8462) == pytest.approx(12.8)

    def test_maasp_falls_as_mud_weight_rises(self):
        """Weighting up to kill the well eats the margin needed to kill it."""
        before = maasp(12.8462, 9.6, 7000.0)
        after = maasp(12.8462, 10.37, 7000.0)
        assert after < before
        assert before - after == pytest.approx(0.77 * 0.052 * 7000.0, abs=1.0)


# --------------------------------------------------------------------------
# Kick tolerance
# --------------------------------------------------------------------------

class TestKickTolerance:
    def test_frac_pressure(self):
        kt = examples.vertical_land_well_kick_tolerance()
        assert kt.frac_pressure_psi == pytest.approx(4676.0, abs=0.5)

    def test_max_formation_pressure(self):
        """4676 + 0.052 x 9.6 x 3000 = 4676 + 1497.6 = 6173.6 psi"""
        kt = examples.vertical_land_well_kick_tolerance()
        assert kt.max_formation_pressure_psi == pytest.approx(6173.6, abs=0.5)

    def test_kick_intensity(self):
        """6173.6 / 520 - 9.6 = 11.872 - 9.6 = 2.272 ppg"""
        kt = examples.vertical_land_well_kick_tolerance()
        assert kt.kick_intensity_ppg == pytest.approx(2.272, abs=0.005)

    def test_max_influx_height(self):
        """(4676 - 5392 + 0.4992 x 3000) / (0.4992 - 0.1)
        = 781.6 / 0.3992 = 1957.9 ft
        """
        kt = examples.vertical_land_well_kick_tolerance()
        assert kt.max_influx_height_ft(5392.0) == pytest.approx(1957.9, abs=2.0)

    def test_gas_expands_so_the_safe_volume_at_bottom_is_smaller(self):
        """The volume that is safe at the shoe is larger than the volume that
        is safe when taken, because the gas expands on the way up.
        """
        kt = examples.vertical_land_well_kick_tolerance()
        at_shoe = kt.max_influx_volume_at_shoe_bbl(5392.0)
        at_td = kt.max_influx_volume_at_td_bbl(5392.0)
        assert at_td < at_shoe

    def test_max_influx_volume_at_td(self):
        """1957.9 ft x 0.0489215 bbl/ft = 95.78 bbl at the shoe.
        Boyle back to bottom: 95.78 x (4676 + 97.9 + 14.7) / (5392 + 14.7)
        = 95.78 x 0.8857 = 84.8 bbl
        """
        kt = examples.vertical_land_well_kick_tolerance()
        assert kt.max_influx_volume_at_td_bbl(5392.0) == pytest.approx(84.8, abs=1.0)

    def test_bigger_kick_intensity_means_smaller_tolerable_gain(self):
        kt = examples.vertical_land_well_kick_tolerance()
        assert kt.max_pit_gain_bbl(1.5) < kt.max_pit_gain_bbl(0.5)

    def test_shoe_below_td_is_rejected(self):
        with pytest.raises(ValueError, match="shoe must be above total depth"):
            KickTolerance(
                mud_weight_ppg=9.6,
                frac_gradient_ppg=12.8,
                shoe_tvd_ft=10000.0,
                hole_tvd_ft=7000.0,
                annular_capacity_at_shoe_bbl_per_ft=0.05,
                annular_capacity_at_td_bbl_per_ft=0.03,
            )

    def test_mud_above_frac_gradient_is_rejected(self):
        with pytest.raises(ValueError, match="no kick tolerance"):
            KickTolerance(
                mud_weight_ppg=13.0,
                frac_gradient_ppg=12.8,
                shoe_tvd_ft=7000.0,
                hole_tvd_ft=10000.0,
                annular_capacity_at_shoe_bbl_per_ft=0.05,
                annular_capacity_at_td_bbl_per_ft=0.03,
            )

    def test_formation_pressure_above_the_limit_is_rejected(self):
        kt = examples.vertical_land_well_kick_tolerance()
        with pytest.raises(ValueError, match="no kick tolerance at this depth"):
            kt.max_influx_height_ft(7000.0)

    def test_summary_includes_volumes_when_given_a_pressure(self):
        kt = examples.vertical_land_well_kick_tolerance()
        assert "Max influx volume when taken (bbl)" not in kt.summary()
        assert "Max influx volume when taken (bbl)" in kt.summary(5392.0)


# --------------------------------------------------------------------------
# Subsea
# --------------------------------------------------------------------------

class TestSubseaGeometry:
    def test_mudline_depth(self):
        geom = examples.deepwater_geometry()
        assert geom.mudline_tvd_ft == pytest.approx(5075.0)

    def test_seawater_hydrostatic(self):
        """0.052 x 8.55 x 5000 = 2223 psi"""
        geom = examples.deepwater_geometry()
        assert geom.seawater_hydrostatic_psi == pytest.approx(2223.0)


class TestChokeLine:
    def test_measured_friction_is_the_difference(self):
        assert choke_line_friction_measured(900.0, 1250.0) == pytest.approx(350.0)

    def test_choke_line_reading_below_riser_is_rejected(self):
        with pytest.raises(ValueError, match="not physical"):
            choke_line_friction_measured(1250.0, 900.0)

    # Subsea start-up, as the rig does it: bring the pump up holding the static
    # kill line gauge at SICP (the choke gauge falls to SICP - CLFP), then swap
    # to the drill pipe gauge, which reads SIDPP + SCR through the riser.

    def test_icp_does_not_subtract_friction(self):
        """500 + 900 = 1400 psi. Friction comes off the casing, not ICP."""
        assert subsea_initial_circulating_pressure(500.0, 900.0, 350.0, 664.0) == (
            pytest.approx(1400.0)
        )

    def test_choke_line_scr_gives_the_same_icp(self):
        """SIDPP + (SCR_choke - CLFP) = 500 + (1250 - 350) = 1400 psi."""
        scr = scr_through_riser_from_choke_line(1250.0, 350.0)
        assert scr == pytest.approx(900.0)
        assert subsea_initial_circulating_pressure(500.0, scr, 350.0, 664.0) == (
            pytest.approx(1400.0)
        )

    def test_choke_line_scr_below_friction_is_rejected(self):
        with pytest.raises(ValueError, match="not physical"):
            scr_through_riser_from_choke_line(300.0, 350.0)

    def test_friction_above_sicp_lands_on_the_well(self):
        """CLFP 350 > SICP 200: ICP = 500 + 900 + (350 - 200) = 1550 psi."""
        assert subsea_initial_circulating_pressure(500.0, 900.0, 350.0, 200.0) == (
            pytest.approx(1550.0)
        )

    def test_dynamic_casing_and_excess(self):
        assert dynamic_casing_pressure(664.0, 350.0) == pytest.approx(314.0)
        assert choke_line_friction_excess(664.0, 350.0) == 0.0
        assert dynamic_casing_pressure(200.0, 350.0) == 0.0
        assert choke_line_friction_excess(200.0, 350.0) == pytest.approx(150.0)

    def test_kill_sheet_leaves_icp_and_fcp_alone(self):
        with_clf = examples.deepwater_kill_sheet(350.0)
        without = examples.deepwater_kill_sheet(0.0)
        assert with_clf.initial_circulating_pressure_psi == pytest.approx(1400.0)
        assert with_clf.initial_circulating_pressure_psi == pytest.approx(
            without.initial_circulating_pressure_psi
        )
        assert with_clf.final_circulating_pressure_psi == pytest.approx(
            without.final_circulating_pressure_psi
        )

    def test_kill_sheet_takes_friction_off_the_casing(self):
        sheet = examples.deepwater_kill_sheet(350.0)
        assert sheet.dynamic_casing_pressure_psi == pytest.approx(664.0 - 350.0)
        assert "kill line" in sheet.startup_instruction()

    def test_kill_sheet_carries_startup_excess(self):
        """With CLFP above SICP the excess is on ICP, schedule and FCP alike."""
        from dataclasses import replace

        base = examples.deepwater_kill_sheet(0.0)
        sheet = replace(base, choke_line_friction_psi=base.sicp_psi + 100.0)
        assert sheet.startup_choke_line_excess_psi == pytest.approx(100.0)
        assert sheet.initial_circulating_pressure_psi == pytest.approx(
            base.initial_circulating_pressure_psi + 100.0
        )
        assert sheet.final_circulating_pressure_psi == pytest.approx(
            base.final_circulating_pressure_psi + 100.0
        )
        first = sheet.schedule_by_depth(10)[0].drill_pipe_pressure_psi
        assert first == pytest.approx(
            base.schedule_by_depth(10)[0].drill_pipe_pressure_psi + 100.0, abs=1
        )


class TestRiserMargin:
    def test_riser_margin(self):
        """(12.5 x 15000 - 8.55 x 5000) / (15000 - 5075) - 12.5
        = (187500 - 42750) / 9925 - 12.5
        = 14.584 - 12.5 = 2.084 ppg
        """
        geom = examples.deepwater_geometry()
        assert riser_margin_ppg(12.5, 15000.0, geom) == pytest.approx(2.084, abs=0.005)

    def test_hydrostatic_loss_on_disconnect(self):
        """Connected:    0.052 x 12.5 x 15000 = 9750 psi
        Disconnected: 0.052 x 12.5 x 9925 + 0.052 x 8.55 x 5000
                    = 6451.25 + 2223 = 8674.25 psi
        Loss = 1075.75 psi
        """
        geom = examples.deepwater_geometry()
        assert hydrostatic_loss_on_disconnect(12.5, 15000.0, geom) == (
            pytest.approx(1075.75, abs=0.5)
        )

    def test_riser_margin_grows_with_water_depth(self):
        shallow = SubseaGeometry(air_gap_ft=75.0, water_depth_ft=500.0)
        deep = SubseaGeometry(air_gap_ft=75.0, water_depth_ft=8000.0)
        assert riser_margin_ppg(12.5, 15000.0, deep) > riser_margin_ppg(
            12.5, 15000.0, shallow
        )

    def test_formation_above_the_mudline_is_rejected(self):
        geom = examples.deepwater_geometry()
        with pytest.raises(ValueError, match="at or above the mudline"):
            riser_margin_ppg(12.5, 4000.0, geom)


class TestSubseaPressures:
    def test_subsea_maasp(self):
        assert subsea_maasp(14.0, 12.5, 11000.0) == pytest.approx(858.0, abs=0.5)

    def test_pressure_at_the_stack_includes_the_column_above_it(self):
        """1000 psi at the rig floor plus 0.052 x 12.5 x 5075 = 3298.75 psi
        of mud gives 4298.75 psi at the BOP.
        """
        geom = examples.deepwater_geometry()
        assert pressure_at_wellhead(1000.0, 12.5, geom) == pytest.approx(
            4298.75, abs=0.5
        )


class TestSubseaPlanOnTheReferenceWell:
    """The numbers chapter 9 quotes, from the plan rather than a formula."""

    @pytest.fixture
    def well(self):
        from wellcontrol.wellconfig import BOPLocation, Trajectory, WellConfiguration

        return examples.well_state(
            WellConfiguration(BOPLocation.SUBSEA, Trajectory.VERTICAL)
        )

    def test_start_up_takes_friction_off_the_casing(self, well):
        from wellcontrol.methods import plan_kill

        plan = plan_kill(well, "wait_and_weight")
        assert plan.trace[0].drill_pipe_psi == pytest.approx(1400.0, abs=1)
        assert plan.trace[0].casing_psi == pytest.approx(314.0, abs=1)
        assert plan.summary["ICP (psi)"] == 1400
        assert "kill line" in plan.stages[1].description

    def test_late_kill_friction_lands_on_the_well(self, well):
        from wellcontrol.methods import plan_kill

        plan = plan_kill(well, "wait_and_weight")
        assert plan.summary["Choke fully open from stroke"] == 10571
        assert plan.summary["Max extra BHP from choke line friction (psi)"] == 350
        assert plan.summary["Margin at shoe (psi)"] == 39
        assert any("choke is fully open" in w for w in plan.applicability.warnings)

    def test_reverse_circulation_adds_line_friction_to_pump_pressure(self, well):
        """Pumping down a subsea line loses its friction upstream of the
        stack: the pump works harder, the well does not see it."""
        from dataclasses import replace

        from wellcontrol.methods import plan_kill

        with_clf = plan_kill(well, "reverse")
        without = plan_kill(replace(well, choke_line_friction_psi=0.0), "reverse")
        # Same subsea well, with and without the 350 psi of line friction.
        assert with_clf.trace[0].casing_psi - without.trace[0].casing_psi == (
            pytest.approx(350.0, abs=1)
        )
        assert with_clf.peak_shoe_pressure_psi == pytest.approx(
            without.peak_shoe_pressure_psi, abs=1
        )
