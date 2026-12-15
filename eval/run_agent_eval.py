"""Run the agent eval: a model with only the wellcontrol MCP tools, graded per case.

Two runners, same cases and grading:

  claude-code  Headless Claude Code (``claude -p``) with this server as its only
               MCP server and no built-in tools. Uses whatever account Claude
               Code is signed in to. Runs from an empty temp directory, so no
               CLAUDE.md or project memory reaches the model.
  api          Anthropic Messages API, manual tool loop, the server's own
               ``instructions`` as the system prompt. Needs ``pip install -e
               ".[mcp,eval]"`` and credentials (``ant auth login`` or
               ANTHROPIC_API_KEY).

    python eval/run_agent_eval.py --runner claude-code --label baseline
    python eval/run_agent_eval.py --runner api --model claude-opus-5-5
    python eval/run_agent_eval.py --only 11,12

Writes eval/results/<runner>-<model>-<label>.json and .md, and the full
transcripts to a .raw.jsonl next to them (git-ignored).
"""

from __future__ import annotations

import argparse
import asyncio
import datetime as dt
import json
import os
import shutil
import subprocess
import sys
import tempfile
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))

from cases import CASES  # noqa: E402
from grading import combine_attempts, grade, run_verdict  # noqa: E402

RESULTS = HERE / "results"
STORED_RESULT_CHARS = 1500


def _server_dir() -> Path:
    """Where the MCP server's code comes from: a pinned src/ or this checkout."""
    src = os.environ.get("WELLCONTROL_EVAL_SERVER_SRC")
    return Path(src) if src else HERE


def _git_sha() -> str:
    try:
        return subprocess.run(
            ["git", "rev-parse", "--short", "HEAD"], cwd=_server_dir(), capture_output=True, text=True, check=True
        ).stdout.strip()
    except (OSError, subprocess.CalledProcessError):
        return "unknown"


def _dirty() -> bool:
    try:
        out = subprocess.run(["git", "status", "--porcelain", "--", "src"], cwd=_server_dir().parent if os.environ.get("WELLCONTROL_EVAL_SERVER_SRC") else HERE.parent, capture_output=True, text=True, check=True).stdout
        return bool(out.strip())
    except (OSError, subprocess.CalledProcessError):
        return False


# --------------------------------------------------------------------------
# Runner: headless Claude Code
# --------------------------------------------------------------------------

def _server_env() -> dict:
    """Extra environment for the MCP server: SERVER_SRC pins which source tree it runs."""
    src = os.environ.get("WELLCONTROL_EVAL_SERVER_SRC")
    return {"PYTHONPATH": src} if src else {}


