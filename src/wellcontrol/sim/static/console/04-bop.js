
let isSubsea = false;
let bopViewMode = null; // null = auto (follows scenario), or explicit "surface" | "subsea"
let activePod = "blue"; // "blue" or "yellow"

function updateBopToggleBtns() {
  const current = (bopViewMode === null) ? (isSubsea ? "subsea" : "surface") : bopViewMode;
  if ($("btn-bop-surface")) {
    $("btn-bop-surface").style.background = current === "surface" ? "#991b1b" : "#1e293b";
    $("btn-bop-surface").style.borderColor = current === "surface" ? "#dc2626" : "#475569";
    $("btn-bop-surface").style.color = current === "surface" ? "#fff" : "#cbd5e1";
  }
  if ($("btn-bop-subsea")) {
    $("btn-bop-subsea").style.background = current === "subsea" ? "#0284c7" : "#1e293b";
    $("btn-bop-subsea").style.borderColor = current === "subsea" ? "#38bdf8" : "#475569";
    $("btn-bop-subsea").style.color = current === "subsea" ? "#fff" : "#cbd5e1";
  }
  if ($("bop-subtitle")) {
    $("bop-subtitle").textContent = current === "subsea"
      ? "Deepwater Electro-Hydraulic MUX Monitoring System"
      : "Remote Air/Hydraulic Closing Unit";
  }
}

function drawBopPanel() {
  const current = (bopViewMode === null) ? (isSubsea ? "subsea" : "surface") : bopViewMode;
  $("bop-title").textContent = current === "subsea"
    ? "Subsea BOP — MUX Terminal" : "BOP Remote Control Console";
  $("bop-note").textContent = current === "subsea"
    ? "Dual MUX control pods on the seabed with live hydraulic telemetry. Click any element to command subsea solenoids."
    : "Four-way rotary control valves with pneumatic interlock. Closing any element draws accumulator pressure.";
  updateBopToggleBtns();
  (current === "subsea" ? drawSubseaBop : drawSurfaceBop)();
}

function getSvgMetalDefs() {
  return `<defs>
    <!-- Brushed Stainless Steel Anisotropic Light Sheen (matching Gemini BOP & Driller console mockups) -->
    <linearGradient id="svg-metal-plate" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#7a848f"/>
      <stop offset="12%" stop-color="#9ea9b5"/>
      <stop offset="25%" stop-color="#727c87"/>
      <stop offset="38%" stop-color="#c4cfda"/>
      <stop offset="52%" stop-color="#88929d"/>
      <stop offset="68%" stop-color="#d6e1ec"/>
      <stop offset="82%" stop-color="#79838e"/>
      <stop offset="100%" stop-color="#9ca7b2"/>
    </linearGradient>

    <!-- Satin Brushed Aluminum Horizontal/Vertical Grain Pattern -->
    <pattern id="svg-brushed-grain" width="6" height="3" patternUnits="userSpaceOnUse">
      <line x1="0" y1="0" x2="6" y2="0" stroke="rgba(255,255,255,0.22)" stroke-width="0.8"/>
      <line x1="0" y1="1" x2="6" y2="1" stroke="rgba(0,0,0,0.12)" stroke-width="0.8"/>
      <line x1="0" y1="2" x2="6" y2="2" stroke="rgba(255,255,255,0.10)" stroke-width="0.5"/>
    </pattern>

    <!-- Polished Chrome 3D Cylindrical Bezel & Handle Gradient -->
    <linearGradient id="svg-chrome-bar" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#28323e"/>
      <stop offset="18%" stop-color="#cbd5e1"/>
      <stop offset="40%" stop-color="#ffffff"/>
      <stop offset="65%" stop-color="#94a3b8"/>
      <stop offset="85%" stop-color="#475569"/>
      <stop offset="100%" stop-color="#1e293b"/>
    </linearGradient>

    <!-- Antique Brass / Gold Bezel for BOP Analog Gauges (matching Gemini Image 3 & 4) -->
    <radialGradient id="svg-brass-bezel" cx="35%" cy="30%" r="70%">
      <stop offset="0%" stop-color="#fef08a"/>
      <stop offset="35%" stop-color="#eab308"/>
      <stop offset="65%" stop-color="#a16207"/>
      <stop offset="90%" stop-color="#713f12"/>
      <stop offset="100%" stop-color="#451a03"/>
    </radialGradient>
  </defs>`;
}

function bopGauge(cx, cy, r, value, max, label, unit = "PSI") {
  const frac = Math.max(0, Math.min(1, value / max));
  const out = [];
  // Outer 3D concentric brass & chrome bezel rings (matching Gemini Image 3 & 4)
  out.push(`<circle cx="${cx}" cy="${cy}" r="${r + 7}" fill="url(#svg-chrome-bar)" stroke="#1e293b" stroke-width="1.5"/>`);
  out.push(`<circle cx="${cx}" cy="${cy}" r="${r + 4}" fill="url(#svg-brass-bezel)" stroke="#713f12" stroke-width="1"/>`);
  out.push(`<circle cx="${cx}" cy="${cy}" r="${r + 1}" fill="#cbd5e1"/>`);
  out.push(`<circle cx="${cx}" cy="${cy}" r="${r}" fill="#f8fafc" stroke="#334155" stroke-width="1.8"/>`);

  // Warning arc for accumulator minimum pressure
  if (label === "ACCUMULATOR") {
    out.push(`<path d="${gaugeArc(cx, cy, r - 5, A0, A0 + 0.24 * SWEEP)}" fill="none" stroke="#fca5a5" stroke-width="5"/>`);
    out.push(`<path d="${gaugeArc(cx, cy, r - 5, A0 + 0.24 * SWEEP, A0 + SWEEP)}" fill="none" stroke="#bbf7d0" stroke-width="5"/>`);
  }

  // Dial tick marks
  for (let i = 0; i <= 10; i++) {
    const isMajor = i % 2 === 0;
    const [x1, y1] = polar(cx, cy, r - 2, A0 + i / 10 * SWEEP);
    const [x2, y2] = polar(cx, cy, isMajor ? r - 9 : r - 6, A0 + i / 10 * SWEEP);
    out.push(`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#0f172a" stroke-width="${isMajor ? 1.8 : 1}"/>`);
    if (isMajor) {
      const [tx, ty] = polar(cx, cy, r - 15, A0 + i / 10 * SWEEP);
      const valNum = Math.round(i / 10 * max);
      out.push(`<text x="${tx}" y="${ty + 3}" text-anchor="middle" font-size="7" font-weight="800" fill="#1e293b" font-family="system-ui, sans-serif">${valNum}</text>`);
    }
  }

  // Pointer needle
  const [nx, ny] = polar(cx, cy, r - 8, A0 + frac * SWEEP);
  out.push(`<line x1="${cx}" y1="${cy}" x2="${nx}" y2="${ny}" stroke="#dc2626" stroke-width="2.5" stroke-linecap="round"/>`);
  out.push(`<circle cx="${cx}" cy="${cy}" r="4" fill="#0f172a"/>`);
  out.push(`<circle cx="${cx}" cy="${cy}" r="1.5" fill="#f8fafc"/>`);

  // Stamped Label & Digital value badge
  out.push(`<text x="${cx}" y="${cy + r + 15}" text-anchor="middle" fill="#0f172a" font-size="9.5" font-weight="900" font-family="system-ui, sans-serif" style="text-shadow: 0 1px 0 rgba(255,255,255,0.85);">${label}</text>`);
  out.push(`<rect x="${cx - 28}" y="${cy + r - 18}" width="56" height="15" rx="2" fill="#080c10" stroke="#334155" stroke-width="1.2"/>`);
  out.push(`<text x="${cx}" y="${cy + r - 7}" text-anchor="middle" fill="#38f87b" font-size="8.5" font-weight="800" font-family="Consolas, monospace" style="text-shadow: 0 0 6px rgba(56,248,123,0.5);">${Math.round(value)}</text>`);
  return out.join("");
}

