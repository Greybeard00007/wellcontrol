
/* --------------------------------- P&ID -------------------------------- */
const PID_NODES = {
  "mud pump":          [24, 24, 114, 56],
  "standpipe":         [186, 28, 96, 48],
  "drill string":      [332, 28, 96, 48],
  "bit":               [476, 28, 76, 48],
  "annulus":           [476, 126, 96, 48],
  "BOP stack":         [476, 214, 104, 58],
  "trip tank":         [624, 102, 94, 86],
  "kill line":         [136, 126, 96, 46],
  "choke line":        [296, 214, 96, 46],
  "choke manifold":    [136, 286, 118, 52],
  "mud gas separator": [136, 362, 118, 80],
  "flowline":          [342, 286, 98, 48],
  "active pits":       [342, 362, 118, 80],
};

const PIPE_RED = "#b8322c";
const PIPE_DARK = "#7d211c";
const VALVE_OPEN = "#25c04e";
const VALVE_SHUT = "#14181c";

/* Detailed industrial equipment and valve SVG generators */
function renderGateValveSvg(cx, cy, name, label, open, ang, isBop = false, isActuated = false) {
  const face = isBop ? (open ? "#4a5568" : "#dc2626") : (open ? VALVE_OPEN : VALVE_SHUT);
  return `<g class="pv" data-valve="${name}" style="cursor:pointer"
      transform="translate(${cx} ${cy}) rotate(${ang})">
    <circle r="18" fill="transparent"/>
    ${open && !isBop ? `<circle r="16" fill="none" stroke="${VALVE_OPEN}" stroke-width="2.8" opacity="0.9"/>` : ""}
    ${!open && isBop ? `<circle r="16" fill="none" stroke="#dc2626" stroke-width="2.8" opacity="0.9"/>` : ""}
    <!-- Pipe flanges with bolts -->
    <rect x="-13" y="-8" width="3" height="16" rx="0.8" fill="#334155" stroke="#0f172a" stroke-width="0.8"/>
    <circle cx="-11.5" cy="-5" r="0.8" fill="#cbd5e1"/>
    <circle cx="-11.5" cy="5" r="0.8" fill="#cbd5e1"/>
    <rect x="10" y="-8" width="3" height="16" rx="0.8" fill="#334155" stroke="#0f172a" stroke-width="0.8"/>
    <circle cx="11.5" cy="-5" r="0.8" fill="#cbd5e1"/>
    <circle cx="11.5" cy="5" r="0.8" fill="#cbd5e1"/>
    <!-- Cast valve body housing -->
    <path d="M -10 -7 L 10 -7 L 8 7 L -8 7 Z" fill="${isBop ? '#2d3748' : '#8a2520'}" stroke="#0f172a" stroke-width="1.2"/>
    <!-- Gate wedges / bore status -->
    <polygon points="-8,-6 -8,6 0,0" fill="${face}" stroke="#0f172a" stroke-width="1"/>
    <polygon points="8,-6 8,6 0,0" fill="${face}" stroke="#0f172a" stroke-width="1"/>
    ${open ? `<line x1="-7" y1="0" x2="7" y2="0" stroke="#86efac" stroke-width="1.8"/>` : `<line x1="0" y1="-6" x2="0" y2="6" stroke="#ef4444" stroke-width="2.2"/>`}
    <!-- Bonnet neck -->
    <rect x="-3.5" y="-12" width="7" height="5" rx="1" fill="#334155" stroke="#0f172a" stroke-width="1"/>
    <!-- Stem -->
    <line x1="0" y1="-12" x2="0" y2="-19" stroke="#cbd5e1" stroke-width="2.2"/>
    <!-- Operator: Actuator vs Handwheel -->
    ${isActuated ? `
      <rect x="-6" y="-24" width="12" height="11" rx="2" fill="#1e3a5f" stroke="#0f172a" stroke-width="1.2"/>
      <circle cx="0" cy="-26" r="2.5" fill="${open ? VALVE_OPEN : '#ef4444'}"/>
    ` : `
      <ellipse cx="0" cy="-20" rx="8" ry="3.5" fill="#a8231f" stroke="#0f172a" stroke-width="1.4"/>
      <circle cx="0" cy="-20" r="1.8" fill="#f1f5f9"/>
      <line x1="-6" y1="-20" x2="6" y2="-20" stroke="#0f172a" stroke-width="1"/>
    `}
    <title>${label} — ${open ? "open" : "shut"}${isBop ? " (BOP: closed seals the annulus)" : ""}</title>
  </g>`;
}

function renderMudPumpGraphic(x, y, w, h, label, active, spm) {
  const isRunning = spm > 0;
  return `
    <g class="eq-pump" transform="translate(${x}, ${y})">
      <!-- Base Skid -->
      <rect x="0" y="${h - 8}" width="${w}" height="8" rx="2" fill="#1e293b" stroke="#0f172a" stroke-width="1.2"/>
      <!-- Electric Traction Motor (Left) -->
      <rect x="4" y="14" width="28" height="${h - 24}" rx="3" fill="#1e3a5f" stroke="#0f172a" stroke-width="1.2"/>
      <!-- Cooling Fins on Motor -->
      <line x1="8" y1="20" x2="28" y2="20" stroke="#38bdf8" stroke-width="1" opacity="0.6"/>
      <line x1="8" y1="26" x2="28" y2="26" stroke="#38bdf8" stroke-width="1" opacity="0.6"/>
      <line x1="8" y1="32" x2="28" y2="32" stroke="#38bdf8" stroke-width="1" opacity="0.6"/>
      <line x1="8" y1="38" x2="28" y2="38" stroke="#38bdf8" stroke-width="1" opacity="0.6"/>
      <!-- Drive Shaft & Coupling -->
      <rect x="32" y="${h/2 - 5}" width="8" height="10" fill="#475569" stroke="#0f172a"/>
      <!-- Crankcase / Power End (Middle) -->
      <rect x="40" y="10" width="34" height="${h - 20}" rx="3" fill="#334155" stroke="#0f172a" stroke-width="1.2"/>
      <!-- Crosshead Inspection Hatch -->
      <circle cx="57" cy="${h/2}" r="8" fill="#1e293b" stroke="#475569" stroke-width="1.2"/>
      <circle cx="57" cy="${h/2}" r="2" fill="#94a3b8"/>
      <!-- Fluid End (Right) - Three Cylinders -->
      <rect x="75" y="12" width="35" height="${h - 22}" rx="2" fill="#475569" stroke="#0f172a" stroke-width="1.2"/>
      <!-- Three Valve Pot Caps -->
      <rect x="77" y="6" width="9" height="7" rx="1.5" fill="#64748b" stroke="#0f172a"/>
      <rect x="88" y="6" width="9" height="7" rx="1.5" fill="#64748b" stroke="#0f172a"/>
      <rect x="99" y="6" width="9" height="7" rx="1.5" fill="#64748b" stroke="#0f172a"/>
      <!-- Spherical Pulsation Dampener (Top of Fluid End) -->
      <circle cx="92" cy="-2" r="10" fill="#1e293b" stroke="#0f172a" stroke-width="1.5"/>
      <circle cx="92" cy="-2" r="8" fill="#334155"/>
      <!-- Pressure Gauge on Dampener -->
      <line x1="92" y1="-12" x2="92" y2="-17" stroke="#cbd5e1" stroke-width="1.5"/>
      <circle cx="92" cy="-20" r="4" fill="#f8fafc" stroke="#0f172a" stroke-width="1"/>
      <line x1="92" y1="-20" x2="94" y2="-22" stroke="#dc2626" stroke-width="1"/>
      <!-- Discharge Manifold Pipe Outlet -->
      <rect x="108" y="24" width="6" height="8" fill="#b8322c" stroke="#0f172a"/>
      <!-- Live Running Status LED -->
      <circle cx="${w - 8}" cy="10" r="4.5" fill="${isRunning ? '#22c55e' : (active ? '#3b82f6' : '#64748b')}" stroke="#0f172a"/>
      <!-- Label -->
      <text x="${w / 2}" y="${h + 12}" text-anchor="middle" fill="#f8fafc" font-size="9" font-weight="700" font-family="system-ui, sans-serif">${label}</text>
      <text x="${w / 2}" y="${h + 22}" text-anchor="middle" fill="${isRunning ? '#4ade80' : '#94a3b8'}" font-size="8" font-weight="600" font-family="Consolas, monospace">${isRunning ? spm.toFixed(0) + ' SPM' : 'STANDBY'}</text>
    </g>`;
}

