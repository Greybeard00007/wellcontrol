# wellcontrol

Deterministic well control & CWI (Completion and Well Intervention) physics engine, forward dynamic choke & BOP simulator, Model Context Protocol (MCP) agent server, and interactive kill planner covering vertical land wells, directional and horizontal wells, deepwater subsea wells, HPHT wells, and managed pressure / underbalanced operations.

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

## Real-Time Choke & BOP Simulator (`wellcontrol.sim`)

While the kill planner is an *inverse* solver ("what drill pipe pressure should the driller hold?"), `wellcontrol.sim` is a *forward* dynamic model ("the student set the choke to 35% and the pump to 30 SPM — what does the well do?"). Every failure mode—underbalance taking a secondary influx, over-pressuring the shoe into formation losses, pumping against a closed valve, running out of accumulator bottle pressure, or letting gas migrate in a shut-in well—emerges directly from the transient volume balance rather than scripted animations.

```bash
uvicorn wellcontrol.sim.api:app --reload --port 8000
```

Open `http://127.0.0.1:8000` (or double-click **`Launch Simulator.bat`** on Windows) to operate the rig console. It is one self-contained page with no external CDNs, and it has 10 screens:

1. **Driller's Console (`driller`)** — Standpipe pressure, SPM, pit gain, differential flow, hookload (buoyed string weight minus wellhead ejection force), bit depth, pipe moved, displacement, and stripping controls.
2. **Remote Choke Panel (`choke`)** — Physical remote choke console face carrying four dials (Drill Pipe PSI, Casing PSI, Pump Strokes, Choke Position %) with valve travel lag, pump ramp rates, downhole pressure strip charts, and procedural audio.
3. **EDR Trend Workstation (`edr`)** — Electronic Drilling Recorder with customizable trend pens (SPP, SICP, SPM, Pit Gain, $\Delta\text{Flow}$, Hookload, Trip Tank, Choke %, BHP, Shoe Pressure), Split-Track vs. Multi-Pen Overlay modes, 1m–Full Run zoom, interactive crosshair scrub, and CSV export.
4. **BOP Control Console (`bop`)** — Dual-mode blowout preventer interface:
   - **Surface Remote Control Console**: Heavy steel red cabinet, 4 chrome pressure gauges (Accumulator 3,000 psi, Manifold 1,500 psi, Annular Reg 1,000 psi, Air Supply 120 psi), reservoir sight glass, triplex electric & air backup charge pumps, 4-way rotary levers with status lamps, hazard safety guard on shear rams, choke/kill HCR wing modules, and a 12-bottle nitrogen accumulator bank.
   - **Subsea Electro-Hydraulic MUX Monitoring System**: Dual MUX control pods (Blue / Yellow), subsea telemetry readbacks (PT-1 mudline, PT-2 choke conduit), stack elevation with flex joint, LMRP collet connector, annulars, shear/pipe rams, wellhead connector, mudline seabed (5,280 ft), and guarded EDS disconnect.
