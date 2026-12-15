
/* ------------------------------ kill sheet ----------------------------- */
async function loadSheet() {
  if (!sessionId) return;
  const k = await api(`/api/sessions/${sessionId}/killsheet`);
  const row = (a, b, u, hl = false, hlColor = null) => {
    const style = hl ? ` style="background:${hlColor || 'rgba(255,255,255,0.04)'};font-weight:700"` : "";
    return `<tr${style}><td>${a}</td><td class="num">${b}${u ? " " + u : ""}</td></tr>`;
  };

  const updateKpi = (id, val) => {
    const el = $(id);
    if (el) el.textContent = val;
  };

  if (!k.available) {
    updateKpi("sheet-kpi-kmw", "—");
    updateKpi("sheet-kpi-icp", "—");
    updateKpi("sheet-kpi-fcp", "—");
    updateKpi("sheet-kpi-maasp", "—");
    // Nothing to show, and inventing one would hand over the exercise.
    $("sheet").innerHTML =
      `<tbody><tr><td style="color:#8d99a4;padding:18px 10px">${k.reason}</td></tr></tbody>`;
    $("sheet-live").innerHTML = "<tbody>" +
      row("Strokes pumped", k.actual_strokes.toLocaleString(), "") +
      row("Drill pipe now", k.actual_drill_pipe_psi.toLocaleString(), "psi") +
      row("Casing now", k.actual_casing_psi.toLocaleString(), "psi") + "</tbody>";
    $("sheet-source").textContent = "";
    if ($("sheet-schedule")) $("sheet-schedule").innerHTML = "";
    return;
  }
  currentKillSheet = k;

  updateKpi("sheet-kpi-kmw", `${k.kill_mud_weight_ppg} PPG`);
  updateKpi("sheet-kpi-icp", `${k.icp_psi.toLocaleString()} PSI`);
  updateKpi("sheet-kpi-fcp", `${k.fcp_psi.toLocaleString()} PSI`);
  updateKpi("sheet-kpi-maasp", k.maasp_psi === null ? "—" : `${k.maasp_psi.toLocaleString()} PSI`);

  $("sheet-source").textContent = k.readings_are_the_students
    ? "Built from the pressures you read after shutting in — not from the "
      + "figures the exercise was designed around. Shut in slowly and this "
      + "sheet gets heavier."
    : "The shut-in readings were handed to you with the exercise.";

  $("sheet").innerHTML = "<tbody>" +
    row("Mud weight", k.mud_weight_ppg, "ppg") +
    row("Kill mud weight, as mixed", k.kill_mud_weight_ppg, "ppg", true, "rgba(245, 158, 11, 0.12)") +
    row("Kill mud weight, calculated", k.kill_mud_weight_exact_ppg, "ppg") +
    row("SIDPP", k.sidpp_psi.toLocaleString(), "psi") +
    row("SICP", k.sicp_psi.toLocaleString(), "psi") +
    row("Pit gain", k.pit_gain_bbl, "bbl") +
    row("Formation pressure", k.formation_psi.toLocaleString(), "psi") +
    row("Slow circulating rate", k.scr_psi.toLocaleString() + " psi at " + k.scr_spm, "spm") +
    row("ICP", k.icp_psi.toLocaleString(), "psi", true, "rgba(56, 189, 248, 0.12)") +
    row("FCP", k.fcp_psi.toLocaleString(), "psi", true, "rgba(34, 197, 94, 0.12)") +
    row("MAASP", k.maasp_psi === null ? "—" : k.maasp_psi.toLocaleString(), "psi", true, "rgba(239, 68, 68, 0.12)") +
    row("Fracture pressure at shoe", k.frac_psi === null ? "—" : k.frac_psi.toLocaleString(), "psi") +
    row("Strokes to bit", k.strokes_to_bit.toLocaleString(), "") +
    row("Strokes bit to surface", k.strokes_bit_to_surface.toLocaleString(), "") +
    row("Total strokes", k.total_strokes.toLocaleString(), "") + "</tbody>";

  $("sheet-live").innerHTML = "<tbody>" +
    row("Strokes pumped", k.actual_strokes.toLocaleString(), "") +
    row("Drill pipe now", k.actual_drill_pipe_psi.toLocaleString(), "psi") +
    row("Target DP now", (k.target_dp_psi !== undefined ? k.target_dp_psi.toLocaleString() : "—"), "psi") +
    row("Drill pipe target: ICP", k.icp_psi.toLocaleString(), "psi") +
    row("Drill pipe target: FCP", k.fcp_psi.toLocaleString(), "psi") +
    row("Casing now", k.actual_casing_psi.toLocaleString(), "psi") + "</tbody>";

  if ($("sheet-schedule")) {
    if (k.schedule && k.schedule.length) {
      let schedHtml = "<thead><tr><th>Strokes</th><th>Target DP</th><th>Status</th></tr></thead><tbody>";
      k.schedule.forEach(st => {
        const reached = k.actual_strokes >= st.strokes;
        const tag = reached ? "✓ Passed" : "";
        schedHtml += `<tr style="${reached ? 'opacity:0.6;' : ''}"><td>${st.strokes.toLocaleString()}</td><td class="num">${st.target_dp_psi.toLocaleString()} psi</td><td style="color:${reached ? 'var(--good)' : 'var(--dim)'}">${tag}</td></tr>`;
      });
      schedHtml += "</tbody>";
      $("sheet-schedule").innerHTML = schedHtml;
    } else {
      $("sheet-schedule").innerHTML = "";
    }
  }
}