function renderMgsGraphic(x, y, w, h, active) {
  return `
    <g class="eq-mgs" transform="translate(${x}, ${y})">
      <!-- Vessel Body & Heads -->
      <path d="M 22 22 A 18 12 0 0 1 58 22 L 58 ${h - 26} A 18 12 0 0 1 22 ${h - 26} Z" fill="#334155" stroke="#0f172a" stroke-width="1.5"/>
      <!-- Structural Support Skirt / Legs -->
      <line x1="24" y1="${h - 26}" x2="18" y2="${h - 6}" stroke="#0f172a" stroke-width="2.5"/>
      <line x1="56" y1="${h - 26}" x2="62" y2="${h - 6}" stroke="#0f172a" stroke-width="2.5"/>
      <rect x="14" y="${h - 6}" width="52" height="4" rx="1" fill="#1e293b" stroke="#0f172a"/>
      <!-- Top Gas Vent Line (Heading to flare / derrick vent) -->
      <path d="M 40 10 L 40 -16 L 40 -26" fill="none" stroke="#f59e0b" stroke-width="5" stroke-linecap="round"/>
      <polygon points="36,-24 44,-24 40,-32" fill="#f59e0b"/>
      <text x="40" y="-35" text-anchor="middle" fill="#f59e0b" font-size="7.5" font-weight="700" font-family="system-ui, sans-serif">TO FLARE / VENT</text>
      <!-- Internal Cascade Baffles (cutaway view) -->
      <line x1="25" y1="30" x2="48" y2="34" stroke="#94a3b8" stroke-width="2" stroke-linecap="round"/>
      <line x1="55" y1="42" x2="32" y2="46" stroke="#94a3b8" stroke-width="2" stroke-linecap="round"/>
      <line x1="25" y1="54" x2="48" y2="58" stroke="#94a3b8" stroke-width="2" stroke-linecap="round"/>
      <!-- Inverted Liquid Seal Leg (U-Tube loop) -->
      <path d="M 40 ${h - 20} L 40 ${h - 6} A 8 8 0 0 0 56 ${h - 6} L 56 ${h - 18} L 74 ${h - 18}" fill="none" stroke="#b8322c" stroke-width="5" stroke-linecap="round"/>
      <!-- Level Sight Glass on Vessel Shell -->
      <rect x="17" y="32" width="3.5" height="26" rx="1" fill="#e2e8f0" stroke="#0f172a"/>
      <rect x="17" y="44" width="3.5" height="14" rx="1" fill="#0284c7"/>
      <!-- Badge Plates -->
      <rect x="66" y="24" width="48" height="28" rx="2" fill="#0f172a" stroke="#475569" stroke-width="1.2"/>
      <text x="90" y="36" text-anchor="middle" fill="#f8fafc" font-size="8.5" font-weight="700" font-family="system-ui, sans-serif">MGS</text>
      <text x="90" y="46" text-anchor="middle" fill="#38bdf8" font-size="7" font-weight="600" font-family="system-ui, sans-serif">POOR BOY</text>
      <text x="90" y="${h - 14}" text-anchor="middle" fill="#cbd5e1" font-size="7" font-weight="600">SEAL LEG →</text>
    </g>`;
}