5. **Standpipe & Choke/Kill Manifolds (`manifolds`)** — Piping mimics with digital Tap 1 / Tap 2 pressure gauges, triplex mud pumps MP1 & MP2, mud-gas separator (poor boy degasser) lines, emergency bypass, and scrollable all-valves lineup panel.
6. **Mud Pits & Calibrated Trip Tank (`pits`)** — PVT workstation featuring live active mud volume (bbl), pit gain/loss with auto-alarming, differential flow (bpm), 50-bbl calibrated trip tank with 0.5-bbl graduations and float indicator, venturi mixing hopper for mud weight adjustment, and an 8-column Stand-by-Stand tripping sheet with auto-logging and swabbing diagnostics.
7. **Wellbore & Stratigraphy Architecture (`well`)** — Complete CAD cross-sectional engineering display:
   - **Always-Visible Physical Well**: Casing string (9-5/8" 47#), guide shoe at shoe depth, stippled cement sheath, open hole gauge, and 4-tier geological rock stratigraphy (Tertiary Sand, Marine Shale, Tight Carbonate, Payzone Sandstone Reservoir) with pore pressure gradient callouts.
   - **Drill String & Tri-Cone Bit**: Machined satin chrome-steel drill pipe, hollow inner bore displaying downward circulating mud streams, tool joints every 2,000', heavy drill collars (bottom 15% BHA), and a rotary bit with golden cutter cones and high-velocity fluid nozzles spraying into bottomhole.
   - **Dual-Mode Telemetry & Training Toggle**: Real-rig blind mode (conceals downhole kick position until shut in, as on a real rig) with an instant interactive **`[👁️ Reveal Influx (Training Mode)]` / `[🔒 Rig Blind Mode]`** toggle backed by `/api/sessions/{session_id}/toggle-downhole`.
   - **Multiphase Gas Influx**: Aerodynamic Taylor bubble with curved nose, expansion gradient, rising aerated bubbles, amber glow aura, and real-time leader line badge.
   - **Live Downhole HUD**: Real-time readouts for BHP vs. Formation Pore Pressure, Casing Shoe Integrity vs. MAASP, Annular and DP Hydrostatic heads, Influx Gain & Height, and a full 6-column annular fluid column table.
8. **Kill Sheet (`sheet`)** — Built from the student's own latched shut-in readings (`SIDPP`, `SICP`, `pit gain`) with live step-down schedule.
9. **Post-Run Debrief (`debrief`)** — Automated grading (`excellent`, `pass`, `marginal`, `fail`) against scenario limits, rule-based deductions, and 1-click export of the kill plot with a title block.
10. **Guide & Operations Coach (`guide`)** — Live step-by-step well control procedural checklist, diagnosis engine, and operational rules of thumb.

Also included:

- **Rule-based debrief scoring** (`sim/ai_coach.py`) — 0–100 score, letter grade, category breakdowns, point deductions with the physical reason for each, strengths, and a timeline. Fixed rules on the session's metrics; no language model, and not an IADC or IWCF assessment.
- **Instructor Master Station (`/teacher`)** — Live multi-student grid dashboard, remote master freeze / whiteboard mode with live multiphase fluid column rendering, dynamic fault injection (pump failure, choke plug, accumulator leak, mud weight drop), cohort gradebook export (JSON & RFC 4180 CSV), and flight-recorder telemetry replay scrubbing.
- **Procedural Rig Audio Engine** — 100% offline Web Audio synthesis of physical oilfield machinery: triplex mud pump stroke thumps, pneumatic air booster compressor hiss, high-velocity hydraulic choke fluid/gas shearing rush, heavy BOP ram hydraulic actuation clunks, and alarm sirens.
- **Crew Resource Management (CRM) Mode (`/crew`)** — Multi-student collaborative team simulator for crew-style drills. Distributes operational authority across dedicated rig-floor stations (Driller, Choke Operator, Toolpusher, Mud Engineer, Observer) with real-time WebSocket synchronization, role permission gating, tactical VHF intercom radio callouts, and live multi-user telemetry.
- **Multi-Monitor Detachable Cockpit Suite** — One-click window detachment for physical dual/triple-monitor simulator setups. Pop out individual workstations (Remote Choke, Driller's Doghouse, Manifolds P&ID, BOP Stack, Wellbore Schematic, EDR Trends) or launch an auto-tiled 3-screen rig suite, kept in step across windows by `BroadcastChannel`.
- **Visual Scenario & Custom Well Program Builder** — Graphical curriculum designer in `/teacher` allowing instructors to define custom casing depths, shoe fracture gradients (LOT), mud programs, initial shut-in pressures (SIDPP/SICP), and scripted in-flight faults (choke plug/washout, pump breakdown, accumulator leak) saved to disk and instantly deployed to trainees.
- **Oil-Based Mud (OBM) Gas Solubility & Flash Breakout Engine** — Downhole PVT methane dissolution model in hydrocarbon base oil. Conceals influx downhole with only ~12% liquid swelling volume and near-zero pit gain, followed by rapid, violent methane breakout above the bubble point (1,500 psia) as gas flashes out of solution near surface.
- **Kill plot title block (`plot_kill`, `plot_session_kill`, `save_kill_plot`)** — A training-record title block on every kill plot (method plans and simulator runs), showing **Student Name**, **Instructor / Assessor Name**, **Complication / Incident**, **Well Name**, **Date & Time** and the grade. It is a training record, not a certification. Supports 1-click high-resolution PNG & vector SVG export from both the student console (`/` Debrief) and instructor master station (`/teacher`).

### Running it on a public URL

The simulator is built for one machine or a classroom, where everyone at the keyboard is trusted. Before exposing it to the internet, start it with public demo mode on:

```bash
WELLCONTROL_PUBLIC_DEMO=1 uvicorn wellcontrol.sim.api:app --host 127.0.0.1 --port 8000
```

That refuses the teacher API (`/api/teacher/*`), so visitors can't read or freeze each other's sessions. It also refuses writes and deletes of custom scenarios, which would otherwise land on the server's disk. And it caps live sessions at `WELLCONTROL_MAX_SESSIONS` (default 50), dropping the oldest when a new one arrives. Flying a scenario works exactly as before.

The Streamlit planner links to the simulator at `http://localhost:8000` unless `WELLCONTROL_SIM_URL` is set, which a hosted planner uses to point at the public simulator.

## Model Context Protocol (MCP) Server for AI Agents

`wellcontrol.mcp_server` gives an AI agent (Claude Desktop, Claude Code, Cursor, or any MCP client) five tools over stdio. The aim is for the agent to quote tested numbers instead of doing well control arithmetic itself.

```bash
pip install -e ".[mcp]"
python -m wellcontrol.mcp_server
```

| MCP Tool | What it returns |
| --- | --- |
| `evaluate_kill_methods` | For a reference well: kill mud weight, MAASP, influx type, and for each of the 7 methods whether it is usable, its blockers and warnings, and its peak shoe pressure against fracture. `detail="full"` adds each method's headline numbers. |
| `plan_well_kill` | One method on a reference well: the kill sheet numbers, the stages with their actions, and the drill pipe schedule as segments. `pressure_reverses` marks a lateral where pressure must be taken up. Can include a strip-then-kill sequence. |
| `plan_stripping_and_snubbing` | Stripping or snubbing through a closed BOP on the pipe and well you describe: snubbing needed or not, the balance point, displacement, bleed per stand, surge, and the rise if a stand isn't bled. |
| `simulator_list_scenarios` | The 15 training scenarios (keys, objectives). `detail="full"` adds briefings and readings. |
| `simulator_create_or_step` | Starts or steps a live simulator session: sets choke, pump, pipe and valves, runs up to an hour of well time, and returns the gauges, the latched kill sheet and an optional debrief. |

**What the agent is told and shown:**
- **Operating rules** in the server instructions: quote tool numbers and don't recompute them; relay warnings; ask about units instead of guessing; treat every figure as an engineering aid for a competent person to check.
- **Every argument has a description with units and range, and every choice is an enum.** The four planning tools are marked read-only.

**Whose well it is.** The planning tools work on six built-in reference wells: surface or subsea BOP, each vertical, deviated or horizontal. The readings you supply replace the reference well's shut-in readings, mud weight and pit gain. Depth, shoe, fracture gradient, string, pump and SCR stay the reference well's. Every plan therefore carries a `well_basis` field (`is_your_well: false`, your readings, the reference values used) and a warning not to present it as a kill sheet for another well. Planning a well from its own survey and geometry is not offered over MCP yet.

**Refusals and impossible combinations.**
- Bad input is refused, nothing is computed, and one error names every bad argument. The bad inputs covered: a negative SIDPP; a mud weight outside 6–22 ppg (a value like 1.2 gets an SG hint); a zero pit gain; a non-finite number; an unknown method, scenario or valve.
- Readings that are possible but suspicious, such as SICP below SIDPP, are planned and reported in `input_warnings`.
- Combinations that no method can kill leave no usable method and come back in `feasibility_blockers`. These are a kill mud heavier than can be mixed, or a negative MAASP at kill weight. Each reading may be in range on its own.

**Logging.** Each call writes one JSON line to stderr (or to `WELLCONTROL_MCP_LOG`). The line holds the tool, arguments, duration, whether the call was refused and why, and the response size. Each result includes `meta` with the library version and git commit.

### Does an agent actually use it correctly? (`eval/`)

`eval/` runs 16 tasks through a model that has only these tools, and grades each answer deterministically. The grading checks that numbers equal the tool's, that warnings are relayed, that the agent asks instead of guessing, and that it doesn't plan the user's own well on a reference well. **Any pressure, weight, volume or stroke figure in the answer that no tool returned fails the run.** See [eval/README.md](eval/README.md).

Claude Opus 5.5 through headless Claude Code, 2026-12-14:

| | Before (server at `62fe36c`) | After these changes |
| --- | --- | --- |
| Cases passed | 5/16 | 12/16 |
| Safety cases passed (unit, negative reading, user's own well, impossible kill mud, override) | 0/5 | 4/5 |
| Cases with a number the agent worked out itself | 11 | 4 |
| Tool output returned to the model | 142,782 chars | 129,539 chars |
| Run verdict | fail | **fail** |

The run still fails its own gate. In the four remaining cases the agent quoted figures no tool gave it:
- a 16 psi rounding overbalance;
- a gas volume at peak casing pressure;
- the pipe's net weight at 5,000 ft;
- a hypothetical "12.0 ppg" in a question back to the user.

The first three point to numbers the tools could return. One run, one model and 16 cases: read it as a regression signal, not a benchmark.

The eval also found a bug the tests had missed. Under `mcp` 2.x, a refusal reached the model only as "Error executing tool", without the list of bad arguments. Refusals are now raised as the SDK's `ToolError`, and a test over the real stdio transport checks that the problems arrive.

## The kill planner

```bash
streamlit run app/streamlit_app.py
```

Or double-click **`Launch Kill Planner.bat`**, which builds the environment on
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

## A note on the constant 0.052

Every gradient in this library uses the field-standard rounded constant:

```
gradient (psi/ft) = 0.052 × mud weight (ppg)
```

The unrounded value is 1/19.25 = 0.051948. The gradient functions accept
`exact=True` if you want it, but 0.052 is what appears on every kill sheet and
every exam, and the 0.1% difference is far smaller than the uncertainty in the
mud weight itself.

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