/* -------------------------------- debrief ------------------------------ */
async function loadDebrief() {
  if (!sessionId) return;
  // Left unchecked, the scenario's own standard applies.
  const d = await api(`/api/sessions/${sessionId}/debrief`
    + ($("db-require").checked ? "?require_kill=true" : ""));
  $("db-grade").textContent = d.grade.toUpperCase();
  $("db-grade").className = "verdict " + d.grade;
  $("db-summary").textContent = d.summary;
  $("db-killed").textContent = d.killed ? "yes" : "no";
  $("db-time").textContent = d.duration_min.toFixed(0) + " min";
  $("db-metrics").innerHTML =
    `<thead><tr><th></th><th>Measure</th><th style="text-align:right">Value</th>
     <th style="text-align:right">Limit</th></tr></thead><tbody>` +
    d.metrics.map(m => `<tr class="${m.passed ? "pass" : "fail"}">
      <td class="mark">${m.passed ? "✓" : "✕"}</td>
      <td>${m.name}<div style="color:#8d99a4;font-size:11px">${m.detail || ""}</div></td>
      <td class="num">${m.value.toLocaleString()} ${m.unit}</td>
      <td class="num">${m.limit === null ? "—" : m.limit.toLocaleString()}</td></tr>`).join("") +
    "</tbody>";
  $("db-events").innerHTML = d.events.length
    ? d.events.map(e => `<div style="padding:5px 0;border-bottom:1px solid var(--edge-soft)">
        <span class="t mono" style="color:#7b8792;margin-right:7px">${e.clock}</span>
        <span class="sev-${e.severity}">${e.message}</span></div>`).join("")
    : `<div style="color:#8d99a4;padding:8px 0">Nothing worth reporting — the well was never in trouble.</div>`;

  // Fetch rule-based evaluation
  try {
    const ai = await api(`/api/sessions/${sessionId}/ai-debrief`);
    if ($("ai-score-badge")) {
      $("ai-score-badge").textContent = `${ai.score}/100 (${ai.letter_grade})`;
      $("ai-score-badge").className = "pill " + (ai.score >= 80 ? "ok" : (ai.score >= 60 ? "warn" : "bad"));
    }
    if ($("ai-iwcf-standard")) $("ai-iwcf-standard").textContent = ai.iwcf_standard;
    if ($("ai-summary")) $("ai-summary").textContent = ai.executive_summary;

    if ($("ai-categories-grid")) {
      $("ai-categories-grid").innerHTML = ai.categories.map(c => `
        <div style="background:var(--sunk);padding:8px 10px;border-radius:6px;border:1px solid #27313a">
          <div style="display:flex;justify-content:space-between;font-size:11px;font-weight:700">
            <span>${c.name}</span>
            <span style="color:${c.percentage >= 80 ? 'var(--good)' : (c.percentage >= 60 ? 'var(--warning)' : 'var(--critical)')}">${c.score}/${c.max_score} (${c.percentage}%)</span>
          </div>
          <div style="height:4px;background:#2d3748;border-radius:2px;margin:6px 0;overflow:hidden">
            <div style="height:100%;width:${c.percentage}%;background:${c.percentage >= 80 ? 'var(--good)' : (c.percentage >= 60 ? 'var(--warning)' : 'var(--critical)')}"></div>
          </div>
          <div style="font-size:10px;color:#94a3b8;line-height:1.4">${c.feedback}</div>
        </div>
      `).join("");
    }

    if ($("ai-strengths-list")) {
      $("ai-strengths-list").innerHTML = ai.strengths.map(s => `
        <div style="padding:4px 8px;background:rgba(47,158,74,0.1);border-radius:4px;color:#86efac;border-left:3px solid var(--good)">
          ${s}
        </div>
      `).join("");
    }

    if ($("ai-deductions-list")) {
      $("ai-deductions-list").innerHTML = ai.deductions.length
        ? ai.deductions.map(d => `
          <div style="padding:4px 8px;background:rgba(196,48,42,0.1);border-radius:4px;color:#fca5a5;border-left:3px solid var(--critical)">
            <b>-${d.penalty} pts</b> [${d.category}]: ${d.reason} ${d.timestamp ? '(' + d.timestamp + ')' : ''}
          </div>
        `).join("")
        : `<div style="color:var(--good);padding:4px 0">Zero point deductions — clean execution!</div>`;
    }

    if ($("ai-coaching-list")) {
      $("ai-coaching-list").innerHTML = ai.coaching_timeline.length
        ? ai.coaching_timeline.map(ci => `
          <div style="padding:6px 10px;background:var(--sunk);border-radius:4px;border-left:3px solid ${ci.severity === 'critical' ? 'var(--critical)' : (ci.severity === 'warning' ? 'var(--warning)' : 'var(--good)')}">
            <span class="mono" style="color:#7b8792;font-size:11px">[${ci.time}]</span> <b>${ci.stage}:</b> ${ci.observation}
            <div style="color:#cbd5e1;margin-top:2px">💡 <i>Tip: ${ci.recommendation}</i></div>
          </div>
        `).join("")
        : `<div style="color:#8d99a4">Routine execution without anomalies.</div>`;
    }
  } catch (err) {
    console.warn("AI Debrief load error:", err);
  }
  loadKillPlotMetadata();
}

