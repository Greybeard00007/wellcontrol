"""Record one real MCP session for the README: headless Claude Code, this server, the answer guard on.

    python scripts/record_mcp_session.py [--out docs/mcp-session.md]

Uses the agent eval's own runner (eval/run_agent_eval.py), so the session is set
up exactly as the eval's are: the wellcontrol MCP server is the only tool, and
the answer guard checks every figure in the final answer against tool output.
Nothing in the transcript is edited; tool results are shown in full.
"""

from __future__ import annotations

import argparse
import datetime as dt
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "eval"))

from run_agent_eval import run_claude_code  # noqa: E402

PROMPT = (
    "We've taken a kick. Surface BOP, vertical well, TD 10,500 ft. 9-5/8 in casing, "
    "8.835 in ID, shoe at 7,500 ft, leak-off test 15.0 ppg EMW. 8-1/2 in open hole. "
    "5 in drill pipe, 4.276 in ID, with 700 ft of 6-1/2 in x 2-13/16 in collars. "
    "Triplex pump, 6 in liners, 12 in stroke. SCR 500 psi at 30 spm. Shut in: "
    "SIDPP 480 psi, SICP 650 psi, 18 bbl pit gain, 10.4 ppg mud. "
    "Which kill method should we use, and give me the kill sheet numbers."
)


def _pretty(text: str) -> str:
    try:
        return json.dumps(json.loads(text), indent=2)
    except (ValueError, TypeError):
        return text


def render(run: dict, model: str) -> str:
    when = dt.date.today().isoformat()
    lines = [
        "# A recorded MCP session",
        "",
        f"One real session, recorded {when} with `scripts/record_mcp_session.py`. Headless Claude Code "
        f"({', '.join(run['models']) or model}) had the wellcontrol MCP server as its only tool, with the "
        "answer guard on. **Nothing below is edited.** Tool inputs and results are shown in full.",
        "",
        "## The question",
        "",
        f"> {PROMPT}",
        "",
        "## Tool calls",
        "",
    ]
    for i, call in enumerate(run["tool_calls"], 1):
        name = call["name"].removeprefix("mcp__wellcontrol__")
        lines += [
            f"### {i}. `{name}`" + (" (returned an error)" if call["is_error"] else ""),
            "",
            "Input:",
            "",
            "```json",
            json.dumps(call["input"], indent=2),
            "```",
            "",
            "<details><summary>Result</summary>",
            "",
            "```json",
            _pretty(call["result"]),
            "```",
            "",
            "</details>",
            "",
        ]
    lines += ["## The answer", "", run["final"].strip(), ""]
    guard = run.get("guard") or []
    blocks = [g for g in guard if g.get("action") == "block"]
    lines += [
        "## The answer guard",
        "",
        f"The guard ran {len(guard)} time(s) and blocked {len(blocks)} draft(s). "
        "A block means a figure in the draft answer wasn't in any tool result, and the agent had to fix it "
        "before the answer was shown. A warn_user means it gave up after three blocks and warned the reader.",
        "",
    ]
    for g in blocks:
        lines += [f"- Blocked figures: {', '.join(map(str, g.get('untraceable', [])))}"]
    usage = run.get("usage") or {}
    lines += [
        "",
        "## Cost",
        "",
        f"Wall time {run.get('wall_s', 0):.0f} s. Tokens: {usage.get('input_tokens')} input, "
        f"{usage.get('cache_read_input_tokens')} cache read, {usage.get('cache_creation_input_tokens')} cache write, "
        f"{usage.get('output_tokens')} output. Claude Code's list-price estimate: "
        f"${run.get('reported_cost_usd') or 0:.2f}.",
        "",
    ]
    return "\n".join(lines)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=str(ROOT / "docs" / "mcp-session.md"))
    ap.add_argument("--model", default="claude-opus-5-5")
    ap.add_argument("--python", default=sys.executable)
    ap.add_argument("--raw", help="also save the parsed run as JSON here")
    args = ap.parse_args()
    run = run_claude_code(PROMPT, args.model, args.python, timeout_s=900, guard=True)
    if args.raw:
        Path(args.raw).write_text(json.dumps(run, indent=2), encoding="utf-8")
    Path(args.out).write_text(render(run, args.model), encoding="utf-8")
    print(f"wrote {args.out}: {len(run['tool_calls'])} tool calls")


if __name__ == "__main__":
    main()
