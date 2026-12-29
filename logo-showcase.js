(() => {
  'use strict';

  /* ==========================================================================
     FORJA MESETA v16 — logo-showcase.js (IIFE aislado, solo lectura)
     - Cinemática volcánica a pantalla completa al pulsar cualquier emblema
       con [data-logo-showcase="true"] (puerta, acceso, cabecera, templo).
     - Motor Canvas 2D fotorrealista (mix-blend-mode: screen) mapeado
       pixel-locked (cover 1344×756) sobre assets/showcase-lava-bg.jpg:
       cascadas laterales con gotas y salpicaduras, ríos de lava del suelo,
       rejilla trasera con calima, luz cálida rebotada, pulso ígneo inicial
       y tormenta de brasas incandescentes ascendentes con estelas sutiles.
     - Reflejos metálicos interactivos en escritorio (--sc-rx/ry/gx/gy).
     - Paisaje sonoro suave de lava borboteando (Web Audio API puro, <= 0.08).
     - Cero mutaciones de almacenamiento, cero red, cero inserción HTML cruda.
     ========================================================================== */

  const DATA_STORAGE_KEY = 'libreta_meseta_v1';
  const TRIGGER_SELECTOR = '[data-logo-showcase="true"]';
  const CLOSE_FADE_MS = 240;
  const CLOSE_WATCHDOG_MS = 420;
  const CLOSE_REDUCED_MS = 140;
  const CLOSE_REDUCED_WATCHDOG_MS = 280;
  const AUDIO_MASTER_CEILING = 0.08;
  const AUDIO_FADE_OUT_SEC = 0.2;
  const AUDIO_HIDDEN_FADE_OUT_SEC = 0.04;
  const AUDIO_CLEANUP_MS = 230;
  const NOISE_BUFFER_SEC = 0.8;
  const MOBILE_FRAME_INTERVAL_MS = 30;
  const MAX_TILT_DEG = 3.5;
  const REST_GX = 50;
  const REST_GY = 34;

  const LAVA_IMG_RATIO = 1344 / 756;
  const DESKTOP_EMBER_COUNT = 72;
  const MOBILE_EMBER_COUNT = 26;
  const BASIN_SPARK_COUNT = 12;

  // Coordenadas normalizadas [0..1] pixel-locked sobre showcase-lava-bg.jpg (1344×756)
  const LAVA_CASCADES = [
    {
      spout: [0.068, 0.47],
      ctrl: [0.084, 0.515],
      basin: [0.09, 0.592],
      glow: [0.092, 0.59],
      grateBounce: [0.078, 0.515],
      phase: 0.0,
    },
    {
      spout: [0.93, 0.475],
      ctrl: [0.916, 0.518],
      basin: [0.91, 0.592],
      glow: [0.908, 0.59],
      grateBounce: [0.922, 0.515],
      phase: 2.35,
    },
  ];

  const LAVA_TRENCHES = {
    leftFar: [
      [0.405, 0.6],
      [0.438, 0.6],
      [0.422, 0.635],
      [0.398, 0.635],
    ],
    leftFg: [
      [0.308, 0.755],
      [0.365, 0.755],
      [0.265, 1.0],
      [0.145, 1.0],
    ],
    rightFar: [
      [0.562, 0.6],
      [0.595, 0.6],
      [0.602, 0.635],
      [0.578, 0.635],
    ],
    rightFg: [
      [0.635, 0.755],
      [0.692, 0.755],
      [0.855, 1.0],
      [0.735, 1.0],
    ],
  };

  const LAVA_REAR_GRATE = {
    x0: 0.405,
    x1: 0.595,
    y: 0.575,
    hazeTopY: 0.475,
    hazeBotY: 0.586,
  };

  const CASCADE_BEADS = [
    { offset: 0.01, speed: 0.52, size: 1.18, bright: 0.94, hot: true },
    { offset: 0.1, speed: 0.66, size: 0.86, bright: 0.82, hot: false },
    { offset: 0.19, speed: 0.56, size: 1.08, bright: 0.9, hot: true },
    { offset: 0.28, speed: 0.72, size: 0.78, bright: 0.78, hot: false },
    { offset: 0.37, speed: 0.5, size: 1.26, bright: 0.96, hot: true },
    { offset: 0.46, speed: 0.62, size: 0.92, bright: 0.84, hot: false },
    { offset: 0.55, speed: 0.47, size: 1.14, bright: 0.92, hot: true },
    { offset: 0.64, speed: 0.68, size: 0.84, bright: 0.8, hot: false },
    { offset: 0.73, speed: 0.54, size: 1.2, bright: 0.95, hot: true },
    { offset: 0.82, speed: 0.6, size: 0.9, bright: 0.82, hot: false },
    { offset: 0.9, speed: 0.49, size: 1.1, bright: 0.9, hot: true },
    { offset: 0.97, speed: 0.64, size: 0.82, bright: 0.78, hot: false },
  ];

  const FG_RIVER_CELLS = [
    { uBase: 0.26, vOffset: 0.03, speed: 0.056, swayAmp: 0.09, swayFreq: 0.7, size: 1.08, phase: 0.3, hot: true },
    { uBase: 0.52, vOffset: 0.11, speed: 0.088, swayAmp: 0.12, swayFreq: 0.9, size: 1.28, phase: 1.7, hot: true },
    { uBase: 0.74, vOffset: 0.2, speed: 0.06, swayAmp: 0.08, swayFreq: 0.65, size: 0.98, phase: 2.9, hot: false },
    { uBase: 0.4, vOffset: 0.29, speed: 0.08, swayAmp: 0.13, swayFreq: 0.85, size: 1.2, phase: 4.1, hot: true },
    { uBase: 0.64, vOffset: 0.38, speed: 0.072, swayAmp: 0.11, swayFreq: 0.75, size: 1.12, phase: 5.2, hot: false },
    { uBase: 0.22, vOffset: 0.47, speed: 0.052, swayAmp: 0.07, swayFreq: 0.6, size: 0.95, phase: 0.9, hot: false },
    { uBase: 0.5, vOffset: 0.56, speed: 0.092, swayAmp: 0.14, swayFreq: 0.95, size: 1.32, phase: 2.2, hot: true },
    { uBase: 0.77, vOffset: 0.65, speed: 0.058, swayAmp: 0.09, swayFreq: 0.72, size: 1.0, phase: 3.6, hot: false },
    { uBase: 0.36, vOffset: 0.74, speed: 0.078, swayAmp: 0.11, swayFreq: 0.82, size: 1.18, phase: 4.8, hot: true },
    { uBase: 0.6, vOffset: 0.83, speed: 0.068, swayAmp: 0.1, swayFreq: 0.78, size: 1.08, phase: 5.9, hot: true },
    { uBase: 0.46, vOffset: 0.91, speed: 0.084, swayAmp: 0.12, swayFreq: 0.88, size: 1.22, phase: 1.2, hot: true },
    { uBase: 0.7, vOffset: 0.97, speed: 0.062, swayAmp: 0.08, swayFreq: 0.7, size: 1.02, phase: 3.1, hot: false },
  ];

  const FAR_GRATE_CELLS = [
    { uBase: 0.3, vOffset: 0.08, speed: 0.078, size: 1.05, phase: 0.4, hot: true },
    { uBase: 0.66, vOffset: 0.34, speed: 0.094, size: 1.18, phase: 2.1, hot: true },
    { uBase: 0.46, vOffset: 0.6, speed: 0.086, size: 0.98, phase: 3.8, hot: false },
    { uBase: 0.56, vOffset: 0.86, speed: 0.072, size: 1.1, phase: 5.1, hot: true },
  ];

  const REAR_EMBERS = [
    { u: 0.08, freq: 1.1, phase: 0.2, width: 0.14, hot: false },
    { u: 0.22, freq: 1.45, phase: 1.5, width: 0.16, hot: true },
    { u: 0.37, freq: 0.95, phase: 2.8, width: 0.17, hot: true },
    { u: 0.51, freq: 1.3, phase: 4.0, width: 0.19, hot: true },
    { u: 0.66, freq: 1.05, phase: 5.3, width: 0.16, hot: true },
    { u: 0.8, freq: 1.5, phase: 0.9, width: 0.15, hot: false },
    { u: 0.93, freq: 1.2, phase: 3.1, width: 0.13, hot: true },
  ];

  // ---------------------------------------------------------------------------
  // 1. Utilidades puras y detección de entorno
  // ---------------------------------------------------------------------------
  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function smoothstep(edge0, edge1, x) {
    if (edge1 === edge0) return x < edge0 ? 0 : 1;
    const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
    return t * t * (3 - 2 * t);
  }

  function createMediaQuery(query) {
    if (typeof window.matchMedia === 'function') {
      return window.matchMedia(query);
    }
    return {
      matches: false,
      addEventListener: null,
      addListener: null,
    };
  }

  function listenMediaQuery(mq, handler) {
    if (!mq) return;
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', handler);
    } else if (typeof mq.addListener === 'function') {
      mq.addListener(handler);
    }
  }

  const finePointerMQ = createMediaQuery('(hover: hover) and (pointer: fine)');
  const coarsePointerMQ = createMediaQuery('(pointer: coarse)');
  const reducedMotionMQ = createMediaQuery('(prefers-reduced-motion: reduce)');

  function isDesktopTiltAllowed() {
    return Boolean(finePointerMQ.matches && !reducedMotionMQ.matches);
  }

  function isCompactOrCoarse(w) {
    return Boolean(coarsePointerMQ.matches || w < 720);
  }

  function readStoredSoundAllowed() {
    try {
      const raw = window.localStorage.getItem(DATA_STORAGE_KEY);
      if (!raw) return true;
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && parsed.soundEnabled === false) {
        return false;
      }
      return true;
    } catch {
      return true;
    }
  }

  function isSoundAllowed() {
    const toggle = document.getElementById('sound-toggle');
    if (toggle && !toggle.checked) return false;

    const headerBtn = document.getElementById('header-sound-btn');
    if (
      headerBtn &&
      (headerBtn.classList.contains('is-muted') ||
        headerBtn.getAttribute('aria-pressed') === 'false')
    ) {
      return false;
    }

    return readStoredSoundAllowed();
  }

  // ---------------------------------------------------------------------------
  // 2. Motor Web Audio: lava borboteando suave (<= 0.08 techo maestro)
  // ---------------------------------------------------------------------------
  let audioCtx = null;
  let pendingResumePromise = null;
  let sharedNoiseBuffer = null;
  let prewarmedNoiseSamples = null;
  let noisePrewarmScheduled = false;
  let silentUnlockBuffer = null;
  let activeAudioSession = null;
  let audioStartToken = 0;

  function needsAudioResume(ctx) {
    return Boolean(ctx && (ctx.state === 'suspended' || ctx.state === 'interrupted'));
  }

  function scheduleNoisePrewarm() {
    if (prewarmedNoiseSamples || noisePrewarmScheduled) return;
    noisePrewarmScheduled = true;
    const fill = () => {
      noisePrewarmScheduled = false;
      if (prewarmedNoiseSamples) return;
      const len = Math.floor(48000 * NOISE_BUFFER_SEC);
      const samples = new Float32Array(len);
      for (let i = 0; i < len; i++) {
        samples[i] = Math.random() * 2 - 1;
      }
      prewarmedNoiseSamples = samples;
    };
    if (typeof window.requestIdleCallback === 'function') {
      window.requestIdleCallback(fill, { timeout: 300 });
    } else {
      window.setTimeout(fill, 80);
    }
  }

  function triggerSilentUnlockPulse(ctx) {
    if (!ctx) return;
    try {
      if (!silentUnlockBuffer || silentUnlockBuffer.sampleRate !== ctx.sampleRate) {
        silentUnlockBuffer = ctx.createBuffer(1, 1, ctx.sampleRate);
      }
      const src = ctx.createBufferSource();
      src.buffer = silentUnlockBuffer;
      src.connect(ctx.destination);
      src.onended = () => {
        try {
          src.disconnect();
        } catch {
          // ignore
        }
      };
      src.start(0);
    } catch {
      // ignore unlock errors
    }
  }

  function ensureAudioContext(fromUserGesture) {
    try {
      if (!audioCtx) {
        const Ctor = window.AudioContext || window.webkitAudioContext;
        if (!Ctor) return null;
        audioCtx = new Ctor();
      }
      if (fromUserGesture) {
        triggerSilentUnlockPulse(audioCtx);
      }
      if (needsAudioResume(audioCtx)) {
        const p = audioCtx.resume();
        if (p && typeof p.then === 'function') {
          const tracked = p.then(
            () => {
              if (pendingResumePromise === tracked) pendingResumePromise = null;
            },
            () => {
              if (pendingResumePromise === tracked) pendingResumePromise = null;
            }
          );
          pendingResumePromise = tracked;
        }
      }
      return audioCtx;
    } catch {
      return null;
    }
  }

  function suspendAudioContextIfRunning() {
    if (!audioCtx) return;
    try {
      if (audioCtx.state === 'running' && typeof audioCtx.suspend === 'function') {
        const p = audioCtx.suspend();
        if (p && typeof p.catch === 'function') p.catch(() => {});
      }
    } catch {
      // ignore suspend error
    }
  }

  function getNoiseBuffer(ctx) {
    if (sharedNoiseBuffer && sharedNoiseBuffer.sampleRate === ctx.sampleRate) {
      return sharedNoiseBuffer;
    }
    const len = Math.max(1, Math.floor(ctx.sampleRate * NOISE_BUFFER_SEC));
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    if (prewarmedNoiseSamples && prewarmedNoiseSamples.length > 0) {
      const src = prewarmedNoiseSamples;
      if (src.length >= len) {
        data.set(src.subarray(0, len));
      } else {
        let offset = 0;
        while (offset < len) {
          const chunk = Math.min(src.length, len - offset);
          data.set(src.subarray(0, chunk), offset);
          offset += chunk;
        }
      }
    } else {
      for (let i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }
    }
    sharedNoiseBuffer = buffer;
    return buffer;
  }

  function triggerSingleBubble(ctx, session, delaySec, pitchBoost, ampScale) {
    if (!session || session.stopped) return;
    try {
      const t0 = ctx.currentTime + delaySec;
      const startFreq = 95 + Math.random() * 55 + pitchBoost;
      const endFreq = clamp(200 + Math.random() * 110 + pitchBoost * 0.85, 195, 340);
      const dur = (0.07 + Math.random() * 0.07) * (ampScale < 1 ? 0.84 : 1);
      // Ganancia interna relativa al bus maestro 0.08 -> 0.022..0.045 en salida
      const internalGain = (0.28 + Math.random() * 0.26) * ampScale;

      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(startFreq, t0);
      osc.frequency.exponentialRampToValueAtTime(endFreq, t0 + dur);

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(520, t0);
      filter.Q.setValueAtTime(1.85, t0);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.linearRampToValueAtTime(internalGain, t0 + Math.min(0.014, dur * 0.22));
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(session.masterGain);

      session.transientNodes.add(osc);
      osc.onended = () => {
        session.transientNodes.delete(osc);
        try {
          osc.disconnect();
          filter.disconnect();
          gain.disconnect();
        } catch {
          // ignore disconnect cleanup
        }
      };

      osc.start(t0);
      osc.stop(t0 + dur + 0.02);
    } catch {
      // ignore audio node errors
    }
  }

  function scheduleBubble(ctx, session) {
    if (!session || session.stopped || !isSoundAllowed() || document.hidden) return;
    const waitMs = 260 + Math.random() * 460;
    session.bubbleTimer = window.setTimeout(() => {
      session.bubbleTimer = 0;
      if (!session || session.stopped || !isSoundAllowed() || document.hidden) return;

      triggerSingleBubble(ctx, session, 0, 0, 1);

      if (Math.random() < 0.3) {
        const secondDelay = 0.085 + Math.random() * 0.065;
        const pitchBoost = 16 + Math.random() * 26;
        triggerSingleBubble(ctx, session, secondDelay, pitchBoost, 0.62);
      }

      scheduleBubble(ctx, session);
    }, waitMs);
  }

  function stopLavaAudio(fastForHidden) {
    audioStartToken += 1;
    const session = activeAudioSession;
    if (!session) {
      if (fastForHidden) suspendAudioContextIfRunning();
      return;
    }
    activeAudioSession = null;
    session.stopped = true;

    if (session.bubbleTimer) {
      clearTimeout(session.bubbleTimer);
      session.bubbleTimer = 0;
    }

    const fadeSec = fastForHidden ? AUDIO_HIDDEN_FADE_OUT_SEC : AUDIO_FADE_OUT_SEC;
    const cleanupMs = fastForHidden ? 60 : AUDIO_CLEANUP_MS;

    try {
      const ctx = session.ctx;
      const now = ctx.currentTime;
      const g = session.masterGain.gain;
      g.cancelScheduledValues(now);
      const currentVal = Math.max(0.0001, Math.min(AUDIO_MASTER_CEILING, g.value || AUDIO_MASTER_CEILING));
      g.setValueAtTime(currentVal, now);
      g.exponentialRampToValueAtTime(0.0001, now + fadeSec);
    } catch {
      // ignore ramp error
    }

    session.cleanupTimer = window.setTimeout(() => {
      session.cleanupTimer = 0;
      for (const node of session.permanentSources) {
        try {
          node.stop();
        } catch {
          // already stopped
        }
        try {
          node.disconnect();
        } catch {
          // already disconnected
        }
      }
      for (const node of session.transientNodes) {
        try {
          node.stop();
        } catch {
          // already stopped
        }
        try {
          node.disconnect();
        } catch {
          // already disconnected
        }
      }
      session.transientNodes.clear();
      for (const node of session.disconnectList) {
        try {
          node.disconnect();
        } catch {
          // already disconnected
        }
      }
      if (fastForHidden && document.hidden) {
        suspendAudioContextIfRunning();
      }
    }, cleanupMs);
  }

  function scheduleLavaAudioNodes(ctx, now, withIgnition, token) {
    if (token !== audioStartToken || lifecycle !== 'open' || document.hidden || !isSoundAllowed()) {
      return;
    }
    try {
      const noise = getNoiseBuffer(ctx);

      const masterGain = ctx.createGain();
      masterGain.gain.setValueAtTime(AUDIO_MASTER_CEILING, now);
      masterGain.connect(ctx.destination);

      // 1. Lecho cálido de magma grave (noiseBuffer -> lowpass 115Hz Q 1.4 -> ~0.042 real)
      const bedSource = ctx.createBufferSource();
      bedSource.buffer = noise;
      bedSource.loop = true;

      const bedFilter = ctx.createBiquadFilter();
      bedFilter.type = 'lowpass';
      bedFilter.frequency.setValueAtTime(115, now);
      bedFilter.Q.setValueAtTime(1.4, now);

      const bedLfo = ctx.createOscillator();
      bedLfo.type = 'sine';
      bedLfo.frequency.setValueAtTime(0.24, now);
      const bedLfoGain = ctx.createGain();
      bedLfoGain.gain.setValueAtTime(16, now);
      bedLfo.connect(bedLfoGain);
      bedLfoGain.connect(bedFilter.frequency);

      const bedGain = ctx.createGain();
      bedGain.gain.setValueAtTime(0.0001, now);
      bedGain.gain.linearRampToValueAtTime(0.52, now + 0.5);

      bedSource.connect(bedFilter);
      bedFilter.connect(bedGain);
      bedGain.connect(masterGain);

      bedSource.start(now);
      bedLfo.start(now);

      const session = {
        ctx,
        masterGain,
        permanentSources: [bedSource, bedLfo],
        transientNodes: new Set(),
        disconnectList: [bedFilter, bedLfoGain, bedGain, masterGain],
        bubbleTimer: 0,
        cleanupTimer: 0,
        stopped: false,
      };

      // 2. Suave soplo de ignición al abrir (bandpass 260->540->180Hz, ~0.04 real, 0.75s)
      if (withIgnition) {
        const whooshSource = ctx.createBufferSource();
        whooshSource.buffer = noise;
        whooshSource.loop = true;

        const whooshFilter = ctx.createBiquadFilter();
        whooshFilter.type = 'bandpass';
        whooshFilter.Q.setValueAtTime(1.5, now);
        whooshFilter.frequency.setValueAtTime(260, now);
        whooshFilter.frequency.exponentialRampToValueAtTime(540, now + 0.24);
        whooshFilter.frequency.exponentialRampToValueAtTime(180, now + 0.75);

        const whooshGain = ctx.createGain();
        whooshGain.gain.setValueAtTime(0.0001, now);
        whooshGain.gain.linearRampToValueAtTime(0.5, now + 0.16);
        whooshGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.75);

        whooshSource.connect(whooshFilter);
        whooshFilter.connect(whooshGain);
        whooshGain.connect(masterGain);

        session.transientNodes.add(whooshSource);
        whooshSource.onended = () => {
          session.transientNodes.delete(whooshSource);
          try {
            whooshSource.disconnect();
            whooshFilter.disconnect();
            whooshGain.disconnect();
          } catch {
            // ignore
          }
        };

        whooshSource.start(now);
        whooshSource.stop(now + 0.78);
      }

      activeAudioSession = session;
      scheduleBubble(ctx, session);
    } catch {
      stopLavaAudio(false);
    }
  }

  function startLavaAudio(withIgnition, fromUserGesture) {
    stopLavaAudio(false);
    if (!isSoundAllowed() || document.hidden) return;

    const ctx = ensureAudioContext(Boolean(fromUserGesture));
    if (!ctx) return;

    const token = ++audioStartToken;
    if (ctx.state === 'running') {
      scheduleLavaAudioNodes(ctx, ctx.currentTime + 0.015, withIgnition, token);
      return;
    }

    const onResumed = () => {
      if (token !== audioStartToken || ctx.state !== 'running') return;
      scheduleLavaAudioNodes(ctx, ctx.currentTime + 0.015, withIgnition, token);
    };

    if (pendingResumePromise) {
      pendingResumePromise.then(onResumed);
      return;
    }

    if (needsAudioResume(ctx)) {
      try {
        const p = ctx.resume();
        if (p && typeof p.then === 'function') {
          p.then(onResumed).catch(() => {});
        }
      } catch {
        // ignore resume errors
      }
    }
  }

  // ---------------------------------------------------------------------------
  // 3. Estado del modal, proyección pixel-locked (cover 1344×756) y tilt 3D
  // ---------------------------------------------------------------------------
  let dialogEl = null;
  let canvasEl = null;
  let ctx2d = null;
  let emblemShellEl = null;
  let closeBtnEl = null;

  let lifecycle = 'closed'; // 'closed' | 'open' | 'closing'
  let returnFocusEl = null;
  let openFrameId = 0;
  let closeTimerId = 0;
  let closeWatchdogId = 0;

  let rafId = 0;
  let lastFrameMs = 0;
  let elapsedSec = 0;
  let viewW = 0;
  let viewH = 0;
  let centerX = 0;
  let centerY = 0;
  let emblemR = 160;
  let resizeBound = false;

  let lavaGeo = null;
  let embers = [];
  let basinSparks = [];

  // Reflejo metálico & tilt suave en escritorio
  let tiltBound = false;
  let targetRx = 0;
  let targetRy = 0;
  let targetGx = REST_GX;
  let targetGy = REST_GY;
  let curRx = 0;
  let curRy = 0;
  let curGx = REST_GX;
  let curGy = REST_GY;
  let lastAppliedRx = '';
  let lastAppliedRy = '';
  let lastAppliedGx = '';
  let lastAppliedGy = '';

  function resetEmblemTiltVars() {
    targetRx = 0;
    targetRy = 0;
    targetGx = REST_GX;
    targetGy = REST_GY;
    curRx = 0;
    curRy = 0;
    curGx = REST_GX;
    curGy = REST_GY;
    lastAppliedRx = '0.00deg';
    lastAppliedRy = '0.00deg';
    lastAppliedGx = `${REST_GX.toFixed(1)}%`;
    lastAppliedGy = `${REST_GY.toFixed(1)}%`;
    if (!emblemShellEl) return;
    emblemShellEl.style.setProperty('--sc-rx', '0deg');
    emblemShellEl.style.setProperty('--sc-ry', '0deg');
    emblemShellEl.style.setProperty('--sc-gx', `${REST_GX}%`);
    emblemShellEl.style.setProperty('--sc-gy', `${REST_GY}%`);
  }

  function applyTiltVarsIfChanged() {
    if (!emblemShellEl) return;
    const rxStr = `${curRx.toFixed(2)}deg`;
    const ryStr = `${curRy.toFixed(2)}deg`;
    const gxStr = `${curGx.toFixed(1)}%`;
    const gyStr = `${curGy.toFixed(1)}%`;

    if (rxStr !== lastAppliedRx) {
      lastAppliedRx = rxStr;
      emblemShellEl.style.setProperty('--sc-rx', rxStr);
    }
    if (ryStr !== lastAppliedRy) {
      lastAppliedRy = ryStr;
      emblemShellEl.style.setProperty('--sc-ry', ryStr);
    }
    if (gxStr !== lastAppliedGx) {
      lastAppliedGx = gxStr;
      emblemShellEl.style.setProperty('--sc-gx', gxStr);
    }
    if (gyStr !== lastAppliedGy) {
      lastAppliedGy = gyStr;
      emblemShellEl.style.setProperty('--sc-gy', gyStr);
    }
  }

  function onShowcasePointerMove(e) {
    if (lifecycle !== 'open' || !isDesktopTiltAllowed() || e.pointerType === 'touch') return;
    const w = viewW || window.innerWidth || 1280;
    const h = viewH || window.innerHeight || 720;
    const nx = clamp((e.clientX - w * 0.5) / (w * 0.5), -1, 1);
    const ny = clamp((e.clientY - h * 0.5) / (h * 0.5), -1, 1);

    targetRy = clamp(nx * MAX_TILT_DEG, -MAX_TILT_DEG, MAX_TILT_DEG);
    targetRx = clamp(-ny * MAX_TILT_DEG, -MAX_TILT_DEG, MAX_TILT_DEG);
    targetGx = clamp(50 + nx * 44, 0, 100);
    targetGy = clamp(50 + ny * 44, 0, 100);
  }

  function onShowcasePointerLeave() {
    targetRx = 0;
    targetRy = 0;
    targetGx = REST_GX;
    targetGy = REST_GY;
  }

  function bindDesktopTilt() {
    if (tiltBound || !dialogEl || !isDesktopTiltAllowed()) return;
    tiltBound = true;
    dialogEl.addEventListener('pointermove', onShowcasePointerMove, { passive: true });
    dialogEl.addEventListener('pointerleave', onShowcasePointerLeave);
  }

  function unbindDesktopTilt() {
    if (!tiltBound) return;
    tiltBound = false;
    if (dialogEl) {
      dialogEl.removeEventListener('pointermove', onShowcasePointerMove);
      dialogEl.removeEventListener('pointerleave', onShowcasePointerLeave);
    }
  }

  // ---------------------------------------------------------------------------
  // 4. Geometría pixel-locked (cover 1344×756) + partículas de brasas y chispas
  // ---------------------------------------------------------------------------
  function quadPoint(quad, u, v) {
    const topX = quad[0][0] + (quad[1][0] - quad[0][0]) * u;
    const topY = quad[0][1] + (quad[1][1] - quad[0][1]) * u;
    const botX = quad[3][0] + (quad[2][0] - quad[3][0]) * u;
    const botY = quad[3][1] + (quad[2][1] - quad[3][1]) * u;
    return [topX + (botX - topX) * v, topY + (botY - topY) * v];
  }

  function evalQuadBezier(p0, p1, p2, u) {
    const inv = 1 - u;
    const x = inv * inv * p0[0] + 2 * inv * u * p1[0] + u * u * p2[0];
    const y = inv * inv * p0[1] + 2 * inv * u * p1[1] + u * u * p2[1];
    const tx = 2 * inv * (p1[0] - p0[0]) + 2 * u * (p2[0] - p1[0]);
    const ty = 2 * inv * (p1[1] - p0[1]) + 2 * u * (p2[1] - p1[1]);
    return { x, y, angle: Math.atan2(ty, tx) };
  }

  function clipPolygon(ctx, pts) {
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) {
      ctx.lineTo(pts[i][0], pts[i][1]);
    }
    ctx.closePath();
    ctx.clip();
  }

  function drawEllipticalGlow(ctx, cx, cy, rx, ry, innerColor, midColor, outerColor, rotRad) {
    if (rx <= 0.5 || ry <= 0.5) return;
    const maxR = rx > ry ? rx : ry;
    if (
      viewW > 0 &&
      viewH > 0 &&
      (cx + maxR < -4 || cx - maxR > viewW + 4 || cy + maxR < -4 || cy - maxR > viewH + 4)
    ) {
      return;
    }
    ctx.save();
    ctx.translate(cx, cy);
    if (rotRad) ctx.rotate(rotRad);
    ctx.scale(1, ry / rx);
    const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
    grad.addColorStop(0, innerColor);
    grad.addColorStop(0.45, midColor);
    grad.addColorStop(1, outerColor);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function measureEmblemCenter(w, h) {
    centerX = w * 0.5;
    centerY = h * 0.44;
    emblemR = clamp(Math.min(w, h) * 0.22, 96, 204);

    if (emblemShellEl) {
      const rect = emblemShellEl.getBoundingClientRect();
      if (rect.width > 40 && rect.height > 40) {
        centerX = rect.left + rect.width * 0.5;
        centerY = rect.top + rect.height * 0.5;
      }
      const unscaled = Math.max(emblemShellEl.offsetWidth || 0, emblemShellEl.offsetHeight || 0);
      if (unscaled > 40) {
        emblemR = unscaled * 0.5;
      }
    }
  }

  function buildLavaGeometry(w, h) {
    measureEmblemCenter(w, h);

    // Proyección exacta sobre el contenedor real de .showcase-bg-temple (cover 1344×756)
    const bgEl = dialogEl ? dialogEl.querySelector('.showcase-bg-temple') : null;
    const boxW = bgEl && bgEl.offsetWidth > 0 ? bgEl.offsetWidth : w;
    const boxH = bgEl && bgEl.offsetHeight > 0 ? bgEl.offsetHeight : h;
    const boxRatio = boxW / Math.max(1, boxH);
    const drawW = boxRatio > LAVA_IMG_RATIO ? boxW : boxH * LAVA_IMG_RATIO;
    const drawH = boxRatio > LAVA_IMG_RATIO ? boxW / LAVA_IMG_RATIO : boxH;
    const drawX = (w - drawW) * 0.5;
    const drawY = (h - drawH) * 0.5;
    const toPx = (nx, ny) => [drawX + nx * drawW, drawY + ny * drawH];
    const mapQuad = (quad) => quad.map((pt) => toPx(pt[0], pt[1]));

    const mappedCascades = LAVA_CASCADES.map((c) => ({
      spout: toPx(c.spout[0], c.spout[1]),
      ctrl: toPx(c.ctrl[0], c.ctrl[1]),
      basin: toPx(c.basin[0], c.basin[1]),
      glow: toPx(c.glow[0], c.glow[1]),
      grateBounce: toPx(c.grateBounce[0], c.grateBounce[1]),
      phase: c.phase,
    }));
    const leftFgQuad = mapQuad(LAVA_TRENCHES.leftFg);
    const rightFgQuad = mapQuad(LAVA_TRENCHES.rightFg);
    const isQuadVisible = (quad) => {
      let minX = Infinity;
      let maxX = -Infinity;
      for (let i = 0; i < quad.length; i++) {
        if (quad[i][0] < minX) minX = quad[i][0];
        if (quad[i][0] > maxX) maxX = quad[i][0];
      }
      return maxX >= -40 && minX <= w + 40;
    };
    const hasCascades = mappedCascades.some(
      (c) => c.glow[0] + drawW * 0.07 >= -20 && c.glow[0] - drawW * 0.07 <= w + 20
    );

    return {
      w,
      h,
      drawW,
      drawH,
      drawX,
      drawY,
      toPx,
      hasLeftFg: isQuadVisible(leftFgQuad),
      hasRightFg: isQuadVisible(rightFgQuad),
      hasCascades,
      cascades: mappedCascades,
      trenches: {
        leftFar: mapQuad(LAVA_TRENCHES.leftFar),
        leftFg: leftFgQuad,
        rightFar: mapQuad(LAVA_TRENCHES.rightFar),
        rightFg: rightFgQuad,
      },
      bounces: {
        leftFg: toPx(0.255, 0.885),
        rightFg: toPx(0.745, 0.885),
        leftFar: toPx(0.416, 0.618),
        rightFar: toPx(0.584, 0.618),
      },
      rear: {
        left: toPx(LAVA_REAR_GRATE.x0, LAVA_REAR_GRATE.y),
        right: toPx(LAVA_REAR_GRATE.x1, LAVA_REAR_GRATE.y),
        hazeTopY: drawY + LAVA_REAR_GRATE.hazeTopY * drawH,
        hazeBotY: drawY + LAVA_REAR_GRATE.hazeBotY * drawH,
      },
    };
  }

  function createShowcaseEmber(geo, index, total, randomAge) {
    const mobile = isCompactOrCoarse(geo.w);
    let x = Math.random() * geo.w;
    let y = geo.h * (0.65 + Math.random() * 0.38);
    let tier = Math.random();

    if (mobile) {
      // En móvil (390×844) el encuadre cover muestra rejilla trasera + trincheras lejanas + calidez inferior
      const r = Math.random();
      if (r < 0.36) {
        const nx = LAVA_REAR_GRATE.x0 + Math.random() * (LAVA_REAR_GRATE.x1 - LAVA_REAR_GRATE.x0);
        const pt = geo.toPx(nx, LAVA_REAR_GRATE.y);
        x = pt[0];
        y = pt[1];
      } else if (r < 0.64) {
        const quad = r < 0.5 ? LAVA_TRENCHES.leftFar : LAVA_TRENCHES.rightFar;
        const npt = quadPoint(quad, Math.random(), Math.random());
        const pt = geo.toPx(npt[0], npt[1]);
        x = pt[0];
        y = pt[1];
      } else {
        x = geo.w * (0.04 + Math.random() * 0.92);
        y = geo.h * (0.82 + Math.random() * 0.2);
      }
    } else {
      // En escritorio nacen desde los ríos del suelo, ambas cascadas y la rejilla trasera
      const band = index / Math.max(1, total);
      let npt;
      if (band < 0.28) {
        npt = quadPoint(LAVA_TRENCHES.leftFg, 0.08 + Math.random() * 0.84, 0.06 + Math.random() * 0.9);
      } else if (band < 0.56) {
        npt = quadPoint(LAVA_TRENCHES.rightFg, 0.08 + Math.random() * 0.84, 0.06 + Math.random() * 0.9);
      } else if (band < 0.7) {
        npt = [0.092 + (Math.random() - 0.5) * 0.055, 0.59 + (Math.random() - 0.5) * 0.025];
      } else if (band < 0.84) {
        npt = [0.908 + (Math.random() - 0.5) * 0.055, 0.59 + (Math.random() - 0.5) * 0.025];
      } else {
        npt = [
          LAVA_REAR_GRATE.x0 + Math.random() * (LAVA_REAR_GRATE.x1 - LAVA_REAR_GRATE.x0),
          LAVA_REAR_GRATE.y + (Math.random() - 0.5) * 0.02,
        ];
      }
      const pt = geo.toPx(npt[0], npt[1]);
      x = pt[0];
      y = pt[1];
    }

    const maxLife = 2.6 + Math.random() * 3.4;
    const age = randomAge ? Math.random() * maxLife : 0;
    const isBokeh = tier > 0.88;
    const isSharpSpark = tier < 0.42;
    const vy = -(isBokeh ? 34 + Math.random() * 36 : 42 + Math.random() * 78);
    // Suave corriente ascendente que envuelve ligeramente el yelmo central
    const inwardBias = (centerX - x) * (0.045 + Math.random() * 0.04);
    const vx = (Math.random() - 0.5) * 26 + clamp(inwardBias, -28, 28);

    return {
      slot: index,
      x: x + vx * age * 0.65,
      y: y + vy * age,
      vx,
      vy,
      age,
      maxLife,
      radius: isBokeh ? 3.2 + Math.random() * 2.4 : isSharpSpark ? 0.95 + Math.random() * 1.15 : 1.5 + Math.random() * 1.4,
      isBokeh,
      trailLen: isBokeh ? 0 : isSharpSpark ? 0.055 + Math.random() * 0.045 : 0.035 + Math.random() * 0.03,
      swayAmp: 12 + Math.random() * 24,
      swayFreq: 0.9 + Math.random() * 1.45,
      twinkleFreq: 3.2 + Math.random() * 4.8,
      phase: Math.random() * Math.PI * 2,
      hotGold: Math.random() < 0.6,
    };
  }

  function createBasinSplashSpark(index, randomAge) {
    const isLeft = index < BASIN_SPARK_COUNT / 2;
    const base = isLeft ? LAVA_CASCADES[0].glow : LAVA_CASCADES[1].glow;
    const maxLife = 0.7 + Math.random() * 0.85;
    const age = randomAge ? Math.random() * maxLife : 0;
    const vnx = (Math.random() - 0.5) * 0.032;
    const vny = -(0.042 + Math.random() * 0.052);

    return {
      slot: index,
      nx: base[0] + (Math.random() - 0.5) * 0.016 + vnx * age,
      ny: base[1] + vny * age + 0.022 * age * age,
      vnx,
      vny: vny + 0.044 * age,
      age,
      maxLife,
      size: 0.72 + Math.random() * 0.62,
      hot: Math.random() < 0.72,
    };
  }

  function initParticles(geo) {
    const mobile = isCompactOrCoarse(geo.w);
    const emberCount = mobile ? MOBILE_EMBER_COUNT : DESKTOP_EMBER_COUNT;
    embers = [];
    for (let i = 0; i < emberCount; i++) {
      embers.push(createShowcaseEmber(geo, i, emberCount, true));
    }

    basinSparks = [];
    for (let i = 0; i < BASIN_SPARK_COUNT; i++) {
      basinSparks.push(createBasinSplashSpark(i, true));
    }
  }

  // ---------------------------------------------------------------------------
  // 5. Renderizado fotorrealista pixel-locked (mix-blend-mode: screen)
  // ---------------------------------------------------------------------------
  function resizeCanvas() {
    if (!canvasEl || !ctx2d) return;
    const w = window.innerWidth || (dialogEl ? dialogEl.clientWidth : 1280) || 1280;
    const h = window.innerHeight || (dialogEl ? dialogEl.clientHeight : 720) || 720;
    const dpr = coarsePointerMQ.matches ? 1 : Math.min(window.devicePixelRatio || 1, 1.5);

    viewW = w;
    viewH = h;
    canvasEl.width = Math.max(1, Math.floor(w * dpr));
    canvasEl.height = Math.max(1, Math.floor(h * dpr));
    canvasEl.style.width = `${w}px`;
    canvasEl.style.height = `${h}px`;
    ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);

    lavaGeo = buildLavaGeometry(w, h);
    initParticles(lavaGeo);
  }

  function renderAmbientBounce(ctx, geo, reveal, tSec) {
    if (reveal <= 0.01) return;
    const { drawW, drawH, bounces, cascades, w, h } = geo;
    const leftPulse = (0.82 + 0.18 * Math.sin(tSec * 1.25)) * reveal;
    const rightPulse = (0.82 + 0.18 * Math.sin(tSec * 1.25 + 1.9)) * reveal;
    const farPulse = (0.84 + 0.16 * Math.sin(tSec * 1.5 + 0.8)) * reveal;

    // Luz cálida rebotada desde ambos ríos del suelo sobre el entorno oscuro
    drawEllipticalGlow(
      ctx,
      bounces.leftFg[0],
      bounces.leftFg[1],
      drawW * 0.175,
      drawH * 0.16,
      `rgba(255, 110, 24, ${(0.22 * leftPulse).toFixed(3)})`,
      `rgba(225, 58, 12, ${(0.095 * leftPulse).toFixed(3)})`,
      'rgba(180, 30, 4, 0)',
      -0.22
    );

    drawEllipticalGlow(
      ctx,
      bounces.rightFg[0],
      bounces.rightFg[1],
      drawW * 0.175,
      drawH * 0.16,
      `rgba(255, 110, 24, ${(0.22 * rightPulse).toFixed(3)})`,
      `rgba(225, 58, 12, ${(0.095 * rightPulse).toFixed(3)})`,
      'rgba(180, 30, 4, 0)',
      0.22
    );

    // Rebotes cálidos de las rejillas lejanas (visibles también en móvil 390×844)
    drawEllipticalGlow(
      ctx,
      bounces.leftFar[0],
      bounces.leftFar[1],
      drawW * 0.056,
      drawH * 0.048,
      `rgba(255, 124, 28, ${(0.18 * farPulse).toFixed(3)})`,
      `rgba(224, 64, 14, ${(0.075 * farPulse).toFixed(3)})`,
      'rgba(180, 30, 4, 0)',
      0
    );

    drawEllipticalGlow(
      ctx,
      bounces.rightFar[0],
      bounces.rightFar[1],
      drawW * 0.056,
      drawH * 0.048,
      `rgba(255, 124, 28, ${(0.18 * farPulse).toFixed(3)})`,
      `rgba(224, 64, 14, ${(0.075 * farPulse).toFixed(3)})`,
      'rgba(180, 30, 4, 0)',
      0
    );

    // Iluminación del horno sobre las rejillas laterales de hormigón
    for (let i = 0; i < cascades.length; i++) {
      const c = cascades[i];
      const wallPulse = (0.82 + 0.18 * Math.sin(tSec * 2.15 + c.phase)) * reveal;
      drawEllipticalGlow(
        ctx,
        c.grateBounce[0],
        c.grateBounce[1],
        drawW * 0.072,
        drawH * 0.145,
        `rgba(255, 118, 26, ${(0.2 * wallPulse).toFixed(3)})`,
        `rgba(224, 58, 12, ${(0.085 * wallPulse).toFixed(3)})`,
        'rgba(180, 30, 4, 0)',
        0
      );
    }

    // Baño térmico sutil ascendente desde el suelo del santuario (enriquece tanto desktop como móvil)
    const floorBreath = (0.84 + 0.16 * Math.sin(tSec * 1.05)) * reveal;
    const floorGrad = ctx.createLinearGradient(0, h, 0, h * 0.62);
    floorGrad.addColorStop(0, `rgba(255, 96, 20, ${(0.18 * floorBreath).toFixed(3)})`);
    floorGrad.addColorStop(0.5, `rgba(205, 44, 10, ${(0.065 * floorBreath).toFixed(3)})`);
    floorGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = floorGrad;
    ctx.fillRect(0, h * 0.62, w, h * 0.38);
  }

  function renderRearGrate(ctx, geo, reveal, tSec) {
    if (reveal <= 0.01) return;
    const { drawW, drawH, rear } = geo;
    const x0 = rear.left[0];
    const x1 = rear.right[0];
    const y = rear.left[1];
    const spanW = x1 - x0;
    const breathe = (0.78 + 0.22 * Math.sin(tSec * 1.05)) * reveal;

    // Calima cálida ascendente iluminando la base oscura tras el yelmo
    ctx.save();
    const hazeGrad = ctx.createLinearGradient(0, rear.hazeBotY, 0, rear.hazeTopY);
    hazeGrad.addColorStop(0, `rgba(255, 116, 26, ${(0.24 * breathe).toFixed(3)})`);
    hazeGrad.addColorStop(0.45, `rgba(232, 74, 14, ${(0.115 * breathe).toFixed(3)})`);
    hazeGrad.addColorStop(1, 'rgba(180, 36, 6, 0)');
    ctx.fillStyle = hazeGrad;
    ctx.fillRect(x0 - spanW * 0.08, rear.hazeTopY, spanW * 1.16, rear.hazeBotY - rear.hazeTopY);

    // Tres penachos difusos de calor ascendente
    for (let i = 0; i < 3; i++) {
      const u = 0.22 + i * 0.28 + Math.sin(tSec * 0.58 + i * 2.1) * 0.048;
      const px = x0 + spanW * u;
      const plumePulse = (0.72 + 0.28 * Math.sin(tSec * 1.3 + i * 1.85)) * reveal;
      drawEllipticalGlow(
        ctx,
        px,
        y - drawH * 0.032,
        spanW * 0.25,
        drawH * 0.07,
        `rgba(255, 134, 34, ${(0.16 * plumePulse).toFixed(3)})`,
        `rgba(228, 70, 14, ${(0.07 * plumePulse).toFixed(3)})`,
        'rgba(180, 32, 4, 0)',
        0
      );
    }

    // Franja incandescente pulsante en la rejilla trasera
    for (let i = 0; i < REAR_EMBERS.length; i++) {
      const e = REAR_EMBERS[i];
      const pulse = (0.64 + 0.36 * Math.sin(tSec * e.freq + e.phase)) * reveal;
      const driftU = clamp(e.u + Math.sin(tSec * 0.48 + e.phase) * 0.026, 0.04, 0.96);
      const ex = x0 + spanW * driftU;
      const rx = spanW * e.width * (0.92 + 0.16 * pulse);
      const ry = drawH * (e.hot ? 0.011 : 0.0085);
      drawEllipticalGlow(
        ctx,
        ex,
        y,
        rx,
        ry,
        e.hot
          ? `rgba(255, 232, 142, ${(0.42 * pulse).toFixed(3)})`
          : `rgba(255, 158, 46, ${(0.34 * pulse).toFixed(3)})`,
        `rgba(255, 98, 20, ${(0.2 * pulse).toFixed(3)})`,
        'rgba(210, 42, 6, 0)',
        0
      );
    }
    ctx.restore();
  }

  function renderForegroundRiver(ctx, quad, geo, reveal, tSec, phaseOffset) {
    if (reveal <= 0.01) return;
    const { drawW, drawH } = geo;
    ctx.save();
    clipPolygon(ctx, quad);

    // Resplandor base respirando suavemente sobre el río real de lava
    const topMid = quadPoint(quad, 0.5, 0);
    const botMid = quadPoint(quad, 0.5, 1);
    const riverBreathe = (0.8 + 0.2 * Math.sin(tSec * 0.95 + phaseOffset)) * reveal;
    const baseGrad = ctx.createLinearGradient(topMid[0], topMid[1], botMid[0], botMid[1]);
    baseGrad.addColorStop(0, `rgba(255, 114, 24, ${(0.14 * riverBreathe).toFixed(3)})`);
    baseGrad.addColorStop(0.55, `rgba(255, 134, 28, ${(0.19 * riverBreathe).toFixed(3)})`);
    baseGrad.addColorStop(1, `rgba(255, 158, 42, ${(0.24 * riverBreathe).toFixed(3)})`);
    ctx.fillStyle = baseGrad;
    ctx.fillRect(geo.drawX, geo.drawY, drawW, drawH);

    // Corrientes difusas y brillantes de magma avanzando hacia el espectador
    for (let i = 0; i < FG_RIVER_CELLS.length; i++) {
      const cell = FG_RIVER_CELLS[i];
      const rawV = (cell.vOffset + tSec * cell.speed + phaseOffset * 0.07) % 1.0;
      const vPersp = rawV * (0.58 + 0.42 * rawV);
      const u = clamp(
        cell.uBase + Math.sin(tSec * cell.swayFreq + cell.phase + rawV * 3.2) * cell.swayAmp,
        0.1,
        0.9
      );
      const pt = quadPoint(quad, u, vPersp);
      const topPt = quadPoint(quad, u, 0);
      const botPt = quadPoint(quad, u, 1);
      const flowAngle = Math.atan2(botPt[1] - topPt[1], botPt[0] - topPt[0]);

      const edgeFade = Math.min(1, rawV * 5.0) * Math.min(1, (1 - rawV) * 4.5 + 0.2);
      const shimmer = (0.72 + 0.28 * Math.sin(tSec * 2.0 + cell.phase)) * reveal;
      const a = edgeFade * shimmer;
      if (a <= 0.015) continue;

      const perspScale = 0.45 + 0.9 * vPersp;
      const rx = drawW * 0.036 * cell.size * perspScale;
      const ry = drawW * 0.0145 * cell.size * perspScale;

      drawEllipticalGlow(
        ctx,
        pt[0],
        pt[1],
        rx,
        ry,
        cell.hot
          ? `rgba(255, 238, 162, ${(0.4 * a).toFixed(3)})`
          : `rgba(255, 168, 52, ${(0.34 * a).toFixed(3)})`,
        `rgba(255, 104, 22, ${(0.22 * a).toFixed(3)})`,
        'rgba(210, 38, 6, 0)',
        flowAngle
      );
    }

    ctx.restore();
  }

  function renderFarGrate(ctx, quad, geo, reveal, tSec, phaseOffset) {
    if (reveal <= 0.01) return;
    const { drawW } = geo;
    ctx.save();
    clipPolygon(ctx, quad);

    for (let i = 0; i < FAR_GRATE_CELLS.length; i++) {
      const cell = FAR_GRATE_CELLS[i];
      const rawV = (cell.vOffset + tSec * cell.speed + phaseOffset * 0.11) % 1.0;
      const u = clamp(cell.uBase + Math.sin(tSec * 0.95 + cell.phase) * 0.1, 0.15, 0.85);
      const pt = quadPoint(quad, u, rawV);
      const topPt = quadPoint(quad, u, 0);
      const botPt = quadPoint(quad, u, 1);
      const flowAngle = Math.atan2(botPt[1] - topPt[1], botPt[0] - topPt[0]);
      const edgeFade = Math.min(1, rawV * 4.5) * Math.min(1, (1 - rawV) * 4.5 + 0.2);
      const pulse = (0.72 + 0.28 * Math.sin(tSec * 2.2 + cell.phase)) * reveal;
      const a = edgeFade * pulse;
      if (a <= 0.015) continue;

      drawEllipticalGlow(
        ctx,
        pt[0],
        pt[1],
        drawW * 0.0155 * cell.size,
        drawW * 0.0064 * cell.size,
        cell.hot
          ? `rgba(255, 238, 162, ${(0.46 * a).toFixed(3)})`
          : `rgba(255, 162, 48, ${(0.36 * a).toFixed(3)})`,
        `rgba(255, 102, 20, ${(0.22 * a).toFixed(3)})`,
        'rgba(210, 38, 6, 0)',
        flowAngle
      );
    }

    ctx.restore();
  }

  function renderCascades(ctx, geo, reveal, tSec) {
    if (reveal <= 0.01) return;
    const { drawW, drawH, cascades } = geo;

    for (let i = 0; i < cascades.length; i++) {
      const c = cascades[i];
      const shimmer = (0.82 + 0.18 * Math.sin(tSec * 3.2 + c.phase)) * reveal;

      // Haz difuso de caída sobre las cascadas reales izquierda y derecha
      const steps = 11;
      for (let s = 0; s <= steps; s++) {
        const u = s / steps;
        const pos = evalQuadBezier(c.spout, c.ctrl, c.basin, u);
        const coreRx = drawW * (0.012 + 0.004 * Math.sin(u * 9 - tSec * 3.4 + c.phase));
        const coreRy = drawW * 0.0062;
        drawEllipticalGlow(
          ctx,
          pos.x,
          pos.y,
          coreRx,
          coreRy,
          `rgba(255, 224, 134, ${(0.24 * shimmer).toFixed(3)})`,
          `rgba(255, 118, 24, ${(0.15 * shimmer).toFixed(3)})`,
          'rgba(210, 40, 6, 0)',
          pos.angle
        );
      }

      // Resplandor en la boca de salida de la rejilla
      const spoutPulse = (0.78 + 0.22 * Math.sin(tSec * 3.8 + c.phase)) * reveal;
      drawEllipticalGlow(
        ctx,
        c.spout[0],
        c.spout[1],
        drawW * 0.016,
        drawH * 0.018,
        `rgba(255, 238, 174, ${(0.42 * spoutPulse).toFixed(3)})`,
        `rgba(255, 136, 30, ${(0.22 * spoutPulse).toFixed(3)})`,
        'rgba(210, 42, 6, 0)',
        0
      );

      // Gotas incandescentes blanco-oro/naranja acelerando continuamente por la cascada
      for (let b = 0; b < CASCADE_BEADS.length; b++) {
        const bead = CASCADE_BEADS[b];
        const s = (bead.offset + tSec * bead.speed + c.phase * 0.17) % 1.0;
        const u = s * (0.44 + 0.56 * s);
        const pos = evalQuadBezier(c.spout, c.ctrl, c.basin, u);
        const fade = Math.min(1, s * 6.5) * Math.min(1, (1 - s) * 7.5 + 0.15);
        const a = fade * bead.bright * reveal;
        if (a <= 0.015) continue;

        const rx = drawW * (0.0078 + 0.0042 * s) * bead.size;
        const ry = drawW * 0.0036 * bead.size;
        drawEllipticalGlow(
          ctx,
          pos.x,
          pos.y,
          rx,
          ry,
          bead.hot
            ? `rgba(255, 250, 224, ${(0.66 * a).toFixed(3)})`
            : `rgba(255, 198, 82, ${(0.52 * a).toFixed(3)})`,
          `rgba(255, 128, 26, ${(0.3 * a).toFixed(3)})`,
          'rgba(215, 42, 6, 0)',
          pos.angle
        );
      }

      // Impacto y resplandor pulsante en la cuenca inferior
      const splashPulse =
        (0.78 +
          0.14 * Math.sin(tSec * 4.4 + c.phase) +
          0.08 * Math.cos(tSec * 7.1 + c.phase * 1.4)) *
        reveal;

      drawEllipticalGlow(
        ctx,
        c.glow[0],
        c.glow[1],
        drawW * 0.058 * (0.94 + 0.08 * splashPulse),
        drawH * 0.026 * (0.94 + 0.08 * splashPulse),
        `rgba(255, 154, 42, ${(0.42 * splashPulse).toFixed(3)})`,
        `rgba(240, 84, 16, ${(0.2 * splashPulse).toFixed(3)})`,
        'rgba(180, 32, 4, 0)',
        0
      );

      drawEllipticalGlow(
        ctx,
        c.basin[0],
        c.basin[1],
        drawW * 0.02 * (0.9 + 0.15 * splashPulse),
        drawH * 0.012 * (0.9 + 0.15 * splashPulse),
        `rgba(255, 250, 220, ${(0.68 * splashPulse).toFixed(3)})`,
        `rgba(255, 178, 56, ${(0.36 * splashPulse).toFixed(3)})`,
        'rgba(220, 56, 10, 0)',
        0
      );
    }
  }

  function renderInitialFieryPulse(ctx, tSec) {
    if (tSec < 0.14 || tSec > 1.05) return;
    const p = clamp((tSec - 0.15) / 0.85, 0, 1);
    if (p <= 0 || p >= 1) return;

    const eased = 1 - Math.pow(1 - p, 2.3);
    const outerR = emblemR * (0.95 + eased * 1.55);
    const innerR = Math.max(1, outerR * 0.58);
    const env = Math.sin(Math.PI * p) * (1 - p * 0.35);

    // Anillo de calor difuso fotorrealista (sin trazos vectoriales duros)
    const grad = ctx.createRadialGradient(centerX, centerY, innerR, centerX, centerY, outerR);
    grad.addColorStop(0, 'rgba(255, 110, 24, 0)');
    grad.addColorStop(0.55, `rgba(255, 118, 28, ${(0.28 * env).toFixed(3)})`);
    grad.addColorStop(0.78, `rgba(255, 212, 118, ${(0.34 * env).toFixed(3)})`);
    grad.addColorStop(0.92, `rgba(232, 66, 16, ${(0.18 * env).toFixed(3)})`);
    grad.addColorStop(1, 'rgba(180, 28, 6, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(centerX, centerY, outerR, 0, Math.PI * 2);
    ctx.fill();
  }

  function renderBasinSplashSparks(ctx, geo, reveal, dt) {
    if (reveal <= 0.05) return;
    const { drawW, toPx } = geo;

    for (let i = 0; i < basinSparks.length; i++) {
      const sp = basinSparks[i];
      sp.age += dt;
      if (sp.age >= sp.maxLife) {
        basinSparks[i] = createBasinSplashSpark(sp.slot, false);
        continue;
      }

      sp.vny += 0.044 * dt;
      sp.nx += sp.vnx * dt;
      sp.ny += sp.vny * dt;

      const lifeT = sp.age / sp.maxLife;
      const a = clamp(Math.min(1, lifeT * 8.0) * (1 - lifeT) * 0.86 * reveal, 0, 0.9);
      if (a <= 0.015) continue;

      const pt = toPx(sp.nx, sp.ny);
      const r = Math.max(0.9, drawW * 0.00105 * sp.size);

      ctx.beginPath();
      ctx.fillStyle = `rgba(255, 128, 26, ${(a * 0.36).toFixed(3)})`;
      ctx.arc(pt[0], pt[1], r * 2.8, 0, Math.PI * 2);
      ctx.fill();

      ctx.beginPath();
      ctx.fillStyle = sp.hot
        ? `rgba(255, 248, 212, ${a.toFixed(3)})`
        : `rgba(255, 178, 56, ${a.toFixed(3)})`;
      ctx.arc(pt[0], pt[1], r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function renderEmberStorm(ctx, geo, reveal, dt, tSec) {
    const total = embers.length;
    const revealBoost = 0.24 + 0.76 * reveal;

    for (let i = 0; i < total; i++) {
      const e = embers[i];
      e.age += dt;
      if (e.age >= e.maxLife || e.y < -28 || e.x < -40 || e.x > geo.w + 40) {
        embers[i] = createShowcaseEmber(geo, e.slot, total, false);
        continue;
      }

      const sway = Math.sin(tSec * e.swayFreq + e.phase) * e.swayAmp;
      const vxNow = e.vx + sway;
      e.x += vxNow * dt;
      e.y += e.vy * dt;

      const lifeT = e.age / e.maxLife;
      const env = Math.min(1, lifeT * 5.2) * Math.pow(1 - lifeT, 1.35);
      const twinkle = 0.65 + 0.35 * Math.sin(tSec * e.twinkleFreq + e.phase);
      const a = clamp(env * twinkle * revealBoost * (e.isBokeh ? 0.36 : 0.92), 0, 0.95);
      if (a <= 0.015) continue;

      if (e.isBokeh) {
        // Mota cálida desenfocada en primer plano
        drawEllipticalGlow(
          ctx,
          e.x,
          e.y,
          e.radius * 3.1,
          e.radius * 3.1,
          `rgba(255, 168, 58, ${(a * 0.72).toFixed(3)})`,
          `rgba(240, 86, 20, ${(a * 0.34).toFixed(3)})`,
          'rgba(180, 32, 6, 0)',
          0
        );
        continue;
      }

      // Estela incandescente sutil en dirección contraria al ascenso
      if (e.trailLen > 0) {
        const tx = e.x - vxNow * e.trailLen;
        const ty = e.y - e.vy * e.trailLen;
        const trailGrad = ctx.createLinearGradient(e.x, e.y, tx, ty);
        trailGrad.addColorStop(
          0,
          e.hotGold ? `rgba(255, 224, 134, ${(a * 0.58).toFixed(3)})` : `rgba(255, 148, 42, ${(a * 0.5).toFixed(3)})`
        );
        trailGrad.addColorStop(1, 'rgba(220, 56, 12, 0)');
        ctx.save();
        ctx.lineCap = 'round';
        ctx.strokeStyle = trailGrad;
        ctx.lineWidth = Math.max(0.9, e.radius * 1.15);
        ctx.beginPath();
        ctx.moveTo(e.x, e.y);
        ctx.lineTo(tx, ty);
        ctx.stroke();
        ctx.restore();
      }

      // Halo suave + núcleo vivo de brasa
      ctx.beginPath();
      ctx.fillStyle = e.hotGold
        ? `rgba(255, 146, 36, ${(a * 0.3).toFixed(3)})`
        : `rgba(232, 68, 16, ${(a * 0.28).toFixed(3)})`;
      ctx.arc(e.x, e.y, e.radius * 3.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.beginPath();
      ctx.fillStyle = e.hotGold
        ? `rgba(255, 244, 198, ${a.toFixed(3)})`
        : `rgba(255, 174, 58, ${a.toFixed(3)})`;
      ctx.arc(e.x, e.y, e.radius, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function renderFrame(nowMs) {
    rafId = 0;
    if (
      lifecycle !== 'open' ||
      document.hidden ||
      reducedMotionMQ.matches ||
      !ctx2d ||
      !lavaGeo ||
      viewW <= 0 ||
      viewH <= 0
    ) {
      lastFrameMs = 0;
      return;
    }

    if (!lastFrameMs) {
      lastFrameMs = nowMs;
    } else if (isCompactOrCoarse(viewW) && nowMs - lastFrameMs < MOBILE_FRAME_INTERVAL_MS) {
      rafId = window.requestAnimationFrame(renderFrame);
      return;
    }
    const dt = clamp((nowMs - lastFrameMs) / 1000, 0.001, 0.05);
    lastFrameMs = nowMs;
    elapsedSec += dt;

    if (isDesktopTiltAllowed()) {
      const k = 1 - Math.exp(-dt * 9);
      curRx += (targetRx - curRx) * k;
      curRy += (targetRy - curRy) * k;
      curGx += (targetGx - curGx) * k;
      curGy += (targetGy - curGy) * k;
      applyTiltVarsIfChanged();
    }

    const reveal = smoothstep(0.18, 2.4, elapsedSec);

    ctx2d.globalCompositeOperation = 'source-over';
    ctx2d.clearRect(0, 0, viewW, viewH);
    ctx2d.globalCompositeOperation = 'lighter';

    renderAmbientBounce(ctx2d, lavaGeo, reveal, elapsedSec);
    renderRearGrate(ctx2d, lavaGeo, reveal, elapsedSec);
    renderFarGrate(ctx2d, lavaGeo.trenches.leftFar, lavaGeo, reveal, elapsedSec, 0.0);
    renderFarGrate(ctx2d, lavaGeo.trenches.rightFar, lavaGeo, reveal, elapsedSec, 2.7);
    if (lavaGeo.hasLeftFg) {
      renderForegroundRiver(ctx2d, lavaGeo.trenches.leftFg, lavaGeo, reveal, elapsedSec, 0.0);
    }
    if (lavaGeo.hasRightFg) {
      renderForegroundRiver(ctx2d, lavaGeo.trenches.rightFg, lavaGeo, reveal, elapsedSec, 3.1);
    }
    if (lavaGeo.hasCascades) {
      renderCascades(ctx2d, lavaGeo, reveal, elapsedSec);
    }
    renderInitialFieryPulse(ctx2d, elapsedSec);
    if (lavaGeo.hasCascades) {
      renderBasinSplashSparks(ctx2d, lavaGeo, reveal, dt);
    }
    renderEmberStorm(ctx2d, lavaGeo, reveal, dt, elapsedSec);

    ctx2d.globalCompositeOperation = 'source-over';

    rafId = window.requestAnimationFrame(renderFrame);
  }

  function stopLavaLoop(clearCanvas) {
    if (rafId) {
      window.cancelAnimationFrame(rafId);
      rafId = 0;
    }
    lastFrameMs = 0;
    if (resizeBound) {
      resizeBound = false;
      window.removeEventListener('resize', resizeCanvas);
    }
    if (clearCanvas && ctx2d && viewW > 0 && viewH > 0) {
      ctx2d.globalCompositeOperation = 'source-over';
      ctx2d.clearRect(0, 0, viewW, viewH);
    }
    if (clearCanvas && canvasEl) {
      canvasEl.width = 0;
      canvasEl.height = 0;
      canvasEl.style.removeProperty('width');
      canvasEl.style.removeProperty('height');
      viewW = 0;
      viewH = 0;
      lavaGeo = null;
    }
  }

  function startLavaLoopIfAllowed() {
    if (lifecycle !== 'open' || document.hidden || reducedMotionMQ.matches) {
      stopLavaLoop(true);
      return;
    }
    if (!canvasEl) canvasEl = document.getElementById('logo-showcase-canvas');
    if (!canvasEl) return;
    ctx2d = canvasEl.getContext('2d');
    if (!ctx2d) return;

    resizeCanvas();
    if (!resizeBound) {
      resizeBound = true;
      window.addEventListener('resize', resizeCanvas, { passive: true });
    }
    if (!rafId) {
      lastFrameMs = 0;
      rafId = window.requestAnimationFrame(renderFrame);
    }
  }

  // ---------------------------------------------------------------------------
  // 6. Ciclo de vida del modal (#logo-showcase): apertura, cierre y foco
  // ---------------------------------------------------------------------------
  function clearLifecycleTimers() {
    if (openFrameId) {
      window.cancelAnimationFrame(openFrameId);
      openFrameId = 0;
    }
    if (closeTimerId) {
      clearTimeout(closeTimerId);
      closeTimerId = 0;
    }
    if (closeWatchdogId) {
      clearTimeout(closeWatchdogId);
      closeWatchdogId = 0;
    }
  }

  function restoreReturnFocus() {
    const target = returnFocusEl;
    returnFocusEl = null;

    if (
      target &&
      target.isConnected &&
      !target.disabled &&
      !(dialogEl && dialogEl.contains(target)) &&
      typeof target.focus === 'function' &&
      target.getClientRects().length > 0
    ) {
      try {
        target.focus({ preventScroll: true });
      } catch {
        // ignore focus errors
      }
    }
  }

  function finalizeClose() {
    clearLifecycleTimers();
    stopLavaLoop(true);
    unbindDesktopTilt();
    stopLavaAudio();
    resetEmblemTiltVars();

    lifecycle = 'closed';

    if (dialogEl) {
      dialogEl.classList.remove('is-active', 'is-closing');
      try {
        if (dialogEl.open && typeof dialogEl.close === 'function') {
          dialogEl.close();
        }
      } catch {
        // ignore close errors
      }
      dialogEl.removeAttribute('open');
    }

    restoreReturnFocus();
  }

  function closeShowcase() {
    if (lifecycle !== 'open') return;
    lifecycle = 'closing';

    clearLifecycleTimers();
    stopLavaLoop(false);
    unbindDesktopTilt();
    stopLavaAudio();

    if (!dialogEl) {
      finalizeClose();
      return;
    }

    // Mantiene .is-active durante el fundido .is-closing para evitar parpadeo/salto de escala
    dialogEl.classList.add('is-closing');

    const fadeMs = reducedMotionMQ.matches ? CLOSE_REDUCED_MS : CLOSE_FADE_MS;
    const watchdogMs = reducedMotionMQ.matches ? CLOSE_REDUCED_WATCHDOG_MS : CLOSE_WATCHDOG_MS;
    closeTimerId = window.setTimeout(finalizeClose, fadeMs);
    closeWatchdogId = window.setTimeout(finalizeClose, watchdogMs);
  }

  function openShowcase(triggerEl) {
    if (!dialogEl) dialogEl = document.getElementById('logo-showcase');
    if (!dialogEl) return;

    if (!canvasEl) canvasEl = document.getElementById('logo-showcase-canvas');
    if (!emblemShellEl) emblemShellEl = dialogEl.querySelector('.showcase-emblem-shell');
    if (!closeBtnEl) closeBtnEl = document.getElementById('btn-close-showcase');

    if (lifecycle === 'open') return;
    if (lifecycle === 'closing') {
      finalizeClose();
    }

    clearLifecycleTimers();
    returnFocusEl = triggerEl || document.activeElement || null;
    lifecycle = 'open';
    elapsedSec = 0;

    dialogEl.classList.remove('is-active', 'is-closing');
    resetEmblemTiltVars();

    try {
      if (typeof dialogEl.showModal === 'function') {
        if (!dialogEl.open) {
          dialogEl.showModal();
        }
      } else {
        dialogEl.setAttribute('open', '');
      }
    } catch {
      dialogEl.setAttribute('open', '');
    }

    void dialogEl.offsetWidth;
    if (reducedMotionMQ.matches || document.hidden) {
      dialogEl.classList.add('is-active');
    } else {
      openFrameId = window.requestAnimationFrame(() => {
        openFrameId = 0;
        if (lifecycle === 'open' && dialogEl) {
          dialogEl.classList.add('is-active');
        }
      });
    }

    if (closeBtnEl && !dialogEl.contains(document.activeElement)) {
      try {
        closeBtnEl.focus({ preventScroll: true });
      } catch {
        // ignore focus errors
      }
    }

    if (isDesktopTiltAllowed()) {
      bindDesktopTilt();
    }
    startLavaLoopIfAllowed();
    startLavaAudio(true, true);
  }

  // ---------------------------------------------------------------------------
  // 7. Eventos delegados, teclado, visibilidad y cambios de preferencias
  // ---------------------------------------------------------------------------
  function hasNonEmptySelection() {
    try {
      const sel = typeof window.getSelection === 'function' ? window.getSelection() : null;
      return Boolean(sel && String(sel).trim().length > 0);
    } catch {
      return false;
    }
  }

  function onDocumentClickCapture(e) {
    const target = e.target;
    if (!target || typeof target.closest !== 'function') return;

    const trigger = target.closest(TRIGGER_SELECTOR);
    if (!trigger) return;
    if (dialogEl && dialogEl.contains(trigger)) return;

    e.preventDefault();
    e.stopPropagation();
    openShowcase(trigger);
  }

  function onDocumentKeyDownCapture(e) {
    if (lifecycle === 'open' && e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      closeShowcase();
      return;
    }

    if (e.key !== 'Enter' && e.key !== ' ') return;
    const target = e.target;
    if (!target || typeof target.closest !== 'function') return;
    const trigger = target.closest(TRIGGER_SELECTOR);
    if (!trigger) return;
    if (dialogEl && dialogEl.contains(trigger)) return;

    const tag = trigger.tagName ? trigger.tagName.toUpperCase() : '';
    if (tag === 'BUTTON' || tag === 'A') return;

    e.preventDefault();
    e.stopPropagation();
    openShowcase(trigger);
  }

  function onDialogClick(e) {
    if (lifecycle !== 'open') return;
    const target = e.target;
    const hitCloseBtn =
      target && typeof target.closest === 'function' && Boolean(target.closest('#btn-close-showcase'));

    if (hitCloseBtn) {
      e.preventDefault();
      e.stopPropagation();
      closeShowcase();
      return;
    }

    if (hasNonEmptySelection()) return;

    e.stopPropagation();
    closeShowcase();
  }

  function onDialogCancel(e) {
    e.preventDefault();
    closeShowcase();
  }

  function onDialogNativeClose() {
    if (lifecycle !== 'closed') {
      finalizeClose();
    }
  }

  function onVisibilityChange() {
    if (document.hidden) {
      if (lifecycle === 'open') {
        stopLavaLoop(false);
        stopLavaAudio(true);
      } else {
        suspendAudioContextIfRunning();
      }
      return;
    }
    if (lifecycle === 'open') {
      startLavaLoopIfAllowed();
      startLavaAudio(false, false);
    }
  }

  function onEnvironmentChange() {
    if (lifecycle !== 'open') return;
    if (reducedMotionMQ.matches) {
      stopLavaLoop(true);
      unbindDesktopTilt();
      resetEmblemTiltVars();
    } else {
      if (isDesktopTiltAllowed()) {
        bindDesktopTilt();
      } else {
        unbindDesktopTilt();
        resetEmblemTiltVars();
      }
      startLavaLoopIfAllowed();
    }
  }

  function init() {
    dialogEl = document.getElementById('logo-showcase');
    if (dialogEl) {
      canvasEl = document.getElementById('logo-showcase-canvas');
      emblemShellEl = dialogEl.querySelector('.showcase-emblem-shell');
      closeBtnEl = document.getElementById('btn-close-showcase');

      dialogEl.addEventListener('click', onDialogClick);
      dialogEl.addEventListener('cancel', onDialogCancel);
      dialogEl.addEventListener('close', onDialogNativeClose);
    }

    document.addEventListener('click', onDocumentClickCapture, true);
    document.addEventListener('keydown', onDocumentKeyDownCapture, true);
    document.addEventListener('visibilitychange', onVisibilityChange);

    scheduleNoisePrewarm();

    listenMediaQuery(finePointerMQ, onEnvironmentChange);
    listenMediaQuery(coarsePointerMQ, onEnvironmentChange);
    listenMediaQuery(reducedMotionMQ, onEnvironmentChange);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})();
