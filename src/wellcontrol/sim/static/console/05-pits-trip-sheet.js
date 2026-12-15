
/* ----------------- Mud Pits & Calibrated Trip Tank ----------------- */
let pvtHighAlarm = 5.0;
let pvtLowAlarm = -5.0;
let autoLogTrip = true;
let tripSheetData = [];
let lastTripPipeMoved = 0.0;
let lastTripTankVol = 50.0;
let tripTankAutoFill = true;

function renderTripSheet() {
  const tbody = $("trip-sheet-body");
  if (!tbody) return;
  if (!tripSheetData.length) {
    tbody.innerHTML = `<tr><td colspan="8" style="text-align:center;color:#64748b;padding:24px 0">No stands logged yet. Move pipe and click "Record Stand" or toggle Auto-Log.</td></tr>`;
    const statusBadge = $("ts-status-badge");
    if (statusBadge) {
      statusBadge.textContent = "HOLE FILLING NORMALLY";
      statusBadge.style.background = "#14532d";
      statusBadge.style.color = "#86efac";
      statusBadge.style.borderColor = "#166534";
    }
    return;
  }

  let html = "";
  tripSheetData.forEach((row, i) => {
    const isSwab = row.cumulDiff < -1.0;
    const isLoss = row.cumulDiff > 2.0;
    const diagBadge = isSwab
      ? `<span style="color:#ef4444;font-weight:700">⚠️ SWABBING</span>`
      : (isLoss ? `<span style="color:#f59e0b;font-weight:700">⚠️ LOSSES</span>` : `<span style="color:#4ade80;font-weight:600">✓ Normal</span>`);

    html += `<tr style="border-bottom:1px solid #1e293b;background:${i % 2 === 0 ? 'rgba(15,23,42,0.4)' : 'transparent'}">
      <td style="padding:5px 8px;font-weight:700;color:#94a3b8">${row.stand}</td>
      <td style="padding:5px 8px;font-family:Consolas">${row.depth.toLocaleString()}</td>
      <td style="padding:5px 8px;font-family:Consolas">${row.moved.toFixed(0)}</td>
      <td style="padding:5px 8px;font-family:Consolas;color:#38bdf8">${row.theoryDisp.toFixed(2)}</td>
      <td style="padding:5px 8px;font-family:Consolas;color:#f472b6">${row.actualFill.toFixed(2)}</td>
      <td style="padding:5px 8px;font-family:Consolas;color:${row.diff < 0 ? '#ef4444' : '#4ade80'}">${(row.diff >= 0 ? '+' : '') + row.diff.toFixed(2)}</td>
      <td style="padding:5px 8px;font-family:Consolas;font-weight:700;color:${row.cumulDiff < 0 ? '#ef4444' : '#4ade80'}">${(row.cumulDiff >= 0 ? '+' : '') + row.cumulDiff.toFixed(2)}</td>
      <td style="padding:5px 8px">${diagBadge}</td>
    </tr>`;
  });
  tbody.innerHTML = html;

  const lastRow = tripSheetData[tripSheetData.length - 1];
  const statusBadge = $("ts-status-badge");
  if (statusBadge && lastRow) {
    if (lastRow.cumulDiff < -1.0) {
      statusBadge.textContent = "⚠️ INFLUX / SWABBING DETECTED";
      statusBadge.style.background = "#7f1d1d";
      statusBadge.style.color = "#fca5a5";
      statusBadge.style.borderColor = "#991b1b";
    } else if (lastRow.cumulDiff > 2.0) {
      statusBadge.textContent = "⚠️ LOSSES / SURGING DETECTED";
      statusBadge.style.background = "#78350f";
      statusBadge.style.color = "#fde047";
      statusBadge.style.borderColor = "#a16207";
    } else {
      statusBadge.textContent = "✓ HOLE FILLING NORMALLY";
      statusBadge.style.background = "#14532d";
      statusBadge.style.color = "#86efac";
      statusBadge.style.borderColor = "#166534";
    }
  }
}