/* -------------------------- kill plot ----------------------- */
async function loadKillPlotMetadata() {
  if (!sessionId) return;
  try {
    const meta = await api(`/api/sessions/${sessionId}/metadata`);
    if ($("meta-student-name")) $("meta-student-name").value = meta.student_name || "";
    if ($("meta-instructor-name")) $("meta-instructor-name").value = meta.instructor_name || "";
    if ($("meta-well-name")) $("meta-well-name").value = meta.well_name || "";
    if ($("meta-complication")) $("meta-complication").value = meta.complication || "";
    if ($("meta-date")) $("meta-date").value = meta.date || "";

    const pngUrl = `/api/sessions/${sessionId}/kill-plot.png`;
    const svgUrl = `/api/sessions/${sessionId}/kill-plot.svg`;
    if ($("link-download-plot-png")) $("link-download-plot-png").href = pngUrl;
    if ($("link-download-plot-svg")) $("link-download-plot-svg").href = svgUrl;
  } catch (err) {
    console.warn("Failed to load plot metadata:", err);
  }
}

async function saveKillPlotMetadata() {
  if (!sessionId) return;
  try {
    const payload = {
      student_name: $("meta-student-name") ? $("meta-student-name").value : undefined,
      instructor_name: $("meta-instructor-name") ? $("meta-instructor-name").value : undefined,
      well_name: $("meta-well-name") ? $("meta-well-name").value : undefined,
      complication: $("meta-complication") ? $("meta-complication").value : undefined,
      date: $("meta-date") ? $("meta-date").value : undefined,
    };
    await api(`/api/sessions/${sessionId}/metadata`, {
      method: "POST",
      body: JSON.stringify(payload)
    });
    renderKillPlotImage();
  } catch (err) {
    alert("Failed to save metadata: " + err.message);
  }
}

