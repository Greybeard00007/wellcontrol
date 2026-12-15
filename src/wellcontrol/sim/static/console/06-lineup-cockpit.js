
/* -------------------------------- lineup ------------------------------- */
function drawLineup(valves) {
  if (!valves) return;
  lineupCache = valves;
  const bopHost = $("bop-list"), valveHost = $("valve-list");
  if (!bopHost && !valveHost) return;
  if (bopHost) bopHost.innerHTML = "";
  if (valveHost) valveHost.innerHTML = "";
  valves.forEach(v => {
    const row = document.createElement("div");
    row.className = "valve";
    const open = v.state === "open";
    row.innerHTML = `<span class="${v.is_bop ? "bop" : ""}">${v.label}</span>`;
    const b = document.createElement("button");
    b.textContent = v.is_bop ? (open ? "Open" : "Closed") : (open ? "Open" : "Shut");
    b.className = v.is_bop ? (open ? "" : "danger") : (open ? "on" : "");
    b.onclick = () => toggleValve(v.name);
    row.appendChild(b);
    const targetHost = v.is_bop ? bopHost : valveHost;
    if (targetHost) targetHost.appendChild(row);
  });
}

// =========================================================================
// TWO-HANDED BOP INTERLOCK & SAFETY GUARD STATE
// =========================================================================
let bopMasterEngaged = false;
let bopGuardOpen = { blind_rams: false, shear_rams: false, eds: false };

function isBopInterlockEngaged() {
  const latchChk = $("chk-master-latch");
  return bopMasterEngaged || (latchChk && latchChk.checked);
}

function updateMasterInterlockUI() {
  const engaged = isBopInterlockEngaged();
  const lamp = $("lamp-master-interlock");
  const heading = $("txt-master-heading");
  const sub = $("txt-master-sub");
  const btn = $("btn-master-operate");
  const deck = $("bop-master-interlock-deck");

  if (lamp) {
    lamp.classList.toggle("engaged", engaged);
    lamp.classList.remove("blocked");
  }
  if (btn) {
    btn.classList.toggle("engaged", engaged);
  }
  if (heading && !deck?.classList.contains("alert-pulse")) {
    heading.textContent = engaged 
      ? "TWO-HANDED INTERLOCK: ENGAGED / READY TO ACTUATE"
      : "TWO-HANDED INTERLOCK: READY";
    heading.style.color = engaged ? "#4ade80" : "#e2e8f0";
  }
  if (sub && !deck?.classList.contains("alert-pulse")) {
    sub.textContent = engaged
      ? "Master Valve engaged. Select any preventer or valve to operate."
      : "Hold [MASTER VALVE] button below or hold SPACEBAR while toggling any preventer.";
    sub.style.color = "#94a3b8";
  }
}

function flashInterlockWarning(msg) {
  const deck = $("bop-master-interlock-deck");
  const lamp = $("lamp-master-interlock");
  const heading = $("txt-master-heading");
  const sub = $("txt-master-sub");

  if (deck) {
    deck.classList.add("alert-pulse");
    setTimeout(() => deck.classList.remove("alert-pulse"), 2000);
  }
  if (lamp) {
    lamp.classList.add("blocked");
    setTimeout(() => lamp.classList.remove("blocked"), 2000);
  }
  if (heading) {
    heading.textContent = "⚠️ TWO-HANDED INTERLOCK: ACTION BLOCKED";
    heading.style.color = "#ef4444";
  }
  if (sub) {
    sub.textContent = msg;
    sub.style.color = "#fca5a5";
  }
  setTimeout(updateMasterInterlockUI, 3000);
}

