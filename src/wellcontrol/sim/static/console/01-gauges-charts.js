
/* -------------------------------- paint -------------------------------- */
function paint(g) {
  currentGauges = g;
  const psi = v => v === null || v === undefined ? "—" : v.toLocaleString() + " psi";
  const seen = g.downhole_visible;
  downholeVisible = seen;
  formationPsi = g.formation_psi; fracPsi = g.frac_psi; maaspPsi = g.maasp_psi;
  const excess = g.flow_out_bpm - g.flow_in_bpm;

  if (typeof updateAudioTelemetry === "function") {
    updateAudioTelemetry(g);
  }

  if ($("popout-session")) $("popout-session").textContent = `SESSION: ${sessionId || "—"}`;
  if ($("popout-clock") && $("clock")) $("popout-clock").textContent = $("clock").textContent;
  if ($("popout-returns") && $("returns")) {
    $("popout-returns").textContent = $("returns").textContent;
    $("popout-returns").className = $("returns").className;
  }

  /* --- driller --- */
  if ($("dial-d-hook")) {
    $("dial-d-hook").innerHTML = dial({
      value: g.hookload_klbf || 0, max: 400, label: "Hookload", unit: "klbf",
      colour: (g.hookload_klbf <= 0 ? "#ef4444" : "#3b82f6"), size: 160, ticks: 5
    });
  }
  if ($("dial-d-flow")) {
    $("dial-d-flow").innerHTML = dial({
      value: Math.max(0, (g.flow_out_bpm || 0) * 10), max: 100, label: "Flow Out", unit: "paddle %",
      colour: (excess > 0.4 ? "#ef4444" : "#22c55e"), size: 160, ticks: 6
    });
  }
  if ($("dial-d-spp")) {
    const full = Math.max(2000, Math.ceil((maaspPsi || 1500) * 1.6 / 500) * 500);
    $("dial-d-spp").innerHTML = dial({
      value: g.drill_pipe_psi, max: full, label: "Standpipe", unit: "psi",
      colour: "#38bdf8", size: 160, ticks: 5
    });
  }

  $("d-spp").textContent = g.drill_pipe_psi.toLocaleString();
  $("d-spm").textContent = g.pump_spm.toFixed(0);
  $("d-pit").textContent = g.pit_gain_bbl.toFixed(1);
  $("d-flow").textContent = excess.toFixed(2);
  $("d-stk").textContent = g.strokes.toLocaleString();
  $("d-in").textContent = g.flow_in_bpm.toFixed(2) + " bpm";
  $("d-out").textContent = g.flow_out_bpm.toFixed(2) + " bpm";
  $("d-tt").textContent = g.trip_tank_bbl.toFixed(1) + " bbl";
  $("d-hook").textContent = g.hookload_klbf.toFixed(0) + " klbf";
  $("d-bit").textContent = g.bit_md_ft.toLocaleString() + " ft";
  $("d-moved").textContent = g.pipe_moved_ft.toFixed(0) + " ft";
  $("d-disp").textContent = g.pipe_displacement_bbl.toFixed(2) + " bbl";
  $("d-pit-wrap").classList.toggle("alarm", g.pit_gain_bbl > 5);
  $("d-flow-wrap").classList.toggle("alarm", excess > 0.4);
  $("d-hook-wrap").classList.toggle("alarm", g.hookload_klbf <= 0);
  $("d-note").textContent = g.hookload_klbf <= 0
    ? "Hookload is at zero — the well is pushing the string out. This has to be snubbed, not stripped."
    : "";

  if (g.active_mud_weight_ppg !== undefined) {
    if ($("d-active-mw")) $("d-active-mw").textContent = g.active_mud_weight_ppg.toFixed(1);
    if ($("d-orig-mw")) $("d-orig-mw").textContent = g.original_mud_weight_ppg.toFixed(1);
    if ($("d-target-mw")) $("d-target-mw").textContent = g.target_kill_mud_weight_ppg ? g.target_kill_mud_weight_ppg.toFixed(1) : "—";
    if ($("mw-val") && (!$("mw-val").value || document.activeElement !== $("mw-val"))) {
      if (g.target_kill_mud_weight_ppg && !$("mw-val").value) {
        $("mw-val").value = g.target_kill_mud_weight_ppg.toFixed(1);
      }
    }
  }

  /* --- pits & trip tank --- */
  if ($("pvt-total-vol")) {
    const totVol = 800.0 + (g.pit_gain_bbl || 0);
    $("pvt-total-vol").textContent = totVol.toFixed(1);
    const pg = g.pit_gain_bbl || 0;
    $("pvt-pit-gain").textContent = (pg >= 0 ? "+" : "") + pg.toFixed(1);
    const gainBadge = $("pvt-gain-badge");
    if (gainBadge) {
      if (pg >= pvtHighAlarm) {
        gainBadge.style.color = "#ef4444";
      } else if (pg <= pvtLowAlarm) {
        gainBadge.style.color = "#38bdf8";
      } else {
        gainBadge.style.color = "#4ade80";
      }
    }
    $("pvt-diff-flow").textContent = excess.toFixed(2);
    const ttVol = g.trip_tank_volume_bbl !== undefined ? g.trip_tank_volume_bbl : (50.0 + (g.trip_tank_bbl || 0));
    $("pvt-tt-vol").textContent = ttVol.toFixed(1);
    const ttChg = g.trip_tank_bbl || 0;
    $("pvt-tt-delta").textContent = (ttChg >= 0 ? "+" : "") + ttChg.toFixed(1);
    if (g.active_mud_weight_ppg !== undefined) {
      $("pvt-mw-active").textContent = g.active_mud_weight_ppg.toFixed(1);
      $("pvt-mw-target").textContent = g.target_kill_mud_weight_ppg ? g.target_kill_mud_weight_ppg.toFixed(1) : "—";
      if ($("pvt-mw-input") && !$("pvt-mw-input").value) {
        $("pvt-mw-input").value = g.active_mud_weight_ppg.toFixed(1);
      }
    }
    if (typeof updateTripSheetAuto === "function") {
      updateTripSheetAuto(g);
    }
  }

  if ($("obmpill")) {
    $("obmpill").style.display = g.is_obm ? "inline-block" : "none";
    if (g.is_obm) {
      const dissPct = Math.round((g.gas_dissolved_fraction || 0) * 100);
      $("obmpill").textContent = dissPct > 0 ? `OBM: ${dissPct}% Gas in Solution` : "OBM Mud (Synthetic)";
    }
  }
  if ($("breakoutpill")) {
    $("breakoutpill").style.display = g.obm_breakout ? "inline-block" : "none";
  }
  if ($("d-mud-type")) {
    if (g.is_obm) {
      const dissPct = Math.round((g.gas_dissolved_fraction || 0) * 100);
      $("d-mud-type").innerHTML = `<span style="color:#f59e0b;font-weight:700">OBM (Synthetic)</span> [Bubble Point: ${g.bubble_point_psi || 1500} psi, Dissolved: ${dissPct}%]`;
    } else {
      $("d-mud-type").textContent = "WBM (Water-Based)";
    }
  }

  /* --- Driller's chair bridge backup instruments --- */
  if ($("cb-backup-spp")) $("cb-backup-spp").textContent = Math.round(g.drill_pipe_psi || 0).toLocaleString() + " PSI";
  if ($("cb-backup-csg")) $("cb-backup-csg").textContent = Math.round(g.casing_psi || 0).toLocaleString() + " PSI";
  if ($("cb-backup-choke")) $("cb-backup-choke").textContent = (g.choke_percent || 0).toFixed(1) + "%";
  if ($("cb-backup-spm")) $("cb-backup-spm").textContent = Math.round(g.pump_spm || 0) + " SPM";

  /* --- Driller's chair Overhead Annunciator Matrix --- */
  if ($("cb-ann-kick")) {
    const isKick = (g.pit_gain_bbl && g.pit_gain_bbl > 1.0) || (g.influx_bbl && g.influx_bbl > 0.2);
    $("cb-ann-kick").className = "cb-ann-tile" + (isKick ? " active-red" : "");
  }
  if ($("cb-ann-pit")) {
    const isPitHigh = g.pit_gain_bbl && g.pit_gain_bbl > 5.0;
    $("cb-ann-pit").className = "cb-ann-tile" + (isPitHigh ? " active-amber" : "");
  }
  if ($("cb-ann-maasp")) {
    const isMaaspExceeded = maaspPsi && g.casing_psi >= maaspPsi;
    $("cb-ann-maasp").className = "cb-ann-tile" + (isMaaspExceeded ? " active-red" : "");
  }
  if ($("cb-ann-choke")) {
    const isChokePlugged = g.choke_plugged || (g.choke_percent > 80 && g.casing_psi > 1500 && g.flow_out_bpm < 0.1);
    $("cb-ann-choke").className = "cb-ann-tile" + (isChokePlugged ? " active-amber" : "");
  }
  if ($("cb-ann-bop")) {
    const isEngaged = typeof isBopInterlockEngaged === "function" && isBopInterlockEngaged();
    $("cb-ann-bop").className = "cb-ann-tile" + (isEngaged ? " active-cyan" : "");
  }

  /* --- Remote Choke Console Readouts --- */
  if ($("rcp-spm-led")) $("rcp-spm-led").textContent = Math.round(g.pump_spm || 0);
  if ($("rcp-stk-led")) {
    const effStk = Math.max(0, (g.strokes || 0) - rcpStrokeOffset);
    $("rcp-stk-led").textContent = effStk.toLocaleString();
  }
  if ($("rcp-choke-pct-led")) $("rcp-choke-pct-led").textContent = (g.choke_percent || 0).toFixed(1) + "%";
  if ($("rcp-choke-64ths-led")) {
    const s64 = ((g.choke_percent || 0) / 100 * 64).toFixed(1);
    $("rcp-choke-64ths-led").textContent = s64 + " / 64ths";
  }

  /* --- choke: the dials --- */
  // Scale chosen once from what this well can actually reach, so the needle
  // uses the face instead of sitting near zero all run.
  const full = Math.max(2000, Math.ceil((maaspPsi || 1500) * 1.6 / 500) * 500);
  $("dial-dp").innerHTML = dial({
    value: g.drill_pipe_psi, max: full, label: "Drill Pipe", unit: "psi",
    colour: "#c62828",
  });
  $("dial-csg").innerHTML = dial({
    value: g.casing_psi, max: full, label: "Casing", unit: "psi",
    colour: "#c62828",
  });
  $("dial-spm").innerHTML = dial({
    value: g.pump_spm, max: 80, label: "Pump", unit: "spm", size: 170, ticks: 5,
  });
  $("dial-choke").innerHTML = dial({
    value: g.choke_percent, max: 100, label: "Choke", unit: "% open",
    size: 170, ticks: 6,
  });
  $("dial-extra").innerHTML = seen
    ? dial({value: g.influx_bbl || 0, max: 120, label: "Influx", unit: "bbl",
            size: 170, ticks: 5, colour: "#e07b39"})
    : dial({value: g.pit_gain_bbl, max: 60, label: "Pit Gain", unit: "bbl",
            size: 170, ticks: 5, colour: "#e07b39"});
  $("lamps").innerHTML =
    lamp(g.pump_spm > 0, "Mud pump") +
    lamp(g.bop_closed, "BOP closed", "#e2453d") +
    lamp(g.returns.indexOf("choke") >= 0, "Returns on choke") +
    lamp(g.reverse_circulating, "Reverse", "#d4a13c") +
    lamp(g.maasp_psi !== null && g.casing_psi > g.maasp_psi, "Above MAASP", "#e2453d") +
    lamp(!g.accumulator_ok, "Accumulator low", "#e2453d") +
    lamp(g.well_is_dead, "Well dead");

  /* --- choke: digital backup --- */
  $("g-dp").textContent = g.drill_pipe_psi.toLocaleString();
  $("g-csg").textContent = g.casing_psi.toLocaleString();
  if (seen) {
    $("g-3-label").textContent = "Strokes"; $("g-3-unit").textContent = "since start";
    $("g-stk").textContent = g.strokes.toLocaleString();
    $("g-4-label").textContent = "Choke"; $("g-4-unit").textContent = "% open";
    $("g-chk").textContent = g.choke_percent.toFixed(1);
    $("phase-note").textContent = "";
  } else {
    $("g-3-label").textContent = "Pit gain"; $("g-3-unit").textContent = "bbl";
    $("g-stk").textContent = g.pit_gain_bbl.toFixed(1);
    $("g-4-label").textContent = "Flow out − in"; $("g-4-unit").textContent = "bpm";
    $("g-chk").textContent = excess.toFixed(2);
    $("phase-note").textContent =
      "Drilling ahead. There is no bottomhole gauge on a rig — watch the pit level and the flow line. Shut in when you are sure.";
  }
  $("g-stk").parentElement.classList.toggle("alarm", !seen && g.pit_gain_bbl > 5);
  $("g-chk").parentElement.classList.toggle("alarm", !seen && excess > 0.4);

  $("s-spm").textContent = g.pump_spm.toFixed(0) + " spm";
  $("s-out").textContent = g.flow_out_bpm.toFixed(2) + " bpm";
  $("s-pit").textContent = g.pit_gain_bbl.toFixed(1) + " bbl";
  $("s-ob").textContent = g.overbalance_psi === null ? "—"
    : (g.overbalance_psi > 0 ? "+" : "") + g.overbalance_psi + " psi";
  $("s-bhp").textContent = psi(g.bottomhole_psi);
  $("s-shoe").textContent = psi(g.shoe_psi);
  $("s-influx").textContent = g.influx_bbl === null ? "—" : g.influx_bbl.toFixed(1) + " bbl";
  $("s-maasp").textContent = psi(g.maasp_psi);
  $("s-bled").textContent = g.bled_bbl.toFixed(2) + " bbl";
  $("s-lube").textContent = g.lubricated_bbl.toFixed(2) + " bbl";
  $("s-disp").textContent = g.pipe_displacement_bbl.toFixed(2) + " bbl";
  $("s-dir").textContent = g.reverse_circulating ? "Reverse" : "Forward";
  $("downhole-card").style.display = seen ? "" : "none";
  $("s-ob-wrap").classList.toggle("alarm", g.overbalance_psi !== null && g.overbalance_psi < -50);
  $("s-shoe-wrap").classList.toggle("alarm",
    g.frac_psi !== null && g.shoe_psi !== null && g.shoe_psi > g.frac_psi);
  $("s-maasp-wrap").classList.toggle("alarm",
    g.maasp_psi !== null && g.casing_psi > g.maasp_psi);

  /* --- what the equipment panels draw from --- */
  accumulatorPsi = g.accumulator_psi;
  manifoldPsi = g.accumulator_psi;
  accumulatorOk = g.accumulator_ok;
  drillPipePsi = g.drill_pipe_psi;
  chokePsi = g.casing_psi;
  clfPsi = g.choke_line_friction_psi || 0;
  chokePercent = g.choke_percent;
  isSubsea = !!g.is_subsea;

  /* --- accumulator --- */
  $("acc-psi").textContent = g.accumulator_psi.toLocaleString() + " psi";
  const bar = $("acc-bar");
  bar.style.width = (g.accumulator_fraction * 100).toFixed(0) + "%";
  bar.classList.toggle("low", !g.accumulator_ok);
  $("acc-note").textContent = g.accumulator_ok
    ? "Enough to operate the stack."
    : "Below the minimum — nothing on the stack will shift until it recharges.";

  // Accumulator Power Unit Dials
  if ($("dial-acc-psi")) {
    $("dial-acc-psi").innerHTML = dial({
      value: g.accumulator_psi, max: 3000, label: "Accumulator", unit: "psi",
      colour: (g.accumulator_ok ? "#22c55e" : "#ef4444"), size: 130, ticks: 6
    });
  }
  const maniTarget = isShearBypassActive ? Math.min(3000, g.accumulator_psi) : Math.min(1500, g.accumulator_psi);
  if ($("dial-acc-mani")) {
    $("dial-acc-mani").innerHTML = dial({
      value: maniTarget, max: 3000, label: "Manifold", unit: "psi",
      colour: isShearBypassActive ? "#f59e0b" : "#38bdf8", size: 130, ticks: 6
    });
    if ($("acc-mani-psi")) $("acc-mani-psi").textContent = maniTarget.toLocaleString() + " psi";
  }
  if ($("dial-acc-ann")) {
    $("dial-acc-ann").innerHTML = dial({
      value: annularRegulatorPsi, max: 2000, label: "Annular", unit: "psi",
      colour: "#facc15", size: 130, ticks: 5
    });
    if ($("acc-ann-psi")) $("acc-ann-psi").textContent = annularRegulatorPsi.toLocaleString() + " psi";
  }
  if ($("dial-acc-air")) {
    $("dial-acc-air").innerHTML = dial({
      value: 120, max: 150, label: "Rig Air", unit: "psi",
      colour: "#cbd5e1", size: 130, ticks: 5
    });
  }
  if ($("acc-vol-text")) {
    const usableGal = Math.round(g.accumulator_fraction * 120);
    $("acc-vol-text").textContent = `${usableGal} / 120 GAL USABLE`;
  }
  if (g.accumulator_fraction < 0.95 && Math.random() < 0.25) {
    if (typeof playAccumPumpChuff === "function") playAccumPumpChuff();
  }

  /* --- chrome --- */
  const ret = $("returns");
  ret.textContent = g.returns;
  ret.className = "pill " + (g.returns.indexOf("no pressure control") >= 0 ? "bad"
    : g.returns.indexOf("closed in") >= 0 ? "warn" : "ok");
  $("deadpill").style.display = g.well_is_dead ? "" : "none";
  $("deadpill").className = "pill ok";
  const t = Math.floor(g.time_s);
  $("clock").textContent = [Math.floor(t / 3600), Math.floor(t / 60) % 60, t % 60]
    .map(n => String(n).padStart(2, "0")).join(":");

  if (document.activeElement !== $("choke")) $("choke").value = g.choke_commanded;
  $("choke-read").textContent = g.choke_percent.toFixed(1);
  if (document.activeElement !== $("pump")) $("pump").value = g.pump_commanded;
  $("pump-read").textContent = g.pump_spm.toFixed(0);
  if (document.activeElement !== $("strip")) $("strip").value = g.strip_rate_ft_per_min;
  $("strip-read").textContent = g.strip_rate_ft_per_min.toFixed(0);
  if (document.activeElement !== $("speed") && Number($("speed").value) !== g.speed) {
    $("speed").value = String(g.speed);
  }
}