function renderKillPlotImage() {
  if (!sessionId) return;
  const img = $("kill-plot-img");
  const placeholder = $("kill-plot-placeholder");
  if (!img) return;

  const s = encodeURIComponent($("meta-student-name") ? $("meta-student-name").value : "");
  const i = encodeURIComponent($("meta-instructor-name") ? $("meta-instructor-name").value : "");
  const w = encodeURIComponent($("meta-well-name") ? $("meta-well-name").value : "");
  const c = encodeURIComponent($("meta-complication") ? $("meta-complication").value : "");
  const d = encodeURIComponent($("meta-date") ? $("meta-date").value : "");

  const url = `/api/sessions/${sessionId}/kill-plot.png?student_name=${s}&instructor_name=${i}&well_name=${w}&complication=${c}&date=${d}&t=${Date.now()}`;
  img.src = url;
  img.style.display = "block";
  if (placeholder) placeholder.style.display = "none";

  if ($("link-download-plot-png")) $("link-download-plot-png").href = url;
  if ($("link-download-plot-svg")) $("link-download-plot-svg").href = `/api/sessions/${sessionId}/kill-plot.svg?student_name=${s}&instructor_name=${i}&well_name=${w}&complication=${c}&date=${d}`;
}

/* --------------------------------- guide ------------------------------- */
function renderGuide() {
  if (!currentGauges) return;
  const g = currentGauges;
  const isDead = g.well_is_dead;
  const isShutIn = g.bop_closed;
  const pumpRunning = g.pump_spm > 0;
  const onChoke = (g.returns || "").indexOf("choke") >= 0;
  const pitGain = g.pit_gain_bbl;
  const dpNow = g.drill_pipe_psi;
  const csgNow = g.casing_psi;
  const stk = g.strokes;
  const scenarioKey = g.scenario || ($("scenario") ? $("scenario").value : "drillers");

  if (!currentKillSheet && sessionId && typeof updateSheetThrottled === "function") {
    updateSheetThrottled();
  }

  let phase = "Normal Operations";
  let bannerBg = "#14181c";
  let bannerColor = "#4bf07e";
  let instruction = "Monitor instruments. Verify pit levels and flowline returns.";

  let k1 = "DP Target", v1 = "—";
  let k2 = "DP Actual", v2 = dpNow.toLocaleString() + " psi";
  let k3 = "Casing Now", v3 = csgNow.toLocaleString() + " psi";
  let k4 = "Strokes to Bit", v4 = "—";
  let steps = [];

  const strokesToBit = currentKillSheet ? (currentKillSheet.strokes_to_bit || 800) : 800;
  const targetDp = currentKillSheet && currentKillSheet.target_dp_psi !== undefined ? currentKillSheet.target_dp_psi.toLocaleString() + " psi" : "—";

  if (scenarioKey === "wait_and_weight") {
    k1 = "DP Target"; v1 = targetDp;
    k2 = "DP Actual"; v2 = dpNow.toLocaleString() + " psi";
    k3 = "Casing Now"; v3 = csgNow.toLocaleString() + " psi";
    k4 = "Strokes to Bit"; v4 = strokesToBit.toLocaleString();

    if (isDead) {
      phase = "Well Dead & Controlled (W&W 1-Circulation Kill)";
      bannerBg = "#1b4d29"; bannerColor = "#a3f7bf";
      instruction = "Well killed in a single circulation! Kill mud fills string and annulus from bottom to top with zero surface pressure. Stop pump and close choke.";
    } else if (!isShutIn && pitGain > 1.0) {
      phase = "KICK DETECTED — SHUT IN REQUIRED!";
      bannerBg = "#5c1815"; bannerColor = "#ff9e99";
      instruction = "Influx detected! 1) Stop pumps. 2) Space out. 3) Close BOP (Annular/Pipe Rams). 4) Open choke line valve to closed choke. 5) Confirm shut-in.";
    } else if (!pumpRunning) {
      phase = "Wait & Weight — Kill Mud in Pits, Ready to Circulate";
      bannerBg = "#4a3311"; bannerColor = "#ffd699";
      instruction = "Kill mud is weighted up in active pits. Bring mud pump up to kill rate (30 SPM) while adjusting choke to hold CASING pressure constant at SICP. Once at 30 SPM, drill pipe will be at ICP.";
    } else if (stk < strokesToBit) {
      phase = "W&W Stage 1: DP Step-Down (ICP → FCP)";
      bannerBg = "#182d4d"; bannerColor = "#9ec5ff";
      instruction = "Kill mud is traveling down the drill string. Adjust the choke to follow the drill pipe step-down schedule from ICP down to FCP as stroke count increases toward the bit.";
    } else {
      phase = "W&W Stage 2: Constant FCP to Surface";
      bannerBg = "#182d4d"; bannerColor = "#9ec5ff";
      instruction = "Kill mud has reached the bit and is rising up the annulus. Hold drill pipe pressure constant at FCP by adjusting the choke until clean kill mud returns to surface.";
    }

    steps = [
      { title: "1. Detect Kick & Shut In Well", done: isShutIn },
      { title: "2. Active Pits Weighted to Kill Mud Weight", done: (g.active_mud_weight_ppg || 0) >= (g.target_kill_mud_weight_ppg || 0) - 0.05 },
      { title: "3. Start Pump to Kill Rate (30 SPM) Holding Casing Pressure", done: pumpRunning && stk > 5 },
      { title: "4. Follow Drill Pipe Schedule (ICP → FCP) to Bit", done: stk >= strokesToBit || isDead },
      { title: "5. Hold Constant FCP as Kill Mud Displaces Annulus", done: isDead || stk > strokesToBit + 150 },
      { title: "6. Shut Down Pump & Verify Zero Surface Pressure (Well Dead)", done: isDead }
    ];
  } else if (scenarioKey === "drillers") {
    k1 = "DP Target"; v1 = targetDp;
    k2 = "DP Actual"; v2 = dpNow.toLocaleString() + " psi";
    k3 = "Casing Now"; v3 = csgNow.toLocaleString() + " psi";
    k4 = "Active Mud Wt"; v4 = (g.active_mud_weight_ppg || 0).toFixed(1) + " ppg";

    const kmwReady = (g.active_mud_weight_ppg || 0) >= (g.target_kill_mud_weight_ppg || 0) - 0.05;

    if (isDead) {
      phase = "Well Dead & Controlled (Driller's 2-Circulation Kill)";
      bannerBg = "#1b4d29"; bannerColor = "#a3f7bf";
      instruction = "Well dead! Two circulations completed: influx evacuated on circ 1, well displaced with kill mud on circ 2. Zero surface pressure.";
    } else if (!isShutIn && pitGain > 1.0) {
      phase = "KICK DETECTED — SHUT IN REQUIRED!";
      bannerBg = "#5c1815"; bannerColor = "#ff9e99";
      instruction = "Influx detected! 1) Stop pumps. 2) Space out. 3) Close BOP. 4) Open choke line valve to closed choke. 5) Confirm shut-in.";
    } else if (isShutIn && !pumpRunning && !kmwReady && stk < 50) {
      phase = "Driller's Circ 1: Ready to Start Pump";
      bannerBg = "#4a3311"; bannerColor = "#ffd699";
      instruction = "Circulation 1: Bring mud pump to kill rate (30 SPM) while holding CASING pressure constant at SICP. When up to rate, note initial circulating pressure (ICP).";
    } else if (pumpRunning && !kmwReady) {
      phase = "Driller's Circ 1: Displacing Influx at Constant DP (ICP)";
      bannerBg = "#182d4d"; bannerColor = "#9ec5ff";
      instruction = "Circulation 1: Circulating influx out with original mud. Adjust choke to hold DRILL PIPE pressure constant at ICP until the influx leaves the well.";
    } else if (!pumpRunning && !kmwReady && stk >= 50) {
      phase = "Circ 1 Complete: Weight Up Active Mud Pits";
      bannerBg = "#4a3311"; bannerColor = "#ffd699";
      instruction = "Influx is circulated out! Shut down pump and verify SIDPP equals SICP. Now weight up active mud pits to Kill Mud Weight on the Driller panel.";
    } else if (!pumpRunning && kmwReady) {
      phase = "Driller's Circ 2: Kill Mud Ready, Start Pump";
      bannerBg = "#4a3311"; bannerColor = "#ffd699";
      instruction = "Active pits contain Kill Mud. Start pump to kill rate holding casing pressure constant. Once up to rate, begin Circulation 2.";
    } else {
      phase = "Driller's Circ 2: Displacing Well with Kill Mud";
      bannerBg = "#182d4d"; bannerColor = "#9ec5ff";
      instruction = "Circulation 2: Displace drill string with kill mud (step down DP to FCP), then hold FCP constant until kill mud returns to surface.";
    }

    steps = [
      { title: "1. Detect Kick & Shut In Well", done: isShutIn },
      { title: "2. Circ 1: Bring Pump to Kill Rate Holding Casing Pressure", done: pumpRunning && stk > 5 },
      { title: "3. Circ 1: Hold DP Pressure at ICP Until Influx Cleared", done: stk > 300 || isDead },
      { title: "4. Circ 1: Shut Down Pump & Verify SIDPP == SICP", done: (stk > 300 && !pumpRunning) || kmwReady || isDead },
      { title: "5. Weight Up Active Mud Pits to Kill Mud Weight", done: kmwReady },
      { title: "6. Circ 2: Bring Pump to Kill Rate & Step Down to FCP", done: (kmwReady && stk > strokesToBit) || isDead },
      { title: "7. Circ 2: Hold FCP Until Clean Kill Mud at Surface", done: isDead },
      { title: "8. Shut Down Pump & Confirm Zero Surface Pressure", done: isDead }
    ];
  } else if (scenarioKey === "reverse") {
    k1 = "Standpipe (Choke)"; v1 = dpNow.toLocaleString() + " psi";
    k2 = "Casing (Pump)"; v2 = csgNow.toLocaleString() + " psi";
    k3 = "Flow In / Out"; v3 = (g.flow_in_bpm || 0).toFixed(1) + " / " + (g.flow_out_bpm || 0).toFixed(1) + " bpm";
    k4 = "Active Mud Wt"; v4 = (g.active_mud_weight_ppg || 0).toFixed(1) + " ppg";

    if (isDead) {
      phase = "Well Dead & Controlled (Reverse Circulation Kill)";
      bannerBg = "#1b4d29"; bannerColor = "#a3f7bf";
      instruction = "Influx reversed out through drill string directly to choke manifold! The casing shoe was never exposed to the kick.";
    } else if (pumpRunning) {
      phase = "Reverse Circulation: Influx Moving Up String";
      bannerBg = "#182d4d"; bannerColor = "#9ec5ff";
      instruction = "Mud is pumped down the annulus via kill line; returns travel up drill pipe to choke manifold. Adjust choke on the drill pipe manifold to hold constant BHP.";
    } else {
      phase = "Reverse Lineup Ready (Ported Float)";
      bannerBg = "#4a3311"; bannerColor = "#ffd699";
      instruction = "Float is ported. Pump is lined up to kill line; standpipe is lined up to choke manifold. Start pump and regulate returns via choke.";
    }

    steps = [
      { title: "1. Confirm String Float Valve Ported / Removed", done: true },
      { title: "2. Line Up Pump to Kill Line (Down Annulus)", done: true },
      { title: "3. Line Up Standpipe to Choke Manifold", done: true },
      { title: "4. Start Mud Pump & Regulate Choke on String Returns", done: pumpRunning },
      { title: "5. Displace Influx up Drill Pipe Directly to Separator", done: stk > 200 || isDead },
      { title: "6. Displace to Kill Mud & Confirm Well Dead", done: isDead }
    ];
  } else if (scenarioKey === "lube_and_bleed") {
    k1 = "Lubricated Mud"; v1 = (g.lubricated_bbl || 0).toFixed(1) + " bbl";
    k2 = "Gas Bled Out"; v2 = (g.bled_bbl || 0).toFixed(1) + " bbl";
    k3 = "Casing Pressure"; v3 = csgNow.toLocaleString() + " psi";
    k4 = "Pit Gain"; v4 = pitGain.toFixed(1) + " bbl";

    if (isDead) {
      phase = "Well Dead & Controlled (Lube & Bleed Complete)";
      bannerBg = "#1b4d29"; bannerColor = "#a3f7bf";
      instruction = "Gas cap has been completely lubricated out! Casing pressure is zero and hydrostatic balances formation.";
    } else if (pumpRunning) {
      phase = "Lube & Bleed: Lubricating Mud Slug via Kill Line";
      bannerBg = "#182d4d"; bannerColor = "#9ec5ff";
      instruction = "Lubricating mud into the annulus via the kill line. Pump a 5–10 bbl batch then stop the pump to allow mud to fall through the gas.";
    } else if (g.choke_percent > 0) {
      phase = "Lube & Bleed: Bleeding Gas via Choke";
      bannerBg = "#182d4d"; bannerColor = "#9ec5ff";
      instruction = "Bleeding gas off through the choke. Bleed until casing pressure drops by the calculated hydrostatic pressure of the lubricated slug.";
    } else {
      phase = "Lube & Bleed: Gas at Surface — Ready for Batch";
      bannerBg = "#4a3311"; bannerColor = "#ffd699";
      instruction = "Gas is at surface under the closed BOP. 1) Lubricate a mud slug (5–10 bbl) in via kill line. 2) Wait for mud to fall. 3) Bleed gas on choke to drop casing pressure. Repeat.";
    }

    steps = [
      { title: "1. Confirm BOP Closed & Gas at Surface", done: isShutIn },
      { title: "2. Line Up Mud Pump to Kill Line", done: true },
      { title: "3. Lubricate Mud Slug (5–10 bbl) into Annulus", done: (g.lubricated_bbl || 0) > 2 },
      { title: "4. Allow Mud to Fall Through Gas Cap", done: (g.lubricated_bbl || 0) > 2 && !pumpRunning },
      { title: "5. Bleed Gas via Choke to Drop Pressure by Slug Hydrostatic", done: (g.bled_bbl || 0) > 1 },
      { title: "6. Repeat Cycles Until Casing Pressure Reaches Zero", done: isDead }
    ];
  } else if (scenarioKey === "bullhead") {
    k1 = "Injected to Zone"; v1 = (g.injected_bbl || 0).toFixed(1) + " bbl";
    k2 = "Standpipe Pressure"; v2 = dpNow.toLocaleString() + " psi";
    k3 = "Casing Pressure"; v3 = csgNow.toLocaleString() + " psi";
    k4 = "Shoe Pressure"; v4 = (g.shoe_psi !== undefined && g.shoe_psi !== null) ? g.shoe_psi + " psi" : "—";

    if (isDead) {
      phase = "Well Dead & Controlled (Bullheaded into Zone)";
      bannerBg = "#1b4d29"; bannerColor = "#a3f7bf";
      instruction = "The influx has been completely forced back into the formation! Pressures are contained with zero returns to surface.";
    } else if (pumpRunning) {
      phase = "Bullheading: Pumping Mud to Squeeze Influx";
      bannerBg = "#182d4d"; bannerColor = "#9ec5ff";
      instruction = "Pumping against closed choke. Fluid is compressing and raising BHP above the formation injection threshold. Squeeze influx back into the kicking zone. Monitor shoe fracture limit!";
    } else {
      phase = "Bullhead: Well Closed In — Ready to Squeeze";
      bannerBg = "#4a3311"; bannerColor = "#ffd699";
      instruction = "Circulation is prohibited or impossible. The choke is closed. Line up pump directly to drill pipe and pump mud to force the influx back into the formation.";
    }

    steps = [
      { title: "1. Confirm Choke Manifold Fully Closed (No Returns)", done: true },
      { title: "2. Line Up Mud Pump to Well", done: true },
      { title: "3. Verify Mud Pits Contain Kill Mud", done: (g.active_mud_weight_ppg || 0) >= (g.target_kill_mud_weight_ppg || 0) - 0.05 },
      { title: "4. Start Pump to Overcome Formation Injection Threshold", done: pumpRunning && (g.injected_bbl || 0) > 0.1 },
      { title: "5. Force Influx Completely Back into Formation", done: (g.injected_bbl || 0) > 10.0 || isDead },
      { title: "6. Shut Down Pump & Allow Well to Stabilize Under Control", done: isDead }
    ];
  } else {
    // Fallback for volumetric, stripping, find_the_kick, etc.
    k1 = "DP Target"; v1 = targetDp;
    k2 = "DP Actual"; v2 = dpNow.toLocaleString() + " psi";
    k3 = "Casing Now"; v3 = csgNow.toLocaleString() + " psi";
    k4 = "Strokes to Bit"; v4 = strokesToBit.toLocaleString();

    if (isDead) {
      phase = "Well Dead & Controlled";
      bannerBg = "#1b4d29"; bannerColor = "#a3f7bf";
      instruction = "The well is completely dead! Surface pressures have settled to zero, and the hydrostatic mud column balances formation pressure.";
    } else if (!isShutIn && pitGain > 1.0) {
      phase = "KICK DETECTED — SHUT IN REQUIRED!";
      bannerBg = "#5c1815"; bannerColor = "#ff9e99";
      instruction = "An influx is entering the wellbore! 1) Stop rotary & mud pumps immediately. 2) Pick up off bottom to space out. 3) Close the Annular preventer or Upper Pipe Rams. 4) Open the HCR / choke line valve to line up to the choke manifold with the choke closed. 5) Confirm shut-in.";
    } else if (isShutIn && !pumpRunning) {
      phase = "Well Shut In — Pressures Stabilizing";
      bannerBg = "#4a3311"; bannerColor = "#ffd699";
      instruction = "The well is securely shut in. Allow pressures to stabilize. Record SIDPP, SICP, and Pit Gain. Open the 'Kill Sheet' tab to determine Kill Mud Weight, ICP, and FCP.";
    } else if (isShutIn && pumpRunning) {
      phase = "Circulating Under Choke";
      bannerBg = "#182d4d"; bannerColor = "#9ec5ff";
      instruction = "Maintaining constant bottomhole pressure. Follow the Drill Pipe pressure schedule by adjusting the choke. As gas nears surface, expect rapid gas expansion and be ready to open the choke.";
    }

    steps = [
      { title: "1. Detect Kick & Stop Mud Pump", done: isShutIn || (pitGain > 0.5 && !pumpRunning) },
      { title: "2. Close BOP & Line Up Choke Manifold", done: isShutIn && onChoke },
      { title: "3. Read & Record Stabilized SIDPP & SICP", done: isShutIn && dpNow > 0 },
      { title: "4. Weight Up Active Mud Pits to Kill MW", done: (g.active_mud_weight_ppg || 0) > (g.original_mud_weight_ppg || 0) },
      { title: "5. Bring Pump to Kill Rate (30 SPM) Holding Casing Pressure", done: pumpRunning },
      { title: "6. Follow Drill Pipe Schedule from ICP to FCP", done: stk > 50 },
      { title: "7. Circulate Clean Kill Mud to Surface", done: isDead || (g.active_mud_weight_ppg > g.original_mud_weight_ppg && stk > 500) },
      { title: "8. Shut Down & Confirm Zero Surface Pressure (Well Dead)", done: isDead }
    ];
  }

  if ($("guide-phase-text")) $("guide-phase-text").textContent = phase;
  if ($("guide-stage-banner")) {
    $("guide-stage-banner").style.background = bannerBg;
    $("guide-stage-banner").style.color = bannerColor;
  }
  if ($("guide-instruction-text")) $("guide-instruction-text").textContent = instruction;

  if ($("g-k1")) $("g-k1").textContent = k1;
  if ($("g-target-dp")) $("g-target-dp").textContent = v1;
  if ($("g-k2")) $("g-k2").textContent = k2;
  if ($("g-actual-dp")) $("g-actual-dp").textContent = v2;
  if ($("g-k3")) $("g-k3").textContent = k3;
  if ($("g-actual-csg")) $("g-actual-csg").textContent = v3;
  if ($("g-k4")) $("g-k4").textContent = k4;
  if ($("g-target-stk")) $("g-target-stk").textContent = v4;

  if ($("guide-checklist")) {
    let checklistHtml = "";
    steps.forEach(st => {
      const icon = st.done ? "✅" : "⬜";
      const clr = st.done ? "var(--good)" : "var(--dim)";
      checklistHtml += `<div style="display:flex;align-items:center;gap:8px;color:${clr};font-weight:${st.done ? 600 : 400}">
        <span>${icon}</span><span>${st.title}</span>
      </div>`;
    });
    $("guide-checklist").innerHTML = checklistHtml;
  }
}
