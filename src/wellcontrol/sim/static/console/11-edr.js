
/* --------------------------------- EDR trends --------------------------------- */
const EDR_CHANNELS = [
  { key: "drill_pipe_psi", tag: "SPP", name: "Standpipe Pressure", unit: "psi", color: "#38bdf8", default: true, min: 0, max: 4000 },
  { key: "casing_psi", tag: "SICP", name: "Casing Pressure", unit: "psi", color: "#f59e0b", default: true, min: 0, max: 2500 },
  { key: "pump_spm", tag: "SPM", name: "Pump Speed", unit: "spm", color: "#a855f7", default: true, min: 0, max: 120 },
  { key: "pit_gain_bbl", tag: "Pit Gain", name: "Pit Gain/Loss", unit: "bbl", color: "#ef4444", default: true, min: -10, max: 30 },
  { key: "diff_flow_bpm", tag: "ΔFlow", name: "Diff Flow (Out-In)", unit: "bpm", color: "#10b981", default: true, min: -2, max: 4 },
  { key: "flow_out_bpm", tag: "Flow Out", name: "Flowline Returns", unit: "bpm", color: "#06b6d4", default: false, min: 0, max: 15 },
  { key: "flow_in_bpm", tag: "Flow In", name: "Pump Rate", unit: "bpm", color: "#3b82f6", default: false, min: 0, max: 15 },
  { key: "hookload_klbf", tag: "Hookload", name: "Weight Indicator", unit: "klbf", color: "#eab308", default: true, min: 0, max: 450 },
  { key: "trip_tank_bbl", tag: "Trip Tank", name: "Trip Tank Change", unit: "bbl", color: "#ec4899", default: false, min: -10, max: 20 },
  { key: "choke_percent", tag: "Choke %", name: "Choke Position", unit: "%", color: "#f97316", default: false, min: 0, max: 100 },
  { key: "bottomhole_psi", tag: "BHP", name: "Bottomhole Pressure", unit: "psi", color: "#22c55e", default: false, downholeOnly: true, min: 0, max: 6000 },
  { key: "shoe_psi", tag: "Shoe P", name: "Shoe Pressure", unit: "psi", color: "#c084fc", default: false, downholeOnly: true, min: 0, max: 6000 },
];

const EDR_PRESETS = {
  drilling: ["drill_pipe_psi", "pump_spm", "pit_gain_bbl", "diff_flow_bpm", "hookload_klbf"],
  kick: ["pit_gain_bbl", "diff_flow_bpm", "flow_out_bpm", "flow_in_bpm", "casing_psi"],
  kill: ["drill_pipe_psi", "casing_psi", "pump_spm", "choke_percent", "pit_gain_bbl"],
  tripping: ["hookload_klbf", "trip_tank_bbl", "pit_gain_bbl"],
  all: EDR_CHANNELS.map(c => c.key)
};

let edrMode = localStorage.getItem("wellcontrol_edr_mode") || "split";
let edrSpan = Number(localStorage.getItem("wellcontrol_edr_span") || 900);
let activeEdrChannels = new Set();

try {
  const saved = JSON.parse(localStorage.getItem("wellcontrol_edr_channels") || "null");
  if (Array.isArray(saved) && saved.length > 0) {
    saved.forEach(k => activeEdrChannels.add(k));
  } else {
    EDR_CHANNELS.filter(c => c.default).forEach(c => activeEdrChannels.add(c.key));
  }
} catch (e) {
  EDR_CHANNELS.filter(c => c.default).forEach(c => activeEdrChannels.add(c.key));
}

let edrScrubX = null;