function renderPitsGraphic(x, y, w, h, active, mudWeight, pitGain) {
  const mw = mudWeight !== undefined ? mudWeight.toFixed(1) : "—";
  const gain = pitGain !== undefined ? pitGain.toFixed(1) : "0.0";
  return `
    <g class="eq-pits" transform="translate(${x}, ${y})">
      <!-- Main Mud Tank Shell -->
      <rect x="2" y="14" width="${w - 4}" height="${h - 18}" rx="2" fill="#1e293b" stroke="#0f172a" stroke-width="1.5"/>
      <!-- Top Safety Handrail & Grating -->
      <line x1="2" y1="14" x2="${w - 2}" y2="14" stroke="#e2e8f0" stroke-width="1.5"/>
      <line x1="6" y1="6" x2="${w - 6}" y2="6" stroke="#94a3b8" stroke-width="1.2"/>
      <line x1="6" y1="6" x2="6" y2="14" stroke="#94a3b8" stroke-width="1.2"/>
      <line x1="${w - 6}" y1="6" x2="${w - 6}" y2="14" stroke="#94a3b8" stroke-width="1.2"/>
      <!-- Structural Vertical Stiffeners -->
      <line x1="26" y1="14" x2="26" y2="${h - 4}" stroke="#0f172a" stroke-width="1.5"/>
      <line x1="58" y1="14" x2="58" y2="${h - 4}" stroke="#0f172a" stroke-width="1.5"/>
      <line x1="90" y1="14" x2="90" y2="${h - 4}" stroke="#0f172a" stroke-width="1.5"/>
      <!-- Dynamic Mud Fluid Level -->
      <rect x="4" y="24" width="${w - 8}" height="${h - 30}" fill="#2e485a" opacity="0.9"/>
      <line x1="4" y1="24" x2="${w - 4}" y2="24" stroke="#60a5fa" stroke-width="2"/>
      <!-- Mechanical Mud Agitator -->
      <rect x="36" y="2" width="18" height="10" rx="1.5" fill="#0284c7" stroke="#0f172a"/>
      <line x1="45" y1="12" x2="45" y2="52" stroke="#e2e8f0" stroke-width="2"/>
      <!-- Dual Impeller Blades -->
      <line x1="33" y1="36" x2="57" y2="36" stroke="#cbd5e1" stroke-width="2.5" stroke-linecap="round"/>
      <line x1="30" y1="48" x2="60" y2="48" stroke="#cbd5e1" stroke-width="2.5" stroke-linecap="round"/>
      <!-- PVT Level Float Sensor -->
      <line x1="${w - 20}" y1="8" x2="${w - 20}" y2="${h - 8}" stroke="#94a3b8" stroke-dasharray="2,2"/>
      <rect x="${w - 26}" y="20" width="12" height="7" rx="2" fill="#f59e0b" stroke="#78350f" stroke-width="1"/>
      <!-- Suction Box / Foot Valve (Bottom Left) -->
      <rect x="6" y="${h - 18}" width="16" height="12" rx="1" fill="#0f172a" stroke="#64748b"/>
      <circle cx="10" cy="${h - 12}" r="1" fill="#fff"/>
      <circle cx="14" cy="${h - 12}" r="1" fill="#fff"/>
      <circle cx="18" cy="${h - 12}" r="1" fill="#fff"/>
      <!-- Badges & Instrument Tags -->
      <rect x="18" y="${h - 22}" width="${w - 36}" height="18" rx="2" fill="#0b0f14" stroke="#334155"/>
      <text x="${w / 2}" y="${h - 10}" text-anchor="middle" fill="#5df08a" font-size="8.5" font-weight="700" font-family="Consolas, monospace">ACTIVE PITS &bull; ${mw} ppg</text>
      <text x="${w / 2}" y="${h + 10}" text-anchor="middle" fill="#94a3b8" font-size="8" font-weight="600">Gain: ${gain} bbl</text>
    </g>`;
}

function renderTripTankGraphic(x, y, w, h, active, volumeBbl) {
  const vol = volumeBbl !== undefined ? volumeBbl : 20.0;
  const frac = Math.max(0, Math.min(1, vol / 30.0));
  const glassH = h - 28;
  const liquidH = Math.max(2, frac * glassH);
  return `
    <g class="eq-triptank" transform="translate(${x}, ${y})">
      <!-- Main Tall Cylindrical Shell -->
      <rect x="4" y="10" width="36" height="${h - 18}" rx="3" fill="#1e293b" stroke="#0f172a" stroke-width="1.5"/>
      <!-- Roof Vent & Inspection Hatch -->
      <rect x="16" y="4" width="12" height="6" fill="#475569" stroke="#0f172a"/>
      <!-- External Calibrated Sight Glass Tube -->
      <rect x="46" y="10" width="18" height="${glassH}" rx="1" fill="#f8fafc" stroke="#334155"/>
      <rect x="49" y="10" width="6" height="${glassH}" rx="1" fill="#e2e8f0" stroke="#0f172a"/>
      <!-- Liquid Level in Sight Glass -->
      <rect x="49" y="${10 + glassH - liquidH}" width="6" height="${liquidH}" rx="0.5" fill="#0284c7"/>
      <!-- Graduation Ticks on Board -->
      <line x1="56" y1="${10 + glassH * 0.1}" x2="62" y2="${10 + glassH * 0.1}" stroke="#0f172a" stroke-width="1"/>
      <line x1="56" y1="${10 + glassH * 0.33}" x2="62" y2="${10 + glassH * 0.33}" stroke="#0f172a" stroke-width="1"/>
      <line x1="56" y1="${10 + glassH * 0.66}" x2="62" y2="${10 + glassH * 0.66}" stroke="#0f172a" stroke-width="1"/>
      <line x1="56" y1="${10 + glassH * 0.9}" x2="62" y2="${10 + glassH * 0.9}" stroke="#0f172a" stroke-width="1"/>
      <!-- Dedicated Centrifugal Fill Pump at Base -->
      <circle cx="22" cy="${h - 4}" r="7" fill="#0284c7" stroke="#0f172a" stroke-width="1.2"/>
      <circle cx="22" cy="${h - 4}" r="3" fill="#38bdf8"/>
      <!-- Title & Volume Readout -->
      <text x="22" y="24" text-anchor="middle" fill="#f8fafc" font-size="8" font-weight="700" font-family="system-ui, sans-serif">TRIP</text>
      <text x="22" y="34" text-anchor="middle" fill="#94a3b8" font-size="7.5" font-weight="600" font-family="system-ui, sans-serif">TANK</text>
      <rect x="2" y="${h + 6}" width="${w - 4}" height="16" rx="2" fill="#0b0f14" stroke="#334155"/>
      <text x="${w / 2}" y="${h + 18}" text-anchor="middle" fill="#5df08a" font-size="9" font-weight="700" font-family="Consolas, monospace">${vol.toFixed(1)} bbl</text>
    </g>`;
}

function renderBopStackPidGraphic(x, y, w, h, active, annularShut, ramsShut) {
  return `
    <g class="eq-bop" transform="translate(${x}, ${y})">
      <!-- Bell Nipple / Over-shot at Top -->
      <rect x="36" y="0" width="26" height="8" fill="#475569" stroke="#0f172a"/>
      <!-- Annular Preventer Dome -->
      <path d="M 24 18 A 25 10 0 0 1 74 18 L 72 26 L 26 26 Z" fill="#64748b" stroke="#0f172a" stroke-width="1.2"/>
      <circle cx="49" cy="19" r="6" fill="${annularShut ? '#dc2626' : '#22c55e'}" stroke="#0f172a"/>
      <!-- Upper Pipe Rams -->
      <rect x="30" y="28" width="38" height="12" rx="1.5" fill="#475569" stroke="#0f172a"/>
      <rect x="12" y="31" width="18" height="6" rx="1" fill="#334155" stroke="#0f172a"/>
      <rect x="68" y="31" width="18" height="6" rx="1" fill="#334155" stroke="#0f172a"/>
      <!-- Drilling Spool with Choke & Kill Outlets -->
      <rect x="34" y="40" width="30" height="8" fill="#334155" stroke="#0f172a"/>
      <line x1="22" y1="44" x2="34" y2="44" stroke="#b8322c" stroke-width="4"/>
      <line x1="64" y1="44" x2="76" y2="44" stroke="#b8322c" stroke-width="4"/>
      <!-- Lower Pipe Rams -->
      <rect x="30" y="48" width="38" height="12" rx="1.5" fill="#475569" stroke="#0f172a"/>
      <rect x="12" y="51" width="18" height="6" rx="1" fill="#334155" stroke="#0f172a"/>
      <rect x="68" y="51" width="18" height="6" rx="1" fill="#334155" stroke="#0f172a"/>
      <!-- Casing Flange / Wellhead -->
      <rect x="26" y="60" width="46" height="6" rx="1" fill="#1e293b" stroke="#0f172a"/>
      <!-- Central Wellbore Seal Indicator -->
      ${annularShut || ramsShut ? `
        <line x1="42" y1="28" x2="56" y2="28" stroke="#ef4444" stroke-width="3"/>
        <line x1="42" y1="48" x2="56" y2="48" stroke="#ef4444" stroke-width="3"/>
      ` : `
        <line x1="49" y1="8" x2="49" y2="60" stroke="#86efac" stroke-width="2" stroke-dasharray="2,2"/>
      `}
      <!-- Badge Label -->
      <text x="${w / 2}" y="${h + 12}" text-anchor="middle" fill="#f8fafc" font-size="8.5" font-weight="700" font-family="system-ui, sans-serif">BOP STACK</text>
    </g>`;
}