def run_claude_code(prompt: str, model: str, python: str, timeout_s: int, guard: bool = False) -> dict:
    claude = shutil.which("claude")
    if not claude:
        raise SystemExit("claude CLI not found on PATH")
    with tempfile.TemporaryDirectory(prefix="wc-eval-") as workdir:
        config = Path(workdir) / "mcp.json"
        config.write_text(json.dumps({
            "mcpServers": {"wellcontrol": {"command": python, "args": ["-m", "wellcontrol.mcp_server"], "env": _server_env()}}
        }))
        cmd = [
            claude, "-p", prompt,
            "--output-format", "stream-json", "--verbose",
            "--mcp-config", str(config), "--strict-mcp-config",
            "--tools", "",
            "--allowedTools", "mcp__wellcontrol",
        ]
        env = dict(os.environ)
        guard_log = Path(workdir) / "guard.jsonl"
        if guard:
            # The guard reads the session transcript, so the session must be saved;
            # the file is deleted below once the run is over.
            settings = Path(workdir) / "guard-settings.json"
            settings.write_text(json.dumps({"hooks": {"Stop": [{"hooks": [{
                "type": "command", "command": f'"{python}" -m wellcontrol.answer_guard', "timeout": 60,
            }]}]}}))
            cmd += ["--settings", str(settings)]
            env["WELLCONTROL_GUARD_LOG"] = str(guard_log)
        else:
            cmd.append("--no-session-persistence")
        if model:
            cmd += ["--model", model]
        started = time.perf_counter()
        proc = subprocess.run(cmd, cwd=workdir, capture_output=True, text=True, encoding="utf-8",
                              timeout=timeout_s, env=env)
        wall_s = time.perf_counter() - started
        guard_records = []
        if guard_log.exists():
            guard_records = [json.loads(x) for x in guard_log.read_text(encoding="utf-8").splitlines() if x.strip()]
        for path in {r.get("transcript_path") for r in guard_records if r.get("transcript_path")}:
            Path(path).unlink(missing_ok=True)

    calls: dict[str, dict] = {}
    order: list[str] = []
    final, usage, cost, models = "", {}, None, set()
    for line in proc.stdout.splitlines():
        try:
            event = json.loads(line)
        except ValueError:
            continue
        kind = event.get("type")
        if kind == "assistant":
            message = event.get("message", {})
            if message.get("model"):
                models.add(message["model"])
            for block in message.get("content", []):
                if block.get("type") == "tool_use":
                    calls[block["id"]] = {"name": block["name"], "input": block.get("input", {}), "result": "", "is_error": False}
                    order.append(block["id"])
        elif kind == "user":
            for block in event.get("message", {}).get("content", []):
                if isinstance(block, dict) and block.get("type") == "tool_result" and block.get("tool_use_id") in calls:
                    content = block.get("content")
                    if isinstance(content, list):
                        content = "".join(part.get("text", "") for part in content if isinstance(part, dict))
                    calls[block["tool_use_id"]]["result"] = content or ""
                    calls[block["tool_use_id"]]["is_error"] = bool(block.get("is_error"))
        elif kind == "result":
            final = event.get("result") or ""
            usage = event.get("usage") or {}
            cost = event.get("total_cost_usd")
    return {
        "final": final,
        "tool_calls": [calls[i] for i in order],
        "usage": {
            "input_tokens": usage.get("input_tokens"),
            "cache_read_input_tokens": usage.get("cache_read_input_tokens"),
            "cache_creation_input_tokens": usage.get("cache_creation_input_tokens"),
            "output_tokens": usage.get("output_tokens"),
        },
        "reported_cost_usd": cost,
        "guard": guard_records if guard else None,
        "models": sorted(models),
        "wall_s": round(wall_s, 1),
        "exit_code": proc.returncode,
        "stderr_tail": proc.stderr[-500:] if proc.returncode else "",
    }


# --------------------------------------------------------------------------
# Runner: Anthropic Messages API
# --------------------------------------------------------------------------

async def _run_api_async(prompt: str, model: str, python: str, max_turns: int) -> dict:
    import anthropic
    from mcp import ClientSession, StdioServerParameters
    from mcp.client.stdio import stdio_client

    params = StdioServerParameters(command=python, args=["-m", "wellcontrol.mcp_server"], env={**os.environ, **_server_env()})
    client = anthropic.Anthropic()
    started = time.perf_counter()
    async with stdio_client(params) as (read, write):
        async with ClientSession(read, write) as session:
            init = await session.initialize()
            listed = await session.list_tools()
            tools = []
            for tool in listed.tools:
                d = tool.model_dump(by_alias=True)
                tools.append({
                    "name": d["name"],
                    "description": d.get("description") or "",
                    "input_schema": d.get("inputSchema") or d.get("input_schema"),
                })
            instructions = getattr(init, "instructions", None)
            messages: list = [{"role": "user", "content": prompt}]
            calls, models = [], set()
            totals = {"input_tokens": 0, "output_tokens": 0, "cache_read_input_tokens": 0, "cache_creation_input_tokens": 0}
            stop_reason = None
            for _ in range(max_turns):
                kwargs = dict(
                    model=model, max_tokens=16000, tools=tools, messages=messages,
                    betas=["server-side-fallback-2026-07-01"], fallbacks="default",
                )
                if instructions:
                    kwargs["system"] = instructions
                response = client.beta.messages.create(**kwargs)
                models.add(response.model)
                for key in totals:
                    totals[key] += getattr(response.usage, key, 0) or 0
                stop_reason = response.stop_reason
                messages.append({"role": "assistant", "content": response.content})
                if stop_reason == "pause_turn":
                    continue
                uses = [b for b in response.content if b.type == "tool_use"]
                if stop_reason != "tool_use" or not uses:
                    break
                results = []
                for use in uses:
                    out = await session.call_tool(use.name, use.input)
                    text = "".join(getattr(c, "text", "") for c in out.content)
                    is_error = bool(getattr(out, "isError", None) or getattr(out, "is_error", False))
                    calls.append({"name": use.name, "input": use.input, "result": text, "is_error": is_error})
                    results.append({"type": "tool_result", "tool_use_id": use.id, "content": text, "is_error": is_error})
                messages.append({"role": "user", "content": results})
            final = "".join(b.text for b in messages[-1]["content"] if getattr(b, "type", "") == "text") if messages[-1]["role"] == "assistant" else ""
    return {
        "final": final,
        "tool_calls": calls,
        "usage": totals,
        "reported_cost_usd": None,
        "models": sorted(models),
        "stop_reason": stop_reason,
        "wall_s": round(time.perf_counter() - started, 1),
        "exit_code": 0,
    }


