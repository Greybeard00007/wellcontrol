"""The answer guard (a Claude Code Stop hook). Transcripts here use the entry
shape Claude Code 2.1 writes; the format is internal to Claude Code, so if a
release changes it these tests are where that shows first."""

from __future__ import annotations

import json

import pytest

from wellcontrol import answer_guard
from wellcontrol.answer_guard import MARKER, MAX_BLOCKS, decide, read_transcript

RESULT = json.dumps({"summary": {"ICP (psi)": 1000, "FCP (psi)": 650, "SCR at kill rate (psi)": 600}})


def _entries(prompt="Plan a Driller's kill on the reference well."):
    return [
        {"type": "user", "message": {"role": "user", "content": prompt}},
        {"type": "assistant", "message": {"role": "assistant", "content": [
            {"type": "tool_use", "id": "t1", "name": "mcp__wellcontrol__plan_well_kill", "input": {"method_key": "drillers"}},
        ]}},
        {"type": "user", "message": {"role": "user", "content": [
            {"type": "tool_result", "tool_use_id": "t1", "content": RESULT, "is_error": False},
        ]}},
        # Injected context: never a source.
        {"type": "api-request-blob", "message": {"role": "user", "content": [{"type": "text", "text": "SCR 700 psi"}]}},
        {"type": "user", "isMeta": True, "message": {"role": "user", "content": "1,100 psi"}},
        {"type": "user", "message": {"role": "user", "content": f"{MARKER} remove 1,100 psi"}},
    ]


@pytest.fixture
def transcript(tmp_path):
    def write(entries, extra_lines=()):
        path = tmp_path / "session.jsonl"
        path.write_text("\n".join([json.dumps(e) for e in entries] + list(extra_lines)), encoding="utf-8")
        return str(path)
    return write


@pytest.fixture(autouse=True)
def _isolated_counter(tmp_path, monkeypatch):
    monkeypatch.setattr(answer_guard.tempfile, "gettempdir", lambda: str(tmp_path))


class TestReadTranscript:
    def test_reads_tool_results_and_what_the_user_said_only(self, transcript):
        prompt, calls = read_transcript(transcript(_entries(), extra_lines=["not json"]))
        assert prompt == "Plan a Driller's kill on the reference well."
        assert calls == [{"input": {"method_key": "drillers"}, "result": RESULT}]

    def test_other_tools_are_not_sources(self, transcript):
        entries = _entries()
        entries[1]["message"]["content"][0]["name"] = "mcp__web__search"
        assert read_transcript(transcript(entries))[1] == []

    def test_a_missing_transcript_gives_no_sources(self):
        assert read_transcript("does-not-exist.jsonl") == ("", [])


class TestDecide:
    def _hook(self, path, answer, active=False):
        return {"session_id": "s1", "transcript_path": path, "last_assistant_message": answer,
                "stop_hook_active": active}

    def test_an_answer_from_the_tools_goes_through(self, transcript):
        assert decide(self._hook(transcript(_entries()), "ICP 1,000 psi, FCP 650 psi.")) is None

    def test_a_worked_out_figure_is_sent_back_naming_it(self, transcript):
        reply = decide(self._hook(transcript(_entries()), "With a 700 psi SCR the ICP is 1,100 psi."))
        assert reply["decision"] == "block"
        assert "700 psi, 1,100 psi" in reply["reason"] and MARKER in reply["reason"]

    def test_fails_closed_without_a_transcript(self):
        reply = decide(self._hook(None, "ICP 1,000 psi."))
        assert reply["decision"] == "block"

    def test_after_max_blocks_the_user_is_warned_not_misled(self, transcript):
        path = transcript(_entries())
        hook = self._hook(path, "ICP is 1,100 psi.")
        assert decide(hook)["decision"] == "block"
        for _ in range(MAX_BLOCKS - 1):
            assert decide({**hook, "stop_hook_active": True})["decision"] == "block"
        final = decide({**hook, "stop_hook_active": True})
        assert "decision" not in final
        assert "1,100 psi" in final["systemMessage"] and "could not be verified" in final["systemMessage"]

    def test_a_new_turn_starts_counting_again(self, transcript):
        path = transcript(_entries())
        decide(self._hook(path, "1,100 psi"))
        assert decide(self._hook(path, "1,100 psi", active=False))["decision"] == "block"

    def test_logs_every_decision(self, transcript, tmp_path, monkeypatch):
        log = tmp_path / "guard.jsonl"
        monkeypatch.setenv("WELLCONTROL_GUARD_LOG", str(log))
        decide(self._hook(transcript(_entries()), "ICP 1,000 psi."))
        assert json.loads(log.read_text())["action"] == "pass"


def test_main_reads_stdin_and_writes_the_reply(transcript, monkeypatch, capsys):
    import io

    hook = {"session_id": "s2", "transcript_path": transcript(_entries()), "last_assistant_message": "1,100 psi"}
    monkeypatch.setattr("sys.stdin", io.StringIO(json.dumps(hook)))
    with pytest.raises(SystemExit) as code:
        answer_guard.main()
    assert code.value.code == 0
    assert json.loads(capsys.readouterr().out)["decision"] == "block"
