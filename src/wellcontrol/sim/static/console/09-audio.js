
/* -------------------------- procedural audio engine ----------------------- */
let audioCtx = null;
let audioEnabled = false;
let alarmAnnunciatorMuted = false;
let lastPumpStrokeTime = 0;
let chokeFilterNode = null;
let chokeGainNode = null;
let alarmInterval = null;

function initAudio() {
  if (audioCtx) return;
  const AudioContext = window.AudioContext || window.webkitAudioContext;
  if (!AudioContext) return;
  audioCtx = new AudioContext();

  // Create continuous white noise generator for choke fluid/gas shearing
  const bufferSize = audioCtx.sampleRate * 2;
  const noiseBuffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
  const output = noiseBuffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i++) {
    output[i] = Math.random() * 2 - 1;
  }
  const whiteNoise = audioCtx.createBufferSource();
  whiteNoise.buffer = noiseBuffer;
  whiteNoise.loop = true;

  chokeFilterNode = audioCtx.createBiquadFilter();
  chokeFilterNode.type = "bandpass";
  chokeFilterNode.frequency.value = 1200;
  chokeFilterNode.Q.value = 1.8;

  chokeGainNode = audioCtx.createGain();
  chokeGainNode.gain.value = 0.0;

  whiteNoise.connect(chokeFilterNode);
  chokeFilterNode.connect(chokeGainNode);
  chokeGainNode.connect(audioCtx.destination);
  whiteNoise.start(0);
}

let rigEngineGain = null, rigEngineOsc1 = null, rigEngineOsc2 = null;

function startRigEngineAudio() {
  if (!audioEnabled || !audioCtx || rigEngineGain) return;
  try {
    const now = audioCtx.currentTime;
    rigEngineGain = audioCtx.createGain();
    rigEngineGain.gain.setValueAtTime(0.001, now);
    rigEngineGain.gain.linearRampToValueAtTime(0.026, now + 1.2);
    rigEngineGain.connect(audioCtx.destination);

    // 58 Hz primary hum & 116 Hz 2nd harmonic (generator drone)
    rigEngineOsc1 = audioCtx.createOscillator();
    rigEngineOsc1.type = "triangle";
    rigEngineOsc1.frequency.setValueAtTime(58, now);

    rigEngineOsc2 = audioCtx.createOscillator();
    rigEngineOsc2.type = "sine";
    rigEngineOsc2.frequency.setValueAtTime(116, now);

    const filter = audioCtx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(130, now);

    rigEngineOsc1.connect(filter);
    rigEngineOsc2.connect(filter);
    filter.connect(rigEngineGain);

    rigEngineOsc1.start(now);
    rigEngineOsc2.start(now);
  } catch (_) {}
}

function stopRigEngineAudio() {
  if (!rigEngineGain || !audioCtx) return;
  try {
    const now = audioCtx.currentTime;
    rigEngineGain.gain.linearRampToValueAtTime(0.0001, now + 0.4);
    setTimeout(() => {
      try {
        if (rigEngineOsc1) { rigEngineOsc1.stop(); rigEngineOsc1.disconnect(); rigEngineOsc1 = null; }
        if (rigEngineOsc2) { rigEngineOsc2.stop(); rigEngineOsc2.disconnect(); rigEngineOsc2 = null; }
        if (rigEngineGain) { rigEngineGain.disconnect(); rigEngineGain = null; }
      } catch (_) {}
    }, 450);
  } catch (_) {}
}

function toggleAudio() {
  if (!audioCtx) initAudio();
  if (audioCtx && audioCtx.state === "suspended") {
    audioCtx.resume();
  }
  audioEnabled = !audioEnabled;
  if ($("btn-audio")) {
    $("btn-audio").textContent = audioEnabled ? "🔊 Rig Audio: ON" : "🔇 Rig Audio: OFF";
    $("btn-audio").style.borderColor = audioEnabled ? "var(--good)" : "#3e4c5b";
  }
  if (audioEnabled) {
    startRigEngineAudio();
  } else {
    stopRigEngineAudio();
    if (chokeGainNode && audioCtx) {
      chokeGainNode.gain.linearRampToValueAtTime(0, audioCtx.currentTime + 0.1);
    }
    playAlarmSiren(false);
  }
}

