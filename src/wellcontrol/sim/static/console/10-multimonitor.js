
/* ----------------------- multi-monitor cockpit support -------------------- */
function getPopoutUrl(screenName) {
  const base = window.location.origin + window.location.pathname;
  return `${base}?session=${encodeURIComponent(sessionId || "")}&screen=${encodeURIComponent(screenName)}&popout=1`;
}

function popOutScreen(screenName) {
  if (!sessionId) return;
  const w = 1180;
  const h = 820;
  const left = Math.max(0, (window.screenX || window.screenLeft || 0) + 40);
  const top = Math.max(0, (window.screenY || window.screenTop || 0) + 40);
  const winTitle = `wc_${screenName}_${sessionId}`;
  window.open(
    getPopoutUrl(screenName),
    winTitle,
    `width=${w},height=${h},left=${left},top=${top},menubar=no,toolbar=no,location=no,status=no,resizable=yes`
  );
}

function launch3ScreenSuite() {
  if (!sessionId) return;
  const screenW = window.screen.availWidth || 1920;
  const screenH = window.screen.availHeight || 1080;
  const halfW = Math.floor(screenW / 2);
  const halfH = Math.floor(screenH / 2);

  // Screen 1: Driller Console (Left half, full height)
  window.open(
    getPopoutUrl("driller"),
    `wc_driller_${sessionId}`,
    `width=${halfW},height=${screenH},left=0,top=0,menubar=no,toolbar=no,location=no,status=no,resizable=yes`
  );

  // Screen 2: Choke Panel (Top Right)
  window.open(
    getPopoutUrl("choke"),
    `wc_choke_${sessionId}`,
    `width=${halfW},height=${halfH},left=${halfW},top=0,menubar=no,toolbar=no,location=no,status=no,resizable=yes`
  );

  // Screen 3: Manifolds & P&ID (Bottom Right)
  window.open(
    getPopoutUrl("manifolds"),
    `wc_manifolds_${sessionId}`,
    `width=${halfW},height=${halfH},left=${halfW},top=${halfH},menubar=no,toolbar=no,location=no,status=no,resizable=yes`
  );
}

/* Cross-window BroadcastChannel sync */
let cockpitChannel = null;
try {
  if (typeof BroadcastChannel !== "undefined") {
    cockpitChannel = new BroadcastChannel("wellcontrol_cockpit_sync");
    cockpitChannel.onmessage = (event) => {
      const data = event.data;
      if (!data) return;
      if (data.sessionId && sessionId && data.sessionId !== sessionId) return;
      if (data.type === "state_change") {
        poll();
      } else if (data.type === "restart") {
        if (data.sessionId && data.sessionId !== sessionId) {
          sessionId = data.sessionId;
        }
        poll();
      }
    };
  }
} catch (e) {
  console.warn("BroadcastChannel not active:", e);
}

function notifyCockpitState(type = "state_change", extra = {}) {
  if (cockpitChannel) {
    try {
      cockpitChannel.postMessage({ type, sessionId, ...extra });
    } catch (e) {}
  }
}

function applyPopoutMode(screenName) {
  document.body.classList.add("is-popout");
  const popBanner = $("popout-banner");
  if (popBanner) popBanner.style.display = "flex";
  switchScreen(screenName);
}

// Multi-monitor dropdown wiring
const btnMulti = $("btn-multimonitor");
const menuMulti = $("multimonitor-menu");
if (btnMulti && menuMulti) {
  btnMulti.onclick = (e) => {
    e.stopPropagation();
    menuMulti.style.display = menuMulti.style.display === "none" ? "flex" : "none";
  };
  document.addEventListener("click", (e) => {
    if (!menuMulti.contains(e.target) && e.target !== btnMulti) {
      menuMulti.style.display = "none";
    }
  });
}
if ($("mm-launch-suite")) {
  $("mm-launch-suite").onclick = () => {
    launch3ScreenSuite();
    if (menuMulti) menuMulti.style.display = "none";
  };
}
document.querySelectorAll(".mm-item[data-pop]").forEach(b => {
  b.onclick = () => {
    popOutScreen(b.dataset.pop);
    if (menuMulti) menuMulti.style.display = "none";
  };
});
if ($("btn-popout-current")) {
  $("btn-popout-current").onclick = () => {
    popOutScreen(screen || "driller");
  };
}

// Popout banner buttons
if ($("popout-btn-audio")) $("popout-btn-audio").onclick = toggleAudio;
if ($("popout-btn-fullscreen")) {
  $("popout-btn-fullscreen").onclick = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
    } else {
      document.exitFullscreen().catch(() => {});
    }
  };
}
if ($("popout-btn-tabs")) {
  $("popout-btn-tabs").onclick = () => {
    $("tabs").classList.toggle("revealed");
  };
}
if ($("popout-btn-close")) {
  $("popout-btn-close").onclick = () => window.close();
}