function formatEdrValue(key, val) {
  if (val === null || val === undefined || isNaN(val)) return "—";
  if (key === "drill_pipe_psi" || key === "casing_psi" || key === "bottomhole_psi" || key === "shoe_psi") {
    return Math.round(val).toLocaleString() + " psi";
  }
  if (key === "pump_spm") return Number(val).toFixed(0) + " spm";
  if (key === "pit_gain_bbl" || key === "trip_tank_bbl") return Number(val).toFixed(1) + " bbl";
  if (key === "diff_flow_bpm" || key === "flow_out_bpm" || key === "flow_in_bpm") return (val >= 0 ? "+" : "") + Number(val).toFixed(2) + " bpm";
  if (key === "hookload_klbf") return Number(val).toFixed(0) + " klbf";
  if (key === "choke_percent") return Number(val).toFixed(1) + "%";
  return Number(val).toFixed(1);
}

function initEdrUI() {
  const container = $("edr-channel-chips");
  if (container) {
    container.innerHTML = EDR_CHANNELS.map(ch => {
      const active = activeEdrChannels.has(ch.key);
      const isDownhole = ch.downholeOnly;
      const hiddenStyle = isDownhole && !downholeVisible ? "display:none;" : "";
      return `
        <button class="edr-chip ${active ? 'active' : ''}" id="edr-chip-btn-${ch.key}" data-key="${ch.key}" style="--chip-color:${ch.color};${hiddenStyle}">
          <span class="chip-dot"></span>
          <span style="color:#f8fafc;font-weight:700">${ch.tag}</span>
          <span style="color:#64748b;font-weight:normal">${ch.name}</span>
          <span class="chip-val" id="edr-chip-${ch.key}">—</span>
        </button>
      `;
    }).join("");

    container.addEventListener("click", (e) => {
      const btn = e.target.closest("button.edr-chip");
      if (!btn) return;
      const key = btn.dataset.key;
      if (activeEdrChannels.has(key)) {
        activeEdrChannels.delete(key);
        btn.classList.remove("active");
      } else {
        activeEdrChannels.add(key);
        btn.classList.add("active");
      }
      localStorage.setItem("wellcontrol_edr_channels", JSON.stringify([...activeEdrChannels]));
      drawEdr();
    });
  }

  document.querySelectorAll(".edr-preset-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      const presetKey = btn.dataset.preset;
      const keys = EDR_PRESETS[presetKey];
      if (!keys) return;
      activeEdrChannels.clear();
      keys.forEach(k => activeEdrChannels.add(k));
      localStorage.setItem("wellcontrol_edr_channels", JSON.stringify([...activeEdrChannels]));
      EDR_CHANNELS.forEach(ch => {
        const chipBtn = $(`edr-chip-btn-${ch.key}`);
        if (chipBtn) chipBtn.classList.toggle("active", activeEdrChannels.has(ch.key));
      });
      drawEdr();
    });
  });

  document.querySelectorAll(".edr-span-btn").forEach(btn => {
    btn.classList.toggle("active", Number(btn.dataset.span) === edrSpan);
    btn.addEventListener("click", () => {
      edrSpan = Number(btn.dataset.span);
      localStorage.setItem("wellcontrol_edr_span", edrSpan);
      document.querySelectorAll(".edr-span-btn").forEach(b => b.classList.toggle("active", b === btn));
      drawEdr();
    });
  });

  document.querySelectorAll(".edr-mode-btn").forEach(btn => {
    btn.classList.toggle("active", btn.dataset.mode === edrMode);
    btn.addEventListener("click", () => {
      edrMode = btn.dataset.mode;
      localStorage.setItem("wellcontrol_edr_mode", edrMode);
      document.querySelectorAll(".edr-mode-btn").forEach(b => b.classList.toggle("active", b === btn));
      drawEdr();
    });
  });

  if ($("btn-edr-export")) {
    $("btn-edr-export").onclick = exportEdrCsv;
  }

  if ($("btn-goto-edr")) {
    $("btn-goto-edr").onclick = () => switchScreen("edr");
  }

  const edrCanvas = $("c-edr");
  if (edrCanvas) {
    edrCanvas.addEventListener("mousemove", (e) => {
      const rect = edrCanvas.getBoundingClientRect();
      edrScrubX = e.clientX - rect.left;
      drawEdr();
    });
    edrCanvas.addEventListener("mouseleave", () => {
      edrScrubX = null;
      drawEdr();
    });
  }
}