function logTripStand() {
  if (!currentGauges) return;
  const g = currentGauges;
  const curMoved = g.pipe_moved_ft || 0;
  const curVol = g.trip_tank_volume_bbl !== undefined ? g.trip_tank_volume_bbl : (50.0 + (g.trip_tank_bbl || 0));

  const movedDelta = Math.abs(curMoved - lastTripPipeMoved);
  const theoryDisp = Math.abs(g.pipe_displacement_bbl || 0) > 0.01
    ? Math.abs(g.pipe_displacement_bbl) * (movedDelta / Math.max(1, Math.abs(curMoved)))
    : movedDelta * 0.0075;
  const actualFill = Math.abs(curVol - lastTripTankVol);
  const diff = actualFill - theoryDisp;

  const lastCumul = tripSheetData.length ? tripSheetData[tripSheetData.length - 1].cumulDiff : 0.0;
  const cumulDiff = lastCumul + diff;

  tripSheetData.push({
    stand: tripSheetData.length + 1,
    depth: g.bit_md_ft || 0,
    moved: curMoved,
    theoryDisp: theoryDisp,
    actualFill: actualFill,
    diff: diff,
    cumulDiff: cumulDiff
  });

  lastTripPipeMoved = curMoved;
  lastTripTankVol = curVol;
  renderTripSheet();
}

function updateTripSheetAuto(g) {
  if (!autoLogTrip) return;
  const curMoved = Math.abs(g.pipe_moved_ft || 0);
  if (Math.abs(curMoved - Math.abs(lastTripPipeMoved)) >= 90.0) {
    logTripStand();
  }
}

