
/* ------------------------------ schematic ------------------------------ */
const FLUID_COLOUR = {
  "influx": "#f59e0b",
  "gas cap": "#f59e0b",
  "kill mud": "#10b981",
  "mud behind influx": "#0284c7",
  "original mud": "#2563eb",
  "mud": "#2563eb",
};

let localForceRevealDownhole = false;

async function toggleDownholeReveal() {
  if (!sessionId) return;
  try {
    const res = await api(`/api/sessions/${sessionId}/toggle-downhole`, { method: "POST" });
    if (res && res.schematic) {
      schematicCache = res.schematic;
      localForceRevealDownhole = !!res.force_reveal_downhole;
      drawSchematic();
    }
  } catch (e) {
    localForceRevealDownhole = !localForceRevealDownhole;
    drawSchematic();
  }
}

function drawSchematic() {
  const s = schematicCache; const svg = $("schematic");
  if (!s || !svg) return;

  const isTruthVisible = !!(s.visible || localForceRevealDownhole || s.force_reveal_downhole);

  // Update Telemetry Header & Reveal Button State
  const telBadge = $("sch-telemetry-badge");
  const revBtn = $("btn-sch-toggle-reveal");
  if (telBadge) {
    if (isTruthVisible) {
      telBadge.textContent = "👁️ INFLUX REVEALED (TRAINING MODE)";
      telBadge.className = "badge alert";
      telBadge.style.background = "#78350f";
      telBadge.style.color = "#fef08a";
      telBadge.style.border = "1px solid #f59e0b";
    } else {
      telBadge.textContent = "🔒 REAL-RIG BLIND TELEMETRY";
      telBadge.className = "badge info";
      telBadge.style.background = "#0f172a";
      telBadge.style.color = "#38bdf8";
      telBadge.style.border = "1px solid #334155";
    }
  }
  if (revBtn) {
    revBtn.innerHTML = isTruthVisible ? "🔒 Switch to Rig Blind Mode" : "👁️ Reveal Influx (Training Mode)";
    revBtn.style.color = isTruthVisible ? "#facc15" : "#38bdf8";
    revBtn.onclick = toggleDownholeReveal;
  }

  const TOP = 48, BOT = 760;
  const LEFT = 225, RIGHT = 535, midX = 380;
  const D = Math.max(1000, s.hole_md_ft || 10000);
  const bitMd = Math.min(D, Math.max(0, s.bit_md_ft || D));
  const shoeMd = s.shoe_md_ft || Math.round(D * 0.7);

  const y = md => TOP + (BOT - TOP) * Math.min(1, Math.max(0, md / D));
  const bitY = y(bitMd);
  const shoeY = y(shoeMd);

  const bits = [];

  // SVG Texture definitions, gradients, and lithology patterns
  bits.push(`<defs>
    <linearGradient id="gasGrad" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#fef08a"/>
      <stop offset="25%" stop-color="#fbbf24"/>
      <stop offset="70%" stop-color="#f59e0b"/>
      <stop offset="100%" stop-color="#b45309"/>
    </linearGradient>
    <radialGradient id="gasGlow" cx="50%" cy="30%" r="70%">
      <stop offset="0%" stop-color="#fef08a" stop-opacity="0.9"/>
      <stop offset="40%" stop-color="#f59e0b" stop-opacity="0.5"/>
      <stop offset="100%" stop-color="#d97706" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="drillpipeGrad" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#94a3b8"/>
      <stop offset="35%" stop-color="#f8fafc"/>
      <stop offset="65%" stop-color="#e2e8f0"/>
      <stop offset="100%" stop-color="#64748b"/>
    </linearGradient>
    <linearGradient id="collarGrad" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#1e293b"/>
      <stop offset="40%" stop-color="#475569"/>
      <stop offset="70%" stop-color="#334155"/>
      <stop offset="100%" stop-color="#0f172a"/>
    </linearGradient>
    <linearGradient id="casingGrad" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#475569"/>
      <stop offset="30%" stop-color="#94a3b8"/>
      <stop offset="70%" stop-color="#cbd5e1"/>
      <stop offset="100%" stop-color="#334155"/>
    </linearGradient>
    <linearGradient id="activeMudGrad" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#1e3a8a"/>
      <stop offset="50%" stop-color="#2563eb"/>
      <stop offset="100%" stop-color="#1d4ed8"/>
    </linearGradient>
    <linearGradient id="killMudGrad" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#047857"/>
      <stop offset="50%" stop-color="#10b981"/>
      <stop offset="100%" stop-color="#059669"/>
    </linearGradient>
    <pattern id="pat-sand" width="16" height="16" patternUnits="userSpaceOnUse">
      <circle cx="3" cy="3" r="1.2" fill="#d97706" opacity="0.45"/>
      <circle cx="11" cy="9" r="1.2" fill="#d97706" opacity="0.4"/>
      <circle cx="7" cy="14" r="0.9" fill="#f59e0b" opacity="0.45"/>
    </pattern>
    <pattern id="pat-shale" width="20" height="10" patternUnits="userSpaceOnUse">
      <line x1="0" y1="3" x2="14" y2="3" stroke="#38bdf8" stroke-width="1.0" opacity="0.35"/>
      <line x1="8" y1="8" x2="20" y2="8" stroke="#38bdf8" stroke-width="1.0" opacity="0.35"/>
    </pattern>
    <pattern id="pat-chalk" width="14" height="14" patternUnits="userSpaceOnUse">
      <line x1="0" y1="0" x2="14" y2="14" stroke="#94a3b8" stroke-width="0.9" opacity="0.3"/>
      <line x1="0" y1="14" x2="14" y2="0" stroke="#94a3b8" stroke-width="0.9" opacity="0.2"/>
    </pattern>
    <pattern id="pat-res" width="16" height="16" patternUnits="userSpaceOnUse">
      <circle cx="4" cy="4" r="1.5" fill="#fbbf24" opacity="0.55"/>
      <circle cx="12" cy="11" r="1.5" fill="#fbbf24" opacity="0.55"/>
      <circle cx="6" cy="14" r="1.1" fill="#f59e0b" opacity="0.5"/>
    </pattern>
    <pattern id="pat-cement" width="10" height="10" patternUnits="userSpaceOnUse">
      <circle cx="2" cy="3" r="0.8" fill="#cbd5e1" opacity="0.6"/>
      <circle cx="7" cy="8" r="0.8" fill="#94a3b8" opacity="0.5"/>
    </pattern>
  </defs>`);

  // Obsidian Deep CAD Screen Background
  bits.push(`<rect x="0" y="0" width="760" height="820" fill="#070b10"/>`);

  // Subtle CAD Coordinate Grid
  for (let gy = 40; gy <= 800; gy += 40) {
    bits.push(`<line x1="0" y1="${gy}" x2="760" y2="${gy}" stroke="#0f172a" stroke-width="1"/>`);
  }

  // 1. Left Margin Depth Ruler & High-Visibility Graduations (x=10 to 76)
  bits.push(`<rect x="10" y="${TOP}" width="66" height="${BOT - TOP}" rx="4" fill="#0b111a" stroke="#1e293b" stroke-width="1.5"/>`);
  bits.push(`<text x="43" y="${TOP - 12}" text-anchor="middle" fill="#94a3b8" font-size="9" font-weight="800" font-family="Consolas, monospace">DEPTH MD</text>`);

  const stepMd = D > 15000 ? 2000 : 1000;
  for (let mdVal = 0; mdVal <= D; mdVal += stepMd) {
    const depthY = y(mdVal);
    bits.push(`<line x1="60" y1="${depthY}" x2="76" y2="${depthY}" stroke="#475569" stroke-width="1.5"/>`);
    bits.push(`<text x="54" y="${depthY + 4}" text-anchor="end" fill="#f8fafc" font-size="11" font-weight="700" font-family="Consolas, monospace">${mdVal.toLocaleString()}'</text>`);
  }
  for (let mdVal = stepMd / 2; mdVal < D; mdVal += stepMd) {
    const depthY = y(mdVal);
    bits.push(`<line x1="68" y1="${depthY}" x2="76" y2="${depthY}" stroke="#334155" stroke-width="1"/>`);
  }

  // 2. Geological Lithology Rock Strata (Left: x=82..218, Right: x=542..595)
  const strata = [
    [TOP, y(D * 0.25), "#451a03", "pat-sand", "TERTIARY SAND", "0.433 psi/ft", "#fbbf24"],
    [y(D * 0.25), y(D * 0.55), "#0f172a", "pat-shale", "MARINE SHALE", "0.465 psi/ft", "#38bdf8"],
    [y(D * 0.55), y(D * 0.82), "#1e293b", "pat-chalk", "TIGHT CARBONATE", "0.480 psi/ft", "#cbd5e1"],
    [y(D * 0.82), BOT, "#451a03", "pat-res", "RESERVOIR PAY", "0.520 psi/ft", "#f59e0b"]
  ];
  strata.forEach(([y1, y2, col, pat, txt, grad, txtCol]) => {
    const h = Math.max(1, y2 - y1);
    // Base solid background
    bits.push(`<rect x="82" y="${y1}" width="136" height="${h}" fill="${col}"/>`);
    bits.push(`<rect x="542" y="${y1}" width="53" height="${h}" fill="${col}"/>`);
    // Lithology texture pattern overlay
    bits.push(`<rect x="82" y="${y1}" width="136" height="${h}" fill="url(#${pat})"/>`);
    bits.push(`<rect x="542" y="${y1}" width="53" height="${h}" fill="url(#${pat})"/>`);
    // Stratigraphic layer boundaries
    bits.push(`<line x1="82" y1="${y2}" x2="218" y2="${y2}" stroke="#334155" stroke-width="1" stroke-dasharray="4,3"/>`);
    bits.push(`<line x1="542" y1="${y2}" x2="595" y2="${y2}" stroke="#334155" stroke-width="1" stroke-dasharray="4,3"/>`);

    // Lithology callout placard
    if (h > 28) {
      const midY = (y1 + y2) / 2;
      bits.push(`<rect x="86" y="${midY - 11}" width="128" height="22" rx="3" fill="rgba(15,23,42,0.85)" stroke="#334155" stroke-width="0.8"/>`);
      bits.push(`<text x="150" y="${midY - 1}" text-anchor="middle" fill="${txtCol}" font-size="8.5" font-weight="800" font-family="system-ui, sans-serif" letter-spacing="0.05em">${txt}</text>`);
      bits.push(`<text x="150" y="${midY + 8}" text-anchor="middle" fill="#94a3b8" font-size="7.5" font-weight="600" font-family="Consolas, monospace">${grad}</text>`);
    }
  });

  // 3. Surface Wellhead & BOP Stack Silhouettes (Top)
  bits.push(`<g id="surface-wellhead">`);
  // Top casing head housing
  bits.push(`<rect x="${midX - 70}" y="12" width="140" height="14" rx="2" fill="#64748b" stroke="#0f172a" stroke-width="1.5"/>`);
  bits.push(`<rect x="${midX - 55}" y="26" width="110" height="20" rx="3" fill="#334155" stroke="#0f172a" stroke-width="1.5"/>`);
  // Mud flowline to pits (Right)
  bits.push(`<line x1="${midX + 55}" y1="36" x2="${midX + 110}" y2="36" stroke="#3b82f6" stroke-width="6" stroke-linecap="round"/>`);
  bits.push(`<text x="${midX + 115}" y="39" fill="#60a5fa" font-size="8.5" font-weight="700">FLOWLINE</text>`);
  // Choke line to manifold (Left)
  bits.push(`<line x1="${midX - 55}" y1="40" x2="${midX - 110}" y2="40" stroke="#ef4444" stroke-width="6" stroke-linecap="round"/>`);
  bits.push(`<text x="${midX - 115}" y="43" text-anchor="end" fill="#f87171" font-size="8.5" font-weight="700">CHOKE LINE</text>`);
  bits.push(`<text x="${midX}" y="22" text-anchor="middle" fill="#f8fafc" font-size="9" font-weight="800" letter-spacing="0.06em">SURFACE BOP / WELLHEAD</text>`);
  bits.push(`</g>`);

  // 4. Open Hole & Casing Boundaries (Wellbore width 256px from 252 to 508)
  // Wellbore cavity background
  bits.push(`<rect x="252" y="${TOP}" width="256" height="${BOT - TOP}" fill="#0b0f15"/>`);

  // Open Hole Gauge lines below casing shoe
  bits.push(`<line x1="250" y1="${shoeY}" x2="250" y2="${BOT}" stroke="#f59e0b" stroke-width="2.5" stroke-dasharray="8,4"/>`);
  bits.push(`<line x1="510" y1="${shoeY}" x2="510" y2="${BOT}" stroke="#f59e0b" stroke-width="2.5" stroke-dasharray="8,4"/>`);
  bits.push(`<line x1="250" y1="${BOT}" x2="510" y2="${BOT}" stroke="#f59e0b" stroke-width="2.5"/>`);

  // Casing String & Cement Sheath down to Casing Shoe
  if (shoeY > TOP) {
    const cHeight = shoeY - TOP;
    // Cement sheath behind casing
    bits.push(`<rect x="238" y="${TOP}" width="14" height="${cHeight}" fill="url(#pat-cement)"/>`);
    bits.push(`<rect x="508" y="${TOP}" width="14" height="${cHeight}" fill="url(#pat-cement)"/>`);
    // Steel Casing Walls (9-5/8" casing)
    bits.push(`<rect x="252" y="${TOP}" width="10" height="${cHeight}" fill="url(#casingGrad)" stroke="#0f172a" stroke-width="1"/>`);
    bits.push(`<rect x="498" y="${TOP}" width="10" height="${cHeight}" fill="url(#casingGrad)" stroke="#0f172a" stroke-width="1"/>`);
    // Casing Shoe Guide Teeth Bevels at shoeMd
    bits.push(`<polygon points="252,${shoeY} 262,${shoeY} 252,${shoeY + 12}" fill="#e2e8f0" stroke="#0f172a" stroke-width="1.2"/>`);
    bits.push(`<polygon points="508,${shoeY} 498,${shoeY} 508,${shoeY + 12}" fill="#e2e8f0" stroke="#0f172a" stroke-width="1.2"/>`);
  }

  // 5. Annulus Multiphase Fluid Column (Width: 262 to 498 = 236px across wellbore)
  const annLeft = 262, annRight = 498, annWidth = 236;

  if (isTruthVisible && s.annulus_zones && s.annulus_zones.length > 0) {
    // Render actual dynamic stratified zones
    s.annulus_zones.forEach(z => {
      const zTop = y(z.top_md_ft), zBot = y(z.bottom_md_ft);
      const isGas = (z.label || "").includes("influx") || (z.label || "").includes("gas");
      const isKill = (z.label || "").includes("kill");
      const zH = Math.max(2, zBot - zTop);

      if (isGas) {
        // High-contrast luminous Taylor Gas Bubble
        bits.push(`<g class="taylor-gas-bubble">`);
        bits.push(`<rect x="${annLeft - 2}" y="${zTop}" width="${annWidth + 4}" height="${zH}" rx="6" fill="url(#gasGlow)" opacity="0.65"/>`);
        // Curved aerodynamic Taylor bubble nose at top
        bits.push(`<path d="M ${annLeft} ${zTop + 14} Q ${midX} ${zTop - 12} ${annRight} ${zTop + 14} Z" fill="url(#gasGrad)" stroke="#d97706" stroke-width="1"/>`);
        // Bubble main body
        bits.push(`<rect x="${annLeft}" y="${zTop + 14}" width="${annWidth}" height="${Math.max(2, zH - 14)}" fill="url(#gasGrad)" stroke="#d97706" stroke-width="0.8"/>`);
        // Rising aerated micro-bubbles
        for (let b = 0; b < 6; b++) {
          const bx = annLeft + 25 + (b * 32) % (annWidth - 50);
          const by = zTop + 16 + (b * 22) % Math.max(10, zH - 24);
          bits.push(`<circle cx="${bx}" cy="${by}" r="${2.5 + (b % 2.5)}" fill="#ffffff" opacity="0.9"/>`);
        }
        bits.push(`</g>`);
      } else if (isKill) {
        bits.push(`<rect x="${annLeft}" y="${zTop}" width="${annWidth}" height="${zH}" fill="url(#killMudGrad)"/>`);
        bits.push(`<line x1="${annLeft}" y1="${zBot}" x2="${annRight}" y2="${zBot}" stroke="#064e3b" stroke-width="1.5"/>`);
      } else {
        bits.push(`<rect x="${annLeft}" y="${zTop}" width="${annWidth}" height="${zH}" fill="url(#activeMudGrad)"/>`);
        bits.push(`<line x1="${annLeft}" y1="${zBot}" x2="${annRight}" y2="${zBot}" stroke="#0f172a" stroke-width="1.2" opacity="0.6"/>`);
      }
    });
  } else {
    // Blind Rig Telemetry Mode: Annulus filled with active circulating mud
    bits.push(`<rect x="${annLeft}" y="${TOP}" width="${annWidth}" height="${BOT - TOP}" fill="url(#activeMudGrad)"/>`);

    // Upward micro-flow arrows in annulus showing normal circulation
    for (let ay = TOP + 60; ay < BOT - 30; ay += 90) {
      bits.push(`<polygon points="${annLeft + 28},${ay} ${annLeft + 36},${ay - 8} ${annLeft + 44},${ay}" fill="#93c5fd" opacity="0.4"/>`);
      bits.push(`<polygon points="${annRight - 44},${ay} ${annRight - 36},${ay - 8} ${annRight - 28},${ay}" fill="#93c5fd" opacity="0.4"/>`);
    }

    // High-visibility Rig Telemetry Caution Banner
    bits.push(`<g id="rig-telemetry-banner">`);
    bits.push(`<rect x="${midX - 130}" y="62" width="260" height="42" rx="4" fill="rgba(15,23,42,0.92)" stroke="#f59e0b" stroke-width="1.5"/>`);
    bits.push(`<text x="${midX}" y="79" text-anchor="middle" fill="#fbbf24" font-size="11" font-weight="800" font-family="system-ui, sans-serif">🔒 REAL-RIG TELEMETRY ACTIVE</text>`);
    bits.push(`<text x="${midX}" y="94" text-anchor="middle" fill="#94a3b8" font-size="8.5" font-family="system-ui, sans-serif">Downhole kick concealed until shut-in or revealed</text>`);
    bits.push(`</g>`);
  }

  // 6. Drill String down center (x=midX, layered over annulus)
  const pipeW = 32, halfPipe = pipeW / 2;
  const boreW = 16, halfBore = boreW / 2;

  // Outer Pipe Body (Satin chrome-steel finish)
  bits.push(`<rect x="${midX - halfPipe}" y="${TOP}" width="${pipeW}" height="${bitY - TOP}" fill="url(#drillpipeGrad)" stroke="#0f172a" stroke-width="1.2"/>`);

  // Hollow Inner Bore (Internal circulating mud stream pumped down string)
  bits.push(`<rect x="${midX - halfBore}" y="${TOP}" width="${boreW}" height="${bitY - TOP - 12}" fill="#1d4ed8"/>`);

  // Downward mud circulation flow arrows inside the drill string bore
  for (let dy = TOP + 40; dy < bitY - 30; dy += 80) {
    bits.push(`<polygon points="${midX - 4},${dy} ${midX + 4},${dy} ${midX},${dy + 7}" fill="#93c5fd" opacity="0.6"/>`);
  }

  // Tool Joints every ~2,000 ft scale
  const stepTool = 2000;
  for (let d = stepTool; d < bitMd - 400; d += stepTool) {
    const jy = y(d);
    bits.push(`<rect x="${midX - halfPipe - 3}" y="${jy - 4}" width="${pipeW + 6}" height="8" rx="2" fill="#94a3b8" stroke="#0f172a" stroke-width="1"/>`);
  }

  // Drill Collars / BHA near bit (heavier, wider dark steel)
  const bhaLengthFt = Math.min(1000, bitMd * 0.15);
  const bhaTopY = y(bitMd - bhaLengthFt);
  if (bitY - bhaTopY > 16) {
    bits.push(`<rect x="${midX - halfPipe - 5}" y="${bhaTopY}" width="${pipeW + 10}" height="${bitY - bhaTopY}" fill="url(#collarGrad)" stroke="#0f172a" stroke-width="1.2"/>`);
  }

  // Heavy Duty Rotary Drill Bit at bit depth
  bits.push(`<g id="rotary-bit">`);
  // Bit Body / Shank
  bits.push(`<polygon points="${midX - 22},${bitY - 8} ${midX + 22},${bitY - 8} ${midX + 16},${bitY + 4} ${midX - 16},${bitY + 4}" fill="#64748b" stroke="#0f172a" stroke-width="1.2"/>`);
  // Rotating Tungsten Carbide Cutter Cones
  bits.push(`<circle cx="${midX - 11}" cy="${bitY + 6}" r="6" fill="#f59e0b" stroke="#0f172a" stroke-width="1.2"/>`);
  bits.push(`<circle cx="${midX + 11}" cy="${bitY + 6}" r="6" fill="#f59e0b" stroke="#0f172a" stroke-width="1.2"/>`);
  bits.push(`<circle cx="${midX}" cy="${bitY + 8}" r="5.5" fill="#f59e0b" stroke="#0f172a" stroke-width="1.2"/>`);
  // Center high-pressure fluid jet nozzle streams discharging into bottomhole
  bits.push(`<polygon points="${midX - 5},${bitY + 4} ${midX - 14},${bitY + 16} ${midX - 10},${bitY + 16}" fill="#38bdf8" opacity="0.8"/>`);
  bits.push(`<polygon points="${midX + 5},${bitY + 4} ${midX + 14},${bitY + 16} ${midX + 10},${bitY + 16}" fill="#38bdf8" opacity="0.8"/>`);
  bits.push(`</g>`);

  // 7. Right Margin Engineering Callout Badges with Horizontal Leader Lines
  const marks = [
    { md: 0, title: "WELLHEAD (0')", sub: "BOP & Flowline Exit", col: "#94a3b8" },
    { md: shoeMd, title: `SHOE: ${shoeMd.toLocaleString()}' MD`, sub: '9-5/8" 47# Casing', col: "#facc15" },
    { md: bitMd, title: `BIT: ${bitMd.toLocaleString()}' MD`, sub: '8-1/2" PDC Bit', col: "#38bdf8" }
  ];
  if (Math.abs(D - bitMd) > 10) {
    marks.push({ md: D, title: `TD: ${D.toLocaleString()}' MD`, sub: 'Total Depth', col: "#cbd5e1" });
  }

  // If kick visible, add Influx Callout
  if (isTruthVisible && s.influx_bbl > 0 && s.influx_top_md_ft) {
    const infMid = ((s.influx_top_md_ft || 0) + (s.influx_bottom_md_ft || D)) / 2;
    marks.push({
      md: infMid,
      title: `⚠️ INFLUX: ${s.influx_bbl} bbl`,
      sub: `${(s.influx_top_md_ft || 0).toLocaleString()}' - ${(s.influx_bottom_md_ft || D).toLocaleString()}' MD`,
      col: "#fb923c"
    });
  }

  marks.sort((a, b) => a.md - b.md);
  let lastBadgeY = -99;
  marks.forEach(mk => {
    const trueY = y(mk.md);
    const badgeY = Math.max(trueY, lastBadgeY + 28);
    lastBadgeY = badgeY;

    // Leader line from hole wall (x=510) to callout badge (x=605)
    bits.push(`<path d="M 510 ${trueY} L 575 ${badgeY} L 605 ${badgeY}" fill="none" stroke="${mk.col}" stroke-width="1.8"/>`);
    // Rounded Callout Badge
    bits.push(`<rect x="605" y="${badgeY - 12}" width="145" height="24" rx="4" fill="#0b111a" stroke="${mk.col}" stroke-width="1.4"/>`);
    bits.push(`<text x="612" y="${badgeY - 1}" fill="${mk.col}" font-size="9.5" font-weight="800" font-family="Consolas, monospace">${mk.title}</text>`);
    bits.push(`<text x="612" y="${badgeY + 8}" fill="#94a3b8" font-size="7.5" font-weight="600" font-family="system-ui, sans-serif">${mk.sub}</text>`);
  });

  svg.innerHTML = bits.join("");

  // 8. Update Right-Side HUD Readouts & Calculations
  const g = typeof currentGauges !== "undefined" ? currentGauges : null;
  const origMw = (g && g.original_mud_weight_ppg) || 9.6;
  const activeMw = (g && g.active_mud_weight_ppg) || origMw;

  // Bottomhole Pressure (BHP)
  const bhpElem = $("sch-bhp-val");
  const poreElem = $("sch-pore-val");
  if (bhpElem) {
    if (g && g.bottomhole_psi !== null && g.bottomhole_psi !== undefined) {
      bhpElem.textContent = `${g.bottomhole_psi.toLocaleString()} psi`;
    } else if (isTruthVisible) {
      bhpElem.textContent = "5,392 psi";
    } else {
      bhpElem.textContent = "🔒 Concealed";
    }
  }
  if (poreElem) {
    poreElem.textContent = (g && g.formation_psi) ? `${g.formation_psi.toLocaleString()} psi` : (isTruthVisible ? "5,392 psi" : "—");
  }

  // Casing Shoe Integrity
  const shoeVal = $("sch-shoe-val");
  const maaspVal = $("sch-maasp-val");
  if (shoeVal) {
    shoeVal.textContent = (g && g.shoe_psi) ? `${g.shoe_psi.toLocaleString()} psi` : (isTruthVisible ? "4,154 psi" : "—");
  }
  if (maaspVal) {
    maaspVal.textContent = (g && g.maasp_psi) ? `${g.maasp_psi.toLocaleString()} psi` : "1,183 psi";
  }

  // Hydrostatics
  const annHydVal = $("sch-ann-hyd-val");
  const dpHydVal = $("sch-dp-hyd-val");
  let totalAnnHyd = 0;
  if (isTruthVisible && s.annulus_zones && s.annulus_zones.length) {
    s.annulus_zones.forEach(z => {
      totalAnnHyd += Math.round(0.052 * z.density_ppg * (z.bottom_md_ft - z.top_md_ft));
    });
  } else {
    totalAnnHyd = Math.round(0.052 * origMw * D);
  }
  const dpHyd = Math.round(0.052 * origMw * bitMd);
  if (annHydVal) annHydVal.textContent = `${totalAnnHyd.toLocaleString()} psi`;
  if (dpHydVal) dpHydVal.textContent = `${dpHyd.toLocaleString()} psi`;

  // Influx Gain & Height
  const infVal = $("sch-influx-val");
  const infSub = $("sch-height-val");
  if (infVal) {
    if (isTruthVisible && s.influx_bbl > 0) {
      infVal.textContent = `${s.influx_bbl} bbl Gas`;
    } else {
      infVal.textContent = isTruthVisible ? "0.0 bbl" : "🔒 Concealed";
    }
  }
  if (infSub) {
    if (isTruthVisible && s.influx_top_md_ft && s.influx_bottom_md_ft) {
      infSub.textContent = `${(s.influx_bottom_md_ft - s.influx_top_md_ft).toLocaleString()} ft`;
    } else {
      infSub.textContent = "—";
    }
  }

  // Specifications
  if ($("sch-spec-casing") && s.casing_id_in) {
    $("sch-spec-casing").textContent = `9-5/8" 47# (${s.casing_id_in}" ID)`;
  }
  if ($("sch-spec-hole") && s.hole_id_in) {
    $("sch-spec-hole").textContent = `${s.hole_id_in}" Bit Gauge`;
  }

  // 9. Update Annular Fluid Column Table (#zones)
  const zonesTable = $("zones");
  if (zonesTable) {
    let rowsHtml = "";
    if (isTruthVisible && s.annulus_zones && s.annulus_zones.length) {
      rowsHtml = s.annulus_zones.slice().reverse().map(z => {
        const heightFt = z.bottom_md_ft - z.top_md_ft;
        const headPsi = Math.round(0.052 * z.density_ppg * heightFt);
        const col = FLUID_COLOUR[z.label] || "#2563eb";
        return `<tr>
          <td><span style="display:inline-block;width:11px;height:11px;border-radius:2px;background:${col};margin-right:8px;vertical-align:middle;box-shadow:0 0 4px ${col}"></span><b style="color:#f8fafc">${z.label.toUpperCase()}</b></td>
          <td class="num" style="color:#cbd5e1">${z.top_md_ft.toLocaleString()}</td>
          <td class="num" style="color:#cbd5e1">${z.bottom_md_ft.toLocaleString()}</td>
          <td class="num" style="color:#38bdf8">${heightFt.toLocaleString()}</td>
          <td class="num" style="color:#facc15;font-weight:700">${z.density_ppg}</td>
          <td class="num" style="color:#a78bfa;font-weight:700">${headPsi.toLocaleString()}</td>
        </tr>`;
      }).join("");
    } else {
      const activeHead = Math.round(0.052 * origMw * D);
      rowsHtml = `<tr>
        <td><span style="display:inline-block;width:11px;height:11px;border-radius:2px;background:#2563eb;margin-right:8px;vertical-align:middle"></span><b style="color:#f8fafc">DRILLING MUD</b></td>
        <td class="num" style="color:#cbd5e1">0</td>
        <td class="num" style="color:#cbd5e1">${D.toLocaleString()}</td>
        <td class="num" style="color:#38bdf8">${D.toLocaleString()}</td>
        <td class="num" style="color:#facc15;font-weight:700">${origMw}</td>
        <td class="num" style="color:#a78bfa;font-weight:700">${activeHead.toLocaleString()}</td>
      </tr>
      <tr>
        <td colspan="6" style="text-align:center;color:#f59e0b;font-size:10.5px;padding:8px;background:rgba(245,158,11,0.08)">
          🔒 Real-rig mode: downhole kick position concealed. Click [Reveal Influx] to inspect.
        </td>
      </tr>`;
    }

    zonesTable.innerHTML = `<thead><tr>
      <th>Fluid</th>
      <th style="text-align:right">Top ft</th>
      <th style="text-align:right">Bottom ft</th>
      <th style="text-align:right">Height ft</th>
      <th style="text-align:right">ppg</th>
      <th style="text-align:right">Head psi</th>
    </tr></thead>
    <tbody>${rowsHtml}</tbody>`;
  }
}
