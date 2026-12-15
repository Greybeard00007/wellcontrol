const $ = (id) => document.getElementById(id);
let sessionId = null, nextEvent = 0, trace = [], busy = false, screen = "driller";
let formationPsi = null, fracPsi = null, maaspPsi = null, downholeVisible = true;
let lineupCache = [], schematicCache = null;
let currentGauges = null, lastSheetPoll = 0, currentKillSheet = null;
// Readings the equipment panels draw from, kept here so a redraw does not have
// to go back to the server for numbers the last poll already brought.
let accumulatorPsi = 3000, manifoldPsi = 3000, accumulatorOk = true;
let annularRegulatorPsi = 1000, isShearBypassActive = false;
let drillPipePsi = 0, chokePsi = 0, clfPsi = 0, chokePercent = 0;

async function api(path, options) {
  const r = await fetch(path, Object.assign(
    {headers: {"Content-Type": "application/json"}}, options || {}));
  if (!r.ok) throw new Error(await r.text());
  return r.status === 204 ? null : r.json();
}

/* ------------------------------ lifecycle ------------------------------ */
async function loadScenarios() {
  const list = (await api("/api/scenarios")).scenarios;
  $("scenario").innerHTML = list
    .map(s => `<option value="${s.key}">${s.is_custom ? '🛠️ [Custom] ' : ''}${s.name}</option>`).join("");
  window._scenarios = list;
}

function showBriefing(key) {
  const s = (window._scenarios || []).find(x => x.key === key);
  if (!s) return;
  $("brief-name").textContent = s.name;
  $("brief-obj").textContent = s.objective;
  $("brief-text").textContent = s.briefing;
  // That something can go wrong is worth saying. What, and when, is not --
  // a student who knows the choke plugs at stroke 2,000 is not being tested
  // on noticing that the choke has plugged.
  $("brief-warn").textContent = s.has_faults
    ? "Equipment on this exercise may not behave. Watch the gauges."
    : "";
}

async function start() {
  const created = await api("/api/sessions", {
    method: "POST",
    body: JSON.stringify({scenario: $("scenario").value})
  });
  showBriefing($("scenario").value);
  sessionId = created.session_id;
  if ($("link-crew")) $("link-crew").href = `/crew?session=${sessionId}`;
  nextEvent = 0; trace = []; schematicCache = null;
  $("log").innerHTML = "";
  await api(`/api/sessions/${sessionId}/speed`, {
    method: "POST", body: JSON.stringify({speed: Number($("speed").value)})
  });
  lineupCache = created.lineup || [];
  drawLineup(created.lineup);
  paint(created.gauges);
  loadSheet();
  if (typeof notifyCockpitState === "function") notifyCockpitState("restart", { sessionId });
  redraw();
}

async function poll() {
  if (!sessionId || busy) return;
  busy = true;
  try {
    const snap = await api(
      `/api/sessions/${sessionId}?since_event=${nextEvent}&trace_limit=720`);
    trace = snap.trace;
    nextEvent = snap.events.next_index;
    snap.events.events.forEach(addEvent);
    lineupCache = snap.lineup;
    schematicCache = snap.schematic;
    paint(snap.gauges);
    redraw();
  } catch (e) { console.error(e); }
  finally { busy = false; }
}

async function updateSheetThrottled() {
  const now = Date.now();
  if (now - lastSheetPoll >= 1000) {
    lastSheetPoll = now;
    await loadSheet();
  }
}

function redraw() {
  if (screen === "choke") drawCharts();
  else if (screen === "driller") drawPits();
  else if (screen === "edr") drawEdr();
  else if (screen === "bop") { drawBopPanel(); drawLineup(lineupCache); }
  else if (screen === "manifolds") {
    drawStandpipeManifold(); drawChokeKillManifold(); drawPid();
    drawLineup(lineupCache);
  }
  else if (screen === "pits") {
    drawPitSchematic();
    drawPanel("c-pits-detail", [
      {key: "pit_gain_bbl", colour: css("--csg")},
      {key: "flow_out_bpm", colour: css("--bhp"), scale: 10},
      {key: "flow_in_bpm", colour: css("--dp"), scale: 10},
    ], []);
    drawLineup(lineupCache);
  }
  else if (screen === "well") drawSchematic();
  else if (screen === "sheet") updateSheetThrottled();
  else if (screen === "guide") renderGuide();
}