async function toggleValve(name) {
  const v = lineupCache.find(x => x.name === name);
  if (!v || !sessionId) return;

  const isBop = v.is_bop || ["annular", "upper_rams", "blind_rams", "lower_rams", "choke_line_valve", "kill_line_valve", "lmrp_conn", "lower_annular"].includes(name);

  if (isBop) {
    if (!isBopInterlockEngaged()) {
      if (typeof playInterlockBuzz === "function") playInterlockBuzz();
      flashInterlockWarning("TWO-HAND INTERLOCK ACTIVE: Push and hold [MASTER VALVE] (or Spacebar) with one hand while toggling preventer.");
      return;
    }
    if ((name === "blind_rams" || name === "shear_rams") && !bopGuardOpen.blind_rams) {
      if (typeof playInterlockBuzz === "function") playInterlockBuzz();
      flashInterlockWarning("SAFETY GUARD ENGAGED: Lift red safety cover first before operating Blind/Shear Rams.");
      return;
    }
    if (typeof playHydraulicWhoosh === "function") playHydraulicWhoosh();
  }

  if (typeof playSwitchClick === "function") playSwitchClick();
  if (isBop) {
    if (typeof playBopClunk === "function") playBopClunk();
  } else {
    if (typeof playValveHandwheelTurn === "function") playValveHandwheelTurn();
  }

  const r = await api(`/api/sessions/${sessionId}/valve`, {
    method: "POST",
    body: JSON.stringify({name, state: v.state === "open" ? "closed" : "open"})
  });
  drawLineup(r.lineup); paint(r.gauges);
  redraw();
  if (typeof notifyCockpitState === "function") notifyCockpitState("state_change", { valve: name });
}

// =========================================================================
// DUAL-COCKPIT DRILLER STATION MANAGEMENT
// =========================================================================
let cockpitMode = "dual";
let leftScreen = "driller";
let rightScreen = "bop";

function updateCockpitLayout() {
  const isPopout = document.body.classList.contains("is-popout");
  if (isPopout) {
    document.body.classList.remove("chair-dual");
    return;
  }

  if (cockpitMode === "dual") {
    document.body.classList.add("chair-dual");
    $("btn-mode-dual")?.classList.add("active");
    $("btn-mode-single")?.classList.remove("active");

    const vLeft = $("viewport-left");
    const vRight = $("viewport-right");
    const sLeft = $("s-" + leftScreen);
    const sRight = $("s-" + rightScreen);

    if (vLeft && sLeft) {
      if (sLeft.parentElement !== vLeft) vLeft.appendChild(sLeft);
      sLeft.classList.add("active");
    }
    if (vRight && sRight) {
      if (sRight.parentElement !== vRight) vRight.appendChild(sRight);
      sRight.classList.add("active");
    }

    // Update screen pickers active state
    document.querySelectorAll("#picker-left button[data-pick]").forEach(b => {
      b.classList.toggle("active", b.dataset.pick === leftScreen);
    });
    document.querySelectorAll("#picker-right button[data-pick]").forEach(b => {
      b.classList.toggle("active", b.dataset.pick === rightScreen);
    });

    if (leftScreen === "sheet" || rightScreen === "sheet") loadSheet();
    if (leftScreen === "debrief" || rightScreen === "debrief") loadDebrief();
  } else {
    document.body.classList.remove("chair-dual");
    $("btn-mode-dual")?.classList.remove("active");
    $("btn-mode-single")?.classList.add("active");

    const mainEl = document.querySelector("main");
    if (mainEl) {
      const sLeft = $("s-" + leftScreen);
      const sRight = $("s-" + rightScreen);
      if (sLeft && sLeft.parentElement !== mainEl) mainEl.appendChild(sLeft);
      if (sRight && sRight.parentElement !== mainEl) mainEl.appendChild(sRight);
    }
    switchScreen(screen || leftScreen);
  }
  redraw();
}

function setLeftCockpitScreen(target) {
  if (!target) return;
  const oldLeft = $("s-" + leftScreen);
  const mainEl = document.querySelector("main");
  if (oldLeft && mainEl && oldLeft.parentElement !== mainEl) {
    mainEl.appendChild(oldLeft);
  }
  leftScreen = target;
  if (typeof playSwitchClick === "function") playSwitchClick();
  updateCockpitLayout();
}

function setRightCockpitScreen(target) {
  if (!target) return;
  const oldRight = $("s-" + rightScreen);
  const mainEl = document.querySelector("main");
  if (oldRight && mainEl && oldRight.parentElement !== mainEl) {
    mainEl.appendChild(oldRight);
  }
  rightScreen = target;
  if (typeof playSwitchClick === "function") playSwitchClick();
  updateCockpitLayout();
}

function swapCockpitScreens() {
  const tmp = leftScreen;
  const mainEl = document.querySelector("main");
  const sLeft = $("s-" + leftScreen);
  const sRight = $("s-" + rightScreen);
  if (sLeft && mainEl) mainEl.appendChild(sLeft);
  if (sRight && mainEl) mainEl.appendChild(sRight);
  leftScreen = rightScreen;
  rightScreen = tmp;
  if (typeof playSwitchClick === "function") playSwitchClick();
  updateCockpitLayout();
}
