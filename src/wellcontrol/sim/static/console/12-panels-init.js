
function initBopInterlockUI() {
  const masterBtn = $("btn-master-operate");
  const latchChk = $("chk-master-latch");

  if (masterBtn) {
    const engage = (e) => {
      e?.preventDefault();
      bopMasterEngaged = true;
      if (typeof playSwitchClick === "function") playSwitchClick();
      updateMasterInterlockUI();
    };
    const release = (e) => {
      e?.preventDefault();
      bopMasterEngaged = false;
      updateMasterInterlockUI();
    };

    masterBtn.addEventListener("mousedown", engage);
    window.addEventListener("mouseup", release);
    masterBtn.addEventListener("touchstart", engage, { passive: false });
    window.addEventListener("touchend", release);
  }

  if (latchChk) {
    latchChk.addEventListener("change", () => {
      if (typeof playSwitchClick === "function") playSwitchClick();
      updateMasterInterlockUI();
    });
  }

  // Spacebar 2-Handed Interlock Support
  window.addEventListener("keydown", (e) => {
    if (e.code === "Space" && !["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement?.tagName)) {
      if (!bopMasterEngaged) {
        bopMasterEngaged = true;
        if (typeof playSwitchClick === "function") playSwitchClick();
        updateMasterInterlockUI();
      }
      e.preventDefault();
    }
  });

  window.addEventListener("keyup", (e) => {
    if (e.code === "Space") {
      bopMasterEngaged = false;
      updateMasterInterlockUI();
      e.preventDefault();
    }
  });
}

function initAccumHpuUI() {
  if ($("btn-reg-dec")) $("btn-reg-dec").onclick = () => {
    annularRegulatorPsi = Math.max(500, annularRegulatorPsi - 100);
    if ($("acc-ann-psi")) $("acc-ann-psi").textContent = annularRegulatorPsi.toLocaleString() + " psi";
    if (typeof playSwitchClick === "function") playSwitchClick();
    if (currentGauges) updateGauges(currentGauges);
  };
  if ($("btn-reg-inc")) $("btn-reg-inc").onclick = () => {
    annularRegulatorPsi = Math.min(1800, annularRegulatorPsi + 100);
    if ($("acc-ann-psi")) $("acc-ann-psi").textContent = annularRegulatorPsi.toLocaleString() + " psi";
    if (typeof playSwitchClick === "function") playSwitchClick();
    if (currentGauges) updateGauges(currentGauges);
  };
  if ($("btn-shear-bypass")) $("btn-shear-bypass").onclick = () => {
    isShearBypassActive = !isShearBypassActive;
    $("btn-shear-bypass").textContent = isShearBypassActive ? "BYPASS: ON (3,000 PSI)" : "BYPASS: OFF (1,500 PSI)";
    $("btn-shear-bypass").style.background = isShearBypassActive ? "#991b1b" : "#1e293b";
    $("btn-shear-bypass").style.color = isShearBypassActive ? "#fff" : "#facc15";
    if (typeof playSwitchClick === "function") playSwitchClick();
    if (currentGauges) updateGauges(currentGauges);
  };
  if ($("btn-force-charge")) $("btn-force-charge").onclick = () => {
    if (typeof playAccumPumpChuff === "function") playAccumPumpChuff();
    if ($("txt-triplex-stat")) $("txt-triplex-stat").textContent = "PUMPING...";
    setTimeout(() => {
      if ($("txt-triplex-stat")) $("txt-triplex-stat").textContent = "AUTO";
    }, 1200);
  };
}

function initChairUI() {
  if ($("btn-mode-dual")) {
    $("btn-mode-dual").onclick = () => {
      cockpitMode = "dual";
      updateCockpitLayout();
    };
  }
  if ($("btn-mode-single")) {
    $("btn-mode-single").onclick = () => {
      cockpitMode = "single";
      updateCockpitLayout();
    };
  }
  if ($("btn-cockpit-swap")) {
    $("btn-cockpit-swap").onclick = swapCockpitScreens;
  }

  // Left & Right display screen pickers
  document.querySelectorAll("#picker-left button[data-pick]").forEach(btn => {
    btn.onclick = () => setLeftCockpitScreen(btn.dataset.pick);
  });
  document.querySelectorAll("#picker-right button[data-pick]").forEach(btn => {
    btn.onclick = () => setRightCockpitScreen(btn.dataset.pick);
  });

  // Focus / Zoom buttons
  if ($("btn-zoom-left")) {
    $("btn-zoom-left").onclick = () => {
      cockpitMode = "single";
      switchScreen(leftScreen);
    };
  }
  if ($("btn-zoom-right")) {
    $("btn-zoom-right").onclick = () => {
      cockpitMode = "single";
      switchScreen(rightScreen);
    };
  }

  // Pop-out buttons
  if ($("btn-pop-left")) {
    $("btn-pop-left").onclick = () => popOutScreen(leftScreen);
  }
  if ($("btn-pop-right")) {
    $("btn-pop-right").onclick = () => popOutScreen(rightScreen);
  }

  // Guarded EDS button on lower bridge
  const guardEds = $("guard-cyber-eds");
  if (guardEds) {
    guardEds.onclick = () => {
      bopGuardOpen.eds = !bopGuardOpen.eds;
      guardEds.classList.toggle("open", bopGuardOpen.eds);
      if (typeof playGuardSnap === "function") playGuardSnap();
    };
  }
  const btnCyberEds = $("btn-chair-eds");
  if (btnCyberEds) {
    btnCyberEds.onclick = async () => {
      if (!bopGuardOpen.eds) {
        if (typeof playInterlockBuzz === "function") playInterlockBuzz();
        alert("EDS GUARD ENGAGED: Lift red safety guard before pressing Emergency Disconnect.");
        return;
      }
      if (typeof playAlarmSiren === "function") playAlarmSiren(true);
      if (typeof playHydraulicWhoosh === "function") playHydraulicWhoosh();
      await toggleValve("annular");
      await toggleValve("blind_rams");
    };
  }
}

/* ================= REMOTE CHOKE CONSOLE & TACTICAL ARMRESTS ================= */
let rcpSpeedRate = 1.5; // % per second
let rcpStrokeOffset = 0;
let rcpLeverTimer = null;

function setRcpChokeSpeed(spd) {
  rcpSpeedRate = spd;
  document.querySelectorAll(".rcp-speed-btn").forEach(btn => {
    btn.classList.toggle("active", Math.abs(Number(btn.dataset.rcpspeed) - spd) < 0.05);
  });
  if ($("lbl-rcp-speed")) $("lbl-rcp-speed").textContent = `RATE: ${spd.toFixed(1)}% / SEC`;
  if (typeof playSwitchClick === "function") playSwitchClick();
}

function stepRcpChoke(delta) {
  const cur = Number($("choke").value || 0);
  const nextVal = Math.max(0, Math.min(100, cur + delta));
  $("choke").value = nextVal;
  $("choke-read").textContent = nextVal.toFixed(1);
  if ($("rcp-choke-pct-led")) $("rcp-choke-pct-led").textContent = nextVal.toFixed(1) + "%";
  if ($("rcp-choke-64ths-led")) $("rcp-choke-64ths-led").textContent = (nextVal / 100 * 64).toFixed(1) + " / 64ths";
  send("choke", {percent: nextVal});
}

function startRcpLeverActuation(direction) {
  stopRcpLeverActuation();
  startChokeHiss();
  const dirSign = direction === "open" ? 1 : -1;
  const btn = direction === "open" ? $("btn-rcp-choke-open") : $("btn-rcp-choke-close");
  if (btn) btn.classList.add("active");
  const holdBtn = $("btn-rcp-choke-hold");
  if (holdBtn) holdBtn.style.background = "transparent";

  // Tick every 50ms (20 ticks/sec)
  rcpLeverTimer = setInterval(() => {
    const step = (rcpSpeedRate / 20.0) * dirSign;
    const cur = Number($("choke").value || 0);
    const nextVal = Math.max(0, Math.min(100, cur + step));
    $("choke").value = nextVal;
    $("choke-read").textContent = nextVal.toFixed(1);
    if ($("rcp-choke-pct-led")) $("rcp-choke-pct-led").textContent = nextVal.toFixed(1) + "%";
    if ($("rcp-choke-64ths-led")) $("rcp-choke-64ths-led").textContent = (nextVal / 100 * 64).toFixed(1) + " / 64ths";
    send("choke", {percent: nextVal});
  }, 50);
}

function stopRcpLeverActuation() {
  if (rcpLeverTimer) {
    clearInterval(rcpLeverTimer);
    rcpLeverTimer = null;
  }
  stopChokeHiss();
  if ($("btn-rcp-choke-open")) $("btn-rcp-choke-open").classList.remove("active");
  if ($("btn-rcp-choke-close")) $("btn-rcp-choke-close").classList.remove("active");
  if ($("btn-rcp-choke-hold")) $("btn-rcp-choke-hold").style.background = "#1e293b";
}

function initRcpConsoleUI() {
  const btnOpen = $("btn-rcp-choke-open");
  const btnClose = $("btn-rcp-choke-close");
  if (btnOpen) {
    btnOpen.addEventListener("mousedown", (e) => { e.preventDefault(); startRcpLeverActuation("open"); });
    btnOpen.addEventListener("touchstart", (e) => { e.preventDefault(); startRcpLeverActuation("open"); }, { passive: false });
  }
  if (btnClose) {
    btnClose.addEventListener("mousedown", (e) => { e.preventDefault(); startRcpLeverActuation("close"); });
    btnClose.addEventListener("touchstart", (e) => { e.preventDefault(); startRcpLeverActuation("close"); }, { passive: false });
  }
  window.addEventListener("mouseup", stopRcpLeverActuation);
  window.addEventListener("touchend", stopRcpLeverActuation);

  document.querySelectorAll(".rcp-speed-btn").forEach(btn => {
    btn.onclick = () => setRcpChokeSpeed(Number(btn.dataset.rcpspeed));
  });

  const resetBtn = $("btn-rcp-reset-stk");
  if (resetBtn) {
    resetBtn.onclick = () => {
      if (currentGauges) rcpStrokeOffset = currentGauges.strokes || 0;
      if ($("rcp-stk-led")) $("rcp-stk-led").textContent = "0";
      if (typeof playSwitchClick === "function") playSwitchClick();
    };
  }
}

function initChairArmrestUI() {
  if ($("btn-cb-kill-spm")) {
    $("btn-cb-kill-spm").onclick = () => {
      if (typeof playSwitchClick === "function") playSwitchClick();
      $("pump").value = 30;
      send("pump", {spm: 30});
    };
  }
  const stepSpm = (d) => {
    if (typeof playSwitchClick === "function") playSwitchClick();
    const cur = Number($("pump").value || 0);
    const nxt = Math.max(0, Math.min(80, cur + d));
    $("pump").value = nxt;
    send("pump", {spm: nxt});
  };
  if ($("btn-cb-spm-p5")) $("btn-cb-spm-p5").onclick = () => stepSpm(5);
  if ($("btn-cb-spm-m5")) $("btn-cb-spm-m5").onclick = () => stepSpm(-5);
  if ($("btn-cb-spm-p1")) $("btn-cb-spm-p1").onclick = () => stepSpm(1);
  if ($("btn-cb-spm-m1")) $("btn-cb-spm-m1").onclick = () => stepSpm(-1);
  if ($("btn-cb-spm-stop")) {
    $("btn-cb-spm-stop").onclick = () => {
      if (typeof playSwitchClick === "function") playSwitchClick();
      $("pump").value = 0;
      send("pump", {spm: 0});
    };
  }
  if ($("btn-cb-rig-horn")) {
    $("btn-cb-rig-horn").onclick = () => {
      playRigHorn();
    };
  }
  if ($("btn-cb-strip-out")) {
    $("btn-cb-strip-out").onclick = () => {
      $("strip").value = -30;
      send("strip", {feet_per_min: -30});
    };
  }
  if ($("btn-cb-strip-stop")) {
    $("btn-cb-strip-stop").onclick = () => {
      $("strip").value = 0;
      send("strip", {feet_per_min: 0});
    };
  }
  if ($("btn-cb-strip-in")) {
    $("btn-cb-strip-in").onclick = () => {
      $("strip").value = 30;
      send("strip", {feet_per_min: 30});
    };
  }
  if ($("btn-cb-chk-close")) $("btn-cb-chk-close").onclick = () => stepRcpChoke(-0.5);
  if ($("btn-cb-chk-open")) $("btn-cb-chk-open").onclick = () => stepRcpChoke(0.5);
  if ($("btn-cb-chk-shut")) $("btn-cb-chk-shut").onclick = () => {
    $("choke").value = 0;
    send("choke", {percent: 0});
  };
  if ($("btn-cb-alarm-ack")) {
    $("btn-cb-alarm-ack").onclick = () => {
      alarmAnnunciatorMuted = !alarmAnnunciatorMuted;
      playAlarmSiren(!alarmAnnunciatorMuted);
      $("btn-cb-alarm-ack").classList.toggle("silenced", alarmAnnunciatorMuted);
      $("btn-cb-alarm-ack").textContent = alarmAnnunciatorMuted ? "🔇 ALARM MUTED" : "🔕 MUTE / ACK";
      if (typeof playSwitchClick === "function") playSwitchClick();
    };
  }
  if ($("btn-rigfloor-dual")) {
    $("btn-rigfloor-dual").onclick = () => {
      const p1 = window.open(`${window.location.origin}/?session=${sessionId}&screen=driller&popout=1`, "_blank", "width=1200,height=800");
      const p2 = window.open(`${window.location.origin}/?session=${sessionId}&screen=bop&popout=1`, "_blank", "width=1200,height=800");
      if (p1 || p2) {
        if (typeof playSwitchClick === "function") playSwitchClick();
      }
    };
  }
}

async function init() {
  initEdrUI();
  initChairUI();
  initBopInterlockUI();
  initAccumHpuUI();
  initRcpConsoleUI();
  initChairArmrestUI();
  await loadScenarios();
  const urlParams = new URLSearchParams(window.location.search);
  const sessionParam = urlParams.get("session");
  const scenarioParam = urlParams.get("scenario");
  const screenParam = urlParams.get("screen");
  const isPopout = urlParams.get("popout") === "1" || urlParams.get("standalone") === "1";

  if (scenarioParam && $("scenario")) {
    $("scenario").value = scenarioParam;
  }

  if (isPopout) {
    applyPopoutMode(screenParam || "driller");
  } else if (screenParam) {
    switchScreen(screenParam);
  }

  const viewParam = urlParams.get("view");
  if (viewParam === "subsea" || viewParam === "surface") {
    bopViewMode = viewParam;
    updateBopToggleBtns();
    if (screen === "bop") drawBopPanel();
  }

  if (sessionParam) {
    try {
      const snap = await api(`/api/sessions/${sessionParam}`);
      sessionId = sessionParam;
      paint(snap.gauges);
      lineupCache = snap.lineup;
      drawLineup(snap.lineup);
      if (snap.scenario) {
        showBriefing(snap.scenario.key);
        if ($("scenario")) $("scenario").value = snap.scenario.key;
      }
      loadSheet();
      if (!isPopout && !screenParam) updateCockpitLayout();
      redraw();
      setInterval(poll, 250);
      return;
    } catch (e) {
      console.warn("Could not attach to session from URL:", e);
    }
  }
  await start();
  if (!isPopout && !screenParam) updateCockpitLayout();
  redraw();
  setInterval(poll, 250);
}

init();