function drawPitSchematic() {
  const svg = $("pit-schematic"); if (!svg) return;
  const g = currentGauges || {};
  const pg = g.pit_gain_bbl || 0.0;
  const ttVol = Math.max(0, Math.min(50.0, g.trip_tank_volume_bbl !== undefined ? g.trip_tank_volume_bbl : (50.0 + (g.trip_tank_bbl || 0))));
  const mw = g.active_mud_weight_ppg !== undefined ? g.active_mud_weight_ppg.toFixed(1) : "9.8";
  const ttOpen = valveState("trip_tank_valve");
  const isMovingPipe = Math.abs(g.strip_rate_ft_per_min || 0) > 0.1;

  const bits = [
    getSvgMetalDefs(),
    // Outer console backdrop in brushed steel
    `<rect width="920" height="520" rx="8" fill="url(#svg-metal-plate)" stroke="#475569" stroke-width="3"/>`,
    `<rect width="920" height="520" rx="8" fill="url(#svg-brushed-grain)"/>`,
    `<rect x="3" y="3" width="914" height="514" rx="7" fill="none" stroke="rgba(255,255,255,0.85)" stroke-width="1.5"/>`,
    `<rect x="6" y="6" width="908" height="508" rx="6" fill="#88939e" fill-opacity="0.12" stroke="#2d3748" stroke-width="2"/>`,

    // Top Header Ribbon
    `<rect x="18" y="14" width="884" height="28" rx="3" fill="#080c10" stroke="#334155" stroke-width="1.5"/>`,
    `<text x="32" y="32" fill="#38bdf8" font-size="11" font-weight="900" letter-spacing="0.08em" font-family="system-ui, sans-serif">ACTIVE MUD CIRCULATION SYSTEM &bull; CALIBRATED TRIP TANK &bull; PVT MONITOR</text>`,
    `<circle cx="620" cy="28" r="4.5" fill="#22c55e"/>`,
    `<text x="630" y="32" fill="#cbd5e1" font-size="9" font-weight="700">PVT TOTALIZER: ACTIVE</text>`,
    `<circle cx="770" cy="28" r="4.5" fill="${ttOpen ? '#22c55e' : '#64748b'}"/>`,
    `<text x="780" y="32" fill="${ttOpen ? '#86efac' : '#94a3b8'}" font-size="9" font-weight="700">TRIP VALVE: ${ttOpen ? 'OPEN' : 'SHUT'}</text>`
  ];

  // --- TANK 1: ACTIVE SUCTION PIT (x = 25, y = 60, w = 205, h = 260) ---
  const t1x = 25, t1y = 60, t1w = 205, t1h = 260;
  bits.push(`<rect x="${t1x}" y="${t1y}" width="${t1w}" height="${t1h}" rx="4" fill="#131c2a" stroke="#334155" stroke-width="2"/>`);
  // Structural ribs
  for (let r = 0; r <= 3; r++) {
    const rx = t1x + r * (t1w / 3);
    bits.push(`<line x1="${rx}" y1="${t1y}" x2="${rx}" y2="${t1y + t1h}" stroke="#1e293b" stroke-width="2"/>`);
  }
  // Liquid Level in Tank 1
  const maxCap1 = 350;
  const vol1 = Math.max(50, Math.min(340, 270 + pg * 0.5));
  const frac1 = vol1 / maxCap1;
  const liqH1 = (t1h - 40) * frac1;
  const liqY1 = t1y + t1h - liqH1;
  bits.push(`<rect x="${t1x + 3}" y="${liqY1}" width="${t1w - 6}" height="${liqH1 - 3}" rx="2" fill="#0284c7" opacity="0.6"/>`);
  // Liquid wave surface
  bits.push(`<path d="M ${t1x + 3} ${liqY1} Q ${t1x + t1w * 0.25} ${liqY1 - 4} ${t1x + t1w * 0.5} ${liqY1} T ${t1x + t1w - 3} ${liqY1}" fill="none" stroke="#38bdf8" stroke-width="2"/>`);

  // Motor Agitator at top
  const ag1x = t1x + t1w / 2;
  bits.push(`<rect x="${ag1x - 18}" y="${t1y - 12}" width="36" height="20" rx="3" fill="#1e293b" stroke="#475569" stroke-width="1.5"/>`);
  bits.push(`<rect x="${ag1x - 12}" y="${t1y - 20}" width="24" height="9" rx="2" fill="#0284c7"/>`);
  bits.push(`<line x1="${ag1x}" y1="${t1y + 8}" x2="${ag1x}" y2="${t1y + t1h - 30}" stroke="#94a3b8" stroke-width="3.5"/>`);
  // Agitator blades
  const agAng = (Date.now() / 250) % (Math.PI * 2);
  const bladeW = Math.cos(agAng) * 26;
  bits.push(`<line x1="${ag1x - bladeW}" y1="${t1y + t1h - 45}" x2="${ag1x + bladeW}" y2="${t1y + t1h - 45}" stroke="#cbd5e1" stroke-width="5" stroke-linecap="round"/>`);
  bits.push(`<line x1="${ag1x - bladeW * 0.8}" y1="${t1y + t1h - 110}" x2="${ag1x + bladeW * 0.8}" y2="${t1y + t1h - 110}" stroke="#cbd5e1" stroke-width="5" stroke-linecap="round"/>`);

  // Ultrasonic Level Sensor on roof
  bits.push(`<rect x="${t1x + 20}" y="${t1y - 6}" width="22" height="12" rx="2" fill="#475569" stroke="#0f172a"/>`);
  bits.push(`<path d="M ${t1x + 31} ${t1y + 6} L ${t1x + 24} ${liqY1} M ${t1x + 31} ${t1y + 6} L ${t1x + 38} ${liqY1}" stroke="#38bdf8" stroke-dasharray="3,3" stroke-width="1.2" opacity="0.8"/>`);

  // Tank 1 Badge
  bits.push(`<rect x="${t1x + 10}" y="${t1y + 14}" width="${t1w - 20}" height="22" rx="3" fill="#0b0f17" stroke="#334155"/>`);
  bits.push(`<text x="${t1x + t1w/2}" y="${t1y + 29}" text-anchor="middle" fill="#38bdf8" font-size="9" font-weight="700">PIT 1: SUCTION (${vol1.toFixed(0)} / 350 BBL)</text>`);

  // --- TANK 2: INTERMEDIATE / SETTLING PIT (x = 245, y = 60, w = 205, h = 260) ---
  const t2x = 245, t2y = 60, t2w = 205, t2h = 260;
  bits.push(`<rect x="${t2x}" y="${t2y}" width="${t2w}" height="${t2h}" rx="4" fill="#131c2a" stroke="#334155" stroke-width="2"/>`);
  for (let r = 0; r <= 3; r++) {
    const rx = t2x + r * (t2w / 3);
    bits.push(`<line x1="${rx}" y1="${t2y}" x2="${rx}" y2="${t2y + t2h}" stroke="#1e293b" stroke-width="2"/>`);
  }
  // Liquid in Tank 2 (settling pit ~220 bbl)
  const vol2 = 220;
  const liqH2 = (t2h - 40) * (vol2 / maxCap1);
  const liqY2 = t2y + t2h - liqH2;
  bits.push(`<rect x="${t2x + 3}" y="${liqY2}" width="${t2w - 6}" height="${liqH2 - 3}" rx="2" fill="#0284c7" opacity="0.5"/>`);
  bits.push(`<path d="M ${t2x + 3} ${liqY2} Q ${t2x + t2w * 0.25} ${liqY2 - 3} ${t2x + t2w * 0.5} ${liqY2} T ${t2x + t2w - 3} ${liqY2}" fill="none" stroke="#38bdf8" stroke-width="2"/>`);

  // Agitator 2
  const ag2x = t2x + t2w / 2;
  bits.push(`<rect x="${ag2x - 18}" y="${t2y - 12}" width="36" height="20" rx="3" fill="#1e293b" stroke="#475569" stroke-width="1.5"/>`);
  bits.push(`<line x1="${ag2x}" y1="${t2y + 8}" x2="${ag2x}" y2="${t2y + t2h - 30}" stroke="#94a3b8" stroke-width="3.5"/>`);
  bits.push(`<line x1="${ag2x - bladeW}" y1="${t2y + t2h - 45}" x2="${ag2x + bladeW}" y2="${t2y + t2h - 45}" stroke="#cbd5e1" stroke-width="5" stroke-linecap="round"/>`);

  // Tank 2 Badge
  bits.push(`<rect x="${t2x + 10}" y="${t2y + 14}" width="${t2w - 20}" height="22" rx="3" fill="#0b0f17" stroke="#334155"/>`);
  bits.push(`<text x="${t2x + t2w/2}" y="${t2y + 29}" text-anchor="middle" fill="#94a3b8" font-size="9" font-weight="700">PIT 2: INTERMEDIATE (220 / 350 BBL)</text>`);

  // Equalizer valve between Tank 2 and Tank 1
  bits.push(`<line x1="${t1x + t1w}" y1="${t1y + t1h - 40}" x2="${t2x}" y2="${t1y + t1h - 40}" stroke="#38bdf8" stroke-width="8"/>`);
  bits.push(`<circle cx="${(t1x + t1w + t2x)/2}" cy="${t1y + t1h - 40}" r="8" fill="#22c55e" stroke="#0f172a"/>`);
  bits.push(`<text x="${(t1x + t1w + t2x)/2}" y="${t1y + t1h - 22}" text-anchor="middle" fill="#94a3b8" font-size="7.5">EQUALIZER</text>`);

  // --- TANK 3: PILL / SLUG / RESERVE PIT (x = 465, y = 60, w = 150, h = 260) ---
  const t3x = 465, t3y = 60, t3w = 150, t3h = 260;
  bits.push(`<rect x="${t3x}" y="${t3y}" width="${t3w}" height="${t3h}" rx="4" fill="#131c2a" stroke="#334155" stroke-width="2"/>`);
  // Heavy pill mud (amber/brown fluid, 16.0 ppg)
  bits.push(`<rect x="${t3x + 3}" y="${t3y + 120}" width="${t3w - 6}" height="${t3h - 123}" rx="2" fill="#ca8a04" opacity="0.6"/>`);
  bits.push(`<line x1="${t3x + 3}" y1="${t3y + 120}" x2="${t3x + t3w - 3}" y2="${t3y + 120}" stroke="#facc15" stroke-width="2"/>`);
  bits.push(`<rect x="${t3x + 10}" y="${t3y + 14}" width="${t3w - 20}" height="22" rx="3" fill="#0b0f17" stroke="#334155"/>`);
  bits.push(`<text x="${t3x + t3w/2}" y="${t3y + 29}" text-anchor="middle" fill="#facc15" font-size="8.5" font-weight="700">PILL PIT (16.0 PPG)</text>`);

  // Transfer line from Pill Pit to Pit 1
  bits.push(`<path d="M ${t3x + 30} ${t3y + t3h} L ${t3x + 30} ${t3y + t3h + 20} L ${t1x + 140} ${t3y + t3h + 20} L ${t1x + 140} ${t1y + t1h}" fill="none" stroke="#ca8a04" stroke-width="4"/>`);
  bits.push(`<circle cx="${t3x - 10}" cy="${t3y + t3h + 20}" r="6" fill="#eab308" stroke="#0f172a"/>`);
  bits.push(`<text x="${t3x - 10}" y="${t3y + t3h + 34}" text-anchor="middle" fill="#94a3b8" font-size="7">PILL TRANSFER</text>`);

  // --- CALIBRATED TRIP TANK WORKSTATION (x = 640, y = 50, w = 255, h = 450) ---
  const ttx = 640, tty = 50, ttw = 255, tth = 450;
  bits.push(`<rect x="${ttx}" y="${tty}" width="${ttw}" height="${tth}" rx="6" fill="#0e1726" stroke="#0284c7" stroke-width="2"/>`);
  // Top Header Banner
  bits.push(`<rect x="${ttx + 8}" y="${tty + 8}" width="${ttw - 16}" height="26" rx="3" fill="#0369a1"/>`);
  bits.push(`<text x="${ttx + ttw/2}" y="${tty + 25}" text-anchor="middle" fill="#fff" font-size="10.5" font-weight="700" letter-spacing="0.06em">CALIBRATED TRIP TANK &bull; 50 BBL</text>`);

  // Cylindrical Main Shell with Conical Bottom
  const tankCx = ttx + 75;
  bits.push(`<rect x="${tankCx - 55}" y="${tty + 46}" width="110" height="190" rx="4" fill="#1e293b" stroke="#334155" stroke-width="2"/>`);
  // Conical bottom funnel
  bits.push(`<polygon points="${tankCx - 55},${tty + 236} ${tankCx + 55},${tty + 236} ${tankCx + 16},${tty + 296} ${tankCx - 16},${tty + 296}" fill="#1e293b" stroke="#334155" stroke-width="2"/>`);

  // Sight Glass Column alongside (x = ttx + 148 to ttx + 190)
  const sgX = ttx + 155, sgY = tty + 48, sgW = 34, sgH = 240;
  bits.push(`<rect x="${sgX}" y="${sgY}" width="${sgW}" height="${sgH}" rx="3" fill="#020617" stroke="#475569" stroke-width="2"/>`);
  // Fluid column inside sight glass
  const fillFrac = ttVol / 50.0;
  const colH = Math.max(2, (sgH - 10) * fillFrac);
  const colY = sgY + sgH - 5 - colH;
  bits.push(`<rect x="${sgX + 3}" y="${colY}" width="${sgW - 6}" height="${colH}" rx="2" fill="#38bdf8" opacity="0.85"/>`);
  // Fluorescent floating indicator pill at meniscus
  bits.push(`<ellipse cx="${sgX + sgW/2}" cy="${colY}" rx="12" ry="4" fill="#f59e0b" stroke="#d97706" stroke-width="1.5"/>`);

  // Calibrated tick marks & numbers on Sight Glass Scale
  for (let b = 0; b <= 10; b++) {
    const by = sgY + 5 + b * ((sgH - 10) / 10);
    const bblMark = (10 - b) * 5;
    bits.push(`<line x1="${sgX - 10}" y1="${by}" x2="${sgX}" y2="${by}" stroke="#cbd5e1" stroke-width="1.5"/>`);
    bits.push(`<text x="${sgX - 14}" y="${by + 3.5}" text-anchor="end" fill="#cbd5e1" font-size="8" font-family="Consolas, monospace" font-weight="700">${bblMark}</text>`);
    if (b < 10) {
      const midY = by + ((sgH - 10) / 20);
      bits.push(`<line x1="${sgX - 5}" y1="${midY}" x2="${sgX}" y2="${midY}" stroke="#64748b" stroke-width="1"/>`);
    }
  }
  bits.push(`<text x="${sgX + sgW/2}" y="${sgY + sgH + 15}" text-anchor="middle" fill="#94a3b8" font-size="8" font-weight="700">0.5 BBL SCALE</text>`);

  // Digital Tag on Trip Tank Shell
  bits.push(`<rect x="${tankCx - 50}" y="${tty + 58}" width="100" height="36" rx="3" fill="#0b0f17" stroke="#38bdf8" stroke-width="1.5"/>`);
  bits.push(`<text x="${tankCx}" y="${tty + 73}" text-anchor="middle" fill="#94a3b8" font-size="7.5" font-weight="700">CURRENT VOLUME</text>`);
  bits.push(`<text x="${tankCx}" y="${tty + 89}" text-anchor="middle" fill="#38bdf8" font-size="13" font-weight="800" font-family="Consolas, monospace">${ttVol.toFixed(1)} bbl</text>`);

  // Trip Tank to Annulus Tripping Line & Actuated Gate Valve (Interactive!)
  bits.push(`<line x1="${tankCx}" y1="${tty + 296}" x2="${tankCx}" y2="${tty + 350}" stroke="#b8322c" stroke-width="8"/>`);
  bits.push(`<line x1="${tankCx}" y1="${tty + 350}" x2="${ttx - 40}" y2="${tty + 350}" stroke="#b8322c" stroke-width="8"/>`);
  if (ttOpen && isMovingPipe) {
    bits.push(`<line x1="${tankCx}" y1="${tty + 350}" x2="${ttx - 40}" y2="${tty + 350}" stroke="#4ade80" stroke-width="4" stroke-dasharray="6,4"/>`);
  }
  // Clickable Trip Tank Valve
  bits.push(gateValve(tankCx, tty + 350, "trip_tank_valve", "Trip Tank to Annulus Valve", ttOpen, false, true));
  bits.push(`<text x="${tankCx}" y="${tty + 378}" text-anchor="middle" fill="${ttOpen ? '#86efac' : '#fca5a5'}" font-size="8" font-weight="700">TRIP VALVE: ${ttOpen ? 'OPEN' : 'CLOSED'}</text>`);

  // Centrifugal Auto-Fill Pump & Recirc Line
  const pumpX = ttx + 170, pumpY = tty + 340;
  bits.push(`<circle cx="${pumpX}" cy="${pumpY}" r="16" fill="#0284c7" stroke="#0f172a" stroke-width="2"/>`);
  bits.push(`<circle cx="${pumpX}" cy="${pumpY}" r="6" fill="#38bdf8"/>`);
  bits.push(`<text x="${pumpX}" y="${pumpY + 28}" text-anchor="middle" fill="#38bdf8" font-size="8" font-weight="700">AUTO-FILL PUMP</text>`);
  bits.push(`<rect x="${ttx + 95}" y="${tty + 388}" width="145" height="24" rx="3" fill="#1e293b" stroke="#334155"/>`);
  bits.push(`<text x="${ttx + 167}" y="${tty + 403}" text-anchor="middle" fill="#e2e8f0" font-size="8.5" font-weight="700">FLOAT TOP-UP: ARMED (&lt;15 BBL)</text>`);

  // Dump valve at bottom of cone
  bits.push(`<line x1="${tankCx - 16}" y1="${tty + 296}" x2="${t1x + t1w - 10}" y2="${t1y + t1h}" stroke="#64748b" stroke-width="4"/>`);

  // --- SURFACE MUD HOPPER & MIXING STATION (x = 25, y = 350, w = 590, h = 150) ---
  const hopX = 25, hopY = 350, hopW = 590, hopH = 150;
  bits.push(`<rect x="${hopX}" y="${hopY}" width="${hopW}" height="${hopH}" rx="4" fill="#0f172a" stroke="#334155" stroke-width="1.5"/>`);
  bits.push(`<rect x="${hopX + 8}" y="${hopY + 8}" width="${hopW - 16}" height="20" rx="2" fill="#1e293b"/>`);
  bits.push(`<text x="${hopX + hopW/2}" y="${hopY + 22}" text-anchor="middle" fill="#cbd5e1" font-size="9" font-weight="700">SURFACE MIXING HOPPER &bull; HIGH-SHEAR CHEMICAL &amp; BARITE ADDITION DECK</text>`);

  // Venturi Funnel Icon
  bits.push(`<polygon points="${hopX + 40},${hopY + 45} ${hopX + 90},${hopY + 45} ${hopX + 70},${hopY + 95} ${hopX + 60},${hopY + 95}" fill="#ca8a04" stroke="#713f12" stroke-width="1.5"/>`);
  bits.push(`<rect x="${hopX + 58}" y="${hopY + 95}" width="14" height="30" fill="#475569" stroke="#1e293b"/>`);
  bits.push(`<text x="${hopX + 65}" y="${hopY + 138}" text-anchor="middle" fill="#facc15" font-size="8" font-weight="700">VENTURI HOPPER</text>`);

  // Mud Gun Manifold Piping across pits
  bits.push(`<line x1="${hopX + 95}" y1="${hopY + 110}" x2="${t1x + t1w - 20}" y2="${hopY + 110}" stroke="#ca8a04" stroke-width="6"/>`);
  bits.push(`<line x1="${t1x + t1w - 20}" y1="${hopY + 110}" x2="${t1x + t1w - 20}" y2="${t1y + t1h}" stroke="#ca8a04" stroke-width="6"/>`);

  // Mud Properties Dashboard Box
  bits.push(`<rect x="${hopX + 140}" y="${hopY + 42}" width="430" height="92" rx="4" fill="#090d16" stroke="#1e293b"/>`);
  bits.push(`<text x="${hopX + 155}" y="${hopY + 62}" fill="#94a3b8" font-size="9" font-weight="700">ACTIVE FLUID PROPERTIES</text>`);

  const mProps = [
    ["Active Density:", `${mw} ppg`, "#facc15"],
    ["Original Base:", `${(g.original_mud_weight_ppg || 9.8).toFixed(1)} ppg`, "#cbd5e1"],
    ["Target Kill Mud:", `${(g.target_kill_mud_weight_ppg || 11.4).toFixed(1)} ppg`, "#4ade80"],
    ["Mud Type:", `${g.is_obm ? 'Synthetic OBM' : 'Water-Based Mud (WBM)'}`, g.is_obm ? '#f59e0b' : '#38bdf8'],
    ["Pump Flow Rate:", `${(g.flow_in_bpm || 0).toFixed(2)} bpm (${(g.pump_spm || 0).toFixed(0)} spm)`, "#38bdf8"],
    ["Shaker Return Rate:", `${(g.flow_out_bpm || 0).toFixed(2)} bpm`, "#f472b6"]
  ];
  mProps.forEach(([k, val, c], i) => {
    const col = i < 3 ? 0 : 1;
    const row = i % 3;
    const px = hopX + 155 + col * 215;
    const py = hopY + 82 + row * 18;
    bits.push(`<text x="${px}" y="${py}" fill="#94a3b8" font-size="8.5">${k} <tspan fill="${c}" font-weight="700" font-family="Consolas">${val}</tspan></text>`);
  });

  svg.innerHTML = bits.join("");
  svg.querySelectorAll(".pv").forEach(gEl =>
    gEl.onclick = () => toggleValve(gEl.dataset.valve));
}
