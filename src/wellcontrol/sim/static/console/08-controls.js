
/* ------------------------------- controls ------------------------------ */
let chokeTimer = null;
$("choke").addEventListener("input", () => {
  $("choke-read").textContent = Number($("choke").value).toFixed(1);
  clearTimeout(chokeTimer);
  chokeTimer = setTimeout(() => send("choke", {percent: Number($("choke").value)}), 60);
});
$("pump").addEventListener("input", () => {
  $("pump-read").textContent = $("pump").value;
});
$("pump").addEventListener("change", () => send("pump", {spm: Number($("pump").value)}));
$("strip").addEventListener("input", () => {
  $("strip-read").textContent = $("strip").value;
});
$("strip").addEventListener("change", () => send("strip", {feet_per_min: Number($("strip").value)}));

if ($("btn-set-mw")) {
  $("btn-set-mw").addEventListener("click", () => {
    const ppg = Number($("mw-val").value);
    if (ppg > 0) send("mud-weight", {ppg: ppg});
  });
}
if ($("btn-set-kmw")) {
  $("btn-set-kmw").addEventListener("click", () => {
    if (currentGauges && currentGauges.target_kill_mud_weight_ppg) {
      $("mw-val").value = currentGauges.target_kill_mud_weight_ppg.toFixed(1);
      send("mud-weight", {ppg: currentGauges.target_kill_mud_weight_ppg});
    }
  });
}
if ($("btn-zero-pit")) {
  $("btn-zero-pit").addEventListener("click", () => send("zero-pits", {}));
}
if ($("btn-zero-tt")) {
  $("btn-zero-tt").addEventListener("click", () => send("zero-trip-tank", {}));
}

/* PVT and Trip Tank Screen controls */
if ($("pvt-btn-test-horn")) {
  $("pvt-btn-test-horn").addEventListener("click", () => {
    if (typeof playRigHorn === "function") playRigHorn();
  });
}
if ($("pvt-btn-zero-pit")) {
  $("pvt-btn-zero-pit").addEventListener("click", () => send("zero-pits", {}));
}
if ($("pvt-btn-zero-tt")) {
  $("pvt-btn-zero-tt").addEventListener("click", () => send("zero-trip-tank", {}));
}
if ($("pvt-btn-fill-tt")) {
  $("pvt-btn-fill-tt").addEventListener("click", () => send("fill-trip-tank", {}));
}
if ($("pvt-btn-fill-kmw")) {
  $("pvt-btn-fill-kmw").addEventListener("click", () => {
    if (currentGauges && currentGauges.target_kill_mud_weight_ppg) {
      if ($("pvt-mw-input")) $("pvt-mw-input").value = currentGauges.target_kill_mud_weight_ppg.toFixed(1);
      send("mud-weight", {ppg: currentGauges.target_kill_mud_weight_ppg});
    }
  });
}
if ($("pvt-btn-set-mw")) {
  $("pvt-btn-set-mw").addEventListener("click", () => {
    const ppg = Number($("pvt-mw-input").value);
    if (ppg > 0) send("mud-weight", {ppg: ppg});
  });
}
if ($("pvt-btn-step-mw")) {
  $("pvt-btn-step-mw").addEventListener("click", () => {
    const cur = currentGauges ? currentGauges.active_mud_weight_ppg || 9.8 : 9.8;
    const nextVal = Math.min(25.0, cur + 0.5);
    if ($("pvt-mw-input")) $("pvt-mw-input").value = nextVal.toFixed(1);
    send("mud-weight", {ppg: nextVal});
  });
}
if ($("btn-hi-alarm-inc")) {
  $("btn-hi-alarm-inc").onclick = () => { pvtHighAlarm += 1.0; $("lbl-hi-alarm").textContent = (pvtHighAlarm >= 0 ? "+" : "") + pvtHighAlarm.toFixed(1); };
  $("btn-hi-alarm-dec").onclick = () => { pvtHighAlarm = Math.max(1.0, pvtHighAlarm - 1.0); $("lbl-hi-alarm").textContent = (pvtHighAlarm >= 0 ? "+" : "") + pvtHighAlarm.toFixed(1); };
  $("btn-lo-alarm-inc").onclick = () => { pvtLowAlarm = Math.min(-1.0, pvtLowAlarm + 1.0); $("lbl-lo-alarm").textContent = pvtLowAlarm.toFixed(1); };
  $("btn-lo-alarm-dec").onclick = () => { pvtLowAlarm -= 1.0; $("lbl-lo-alarm").textContent = pvtLowAlarm.toFixed(1); };
}
if ($("btn-ts-log")) {
  $("btn-ts-log").onclick = logTripStand;
}
if ($("btn-ts-auto")) {
  $("btn-ts-auto").onclick = () => {
    autoLogTrip = !autoLogTrip;
    $("btn-ts-auto").textContent = `⚡ Auto-Log Every 90 ft: ${autoLogTrip ? "ON" : "OFF"}`;
    $("btn-ts-auto").className = autoLogTrip ? "on" : "";
  };
}
if ($("btn-ts-reset")) {
  $("btn-ts-reset").onclick = () => {
    tripSheetData = [];
    if (currentGauges) {
      lastTripPipeMoved = currentGauges.pipe_moved_ft || 0;
      lastTripTankVol = currentGauges.trip_tank_volume_bbl || 50.0;
    }
    renderTripSheet();
  };
}