function addEvent(e) {
  const row = document.createElement("div");
  row.innerHTML = `<span class="t">${e.clock}</span><span class="sev-${e.severity}">${e.message}</span>`;
  $("log").prepend(row);
}

/* ------------------------------- gauges -------------------------------- */
/* Round dials with needles, because that is what a choke panel is. A digital
   tile tells you the number; a needle tells you the *rate*, and which way it is
   going, without being read. Working a choke is a scan, not a series of
   readings, so the panel is built the way the rig builds it. */

function polar(cx, cy, r, deg) {
  const a = deg * Math.PI / 180;
  return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
}

/* Sweeps 270 degrees, from bottom-left round to bottom-right. */
const A0 = 135, SWEEP = 270;

function dial(opts) {
  const {value, max, label, unit, colour, size = 200, ticks = 9} = opts;
  const c = size / 2, r = c - 10;
  const frac = Math.max(0, Math.min(1, (value || 0) / max));
  const bits = [];

  bits.push(`<circle cx="${c}" cy="${c}" r="${r}" fill="#f2f4f6" stroke="#9aa8b4" stroke-width="2"/>`);
  bits.push(`<circle cx="${c}" cy="${c}" r="${r - 7}" fill="none" stroke="#c9d2da" stroke-width="1"/>`);

  // The number ring sits close to the rim, which leaves the middle of the face
  // clear for the label and the digital inset. Placed further in they collide,
  // and a gauge you have to squint at is worse than no gauge.
  for (let i = 0; i <= (ticks - 1) * 4; i++) {
    const f = i / ((ticks - 1) * 4), major = i % 4 === 0;
    const deg = A0 + f * SWEEP;
    const [x1, y1] = polar(c, c, r - 6, deg);
    const [x2, y2] = polar(c, c, r - (major ? 17 : 11), deg);
    bits.push(`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"
      stroke="#33404b" stroke-width="${major ? 2 : 1}"/>`);
    if (major) {
      const [tx, ty] = polar(c, c, r - 27, deg);
      bits.push(`<text x="${tx}" y="${ty + 4}" text-anchor="middle" fill="#33404b"
        font-size="${size / 20}" font-family="system-ui, sans-serif">${Math.round(max * f).toLocaleString()}</text>`);
    }
  }

  // Digital inset, as on the real panel: under the hub, in the clear.
  const bw = size * 0.40, bh = size * 0.15;
  bits.push(`<rect x="${c - bw / 2}" y="${c + size * 0.03}" width="${bw}" height="${bh}"
    rx="3" fill="#0d1117" stroke="#4b5a67"/>`);
  bits.push(`<text x="${c}" y="${c + size * 0.03 + bh * 0.76}" text-anchor="middle"
    fill="#5df08a" font-size="${size / 11}" font-weight="700"
    font-family="Consolas, ui-monospace, monospace">${Math.round(value || 0).toLocaleString()}</text>`);

  // Label and unit go in the gap at the bottom, where the 270-degree sweep
  // does not reach. The upper half has no clear band at all -- the number ring
  // runs right across it -- so a label placed there collides whatever the
  // font size.
  bits.push(`<text x="${c}" y="${c + size * 0.30}" text-anchor="middle" fill="#22303b"
    font-size="${size / 14}" font-weight="600" font-family="system-ui, sans-serif">${label}</text>`);
  bits.push(`<text x="${c}" y="${c + size * 0.40}" text-anchor="middle" fill="#4c5a66"
    font-size="${size / 20}" font-family="system-ui, sans-serif">${unit}</text>`);

  const [nx, ny] = polar(c, c, r - 16, A0 + frac * SWEEP);
  const [bx1, by1] = polar(c, c, 7, A0 + frac * SWEEP + 90);
  const [bx2, by2] = polar(c, c, 7, A0 + frac * SWEEP - 90);
  bits.push(`<polygon points="${nx},${ny} ${bx1},${by1} ${bx2},${by2}"
    fill="${colour || '#c62828'}"/>`);
  bits.push(`<circle cx="${c}" cy="${c}" r="9" fill="#2b3640" stroke="#0d1117" stroke-width="2"/>`);

  return `<svg viewBox="0 0 ${size} ${size}" style="width:100%;height:auto">${bits.join("")}</svg>`;
}

