(() => {
  'use strict';

  /* ==========================================================================
     FORJA MESETA v11 — fx.js (Aislado, cero mutaciones de datos)
     - Intro interactiva «Puerta del Templo» con Zoom 3D en cada apertura.
     - Embers canvas desktop-only, audio forja 3 etapas, hook opcional de vídeo.
     - Evento temprano forja:intro-preparing para 0 flash antes de abrir puerta.
     - Solo lectura; sin escrituras de almacenamiento, sin llamadas de red,
       sin inserción HTML cruda ni ejecución dinámica.
     ========================================================================== */

  const DATA_STORAGE_KEY = 'libreta_meseta_v1';

  const DOOR_ENTER_MS = 1350;
  const DOOR_ENTER_WATCHDOG_MS = 1750;
  const DOOR_ENTER_REDUCED_MS = 160;
  const DOOR_SKIP_MS = 190;
  const DOOR_SKIP_WATCHDOG_MS = 360;
  const DOOR_AUTH_DELAY_MS = 100;

  const POP_MAX_NODES = 18;
  const POP_DURATION_MS = 620;
  const SPLIT_FLASH_MS = 260;
  const OPTIMAL_PULSE_MS = 900;
  const RANK_ACTION_WINDOW_MS = 1500;
  const RANK_UP_CLASS_MS = 1650;

  const CURSOR_LERP = 0.12;
  const PARTICLE_COUNT = 30;
  const DUST_COUNT = 20; // ~65% ceniza de forja, ~35% brasas
  const MOUSE_REPEL_RADIUS = 140;
  const MAX_DPR = 1.5;

  const MAX_TILT_DEG = 2.5;
  const TILT_SELECTOR = '.hero-banner, #rank-card, .legend-card, .chart-card, .iron-tools-card';
  const RANK_MAP = { I: 1, II: 2, III: 3, IV: 4, V: 5 };

  // ---------------------------------------------------------------------------
  // 1. Safe environment & storage helpers
  // ---------------------------------------------------------------------------
  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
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

  function isBlockedByAuthOrDialog() {
    if (document.body && document.body.classList.contains('auth-locked')) return true;
    return Boolean(document.querySelector('dialog[open]'));
  }

  function parseColorToRGB(raw, fallback) {
    if (!raw || typeof raw !== 'string') return fallback;
    const str = raw.trim();

    if (str.startsWith('#')) {
      const hex = str.slice(1);
      if (hex.length === 3) {
        const r = parseInt(hex[0] + hex[0], 16);
        const g = parseInt(hex[1] + hex[1], 16);
        const b = parseInt(hex[2] + hex[2], 16);
        if (Number.isFinite(r) && Number.isFinite(g) && Number.isFinite(b)) {
          return [r, g, b];
        }
      } else if (hex.length >= 6) {
        const r = parseInt(hex.slice(0, 2), 16);
        const g = parseInt(hex.slice(2, 4), 16);
        const b = parseInt(hex.slice(4, 6), 16);
        if (Number.isFinite(r) && Number.isFinite(g) && Number.isFinite(b)) {
          return [r, g, b];
        }
      }
      return fallback;
    }

    const match = str.match(/rgba?\(\s*(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)/i);
    if (match) {
      return [
        clamp(Math.round(parseFloat(match[1])), 0, 255),
        clamp(Math.round(parseFloat(match[2])), 0, 255),
        clamp(Math.round(parseFloat(match[3])), 0, 255),
      ];
    }

    return fallback;
  }

  function isLightPalette() {
    const root = document.documentElement;
    return (
      root.getAttribute('data-palette') === 'tiza' ||
      root.getAttribute('data-theme') === 'light'
    );
  }

  // ---------------------------------------------------------------------------
  // 2. Reactive environment guards
  // ---------------------------------------------------------------------------
  const finePointerMQ = createMediaQuery('(hover: hover) and (pointer: fine)');
  const reducedMotionMQ = createMediaQuery('(prefers-reduced-motion: reduce)');
  const desktopLayoutMQ = createMediaQuery('(min-width: 720px)');

  function isDesktopFXAllowed() {
    return Boolean(finePointerMQ.matches && !reducedMotionMQ.matches);
  }

  // ---------------------------------------------------------------------------
  // 3. Web Audio Forge Engine (exclusivo, cero dobles con app.js)
  // ---------------------------------------------------------------------------
  let audioCtx = null;
  let noiseBuffer = null;
  let softClipCurve = null;
  const channelCooldowns = new Map();

  function canPlayChannel(channel, cooldownMs) {
    const now = performance.now();
    const last = channelCooldowns.get(channel) || 0;
    if (now - last < cooldownMs) return false;
    channelCooldowns.set(channel, now);
    return true;
  }

  function ensureAudioContext() {
    try {
      if (!audioCtx) {
        const Ctor = window.AudioContext || window.webkitAudioContext;
        if (!Ctor) return null;
        audioCtx = new Ctor();
      }
      if (audioCtx.state === 'suspended') {
        const p = audioCtx.resume();
        if (p && typeof p.catch === 'function') p.catch(() => {});
      }
      return audioCtx;
    } catch {
      return null;
    }
  }

  function getNoiseBuffer(ctx) {
    if (noiseBuffer && noiseBuffer.sampleRate === ctx.sampleRate) {
      return noiseBuffer;
    }
    const len = Math.floor(ctx.sampleRate * 1.0);
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    noiseBuffer = buffer;
    return buffer;
  }

  function getSoftClipCurve() {
    if (softClipCurve) return softClipCurve;
    const samples = 256;
    const curve = new Float32Array(samples);
    for (let i = 0; i < samples; i++) {
      const x = (i * 2) / (samples - 1) - 1;
      curve[i] = Math.tanh(x * 1.85);
    }
    softClipCurve = curve;
    return curve;
  }

  function playWhooshTab() {
    if (!isSoundAllowed() || !canPlayChannel('tab', 110)) return;
    const ctx = ensureAudioContext();
    if (!ctx) return;

    try {
      const t = ctx.currentTime;
      const src = ctx.createBufferSource();
      src.buffer = getNoiseBuffer(ctx);

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.Q.setValueAtTime(1.8, t);
      filter.frequency.setValueAtTime(320, t);
      filter.frequency.exponentialRampToValueAtTime(980, t + 0.065);
      filter.frequency.exponentialRampToValueAtTime(260, t + 0.16);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.045, t + 0.045);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.165);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      src.start(t);
      src.stop(t + 0.18);
    } catch {
      // Audio error ignored
    }
  }

  function playDetentHeavy() {
    if (!isSoundAllowed() || !canPlayChannel('detentHeavy', 90)) return;
    const ctx = ensureAudioContext();
    if (!ctx) return;

    try {
      const t = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(135, t);
      osc.frequency.exponentialRampToValueAtTime(82, t + 0.075);

      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.085, t + 0.005);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.08);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.09);
    } catch {
      // Audio error ignored
    }
  }

  function playDetentFine() {
    if (!isSoundAllowed() || !canPlayChannel('detentFine', 70)) return;
    const ctx = ensureAudioContext();
    if (!ctx) return;

    try {
      const t = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(920, t);
      osc.frequency.exponentialRampToValueAtTime(620, t + 0.032);

      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.055, t + 0.003);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.036);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.042);
    } catch {
      // Audio error ignored
    }
  }

  function playPlateClink() {
    if (!isSoundAllowed() || !canPlayChannel('plateClink', 220)) return;
    const ctx = ensureAudioContext();
    if (!ctx) return;

    try {
      const t = ctx.currentTime;
      const highpass = ctx.createBiquadFilter();
      highpass.type = 'highpass';
      highpass.frequency.setValueAtTime(800, t);
      highpass.connect(ctx.destination);

      const partials = [
        { freq: 1480, amp: 0.046, decay: 0.17 },
        { freq: 2210, amp: 0.032, decay: 0.135 },
        { freq: 3190, amp: 0.02, decay: 0.1 },
      ];

      for (const p of partials) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(p.freq, t);
        osc.frequency.exponentialRampToValueAtTime(p.freq * 0.985, t + p.decay);

        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.linearRampToValueAtTime(p.amp, t + 0.003);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + p.decay);

        osc.connect(gain);
        gain.connect(highpass);
        osc.start(t);
        osc.stop(t + p.decay + 0.015);
      }
    } catch {
      // Audio error ignored
    }
  }

  function playOptimalChime() {
    if (!isSoundAllowed() || !canPlayChannel('optimalChime', 600)) return;
    const ctx = ensureAudioContext();
    if (!ctx) return;

    try {
      const t = ctx.currentTime;
      const notes = [
        { freq: 523.25, offset: 0, dur: 0.24, amp: 0.06 },
        { freq: 659.25, offset: 0.085, dur: 0.26, amp: 0.06 },
        { freq: 783.99, offset: 0.17, dur: 0.25, amp: 0.068 },
      ];

      for (const n of notes) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(n.freq, t + n.offset);

        gain.gain.setValueAtTime(0.0001, t + n.offset);
        gain.gain.linearRampToValueAtTime(n.amp, t + n.offset + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + n.offset + n.dur);

        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t + n.offset);
        osc.stop(t + n.offset + n.dur + 0.02);
      }
    } catch {
      // Audio error ignored
    }
  }

  function playLegendSwoosh() {
    if (!isSoundAllowed() || !canPlayChannel('legendSwoosh', 140)) return;
    const ctx = ensureAudioContext();
    if (!ctx) return;

    try {
      const t = ctx.currentTime;
      const src = ctx.createBufferSource();
      src.buffer = getNoiseBuffer(ctx);

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.Q.setValueAtTime(1.4, t);
      filter.frequency.setValueAtTime(500, t);
      filter.frequency.exponentialRampToValueAtTime(1600, t + 0.08);
      filter.frequency.exponentialRampToValueAtTime(400, t + 0.21);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.044, t + 0.055);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.215);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      src.start(t);
      src.stop(t + 0.23);
    } catch {
      // Audio error ignored
    }
  }

  function playRestGong() {
    if (!isSoundAllowed() || !canPlayChannel('restGong', 250)) return;
    const ctx = ensureAudioContext();
    if (!ctx) return;

    try {
      const t = ctx.currentTime;
      const lowpass = ctx.createBiquadFilter();
      lowpass.type = 'lowpass';
      lowpass.frequency.setValueAtTime(900, t);
      lowpass.connect(ctx.destination);

      const tones = [
        { freq: 196.0, amp: 0.068, dur: 1.15 },
        { freq: 293.66, amp: 0.04, dur: 0.98 },
        { freq: 587.33, amp: 0.02, dur: 0.78 },
      ];

      for (const item of tones) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(item.freq, t);

        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.linearRampToValueAtTime(item.amp, t + 0.045);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + item.dur);

        osc.connect(gain);
        gain.connect(lowpass);
        osc.start(t);
        osc.stop(t + item.dur + 0.03);
      }
    } catch {
      // Audio error ignored
    }
  }

  function playForgePowerChord() {
    if (!isSoundAllowed() || !canPlayChannel('rankUp', 1200)) return;
    const ctx = ensureAudioContext();
    if (!ctx) return;

    try {
      const t = ctx.currentTime;
      const shaper = ctx.createWaveShaper();
      shaper.curve = getSoftClipCurve();
      shaper.oversample = '2x';

      const lowpass = ctx.createBiquadFilter();
      lowpass.type = 'lowpass';
      lowpass.frequency.setValueAtTime(1400, t);
      lowpass.Q.setValueAtTime(0.8, t);

      const master = ctx.createGain();
      master.gain.setValueAtTime(0.0001, t);
      master.gain.linearRampToValueAtTime(0.09, t + 0.035);
      master.gain.exponentialRampToValueAtTime(0.042, t + 0.45);
      master.gain.exponentialRampToValueAtTime(0.0001, t + 1.45);

      shaper.connect(lowpass);
      lowpass.connect(master);
      master.connect(ctx.destination);

      // D2 + A2 + D3 + A3 + D4
      const freqs = [
        { freq: 73.42, type: 'sawtooth', amp: 0.24 },
        { freq: 110.0, type: 'sawtooth', amp: 0.19 },
        { freq: 146.83, type: 'sawtooth', amp: 0.2 },
        { freq: 220.0, type: 'triangle', amp: 0.16 },
        { freq: 293.66, type: 'triangle', amp: 0.12 },
      ];

      for (const f of freqs) {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = f.type;
        osc.frequency.setValueAtTime(f.freq, t);
        g.gain.setValueAtTime(f.amp, t);
        osc.connect(g);
        g.connect(shaper);
        osc.start(t);
        osc.stop(t + 1.5);
      }
    } catch {
      // Audio error ignored
    }
  }

  function playStationHover() {
    if (!isSoundAllowed() || !canPlayChannel('stationHover', 95)) return;
    const ctx = ensureAudioContext();
    if (!ctx) return;

    try {
      const t = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(1680, t);
      osc.frequency.exponentialRampToValueAtTime(1180, t + 0.024);

      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.024, t + 0.002);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.028);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.034);
    } catch {
      // Audio error ignored
    }
  }

  function playStationClick() {
    if (!isSoundAllowed() || !canPlayChannel('stationClick', 65)) return;
    const ctx = ensureAudioContext();
    if (!ctx) return;

    try {
      const t = ctx.currentTime;

      // Golpe seco de hierro
      const bodyOsc = ctx.createOscillator();
      const bodyGain = ctx.createGain();
      bodyOsc.type = 'triangle';
      bodyOsc.frequency.setValueAtTime(215, t);
      bodyOsc.frequency.exponentialRampToValueAtTime(108, t + 0.048);
      bodyGain.gain.setValueAtTime(0.0001, t);
      bodyGain.gain.linearRampToValueAtTime(0.068, t + 0.003);
      bodyGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.056);
      bodyOsc.connect(bodyGain);
      bodyGain.connect(ctx.destination);
      bodyOsc.start(t);
      bodyOsc.stop(t + 0.065);

      // Detente metálico agudo
      const tickOsc = ctx.createOscillator();
      const tickGain = ctx.createGain();
      tickOsc.type = 'sine';
      tickOsc.frequency.setValueAtTime(1420, t);
      tickOsc.frequency.exponentialRampToValueAtTime(860, t + 0.028);
      tickGain.gain.setValueAtTime(0.0001, t);
      tickGain.gain.linearRampToValueAtTime(0.036, t + 0.002);
      tickGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.032);
      tickOsc.connect(tickGain);
      tickGain.connect(ctx.destination);
      tickOsc.start(t);
      tickOsc.stop(t + 0.038);
    } catch {
      // Audio error ignored
    }
  }

  function playForgeDoorOpen() {
    if (!isSoundAllowed() || !canPlayChannel('forgeDoor', 800)) return;
    const ctx = ensureAudioContext();
    if (!ctx) return;

    try {
      const t = ctx.currentTime;

      // Etapa 1: Choque metálico nítido del cerrojo (0.00s - 0.16s)
      const latchSrc = ctx.createBufferSource();
      latchSrc.buffer = getNoiseBuffer(ctx);
      const latchBp = ctx.createBiquadFilter();
      latchBp.type = 'bandpass';
      latchBp.Q.setValueAtTime(2.6, t);
      latchBp.frequency.setValueAtTime(2400, t);
      latchBp.frequency.exponentialRampToValueAtTime(980, t + 0.055);
      const latchNoiseGain = ctx.createGain();
      latchNoiseGain.gain.setValueAtTime(0.0001, t);
      latchNoiseGain.gain.linearRampToValueAtTime(0.072, t + 0.003);
      latchNoiseGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.075);
      latchSrc.connect(latchBp);
      latchBp.connect(latchNoiseGain);
      latchNoiseGain.connect(ctx.destination);
      latchSrc.start(t);
      latchSrc.stop(t + 0.09);

      const latchHp = ctx.createBiquadFilter();
      latchHp.type = 'highpass';
      latchHp.frequency.setValueAtTime(680, t);
      latchHp.connect(ctx.destination);
      const latchPartials = [
        { freq: 920, amp: 0.044, dur: 0.18 },
        { freq: 1560, amp: 0.03, dur: 0.14 },
        { freq: 2380, amp: 0.018, dur: 0.095 },
      ];
      for (const p of latchPartials) {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(p.freq, t);
        osc.frequency.exponentialRampToValueAtTime(p.freq * 0.94, t + p.dur);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(p.amp, t + 0.004);
        g.gain.exponentialRampToValueAtTime(0.0001, t + p.dur);
        osc.connect(g);
        g.connect(latchHp);
        osc.start(t);
        osc.stop(t + p.dur + 0.02);
      }

      // Etapa 2: Arrastre y desplazamiento pesado de hojas de hierro (0.07s - 1.08s)
      const swingStart = t + 0.07;
      const rumbleSrc = ctx.createBufferSource();
      rumbleSrc.buffer = getNoiseBuffer(ctx);
      const rumbleFilter = ctx.createBiquadFilter();
      rumbleFilter.type = 'bandpass';
      rumbleFilter.Q.setValueAtTime(1.15, swingStart);
      rumbleFilter.frequency.setValueAtTime(92, swingStart);
      rumbleFilter.frequency.exponentialRampToValueAtTime(220, swingStart + 0.4);
      rumbleFilter.frequency.exponentialRampToValueAtTime(76, swingStart + 0.96);
      const rumbleGain = ctx.createGain();
      rumbleGain.gain.setValueAtTime(0.0001, swingStart);
      rumbleGain.gain.linearRampToValueAtTime(0.09, swingStart + 0.1);
      rumbleGain.gain.exponentialRampToValueAtTime(0.036, swingStart + 0.58);
      rumbleGain.gain.exponentialRampToValueAtTime(0.0001, swingStart + 1.0);
      rumbleSrc.connect(rumbleFilter);
      rumbleFilter.connect(rumbleGain);
      rumbleGain.connect(ctx.destination);
      rumbleSrc.start(swingStart);
      rumbleSrc.stop(swingStart + 1.04);

      const scrapeSrc = ctx.createBufferSource();
      scrapeSrc.buffer = getNoiseBuffer(ctx);
      const scrapeFilter = ctx.createBiquadFilter();
      scrapeFilter.type = 'bandpass';
      scrapeFilter.Q.setValueAtTime(3.2, swingStart);
      scrapeFilter.frequency.setValueAtTime(420, swingStart);
      scrapeFilter.frequency.exponentialRampToValueAtTime(680, swingStart + 0.34);
      scrapeFilter.frequency.exponentialRampToValueAtTime(260, swingStart + 0.82);
      const scrapeGain = ctx.createGain();
      scrapeGain.gain.setValueAtTime(0.0001, swingStart);
      scrapeGain.gain.linearRampToValueAtTime(0.022, swingStart + 0.12);
      scrapeGain.gain.exponentialRampToValueAtTime(0.0001, swingStart + 0.85);
      scrapeSrc.connect(scrapeFilter);
      scrapeFilter.connect(scrapeGain);
      scrapeGain.connect(ctx.destination);
      scrapeSrc.start(swingStart);
      scrapeSrc.stop(swingStart + 0.88);

      const subOsc = ctx.createOscillator();
      const subGain = ctx.createGain();
      subOsc.type = 'triangle';
      subOsc.frequency.setValueAtTime(72, swingStart);
      subOsc.frequency.exponentialRampToValueAtTime(38, swingStart + 0.9);
      subGain.gain.setValueAtTime(0.0001, swingStart);
      subGain.gain.linearRampToValueAtTime(0.095, swingStart + 0.065);
      subGain.gain.exponentialRampToValueAtTime(0.0001, swingStart + 0.96);
      subOsc.connect(subGain);
      subGain.connect(ctx.destination);
      subOsc.start(swingStart);
      subOsc.stop(swingStart + 1.0);

      // Etapa 3: Acorde de resonancia profunda del templo (0.28s - 1.65s)
      const chordStart = t + 0.28;
      const bloomLp = ctx.createBiquadFilter();
      bloomLp.type = 'lowpass';
      bloomLp.frequency.setValueAtTime(380, chordStart);
      bloomLp.frequency.exponentialRampToValueAtTime(1650, chordStart + 0.44);
      bloomLp.frequency.exponentialRampToValueAtTime(720, chordStart + 1.32);
      const bloomGain = ctx.createGain();
      bloomGain.gain.setValueAtTime(0.0001, chordStart);
      bloomGain.gain.linearRampToValueAtTime(0.058, chordStart + 0.22);
      bloomGain.gain.exponentialRampToValueAtTime(0.0001, chordStart + 1.36);
      bloomLp.connect(bloomGain);
      bloomGain.connect(ctx.destination);

      const chord = [
        { freq: 73.42, type: 'sawtooth', amp: 0.2 },
        { freq: 110.0, type: 'triangle', amp: 0.22 },
        { freq: 146.83, type: 'sawtooth', amp: 0.2 },
        { freq: 220.0, type: 'triangle', amp: 0.18 },
        { freq: 293.66, type: 'sine', amp: 0.14 },
      ];
      for (const c of chord) {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = c.type;
        osc.frequency.setValueAtTime(c.freq, chordStart);
        g.gain.setValueAtTime(c.amp, chordStart);
        osc.connect(g);
        g.connect(bloomLp);
        osc.start(chordStart);
        osc.stop(chordStart + 1.4);
      }
    } catch {
      // Audio error ignored
    }
  }

  // ---------------------------------------------------------------------------
  // 4. Intro interactiva «Puerta del Templo» con Zoom 3D (#forge-intro)
  // ---------------------------------------------------------------------------
  let introEl = null;
  let doorSceneEl = null;
  let introPhase = 'closed'; // 'closed' | 'ready' | 'entering' | 'skipping'
  let pendingIntroOutcome = null; // 'entered' | 'skipped' | null
  let introHideTimer = 0;
  let introWatchdogTimer = 0;
  let introAuthDelayTimer = 0;
  let authBodyObserver = null;
  let authDialogRef = null;
  let onboardingDialogRef = null;
  let authUnlockBound = false;
  let introKeyBound = false;
  let doorParallaxBound = false;
  let introReturnFocusEl = null;

  // Desktop-only ember loop for #intro-embers-canvas
  const INTRO_EMBER_COUNT = 26;
  let emberCanvas = null;
  let emberCtx = null;
  let emberRafId = 0;
  let emberLastTime = 0;
  let emberW = 0;
  let emberH = 0;
  let emberResizeBound = false;
  let embers = [];

  // Opt-in video hook (#intro-video-slot)
  let introVideoEl = null;
  let introVideoErrorBound = false;

  function createEmber(randomY) {
    const w = emberW || window.innerWidth || 1280;
    const h = emberH || window.innerHeight || 720;
    const centerBias = (Math.random() + Math.random()) * 0.5;
    return {
      x: centerBias * w,
      y: randomY ? Math.random() * h : h + Math.random() * 28,
      vx: (Math.random() - 0.5) * 18,
      vy: -(22 + Math.random() * 44),
      radius: 0.9 + Math.random() * 1.9,
      alpha: 0.25 + Math.random() * 0.52,
      life: Math.random() * Math.PI * 2,
      flicker: 2.2 + Math.random() * 3.4,
      warmGold: Math.random() < 0.62,
    };
  }

  function resizeEmberCanvas() {
    if (!emberCanvas || !emberCtx) return;
    emberW = window.innerWidth || 1280;
    emberH = window.innerHeight || 720;
    const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
    emberCanvas.width = Math.max(1, Math.floor(emberW * dpr));
    emberCanvas.height = Math.max(1, Math.floor(emberH * dpr));
    emberCanvas.style.width = `${emberW}px`;
    emberCanvas.style.height = `${emberH}px`;
    emberCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function shouldRunIntroEmbers() {
    if (!isDesktopFXAllowed()) return false;
    if (introPhase !== 'ready' && introPhase !== 'entering') return false;
    if (document.hidden) return false;
    return true;
  }

  function stopIntroEmbers(clearSize) {
    if (emberRafId) {
      window.cancelAnimationFrame(emberRafId);
      emberRafId = 0;
    }
    emberLastTime = 0;
    if (emberResizeBound) {
      emberResizeBound = false;
      window.removeEventListener('resize', resizeEmberCanvas);
    }
    if (emberCtx && emberW > 0 && emberH > 0) {
      emberCtx.clearRect(0, 0, emberW, emberH);
    }
    if (clearSize && emberCanvas) {
      emberCanvas.width = 0;
      emberCanvas.height = 0;
      emberCanvas.style.removeProperty('width');
      emberCanvas.style.removeProperty('height');
      emberW = 0;
      emberH = 0;
    }
  }

  function renderIntroEmbersFrame(now) {
    emberRafId = 0;
    if (!shouldRunIntroEmbers() || !emberCtx || emberW <= 0 || emberH <= 0) {
      emberLastTime = 0;
      return;
    }

    if (!emberLastTime) emberLastTime = now;
    const dt = Math.min((now - emberLastTime) / 1000, 0.05);
    emberLastTime = now;

    emberCtx.clearRect(0, 0, emberW, emberH);
    const tSec = now * 0.001;
    const draftBoost = introPhase === 'entering' ? 2.45 : 1.0;

    for (let i = 0; i < embers.length; i++) {
      const e = embers[i];
      const sway = Math.sin(tSec * 1.4 + e.life) * 14;
      e.x += (e.vx + sway) * dt * draftBoost;
      e.y += e.vy * dt * draftBoost;

      if (e.y < -18 || e.x < -24 || e.x > emberW + 24) {
        embers[i] = createEmber(false);
        continue;
      }

      const normY = clamp(e.y / emberH, 0, 1);
      const edgeFade = Math.min(1, normY * 3.2) * Math.min(1, (1 - normY) * 4.5 + 0.25);
      const twinkle = 0.65 + 0.35 * Math.sin(tSec * e.flicker + e.life);
      const a = clamp(e.alpha * edgeFade * twinkle, 0, 0.85);
      if (a <= 0.01) continue;

      const rgb = e.warmGold ? '240, 178, 72' : '232, 82, 48';
      emberCtx.beginPath();
      emberCtx.fillStyle = `rgba(${rgb}, ${a.toFixed(3)})`;
      emberCtx.arc(e.x, e.y, e.radius, 0, Math.PI * 2);
      emberCtx.fill();

      if (e.radius > 1.55) {
        emberCtx.beginPath();
        emberCtx.fillStyle = `rgba(${rgb}, ${(a * 0.28).toFixed(3)})`;
        emberCtx.arc(e.x, e.y, e.radius * 2.6, 0, Math.PI * 2);
        emberCtx.fill();
      }
    }

    emberRafId = window.requestAnimationFrame(renderIntroEmbersFrame);
  }

  function startIntroEmbersIfAllowed() {
    if (!isDesktopFXAllowed()) {
      stopIntroEmbers(true);
      return;
    }
    if (!emberCanvas) emberCanvas = document.getElementById('intro-embers-canvas');
    if (!emberCanvas) return;
    emberCtx = emberCanvas.getContext('2d');
    if (!emberCtx || !shouldRunIntroEmbers()) return;

    if (emberW <= 0 || emberH <= 0) {
      resizeEmberCanvas();
    }
    if (embers.length !== INTRO_EMBER_COUNT) {
      embers = [];
      for (let i = 0; i < INTRO_EMBER_COUNT; i++) {
        embers.push(createEmber(true));
      }
    }
    if (!emberResizeBound) {
      emberResizeBound = true;
      window.addEventListener('resize', resizeEmberCanvas, { passive: true });
    }
    if (!emberRafId) {
      emberLastTime = 0;
      emberRafId = window.requestAnimationFrame(renderIntroEmbersFrame);
    }
  }

  function hideIntroVideoFallback() {
    if (!introVideoEl) return;
    try {
      introVideoEl.pause();
    } catch {
      // ignore
    }
    introVideoEl.setAttribute('hidden', '');
    if (introEl) introEl.classList.remove('has-intro-video');
  }

  function onIntroVideoError() {
    hideIntroVideoFallback();
  }

  function tryActivateIntroVideo() {
    introVideoEl = document.getElementById('intro-video-slot');
    if (!introVideoEl) return;
    const rawSrc =
      introVideoEl.dataset && typeof introVideoEl.dataset.src === 'string'
        ? introVideoEl.dataset.src.trim()
        : '';
    if (!rawSrc || reducedMotionMQ.matches) {
      hideIntroVideoFallback();
      return;
    }

    if (!introVideoErrorBound) {
      introVideoErrorBound = true;
      introVideoEl.addEventListener('error', onIntroVideoError);
    }

    try {
      introVideoEl.muted = true;
      introVideoEl.playsInline = true;
      if (introVideoEl.getAttribute('src') !== rawSrc) {
        introVideoEl.setAttribute('src', rawSrc);
      }
      introVideoEl.removeAttribute('hidden');
      const playPromise = introVideoEl.play();
      if (playPromise && typeof playPromise.then === 'function') {
        playPromise
          .then(() => {
            if (introPhase === 'ready' || introPhase === 'entering') {
              if (introEl) introEl.classList.add('has-intro-video');
            } else {
              hideIntroVideoFallback();
            }
          })
          .catch(() => {
            hideIntroVideoFallback();
          });
      } else if (introEl) {
        introEl.classList.add('has-intro-video');
      }
    } catch {
      hideIntroVideoFallback();
    }
  }

  function stopIntroVideo() {
    if (!introVideoEl) introVideoEl = document.getElementById('intro-video-slot');
    if (!introVideoEl) return;
    try {
      introVideoEl.pause();
      if (introVideoEl.readyState >= 1) {
        introVideoEl.currentTime = 0;
      }
    } catch {
      // ignore
    }
    introVideoEl.setAttribute('hidden', '');
    if (introEl) introEl.classList.remove('has-intro-video');
  }

  function clearIntroTimers() {
    if (introHideTimer) {
      clearTimeout(introHideTimer);
      introHideTimer = 0;
    }
    if (introWatchdogTimer) {
      clearTimeout(introWatchdogTimer);
      introWatchdogTimer = 0;
    }
    if (introAuthDelayTimer) {
      clearTimeout(introAuthDelayTimer);
      introAuthDelayTimer = 0;
    }
  }

  function disconnectIntroWaiters() {
    if (authBodyObserver) {
      authBodyObserver.disconnect();
      authBodyObserver = null;
    }
    if (authDialogRef) {
      authDialogRef.removeEventListener('close', onAuthEventForIntro);
      authDialogRef = null;
    }
    if (onboardingDialogRef) {
      onboardingDialogRef.removeEventListener('close', onAuthEventForIntro);
      onboardingDialogRef = null;
    }
    if (authUnlockBound) {
      authUnlockBound = false;
      window.removeEventListener('forja:auth-unlocked', onAuthEventForIntro);
    }
  }

  function resetDoorParallaxVars() {
    if (!doorSceneEl) return;
    doorSceneEl.style.setProperty('--dx', '0');
    doorSceneEl.style.setProperty('--dy', '0');
  }

  function onDoorPointerMove(e) {
    if (introPhase !== 'ready' || !isDesktopFXAllowed() || e.pointerType === 'touch') return;
    if (!doorSceneEl) return;
    const w = window.innerWidth || 1280;
    const h = window.innerHeight || 720;
    const nx = clamp((e.clientX / w - 0.5) * 2, -1, 1);
    const ny = clamp((e.clientY / h - 0.5) * 2, -1, 1);
    doorSceneEl.style.setProperty('--dx', nx.toFixed(3));
    doorSceneEl.style.setProperty('--dy', ny.toFixed(3));
  }

  function onDoorPointerLeave() {
    resetDoorParallaxVars();
  }

  function bindDoorParallax() {
    if (doorParallaxBound || !introEl || !isDesktopFXAllowed()) return;
    doorParallaxBound = true;
    introEl.addEventListener('pointermove', onDoorPointerMove, { passive: true });
    introEl.addEventListener('pointerleave', onDoorPointerLeave);
  }

  function unbindDoorParallax() {
    if (!doorParallaxBound) return;
    doorParallaxBound = false;
    if (introEl) {
      introEl.removeEventListener('pointermove', onDoorPointerMove);
      introEl.removeEventListener('pointerleave', onDoorPointerLeave);
    }
    resetDoorParallaxVars();
  }

  function unbindIntroKeyListener() {
    if (!introKeyBound) return;
    introKeyBound = false;
    document.removeEventListener('keydown', onIntroKeyDown);
  }

  function restoreIntroFocus() {
    const target = introReturnFocusEl;
    introReturnFocusEl = null;

    if (
      target &&
      target.isConnected &&
      !target.disabled &&
      !(introEl && introEl.contains(target)) &&
      typeof target.focus === 'function' &&
      target.getClientRects().length > 0
    ) {
      try {
        target.focus({ preventScroll: true });
      } catch {
        // ignore focus errors
      }
      return;
    }

    const active = document.activeElement;
    if (active && introEl && introEl.contains(active) && typeof active.blur === 'function') {
      active.blur();
    }
  }

  function closeDoorIntro() {
    clearIntroTimers();
    unbindIntroKeyListener();
    unbindDoorParallax();
    stopIntroEmbers(true);
    stopIntroVideo();
    introPhase = 'closed';

    const outcome = pendingIntroOutcome;
    pendingIntroOutcome = null;

    if (introEl) {
      introEl.classList.remove(
        'is-ready',
        'is-entering',
        'is-skipping',
        'is-playing',
        'is-exiting',
        'has-intro-video'
      );
      introEl.style.pointerEvents = '';
      introEl.setAttribute('hidden', '');
    }

    if (outcome !== 'entered') {
      restoreIntroFocus();
    } else {
      introReturnFocusEl = null;
    }

    if (outcome === 'entered') {
      window.dispatchEvent(new CustomEvent('forja:intro-entered'));
    } else if (outcome === 'skipped') {
      window.dispatchEvent(new CustomEvent('forja:intro-skipped'));
    }

    startAmbientLoopIfAllowed();
  }

  function enterDoorIntro() {
    if (!introEl || introPhase !== 'ready') return;
    introPhase = 'entering';
    pendingIntroOutcome = 'entered';
    window.dispatchEvent(new CustomEvent('forja:intro-preparing'));

    clearIntroTimers();
    unbindIntroKeyListener();
    unbindDoorParallax();

    introEl.classList.remove('is-ready', 'is-skipping');
    void introEl.offsetWidth;
    introEl.classList.add('is-entering');
    introEl.style.pointerEvents = 'none';

    if (reducedMotionMQ.matches) {
      stopIntroEmbers(true);
      introHideTimer = window.setTimeout(closeDoorIntro, DOOR_ENTER_REDUCED_MS);
      introWatchdogTimer = window.setTimeout(closeDoorIntro, DOOR_ENTER_REDUCED_MS + 160);
      return;
    }

    if (isSoundAllowed()) {
      playForgeDoorOpen();
    }
    introHideTimer = window.setTimeout(closeDoorIntro, DOOR_ENTER_MS);
    introWatchdogTimer = window.setTimeout(closeDoorIntro, DOOR_ENTER_WATCHDOG_MS);
  }

  function skipDoorIntro() {
    if (!introEl || introPhase !== 'ready') return;
    introPhase = 'skipping';
    pendingIntroOutcome = 'skipped';
    window.dispatchEvent(new CustomEvent('forja:intro-preparing'));

    clearIntroTimers();
    unbindIntroKeyListener();
    unbindDoorParallax();
    stopIntroEmbers(true);

    introEl.classList.remove('is-ready', 'is-entering');
    introEl.classList.add('is-skipping');
    introEl.style.pointerEvents = 'none';

    if (isSoundAllowed()) {
      playDetentFine();
    }
    introHideTimer = window.setTimeout(closeDoorIntro, DOOR_SKIP_MS);
    introWatchdogTimer = window.setTimeout(closeDoorIntro, DOOR_SKIP_WATCHDOG_MS);
  }

  function onIntroKeyDown(e) {
    if (introPhase !== 'ready' || !introEl || introEl.hidden) return;
    if (document.querySelector('dialog[open]')) return;

    if (e.key === 'Escape') {
      e.preventDefault();
      skipDoorIntro();
      return;
    }

    if (e.key === 'Enter') {
      const active = document.activeElement;
      if (active && active.id === 'btn-intro-skip') return;
      e.preventDefault();
      enterDoorIntro();
    }
  }

  function openDoorIntro(options) {
    if (!introEl) introEl = document.getElementById('forge-intro');
    if (!introEl) return;
    doorSceneEl = document.getElementById('door-scene');

    const isReplay = Boolean(options && options.replay);
    if (!isReplay && isBlockedByAuthOrDialog()) {
      bindIntroAuthWaiters();
      return;
    }

    if (!isReplay && introPhase !== 'closed') return;

    clearIntroTimers();
    disconnectIntroWaiters();
    unbindIntroKeyListener();
    unbindDoorParallax();

    const active = document.activeElement;
    introReturnFocusEl =
      active && active instanceof HTMLElement && !introEl.contains(active) ? active : null;

    introPhase = 'ready';
    pendingIntroOutcome = null;
    stopAmbientLoop(); // 100% GPU para la puerta mientras esté visible
    resetDoorParallaxVars();
    window.dispatchEvent(new CustomEvent('forja:intro-preparing'));

    introEl.classList.remove('is-entering', 'is-skipping', 'is-playing', 'is-exiting', 'has-intro-video');
    introEl.style.pointerEvents = '';
    introEl.removeAttribute('hidden');
    void introEl.offsetWidth;
    introEl.classList.add('is-ready');

    introKeyBound = true;
    document.addEventListener('keydown', onIntroKeyDown);
    bindDoorParallax();
    startIntroEmbersIfAllowed();
    tryActivateIntroVideo();

    const enterBtn = document.getElementById('btn-intro-enter');
    if (enterBtn && typeof enterBtn.focus === 'function') {
      try {
        enterBtn.focus({ preventScroll: true });
      } catch {
        // ignore focus errors
      }
    }
  }

  function scheduleDeferredIntroCheck() {
    if (introPhase !== 'closed') return;
    if (introAuthDelayTimer) {
      clearTimeout(introAuthDelayTimer);
      introAuthDelayTimer = 0;
    }
    introAuthDelayTimer = window.setTimeout(() => {
      introAuthDelayTimer = 0;
      if (introPhase !== 'closed') return;

      if (!isBlockedByAuthOrDialog()) {
        openDoorIntro();
        return;
      }

      // Si ya no está auth-locked pero #onboarding-dialog está abierto, esperar a su cierre
      if (!document.body.classList.contains('auth-locked')) {
        const onboarding = document.getElementById('onboarding-dialog');
        if (onboarding && onboarding.hasAttribute('open')) {
          if (onboardingDialogRef !== onboarding) {
            if (onboardingDialogRef) {
              onboardingDialogRef.removeEventListener('close', onAuthEventForIntro);
            }
            onboardingDialogRef = onboarding;
            onboarding.addEventListener('close', onAuthEventForIntro, { once: true });
          }
        }
      }
    }, DOOR_AUTH_DELAY_MS);
  }

  function onAuthEventForIntro() {
    if (onboardingDialogRef && !onboardingDialogRef.hasAttribute('open')) {
      onboardingDialogRef = null;
    }
    scheduleDeferredIntroCheck();
  }

  function bindIntroAuthWaiters() {
    if (!authUnlockBound) {
      authUnlockBound = true;
      window.addEventListener('forja:auth-unlocked', onAuthEventForIntro);
    }

    const authDialog = document.getElementById('auth-dialog');
    if (authDialog && authDialogRef !== authDialog) {
      authDialogRef = authDialog;
      authDialog.addEventListener('close', onAuthEventForIntro, { once: true });
    }

    const onboardingDialog = document.getElementById('onboarding-dialog');
    if (onboardingDialog && onboardingDialog.hasAttribute('open') && onboardingDialogRef !== onboardingDialog) {
      onboardingDialogRef = onboardingDialog;
      onboardingDialog.addEventListener('close', onAuthEventForIntro, { once: true });
    }

    if (!authBodyObserver && typeof MutationObserver === 'function' && document.body) {
      authBodyObserver = new MutationObserver(() => {
        if (introPhase !== 'closed') {
          disconnectIntroWaiters();
          return;
        }
        if (!document.body.classList.contains('auth-locked')) {
          scheduleDeferredIntroCheck();
        }
      });
      authBodyObserver.observe(document.body, {
        attributes: true,
        attributeFilter: ['class'],
      });
    }
  }

  function initIntro() {
    introEl = document.getElementById('forge-intro');
    doorSceneEl = document.getElementById('door-scene');
    if (!introEl) return;

    if (!isBlockedByAuthOrDialog()) {
      openDoorIntro();
      return;
    }

    introEl.setAttribute('hidden', '');
    bindIntroAuthWaiters();
  }

  // ---------------------------------------------------------------------------
  // 5. Desktop FX: Halo de cursor (#cursor-glow) + Canvas ambiental
  // ---------------------------------------------------------------------------
  let cursorGlowEl = null;
  let ambientCanvas = null;
  let ambientCtx = null;
  let desktopFXActive = false;
  let rafId = 0;
  let lastFrameTime = 0;
  let viewportW = 0;
  let viewportH = 0;

  let pointerInside = false;
  let targetX = 0;
  let targetY = 0;
  let curX = 0;
  let curY = 0;

  let paletteObserver = null;
  let bodyPauseObserver = null;
  let paletteColors = {
    light: false,
    accent: [230, 59, 46],
    gold: [224, 168, 56],
    dust: [242, 239, 233],
  };

  let particles = [];

  function refreshPaletteColors() {
    const light = isLightPalette();
    const cs = window.getComputedStyle(document.documentElement);
    const accent = parseColorToRGB(
      cs.getPropertyValue('--accent'),
      light ? [169, 40, 25] : [230, 59, 46]
    );
    const gold = parseColorToRGB(
      cs.getPropertyValue('--gold'),
      light ? [126, 85, 9] : [224, 168, 56]
    );
    const dust = light ? [44, 40, 35] : [242, 239, 233];
    paletteColors = { light, accent, gold, dust };
  }

  function createParticle(index, randomY) {
    const isDust = index < DUST_COUNT;
    const width = viewportW || window.innerWidth || 1280;
    const height = viewportH || window.innerHeight || 720;
    return {
      isDust,
      useGold: Math.random() < 0.45,
      x: Math.random() * width,
      y: randomY ? Math.random() * height : height + Math.random() * 40,
      vx: (Math.random() - 0.5) * (isDust ? 9 : 14),
      vy: isDust ? -(6 + Math.random() * 10) : -(12 + Math.random() * 18),
      ox: 0,
      oy: 0,
      radius: isDust ? 0.7 + Math.random() * 1.1 : 1.0 + Math.random() * 1.4,
      baseAlpha: isDust
        ? 0.08 + Math.random() * 0.14
        : 0.14 + Math.random() * 0.22,
      phase: Math.random() * Math.PI * 2,
      pulseSpeed: isDust ? 0.6 + Math.random() * 0.7 : 1.2 + Math.random() * 1.5,
      swayAmp: isDust ? 4 + Math.random() * 8 : 8 + Math.random() * 14,
      swaySpeed: 0.35 + Math.random() * 0.55,
    };
  }

  function ensureParticles() {
    if (particles.length === PARTICLE_COUNT) return;
    particles = [];
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      particles.push(createParticle(i, true));
    }
  }

  function resizeAmbientCanvas() {
    if (!ambientCanvas || !ambientCtx || !desktopFXActive) return;
    viewportW = window.innerWidth || 1280;
    viewportH = window.innerHeight || 720;
    const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
    ambientCanvas.width = Math.max(1, Math.floor(viewportW * dpr));
    ambientCanvas.height = Math.max(1, Math.floor(viewportH * dpr));
    ambientCanvas.style.width = `${viewportW}px`;
    ambientCanvas.style.height = `${viewportH}px`;
    ambientCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function shouldRunAmbientLoop() {
    if (!desktopFXActive) return false;
    if (introPhase !== 'closed') return false;
    if (document.hidden) return false;
    if (document.body && document.body.classList.contains('auth-locked')) return false;
    if (document.body && document.body.classList.contains('is-temple-open')) return false;
    return true;
  }

  function stopAmbientLoop() {
    if (rafId) {
      window.cancelAnimationFrame(rafId);
      rafId = 0;
    }
    lastFrameTime = 0;
  }

  function renderAmbientFrame(now) {
    rafId = 0;
    if (!shouldRunAmbientLoop()) {
      lastFrameTime = 0;
      return;
    }

    if (!lastFrameTime) lastFrameTime = now;
    const dt = Math.min((now - lastFrameTime) / 1000, 0.05);
    lastFrameTime = now;

    // Cursor glow lerp (actualiza directamente en #cursor-glow, nunca en :root)
    if (cursorGlowEl && pointerInside) {
      const k = 1 - Math.pow(1 - CURSOR_LERP, dt * 60);
      curX += (targetX - curX) * k;
      curY += (targetY - curY) * k;
      cursorGlowEl.style.setProperty('--mx', `${curX.toFixed(1)}px`);
      cursorGlowEl.style.setProperty('--my', `${curY.toFixed(1)}px`);
    }

    // Ambient canvas particles
    if (ambientCtx && viewportW > 0 && viewportH > 0) {
      ambientCtx.clearRect(0, 0, viewportW, viewportH);
      const tSec = now * 0.001;
      const light = paletteColors.light;
      const dustRGB = paletteColors.dust;
      const accentRGB = paletteColors.accent;
      const goldRGB = paletteColors.gold;
      const rSq = MOUSE_REPEL_RADIUS * MOUSE_REPEL_RADIUS;

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        p.x += (p.vx + Math.sin(tSec * p.swaySpeed + p.phase) * p.swayAmp * 0.35) * dt;
        p.y += p.vy * dt;

        if (p.y < -20 || p.x < -30 || p.x > viewportW + 30) {
          particles[i] = createParticle(i, false);
          continue;
        }

        let boost = 0;
        let repelX = 0;
        let repelY = 0;

        if (pointerInside) {
          const dx = p.x - curX;
          const dy = p.y - curY;
          const dSq = dx * dx + dy * dy;
          if (dSq > 0.01 && dSq < rSq) {
            const dist = Math.sqrt(dSq);
            const force = 1 - dist / MOUSE_REPEL_RADIUS;
            const push = force * (p.isDust ? 18 : 26);
            repelX = (dx / dist) * push;
            repelY = (dy / dist) * push;
            boost = force * (light ? 0.06 : 0.25);
          }
        }

        const offsetLerp = 1 - Math.pow(1 - 0.14, dt * 60);
        p.ox += (repelX - p.ox) * offsetLerp;
        p.oy += (repelY - p.oy) * offsetLerp;

        const drawX = p.x + p.ox;
        const drawY = p.y + p.oy;
        const pulse = 0.78 + 0.22 * Math.sin(tSec * p.pulseSpeed + p.phase);

        let alpha = p.baseAlpha * pulse + boost;
        let rgb = dustRGB;
        if (light) {
          alpha = Math.min(0.12, alpha * 0.46);
          rgb = p.isDust ? dustRGB : accentRGB;
        } else {
          alpha = Math.min(0.68, alpha);
          rgb = p.isDust ? dustRGB : p.useGold ? goldRGB : accentRGB;
        }

        ambientCtx.beginPath();
        ambientCtx.fillStyle = `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${alpha.toFixed(3)})`;
        ambientCtx.arc(drawX, drawY, p.radius, 0, Math.PI * 2);
        ambientCtx.fill();

        if (!light && !p.isDust && p.radius > 1.35) {
          const glowAlpha = (alpha * 0.24).toFixed(3);
          ambientCtx.beginPath();
          ambientCtx.fillStyle = `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${glowAlpha})`;
          ambientCtx.arc(drawX, drawY, p.radius * 2.5, 0, Math.PI * 2);
          ambientCtx.fill();
        }
      }
    }

    rafId = window.requestAnimationFrame(renderAmbientFrame);
  }

  function startAmbientLoopIfAllowed() {
    if (!shouldRunAmbientLoop() || rafId) return;
    lastFrameTime = 0;
    rafId = window.requestAnimationFrame(renderAmbientFrame);
  }

  function onDesktopPointerMove(e) {
    if (!desktopFXActive || e.pointerType === 'touch') return;
    targetX = e.clientX;
    targetY = e.clientY;
    if (!pointerInside) {
      curX = targetX;
      curY = targetY;
      pointerInside = true;
      if (cursorGlowEl) {
        cursorGlowEl.style.setProperty('--mx', `${curX.toFixed(1)}px`);
        cursorGlowEl.style.setProperty('--my', `${curY.toFixed(1)}px`);
        cursorGlowEl.classList.add('is-active');
      }
    }
    startAmbientLoopIfAllowed();
  }

  function onDesktopPointerLeave() {
    pointerInside = false;
    if (cursorGlowEl) {
      cursorGlowEl.classList.remove('is-active');
    }
  }

  function onVisibilityChange() {
    if (document.hidden) {
      stopAmbientLoop();
      stopIntroEmbers(false);
      onDesktopPointerLeave();
    } else {
      startIntroEmbersIfAllowed();
      startAmbientLoopIfAllowed();
    }
  }

  function activateDesktopFX() {
    if (desktopFXActive) {
      startAmbientLoopIfAllowed();
      return;
    }
    cursorGlowEl = document.getElementById('cursor-glow');
    ambientCanvas = document.getElementById('ambient-canvas');
    ambientCtx = ambientCanvas ? ambientCanvas.getContext('2d') : null;
    if (!cursorGlowEl && !ambientCanvas) return;

    desktopFXActive = true;
    refreshPaletteColors();
    ensureParticles();
    resizeAmbientCanvas();

    document.addEventListener('pointermove', onDesktopPointerMove, { passive: true });
    document.documentElement.addEventListener('mouseleave', onDesktopPointerLeave);
    window.addEventListener('blur', onDesktopPointerLeave);
    window.addEventListener('resize', resizeAmbientCanvas, { passive: true });
    document.addEventListener('visibilitychange', onVisibilityChange);

    if (typeof MutationObserver === 'function') {
      paletteObserver = new MutationObserver(refreshPaletteColors);
      paletteObserver.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ['data-palette', 'data-theme'],
      });

      if (document.body) {
        bodyPauseObserver = new MutationObserver(() => {
          if (shouldRunAmbientLoop()) {
            startAmbientLoopIfAllowed();
          } else {
            stopAmbientLoop();
          }
          scheduleTabIndicatorUpdate();
        });
        bodyPauseObserver.observe(document.body, {
          attributes: true,
          attributeFilter: ['class'],
        });
      }
    }

    startAmbientLoopIfAllowed();
  }

  function destroyDesktopFX() {
    stopAmbientLoop();
    desktopFXActive = false;
    pointerInside = false;

    document.removeEventListener('pointermove', onDesktopPointerMove);
    document.documentElement.removeEventListener('mouseleave', onDesktopPointerLeave);
    window.removeEventListener('blur', onDesktopPointerLeave);
    window.removeEventListener('resize', resizeAmbientCanvas);
    document.removeEventListener('visibilitychange', onVisibilityChange);

    if (paletteObserver) {
      paletteObserver.disconnect();
      paletteObserver = null;
    }
    if (bodyPauseObserver) {
      bodyPauseObserver.disconnect();
      bodyPauseObserver = null;
    }

    if (cursorGlowEl) {
      cursorGlowEl.classList.remove('is-active');
      cursorGlowEl.style.removeProperty('--mx');
      cursorGlowEl.style.removeProperty('--my');
    }
    if (ambientCanvas) {
      ambientCanvas.width = 0;
      ambientCanvas.height = 0;
      ambientCanvas.style.removeProperty('width');
      ambientCanvas.style.removeProperty('height');
    }
  }

  // ---------------------------------------------------------------------------
  // 6. Specular Glint + Tilt 3D sutil (±2.5° máx)
  // ---------------------------------------------------------------------------
  let tiltBoundEls = [];
  let tiltActive = false;

  function resetTiltElement(el) {
    if (!el) return;
    el.classList.remove('is-fx-glint');
    el.style.removeProperty('--rx');
    el.style.removeProperty('--ry');
    el.style.removeProperty('--gx');
    el.style.removeProperty('--gy');
  }

  function onTiltPointerMove(e) {
    if (!isDesktopFXAllowed() || e.pointerType === 'touch') return;
    const el = e.currentTarget;
    if (!el) return;

    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const nx = clamp((e.clientX - rect.left) / rect.width, 0, 1);
    const ny = clamp((e.clientY - rect.top) / rect.height, 0, 1);

    el.style.setProperty('--gx', `${(nx * 100).toFixed(2)}%`);
    el.style.setProperty('--gy', `${(ny * 100).toFixed(2)}%`);

    if (el.matches(':focus-within')) {
      el.style.setProperty('--rx', '0deg');
      el.style.setProperty('--ry', '0deg');
    } else {
      const ry = (nx - 0.5) * (MAX_TILT_DEG * 2);
      const rx = (0.5 - ny) * (MAX_TILT_DEG * 2);
      el.style.setProperty('--rx', `${rx.toFixed(2)}deg`);
      el.style.setProperty('--ry', `${ry.toFixed(2)}deg`);
    }

    el.classList.add('is-fx-glint');
  }

  function onTiltFocusIn(e) {
    const el = e.currentTarget;
    if (!el || !el.classList.contains('is-fx-glint')) return;
    el.style.setProperty('--rx', '0deg');
    el.style.setProperty('--ry', '0deg');
  }

  function onTiltPointerLeave(e) {
    resetTiltElement(e.currentTarget);
  }

  function activateTiltFX() {
    if (tiltActive) return;
    tiltBoundEls = Array.from(document.querySelectorAll(TILT_SELECTOR));
    if (tiltBoundEls.length === 0) return;
    tiltActive = true;
    for (const el of tiltBoundEls) {
      el.addEventListener('pointermove', onTiltPointerMove, { passive: true });
      el.addEventListener('pointerleave', onTiltPointerLeave);
      el.addEventListener('focusin', onTiltFocusIn);
    }
  }

  function destroyTiltFX() {
    if (!tiltActive) return;
    tiltActive = false;
    for (const el of tiltBoundEls) {
      el.removeEventListener('pointermove', onTiltPointerMove);
      el.removeEventListener('pointerleave', onTiltPointerLeave);
      el.removeEventListener('focusin', onTiltFocusIn);
      resetTiltElement(el);
    }
    tiltBoundEls = [];
  }

  function syncDesktopCapabilities() {
    if (isDesktopFXAllowed()) {
      activateDesktopFX();
      activateTiltFX();
    } else {
      destroyDesktopFX();
      destroyTiltFX();
    }
  }

  // ---------------------------------------------------------------------------
  // 7. Indicador deslizante #tab-active-indicator en .tab-nav
  // ---------------------------------------------------------------------------
  let tabNavEl = null;
  let tabIndicatorEl = null;
  let tabObserver = null;
  let tabRafId = 0;

  function updateTabIndicatorNow() {
    tabRafId = 0;
    if (!tabNavEl || !tabIndicatorEl) return;

    const activeBtn = tabNavEl.querySelector('.tab-btn.is-active');
    if (!activeBtn) return;

    const navRect = tabNavEl.getBoundingClientRect();
    const btnRect = activeBtn.getBoundingClientRect();
    if (navRect.width <= 0 || btnRect.width <= 0) return;

    const x = btnRect.left - navRect.left - tabNavEl.clientLeft;
    const isDesktop = desktopLayoutMQ.matches;

    tabIndicatorEl.style.width = `${btnRect.width.toFixed(1)}px`;
    tabIndicatorEl.style.transform = `translate3d(${x.toFixed(1)}px, 0, 0)`;

    const computedH = parseFloat(window.getComputedStyle(tabIndicatorEl).height) || 0;
    if (computedH < 1) {
      tabIndicatorEl.style.height = isDesktop ? '3px' : '2.5px';
    }
  }

  function scheduleTabIndicatorUpdate() {
    if (tabRafId) return;
    tabRafId = window.requestAnimationFrame(updateTabIndicatorNow);
  }

  function initTabIndicator() {
    tabNavEl = document.querySelector('.tab-nav');
    tabIndicatorEl = document.getElementById('tab-active-indicator');
    if (!tabNavEl || !tabIndicatorEl) return;

    tabNavEl.classList.add('has-fx-indicator');
    scheduleTabIndicatorUpdate();

    window.addEventListener('resize', scheduleTabIndicatorUpdate, { passive: true });
    if (document.fonts && document.fonts.ready && typeof document.fonts.ready.then === 'function') {
      document.fonts.ready.then(scheduleTabIndicatorUpdate).catch(() => {});
    }

    if (typeof MutationObserver === 'function') {
      tabObserver = new MutationObserver(scheduleTabIndicatorUpdate);
      const tabBtns = tabNavEl.querySelectorAll('.tab-btn');
      for (const btn of tabBtns) {
        tabObserver.observe(btn, { attributes: true, attributeFilter: ['class'] });
      }
    }
  }

  // ---------------------------------------------------------------------------
  // 8. Micro-pops (+1 / −1), .is-split-flash, .is-optimal-pulse, .is-rank-up
  // ---------------------------------------------------------------------------
  let popLayerEl = null;
  let lastInteractionCard = null;
  let lastRankActionAt = 0;
  let currentKnownRank = 0;
  let splitFlashTimer = 0;
  let optimalPulseTimer = 0;
  let rankUpTimer = 0;
  let rankChordTimer = 0;
  let lastOptimalEventAt = 0;

  const captureMeta = new WeakMap();

  function spawnMicroPop(rect, isInc) {
    if (reducedMotionMQ.matches || !popLayerEl || !rect) return;
    if (rect.width <= 0 && rect.height <= 0) return;

    while (popLayerEl.children.length >= POP_MAX_NODES) {
      if (popLayerEl.firstElementChild) {
        popLayerEl.removeChild(popLayerEl.firstElementChild);
      } else {
        break;
      }
    }

    const item = document.createElement('span');
    item.className = `fx-pop-item ${isInc ? 'is-inc' : 'is-dec'}`;
    item.textContent = isInc ? '+1' : '−1';
    item.style.left = `${(rect.left + rect.width / 2).toFixed(1)}px`;
    item.style.top = `${(rect.top + Math.min(8, rect.height * 0.25)).toFixed(1)}px`;

    const cleanup = () => {
      if (item.parentNode === popLayerEl) {
        popLayerEl.removeChild(item);
      }
    };
    item.addEventListener('animationend', cleanup, { once: true });
    window.setTimeout(cleanup, POP_DURATION_MS + 90);
    popLayerEl.appendChild(item);
  }

  function triggerSplitFlash() {
    if (reducedMotionMQ.matches) return;
    const viewHoy = document.getElementById('view-hoy');
    if (!viewHoy) return;
    if (splitFlashTimer) clearTimeout(splitFlashTimer);
    viewHoy.classList.remove('is-split-flash');
    void viewHoy.offsetWidth;
    viewHoy.classList.add('is-split-flash');
    splitFlashTimer = window.setTimeout(() => {
      splitFlashTimer = 0;
      viewHoy.classList.remove('is-split-flash');
    }, SPLIT_FLASH_MS + 40);
  }

  function triggerOptimalPulse() {
    const targets = [];
    const badge = document.getElementById('header-week-badge');
    if (badge) targets.push(badge);
    if (lastInteractionCard && lastInteractionCard.isConnected) {
      targets.push(lastInteractionCard);
    }
    if (targets.length === 0) return;

    if (optimalPulseTimer) clearTimeout(optimalPulseTimer);
    for (const el of targets) {
      el.classList.remove('is-optimal-pulse');
      void el.offsetWidth;
      el.classList.add('is-optimal-pulse');
    }

    optimalPulseTimer = window.setTimeout(() => {
      optimalPulseTimer = 0;
      for (const el of targets) {
        el.classList.remove('is-optimal-pulse');
      }
    }, OPTIMAL_PULSE_MS + 50);
  }

  function triggerRankUpVisual() {
    const badge = document.getElementById('rank-badge');
    const fill = document.getElementById('rank-progress-fill');
    const targets = [badge, fill].filter(Boolean);
    if (targets.length === 0) return;

    if (rankUpTimer) clearTimeout(rankUpTimer);
    for (const el of targets) {
      el.classList.remove('is-rank-up');
      void el.offsetWidth;
      el.classList.add('is-rank-up');
    }
    rankUpTimer = window.setTimeout(() => {
      rankUpTimer = 0;
      for (const el of targets) {
        el.classList.remove('is-rank-up');
      }
    }, RANK_UP_CLASS_MS);
  }

  function readRankNumber() {
    const badge = document.getElementById('rank-badge');
    if (!badge) return 0;
    const text = (badge.textContent || '').trim().toUpperCase();
    return RANK_MAP[text] || 0;
  }

  // ---------------------------------------------------------------------------
  // 9. Event delegation & read-only observers
  // ---------------------------------------------------------------------------
  function onDocumentClickCapture(e) {
    const target = e.target;
    if (!target || typeof target.closest !== 'function') return;

    // Captura estado previo en controles que app.js actualiza o re-renderiza
    const tabBtn = target.closest('[data-tab]');
    if (tabBtn) {
      captureMeta.set(tabBtn, { wasActive: tabBtn.classList.contains('is-active') });
      return;
    }

    const splitBtn = target.closest('[data-split]');
    if (splitBtn) {
      captureMeta.set(splitBtn, { wasActive: splitBtn.classList.contains('is-active') });
      return;
    }

    const timerToggle = target.closest('#timer-toggle');
    if (timerToggle) {
      const display = document.getElementById('timer-display');
      const wasRunning = Boolean(
        (display && display.classList.contains('is-running')) ||
          (timerToggle.textContent || '').trim().toLowerCase() === 'pausar'
      );
      captureMeta.set(timerToggle, { wasRunning });
      return;
    }

    const restBtn = target.closest('#btn-toggle-rest-day');
    if (restBtn) {
      captureMeta.set(restBtn, { wasRest: restBtn.classList.contains('is-rest') });
      return;
    }

    const actionBtn = target.closest('[data-action="inc-sets"], [data-action="dec-sets"]');
    if (actionBtn) {
      const card = actionBtn.closest('.exercise-card, [data-ex-id]');
      const setsValEl = card ? card.querySelector('[data-role="sets-value"]') : null;
      const prevSets = setsValEl ? parseInt(setsValEl.textContent || '0', 10) : NaN;
      captureMeta.set(actionBtn, {
        wasDisabled: Boolean(actionBtn.disabled),
        rect: actionBtn.getBoundingClientRect(),
        prevSets,
        card,
      });
      return;
    }

    const quickBtn = target.closest('[data-quick-action="inc"], [data-quick-action="dec"]');
    if (quickBtn) {
      const row = quickBtn.closest('.quick-muscle-row, [data-quick-muscle]');
      captureMeta.set(quickBtn, {
        wasDisabled: Boolean(quickBtn.disabled),
        rect: quickBtn.getBoundingClientRect(),
        card: row,
      });
    }
  }

  function onDocumentClickBubble(e) {
    const target = e.target;
    if (!target || typeof target.closest !== 'function') return;

    // Intro «Puerta del Templo»
    if (target.closest('#btn-intro-enter')) {
      enterDoorIntro();
      return;
    }
    if (target.closest('#btn-intro-skip')) {
      skipDoorIntro();
      return;
    }
    if (target.closest('#btn-replay-intro')) {
      playDetentHeavy();
      openDoorIntro({ replay: true });
      return;
    }

    // Micro-pops y seguimiento de rango en steppers de ejercicios
    const actionBtn = target.closest('[data-action="inc-sets"], [data-action="dec-sets"]');
    if (actionBtn) {
      const meta = captureMeta.get(actionBtn) || {
        wasDisabled: Boolean(actionBtn.disabled),
        rect: actionBtn.getBoundingClientRect(),
        prevSets: NaN,
        card: actionBtn.closest('.exercise-card, [data-ex-id]'),
      };
      if (meta.wasDisabled || actionBtn.disabled) return;

      if (actionBtn.getAttribute('data-action') === 'inc-sets') {
        lastInteractionCard = meta.card || null;
        lastRankActionAt = Date.now();
        if (isSoundAllowed()) ensureAudioContext();
        spawnMicroPop(meta.rect, true);
      } else {
        // Evita falso −1 si el contador ya estaba en 0
        if (!Number.isFinite(meta.prevSets) || meta.prevSets > 0) {
          spawnMicroPop(meta.rect, false);
        }
      }
      return;
    }

    // Micro-pops y seguimiento de rango en modo rápido
    const quickBtn = target.closest('[data-quick-action="inc"], [data-quick-action="dec"]');
    if (quickBtn) {
      const meta = captureMeta.get(quickBtn) || {
        wasDisabled: Boolean(quickBtn.disabled),
        rect: quickBtn.getBoundingClientRect(),
        card: quickBtn.closest('.quick-muscle-row, [data-quick-muscle]'),
      };
      if (meta.wasDisabled) return;

      if (quickBtn.getAttribute('data-quick-action') === 'inc') {
        lastInteractionCard = meta.card || null;
        lastRankActionAt = Date.now();
        if (isSoundAllowed()) ensureAudioContext();
        spawnMicroPop(meta.rect, true);
      } else {
        spawnMicroPop(meta.rect, false);
      }
      return;
    }

    // Pestañas: whoosh + indicador deslizante
    const tabBtn = target.closest('[data-tab]');
    if (tabBtn) {
      const meta = captureMeta.get(tabBtn);
      if (!meta || !meta.wasActive) {
        playWhooshTab();
      }
      scheduleTabIndicatorUpdate();
      return;
    }

    // Split Día A/B/Extra: detent grave + flash
    const splitBtn = target.closest('[data-split]');
    if (splitBtn) {
      const meta = captureMeta.get(splitBtn);
      if (!meta || !meta.wasActive) {
        playDetentHeavy();
        triggerSplitFlash();
      }
      return;
    }

    // Temporizador: detent grave solo al iniciar
    const timerToggle = target.closest('#timer-toggle');
    if (timerToggle) {
      const meta = captureMeta.get(timerToggle);
      const display = document.getElementById('timer-display');
      const isNowRunning = Boolean(
        (display && display.classList.contains('is-running')) ||
          (timerToggle.textContent || '').trim().toLowerCase() === 'pausar'
      );
      if ((!meta || !meta.wasRunning) && isNowRunning) {
        playDetentHeavy();
      }
      return;
    }

    // Botones con detent grave
    if (target.closest('#auth-open-btn, #btn-open-onboarding')) {
      playDetentHeavy();
      return;
    }

    // Botones con detent fino
    if (
      target.closest(
        '[data-history-filter], #btn-prev-week, #btn-next-week, #btn-prev-month, #btn-next-month, [data-timer], #timer-reset, #theme-toggle, #btn-back-today'
      )
    ) {
      playDetentFine();
      return;
    }

    // Plate clink en alta/edición de ejercicio
    if (target.closest('#btn-add-exercise')) {
      playPlateClink();
      return;
    }
    if (target.closest('#btn-save-exercise')) {
      lastRankActionAt = Date.now();
      playPlateClink();
      return;
    }

    // Guardar sesión (sin sonido extra, solo arma ventana de rank-up y desbloquea AudioContext)
    if (target.closest('#btn-save-session')) {
      lastRankActionAt = Date.now();
      if (isSoundAllowed()) ensureAudioContext();
      return;
    }

    // Swoosh de leyenda (solo ruido bandpass, diferido +35ms tras tick de app.js)
    if (target.closest('#btn-next-legend')) {
      if (isSoundAllowed()) ensureAudioContext();
      window.setTimeout(() => {
        if (isSoundAllowed()) playLegendSwoosh();
      }, 35);
      return;
    }

    // Gong suave de descanso (diferido +55ms, solo si pasó a .is-rest)
    const restBtn = target.closest('#btn-toggle-rest-day');
    if (restBtn) {
      const meta = captureMeta.get(restBtn);
      if (isSoundAllowed()) ensureAudioContext();
      window.setTimeout(() => {
        const currentBtn = document.getElementById('btn-toggle-rest-day');
        if (
          currentBtn &&
          currentBtn.classList.contains('is-rest') &&
          (!meta || !meta.wasRest) &&
          isSoundAllowed()
        ) {
          playRestGong();
        }
      }, 55);
    }
  }

  function onDocumentChange(e) {
    const target = e.target;
    if (!target || typeof target.closest !== 'function') return;
    if (target.closest('#plate-target, #plate-bar')) {
      playPlateClink();
    }
  }

  function initReadOnlyObservers() {
    if (typeof MutationObserver !== 'function') return;

    // 1. Observador solo lectura en #toast ("en rango óptimo")
    const toastEl = document.getElementById('toast');
    if (toastEl) {
      const toastObserver = new MutationObserver(() => {
        const text = (toastEl.textContent || '').toLowerCase();
        if (!text.includes('en rango óptimo')) return;
        const now = performance.now();
        if (now - lastOptimalEventAt < 600) return;
        lastOptimalEventAt = now;

        triggerOptimalPulse();
        playOptimalChime();
      });
      toastObserver.observe(toastEl, {
        childList: true,
        characterData: true,
        subtree: true,
      });
    }

    // 2. Observador solo lectura en #rank-badge (subida estricta I<II<III<IV<V y <1500ms tras acción)
    const rankBadgeEl = document.getElementById('rank-badge');
    if (rankBadgeEl) {
      currentKnownRank = readRankNumber();
      const rankObserver = new MutationObserver(() => {
        const nextRank = readRankNumber();
        if (nextRank <= 0) return;

        const prevRank = currentKnownRank;
        currentKnownRank = nextRank;

        const isStrictRankUp = prevRank > 0 && nextRank > prevRank;
        const withinActionWindow =
          lastRankActionAt > 0 && Date.now() - lastRankActionAt < RANK_ACTION_WINDOW_MS;

        if (isStrictRankUp && withinActionWindow) {
          lastRankActionAt = 0;
          triggerRankUpVisual();
          if (rankChordTimer) clearTimeout(rankChordTimer);
          rankChordTimer = window.setTimeout(() => {
            rankChordTimer = 0;
            if (isSoundAllowed()) playForgePowerChord();
          }, 260);
        }
      });
      rankObserver.observe(rankBadgeEl, {
        childList: true,
        characterData: true,
        subtree: true,
      });
    }
  }

  // ---------------------------------------------------------------------------
  // 10. Bootstrap
  // ---------------------------------------------------------------------------
  function init() {
    popLayerEl = document.getElementById('fx-pop-layer');

    initIntro();
    syncDesktopCapabilities();
    initTabIndicator();
    initReadOnlyObservers();

    document.addEventListener('click', onDocumentClickCapture, true);
    document.addEventListener('click', onDocumentClickBubble);
    document.addEventListener('change', onDocumentChange);

    const handleEnvChange = () => {
      if (introPhase === 'ready' || introPhase === 'entering') {
        if (isDesktopFXAllowed()) {
          if (introPhase === 'ready') bindDoorParallax();
          startIntroEmbersIfAllowed();
        } else {
          unbindDoorParallax();
          stopIntroEmbers(true);
        }
      }
      if (reducedMotionMQ.matches) {
        stopIntroVideo();
      }
      syncDesktopCapabilities();
      scheduleTabIndicatorUpdate();
    };

    listenMediaQuery(finePointerMQ, handleEnvChange);
    listenMediaQuery(reducedMotionMQ, handleEnvChange);
    listenMediaQuery(desktopLayoutMQ, scheduleTabIndicatorUpdate);
  }

  // API pública mínima para temple.js
  window.ForjaFX = {
    playStationClick,
    playStationHover,
    replayIntro: () => openDoorIntro({ replay: true }),
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})();