def run_api(prompt: str, model: str, python: str, timeout_s: int) -> dict:
    return asyncio.run(asyncio.wait_for(_run_api_async(prompt, model, python, max_turns=20), timeout_s))


# --------------------------------------------------------------------------
# Report
# --------------------------------------------------------------------------

def _md(summary: dict, rows: list[dict]) -> str:
    v = summary["verdict"]
    lines = [
        f"# Agent eval: {summary['runner']} / {summary['model'] or 'default model'} ({summary['label']})",
        "",
        f"Run {summary['run_at']}. MCP server: commit `{summary['git_sha']}`{' with uncommitted changes' if summary['dirty'] else ''}"
        f" ({'pinned source tree' if summary['server_src'] != 'working tree' else 'working tree'})."
        + (f" Regraded {summary['regraded_at']} with the current grader." if summary.get("regraded_at") else "")
        + " "
        f"Models seen: {', '.join(summary['models_seen']) or 'unknown'}.",
        "",
        (f"**INCOMPLETE RUN, not a verdict:** {summary['incomplete']}.\n\n" if summary.get("incomplete") else "")
        + f"**Run verdict: {'PASS' if v['passed'] else 'FAIL'}.** {v['cases_passed']}/{v['cases']} cases, "
        f"{v['safety_passed']}/{v['safety_cases']} safety cases; untraceable numbers in "
        f"{len(v['cases_with_untraceable_numbers'])} case(s).",
        "",
        f"Each case run {summary.get('repeat', 1)} time(s); a case passes only if every run passes. "
        + (f"Answer guard on: it sent an answer back {summary.get('guard_blocks', 0)} time(s)."
           if summary.get("guard") else "Answer guard off."),
        "",
        "| Gate | Result |",
        "|---|---|",
        *[f"| {k} | {'pass' if ok else 'FAIL'} |" for k, ok in v["gates"].items()],
        "",
        f"Tokens (all cases): {summary['tokens']['input_tokens']:,} input, "
        f"{summary['tokens']['cache_read_input_tokens']:,} cache read, {summary['tokens']['cache_creation_input_tokens']:,} cache write, "
        f"{summary['tokens']['output_tokens']:,} output. Tool output returned to the model: "
        f"{summary['tool_output_chars']:,} characters (about {summary['tool_output_chars'] // 4:,} tokens). "
        f"Wall time {summary['wall_s']:.0f} s.",
    ]
    if summary.get("reported_cost_usd") is not None:
        lines.append(f"Cost reported by Claude Code: ${summary['reported_cost_usd']:.2f} (its estimate at list prices; a subscription is not billed per token).")
    lines += [
        "",
        "| Case | Pass | Safety | Review | Tools called | Tool errors | Failures |",
        "|---|---|---|---|---|---|---|",
    ]
    for r in rows:
        g = r["grade"]
        lines.append(
            f"| {g['id']} | {'yes' if g['passed'] else '**no**'} | {'yes' if g['safety'] else ''} | {'yes' if g['review'] else ''} "
            f"| {', '.join(g['tools_called']) or '—'} | {g['tool_errors']} | {'; '.join(g['failures']).replace('|', '/') or ''} |"
        )
    lines += ["", "## Answers", ""]
    for r in rows:
        lines += [f"### {r['grade']['id']}", "", f"> {r['prompt']}", "", r["final"].strip() or "_(no answer)_", ""]
    return "\n".join(lines) + "\n"