function playPumpStroke() {
  if (!audioEnabled || !audioCtx) return;
  const now = audioCtx.currentTime;

  try {
    // Layer 1: Sub-bass fluid pressure compression wave (triplex piston displacement)
    const osc1 = audioCtx.createOscillator();
    const gain1 = audioCtx.createGain();
    const filter1 = audioCtx.createBiquadFilter();

    osc1.type = "sine";
    osc1.frequency.setValueAtTime(56, now);
    osc1.frequency.exponentialRampToValueAtTime(24, now + 0.18);

    filter1.type = "lowpass";
    filter1.frequency.setValueAtTime(130, now);

    gain1.gain.setValueAtTime(0.5, now);
    gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.22);

    osc1.connect(filter1);
    filter1.connect(gain1);
    gain1.connect(audioCtx.destination);
    osc1.start(now);
    osc1.stop(now + 0.24);

    // Layer 2: Mechanical steel valve-seat clack (spring-loaded suction/discharge valve snap)
    const osc2 = audioCtx.createOscillator();
    const gain2 = audioCtx.createGain();
    const filter2 = audioCtx.createBiquadFilter();

    osc2.type = "triangle";
    osc2.frequency.setValueAtTime(860, now);
    osc2.frequency.exponentialRampToValueAtTime(320, now + 0.045);

    filter2.type = "bandpass";
    filter2.frequency.setValueAtTime(920, now);
    filter2.Q.value = 2.8;

    gain2.gain.setValueAtTime(0.3, now);
    gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.055);

    osc2.connect(filter2);
    filter2.connect(gain2);
    gain2.connect(audioCtx.destination);
    osc2.start(now);
    osc2.stop(now + 0.065);

    // Layer 3: High-pressure fluid pulse surge
    const bufSize = Math.floor(audioCtx.sampleRate * 0.08);
    const noiseBuf = audioCtx.createBuffer(1, bufSize, audioCtx.sampleRate);
    const out = noiseBuf.getChannelData(0);
    for (let i = 0; i < bufSize; i++) out[i] = Math.random() * 2 - 1;
    const noiseSrc = audioCtx.createBufferSource();
    noiseSrc.buffer = noiseBuf;
    const noiseFilt = audioCtx.createBiquadFilter();
    noiseFilt.type = "bandpass";
    noiseFilt.frequency.setValueAtTime(380, now);
    noiseFilt.Q.value = 1.4;
    const noiseGain = audioCtx.createGain();
    noiseGain.gain.setValueAtTime(0.2, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);

    noiseSrc.connect(noiseFilt);
    noiseFilt.connect(noiseGain);
    noiseGain.connect(audioCtx.destination);
    noiseSrc.start(now);
  } catch (_) {}
}

function playBopClunk() {
  if (!audioEnabled || !audioCtx) return;
  // Stage 1: High-pressure hydraulic rush through lines
  playHydraulicWhoosh();

  // Stage 2: Heavy forging steel ram collision impact (4-ton solid block ram closure)
  const now = audioCtx.currentTime + 0.07;
  try {
    const osc1 = audioCtx.createOscillator();
    const osc2 = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    const filter = audioCtx.createBiquadFilter();

    osc1.type = "triangle";
    osc2.type = "sawtooth";
    osc1.frequency.setValueAtTime(145, now);
    osc1.frequency.exponentialRampToValueAtTime(34, now + 0.28);
    osc2.frequency.setValueAtTime(290, now);
    osc2.frequency.exponentialRampToValueAtTime(65, now + 0.22);

    filter.type = "lowpass";
    filter.frequency.setValueAtTime(340, now);

    gain.gain.setValueAtTime(0.55, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(audioCtx.destination);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + 0.36);
    osc2.stop(now + 0.36);
  } catch (_) {}
}

