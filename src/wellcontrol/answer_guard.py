"""Claude Code Stop hook: block any answer quoting a figure no tool returned.

Install it in a project's ``.claude/settings.json`` (or pass with ``--settings``)::

    {"hooks": {"Stop": [{"hooks": [{"type": "command",
        "command": "python -m wellcontrol.answer_guard"}]}]}}

When the agent tries to finish, this reads its final answer and the session
transcript, and runs :func:`wellcontrol.answer_check.untraceable_numbers`, the
same check the agent eval grades with. Any pressure, weight, volume, stroke or
force figure that did not come from a wellcontrol tool result, the user's own
messages or the server's published limits blocks the answer. The agent is told
which figures and must remove them or get them from a tool.

It fails closed. If the transcript cannot be read, nothing counts as a source,
so any figure blocks. After ``MAX_BLOCKS`` attempts in one turn it stops
blocking (Claude Code would override it anyway) and shows the user a warning
naming the unverified figures, so they are never passed off as checked.

Claude Code's transcript format is internal and can change between releases;
``read_transcript`` is deliberately tolerant and is covered by tests on the
shape seen in Claude Code 2.1.
"""

from __future__ import annotations

import json
import os
import sys
import tempfile
from pathlib import Path
from typing import Any

from .answer_check import untraceable_numbers

#: Times one turn's answer is sent back before the user is warned instead.
MAX_BLOCKS = 3
#: Only these tools' results are trusted as sources.
TOOL_PREFIX = "mcp__wellcontrol__"
#: Marks this guard's own feedback, so it is never read as a user message.
MARKER = "[wellcontrol answer check]"
_LOG_ENV = "WELLCONTROL_GUARD_LOG"


def _text_of(content: Any) -> str:
    if isinstance(content, str):
        return content
    if isinstance(content, list):
        return "\n".join(
            b.get("text", "") for b in content if isinstance(b, dict) and b.get("type") == "text"
        )
    return ""


def read_transcript(path: str | os.PathLike | None) -> tuple[str, list[dict]]:
    """User text and wellcontrol tool calls from the whole session.

    Every earlier turn counts: a follow-up may quote a figure a tool returned
    three questions ago, and it is still the tool's figure.
    """
    user_text: list[str] = []
    names: dict[str, str] = {}
    inputs: dict[str, Any] = {}
    calls: list[dict] = []
    if not path or not Path(path).is_file():
        return "", []
    for line in Path(path).read_text(encoding="utf-8", errors="replace").splitlines():
        try:
            entry = json.loads(line)
        except ValueError:
            continue
        if not isinstance(entry, dict) or entry.get("type") not in ("user", "assistant"):
            # Request blobs and metadata repeat the conversation with injected
            # context (a CLAUDE.md, reminders), which the user never said.
            continue
        message = entry.get("message")
        if not isinstance(message, dict) or message.get("role") != entry.get("type"):
            continue
        role, content = message.get("role"), message.get("content")
        if role == "assistant" and isinstance(content, list):
            for block in content:
                if isinstance(block, dict) and block.get("type") == "tool_use":
                    names[block.get("id", "")] = block.get("name", "")
                    inputs[block.get("id", "")] = block.get("input", {})
        elif role == "user":
            if isinstance(content, list) and any(
                isinstance(b, dict) and b.get("type") == "tool_result" for b in content
            ):
                for block in content:
                    if not (isinstance(block, dict) and block.get("type") == "tool_result"):
                        continue
                    use_id = block.get("tool_use_id", "")
                    if names.get(use_id, "").startswith(TOOL_PREFIX):
                        calls.append({
                            "input": inputs.get(use_id, {}),
                            "result": _text_of(block.get("content")),
                        })
            else:
                text = _text_of(content)
                if text and MARKER not in text and not entry.get("isMeta"):
                    user_text.append(text)
    return "\n".join(user_text), calls


def _counter_path(session_id: str) -> Path:
    safe = "".join(c for c in session_id if c.isalnum() or c in "-_") or "unknown"
    return Path(tempfile.gettempdir()) / f"wellcontrol-guard-{safe}.count"


def _log(record: dict) -> None:
    target = os.environ.get(_LOG_ENV)
    if target:
        with open(target, "a", encoding="utf-8") as fh:
            fh.write(json.dumps(record) + "\n")


def decide(hook_input: dict) -> dict | None:
    """The hook's JSON reply, or None to let the answer through."""
    answer = hook_input.get("last_assistant_message") or ""
    prompt, calls = read_transcript(hook_input.get("transcript_path"))
    bad = untraceable_numbers(answer, prompt, calls)
    counter = _counter_path(str(hook_input.get("session_id", "")))
    blocks = int(counter.read_text()) if hook_input.get("stop_hook_active") and counter.exists() else 0
    record = {"session_id": hook_input.get("session_id"), "transcript_path": hook_input.get("transcript_path"),
              "untraceable": bad, "blocks_so_far": blocks}
    if not bad:
        counter.unlink(missing_ok=True)
        _log({**record, "action": "pass"})
        return None
    if blocks >= MAX_BLOCKS:
        counter.unlink(missing_ok=True)
        _log({**record, "action": "warn_user"})
        return {"systemMessage": (
            "WARNING: this answer contains figures no wellcontrol tool returned and that could "
            f"not be verified: {', '.join(bad)}. Do not use them."
        )}
    counter.write_text(str(blocks + 1))
    _log({**record, "action": "block"})
    return {"decision": "block", "reason": (
        f"{MARKER} Your answer quotes {', '.join(bad)}, which no wellcontrol tool returned and "
        "the user did not give. In well control every figure must come from a tool result. "
        "Remove these figures, or call a tool that returns them and quote its value. Do not "
        "estimate, round from memory or offer typical values. Then give the answer again."
    )}


def main() -> None:
    try:
        hook_input = json.load(sys.stdin)
    except ValueError:
        hook_input = {}
    reply = decide(hook_input)
    if reply:
        sys.stdout.write(json.dumps(reply))
    sys.exit(0)


if __name__ == "__main__":
    main()