function gaugeArc(cx, cy, r, startAngle, endAngle) {
  const [x1, y1] = polar(cx, cy, r, startAngle);
  const [x2, y2] = polar(cx, cy, r, endAngle);
  const largeArc = (endAngle - startAngle) <= 180 ? "0" : "1";
  return `M ${x1} ${y1} A ${r} ${r} 0 ${largeArc} 1 ${x2} ${y2}`;
}

function renderAccumModule(x, y, w, h, name, label, open, isShear = false) {
  const bits = [];
  const isCompact = h < 58;
  const cx = x + w / 2;
  const isShut = !open;
  const guardIsUp = Boolean(bopGuardOpen[name]);

  // Heavy brushed steel module plate with beveled chamfer border
  bits.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="3" fill="url(#svg-metal-plate)" stroke="#475569" stroke-width="1.8"/>`);
  bits.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="3" fill="url(#svg-brushed-grain)"/>`);
  bits.push(`<rect x="${x + 1}" y="${y + 1}" width="${w - 2}" height="${h - 2}" rx="2" fill="none" stroke="rgba(255,255,255,0.7)" stroke-width="1"/>`);

  if (isShear) {
    // Yellow & black hazard safety perimeter for Shear Rams
    bits.push(`<rect x="${x + 2}" y="${y + 2}" width="${w - 4}" height="${h - 4}" fill="none" stroke="#eab308" stroke-dasharray="8,4" stroke-width="2"/>`);
  }

  // Stamped Nameplate at top
  const nameH = isCompact ? 13 : 17;
  bits.push(`<rect x="${x + 4}" y="${y + 4}" width="${w - 8}" height="${nameH}" rx="2" fill="${isShear ? '#450a0a' : '#080c10'}" stroke="#334155"/>`);
  bits.push(`<text x="${cx}" y="${y + (isCompact ? 13 : 18)}" text-anchor="middle" fill="${isShear ? '#fca5a5' : '#f8fafc'}" font-size="${isCompact ? 7.5 : 8.5}" font-weight="900" letter-spacing="0.08em" font-family="system-ui, sans-serif">${label.toUpperCase()}</text>`);

  // Status Indicator Lamps: Left = OPEN (GREEN), Right = CLOSED (RED)
  const lampY = isCompact ? (y + 24) : (y + 33);
  const lampR = isCompact ? 4.5 : 6;
  bits.push(`<circle cx="${x + (isCompact ? 14 : 22)}" cy="${lampY}" r="${lampR}" fill="${open ? '#22c55e' : '#14532d'}" stroke="#0f172a" stroke-width="1.2"/>`);
  if (open) bits.push(`<circle cx="${x + (isCompact ? 14 : 22)}" cy="${lampY}" r="${lampR + 3}" fill="none" stroke="#22c55e" stroke-width="1.5" opacity="0.7"/>`);
  bits.push(`<text x="${x + (isCompact ? 22 : 32)}" y="${lampY + 3}" fill="#0f172a" font-size="${isCompact ? 7 : 8}" font-weight="900" style="text-shadow:0 1px 0 rgba(255,255,255,0.7)">OPEN</text>`);

  bits.push(`<circle cx="${x + w - (isCompact ? 14 : 22)}" cy="${lampY}" r="${lampR}" fill="${isShut ? '#dc2626' : '#7f1d1d'}" stroke="#0f172a" stroke-width="1.2"/>`);
  if (isShut) bits.push(`<circle cx="${x + w - (isCompact ? 14 : 22)}" cy="${lampY}" r="${lampR + 3}" fill="none" stroke="#dc2626" stroke-width="1.5" opacity="0.7"/>`);
  bits.push(`<text x="${x + w - (isCompact ? 22 : 32)}" y="${lampY + 3}" text-anchor="end" fill="#0f172a" font-size="${isCompact ? 7 : 8}" font-weight="900" style="text-shadow:0 1px 0 rgba(255,255,255,0.7)">CLOSE</text>`);

  // Heavy 4-way valve lever handle
  const handleCy = isCompact ? (y + h - 14) : (y + h - 18);
  const handleR = isCompact ? 14 : 20;
  const angle = isShut ? -40 : -140; // points right for CLOSE, points left for OPEN
  const [hx, hy] = polar(cx, handleCy, handleR, angle);

  // If this is a guarded shear switch and guard is DOWN:
  if (isShear && !guardIsUp) {
    // Flip-Up Red Missile Safety Guard Cover (Closed Position - Images 2, 3, 4)
    bits.push(`<g class="bopguard" data-guard="${name}" style="cursor:pointer">
      <rect x="${cx - 28}" y="${handleCy - 17}" width="56" height="34" rx="4" fill="#b91c1c" stroke="#7f1d1d" stroke-width="2"/>
      <rect x="${cx - 25}" y="${handleCy - 14}" width="50" height="28" rx="2" fill="none" stroke="#ef4444" stroke-dasharray="4,2" stroke-width="1.5"/>
      <text x="${cx}" y="${handleCy - 1}" text-anchor="middle" fill="#fff" font-size="7.5" font-weight="900" letter-spacing="0.05em">LIFT GUARD</text>
      <text x="${cx}" y="${handleCy + 10}" text-anchor="middle" fill="#fca5a5" font-size="6" font-weight="700">CLICK TO FLIP</text>
      <title>Safety Guard Closed — Click to flip open before operating ${label}</title>
    </g>`);
  } else {
    // If guarded and guard is OPEN, draw open guard tab above
    if (isShear && guardIsUp) {
      bits.push(`<g class="bopguard" data-guard="${name}" style="cursor:pointer">
        <rect x="${cx - 22}" y="${handleCy - 34}" width="44" height="15" rx="3" fill="#7f1d1d" stroke="#ef4444" stroke-width="1.5"/>
        <text x="${cx}" y="${handleCy - 24}" text-anchor="middle" fill="#fecaca" font-size="6.5" font-weight="800">GUARD OPEN ▾</text>
        <title>Safety Guard Open — Click to flip down</title>
      </g>`);
    }

    // Exposed lever handle
    bits.push(`<g class="bopsel" data-valve="${name}" style="cursor:pointer">
      <circle cx="${cx}" cy="${handleCy}" r="${handleR + 4}" fill="transparent"/>
      <!-- Handle slot -->
      <path d="M ${cx - handleR} ${handleCy - 4} A ${handleR} ${handleR} 0 0 1 ${cx + handleR} ${handleCy - 4}" fill="none" stroke="#0f172a" stroke-width="${isCompact ? 4.5 : 6}" stroke-linecap="round"/>
      <path d="M ${cx - handleR} ${handleCy - 4} A ${handleR} ${handleR} 0 0 1 ${cx + handleR} ${handleCy - 4}" fill="none" stroke="#334155" stroke-width="${isCompact ? 2 : 3}" stroke-linecap="round"/>
      <!-- Handle lever -->
      <line x1="${cx}" y1="${handleCy}" x2="${hx}" y2="${hy}" stroke="#0f172a" stroke-width="${isCompact ? 5 : 7}" stroke-linecap="round"/>
      <line x1="${cx}" y1="${handleCy}" x2="${hx}" y2="${hy}" stroke="#cbd5e1" stroke-width="${isCompact ? 2.5 : 3.5}" stroke-linecap="round"/>
      <!-- Handle ball knob -->
      <circle cx="${hx}" cy="${hy}" r="${isCompact ? 4.5 : 6}" fill="${isShear ? '#dc2626' : '#64748b'}" stroke="#0f172a" stroke-width="1.8"/>
      <!-- Center pivot nut -->
      <circle cx="${cx}" cy="${handleCy}" r="${isCompact ? 5 : 7}" fill="#1e293b" stroke="#0f172a" stroke-width="1.5"/>
      <circle cx="${cx}" cy="${handleCy}" r="${isCompact ? 2 : 2.5}" fill="#cbd5e1"/>
      <title>${label} — ${isShut ? 'CLOSED' : 'OPEN'} (Hold Master Valve to operate)</title>
    </g>`);
  }

  return bits.join("");
}