function renderStandpipePidGraphic(x, y, w, h, active, sppPsi) {
  const spp = sppPsi !== undefined ? Math.round(sppPsi) : 0;
  return `
    <g class="eq-standpipe" transform="translate(${x}, ${y})">
      <rect x="0" y="0" width="${w}" height="${h}" rx="3" fill="${active ? '#1c2836' : '#232b33'}" stroke="#0f172a" stroke-width="1.5"/>
      <!-- Standpipe Riser Header -->
      <line x1="20" y1="8" x2="20" y2="${h - 8}" stroke="#b8322c" stroke-width="7" stroke-linecap="round"/>
      <line x1="20" y1="${h / 2}" x2="${w - 14}" y2="${h / 2}" stroke="#b8322c" stroke-width="5"/>
      <!-- Pressure Transmitter -->
      <circle cx="20" cy="8" r="5" fill="#f8fafc" stroke="#0f172a" stroke-width="1"/>
      <text x="${w / 2 + 10}" y="${h / 2 - 4}" text-anchor="middle" fill="#f8fafc" font-size="8" font-weight="700">STANDPIPE</text>
      <text x="${w / 2 + 10}" y="${h / 2 + 8}" text-anchor="middle" fill="#38bdf8" font-size="8.5" font-weight="700" font-family="Consolas, monospace">${spp} psi</text>
    </g>`;
}

function renderChokeManifoldPidGraphic(x, y, w, h, active, chokePct) {
  const chk = chokePct !== undefined ? chokePct.toFixed(1) : "0.0";
  return `
    <g class="eq-ckman" transform="translate(${x}, ${y})">
      <rect x="0" y="0" width="${w}" height="${h}" rx="3" fill="${active ? '#1c2836' : '#232b33'}" stroke="#0f172a" stroke-width="1.5"/>
      <!-- Manifold High-Pressure Pipe Dual Header -->
      <line x1="12" y1="14" x2="${w - 12}" y2="14" stroke="#b8322c" stroke-width="5"/>
      <line x1="12" y1="${h - 14}" x2="${w - 12}" y2="${h - 14}" stroke="#b8322c" stroke-width="5"/>
      <line x1="${w / 2}" y1="14" x2="${w / 2}" y2="${h - 14}" stroke="#b8322c" stroke-width="4"/>
      <!-- Choke Needle Icon -->
      <polygon points="${w/2 - 6},${h/2 - 4} ${w/2 + 6},${h/2 - 4} ${w/2},${h/2 + 4}" fill="#f59e0b" stroke="#0f172a"/>
      <text x="${w / 2}" y="${h - 4}" text-anchor="middle" fill="#f8fafc" font-size="8" font-weight="700">CHOKE MANIFOLD</text>
      <text x="${w / 2}" y="10" text-anchor="middle" fill="#5df08a" font-size="8" font-family="Consolas, monospace" font-weight="700">POS: ${chk}%</text>
    </g>`;
}

function renderFlowlinePidGraphic(x, y, w, h, active) {
  return `
    <g class="eq-flowline" transform="translate(${x}, ${y})">
      <rect x="0" y="0" width="${w}" height="${h}" rx="3" fill="${active ? '#1c2836' : '#232b33'}" stroke="#0f172a" stroke-width="1.5"/>
      <!-- 45 Degree Sloping Flowline Pipe -->
      <line x1="10" y1="12" x2="38" y2="28" stroke="#3b82f6" stroke-width="6" stroke-linecap="round"/>
      <!-- Vibrating Shale Shaker Deck -->
      <polygon points="36,26 84,26 80,38 32,38" fill="#475569" stroke="#0f172a" stroke-width="1"/>
      <line x1="40" y1="30" x2="76" y2="30" stroke="#94a3b8" stroke-width="1" stroke-dasharray="2,2"/>
      <line x1="38" y1="34" x2="74" y2="34" stroke="#94a3b8" stroke-width="1" stroke-dasharray="2,2"/>
      <!-- Shaker Motor -->
      <circle cx="82" cy="22" r="4.5" fill="#0284c7" stroke="#0f172a"/>
      <text x="${w / 2}" y="${h - 2}" text-anchor="middle" fill="#f8fafc" font-size="8" font-weight="700">FLOWLINE & SHAKERS</text>
    </g>`;
}

function renderDrillStringPidGraphic(x, y, w, h, active) {
  return `
    <g class="eq-string" transform="translate(${x}, ${y})">
      <rect x="0" y="0" width="${w}" height="${h}" rx="3" fill="${active ? '#1c2836' : '#232b33'}" stroke="#0f172a" stroke-width="1.5"/>
      <!-- Drill Pipe Tube & Tool Joint -->
      <rect x="14" y="${h / 2 - 4}" width="${w - 28}" height="8" fill="#64748b" stroke="#0f172a"/>
      <rect x="${w / 2 - 5}" y="${h / 2 - 6}" width="10" height="12" rx="1" fill="#475569" stroke="#0f172a"/>
      <text x="${w / 2}" y="${h - 4}" text-anchor="middle" fill="#f8fafc" font-size="8" font-weight="700">DRILL STRING</text>
    </g>`;
}