function lamp(on, label, onColour) {
  const colour = on ? (onColour || "#3fdc6a") : "#3a444e";
  return `<div style="display:flex;align-items:center;gap:7px">
    <span style="width:15px;height:15px;border-radius:50%;background:${colour};
      border:2px solid #0d1117;box-shadow:${on ? `0 0 9px ${colour}` : "none"};
      display:inline-block"></span>
    <span style="font-size:11px;color:var(--dim)">${label}</span></div>`;
}

/* ------------------------------- charts -------------------------------- */
function css(n) { return getComputedStyle(document.documentElement).getPropertyValue(n).trim(); }

function drawCharts() {
  drawPanel("c-surface",
    [{key: "drill_pipe_psi", colour: css("--dp")}, {key: "casing_psi", colour: css("--csg")}],
    [{value: maaspPsi, label: "MAASP"}]);
  if (!downholeVisible) return;
  drawPanel("c-downhole",
    [{key: "bottomhole_psi", colour: css("--bhp")}, {key: "shoe_psi", colour: css("--shoe")}],
    [{value: formationPsi, label: "formation"}, {value: fracPsi, label: "fracture"}]);
}

function drawPits() {
  drawPanel("c-pits", [
    {key: "pit_gain_bbl", colour: css("--csg")},
    {key: "flow_out_bpm", colour: css("--bhp"), scale: 10},
    {key: "flow_in_bpm", colour: css("--dp"), scale: 10},
  ], []);
}

