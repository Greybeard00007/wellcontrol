# wellcontrol

Deterministic well control & CWI (Completion and Well Intervention) physics engine, forward dynamic choke & BOP simulator, Model Context Protocol (MCP) agent server, and interactive kill planner covering vertical land wells, directional and horizontal wells, deepwater subsea wells, HPHT wells, and managed pressure / underbalanced operations.

**Live demo:** the rig console simulator runs at **[wellcontrol.kirkkeel.com](https://wellcontrol.kirkkeel.com)**. Pick a scenario and work the kill from the driller and choke screens.

Four parts that reference each other:

- **`src/wellcontrol/`** — a tested, zero-dependency Python calculation library (`dependencies = []`) covering hydrostatics, directional surveys, rheology, kick analysis, 7 kill methods, CWI stripping/snubbing, subsea choke line friction, HPHT, and MPD.
- **`src/wellcontrol/sim/`** — a real-time forward dynamic well control simulator with a 10-screen rig console, an instructor station and a crew mode, served over FastAPI.
- **`src/wellcontrol/mcp_server.py`** — a built-in **Model Context Protocol (MCP) Server** exposing deterministic well control planning, CWI stripping/snubbing physics, and live simulator control to LLM agents, so an agent gets its pressures from tested code instead of working them out itself.
- **`app/` & `content/`** — a Streamlit kill planner and 13-chapter engineering textbook with worked examples verified against the solver.

```mermaid
flowchart LR
    subgraph Core["Zero-Dependency Physics Core (src/wellcontrol)"]
        Geo["Survey (MD/TVD) & Annular Geometry"]
        Round["Directional Rounding (KMW Up / MAASP Down)"]
        Methods["7 Kill Methods & Applicability Matrix"]
        CWI["CWI Stripping, Snubbing & Balance Point"]
    end

    subgraph Sim["Forward Dynamic Simulator (wellcontrol.sim)"]
        Engine["Transient Volume Balance & Boyle Gas Engine"]
        Flow["20-Node Rig FlowPath, BOP & Accumulator"]
        Panel["10-Screen Rig Console (FastAPI)"]
    end

    subgraph AI["Agentic AI Layer (wellcontrol.mcp_server)"]
        MCP["MCP Server (stdio / FastMCP / MCPServer)"]
        Tools["5 Deterministic Agent Tools"]
    end

    subgraph UI["Interactive Planner (app/ & content/)"]
        Streamlit["Streamlit Kill Planner & CSV/XLSX Importers"]
        Chapters["13 Engineering Chapters"]
    end

    Geo --> Methods
    Round --> Methods
    CWI --> Methods
    Core --> Engine
    Flow --> Engine
    Engine --> Panel
    Core --> Tools
    Engine --> Tools
    MCP --> Tools
    Core --> Streamlit
    Chapters --> Streamlit
```

## Install

```bash
python -m venv .venv
source .venv/bin/activate       # Linux / macOS (.venv\Scripts\activate on Windows)
pip install -e ".[dev,app,sim,mcp]"
pytest
```

- `[dev]` alone gives the core library and test suite with no third-party dependencies.
- `[app]` adds `matplotlib`, `streamlit`, `pandas`, and `openpyxl` for the kill planner.
- `[sim]` adds `fastapi`, `uvicorn`, and `httpx` for the real-time simulator.
- `[mcp]` adds `mcp` for the Model Context Protocol agent server.

## Five minutes in

```python
from wellcontrol import examples

sheet = examples.vertical_land_well_kill_sheet()

for key, value in sheet.summary().items():
    print(f"{key:.<40} {value}")

print()
print(sheet.format_schedule(sheet.schedule_by_depth(steps=10)))
```

Abridged output:

```
Original mud weight (ppg)............... 9.6
Kill mud weight, calculated (ppg)....... 10.369
Kill mud weight, as mixed (ppg)......... 10.4
Formation pressure (psi)................ 5392
ICP (psi)............................... 1000
FCP (psi)............................... 650
Pressure per step, 10 steps (psi)....... 35
Strokes to bit.......................... 1466
Total strokes........................... 5483
```

Rounding in well control is **directional** — every rule goes the way that adds
margin. Kill mud weight rounds up, limits like MAASP round down, strokes round
up. See [the rounding rules](content/05-kill-sheet.md#rounding-is-directional).

## Model Context Protocol (MCP) Server for AI Agents

`wellcontrol.mcp_server` gives an AI agent (Claude Desktop, Claude Code, Cursor, or any MCP client) five tools over stdio. The aim is for the agent to quote tested numbers instead of doing well control arithmetic itself.

**[See a real recorded session](docs/mcp-session.md).** A user describes their own well and kick in one message. The agent:
1. passes the well to `evaluate_kill_methods`, then `plan_well_kill`;
2. recommends Wait and Weight with Driller's as the fallback, and explains why the shoe gains nothing from that choice on this well;
3. gives the kill sheet;
4. says plainly that pump efficiency was assumed.

The answer guard passed it first time. The transcript is unedited, and I recomputed its kill mud weight, ICP, FCP, MAASP, volumes and strokes independently; all agree. Re-record it with `scripts/record_mcp_session.py` (about $0.23 at list price).

```bash
pip install -e ".[mcp]"
python -m wellcontrol.mcp_server
```

| MCP Tool | What it returns |
| --- | --- |
| `evaluate_kill_methods` | For your own well (`well`) or a reference well: kill mud weight, MAASP, influx type, and for each of the 7 methods whether it is usable, its blockers and warnings, and its peak shoe pressure against fracture. `detail="full"` adds each method's headline numbers. |
| `plan_well_kill` | One method on your own well or a reference well: the kill sheet numbers, peak casing pressure with the gas volume at that moment, the rounding overbalance, the stages with their actions, and the drill pipe schedule as segments. `pressure_reverses` marks a lateral where pressure must be taken up. Can include a strip-then-kill sequence. |
| `plan_stripping_and_snubbing` | Stripping or snubbing through a closed BOP on the pipe and well you describe: snubbing needed or not, the balance point, the pipe's net weight at the start and target depths, displacement, bleed per stand, surge, and the rise if a stand isn't bled. |
| `simulator_list_scenarios` | The 15 training scenarios (keys, objectives). `detail="full"` adds briefings and readings. |
| `simulator_create_or_step` | Starts or steps a live simulator session: sets choke, pump, pipe and valves, runs up to an hour of well time, and returns the gauges, the latched kill sheet and an optional debrief. |

**What the agent is told and shown:**
- **Operating rules** in the server instructions: quote tool numbers and don't recompute them; relay warnings; ask about units instead of guessing; treat every figure as an engineering aid for a competent person to check.
- **Every argument has a description with units and range, and every choice is an enum.** The four planning tools are marked read-only.

**Whose well it is.** Pass `well` to plan the user's own well: depths, shoe and leak-off, casing and hole sizes, string, pump, slow circulating rate and the shut-in readings, plus an optional survey (MD, inclination, azimuth), from which TVD is computed by minimum curvature and the trajectory classified. It refuses rather than guesses:
- a missing measurement is named and the agent is told to ask for it;
- an impossible well is refused, for example a leak-off below the mud weight, pipe that doesn't fit the hole, or a subsea well without choke line friction;
- the only values ever filled in are pump efficiency and pipe weight, and the result lists them under `assumed`.

Without `well`, the plan is for one of six built-in reference wells (surface or subsea BOP, each vertical, deviated or horizontal), and the readings you supply replace only its shut-in readings, mud weight and pit gain. Every result carries `well_basis`, whose `is_your_well` says which of the two it is.

Described as a real well, the reference wells give the same plans as the reference wells themselves; `tests/test_wellspec.py` checks that for both vertical wells.

**Refusals and impossible combinations.**
- Bad input is refused, nothing is computed, and one error names every bad argument. The bad inputs covered: a negative SIDPP; a mud weight outside 6–22 ppg (a value like 1.2 gets an SG hint); a zero pit gain; a non-finite number; an unknown method, scenario or valve.
- Readings that are possible but suspicious, such as SICP below SIDPP, are planned and reported in `input_warnings`.
- Combinations that no method can kill leave no usable method and come back in `feasibility_blockers`. These are a kill mud heavier than can be mixed, or a negative MAASP at kill weight. Each reading may be in range on its own.

**Answer guard (use it).** The server can't stop a model from writing a figure of its own into an answer, so `wellcontrol.answer_guard` checks every answer before it reaches the user. It's a Claude Code Stop hook. Put this in the project's `.claude/settings.json`:

```json
{"hooks": {"Stop": [{"hooks": [{"type": "command", "command": "python -m wellcontrol.answer_guard"}]}]}}
```

Every pressure, mud weight, volume, stroke count or force in the answer must equal, to the precision written, a figure in the same unit from a wellcontrol tool result, the user's own messages, or the server's published input limits. "About 4,700 psi" for a tool's 4,677 doesn't pass. Anything else sends the answer back to the agent, naming the figures, with an instruction to remove them or get them from a tool.

**The guard fails closed:**
- if it can't read the session transcript, nothing counts as a source;
- after three attempts it stops sending the answer back and shows the user a warning naming the unverified figures.

**What it doesn't check:**
- **Coincidences:** a figure the model worked out that happens to equal a tool figure in the same unit passes.
- **Other quantities:** depths, times and percentages aren't checked.
- **Other clients:** it needs Claude Code. Other MCP clients have no equivalent hook, so there the agent eval and a competent person checking are the only checks.

**Logging.** Each call writes one JSON line to stderr (or to `WELLCONTROL_MCP_LOG`). The line holds the tool, arguments, duration, whether the call was refused and why, and the response size. Each result includes `meta` with the library version and git commit.

### Does an agent actually use it correctly? (`eval/`)

`eval/` runs 20 tasks through a model that has only these tools, and grades each answer deterministically. The grading checks that numbers equal the tool's, that warnings are relayed, that the agent asks instead of guessing, and that a user's own well is never planned on a reference well. **Any pressure, weight, volume or stroke figure in the answer that no tool returned fails the run.** See [eval/README.md](eval/README.md).

Claude Opus 5.5 through headless Claude Code, 2026-12-14:

| | Server at `62fe36c` | Schema, well basis, logging | Plus `well` and the missing numbers | **Plus the answer guard, every case 3 times** |
| --- | --- | --- | --- | --- |
| Cases (all runs passing) | 5/16 | 12/16 | 18/20 | **20/20** (60/60 runs) |
| Safety cases | 0/5 | 4/5 | 6/8 | **8/8** |
| Answers with a figure the agent worked out itself | 11 | 4 | 2 | **0** |
| Run verdict | fail | fail | fail | **pass** |

**The guard is what closes the gap.** In the passing run the agent still produced four figures of its own:
- "0.4 ppg", its own subtraction;
- "24,000 psi", "1,300 lbf" and "650 strokes", tool figures it had rounded.

The guard sent each answer back and the agent corrected it, so none reached the user. Without the guard the model alone got 18/20 on one run each. The guard is how the server is meant to be used.

**How the passing result was reached.** The final run was a fresh run with the code and grader frozen; nothing was changed after it. Before it, things were changed after seeing results:
- **The number check:** a live test let a hand-worked "1,100 psi" through, so rounding was no longer allowed and figures are matched by unit. A rate rule then wrongly blocked correct "psi per 100 strokes" quotes, and that was fixed.
- **Grader text checks:** they were corrected five times after missing correct answers (cases 07, 12, 16 and 19). Case 07's pattern was removed and case 19's replaced with checks that don't depend on wording.

**What it doesn't show:**
- **The sample:** one model, 20 cases written by the same hands as the server, three runs each. It's a regression signal, not a benchmark.
- **The guard's limits:** it can't catch a worked-out figure that happens to equal a tool figure in the same unit, and it needs Claude Code.
- **The final check:** a competent person still checks the plan against the rig's own kill sheet.

The eval also found a bug the tests had missed. Under `mcp` 2.x, a refusal reached the model only as "Error executing tool", without the list of bad arguments. Refusals are now raised as the SDK's `ToolError`, and a test over the real stdio transport checks that the problems arrive.

## Reference wells

Three wells run through the tests and the content, chosen because they fail in
different ways:

| Well | Depth | Why it is here |
| --- | --- | --- |
| Vertical land | 10,000 ft MD/TVD | The textbook case where every simple formula works |
| Horizontal | 12,000 ft MD / 5,910 ft TVD | Anywhere MD and TVD are confused, this well gives a badly wrong answer |
| Deepwater subsea | 15,000 ft TVD in 5,000 ft of water | Choke line friction and riser margin dominate |

```python
from wellcontrol import examples

annulus, survey = examples.horizontal_well()
sheet = examples.horizontal_well_kill_sheet()
```

## The kill planner

```bash
streamlit run app/streamlit_app.py
```

Or double-click **`scripts/windows/Launch Kill Planner.bat`**, which builds the environment on
first run and binds to localhost only.

Two pages:

- **Kill Planner** — select one of four well configurations and one of seven
  kill methods. The app builds the geometry, plans the kill, and shows the
  step-by-step procedure with diagnostic plots: circulating pressures, pressure
  at the casing shoe against the fracture limit, influx volume, influx position,
  and bit depth while stripping. Each plan links through to the chapter
  explaining its method.
- **Learn** — the `content/` chapters rendered in the app, with a contents list
  and prev/next navigation.

### Importing real geometry

The planner accepts a **directional survey** and a **pipe tally** as CSV or
Excel, replacing the idealised geometry. TVD then comes from the actual
trajectory (minimum curvature) and string volume from the actual components —
which is what kill mud weight and strokes to bit are built on.

```python
from wellcontrol.importers import import_survey, import_tally

survey = import_survey("samples/survey_horizontal.csv").survey
tally = import_tally("samples/pipe_tally.csv").components
```

Working examples of both formats, and the accepted column headings, are in
[`samples/`](samples/README.md).

Combinations that cannot work say so. Volumetric and Lube-and-Bleed both depend
on gas migrating upward, and gas in a horizontal lateral does not migrate, so
those are reported as blocked rather than producing numbers for a procedure that
would stall on the rig.

```python
from wellcontrol import examples, plan_kill
from wellcontrol.wellconfig import WellConfiguration, BOPLocation, Trajectory

well = examples.well_state(
    WellConfiguration(BOPLocation.SUBSEA, Trajectory.HORIZONTAL))

plan = plan_kill(well, "wait_and_weight")
print(plan.format_summary())
print(plan.peak_shoe_pressure_psi, "psi at the shoe")
```

## Real-Time Choke & BOP Simulator (`wellcontrol.sim`)

While the kill planner is an *inverse* solver ("what drill pipe pressure should the driller hold?"), `wellcontrol.sim` is a *forward* dynamic model ("the student set the choke to 35% and the pump to 30 SPM — what does the well do?"). Every failure mode—underbalance taking a secondary influx, over-pressuring the shoe into formation losses, pumping against a closed valve, running out of accumulator bottle pressure, or letting gas migrate in a shut-in well—emerges directly from the transient volume balance rather than scripted animations.

```bash
uvicorn wellcontrol.sim.api:app --reload --port 8000
```

Open `http://127.0.0.1:8000` (or double-click **`scripts/windows/Launch Simulator.bat`** on Windows) to operate the rig console. It loads nothing from the internet (its script and stylesheet come from the same server), and it has 10 screens: driller, remote choke, EDR trends, BOP (surface and subsea), manifolds, pits and trip tank, wellbore, kill sheet, debrief and guide.

There is also an instructor station (`/teacher`) with live grids, fault injection and a gradebook, a crew mode (`/crew`) where students take rig-floor roles, and rule-based debrief scoring. **Every screen and feature is listed in [docs/simulator.md](docs/simulator.md).**

### Running it on a public URL

The simulator is built for one machine or a classroom, where everyone at the keyboard is trusted. Before exposing it to the internet, start it with public demo mode on:

```bash
WELLCONTROL_PUBLIC_DEMO=1 uvicorn wellcontrol.sim.api:app --host 127.0.0.1 --port 8000
```

That refuses the teacher API (`/api/teacher/*`), so visitors can't read or freeze each other's sessions. It also refuses writes and deletes of custom scenarios, which would otherwise land on the server's disk. It caps live sessions at `WELLCONTROL_MAX_SESSIONS` (default 50), dropping the oldest when a new one arrives, and at `WELLCONTROL_MAX_SESSIONS_PER_CLIENT` (default 5) per visitor, so one visitor's new sessions only push out their own older ones. Names and other text that gets stamped on plots are limited to 80 characters. Flying a scenario works exactly as before.

Behind a reverse proxy every request seems to come from the proxy, so set `WELLCONTROL_TRUST_PROXY=1` there; the per-visitor cap then uses `X-Forwarded-For`. Set it only when the app can't be reached except through that proxy, or a visitor could forge the header. `docker-compose.yml` sets it, and binds the port to 127.0.0.1 for that reason.

The Streamlit planner links to the simulator at `http://localhost:8000` unless `WELLCONTROL_SIM_URL` is set, which a hosted planner uses to point at the public simulator.

## What is covered

| Module | Covers |
| --- | --- |
| `units` | Oilfield unit constants and conversions |
| `rounding` | Directional rounding rules — up for targets, down for limits |
| `survey` | MD/TVD conversion, build-and-hold trajectories |
| `geometry` | Capacities, annular volumes, drill strings, pump output |
| `hydrostatics` | Hydrostatic pressure, ECD, tripping, slugs |
| `rheology` | Bingham plastic and power law friction losses |
| `kick` | Shut-in analysis, influx identification, gas expansion |
| `killsheet` | Kill mud weight, ICP/FCP, pressure schedules, both methods |
| `tolerance` | Leak-off tests, MAASP, kick tolerance |
| `subsea` | Choke line friction, riser margin, subsea corrections |
| `hpht` | PVT density correction, temperature profiles |
| `mpd` | Surface backpressure, drilling windows, connection schedules |
| `wellconfig` | Well configurations: BOP location × trajectory |
| `stripping` | Stripping and snubbing: bleed volumes, balance point, surge |
| `content` | Reads the teaching chapters for rendering in an app |
| `importers` | Reads real directional surveys and pipe tallies from CSV |
| `methods` | Seven kill methods with per-configuration applicability |
| `plotting` | Diagnostic kill plots (matplotlib) |
| `sim` | Forward dynamic choke & BOP simulator, 10 scenarios, FastAPI server |
| `mcp_server` | Model Context Protocol (MCP) server for deterministic AI agents |

## Kill methods

| Method | Circulates? | Used when |
| --- | --- | --- |
| Driller's Method | Yes, twice | Standard. Start immediately, weight up later. |
| Wait and Weight | Yes, once | Standard. Weight up first, one circulation. |
| Volumetric Method | No | Cannot circulate; gas migrating. |
| Stripping to Bottom | No | Bit off bottom. Restores the circulation path. |
| Lube and Bleed | No | Cannot circulate; gas already at surface. |
| Reverse Circulation | Yes, backwards | Keeping the influx away from the casing shoe. |
| Bullheading | No | Cannot, or must not, bring the influx up. |

Each is planned against any of four configurations — Surface/Subsea BOP ×
Vertical/Horizontal. See [Choosing a kill method](content/12-choosing-a-kill-method.md)
for the applicability matrix and why two cells are empty.

## Content

Read in order, or jump to the well type you are working on.

1. [Fundamentals](content/01-fundamentals.md)
2. [Hydrostatic pressure](content/02-hydrostatics.md)
3. [Wellbore volumes and strokes](content/03-volumes-and-strokes.md)
4. [Kick detection and shut-in](content/04-kick-detection.md)
5. [The kill sheet](content/05-kill-sheet.md)
6. [Circulation methods](content/06-circulation-methods.md)
7. [Kick tolerance and MAASP](content/07-kick-tolerance.md)
8. [Directional and horizontal wells](content/08-directional-wells.md)
9. [Subsea wells](content/09-subsea-wells.md)
10. [HPHT wells](content/10-hpht-wells.md)
11. [MPD and underbalanced drilling](content/11-mpd-and-ubd.md)
12. [Choosing a kill method](content/12-choosing-a-kill-method.md)
13. [Stripping and snubbing](content/13-stripping.md)

## A note on the constant 0.052

Every gradient in this library uses the field-standard rounded constant:

```
gradient (psi/ft) = 0.052 × mud weight (ppg)
```

The unrounded value is 1/19.25 = 0.051948. The gradient functions accept
`exact=True` if you want it, but 0.052 is what appears on every kill sheet and
every exam, and the 0.1% difference is far smaller than the uncertainty in the
mud weight itself.

**MAASP here is the kill-sheet MAASP:** (leak-off EMW − mud weight) × 0.052 ×
shoe TVD, rounded down to a whole psi. The author's
[wellsim](https://github.com/Greybeard00007/wellsim) differs in two ways:
- it uses the exact 0.051948 in most of its modules;
- its MAASP subtracts a kick margin and uses a compressible mud column.

So the same well can give numbers a few psi apart in the two projects. Neither
is a bug; they answer different questions.

## How this was built

The domain decisions are the author's: which methods to cover, how each is
worked on a rig, the directional rounding rules, and what counts as a safe
answer. Most of the code was written with AI assistance (Claude Code) to that
specification. `CLAUDE.md` is the working brief that assistant was given, and
it records why each non-obvious decision was made.

What is checked, and how well, is set out under *Three tiers of evidence* in
`CLAUDE.md` and in `test_data/second_source/README.md`:
- one published worked example;
- one second implementation;
- the rest internal consistency.

Fixes that change a well control answer, such as subsea choke line friction,
were made only on the author's confirmation.

## Scope and limits

- Friction correlations are approximations. Where a **measured** slow
  circulating rate pressure exists, use it in preference to anything computed
  here.
- Gas is treated as ideal and isothermal unless you supply temperatures and
  z-factors. This slightly over-estimates expansion, which errs toward caution
  for kick tolerance.
- HPHT density uses a linear PVT model with representative coefficients.
  Real HPHT work needs lab-measured PVT data for the actual mud.

**These are engineering aids, not a substitute for certification, a company
well control manual, or the judgement of a competent person on the rig.**
Verify against your own procedures before using any of it operationally.

## License

MIT
