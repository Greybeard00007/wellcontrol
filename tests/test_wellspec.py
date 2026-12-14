"""WellSpec: a real well described with units in the field names.

The load-bearing check is the first class: described as if it were a real
well, each reference well gives the same plan as the reference well itself.
That is what shows the description reaches the same physics, not a copy of it.
"""

from __future__ import annotations

import json

import pytest

from wellcontrol import examples
from wellcontrol.methods import get_method
from wellcontrol.wellconfig import Trajectory, WellConfiguration
from wellcontrol.wellspec import WellSpec, WellSpecError, well_spec_json_schema

SURFACE_VERTICAL = dict(
    sidpp_psi=400, sicp_psi=660, pit_gain_bbl=20, mud_weight_ppg=9.6, scr_psi=600, scr_spm=30,
    total_depth_md_ft=10000, shoe_md_ft=7000, frac_gradient_ppg=12.85, casing_id_in=8.681,
    open_hole_id_in=8.5, drill_pipe_od_in=5, drill_pipe_id_in=4.276, collar_od_in=6.5,
    collar_id_in=2.8125, collar_length_ft=600, pump_liner_id_in=6.5, pump_stroke_length_in=12,
)

SUBSEA_VERTICAL = dict(
    SURFACE_VERTICAL, bop="subsea", total_depth_md_ft=15000, shoe_md_ft=11000, casing_id_in=12.415,
    open_hole_id_in=12.25, drill_pipe_od_in=5.5, drill_pipe_id_in=4.778, collar_od_in=8.0,
    collar_id_in=3.0, collar_length_ft=800, mud_weight_ppg=12.5, sidpp_psi=500, sicp_psi=664,
    pit_gain_bbl=25, scr_psi=900, frac_gradient_ppg=13.8, air_gap_ft=75, water_depth_ft=5000,
    riser_id_in=19.5, choke_line_friction_psi=350,
)


class TestSameWellSamePlan:
    @pytest.mark.parametrize("key,data", [
        ("surface_vertical", SURFACE_VERTICAL),
        ("subsea_vertical", SUBSEA_VERTICAL),
    ])
    @pytest.mark.parametrize("method", ["drillers", "wait_and_weight", "volumetric"])
    def test_described_reference_well_plans_identically(self, key, data, method):
        reference = examples.well_state(WellConfiguration.from_key(key))
        described = WellSpec.from_dict(data).to_well_state()
        assert get_method(method).plan(described).summary == get_method(method).plan(reference).summary

    def test_survey_sets_tvd_and_trajectory(self):
        data = dict(SURFACE_VERTICAL, total_depth_md_ft=9600, shoe_md_ft=7200,
                    survey_stations=[[2000, 0, 0], [4000, 40, 120], [9500, 40, 120]])
        well = WellSpec.from_dict(data).to_well_state()
        assert well.configuration.trajectory is Trajectory.DEVIATED
        assert well.hole_tvd_ft < well.hole_md_ft
        # Held at 40 degrees for the last 100 ft beyond the survey.
        assert well.survey.inclination_at(9600) == pytest.approx(40.0)

    def test_horizontal_survey_is_classified_horizontal(self):
        stations = [[0, 0, 0], [4000, 0, 0], [7000, 90, 0], [12000, 90, 0]]
        data = dict(SURFACE_VERTICAL, total_depth_md_ft=12000, shoe_md_ft=7200, survey_stations=stations)
        assert WellSpec.from_dict(data).to_well_state().configuration.trajectory is Trajectory.HORIZONTAL


class TestRefusesRatherThanGuesses:
    def _problems(self, data):
        with pytest.raises(WellSpecError) as info:
            WellSpec.from_dict(data).to_well_state()
        return info.value.problems

    def test_missing_measurements_are_named_not_filled(self):
        data = dict(SURFACE_VERTICAL)
        del data["scr_psi"], data["collar_length_ft"]
        (problem,) = self._problems(data)
        assert "scr_psi, collar_length_ft" in problem and "do not guess" in problem

    def test_every_bad_value_is_listed_at_once(self):
        problems = self._problems(dict(SURFACE_VERTICAL, sidpp_psi=-1, mud_weight_ppg=1.2, bogus=3))
        text = " ".join(problems)
        assert "Unknown field(s) bogus" in text
        assert "sidpp_psi must be >= 0" in text
        assert "That looks like specific gravity; in ppg it would be 10.0" in text

    @pytest.mark.parametrize("change,expected", [
        (dict(shoe_md_ft=10000), "shallower than total_depth_md_ft"),
        (dict(drill_pipe_id_in=5.0), "drill_pipe_id_in must be smaller"),
        (dict(collar_od_in=9.0), "collar_od_in must be smaller than open_hole_id_in"),
        (dict(frac_gradient_ppg=9.5), "Check the leak-off figure"),
        (dict(bit_md_ft=10500), "below total_depth_md_ft"),
        (dict(survey_stations=[[5000, 10, 0], [4000, 20, 0]]), "increasing measured depth"),
        (dict(survey_stations="vertical"), "list of [md_ft, inclination_deg, azimuth_deg] rows"),
        (dict(bop="floating"), "bop must be 'surface' or 'subsea'"),
        (dict(sidpp_psi=True), "must be a finite number"),
    ])
    def test_impossible_wells_are_refused(self, change, expected):
        assert expected in " ".join(self._problems(dict(SURFACE_VERTICAL, **change)))

    def test_subsea_needs_its_own_measurements(self):
        data = {k: v for k, v in SUBSEA_VERTICAL.items() if k not in ("choke_line_friction_psi", "riser_id_in")}
        text = " ".join(self._problems(data))
        assert "needs riser_id_in" in text and "needs choke_line_friction_psi" in text

    def test_survey_too_short_for_the_hole_is_refused(self):
        data = dict(SURFACE_VERTICAL, survey_stations=[[0, 0, 0], [5000, 0, 0]])
        assert "survey_stations" in " ".join(self._problems(data))

    def test_only_listed_values_are_assumed(self):
        assert WellSpec.from_dict(SURFACE_VERTICAL).assumed == {
            "pump_efficiency": 0.95, "drill_pipe_weight_lb_per_ft": 19.5,
        }
        given = dict(SURFACE_VERTICAL, pump_efficiency=0.9, drill_pipe_weight_lb_per_ft=21.9)
        assert WellSpec.from_dict(given).assumed == {}


class TestSchema:
    def test_schema_is_json_and_describes_every_field(self):
        schema = json.loads(json.dumps(well_spec_json_schema()))
        assert schema["additionalProperties"] is False
        assert "assumed" not in schema["properties"]
        for name, prop in schema["properties"].items():
            assert prop["description"], name
        assert set(schema["required"]) == set(SURFACE_VERTICAL)
        assert schema["properties"]["mud_weight_ppg"]["maximum"] == 22.0
        assert schema["properties"]["bop"]["enum"] == ["surface", "subsea"]