function drawPanel(id, series, thresholds) {
  const c = $(id); if (!c) return;
  const ratio = window.devicePixelRatio || 1;
  const w = c.clientWidth, h = c.clientHeight;
  if (!w || !h) return;
  c.width = w * ratio; c.height = h * ratio;
  const x2 = c.getContext("2d"); x2.scale(ratio, ratio); x2.clearRect(0, 0, w, h);
  if (trace.length < 2) return;

  const pad = {l: 50, r: 62, t: 8, b: 18};
  const marks = thresholds.filter(m => m && m.value !== null && m.value !== undefined);
  const at = (p, s) => (p[s.key] === undefined ? null : p[s.key] * (s.scale || 1));

  let lo = Infinity, hi = -Infinity;
  trace.forEach(p => series.forEach(s => {
    const v = at(p, s); if (v === null) return;
    lo = Math.min(lo, v); hi = Math.max(hi, v);
  }));
  marks.forEach(m => { lo = Math.min(lo, m.value); hi = Math.max(hi, m.value); });
  if (!isFinite(lo)) return;
  if (hi - lo < 10) hi = lo + 10;
  const m = (hi - lo) * 0.08; lo -= m; hi += m;

  const t0 = trace[0].time_s, t1 = trace[trace.length - 1].time_s || t0 + 1;
  const X = t => pad.l + (t - t0) / Math.max(1e-9, t1 - t0) * (w - pad.l - pad.r);
  const Y = v => pad.t + (1 - (v - lo) / (hi - lo)) * (h - pad.t - pad.b);

  x2.strokeStyle = "#232e39"; x2.lineWidth = 1;
  x2.fillStyle = css("--faint"); x2.font = "10px Consolas, monospace";
  for (let i = 0; i <= 4; i++) {
    const v = lo + (hi - lo) * i / 4, y = Math.round(Y(v)) + 0.5;
    x2.beginPath(); x2.moveTo(pad.l, y); x2.lineTo(w - pad.r, y); x2.stroke();
    x2.fillText(Math.round(v).toLocaleString(), 4, y + 3);
  }
  x2.save(); x2.strokeStyle = css("--dim"); x2.fillStyle = css("--dim");
  marks.forEach(mk => {
    const y = Y(mk.value);
    x2.setLineDash([4, 4]); x2.beginPath();
    x2.moveTo(pad.l, y); x2.lineTo(w - pad.r, y); x2.stroke();
    x2.setLineDash([]); x2.fillText(mk.label, w - pad.r + 5, y + 3);
  });
  x2.restore();

  series.forEach(s => {
    x2.strokeStyle = s.colour; x2.lineWidth = 2; x2.beginPath();
    let started = false;
    trace.forEach(p => {
      const v = at(p, s); if (v === null) return;
      const px = X(p.time_s), py = Y(v);
      if (!started) { x2.moveTo(px, py); started = true; } else x2.lineTo(px, py);
    });
    x2.stroke();
  });
}