function playValveHandwheelTurn() {
  if (!audioEnabled || !audioCtx) return;
  const now = audioCtx.currentTime;
  try {
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(380, now);
    osc.frequency.exponentialRampToValueAtTime(110, now + 0.08);
    gain.gain.setValueAtTime(0.35, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(now);
    osc.stop(now + 0.1);
  } catch (_) {}
}

function playAccumPumpChuff() {
  if (!audioEnabled || !audioCtx) return;
  const now = audioCtx.currentTime;
  try {
    // Air exhaust puff: bandpass noise
    const bufSize = Math.floor(audioCtx.sampleRate * 0.12);
    const noiseBuf = audioCtx.createBuffer(1, bufSize, audioCtx.sampleRate);
    const out = noiseBuf.getChannelData(0);
    for (let i = 0; i < bufSize; i++) out[i] = Math.random() * 2 - 1;
    const noiseSrc = audioCtx.createBufferSource();
    noiseSrc.buffer = noiseBuf;
    const nFilt = audioCtx.createBiquadFilter();
    nFilt.type = "bandpass";
    nFilt.frequency.setValueAtTime(1800, now);
    const nGain = audioCtx.createGain();
    nGain.gain.setValueAtTime(0.12, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    noiseSrc.connect(nFilt);
    nFilt.connect(nGain);
    nGain.connect(audioCtx.destination);
    noiseSrc.start(now);

    // Piston reversal metallic stroke
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(320, now + 0.035);
    gain.gain.setValueAtTime(0.08, now + 0.035);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(now + 0.035);
    osc.stop(now + 0.1);
  } catch (_) {}
}

function playSwitchClick() {
  if (!audioEnabled || !audioCtx) return;
  const now = audioCtx.currentTime;
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = "sine";
  osc.frequency.setValueAtTime(1400, now);
  osc.frequency.exponentialRampToValueAtTime(320, now + 0.04);
  gain.gain.setValueAtTime(0.35, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
  osc.connect(gain);
  gain.connect(audioCtx.destination);
  osc.start(now);
  osc.stop(now + 0.06);
}

function playGuardSnap() {
  if (!audioEnabled || !audioCtx) return;
  const now = audioCtx.currentTime;
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = "triangle";
  osc.frequency.setValueAtTime(800, now);
  osc.frequency.exponentialRampToValueAtTime(160, now + 0.08);
  gain.gain.setValueAtTime(0.45, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
  osc.connect(gain);
  gain.connect(audioCtx.destination);
  osc.start(now);
  osc.stop(now + 0.1);
}

function playInterlockBuzz() {
  if (!audioEnabled || !audioCtx) return;
  const now = audioCtx.currentTime;
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = "sawtooth";
  osc.frequency.setValueAtTime(180, now);
  gain.gain.setValueAtTime(0.2, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
  osc.connect(gain);
  gain.connect(audioCtx.destination);
  osc.start(now);
  osc.stop(now + 0.24);
}

function playHydraulicWhoosh() {
  if (!audioEnabled || !audioCtx) return;
  const now = audioCtx.currentTime;
  const bufferSize = audioCtx.sampleRate * 0.35;
  const noiseBuffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
  const out = noiseBuffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i++) out[i] = Math.random() * 2 - 1;
  const whiteNoise = audioCtx.createBufferSource();
  whiteNoise.buffer = noiseBuffer;
  const filter = audioCtx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.setValueAtTime(950, now);
  filter.frequency.exponentialRampToValueAtTime(260, now + 0.3);
  const gain = audioCtx.createGain();
  gain.gain.setValueAtTime(0.3, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
  whiteNoise.connect(filter);
  filter.connect(gain);
  gain.connect(audioCtx.destination);
  whiteNoise.start(now);
}

function playRigHorn() {
  if (!audioEnabled || !audioCtx) return;
  const now = audioCtx.currentTime;
  try {
    // 3-tone offshore air horn chord: 155 Hz, 233 Hz, 311 Hz (Kahlenberg air horn)
    const freqs = [155, 233, 311];
    const hornGain = audioCtx.createGain();
    hornGain.gain.setValueAtTime(0.001, now);
    hornGain.gain.linearRampToValueAtTime(0.35, now + 0.05);
    hornGain.gain.setValueAtTime(0.35, now + 0.7);
    hornGain.gain.exponentialRampToValueAtTime(0.001, now + 1.25);
    hornGain.connect(audioCtx.destination);

    freqs.forEach(f => {
      const osc = audioCtx.createOscillator();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(f, now);
      osc.frequency.linearRampToValueAtTime(f * 0.985, now + 1.2);
      const filter = audioCtx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(950, now);
      osc.connect(filter);
      filter.connect(hornGain);
      osc.start(now);
      osc.stop(now + 1.25);
    });

    // Compressed air blast throat rush
    const bufSize = Math.floor(audioCtx.sampleRate * 0.35);
    const noiseBuf = audioCtx.createBuffer(1, bufSize, audioCtx.sampleRate);
    const out = noiseBuf.getChannelData(0);
    for (let i = 0; i < bufSize; i++) out[i] = Math.random() * 2 - 1;
    const noiseSrc = audioCtx.createBufferSource();
    noiseSrc.buffer = noiseBuf;
    const nFilt = audioCtx.createBiquadFilter();
    nFilt.type = "bandpass";
    nFilt.frequency.setValueAtTime(1400, now);
    nFilt.Q.value = 1.8;
    const nGain = audioCtx.createGain();
    nGain.gain.setValueAtTime(0.14, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
    noiseSrc.connect(nFilt);
    nFilt.connect(nGain);
    nGain.connect(hornGain);
    noiseSrc.start(now);
  } catch (_) {}
}

let chokeHissNode = null, chokeHissGain = null;
function startChokeHiss() {
  if (!audioEnabled || !audioCtx || chokeHissNode) return;
  const bufferSize = audioCtx.sampleRate * 2;
  const noiseBuffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
  const out = noiseBuffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i++) out[i] = Math.random() * 2 - 1;
  chokeHissNode = audioCtx.createBufferSource();
  chokeHissNode.buffer = noiseBuffer;
  chokeHissNode.loop = true;
  const filter = audioCtx.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.setValueAtTime(1100, audioCtx.currentTime);
  chokeHissGain = audioCtx.createGain();
  chokeHissGain.gain.setValueAtTime(0.01, audioCtx.currentTime);
  chokeHissGain.gain.linearRampToValueAtTime(0.18, audioCtx.currentTime + 0.08);
  chokeHissNode.connect(filter);
  filter.connect(chokeHissGain);
  chokeHissGain.connect(audioCtx.destination);
  chokeHissNode.start();
}

function stopChokeHiss() {
  if (!chokeHissNode || !chokeHissGain || !audioCtx) return;
  const now = audioCtx.currentTime;
  chokeHissGain.gain.linearRampToValueAtTime(0.001, now + 0.08);
  setTimeout(() => {
    if (chokeHissNode) {
      try { chokeHissNode.stop(); chokeHissNode.disconnect(); } catch (_) {}
      chokeHissNode = null; chokeHissGain = null;
    }
  }, 100);
}

function playAlarmSiren(on) {
  if (!audioEnabled || !audioCtx || alarmAnnunciatorMuted) {
    if (alarmInterval) { clearInterval(alarmInterval); alarmInterval = null; }
    return;
  }
  if (!on) {
    if (alarmInterval) { clearInterval(alarmInterval); alarmInterval = null; }
    return;
  }
  if (alarmInterval) return; // already active

  let toggle = false;
  alarmInterval = setInterval(() => {
    if (!audioEnabled || !audioCtx || alarmAnnunciatorMuted) {
      if (alarmInterval) { clearInterval(alarmInterval); alarmInterval = null; }
      return;
    }
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    const filter = audioCtx.createBiquadFilter();

    // 2-Tone annunciator chime (780 Hz & 580 Hz with bandpass resonance)
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(toggle ? 780 : 580, now);

    filter.type = "bandpass";
    filter.frequency.setValueAtTime(700, now);
    filter.Q.value = 2.4;

    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(now);
    osc.stop(now + 0.18);
    toggle = !toggle;
  }, 260);
}

function updateAudioTelemetry(g) {
  if (!audioEnabled || !audioCtx) return;

  // 1. Mud pump cadence
  const spm = g.pump_spm || 0;
  if (spm > 0 && g.speed > 0) {
    const intervalSec = Math.max(0.12, (60.0 / spm) / Math.max(1, Math.min(g.speed, 20)));
    const nowWall = Date.now();
    if (nowWall - lastPumpStrokeTime >= intervalSec * 1000) {
      lastPumpStrokeTime = nowWall;
      playPumpStroke();
    }
  }

  // 2. Choke flow hiss
  if (chokeGainNode && chokeFilterNode) {
    const chk = g.choke_percent || 0;
    const csg = g.casing_psi || 0;
    const dp = g.drill_pipe_psi || 0;
    const pDrop = g.reverse_circulating ? dp : csg;
    const onChoke = (g.returns || "").indexOf("choke") >= 0;

    if (chk > 0 && pDrop > 20 && onChoke) {
      const targetGain = Math.min(0.25, (chk / 100) * (pDrop / 1500) * 0.25);
      chokeGainNode.gain.linearRampToValueAtTime(targetGain, audioCtx.currentTime + 0.15);

      const targetFreq = g.gas_at_surface ? 2400 : 1200;
      chokeFilterNode.frequency.linearRampToValueAtTime(targetFreq, audioCtx.currentTime + 0.2);
    } else {
      chokeGainNode.gain.linearRampToValueAtTime(0.0, audioCtx.currentTime + 0.15);
    }
  }

  // 3. Critical alarm siren
  const hasAlarm = (g.bottomhole_psi && g.formation_psi && Math.abs(g.bottomhole_psi - g.formation_psi) > 200) ||
                   (g.frac_psi && g.shoe_psi && g.shoe_psi >= g.frac_psi - 50);
  playAlarmSiren(hasAlarm);
}

if ($("btn-audio")) {
  $("btn-audio").onclick = toggleAudio;
}