function renderBitPidGraphic(x, y, w, h, active) {
  return `
    <g class="eq-bit" transform="translate(${x}, ${y})">
      <rect x="0" y="0" width="${w}" height="${h}" rx="3" fill="${active ? '#1c2836' : '#232b33'}" stroke="#0f172a" stroke-width="1.5"/>
      <!-- Tri-Cone Drill Bit Body & Cones -->
      <path d="M 16 14 L 38 14 L 34 32 L 20 32 Z" fill="#64748b" stroke="#0f172a"/>
      <circle cx="23" cy="33" r="3.5" fill="#f59e0b" stroke="#0f172a"/>
      <circle cx="31" cy="33" r="3.5" fill="#f59e0b" stroke="#0f172a"/>
      <!-- Jet Nozzles -->
      <circle cx="27" cy="32" r="1.5" fill="#38bdf8"/>
      <text x="${w / 2}" y="${h - 4}" text-anchor="middle" fill="#f8fafc" font-size="8" font-weight="700">BIT</text>
    </g>`;
}

function renderAnnulusPidGraphic(x, y, w, h, active) {
  return `
    <g class="eq-annulus" transform="translate(${x}, ${y})">
      <rect x="0" y="0" width="${w}" height="${h}" rx="3" fill="${active ? '#1c2836' : '#232b33'}" stroke="#0f172a" stroke-width="1.5"/>
      <!-- Casing Walls & Wellbore Annulus -->
      <rect x="18" y="8" width="10" height="${h - 16}" fill="#475569" stroke="#0f172a"/>
      <rect x="${w - 28}" y="8" width="10" height="${h - 16}" fill="#475569" stroke="#0f172a"/>
      <!-- Inner Drill Pipe Center -->
      <rect x="${w / 2 - 5}" y="8" width="10" height="${h - 16}" fill="#1e293b" stroke="#0f172a"/>
      <text x="${w / 2}" y="${h - 4}" text-anchor="middle" fill="#f8fafc" font-size="8" font-weight="700">ANNULUS</text>
    </g>`;
}

function renderHeaderBox(x, y, w, h, label, active) {
  return `
    <g class="eq-header" transform="translate(${x}, ${y})">
      <rect x="0" y="0" width="${w}" height="${h}" rx="3" fill="${active ? '#1c2836' : '#232b33'}" stroke="#0f172a" stroke-width="1.5"/>
      <!-- Header Flange Line -->
      <line x1="8" y1="${h / 2}" x2="${w - 8}" y2="${h / 2}" stroke="#b8322c" stroke-width="6" stroke-linecap="round"/>
      <rect x="6" y="${h / 2 - 5}" width="3" height="10" fill="#cbd5e1" stroke="#0f172a"/>
      <rect x="${w - 9}" y="${h / 2 - 5}" width="3" height="10" fill="#cbd5e1" stroke="#0f172a"/>
      <text x="${w / 2}" y="${h - 4}" text-anchor="middle" fill="#f8fafc" font-size="8" font-weight="700">${label.toUpperCase()}</text>
    </g>`;
}

function drawPid() {
  const svg = $("pid");
  if (!svg) return;
  const active = new Set();
  lineupCache.forEach(v => { if (v.state === "open" && !v.is_bop) { active.add(v.from); active.add(v.to); } });
  const bits = [
    getSvgMetalDefs(),
    `<rect width="760" height="450" rx="6" fill="url(#svg-metal-plate)" stroke="#475569" stroke-width="3"/>`,
    `<rect width="760" height="450" rx="6" fill="url(#svg-brushed-grain)"/>`,
    `<rect x="3" y="3" width="754" height="444" rx="5" fill="none" stroke="rgba(255,255,255,0.85)" stroke-width="1.5"/>`,
    `<rect x="6" y="6" width="748" height="438" rx="4" fill="#88939e" fill-opacity="0.12" stroke="#2d3748" stroke-width="2"/>`
  ];

  const groups = {};
  lineupCache.forEach(v => {
    const key = [v.from, v.to].sort().join("|");
    (groups[key] = groups[key] || []).push(v);
  });

  // Edges first, so equipment illustrations sit crisp on top.
  Object.values(groups).forEach(group => {
    group.forEach((v, i) => {
      const a = PID_NODES[v.from], b = PID_NODES[v.to];
      if (!a || !b) return;
      const ax = a[0] + a[2] / 2, ay = a[1] + a[3] / 2;
      const bx = b[0] + b[2] / 2, by = b[1] + b[3] / 2;
      const open = v.state === "open";
      if (i === 0) {
        const live = group.some(g => g.state === "open" && !g.is_bop);
        bits.push(`<line x1="${ax}" y1="${ay}" x2="${bx}" y2="${by}"
          stroke="${PIPE_DARK}" stroke-width="13" stroke-linecap="round"/>`);
        bits.push(`<line x1="${ax}" y1="${ay}" x2="${bx}" y2="${by}"
          stroke="${live ? PIPE_RED : "#9c4a45"}" stroke-width="9"
          stroke-linecap="round"/>`);
      }
      const spread = 22;
      const offset = (i - (group.length - 1) / 2) * spread;
      const len = Math.hypot(bx - ax, by - ay) || 1;
      const mx = (ax + bx) / 2 + (bx - ax) / len * offset;
      const my = (ay + by) / 2 + (by - ay) / len * offset;
      const ang = Math.atan2(by - ay, bx - ax) * 180 / Math.PI;
      const isActuated = v.is_bop || v.throttling || v.name.includes("line_valve");
      bits.push(renderGateValveSvg(mx, my, v.name, v.label, open, ang, v.is_bop, isActuated));
    });
  });

  // Detailed industrial equipment graphics
  const g = currentGauges || {};
  const annularShut = valveState("annular") === false;
  const ramsShut = (valveState("upper_rams") === false) || (valveState("lower_rams") === false);

  Object.entries(PID_NODES).forEach(([name, [x, yy, w, h]]) => {
    const on = active.has(name);
    if (name === "mud pump") {
      bits.push(renderMudPumpGraphic(x, yy, w, h, "MUD PUMP", on, g.pump_spm || 0));
    } else if (name === "mud gas separator") {
      bits.push(renderMgsGraphic(x, yy, w, h, on));
    } else if (name === "active pits") {
      bits.push(renderPitsGraphic(x, yy, w, h, on, g.active_mud_weight_ppg, g.pit_gain_bbl));
    } else if (name === "trip tank") {
      bits.push(renderTripTankGraphic(x, yy, w, h, on, g.trip_tank_bbl));
    } else if (name === "BOP stack") {
      bits.push(renderBopStackPidGraphic(x, yy, w, h, on, annularShut, ramsShut));
    } else if (name === "standpipe") {
      bits.push(renderStandpipePidGraphic(x, yy, w, h, on, drillPipePsi));
    } else if (name === "choke manifold") {
      bits.push(renderChokeManifoldPidGraphic(x, yy, w, h, on, chokePercent));
    } else if (name === "flowline") {
      bits.push(renderFlowlinePidGraphic(x, yy, w, h, on));
    } else if (name === "drill string") {
      bits.push(renderDrillStringPidGraphic(x, yy, w, h, on));
    } else if (name === "bit") {
      bits.push(renderBitPidGraphic(x, yy, w, h, on));
    } else if (name === "annulus") {
      bits.push(renderAnnulusPidGraphic(x, yy, w, h, on));
    } else {
      bits.push(renderHeaderBox(x, yy, w, h, name, on));
    }
  });

  svg.innerHTML = bits.join("");
  svg.querySelectorAll(".pv").forEach(el => {
    el.onclick = () => toggleValve(el.dataset.valve);
  });
}