function drawEdr() {
  const c = $("c-edr");
  if (!c) return;
  const rect = c.getBoundingClientRect();
  const w = rect.width || c.clientWidth || 900;
  const h = rect.height || c.clientHeight || 580;
  if (!w || !h) return;
  const dpr = window.devicePixelRatio || 1;
  c.width = w * dpr;
  c.height = h * dpr;
  const ctx = c.getContext("2d");
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, w, h);

  if (!trace || trace.length === 0) {
    ctx.fillStyle = "#64748b";
    ctx.font = "14px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("Awaiting telemetry stream... Run simulation to view EDR trends.", w / 2, h / 2);
    return;
  }

  const lastTime = trace[trace.length - 1].time_s;
  const startTime = edrSpan > 0 ? Math.max(0, lastTime - edrSpan) : 0;
  const filtered = trace.filter(p => p.time_s >= startTime);
  const data = filtered.length > 0 ? filtered : [trace[trace.length - 1]];

  if ($("edr-status")) {
    const spanText = edrSpan > 0 ? `${Math.round((lastTime - startTime)/60)}m` : "Full Run";
    $("edr-status").textContent = `${trace.length} SAMPLES (${spanText} / ${clock(lastTime)})`;
  }

  const activeChannels = EDR_CHANNELS.filter(c => activeEdrChannels.has(c.key) && (!c.downholeOnly || downholeVisible));

  EDR_CHANNELS.forEach(ch => {
    if (ch.downholeOnly) {
      const chipBtn = $(`edr-chip-btn-${ch.key}`);
      if (chipBtn) chipBtn.style.display = downholeVisible ? "inline-flex" : "none";
    }
  });

  if (activeChannels.length === 0) {
    ctx.fillStyle = "#64748b";
    ctx.font = "14px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("No trend pens selected. Click any channel above to enable trend lines.", w / 2, h / 2);
    return;
  }

  const padL = 95;
  const padR = 40;
  const padT = 15;
  const padB = 30;
  const plotW = Math.max(10, w - padL - padR);

  const timeSpan = Math.max(1, lastTime - startTime);
  const getX = (t) => padL + Math.max(0, Math.min(1, (t - startTime) / timeSpan)) * plotW;

  let scrubSample = null;
  if (edrScrubX !== null && edrScrubX >= padL && edrScrubX <= padL + plotW) {
    const scrubRatio = (edrScrubX - padL) / plotW;
    const scrubTime = startTime + scrubRatio * timeSpan;
    let bestDist = Infinity;
    for (let i = 0; i < data.length; i++) {
      const dist = Math.abs(data[i].time_s - scrubTime);
      if (dist < bestDist) {
        bestDist = dist;
        scrubSample = data[i];
      }
    }
  }

  const displaySample = scrubSample || trace[trace.length - 1];
  if ($("edr-scrub-clock")) {
    if (scrubSample) {
      $("edr-scrub-clock").textContent = `SCRUB: [${clock(scrubSample.time_s)}] (${(lastTime - scrubSample.time_s).toFixed(0)}s ago)`;
      $("edr-scrub-clock").style.color = "#f59e0b";
    } else {
      $("edr-scrub-clock").textContent = `LIVE TELEMETRY (${clock(lastTime)})`;
      $("edr-scrub-clock").style.color = "#38bdf8";
    }
  }
  EDR_CHANNELS.forEach(ch => {
    const chipVal = $(`edr-chip-${ch.key}`);
    if (chipVal) {
      chipVal.textContent = formatEdrValue(ch.key, displaySample[ch.key]);
    }
  });

  const stats = [];

  if (edrMode === "split") {
    const numTracks = activeChannels.length;
    const trackH = Math.max(35, (h - padT - padB) / numTracks);

    activeChannels.forEach((ch, idx) => {
      const topY = padT + idx * trackH;
      const botY = topY + trackH - 4;
      const trkH = botY - topY;

      ctx.fillStyle = idx % 2 === 0 ? "#080c12" : "#0c1018";
      ctx.fillRect(padL, topY, plotW, trkH);
      ctx.strokeStyle = "#1e293b";
      ctx.lineWidth = 1;
      ctx.strokeRect(padL, topY, plotW, trkH);

      ctx.beginPath();
      ctx.setLineDash([3, 4]);
      ctx.strokeStyle = "#16202c";
      ctx.moveTo(padL, topY + trkH / 2);
      ctx.lineTo(padL + plotW, topY + trkH / 2);
      ctx.stroke();
      ctx.setLineDash([]);

      let lo = Infinity, hi = -Infinity, sum = 0, count = 0;
      data.forEach(p => {
        const v = p[ch.key];
        if (v !== undefined && v !== null && !isNaN(v)) {
          lo = Math.min(lo, v);
          hi = Math.max(hi, v);
          sum += v;
          count++;
        }
      });
      if (!isFinite(lo)) { lo = 0; hi = 100; }
      const avg = count > 0 ? sum / count : lo;
      stats.push({ tag: ch.tag, unit: ch.unit, lo, hi, avg, color: ch.color });

      if (hi - lo < 0.1) {
        hi = lo + (Math.abs(lo) * 0.2 || 10);
        lo = lo - (Math.abs(lo) * 0.1 || 5);
      }
      const span = hi - lo;
      lo -= span * 0.05;
      hi += span * 0.05;

      const getY = (val) => botY - Math.max(0, Math.min(1, (val - lo) / (hi - lo))) * trkH;

      ctx.fillStyle = ch.color;
      ctx.font = "bold 11px monospace";
      ctx.textAlign = "right";
      ctx.fillText(ch.tag, padL - 8, topY + 14);
      ctx.fillStyle = "#64748b";
      ctx.font = "9px system-ui, sans-serif";
      ctx.fillText(ch.unit, padL - 8, topY + 25);
      ctx.fillStyle = "#475569";
      ctx.font = "9px monospace";
      ctx.fillText(Math.round(hi).toLocaleString(), padL - 8, topY + 36);
      ctx.fillText(Math.round(lo).toLocaleString(), padL - 8, botY - 2);

      const curV = displaySample[ch.key];
      ctx.fillStyle = ch.color;
      ctx.font = "bold 11px monospace";
      ctx.textAlign = "right";
      ctx.fillText(formatEdrValue(ch.key, curV), padL + plotW - 6, topY + 14);

      ctx.beginPath();
      let started = false;
      data.forEach(p => {
        const val = p[ch.key];
        if (val === undefined || val === null || isNaN(val)) return;
        const x = getX(p.time_s);
        const y = getY(val);
        if (!started) { ctx.moveTo(x, y); started = true; }
        else { ctx.lineTo(x, y); }
      });
      ctx.strokeStyle = ch.color;
      ctx.lineWidth = 2;
      ctx.stroke();

      if (scrubSample && scrubSample[ch.key] !== undefined) {
        const sx = getX(scrubSample.time_s);
        const sy = getY(scrubSample[ch.key]);
        ctx.beginPath();
        ctx.arc(sx, sy, 4.5, 0, Math.PI * 2);
        ctx.fillStyle = ch.color;
        ctx.fill();
        ctx.strokeStyle = "#fff";
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    });
  } else {
    const topY = padT;
    const botY = h - padB;
    const plotH = botY - topY;

    ctx.fillStyle = "#080c12";
    ctx.fillRect(padL, topY, plotW, plotH);
    ctx.strokeStyle = "#1e293b";
    ctx.lineWidth = 1;
    ctx.strokeRect(padL, topY, plotW, plotH);

    ctx.beginPath();
    ctx.setLineDash([3, 4]);
    ctx.strokeStyle = "#16202c";
    for (let g = 1; g <= 4; g++) {
      const gy = topY + (plotH * g) / 5;
      ctx.moveTo(padL, gy);
      ctx.lineTo(padL + plotW, gy);
    }
    ctx.stroke();
    ctx.setLineDash([]);

    activeChannels.forEach((ch, idx) => {
      let lo = Infinity, hi = -Infinity, sum = 0, count = 0;
      data.forEach(p => {
        const v = p[ch.key];
        if (v !== undefined && v !== null && !isNaN(v)) {
          lo = Math.min(lo, v);
          hi = Math.max(hi, v);
          sum += v;
          count++;
        }
      });
      if (!isFinite(lo)) { lo = 0; hi = 100; }
      const avg = count > 0 ? sum / count : lo;
      stats.push({ tag: ch.tag, unit: ch.unit, lo, hi, avg, color: ch.color });

      if (hi - lo < 0.1) {
        hi = lo + (Math.abs(lo) * 0.2 || 10);
        lo = lo - (Math.abs(lo) * 0.1 || 5);
      }
      const span = hi - lo;
      lo -= span * 0.05;
      hi += span * 0.05;

      const getY = (val) => botY - Math.max(0, Math.min(1, (val - lo) / (hi - lo))) * plotH;

      ctx.beginPath();
      let started = false;
      data.forEach(p => {
        const val = p[ch.key];
        if (val === undefined || val === null || isNaN(val)) return;
        const x = getX(p.time_s);
        const y = getY(val);
        if (!started) { ctx.moveTo(x, y); started = true; }
        else { ctx.lineTo(x, y); }
      });
      ctx.strokeStyle = ch.color;
      ctx.lineWidth = 2;
      ctx.stroke();

      const ly = topY + 16 + idx * 18;
      if (ly < botY - 10) {
        ctx.fillStyle = ch.color;
        ctx.font = "bold 10px monospace";
        ctx.textAlign = "right";
        ctx.fillText(`${ch.tag} ${formatEdrValue(ch.key, displaySample[ch.key])}`, padL - 8, ly);
      }

      if (scrubSample && scrubSample[ch.key] !== undefined) {
        const sx = getX(scrubSample.time_s);
        const sy = getY(scrubSample[ch.key]);
        ctx.beginPath();
        ctx.arc(sx, sy, 4.5, 0, Math.PI * 2);
        ctx.fillStyle = ch.color;
        ctx.fill();
        ctx.strokeStyle = "#fff";
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    });
  }

  const numTimeTicks = Math.min(6, Math.max(3, Math.floor(plotW / 120)));
  ctx.textAlign = "center";
  ctx.font = "10px monospace";
  ctx.fillStyle = "#64748b";
  for (let i = 0; i <= numTimeTicks; i++) {
    const ratio = i / numTimeTicks;
    const t = startTime + ratio * timeSpan;
    const tx = padL + ratio * plotW;

    ctx.beginPath();
    ctx.setLineDash([2, 4]);
    ctx.strokeStyle = "#16202c";
    ctx.moveTo(tx, padT);
    ctx.lineTo(tx, h - padB);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillText(clock(t), tx, h - padB + 16);
  }

  if (scrubSample) {
    const sx = getX(scrubSample.time_s);
    ctx.beginPath();
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = "#38bdf8";
    ctx.lineWidth = 1.5;
    ctx.moveTo(sx, padT);
    ctx.lineTo(sx, h - padB);
    ctx.stroke();
    ctx.setLineDash([]);

    const tagText = clock(scrubSample.time_s);
    const tw = ctx.measureText(tagText).width + 12;
    ctx.fillStyle = "#0284c7";
    ctx.fillRect(sx - tw / 2, h - padB + 4, tw, 18);
    ctx.fillStyle = "#fff";
    ctx.font = "bold 10px monospace";
    ctx.textAlign = "center";
    ctx.fillText(tagText, sx, h - padB + 17);

    const edrTooltip = $("edr-tooltip");
    if (edrTooltip) {
      let html = `<div style="font-weight:700;color:#38bdf8;margin-bottom:6px;border-bottom:1px solid #334155;padding-bottom:3px">SCRUB: ${clock(scrubSample.time_s)}</div>`;
      activeChannels.forEach(ch => {
        html += `<div style="display:flex;justify-content:space-between;gap:12px;margin-bottom:2px">
          <span style="color:${ch.color};font-weight:700">${ch.tag}:</span>
          <span>${formatEdrValue(ch.key, scrubSample[ch.key])}</span>
        </div>`;
      });
      edrTooltip.innerHTML = html;
      edrTooltip.style.display = "block";
      const tooltipX = Math.min(w - 200, Math.max(10, sx + 15));
      const tooltipY = Math.min(h - 180, Math.max(10, 40));
      edrTooltip.style.left = tooltipX + "px";
      edrTooltip.style.top = tooltipY + "px";
    }
  } else {
    const edrTooltip = $("edr-tooltip");
    if (edrTooltip) edrTooltip.style.display = "none";
  }

  const statsBar = $("edr-stats-bar");
  if (statsBar) {
    statsBar.innerHTML = stats.map(s => `
      <div style="display:inline-flex;align-items:center;gap:6px">
        <span style="font-weight:700;color:${s.color}">${s.tag}:</span>
        <span style="color:#64748b">Min:</span> <b style="color:#cbd5e1">${Math.round(s.lo)}</b>
        <span style="color:#64748b">Max:</span> <b style="color:#cbd5e1">${Math.round(s.hi)}</b>
        <span style="color:#64748b">Avg:</span> <b style="color:#cbd5e1">${Math.round(s.avg)}</b>
        <span style="color:#475569">${s.unit}</span>
      </div>
    `).join("");
  }
}

function exportEdrCsv() {
  if (!trace || trace.length === 0) return;
  const headers = ["time_s", "clock", "drill_pipe_psi", "casing_psi", "pump_spm", "pit_gain_bbl", "diff_flow_bpm", "flow_out_bpm", "flow_in_bpm", "hookload_klbf", "trip_tank_bbl", "choke_percent"];
  if (downholeVisible) {
    headers.push("bottomhole_psi", "shoe_psi", "influx_bbl");
  }
  const lines = [headers.join(",")];
  trace.forEach(p => {
    const min = Math.floor(p.time_s / 60);
    const sec = Math.floor(p.time_s % 60);
    const hr = Math.floor(min / 60);
    const clk = `${String(hr).padStart(2,'0')}:${String(min%60).padStart(2,'0')}:${String(sec).padStart(2,'0')}`;
    const diff = p.diff_flow_bpm !== undefined ? p.diff_flow_bpm : ((p.flow_out_bpm || 0) - (p.flow_in_bpm || 0)).toFixed(2);
    const row = [
      p.time_s,
      clk,
      p.drill_pipe_psi ?? 0,
      p.casing_psi ?? 0,
      p.pump_spm ?? 0,
      p.pit_gain_bbl ?? 0,
      diff,
      p.flow_out_bpm ?? 0,
      p.flow_in_bpm ?? 0,
      p.hookload_klbf ?? 0,
      p.trip_tank_bbl ?? 0,
      p.choke_percent ?? 0
    ];
    if (downholeVisible) {
      row.push(p.bottomhole_psi ?? 0, p.shoe_psi ?? 0, p.influx_bbl ?? 0);
    }
    lines.push(row.join(","));
  });
  const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `edr_telemetry_${sessionId || "session"}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