window.addEventListener("keydown", e => {
  if (e.target && (e.target.tagName === "INPUT" || e.target.tagName === "SELECT")) return;
  if (e.code === "Space") {
    e.preventDefault();
    const curSpeed = Number($("speed").value);
    const newSpeed = curSpeed > 0 ? 0 : 1;
    $("speed").value = newSpeed;
    send("speed", {speed: newSpeed});
  } else if (e.key === "[" || e.key === "ArrowLeft") {
    const cur = Number($("choke").value);
    const nextVal = Math.max(0, cur - 1);
    $("choke").value = nextVal;
    $("choke-read").textContent = nextVal.toFixed(1);
    send("choke", {percent: nextVal});
  } else if (e.key === "]" || e.key === "ArrowRight") {
    const cur = Number($("choke").value);
    const nextVal = Math.min(100, cur + 1);
    $("choke").value = nextVal;
    $("choke-read").textContent = nextVal.toFixed(1);
    send("choke", {percent: nextVal});
  } else if (e.key >= "1" && e.key <= "9") {
    const tabBtns = document.querySelectorAll("#tabs button[data-screen]");
    const idx = Number(e.key) - 1;
    if (idx < tabBtns.length) tabBtns[idx].click();
  } else if (e.key === "p" || e.key === "P") {
    if (!e.ctrlKey && !e.metaKey) {
      popOutScreen(screen || "driller");
    }
  }
});

const SCREEN_TITLES = {
  driller: "Driller's Doghouse Console",
  choke: "Remote Hydraulic Choke Panel",
  edr: "Electronic Drilling Recorder (EDR Trends)",
  bop: "BOP Control Stack & Accumulators",
  manifolds: "Standpipe & Choke Manifolds (P&ID)",
  pits: "Mud Pits, PVT & Calibrated Trip Tank",
  well: "Live Wellbore & Stratigraphy Schematic",
  sheet: "Kill Sheet Calculator & Step-Down Schedule",
  debrief: "Post-Run Assessment & Coaching",
  guide: "Simulator Operations Guide"
};

function switchScreen(targetScreen) {
  if (!targetScreen) return;
  screen = targetScreen;
  document.querySelectorAll("#tabs button[data-screen]").forEach(x => {
    x.classList.toggle("active", x.dataset.screen === screen);
  });
  document.querySelectorAll(".screen").forEach(s => s.classList.remove("active"));
  const targetEl = $("s-" + screen);
  if (targetEl) targetEl.classList.add("active");
  if (screen === "sheet") loadSheet();
  else if (screen === "debrief") loadDebrief();
  if (SCREEN_TITLES[screen] && $("popout-title")) {
    $("popout-title").textContent = SCREEN_TITLES[screen];
  }
  document.title = (document.body.classList.contains("is-popout") ? "[Station] " : "") +
    (SCREEN_TITLES[screen] || "Simulator") + (sessionId ? ` (${sessionId})` : "");
  redraw();
}

async function send(what, body) {
  if (!sessionId) return;
  paint((await api(`/api/sessions/${sessionId}/${what}`, {
    method: "POST", body: JSON.stringify(body)
  })).gauges);
  if (typeof notifyCockpitState === "function") {
    notifyCockpitState("state_change", { what });
  }
}
document.querySelectorAll("[data-choke]").forEach(b => b.onclick = () => {
  const raw = b.dataset.choke;
  const v = (raw[0] === "+" || raw[0] === "-")
    ? Number($("choke").value) + Number(raw) : Number(raw);
  const capped = Math.max(0, Math.min(100, v));
  $("choke").value = capped; send("choke", {percent: capped});
});
document.querySelectorAll("[data-pump]").forEach(b => b.onclick = () => {
  $("pump").value = b.dataset.pump; send("pump", {spm: Number(b.dataset.pump)});
});
document.querySelectorAll("[data-strip]").forEach(b => b.onclick = () => {
  $("strip").value = b.dataset.strip; send("strip", {feet_per_min: Number(b.dataset.strip)});
});
$("speed").addEventListener("change", () => send("speed", {speed: Number($("speed").value)}));
$("restart").onclick = () => start();
$("scenario").addEventListener("change", () => start());
$("db-require").addEventListener("change", loadDebrief);

if ($("btn-save-plot-meta")) $("btn-save-plot-meta").onclick = saveKillPlotMetadata;
if ($("btn-render-plot-preview")) $("btn-render-plot-preview").onclick = saveKillPlotMetadata;
if ($("btn-show-plot")) $("btn-show-plot").onclick = renderKillPlotImage;

$("tabs").addEventListener("click", e => {
  const b = e.target.closest("button[data-screen]"); if (!b) return;
  switchScreen(b.dataset.screen);
});
window.addEventListener("resize", redraw);