/* ------------------------------ manifolds ------------------------------ */
/* Laid out as the manifold screens are: heavy red pipework on a grey panel,
   gate valves as red bodies ringed in green when they are passing, digital
   pressure tags in black, pumps as blue blocks. */

function pipe(x1, y1, x2, y2) {
  return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${PIPE_DARK}"
      stroke-width="17" stroke-linecap="square"/>
    <line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${PIPE_RED}"
      stroke-width="12" stroke-linecap="square"/>`;
}

function gateValve(cx, cy, name, label, open, vertical, isActuated = false) {
  return renderGateValveSvg(cx, cy, name, label, open, vertical ? 90 : 0, false, isActuated);
}

function digitalTag(x, y, label, value, unit) {
  return `<text x="${x + 46}" y="${y - 4}" text-anchor="middle" fill="#cbd5e1"
      font-size="10" font-weight="700" font-family="system-ui, sans-serif">${label.toUpperCase()}</text>
    <rect x="${x}" y="${y}" width="92" height="26" rx="3" fill="#0b0f14" stroke="#334155" stroke-width="1.5"/>
    <text x="${x + 46}" y="${y + 18}" text-anchor="middle" fill="#5df08a"
      font-size="12" font-weight="700"
      font-family="Consolas, monospace">${value} ${unit}</text>`;
}

function valveState(name) {
  const v = lineupCache.find(x => x.name === name);
  return v ? v.state === "open" : false;
}

function drawStandpipeManifold() {
  const svg = $("standpipe"); if (!svg) return;
  const bits = [
    getSvgMetalDefs(),
    // Heavy industrial steel enclosure
    `<rect width="540" height="480" rx="8" fill="url(#svg-metal-plate)" stroke="#475569" stroke-width="3"/>`,
    `<rect width="540" height="480" rx="8" fill="url(#svg-brushed-grain)"/>`,
    `<rect x="3" y="3" width="534" height="474" rx="7" fill="none" stroke="rgba(255,255,255,0.85)" stroke-width="1.5"/>`,
    `<rect x="6" y="6" width="528" height="468" rx="6" fill="#88939e" fill-opacity="0.12" stroke="#2d3748" stroke-width="2"/>`,

    // Corner Hex Screws
    `<circle cx="16" cy="16" r="7" fill="url(#svg-chrome-bar)" stroke="#0f172a"/><polygon points="16,13 18.5,14.5 18.5,17.5 16,19 13.5,17.5 13.5,14.5" fill="#0f172a"/>`,
    `<circle cx="524" cy="16" r="7" fill="url(#svg-chrome-bar)" stroke="#0f172a"/><polygon points="524,13 526.5,14.5 526.5,17.5 524,19 521.5,17.5 521.5,14.5" fill="#0f172a"/>`,
    `<circle cx="16" cy="464" r="7" fill="url(#svg-chrome-bar)" stroke="#0f172a"/><polygon points="16,461 18.5,462.5 18.5,465.5 16,467 13.5,465.5 13.5,462.5" fill="#0f172a"/>`,
    `<circle cx="524" cy="464" r="7" fill="url(#svg-chrome-bar)" stroke="#0f172a"/><polygon points="524,461 526.5,462.5 526.5,465.5 524,467 521.5,465.5 521.5,462.5" fill="#0f172a"/>`,

    // Stamped Placard at Top with Riveted Corners
    `<rect x="120" y="10" width="300" height="26" rx="3" fill="url(#svg-metal-plate)" stroke="#475569" stroke-width="1.5"/>`,
    `<rect x="120" y="10" width="300" height="26" rx="3" fill="url(#svg-brushed-grain)"/>`,
    `<circle cx="126" cy="23" r="2.5" fill="#1e293b"/>`,
    `<circle cx="414" cy="23" r="2.5" fill="#1e293b"/>`,
    `<text x="270" y="27" text-anchor="middle" fill="#0f172a" font-size="11.5" font-weight="900" letter-spacing="0.1em" font-family="system-ui, sans-serif" style="text-shadow: 0 1px 0 rgba(255,255,255,0.85)">STANDPIPE MANIFOLD &bull; 5,000 PSI</text>`
  ];

  // Digital pressure readouts for Tap 1 and Tap 2
  bits.push(digitalTag(80, 36, "Tap 1", Math.round(drillPipePsi), "psi"));
  bits.push(digitalTag(340, 36, "Tap 2", Math.round(chokePsi), "psi"));

  // Main horizontal manifold header (matching standpipe_manifold_screen.jpg)
  const HEADER = 230, LEFT = 75, RIGHT = 465;
  bits.push(pipe(LEFT, HEADER, RIGHT, HEADER));

  // Vertical pipe lines:
  // 1. Far left vertical line (Bleed / Fill-up line)
  bits.push(pipe(LEFT, HEADER, LEFT, 335));

  // 2. Standpipe riser up to derrick and down to Mud Pump 1
  bits.push(pipe(165, HEADER, 165, 95));        // Riser up to rotary hose / derrick
  bits.push(pipe(165, HEADER, 165, 345));       // Down to MP1

  // 3. Center line: Choke manifold takeoff (labeled C H O K E)
  bits.push(pipe(265, HEADER, 265, 370));
  bits.push(pipe(265, 370, 520, 370));          // Route across to Choke Manifold

  // 4. Kill line takeoff (labeled K I L L)
  bits.push(pipe(365, HEADER, 365, 435));
  bits.push(pipe(340, 435, 520, 435));          // Heavy bottom header: KILL LINE

  // 5. Far right line: Mud Pump 2
  bits.push(pipe(RIGHT, HEADER, RIGHT, 345));   // Down to MP2

  // Labels for lines
  const lbl = (x, y, txt, anchor = "middle") =>
    `<text x="${x}" y="${y}" text-anchor="${anchor}" fill="#cbd5e1" font-size="10"
      font-weight="700" font-family="system-ui, sans-serif">${txt}</text>`;

  bits.push(lbl(165, 88, "TO STANDPIPE (DERRICK)"));
  bits.push(lbl(LEFT, 350, "BLEED / FILL"));
  bits.push(lbl(520, 366, "TO CHOKE MANIFOLD", "end"));
  bits.push(lbl(430, 452, "KILL LINE", "middle"));

  // Vertical text for C H O K E and K I L L lines (exactly as in real screen)
  bits.push(`<g font-size="9" font-weight="700" fill="#cbd5e1" font-family="system-ui, sans-serif" text-anchor="middle">
    <text x="250" y="275">C</text><text x="250" y="290">H</text><text x="250" y="305">O</text><text x="250" y="320">K</text><text x="250" y="335">E</text>
    <text x="350" y="280">K</text><text x="350" y="295">I</text><text x="350" y="310">L</text><text x="350" y="325">L</text>
  </g>`);

  // Sensor taps
  bits.push(`<circle cx="120" cy="${HEADER}" r="7" fill="#dc2626" stroke="#991b1b" stroke-width="2"/>
    <text x="120" y="${HEADER - 11}" text-anchor="middle" fill="#cbd5e1" font-size="9" font-weight="700">TAP 1</text>`);
  bits.push(`<circle cx="365" cy="${HEADER - 45}" r="7" fill="#dc2626" stroke="#991b1b" stroke-width="2"/>
    <line x1="365" y1="${HEADER}" x2="365" y2="${HEADER - 45}" stroke="#dc2626" stroke-width="3"/>
    <text x="365" y="${HEADER - 56}" text-anchor="middle" fill="#cbd5e1" font-size="9" font-weight="700">TAP 2</text>`);

  // The 9 Gate Valves on the Standpipe Manifold
  // Upper vertical valve to derrick
  bits.push(gateValve(165, 140, "standpipe_valve", "Main standpipe valve",
    valveState("standpipe_valve"), true));
  // Far left bleed/fill valve
  bits.push(gateValve(LEFT, 285, "standpipe_bleed_valve", "Standpipe bleed / fill valve",
    valveState("standpipe_bleed_valve"), true));
  // MP1 discharge valve
  bits.push(gateValve(165, 285, "pump_discharge", "MP1 discharge valve",
    valveState("pump_discharge"), true));
  // Header Cross-over 1 (between Tap 1 and Choke takeoff)
  bits.push(gateValve(215, HEADER, "sp_cross_1", "Standpipe cross-over 1",
    valveState("sp_cross_1"), false));
  // Choke line takeoff valve
  bits.push(gateValve(265, 285, "standpipe_to_manifold", "Standpipe to choke line takeoff",
    valveState("standpipe_to_manifold"), true));
  // Header Cross-over 2 (between Choke takeoff and Tap 2)
  bits.push(gateValve(315, HEADER, "sp_cross_2", "Standpipe cross-over 2",
    valveState("sp_cross_2"), false));
  // Kill line takeoff valve
  bits.push(gateValve(365, 285, "pump_to_kill_line", "Standpipe to kill line takeoff",
    valveState("pump_to_kill_line"), true));
  // Header Cross-over 3 (between Tap 2 and MP2)
  bits.push(gateValve(415, HEADER, "sp_cross_3", "Standpipe cross-over 3",
    valveState("sp_cross_3"), false));
  // MP2 discharge valve
  bits.push(gateValve(RIGHT, 285, "mp2_discharge", "MP2 discharge valve",
    valveState("mp2_discharge"), true));

  // Triplex Mud Pumps for MP1 and MP2
  const g = currentGauges || {};
  bits.push(renderMudPumpGraphic(165 - 48, 345, 96, 56, "MP1 (MAIN)", true, g.pump_spm || 0));
  bits.push(renderMudPumpGraphic(RIGHT - 48, 345, 96, 56, "MP2 (AUX)", false, 0));

  svg.innerHTML = bits.join("");
  svg.querySelectorAll(".pv").forEach(g =>
    g.onclick = () => toggleValve(g.dataset.valve));
}

function drawChokeKillManifold() {
  const svg = $("ckmanifold"); if (!svg) return;
  const bits = [
    getSvgMetalDefs(),
    // Heavy industrial steel enclosure
    `<rect width="760" height="380" rx="8" fill="url(#svg-metal-plate)" stroke="#475569" stroke-width="3"/>`,
    `<rect width="760" height="380" rx="8" fill="url(#svg-brushed-grain)"/>`,
    `<rect x="3" y="3" width="754" height="374" rx="7" fill="none" stroke="rgba(255,255,255,0.85)" stroke-width="1.5"/>`,
    `<rect x="6" y="6" width="748" height="368" rx="6" fill="#88939e" fill-opacity="0.12" stroke="#2d3748" stroke-width="2"/>`,

    // Corner Hex Screws
    `<circle cx="16" cy="16" r="7" fill="url(#svg-chrome-bar)" stroke="#0f172a"/><polygon points="16,13 18.5,14.5 18.5,17.5 16,19 13.5,17.5 13.5,14.5" fill="#0f172a"/>`,
    `<circle cx="744" cy="16" r="7" fill="url(#svg-chrome-bar)" stroke="#0f172a"/><polygon points="744,13 746.5,14.5 746.5,17.5 744,19 741.5,17.5 741.5,14.5" fill="#0f172a"/>`,
    `<circle cx="16" cy="364" r="7" fill="url(#svg-chrome-bar)" stroke="#0f172a"/><polygon points="16,361 18.5,362.5 18.5,365.5 16,367 13.5,365.5 13.5,362.5" fill="#0f172a"/>`,
    `<circle cx="744" cy="364" r="7" fill="url(#svg-chrome-bar)" stroke="#0f172a"/><polygon points="744,361 746.5,362.5 746.5,365.5 744,367 741.5,365.5 741.5,362.5" fill="#0f172a"/>`,

    // Stamped Placard at Top with Riveted Corners
    `<rect x="180" y="10" width="400" height="26" rx="3" fill="url(#svg-metal-plate)" stroke="#475569" stroke-width="1.5"/>`,
    `<rect x="180" y="10" width="400" height="26" rx="3" fill="url(#svg-brushed-grain)"/>`,
    `<circle cx="186" cy="23" r="2.5" fill="#1e293b"/>`,
    `<circle cx="574" cy="23" r="2.5" fill="#1e293b"/>`,
    `<text x="380" y="27" text-anchor="middle" fill="#0f172a" font-size="11.5" font-weight="900" letter-spacing="0.1em" font-family="system-ui, sans-serif" style="text-shadow: 0 1px 0 rgba(255,255,255,0.85)">CHOKE AND KILL MANIFOLD</text>`
  ];

  const tag = (x, y, text, anchor = "middle", sz = 10, fill = "#cbd5e1") =>
    `<text x="${x}" y="${y}" text-anchor="${anchor}" fill="${fill}"
      font-size="${sz}" font-weight="700" font-family="system-ui, sans-serif">${text}</text>`;

  // Inlets from stack
  const CHOKE_Y = 85, BYPASS_Y = 185, KILL_Y = 285;
  const INLET_X = 40, TIE_X = 220, DIST_X = 270, OUTLET_X = 540, TERM_X = 730;

  // Pipe routing:
  // Inlets from BOP
  bits.push(pipe(INLET_X, CHOKE_Y, DIST_X, CHOKE_Y));       // Choke line in
  bits.push(pipe(INLET_X, KILL_Y, DIST_X, KILL_Y));         // Kill line in

  // Cross-over vertical tie between Choke and Kill lines
  bits.push(pipe(TIE_X, CHOKE_Y, TIE_X, KILL_Y));
  bits.push(pipe(TIE_X, KILL_Y, TIE_X, 355));               // Bleed line to pits

  // Distribution header across the 3 parallel legs
  bits.push(pipe(DIST_X, CHOKE_Y, DIST_X, KILL_Y));

  // The 3 parallel legs
  bits.push(pipe(DIST_X, CHOKE_Y, OUTLET_X, CHOKE_Y));       // Auto choke leg
  bits.push(pipe(DIST_X, BYPASS_Y, OUTLET_X, BYPASS_Y));     // Emergency bypass leg
  bits.push(pipe(DIST_X, KILL_Y, OUTLET_X, KILL_Y));         // Manual choke leg

  // Downstream collecting header
  bits.push(pipe(OUTLET_X, CHOKE_Y, OUTLET_X, KILL_Y));

  // Three discharge routes out to rig equipment
  bits.push(pipe(OUTLET_X, CHOKE_Y, TERM_X, CHOKE_Y));       // To MGS
  bits.push(pipe(OUTLET_X, BYPASS_Y, TERM_X, BYPASS_Y));     // Direct to Shakers
  bits.push(pipe(OUTLET_X, KILL_Y, TERM_X, KILL_Y));         // To Flare / Overboard

  // Inlet labels
  bits.push(tag(INLET_X, CHOKE_Y - 14, "CHOKE LINE (BOP)", "start"));
  bits.push(tag(INLET_X, KILL_Y - 14, "KILL LINE (BOP)", "start"));
  bits.push(tag(TIE_X, 370, "BLEED TO PITS", "middle", 9, "#475569"));

  // Outlet labels
  bits.push(tag(TERM_X - 6, CHOKE_Y - 12, "TO MUD-GAS SEPARATOR (MGS)", "end"));
  bits.push(tag(TERM_X - 6, BYPASS_Y - 12, "DIRECT TO SHAKERS / PITS", "end"));
  bits.push(tag(TERM_X - 6, KILL_Y - 12, "TO FLARE / OVERBOARD LINE", "end"));

  // Leg section labels
  bits.push(tag(385, CHOKE_Y - 26, "REMOTE AUTO CHOKE LEG", "middle", 10, "#1e3a8a"));
  bits.push(tag(405, BYPASS_Y - 14, "STRAIGHT EMERGENCY BYPASS (PANIC LINE)", "middle", 9, "#991b1b"));
  bits.push(tag(385, KILL_Y - 24, "MANUAL CHOKE LEG", "middle", 10, "#374151"));

  // --- VALVES ---
  // Inlets
  bits.push(gateValve(85, CHOKE_Y, "choke_line_valve", "Choke line HCR valve",
    valveState("choke_line_valve"), false, true));
  bits.push(gateValve(155, CHOKE_Y, "choke_line_to_manifold", "Choke line inlet master",
    valveState("choke_line_to_manifold"), false));

  bits.push(gateValve(85, KILL_Y, "kill_line_valve", "Kill line HCR valve",
    valveState("kill_line_valve"), false, true));
  bits.push(gateValve(155, KILL_Y, "kill_line_to_manifold", "Kill line inlet master",
    valveState("kill_line_to_manifold"), false));

  // Cross-over & Bleed
  bits.push(gateValve(TIE_X, 185, "manifold_crossover", "Kill/Choke manifold cross-over",
    valveState("manifold_crossover"), true));
  bits.push(gateValve(TIE_X, 330, "kill_bleed_valve", "Kill line bleed-off valve",
    valveState("kill_bleed_valve"), true));

  // Leg 1: Remote Hydraulic Choke (Upstream Isolation, Actuated Choke, Downstream Isolation)
  bits.push(gateValve(320, CHOKE_Y, "choke_1_upstream", "Auto choke upstream gate valve",
    valveState("choke_1_upstream"), false));
  bits.push(gateValve(405, CHOKE_Y, "choke_1", "Adjustable hydraulic choke 1",
    valveState("choke_1"), false, true));
  bits.push(gateValve(490, CHOKE_Y, "choke_1_downstream", "Auto choke downstream gate valve",
    valveState("choke_1_downstream"), false));

  // Leg 2: Emergency Straight Bypass
  bits.push(gateValve(405, BYPASS_Y, "choke_bypass", "Choke manifold emergency bypass",
    valveState("choke_bypass"), false));

  // Leg 3: Manual Adjustable Choke (Upstream Isolation, Handwheel Choke, Downstream Isolation)
  bits.push(gateValve(320, KILL_Y, "choke_2_upstream", "Manual choke upstream gate valve",
    valveState("choke_2_upstream"), false));
  bits.push(gateValve(405, KILL_Y, "choke_2", "Adjustable manual choke 2",
    valveState("choke_2"), false, false));
  bits.push(gateValve(490, KILL_Y, "choke_2_downstream", "Manual choke downstream gate valve",
    valveState("choke_2_downstream"), false));

  // Downstream Discharge Routing Valves
  bits.push(gateValve(600, CHOKE_Y, "to_mgs_valve", "Manifold to Mud-Gas Separator",
    valveState("to_mgs_valve"), false));
  bits.push(gateValve(600, BYPASS_Y, "to_shakers_valve", "Manifold direct to shakers",
    valveState("to_shakers_valve"), false));
  bits.push(gateValve(600, KILL_Y, "to_flare_valve", "Manifold to emergency flare line",
    valveState("to_flare_valve"), false));

  // Choke position badge
  bits.push(`<rect x="330" y="${CHOKE_Y + 16}" width="150" height="24" rx="3" fill="#0b0f14" stroke="#334155" stroke-width="1.5"/>`);
  bits.push(`<text x="405" y="${CHOKE_Y + 32}" text-anchor="middle" fill="#5df08a" font-size="11" font-weight="700" font-family="Consolas, monospace">POS: ${chokePercent.toFixed(1)}%</text>`);

  svg.innerHTML = bits.join("");
  svg.querySelectorAll(".pv").forEach(g =>
    g.onclick = () => toggleValve(g.dataset.valve));
}

/* ------------------------- BOP control panels -------------------------- */
/* Rig BOP control systems:
   1. Surface: Classic remote air/hydraulic control console.
   2. Subsea: Deepwater electro-hydraulic MUX control & monitoring terminal. */