function drawSurfaceBop() {
  const svg = $("bop-panel"); if (!svg) return;
  // Stack in elevation: rams meet across the bore when shut, draw back when open
  const elements = lineupCache.filter(v => v.is_bop);
  elements.forEach((v) => {
    const shut = v.state !== "open";
    const reach = shut ? 36 : 12;
  });
  const isEngaged = isBopInterlockEngaged();
  const bits = [
    // Outer heavy industrial brushed-steel NEMA enclosure with CNC beveled frame
    `<rect width="880" height="560" rx="8" fill="url(#svg-metal-plate)" stroke="#475569" stroke-width="3"/>`,
    `<rect width="880" height="560" rx="8" fill="url(#svg-brushed-grain)"/>`,
    `<rect x="3" y="3" width="874" height="554" rx="7" fill="none" stroke="rgba(255,255,255,0.85)" stroke-width="1.5"/>`,
    `<rect x="6" y="6" width="868" height="548" rx="6" fill="#88939e" fill-opacity="0.12" stroke="#2d3748" stroke-width="2"/>`,

    // Corner Hex Socket-Cap Screws
    `<circle cx="20" cy="20" r="8" fill="url(#svg-chrome-bar)" stroke="#1e293b" stroke-width="1.5"/>`,
    `<polygon points="20,16 23.5,18 23.5,22 20,24 16.5,22 16.5,18" fill="#0f172a"/>`,
    `<circle cx="860" cy="20" r="8" fill="url(#svg-chrome-bar)" stroke="#1e293b" stroke-width="1.5"/>`,
    `<polygon points="860,16 863.5,18 863.5,22 860,24 856.5,22 856.5,18" fill="#0f172a"/>`,
    `<circle cx="20" cy="540" r="8" fill="url(#svg-chrome-bar)" stroke="#1e293b" stroke-width="1.5"/>`,
    `<polygon points="20,536 23.5,538 23.5,542 20,544 16.5,542 16.5,538" fill="#0f172a"/>`,
    `<circle cx="860" cy="540" r="8" fill="url(#svg-chrome-bar)" stroke="#1e293b" stroke-width="1.5"/>`,
    `<polygon points="860,536 863.5,538 863.5,542 860,544 856.5,542 856.5,538" fill="#0f172a"/>`,

    // Tubular Chrome Side Grab Rails
    `<rect x="12" y="110" width="12" height="340" rx="6" fill="url(#svg-chrome-bar)" stroke="#1e293b" stroke-width="1.5"/>`,
    `<rect x="9" y="110" width="18" height="16" rx="2" fill="#475569" stroke="#0f172a"/>`,
    `<rect x="9" y="434" width="18" height="16" rx="2" fill="#475569" stroke="#0f172a"/>`,
    `<rect x="856" y="110" width="12" height="340" rx="6" fill="url(#svg-chrome-bar)" stroke="#1e293b" stroke-width="1.5"/>`,
    `<rect x="853" y="110" width="18" height="16" rx="2" fill="#475569" stroke="#0f172a"/>`,
    `<rect x="853" y="434" width="18" height="16" rx="2" fill="#475569" stroke="#0f172a"/>`,

    // Stamped Stainless Placard at Top with Riveted Corners
    `<rect x="160" y="14" width="560" height="28" rx="3" fill="url(#svg-metal-plate)" stroke="#334155" stroke-width="2"/>`,
    `<rect x="160" y="14" width="560" height="28" rx="3" fill="url(#svg-brushed-grain)"/>`,
    `<rect x="161" y="15" width="558" height="26" rx="2" fill="none" stroke="rgba(255,255,255,0.7)" stroke-width="1"/>`,
    `<circle cx="168" cy="28" r="2.5" fill="#1e293b"/>`,
    `<circle cx="712" cy="28" r="2.5" fill="#1e293b"/>`,
    `<text x="440" y="33" text-anchor="middle" fill="#0f172a" font-size="12" font-weight="900" letter-spacing="0.14em" font-family="system-ui, sans-serif" style="text-shadow: 0 1px 0 rgba(255,255,255,0.85);">BLOWOUT PREVENTER REMOTE CONTROL CONSOLE</text>`,

    // Center Dome Panel Light
    `<circle cx="440" cy="85" r="18" fill="url(#svg-chrome-bar)" stroke="#0f172a" stroke-width="2"/>`,
    `<circle cx="440" cy="85" r="13" fill="${accumulatorOk ? '#15803d' : '#991b1b'}" stroke="${accumulatorOk ? '#4ade80' : '#ef4444'}" stroke-width="1.5"/>`,
    `<circle cx="440" cy="85" r="6" fill="${accumulatorOk ? '#86efac' : '#fca5a5'}" opacity="0.85"/>`,
    `<text x="440" y="112" text-anchor="middle" fill="#0f172a" font-size="8" font-weight="900" style="text-shadow:0 1px 0 rgba(255,255,255,0.8)">PANEL LIGHT</text>`
  ];

  // 4 Top Analog Gauges (Image 4: Manifold, Accumulator, Regulated Annular, Air Supply)
  bits.push(bopGauge(130, 85, 34, accumulatorPsi, 5000, "ACCUMULATOR"));
  bits.push(bopGauge(310, 85, 34, Math.min(1500, accumulatorPsi), 3000, "MANIFOLD"));
  bits.push(bopGauge(570, 85, 34, Math.min(1000, accumulatorPsi), 3000, "ANNULAR REG"));
  bits.push(bopGauge(750, 85, 34, 120, 200, "AIR SUPPLY"));

  // Top Annunciator Tiles Matrix
  const annTiles = [
    { lbl: "SYSTEM OK", on: accumulatorOk, col: "#22c55e" },
    { lbl: "LOW ACCUM", on: !accumulatorOk, col: "#ef4444" },
    { lbl: "AIR SUPPLY", on: true, col: "#22c55e" },
    { lbl: "INTERLOCK", on: isEngaged, col: "#38bdf8" }
  ];
  annTiles.forEach((tile, i) => {
    const ax = 330 + i * 56;
    const ay = 125;
    bits.push(`<rect x="${ax}" y="${ay}" width="52" height="18" rx="2" fill="${tile.on ? tile.col : '#1e293b'}" stroke="#0f172a" opacity="${tile.on ? 1 : 0.4}"/>`);
    bits.push(`<text x="${ax + 26}" y="${ay + 12}" text-anchor="middle" fill="${tile.on ? '#000' : '#64748b'}" font-size="6.5" font-weight="900">${tile.lbl}</text>`);
  });

  // --- LEFT PANEL: Hydraulic Fluid Reservoir & Pumps (x = 30 to 230) ---
  bits.push(`<rect x="30" y="150" width="180" height="360" rx="4" fill="url(#svg-metal-plate)" stroke="#475569" stroke-width="2"/>`);
  bits.push(`<rect x="30" y="150" width="180" height="360" rx="4" fill="url(#svg-brushed-grain)"/>`);
  bits.push(`<rect x="32" y="152" width="176" height="356" rx="3" fill="none" stroke="rgba(255,255,255,0.7)" stroke-width="1"/>`);
  bits.push(`<rect x="40" y="160" width="160" height="22" rx="2" fill="#080c10" stroke="#334155"/>`);
  bits.push(`<text x="120" y="175" text-anchor="middle" fill="#f8fafc" font-size="9" font-weight="900" letter-spacing="0.06em">HYDRAULIC RESERVOIR</text>`);

  // Fluid level sight glass
  bits.push(`<rect x="50" y="195" width="28" height="135" rx="3" fill="#020617" stroke="#475569" stroke-width="1.5"/>`);
  const oilFrac = Math.max(0.2, Math.min(1.0, accumulatorPsi / 3000.0));
  const oilH = 125 * oilFrac;
  bits.push(`<rect x="53" y="${195 + 130 - oilH}" width="22" height="${oilH}" rx="2" fill="#38bdf8" opacity="0.85"/>`);
  for (let g = 0; g <= 5; g++) {
    const gy = 200 + g * 24;
    bits.push(`<line x1="78" y1="${gy}" x2="88" y2="${gy}" stroke="#cbd5e1" stroke-width="1.2"/>`);
    bits.push(`<text x="92" y="${gy + 3}" fill="#0f172a" font-size="7.5" font-weight="700" font-family="Consolas, monospace">${(5 - g) * 35} gal</text>`);
  }
  bits.push(`<text x="64" y="345" text-anchor="middle" fill="#0f172a" font-size="8" font-weight="900" style="text-shadow:0 1px 0 rgba(255,255,255,0.7)">OIL LEVEL</text>`);

  // Triplex Electric Pump
  bits.push(`<rect x="42" y="360" width="156" height="55" rx="3" fill="#080c10" stroke="#334155"/>`);
  bits.push(`<text x="50" y="376" fill="#cbd5e1" font-size="8.5" font-weight="700">ELECTRIC CHARGE PUMP</text>`);
  bits.push(`<circle cx="60" cy="396" r="6" fill="#22c55e" stroke="#0f172a"/>`);
  bits.push(`<text x="72" y="399" fill="#4ade80" font-size="8" font-weight="700">AUTO / RUNNING</text>`);

  // Air Backup Pump
  bits.push(`<rect x="42" y="425" width="156" height="55" rx="3" fill="#080c10" stroke="#334155"/>`);
  bits.push(`<text x="50" y="441" fill="#cbd5e1" font-size="8.5" font-weight="700">AIR BACKUP PUMP</text>`);
  bits.push(`<circle cx="60" cy="461" r="6" fill="#eab308" stroke="#0f172a"/>`);
  bits.push(`<text x="72" y="464" fill="#facc15" font-size="8" font-weight="700">STANDBY</text>`);

  // --- CENTER PANEL: Embossed Vertical Stack Conduit & Control Levers ---
  bits.push(`<rect x="230" y="150" width="420" height="360" rx="6" fill="url(#svg-metal-plate)" stroke="#475569" stroke-width="2"/>`);
  bits.push(`<rect x="230" y="150" width="420" height="360" rx="6" fill="url(#svg-brushed-grain)"/>`);
  bits.push(`<rect x="232" y="152" width="416" height="356" rx="5" fill="none" stroke="rgba(255,255,255,0.7)" stroke-width="1"/>`);

  // Master Interlock Status Header Bar
  bits.push(`<rect x="245" y="158" width="390" height="24" rx="2" fill="#080c10" stroke="#334155"/>`);
  bits.push(`<circle cx="260" cy="170" r="5" fill="${isEngaged ? '#22c55e' : '#eab308'}" stroke="#0f172a"/>`);
  bits.push(`<text x="272" y="174" fill="${isEngaged ? '#4ade80' : '#facc15'}" font-size="8.5" font-weight="800">${isEngaged ? 'INTERLOCK ARMED &bull; READY TO ACTUATE' : 'SAFETY INTERLOCK ACTIVE &bull; HOLD MASTER VALVE'}</text>`);

  // Embossed Vertical Stack Conduit Line
  bits.push(`<rect x="430" y="186" width="20" height="260" fill="#475569" stroke="#1e293b" stroke-width="1.5"/>`);

  // 1. Annular Preventer
  bits.push(renderAccumModule(345, 188, 190, 58, "annular", "Annular Preventer", valveState("annular")));
  // 2. Upper Pipe Rams
  bits.push(renderAccumModule(345, 252, 190, 58, "upper_rams", "Upper Pipe Rams", valveState("upper_rams")));
  // 3. Blind / Shear Rams (with red flip-up missile safety guard)
  bits.push(renderAccumModule(345, 316, 190, 58, "blind_rams", "Blind / Shear Rams", valveState("blind_rams"), true));
  // 4. Lower Pipe Rams
  bits.push(renderAccumModule(345, 380, 190, 58, "lower_rams", "Lower Pipe Rams", valveState("lower_rams")));

  // Mud Cross Wing Outlets at bottom
  bits.push(`<line x1="345" y1="465" x2="250" y2="465" stroke="#b8322c" stroke-width="8"/>`);
  bits.push(renderAccumModule(240, 442, 95, 48, "choke_line_valve", "CHOKE HCR", valveState("choke_line_valve")));

  bits.push(`<line x1="535" y1="465" x2="630" y2="465" stroke="#b8322c" stroke-width="8"/>`);
  bits.push(renderAccumModule(545, 442, 95, 48, "kill_line_valve", "KILL HCR", valveState("kill_line_valve")));

  // Wellhead Base at bottom center
  bits.push(`<rect x="410" y="450" width="60" height="22" rx="2" fill="#374151" stroke="#0f172a" stroke-width="1.5"/>`);
  bits.push(`<text x="440" y="464" text-anchor="middle" fill="#cbd5e1" font-size="8" font-weight="800">WELLHEAD</text>`);

  // --- RIGHT PANEL: Accumulator Bottle Rack (x = 670 to 860) ---
  bits.push(`<rect x="670" y="150" width="180" height="360" rx="4" fill="url(#svg-metal-plate)" stroke="#475569" stroke-width="2"/>`);
  bits.push(`<rect x="670" y="150" width="180" height="360" rx="4" fill="url(#svg-brushed-grain)"/>`);
  bits.push(`<rect x="672" y="152" width="176" height="356" rx="3" fill="none" stroke="rgba(255,255,255,0.7)" stroke-width="1"/>`);
  bits.push(`<rect x="680" y="160" width="160" height="22" rx="2" fill="#080c10" stroke="#334155"/>`);
  bits.push(`<text x="760" y="175" text-anchor="middle" fill="#f8fafc" font-size="9" font-weight="900" letter-spacing="0.06em">10-GAL ACCUMULATOR BANK</text>`);

  // Rack of seamless steel bottles (2 rows of 6 bottles)
  for (let r = 0; r < 2; r++) {
    for (let c = 0; c < 6; c++) {
      const bx = 688 + c * 25;
      const by = 195 + r * 105;
      bits.push(`<rect x="${bx}" y="${by}" width="18" height="82" rx="6" fill="#15803d" stroke="#14532d" stroke-width="1.5"/>`);
      bits.push(`<rect x="${bx + 4}" y="${by - 6}" width="10" height="6" rx="1" fill="#64748b" stroke="#0f172a"/>`);
      bits.push(`<line x1="${bx + 9}" y1="${by - 6}" x2="${bx + 9}" y2="${by - 12}" stroke="#0f172a" stroke-width="2"/>`);
      bits.push(`<circle cx="${bx + 9}" cy="${by + 16}" r="3" fill="#cbd5e1"/>`);
    }
    const railY = 195 + r * 105 - 12;
    bits.push(`<line x1="685" y1="${railY}" x2="835" y2="${railY}" stroke="#0f172a" stroke-width="4"/>`);
    bits.push(`<line x1="685" y1="${railY}" x2="835" y2="${railY}" stroke="#94a3b8" stroke-width="2"/>`);
  }

  // Bottle status summary
  bits.push(`<rect x="682" y="420" width="156" height="75" rx="3" fill="#0f172a" stroke="#334155"/>`);
  bits.push(`<text x="760" y="438" text-anchor="middle" fill="#cbd5e1" font-size="8.5" font-weight="700">NITROGEN PRECHARGE</text>`);
  bits.push(`<text x="760" y="456" text-anchor="middle" fill="#38bdf8" font-size="11" font-weight="800" font-family="Consolas, monospace">1,000 PSI N2</text>`);
  bits.push(`<text x="760" y="474" text-anchor="middle" fill="#94a3b8" font-size="8">CAPACITY: 120 GAL USABLE</text>`);
  bits.push(`<text x="760" y="488" text-anchor="middle" fill="${accumulatorOk ? '#4ade80' : '#f87171'}" font-size="8" font-weight="800">${accumulatorOk ? 'SYSTEM CHARGED' : 'LOW ACCUMULATOR ALARM'}</text>`);

  // Stamped Serial Placard at bottom
  bits.push(`<rect x="230" y="520" width="420" height="24" rx="2" fill="#242f3d" stroke="#475569"/>`);
  bits.push(`<text x="440" y="535" text-anchor="middle" fill="#cbd5e1" font-size="8.5" font-weight="700" letter-spacing="0.08em">BOP CONTROL PANEL &bull; RATING: 5,000 PSI</text>`);

  svg.innerHTML = bits.join("");

  // Wire up guarded safety cover click handler
  svg.querySelectorAll(".bopguard").forEach(g => {
    g.onclick = (e) => {
      e.stopPropagation();
      const gName = g.dataset.guard;
      bopGuardOpen[gName] = !bopGuardOpen[gName];
      if (typeof playGuardSnap === "function") playGuardSnap();
      drawBopPanel();
    };
  });

  // Wire up valve click handler (Two-Handed Interlock Enforced)
  svg.querySelectorAll(".bopsel").forEach(g => {
    g.onclick = () => {
      const vName = g.dataset.valve;
      toggleValve(vName);
    };
  });
}