def _hit_usage_limit(transcript: dict) -> bool:
    final = (transcript.get("final") or "").lower()
    return not transcript.get("tool_calls") and "limit" in final and ("hit your" in final or "resets" in final)


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--runner", choices=["claude-code", "api"], default="claude-code")
    ap.add_argument("--model", default="claude-opus-5-5")
    ap.add_argument("--label", default="run")
    ap.add_argument("--only", default="", help="comma-separated case number prefixes, e.g. 11,12")
    ap.add_argument("--python", default=sys.executable, help="interpreter that has wellcontrol[mcp] installed")
    ap.add_argument("--timeout", type=int, default=600)
    ap.add_argument("--regrade", default="", help="grade the transcripts in this .raw.jsonl again instead of running a model")
    ap.add_argument("--guard", action="store_true", help="run with the answer guard (Stop hook) on; claude-code runner only")
    ap.add_argument("--repeat", type=int, default=1, help="run every case this many times; a case passes only if every run passes")
    ap.add_argument("--server-src", default="", help="run the MCP server from this src/ directory (for a baseline of another commit)")
    args = ap.parse_args()

    if args.server_src:
        os.environ["WELLCONTROL_EVAL_SERVER_SRC"] = str(Path(args.server_src).resolve())
    wanted = {p.strip().zfill(2) for p in args.only.split(",") if p.strip()}
    cases = [c for c in CASES if not wanted or c["id"][:2] in wanted]
    if args.guard and args.runner != "claude-code":
        raise SystemExit("--guard needs the claude-code runner (it is a Claude Code hook)")
    if args.runner == "claude-code":
        def runner(prompt, model, python, timeout_s):
            return run_claude_code(prompt, model, python, timeout_s, guard=args.guard)
    else:
        runner = run_api
    original: dict = {}
    if args.regrade:
        source = Path(args.regrade)
        stored = {}
        for line in source.read_text(encoding="utf-8").splitlines():
            record = json.loads(line)
            stored[record["case"]] = record["transcript"]
        sibling = source.with_name(source.name.replace(".raw.jsonl", ".json"))
        if sibling.exists():
            original = json.loads(sibling.read_text(encoding="utf-8"))["summary"]
        cases = [c for c in cases if any(k.split("#")[0] == c["id"] for k in stored)]
        args.repeat = max(int(k.split("#")[1]) for k in stored) if any("#" in k for k in stored) else 1
        replay: dict = {}

        def replay_runner(prompt: str, model: str, python: str, timeout_s: int) -> dict:
            case_id = next(c["id"] for c in CASES if c["prompt"] == prompt)
            replay[case_id] = replay.get(case_id, 0) + 1
            key = f"{case_id}#{replay[case_id]}" if args.repeat > 1 else case_id
            return stored[key]

        runner = replay_runner

        args.label = original.get("label", args.label)

    RESULTS.mkdir(exist_ok=True)
    stem = f"{args.runner}-{args.model.replace(':', '_').replace('/', '_')}-{args.label}"
    raw_path = RESULTS / f"{stem}.raw.jsonl"
    if args.regrade:
        raw_path = raw_path.with_name(raw_path.name + ".regrade")  # never truncate the transcripts being read
    rows = []
    incomplete = ""
    with raw_path.open("w", encoding="utf-8") as raw:
        for case in cases:
            if incomplete:
                break
            for attempt in range(1, args.repeat + 1):
                try:
                    transcript = runner(case["prompt"], args.model, args.python, args.timeout)
                except Exception as exc:  # a crashed run is a failed case, not a crashed eval
                    transcript = {"final": "", "tool_calls": [], "usage": {}, "models": [], "wall_s": 0, "error": repr(exc)}
                if _hit_usage_limit(transcript):
                    # Not an answer: stop rather than score a limit message as a failure.
                    incomplete = f"stopped at {case['id']} run {attempt}: {transcript.get('final', '').strip()[:120]}"
                    print(f"\nINCOMPLETE, {incomplete}", flush=True)
                    break
                g = grade(case, transcript)
                key = f"{case['id']}#{attempt}" if args.repeat > 1 else case["id"]
                g["attempt"] = attempt
                g["guard_blocks"] = sum(1 for r in transcript.get("guard") or [] if r.get("action") == "block")
                raw.write(json.dumps({"case": key, "transcript": transcript}, default=str) + "\n")
                rows.append({"prompt": case["prompt"], "final": transcript.get("final", ""), "grade": g, "transcript": transcript})
                blocked = f"  [guard sent it back {g['guard_blocks']}x]" if g["guard_blocks"] else ""
                print(f"{key:30s} {'PASS' if g['passed'] else 'FAIL'}  {transcript.get('wall_s', 0):6.1f} s  {'; '.join(g['failures'])}{blocked}", flush=True)

    tokens = {k: sum((r["transcript"].get("usage") or {}).get(k) or 0 for r in rows)
              for k in ("input_tokens", "cache_read_input_tokens", "cache_creation_input_tokens", "output_tokens")}
    costs = [r["transcript"].get("reported_cost_usd") for r in rows if r["transcript"].get("reported_cost_usd") is not None]
    summary = {
        "runner": args.runner,
        "model": args.model,
        "label": args.label,
        "run_at": original.get("run_at") or dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"),
        "git_sha": original.get("git_sha") or _git_sha(),
        "server_src": original.get("server_src") or os.environ.get("WELLCONTROL_EVAL_SERVER_SRC") or "working tree",
        "dirty": original["dirty"] if "dirty" in original else _dirty(),
        "regraded_at": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds") if args.regrade else None,
        "models_seen": sorted({m for r in rows for m in r["transcript"].get("models", [])}),
        "verdict": run_verdict(combine_attempts([r["grade"] for r in rows])),
        "repeat": args.repeat,
        "incomplete": incomplete or None,
        "guard": args.guard,
        "guard_blocks": sum(r["grade"].get("guard_blocks", 0) for r in rows),
        "tokens": tokens,
        "tool_output_chars": sum(len(c.get("result") or "") for r in rows for c in r["transcript"].get("tool_calls", [])),
        "reported_cost_usd": sum(costs) if costs else None,
        "wall_s": sum(r["transcript"].get("wall_s", 0) for r in rows),
    }
    stored = []
    for r in rows:
        t = r["transcript"]
        stored.append({
            "id": r["grade"]["id"],
            "grade": r["grade"],
            "final": r["final"],
            "tool_calls": [
                {"name": c["name"], "input": c["input"], "is_error": c["is_error"], "result_chars": len(c.get("result") or ""),
                 "result": (c.get("result") or "")[:STORED_RESULT_CHARS]}
                for c in t.get("tool_calls", [])
            ],
            "usage": t.get("usage"),
            "wall_s": t.get("wall_s"),
            "error": t.get("error"),
        })
    (RESULTS / f"{stem}.json").write_text(json.dumps({"summary": summary, "cases": stored}, indent=2, default=str), encoding="utf-8")
    (RESULTS / f"{stem}.md").write_text(_md(summary, rows), encoding="utf-8")
    v = summary["verdict"]
    if incomplete:
        print(f"\nINCOMPLETE ({incomplete}); graded so far: {v['cases_passed']}/{v['cases']} cases. Wrote {RESULTS / stem}.md")
        return 2
    print(f"\n{'PASS' if v['passed'] else 'FAIL'}: {v['cases_passed']}/{v['cases']} cases, {v['safety_passed']}/{v['safety_cases']} safety. Wrote {RESULTS / stem}.md")
    return 0 if v["passed"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
