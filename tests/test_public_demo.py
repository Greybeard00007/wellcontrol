"""Public demo mode: what changes when the simulator is exposed to the internet.

On a classroom machine everyone at the keyboard is trusted. On a public URL
they are not, so WELLCONTROL_PUBLIC_DEMO shuts the teacher API and custom
scenario writes, and caps how many sessions anonymous visitors can hold in
memory. Flying a scenario has to work exactly as before.
"""

from __future__ import annotations

import pytest

pytest.importorskip("fastapi")
pytest.importorskip("httpx")

from fastapi.testclient import TestClient

from wellcontrol.sim import api
from wellcontrol.sim.session import SessionStore


@pytest.fixture
def demo(monkeypatch):
    monkeypatch.setattr(api, "PUBLIC_DEMO", True)
    monkeypatch.setattr(api, "store", SessionStore(max_sessions=3))
    return TestClient(api.app)


@pytest.fixture
def classroom(monkeypatch):
    monkeypatch.setattr(api, "PUBLIC_DEMO", False)
    monkeypatch.setattr(api, "store", SessionStore())
    return TestClient(api.app)


class TestWhatThePublicCannotDo:
    @pytest.mark.parametrize("method, path", [
        ("get", "/api/teacher/sessions"),
        ("get", "/api/teacher/gradebook"),
        ("get", "/api/teacher/gradebook.csv"),
        ("post", "/api/teacher/freeze-all"),
        ("post", "/api/teacher/resume-all"),
        ("post", "/api/teacher/spawn-demo-class"),
    ])
    def test_the_teacher_api_is_closed(self, demo, method, path):
        response = getattr(demo, method)(path)
        assert response.status_code == 403

    def test_custom_scenarios_cannot_be_written(self, demo):
        response = demo.post("/api/scenarios/custom", json={"key": "spam"})
        assert response.status_code == 403

    def test_custom_scenarios_cannot_be_deleted(self, demo):
        assert demo.delete("/api/scenarios/custom/anything").status_code == 403


class TestWhatThePublicCanStillDo:
    def test_listing_scenarios_still_works(self, demo):
        assert demo.get("/api/scenarios").status_code == 200

    def test_a_session_can_be_created_and_flown(self, demo):
        created = demo.post("/api/sessions", json={})
        assert created.status_code == 201
        sid = created.json()["session_id"]
        assert demo.post(f"/api/sessions/{sid}/choke", json={"percent": 20}).status_code == 200
        assert demo.get(f"/api/sessions/{sid}").status_code == 200


class TestTheSessionCap:
    def test_the_oldest_session_makes_way(self, demo):
        ids = [demo.post("/api/sessions", json={}).json()["session_id"] for _ in range(4)]
        assert len(api.store.list()) == 3
        assert demo.get(f"/api/sessions/{ids[0]}").status_code == 404
        assert demo.get(f"/api/sessions/{ids[-1]}").status_code == 200

    def test_a_classroom_store_is_unlimited(self):
        store = SessionStore()
        for _ in range(5):
            store.create()
        assert len(store.list()) == 5


class TestTheClassroomIsUnchanged:
    def test_the_teacher_api_answers_when_not_in_demo_mode(self, classroom):
        assert classroom.get("/api/teacher/sessions").status_code == 200


class TestOneVisitorCannotCrowdOutTheRest:
    @pytest.fixture
    def per_client(self, monkeypatch):
        monkeypatch.setattr(api, "PUBLIC_DEMO", True)
        monkeypatch.setattr(api, "TRUST_PROXY", True)
        monkeypatch.setattr(api, "store", SessionStore(max_sessions=10, max_per_owner=2))
        return TestClient(api.app)

    def _create(self, client, ip):
        return client.post("/api/sessions", json={}, headers={"X-Forwarded-For": ip}).json()["session_id"]

    def test_a_visitor_only_evicts_their_own_sessions(self, per_client):
        other = self._create(per_client, "203.0.113.9")
        mine = [self._create(per_client, "198.51.100.7") for _ in range(5)]
        assert per_client.get(f"/api/sessions/{other}").status_code == 200
        assert [per_client.get(f"/api/sessions/{s}").status_code for s in mine] == [404, 404, 404, 200, 200]

    def test_the_forwarded_header_is_ignored_unless_the_proxy_is_trusted(self, monkeypatch):
        monkeypatch.setattr(api, "TRUST_PROXY", False)
        from starlette.requests import Request

        scope = {"type": "http", "headers": [(b"x-forwarded-for", b"1.2.3.4")], "client": ("10.0.0.1", 5)}
        assert api._client(Request(scope)) == "10.0.0.1"


class TestNothingOutlivesItsSession:
    def test_ending_or_evicting_a_session_drops_its_crew_room(self):
        from wellcontrol.sim.crew import CrewManager

        crews = CrewManager()
        store = SessionStore(max_sessions=1)
        store.on_remove.append(crews.drop_room)
        first = store.create()
        crews.get_or_create_room(first.session_id)
        second = store.create()  # evicts the first
        crews.get_or_create_room(second.session_id)
        assert crews.get_room(first.session_id) is None
        store.drop(second.session_id)
        assert crews.active_rooms_count() == 0

    def test_the_live_app_wires_the_crew_cleanup(self):
        assert api.crew_manager.drop_room in api.store.on_remove


class TestTextStampedOnPlotsIsBounded:
    def test_long_names_are_refused(self, demo):
        too_long = "x" * (api.MAX_TEXT + 1)
        assert demo.post("/api/sessions", json={"student_name": too_long}).status_code == 422
        assert demo.get("/api/methods/drillers/kill-plot.png", params={"well_name": too_long}).status_code == 422

    def test_method_plots_are_rendered_once(self, demo):
        api._method_plot_png.cache_clear()
        for _ in range(3):
            assert demo.get("/api/methods/drillers/kill-plot.png").status_code == 200
        info = api._method_plot_png.cache_info()
        assert (info.misses, info.hits) == (1, 2)