function drawSubseaBop() {
  const svg = $("bop-panel"); if (!svg) return;
  // Subsea stack in elevation: rams meet across the bore when shut, draw back when open
  const elements = lineupCache.filter(v => v.is_bop);
  elements.forEach((v) => {
    const shut = v.state !== "open";
    const reach = shut ? 48 : 14;
  });
  const isEngaged = isBopInterlockEngaged();
  const bits = [
    // Heavy industrial brushed steel subsea NEMA enclosure
    `<rect width="880" height="560" rx="8" fill="url(#svg-metal-plate)" stroke="#475569" stroke-width="3"/>`,
    `<rect width="880" height="560" rx="8" fill="url(#svg-brushed-grain)"/>`,
    `<rect x="3" y="3" width="874" height="554" rx="7" fill="none" stroke="rgba(255,255,255,0.85)" stroke-width="1.5"/>`,
    `<rect x="6" y="6" width="868" height="548" rx="6" fill="#88939e" fill-opacity="0.12" stroke="#2d3748" stroke-width="2"/>`,

    // Corner Hex Socket-Cap Screws
    `<circle cx="20" cy="20" r="8" fill="url(#svg-chrome-bar)" stroke="#1e293b" stroke-width="1.5"/>`,
    `<polygon points="20,16 23.5,18 23.5,22 20,24 16.5,22 16.5,18" fill="#0f172a"/>`,
    `<circle cx="860" cy="20" r="8" fill="url(#svg-chrome-bar)" stroke="#1e293b" stroke-width="1.5"/>`,
    `<polygon points="860,16 863.5,18 863.5,22 860,24 856.5,22 856.5,18" fill="#0f172a"/>`,
    `<circle cx="20" cy="540" r="8" fill="url(#svg-chrome-bar)" stroke="#1e293b" stroke-width="1.5"/>`,
    `<polygon points="20,536 23.5,538 23.5,542 20,544 16.5,542 16.5,538" fill="#0f172a"/>`,
    `<circle cx="860" cy="540" r="8" fill="url(#svg-chrome-bar)" stroke="#1e293b" stroke-width="1.5"/>`,
    `<polygon points="860,536 863.5,538 863.5,542 860,544 856.5,542 856.5,538" fill="#0f172a"/>`,

    // Tubular Chrome Side Grab Rails
    `<rect x="12" y="110" width="12" height="340" rx="6" fill="url(#svg-chrome-bar)" stroke="#1e293b" stroke-width="1.5"/>`,
    `<rect x="9" y="110" width="18" height="16" rx="2" fill="#475569" stroke="#0f172a"/>`,
    `<rect x="9" y="434" width="18" height="16" rx="2" fill="#475569" stroke="#0f172a"/>`,
    `<rect x="856" y="110" width="12" height="340" rx="6" fill="url(#svg-chrome-bar)" stroke="#1e293b" stroke-width="1.5"/>`,
    `<rect x="853" y="110" width="18" height="16" rx="2" fill="#475569" stroke="#0f172a"/>`,
    `<rect x="853" y="434" width="18" height="16" rx="2" fill="#475569" stroke="#0f172a"/>`,

    // Stamped Stainless Placard at Top with Riveted Corners
    `<rect x="160" y="14" width="560" height="28" rx="3" fill="url(#svg-metal-plate)" stroke="#334155" stroke-width="2"/>`,
    `<rect x="160" y="14" width="560" height="28" rx="3" fill="url(#svg-brushed-grain)"/>`,
    `<rect x="161" y="15" width="558" height="26" rx="2" fill="none" stroke="rgba(255,255,255,0.7)" stroke-width="1"/>`,
    `<circle cx="168" cy="28" r="2.5" fill="#1e293b"/>`,
    `<circle cx="712" cy="28" r="2.5" fill="#1e293b"/>`,
    `<text x="440" y="33" text-anchor="middle" fill="#0f172a" font-size="12" font-weight="900" letter-spacing="0.14em" font-family="system-ui, sans-serif" style="text-shadow: 0 1px 0 rgba(255,255,255,0.85);">SUBSEA ELECTRO-HYDRAULIC MUX BOP CONTROL</text>`,

    // Center Dome Panel Light
    `<circle cx="440" cy="85" r="18" fill="url(#svg-chrome-bar)" stroke="#0f172a" stroke-width="2"/>`,
    `<circle cx="440" cy="85" r="13" fill="${accumulatorOk ? '#15803d' : '#991b1b'}" stroke="${accumulatorOk ? '#4ade80' : '#ef4444'}" stroke-width="1.5"/>`,
    `<circle cx="440" cy="85" r="6" fill="${accumulatorOk ? '#86efac' : '#fca5a5'}" opacity="0.85"/>`,
    `<text x="440" y="112" text-anchor="middle" fill="#0f172a" font-size="8" font-weight="900" style="text-shadow:0 1px 0 rgba(255,255,255,0.8)">PANEL LIGHT</text>`
  ];

  // 4 Top Analog Pressure Gauges (Image 3: Stack Accumulator, Manifold, Annular, LMRP Separation)
  bits.push(bopGauge(130, 85, 34, accumulatorPsi, 5000, "STACK ACCUM"));
  bits.push(bopGauge(310, 85, 34, Math.min(1500, accumulatorPsi), 3000, "MANIFOLD PSI"));
  bits.push(bopGauge(570, 85, 34, Math.min(1000, accumulatorPsi), 3000, "ANNULAR PSI"));
  bits.push(bopGauge(750, 85, 34, 1500, 3000, "LMRP SEPARATION"));

  // Top Annunciator Tiles Matrix
  const isBlue = activePod === "blue";
  const annTiles = [
    { lbl: "SYSTEM OK", on: accumulatorOk, col: "#22c55e" },
    { lbl: "BLUE POD", on: isBlue, col: "#38bdf8" },
    { lbl: "YEL POD", on: !isBlue, col: "#facc15" },
    { lbl: "INTERLOCK", on: isEngaged, col: "#4ade80" }
  ];
  annTiles.forEach((tile, i) => {
    const ax = 330 + i * 56;
    const ay = 125;
    bits.push(`<rect x="${ax}" y="${ay}" width="52" height="18" rx="2" fill="${tile.on ? tile.col : '#1e293b'}" stroke="#0f172a" opacity="${tile.on ? 1 : 0.4}"/>`);
    bits.push(`<text x="${ax + 26}" y="${ay + 12}" text-anchor="middle" fill="${tile.on ? '#000' : '#64748b'}" font-size="6.5" font-weight="900">${tile.lbl}</text>`);
  });

  // --- LEFT PANEL: Active Control Pod & Hydraulic Readbacks ---
  bits.push(`<rect x="30" y="150" width="180" height="360" rx="4" fill="url(#svg-metal-plate)" stroke="#475569" stroke-width="2"/>`);
  bits.push(`<rect x="30" y="150" width="180" height="360" rx="4" fill="url(#svg-brushed-grain)"/>`);
  bits.push(`<rect x="32" y="152" width="176" height="356" rx="3" fill="none" stroke="rgba(255,255,255,0.7)" stroke-width="1"/>`);
  bits.push(`<rect x="40" y="160" width="160" height="22" rx="2" fill="#080c10" stroke="#334155"/>`);
  bits.push(`<text x="120" y="175" text-anchor="middle" fill="#f8fafc" font-size="9" font-weight="900" letter-spacing="0.06em">POD SELECT</text>`);

  // Active Pod Selection Buttons
  bits.push(`<g id="btn-pod-blue" style="cursor:pointer">
    <rect x="42" y="188" width="74" height="38" rx="4" fill="${isBlue ? '#0369a1' : '#1e293b'}" stroke="${isBlue ? '#38bdf8' : '#334155'}" stroke-width="${isBlue ? 2.5 : 1}"/>
    <circle cx="56" cy="207" r="5" fill="${isBlue ? '#38bdf8' : '#475569'}"/>
    <text x="68" y="205" fill="#fff" font-size="8.5" font-weight="800">BLUE</text>
    <text x="68" y="215" fill="${isBlue ? '#bae6fd' : '#94a3b8'}" font-size="7">${isBlue ? 'ACTIVE' : 'STANDBY'}</text>
  </g>`);

  bits.push(`<g id="btn-pod-yellow" style="cursor:pointer">
    <rect x="124" y="188" width="74" height="38" rx="4" fill="${!isBlue ? '#854d0e' : '#1e293b'}" stroke="${!isBlue ? '#facc15' : '#334155'}" stroke-width="${!isBlue ? 2.5 : 1}"/>
    <circle cx="138" cy="207" r="5" fill="${!isBlue ? '#facc15' : '#475569'}"/>
    <text x="150" y="205" fill="#fff" font-size="8.5" font-weight="800">YELLOW</text>
    <text x="150" y="215" fill="${!isBlue ? '#fef08a' : '#94a3b8'}" font-size="7">${!isBlue ? 'ACTIVE' : 'STANDBY'}</text>
  </g>`);

  // Readback pressures box
  bits.push(`<rect x="40" y="238" width="160" height="150" rx="4" fill="#080c10" stroke="#334155"/>`);
  bits.push(`<text x="120" y="254" text-anchor="middle" fill="#38bdf8" font-size="8.5" font-weight="800">MUX TELEMETRY</text>`);
  const rbs = [
    ["Surface Accum", accumulatorPsi, "psi"],
    ["Reg Annular", Math.min(1000, accumulatorPsi), "psi"],
    ["Reg Manifold", Math.min(1500, accumulatorPsi), "psi"],
    ["Pilot Supply", 3000, "psi"],
    ["Subsea Bottles", 4500, "psi"]
  ];
  rbs.forEach(([name, val, u], i) => {
    const ry = 274 + i * 22;
    bits.push(`<text x="48" y="${ry}" fill="#94a3b8" font-size="7.5">${name}</text>`);
    bits.push(`<text x="190" y="${ry}" text-anchor="end" fill="#38f87b" font-size="8.5" font-weight="700" font-family="Consolas, monospace">${Math.round(val)} ${u}</text>`);
  });

  // Emergency Disconnect Station on Left
  const edsGuardUp = Boolean(bopGuardOpen.eds);
  bits.push(`<rect x="40" y="398" width="160" height="95" rx="4" fill="#141a22" stroke="#450a0a" stroke-width="1.5"/>`);
  bits.push(`<text x="120" y="414" text-anchor="middle" fill="#fca5a5" font-size="8" font-weight="800">EMERGENCY DISCONNECT (EDS)</text>`);

  if (!edsGuardUp) {
    bits.push(`<g class="bopguard" data-guard="eds" style="cursor:pointer">
      <rect x="52" y="424" width="136" height="34" rx="3" fill="#b91c1c" stroke="#7f1d1d" stroke-width="2"/>
      <text x="120" y="445" text-anchor="middle" fill="#fff" font-size="8" font-weight="900" letter-spacing="0.05em">LIFT EDS GUARD</text>
    </g>`);
  } else {
    bits.push(`<g class="bopguard" data-guard="eds" style="cursor:pointer">
      <rect x="52" y="418" width="136" height="14" rx="2" fill="#7f1d1d" stroke="#ef4444" stroke-width="1"/>
      <text x="120" y="428" text-anchor="middle" fill="#fca5a5" font-size="6.5" font-weight="800">GUARD UP ▾</text>
    </g>`);
    bits.push(`<g class="bopsel" data-valve="lmrp_conn" style="cursor:pointer">
      <rect x="52" y="436" width="136" height="26" rx="3" fill="#dc2626" stroke="#fca5a5" stroke-width="2"/>
      <text x="120" y="453" text-anchor="middle" fill="#fff" font-size="9" font-weight="900">DISCONNECT LMRP</text>
    </g>`);
  }
  bits.push(`<text x="120" y="482" text-anchor="middle" fill="#94a3b8" font-size="7">REQUIRES TWO-HAND INTERLOCK</text>`);

  // --- CENTER PANEL: Subsea Stack Elevation Synoptic ---
  const CX = 440, SW = 150;
  bits.push(`<rect x="230" y="150" width="420" height="360" rx="6" fill="url(#svg-metal-plate)" stroke="#475569" stroke-width="2"/>`);
  bits.push(`<rect x="230" y="150" width="420" height="360" rx="6" fill="url(#svg-brushed-grain)"/>`);
  bits.push(`<rect x="232" y="152" width="416" height="356" rx="5" fill="none" stroke="rgba(255,255,255,0.7)" stroke-width="1"/>`);

  // Riser Adapter & Flex Joint
  bits.push(`<rect x="${CX - 15}" y="156" width="30" height="14" fill="#475569" stroke="#1e293b"/>`);
  bits.push(`<circle cx="${CX}" cy="176" r="12" fill="#334155" stroke="#64748b" stroke-width="2"/>`);
  bits.push(`<text x="${CX}" y="179" text-anchor="middle" fill="#cbd5e1" font-size="6.5" font-weight="700">FLEX JOINT</text>`);

  // LMRP Package Header
  bits.push(`<rect x="${CX - SW/2}" y="192" width="${SW}" height="12" rx="2" fill="#ca8a04" stroke="#713f12"/>`);
  bits.push(`<text x="${CX}" y="201" text-anchor="middle" fill="#000" font-size="7" font-weight="800">LOWER MARINE RISER PACKAGE (LMRP)</text>`);

  // Subsea elements list in elevation:
  const subseaStack = [
    { name: "annular", label: "Upper Annular Preventer", y: 208, h: 32, isAnnular: true },
    { name: "lmrp_conn", label: "LMRP Hydraulic Collet Connector", y: 244, h: 22, isConn: true },
    { name: "lower_annular", label: "Lower Annular (Stripping)", y: 270, h: 32, isAnnular: true },
    { name: "blind_rams", label: "Blind / Shear Rams", y: 306, h: 34, isShear: true },
    { name: "upper_rams", label: "Upper Variable Bore Rams (VBR)", y: 344, h: 32, isRam: true },
    { name: "lower_rams", label: "Lower Pipe / Test Rams", y: 380, h: 32, isRam: true },
    { name: "wh_conn", label: "Wellhead Collet Connector (18-3/4\" 15K)", y: 416, h: 24, isConn: true }
  ];

  subseaStack.forEach(el => {
    const isRealValve = lineupCache.some(v => v.name === el.name);
    const open = isRealValve ? valveState(el.name) : true;
    const isShut = !open;
    const guardUp = Boolean(bopGuardOpen[el.name]);

    if (el.isAnnular) {
      bits.push(`<path d="M ${CX - SW/2 + 10} ${el.y + el.h} A ${SW/2 - 10} 20 0 0 1 ${CX + SW/2 - 10} ${el.y + el.h} Z"
        fill="#eab308" stroke="#713f12" stroke-width="2"/>`);
      bits.push(`<circle cx="${CX}" cy="${el.y + 16}" r="${isShut ? 10 : 6}" fill="${isShut ? '#dc2626' : '#0284c7'}" stroke="#0f172a"/>`);
    } else if (el.isConn) {
      bits.push(`<rect x="${CX - SW/2 + 14}" y="${el.y}" width="${SW - 28}" height="${el.h}" rx="3" fill="#475569" stroke="#1e293b" stroke-width="2"/>`);
      bits.push(`<circle cx="${CX - 40}" cy="${el.y + el.h/2}" r="3.5" fill="#22c55e"/>`);
      bits.push(`<circle cx="${CX + 40}" cy="${el.y + el.h/2}" r="3.5" fill="#22c55e"/>`);
    } else {
      bits.push(`<rect x="${CX - SW/2}" y="${el.y}" width="${SW}" height="${el.h}" rx="3" fill="#eab308" stroke="#713f12" stroke-width="1.8"/>`);
      bits.push(`<rect x="${CX - SW/2 - 20}" y="${el.y + 5}" width="22" height="${el.h - 10}" rx="2" fill="#ca8a04" stroke="#713f12"/>`);
      bits.push(`<rect x="${CX + SW/2 - 2}" y="${el.y + 5}" width="22" height="${el.h - 10}" rx="2" fill="#ca8a04" stroke="#713f12"/>`);
      const reach = isShut ? SW/2 - 14 : 12;
      bits.push(`<rect x="${CX - SW/2 + 6}" y="${el.y + 6}" width="${reach}" height="${el.h - 12}" fill="${isShut ? '#dc2626' : '#0284c7'}"/>`);
      bits.push(`<rect x="${CX + SW/2 - 6 - reach}" y="${el.y + 6}" width="${reach}" height="${el.h - 12}" fill="${isShut ? '#dc2626' : '#0284c7'}"/>`);
    }

    bits.push(`<text x="${CX}" y="${el.y + el.h/2 + 3}" text-anchor="middle" fill="#000" font-size="7.5" font-weight="800">${el.label}</text>`);

    if (isRealValve) {
      if (el.isShear && !guardUp) {
        // Red safety guard cover over button
        bits.push(`<g class="bopguard" data-guard="${el.name}" style="cursor:pointer">
          <rect x="${CX + SW/2 + 25}" y="${el.y + 3}" width="60" height="24" rx="3" fill="#b91c1c" stroke="#7f1d1d" stroke-width="1.5"/>
          <text x="${CX + SW/2 + 55}" y="${el.y + 17}" text-anchor="middle" fill="#fff" font-size="7" font-weight="900">GUARD</text>
        </g>`);
      } else {
        if (el.isShear && guardUp) {
          bits.push(`<g class="bopguard" data-guard="${el.name}" style="cursor:pointer">
            <rect x="${CX + SW/2 + 25}" y="${el.y - 12}" width="60" height="12" rx="2" fill="#7f1d1d" stroke="#ef4444" stroke-width="1"/>
            <text x="${CX + SW/2 + 55}" y="${el.y - 3}" text-anchor="middle" fill="#fca5a5" font-size="6" font-weight="800">GUARD UP</text>
          </g>`);
        }
        bits.push(`<g class="bopsel" data-valve="${el.name}" style="cursor:pointer">
          <rect x="${CX + SW/2 + 25}" y="${el.y + 3}" width="60" height="24" rx="3" fill="${isShut ? '#dc2626' : '#0284c7'}" stroke="#38bdf8"/>
          <text x="${CX + SW/2 + 55}" y="${el.y + 18}" text-anchor="middle" fill="#fff" font-size="8" font-weight="800">${isShut ? 'CLOSED' : 'OPEN'}</text>
        </g>`);
      }
    }
  });

  // Mudline Seabed at bottom
  bits.push(`<rect x="230" y="446" width="420" height="60" fill="#261b0f"/>`);
  bits.push(`<line x1="230" y1="446" x2="650" y2="446" stroke="#ca8a04" stroke-width="2"/>`);
  bits.push(`<text x="245" y="460" fill="#eab308" font-size="8" font-weight="700">MUDLINE SEABED (DEPTH: 5,280 FT)</text>`);

  // --- RIGHT PANEL: Telemetry & Position Legend ---
  bits.push(`<rect x="670" y="150" width="180" height="360" rx="4" fill="url(#svg-metal-plate)" stroke="#475569" stroke-width="2"/>`);
  bits.push(`<rect x="670" y="150" width="180" height="360" rx="4" fill="url(#svg-brushed-grain)"/>`);
  bits.push(`<rect x="672" y="152" width="176" height="356" rx="3" fill="none" stroke="rgba(255,255,255,0.7)" stroke-width="1"/>`);
  bits.push(`<rect x="680" y="160" width="160" height="22" rx="2" fill="#080c10" stroke="#334155"/>`);
  bits.push(`<text x="760" y="175" text-anchor="middle" fill="#f8fafc" font-size="9" font-weight="900" letter-spacing="0.06em">SUBSEA TELEMETRY</text>`);

  bits.push(`<rect x="680" y="188" width="160" height="84" rx="3" fill="#080c10" stroke="#334155"/>`);
  bits.push(`<text x="690" y="204" fill="#38bdf8" font-size="8" font-weight="800">PT-1 (WELLHEAD MUDLINE)</text>`);
  bits.push(`<text x="690" y="220" fill="#94a3b8" font-size="7.5">Pressure: <tspan fill="#38f87b" font-weight="700" font-family="Consolas">${Math.round(chokePsi)} psi</tspan></text>`);
  bits.push(`<text x="690" y="236" fill="#94a3b8" font-size="7.5">Temperature: <tspan fill="#cbd5e1" font-weight="700">104 °F</tspan></text>`);
  bits.push(`<text x="690" y="256" fill="#38bdf8" font-size="8" font-weight="800">PT-2 (SUBSEA CHOKE)</text>`);

  // Pod function verification
  bits.push(`<rect x="680" y="280" width="160" height="120" rx="3" fill="#080c10" stroke="#334155"/>`);
  bits.push(`<text x="760" y="296" text-anchor="middle" fill="#cbd5e1" font-size="8" font-weight="800">FUNCTION STATUS</text>`);
  const vrf = [
    ["Regulator Pilots", "1,500 psi", true],
    ["Main Accumulators", `${Math.round(accumulatorPsi)} psi`, accumulatorOk],
    ["Solvent Flush", "STANDBY", true],
    ["LMRP Connector", "LATCHED", true],
    ["Wellhead Connector", "LATCHED", true]
  ];
  vrf.forEach(([lbl, st, ok], i) => {
    const vy = 314 + i * 18;
    bits.push(`<circle cx="690" cy="${vy}" r="3.5" fill="${ok ? '#22c55e' : '#ef4444'}"/>`);
    bits.push(`<text x="698" y="${vy + 3}" fill="#94a3b8" font-size="7">${lbl}</text>`);
    bits.push(`<text x="830" y="${vy + 3}" text-anchor="end" fill="#cbd5e1" font-size="7" font-weight="700">${st}</text>`);
  });

  // Stamped Serial Placard at bottom
  bits.push(`<rect x="230" y="520" width="420" height="26" rx="2" fill="url(#svg-metal-plate)" stroke="#475569" stroke-width="1.5"/>`);
  bits.push(`<rect x="230" y="520" width="420" height="26" rx="2" fill="url(#svg-brushed-grain)"/>`);
  bits.push(`<circle cx="238" cy="533" r="2.5" fill="#1e293b"/>`);
  bits.push(`<circle cx="642" cy="533" r="2.5" fill="#1e293b"/>`);
  bits.push(`<text x="440" y="537" text-anchor="middle" fill="#0f172a" font-size="9" font-weight="900" letter-spacing="0.1em" style="text-shadow:0 1px 0 rgba(255,255,255,0.85)">SUBSEA ELECTRO-HYDRAULIC MUX PANEL</text>`);

  svg.innerHTML = bits.join("");

  // Event handlers
  svg.querySelectorAll(".bopguard").forEach(g => {
    g.onclick = (e) => {
      e.stopPropagation();
      const gName = g.dataset.guard;
      bopGuardOpen[gName] = !bopGuardOpen[gName];
      if (typeof playGuardSnap === "function") playGuardSnap();
      drawBopPanel();
    };
  });

  svg.querySelectorAll(".bopsel").forEach(g => {
    g.onclick = () => {
      const vName = g.dataset.valve;
      toggleValve(vName);
    };
  });

  if ($("btn-pod-blue")) {
    $("btn-pod-blue").onclick = () => { activePod = "blue"; drawBopPanel(); };
  }
  if ($("btn-pod-yellow")) {
    $("btn-pod-yellow").onclick = () => { activePod = "yellow"; drawBopPanel(); };
  }
}
