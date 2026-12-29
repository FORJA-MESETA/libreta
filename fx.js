(() => {
  'use strict';

  /* ==========================================================================
     FORJA MESETA v12 — fx.js (Aislado, cero mutaciones de datos)
     - Intro interactiva «Puerta del Templo» con Zoom 3D en cada apertura.
     - Embers canvas desktop-only, audio forja 3 etapas, hook opcional de vídeo.
     - Evento temprano forja:intro-preparing para 0 flash antes de abrir puerta.
     - Motor v12 «Cámaras del Templo & Polvo Vivo»: 84 partículas en 3 planos
       con estela aerodinámica, brillo especular de cursor, ondas de clic,
       sincronización y paralaje 2.5D (#room-backdrop), brillo especular
       delegado en tarjetas, tilt 3D ampliado y entradas cinéticas seguras.
     - Solo lectura; sin escrituras de almacenamiento, sin llamadas de red,
       sin inserción HTML cruda ni ejecución dinámica.
     ========================================================================== */

  const DATA_STORAGE_KEY = 'libreta_meseta_v1';

  const DOOR_ENTER_MS = 1600;
  const DOOR_ENTER_WATCHDOG_MS = 2050;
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

  const CURSOR_LERP = 0.14;
  const PARTICLE_COUNT = 84;
  const BOKEH_COUNT = 29; // ~35% motas bokeh sunlit
  const SPECK_COUNT = 29; // ~35% motas nítidas de polvo en suspensión
  // Resto (26, ~30%): brasas de forja ámbar/oro/carmesí con halo radial
  const MOUSE_INTERACT_RADIUS = 220;
  const MAX_SHOCKWAVES = 4;
  const MAX_CLICK_SPARKS = 20;
  const MAX_DPR = 1.5;

  const MAX_TILT_DEG = 1.1;
  const TILT_SELECTOR =
    '.hero-banner, .room-banner, #rank-card, .legend-card, .chart-card, .iron-tools-card, .kpi-card';
  const CARD_SHEEN_SELECTOR =
    '.exercise-card, .timer-bar, .legend-card, .kpi-card, .month-cal-card, .rank-card, .chart-card, .muscle-card, .history-card, .settings-block, .session-footer, .room-banner, .hero-banner, .coach-banner, .iron-tools-card';
  const REVEAL_SELECTOR =
    '.room-banner, .kpi-card, .chart-card, .muscle-card, .history-card, .settings-block, .exercise-card, .month-cal-card, .rank-card, .timer-bar, .legend-card';
  const VALID_ROOMS = new Set(['hoy', 'semana', 'historial', 'ajustes']);
  const REVEAL_WATCHDOG_MS = 450;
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

      // Etapa 1: Choque metálico nítido del cerrojo (deadbolt clank, t = 0.00s - 0.16s)
      const latchSrc = ctx.createBufferSource();
      latchSrc.buffer = getNoiseBuffer(ctx);
      const latchBp = ctx.createBiquadFilter();
      latchBp.type = 'bandpass';
      latchBp.Q.setValueAtTime(2.9, t);
      latchBp.frequency.setValueAtTime(2650, t);
      latchBp.frequency.exponentialRampToValueAtTime(1040, t + 0.055);
      const latchNoiseGain = ctx.createGain();
      latchNoiseGain.gain.setValueAtTime(0.0001, t);
      latchNoiseGain.gain.linearRampToValueAtTime(0.076, t + 0.002);
      latchNoiseGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.08);
      latchSrc.connect(latchBp);
      latchBp.connect(latchNoiseGain);
      latchNoiseGain.connect(ctx.destination);
      latchSrc.start(t);
      latchSrc.stop(t + 0.09);

      const boltBody = ctx.createOscillator();
      const boltGain = ctx.createGain();
      boltBody.type = 'triangle';
      boltBody.frequency.setValueAtTime(192, t);
      boltBody.frequency.exponentialRampToValueAtTime(74, t + 0.072);
      boltGain.gain.setValueAtTime(0.0001, t);
      boltGain.gain.linearRampToValueAtTime(0.064, t + 0.003);
      boltGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.08);
      boltBody.connect(boltGain);
      boltGain.connect(ctx.destination);
      boltBody.start(t);
      boltBody.stop(t + 0.09);

      const latchHp = ctx.createBiquadFilter();
      latchHp.type = 'highpass';
      latchHp.frequency.setValueAtTime(720, t);
      latchHp.connect(ctx.destination);
      const latchPartials = [
        { freq: 980, amp: 0.044, dur: 0.16 },
        { freq: 1640, amp: 0.03, dur: 0.13 },
        { freq: 2480, amp: 0.018, dur: 0.095 },
      ];
      for (const p of latchPartials) {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(p.freq, t);
        osc.frequency.exponentialRampToValueAtTime(p.freq * 0.94, t + p.dur);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(p.amp, t + 0.003);
        g.gain.exponentialRampToValueAtTime(0.0001, t + p.dur);
        osc.connect(g);
        g.connect(latchHp);
        osc.start(t);
        osc.stop(t + p.dur + 0.015);
      }

      // Etapa 2: Giro pesado de bisagras de hierro (iron hinge swing rumble, t = 0.14s - 0.95s)
      const swingStart = t + 0.14;
      const swingDur = 0.81;

      const rumbleSrc = ctx.createBufferSource();
      rumbleSrc.buffer = getNoiseBuffer(ctx);
      const rumbleFilter = ctx.createBiquadFilter();
      rumbleFilter.type = 'bandpass';
      rumbleFilter.Q.setValueAtTime(1.2, swingStart);
      rumbleFilter.frequency.setValueAtTime(84, swingStart);
      rumbleFilter.frequency.exponentialRampToValueAtTime(195, swingStart + 0.36);
      rumbleFilter.frequency.exponentialRampToValueAtTime(68, swingStart + swingDur);
      const rumbleGain = ctx.createGain();
      rumbleGain.gain.setValueAtTime(0.0001, swingStart);
      rumbleGain.gain.linearRampToValueAtTime(0.092, swingStart + 0.1);
      rumbleGain.gain.exponentialRampToValueAtTime(0.038, swingStart + 0.52);
      rumbleGain.gain.exponentialRampToValueAtTime(0.0001, swingStart + swingDur);
      rumbleSrc.connect(rumbleFilter);
      rumbleFilter.connect(rumbleGain);
      rumbleGain.connect(ctx.destination);
      rumbleSrc.start(swingStart);
      rumbleSrc.stop(swingStart + swingDur + 0.02);

      const scrapeSrc = ctx.createBufferSource();
      scrapeSrc.buffer = getNoiseBuffer(ctx);
      const scrapeFilter = ctx.createBiquadFilter();
      scrapeFilter.type = 'bandpass';
      scrapeFilter.Q.setValueAtTime(3.6, swingStart);
      scrapeFilter.frequency.setValueAtTime(360, swingStart);
      scrapeFilter.frequency.exponentialRampToValueAtTime(590, swingStart + 0.3);
      scrapeFilter.frequency.exponentialRampToValueAtTime(240, swingStart + 0.74);
      const scrapeGain = ctx.createGain();
      scrapeGain.gain.setValueAtTime(0.0001, swingStart);
      scrapeGain.gain.linearRampToValueAtTime(0.022, swingStart + 0.11);
      scrapeGain.gain.exponentialRampToValueAtTime(0.0001, swingStart + 0.76);
      scrapeSrc.connect(scrapeFilter);
      scrapeFilter.connect(scrapeGain);
      scrapeGain.connect(ctx.destination);
      scrapeSrc.start(swingStart);
      scrapeSrc.stop(swingStart + 0.78);

      const subOsc = ctx.createOscillator();
      const subGain = ctx.createGain();
      subOsc.type = 'triangle';
      subOsc.frequency.setValueAtTime(68, swingStart);
      subOsc.frequency.exponentialRampToValueAtTime(36, swingStart + swingDur);
      subGain.gain.setValueAtTime(0.0001, swingStart);
      subGain.gain.linearRampToValueAtTime(0.095, swingStart + 0.065);
      subGain.gain.exponentialRampToValueAtTime(0.0001, swingStart + swingDur);
      subOsc.connect(subGain);
      subGain.connect(ctx.destination);
      subOsc.start(swingStart);
      subOsc.stop(swingStart + swingDur + 0.02);

      // Etapa 3: Resonancia cálida del templo con lava (t = 0.65s - 1.55s)
      const swellStart = t + 0.65;
      const swellDur = 0.9;

      const bloomLp = ctx.createBiquadFilter();
      bloomLp.type = 'lowpass';
      bloomLp.frequency.setValueAtTime(320, swellStart);
      bloomLp.frequency.exponentialRampToValueAtTime(1480, swellStart + 0.38);
      bloomLp.frequency.exponentialRampToValueAtTime(640, swellStart + swellDur);
      const bloomGain = ctx.createGain();
      bloomGain.gain.setValueAtTime(0.0001, swellStart);
      bloomGain.gain.linearRampToValueAtTime(0.062, swellStart + 0.26);
      bloomGain.gain.exponentialRampToValueAtTime(0.0001, swellStart + swellDur);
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
        osc.frequency.setValueAtTime(c.freq, swellStart);
        g.gain.setValueAtTime(c.amp, swellStart);
        osc.connect(g);
        g.connect(bloomLp);
        osc.start(swellStart);
        osc.stop(swellStart + swellDur + 0.03);
      }

      // Aliento cálido de la fragua al cruzar el umbral
      const hearthSrc = ctx.createBufferSource();
      hearthSrc.buffer = getNoiseBuffer(ctx);
      const hearthLp = ctx.createBiquadFilter();
      hearthLp.type = 'lowpass';
      hearthLp.frequency.setValueAtTime(280, swellStart);
      hearthLp.frequency.exponentialRampToValueAtTime(420, swellStart + 0.36);
      hearthLp.frequency.exponentialRampToValueAtTime(180, swellStart + 0.86);
      const hearthGain = ctx.createGain();
      hearthGain.gain.setValueAtTime(0.0001, swellStart);
      hearthGain.gain.linearRampToValueAtTime(0.018, swellStart + 0.28);
      hearthGain.gain.exponentialRampToValueAtTime(0.0001, swellStart + 0.88);
      hearthSrc.connect(hearthLp);
      hearthLp.connect(hearthGain);
      hearthGain.connect(ctx.destination);
      hearthSrc.start(swellStart);
      hearthSrc.stop(swellStart + 0.9);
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

  // La puerta se abre sola una vez por dispositivo; luego, desde «Repetir puerta».
  function isDoorSeen() {
    try {
      return window.localStorage.getItem('forja_puerta_vista') === '1';
    } catch {
      return false;
    }
  }

  function closeDoorIntro() {
    try {
      window.localStorage.setItem('forja_puerta_vista', '1');
    } catch {
      // sin almacenamiento, volverá a salir
    }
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
    if (!isReplay && isDoorSeen()) {
      disconnectIntroWaiters();
      return;
    }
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
  // 5. Desktop FX: Polvo Vivo (#ambient-canvas), #cursor-glow & #room-backdrop
  // ---------------------------------------------------------------------------
  let cursorGlowEl = null;
  let ambientCanvas = null;
  let ambientCtx = null;
  let roomBackdropEl = null;
  let currentRoomKey = '';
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
  let ptrVelX = 0;
  let ptrVelY = 0;
  let lastPtrMoveTime = 0;
  let roomRx = 0;
  let roomRy = 0;

  let paletteObserver = null;
  let bodyPauseObserver = null;
  let paletteColors = {
    light: false,
    accent: [230, 59, 46],
    gold: [224, 168, 56],
    bokeh: [250, 241, 224],
    speck: [236, 223, 200],
    emberAmber: [246, 174, 68],
    specular: [255, 226, 156],
  };

  let particles = [];
  let shockwaves = [];
  let clickSparks = [];

  function refreshPaletteColors() {
    const light = isLightPalette();
    const cs = window.getComputedStyle(document.documentElement);
    const accent = parseColorToRGB(
      cs.getPropertyValue('--accent'),
      light ? [169, 40, 25] : [230, 59, 46]
    );
    const gold = parseColorToRGB(
      cs.getPropertyValue('--gold'),
      light ? [136, 92, 16] : [224, 168, 56]
    );

    if (light) {
      paletteColors = {
        light: true,
        accent,
        gold,
        bokeh: [172, 126, 56],
        speck: [98, 78, 54],
        emberAmber: [178, 108, 24],
        specular: [194, 132, 30],
      };
    } else {
      paletteColors = {
        light: false,
        accent,
        gold,
        bokeh: [250, 241, 224],
        speck: [236, 223, 200],
        emberAmber: [246, 174, 68],
        specular: [255, 226, 156],
      };
    }
  }

  function detectActiveRoom() {
    const activeTabBtn = document.querySelector('.tab-btn[data-tab].is-active');
    if (activeTabBtn) {
      const tab = (activeTabBtn.getAttribute('data-tab') || '').trim().toLowerCase();
      if (VALID_ROOMS.has(tab)) return tab;
    }
    const activeView = document.querySelector('.app-main .view.is-active');
    if (activeView && typeof activeView.id === 'string' && activeView.id.startsWith('view-')) {
      const tab = activeView.id.slice(5).trim().toLowerCase();
      if (VALID_ROOMS.has(tab)) return tab;
    }
    return 'hoy';
  }

  function syncRoomBackdrop(preferredRoom) {
    if (!roomBackdropEl || !roomBackdropEl.isConnected) {
      roomBackdropEl = document.getElementById('room-backdrop');
    }
    if (!roomBackdropEl) return currentRoomKey || 'hoy';

    const room =
      typeof preferredRoom === 'string' && VALID_ROOMS.has(preferredRoom)
        ? preferredRoom
        : detectActiveRoom();

    if (roomBackdropEl.dataset.room !== room) {
      roomBackdropEl.dataset.room = room;
    }

    const layers = roomBackdropEl.querySelectorAll('.room-layer');
    for (let i = 0; i < layers.length; i++) {
      const layer = layers[i];
      layer.classList.toggle('is-active', layer.classList.contains(`room-layer-${room}`));
    }

    const changed = currentRoomKey !== room;
    currentRoomKey = room;
    if (changed) {
      scheduleActiveViewReveal();
    }
    return room;
  }

  function resetRoomParallax() {
    roomRx = 0;
    roomRy = 0;
    if (!roomBackdropEl || !roomBackdropEl.isConnected) {
      roomBackdropEl = document.getElementById('room-backdrop');
    }
    if (roomBackdropEl) {
      roomBackdropEl.style.setProperty('--rx', '0');
      roomBackdropEl.style.setProperty('--ry', '0');
    }
  }

  function sampleDepthPlane(index) {
    const plane = index % 3;
    if (plane === 0) return 0.35 + Math.random() * 0.18;
    if (plane === 1) return 0.55 + Math.random() * 0.22;
    return 0.8 + Math.random() * 0.2;
  }

  function createParticle(index, randomY, spawnEdge) {
    const width = viewportW || window.innerWidth || 1280;
    const height = viewportH || window.innerHeight || 720;
    const depth = sampleDepthPlane(index);
    const kind =
      index < BOKEH_COUNT
        ? 'bokeh'
        : index < BOKEH_COUNT + SPECK_COUNT
          ? 'speck'
          : 'ember';

    let radius;
    let baseVx;
    let baseVy;
    let baseAlpha;
    let swayAmp;
    let pulseSpeed;

    if (kind === 'bokeh') {
      radius = (1.5 + Math.random() * 2.2) * (0.55 + depth * 0.65);
      baseVx = (Math.random() - 0.42) * (5 + depth * 7);
      baseVy = -(4 + Math.random() * 7.5) * (0.55 + depth * 0.68);
      baseAlpha = (0.14 + Math.random() * 0.18) * (0.65 + depth * 0.45);
      swayAmp = (6 + Math.random() * 12) * (0.6 + depth * 0.5);
      pulseSpeed = 0.55 + Math.random() * 0.65;
    } else if (kind === 'speck') {
      radius = (0.72 + Math.random() * 1.1) * (0.6 + depth * 0.55);
      baseVx = (Math.random() - 0.46) * (7 + depth * 9);
      baseVy = -(6 + Math.random() * 11) * (0.6 + depth * 0.65);
      baseAlpha = (0.2 + Math.random() * 0.26) * (0.65 + depth * 0.45);
      swayAmp = (8 + Math.random() * 14) * (0.6 + depth * 0.5);
      pulseSpeed = 0.85 + Math.random() * 0.9;
    } else {
      radius = (0.95 + Math.random() * 1.45) * (0.6 + depth * 0.55);
      baseVx = (Math.random() - 0.5) * (10 + depth * 12);
      baseVy = -(14 + Math.random() * 20) * (0.65 + depth * 0.6);
      baseAlpha = (0.28 + Math.random() * 0.32) * (0.7 + depth * 0.4);
      swayAmp = (10 + Math.random() * 16) * (0.6 + depth * 0.5);
      pulseSpeed = 1.3 + Math.random() * 1.6;
    }

    const toneRoll = Math.random();
    const emberTone = toneRoll < 0.42 ? 0 : toneRoll < 0.76 ? 1 : 2;
    const spawnY = randomY
      ? Math.random() * height
      : spawnEdge === 'top'
        ? -(10 + Math.random() * 24)
        : height + 8 + Math.random() * 36;

    return {
      kind,
      depth,
      emberTone,
      x: Math.random() * width,
      y: spawnY,
      baseVx,
      baseVy,
      vx: baseVx,
      vy: baseVy,
      radius,
      baseAlpha,
      glow: 0,
      phase: Math.random() * Math.PI * 2,
      pulseSpeed,
      swayAmp,
      swaySpeed: 0.34 + Math.random() * 0.56,
    };
  }

  function ensureParticles() {
    if (particles.length === PARTICLE_COUNT) return;
    particles = [];
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      particles.push(createParticle(i, true, 'bottom'));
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
    if (introEl && !introEl.hidden) return false;
    if (document.hidden) return false;
    if (document.body && document.body.classList.contains('auth-locked')) return false;
    if (document.body && document.body.classList.contains('is-temple-open')) return false;
    if (document.getElementById('view-hoy')?.classList.contains('is-active')) return false; // Hoy: sin animación continua
    return true;
  }

  function stopAmbientLoop() {
    if (rafId) {
      window.cancelAnimationFrame(rafId);
      rafId = 0;
    }
    lastFrameTime = 0;
    ptrVelX = 0;
    ptrVelY = 0;
    shockwaves.length = 0;
    clickSparks.length = 0;
    if (ambientCtx && viewportW > 0 && viewportH > 0) {
      ambientCtx.clearRect(0, 0, viewportW, viewportH);
    }
    resetRoomParallax();
  }

  function spawnClickShockwave(x, y) {
    if (shockwaves.length >= MAX_SHOCKWAVES) {
      shockwaves.shift();
    }
    shockwaves.push({
      x,
      y,
      radius: 8,
      maxRadius: 158,
      age: 0,
      duration: 0.62,
    });

    // Impulso inicial sutil a motas muy próximas al clic
    const nearSq = 95 * 95;
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      const dx = p.x - x;
      const dy = p.y - y;
      const dSq = dx * dx + dy * dy;
      if (dSq > 0.01 && dSq < nearSq) {
        const dist = Math.sqrt(dSq);
        const factor = (1 - dist / 95) * (0.45 + p.depth * 0.85);
        p.vx = clamp(p.vx + (dx / dist) * factor * 95, -420, 420);
        p.vy = clamp(p.vy + (dy / dist) * factor * 95, -420, 420);
        p.glow = Math.max(p.glow, factor * 0.95);
      }
    }

    // 4 micro-chispas doradas dentro de #ambient-canvas (0 nodos DOM)
    while (clickSparks.length > MAX_CLICK_SPARKS - 4) {
      clickSparks.shift();
    }
    for (let s = 0; s < 4; s++) {
      const angle = (Math.PI * 2 * s) / 4 + (Math.random() - 0.5) * 0.85;
      const speed = 64 + Math.random() * 92;
      clickSparks.push({
        x: x + Math.cos(angle) * 4,
        y: y + Math.sin(angle) * 4,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 22,
        radius: 1.0 + Math.random() * 1.15,
        age: 0,
        duration: 0.36 + Math.random() * 0.24,
        warmGold: s % 2 === 0,
      });
    }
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

    // 1. Cursor glow lerp + suavizado de velocidad aerodinámica
    const cursorK = 1 - Math.pow(1 - CURSOR_LERP, dt * 60);
    if (pointerInside) {
      curX += (targetX - curX) * cursorK;
      curY += (targetY - curY) * cursorK;
      if (cursorGlowEl) {
        cursorGlowEl.style.setProperty('--mx', `${curX.toFixed(1)}px`);
        cursorGlowEl.style.setProperty('--my', `${curY.toFixed(1)}px`);
      }
    }
    const velDecay = Math.exp(-dt * 7.2);
    ptrVelX *= velDecay;
    ptrVelY *= velDecay;
    if (Math.abs(ptrVelX) < 0.4) ptrVelX = 0;
    if (Math.abs(ptrVelY) < 0.4) ptrVelY = 0;

    // 2. Paralaje 2.5D de cámara (#room-backdrop --rx / --ry, cero rAF extra)
    if (!roomBackdropEl || !roomBackdropEl.isConnected) {
      roomBackdropEl = document.getElementById('room-backdrop');
    }
    if (roomBackdropEl && viewportW > 0 && viewportH > 0) {
      const roomK = 1 - Math.pow(1 - 0.08, dt * 60);
      const goalRx = pointerInside ? clamp((targetX / viewportW - 0.5) * 2, -1, 1) : 0;
      const goalRy = pointerInside ? clamp((targetY / viewportH - 0.5) * 2, -1, 1) : 0;
      roomRx += (goalRx - roomRx) * roomK;
      roomRy += (goalRy - roomRy) * roomK;
      if (goalRx === 0 && Math.abs(roomRx) < 0.0006) roomRx = 0;
      if (goalRy === 0 && Math.abs(roomRy) < 0.0006) roomRy = 0;
      roomBackdropEl.style.setProperty('--rx', roomRx.toFixed(4));
      roomBackdropEl.style.setProperty('--ry', roomRy.toFixed(4));
    }

    // 3. Polvo vivo, brasas y ondas de choque en #ambient-canvas
    if (ambientCtx && viewportW > 0 && viewportH > 0) {
      ambientCtx.clearRect(0, 0, viewportW, viewportH);
      const tSec = now * 0.001;
      const light = paletteColors.light;
      const bokehRGB = paletteColors.bokeh;
      const speckRGB = paletteColors.speck;
      const goldRGB = paletteColors.gold;
      const amberRGB = paletteColors.emberAmber;
      const accentRGB = paletteColors.accent;
      const specRGB = paletteColors.specular;

      const interactRSq = MOUSE_INTERACT_RADIUS * MOUSE_INTERACT_RADIUS;
      const ptrSpeed = Math.hypot(ptrVelX, ptrVelY);
      const glowDecay = Math.exp(-dt * 4.4);

      // Avanzar edad y radio de ondas de choque antes de aplicar fuerzas
      for (let s = shockwaves.length - 1; s >= 0; s--) {
        const sw = shockwaves[s];
        sw.age += dt;
        if (sw.age >= sw.duration) {
          shockwaves.splice(s, 1);
          continue;
        }
        const progress = sw.age / sw.duration;
        const eased = 1 - Math.pow(1 - progress, 3);
        sw.radius = 8 + (sw.maxRadius - 8) * eased;
      }

      // Actualizar y dibujar las 84 partículas en 3 planos de profundidad
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];

        const driftX = p.baseVx + Math.sin(tSec * p.swaySpeed + p.phase) * p.swayAmp;
        const driftY = p.baseVy + Math.cos(tSec * p.swaySpeed * 0.65 + p.phase) * (p.swayAmp * 0.22);
        const relax = 1 - Math.exp(-dt * (1.85 + (1 - p.depth) * 0.75));
        p.vx += (driftX - p.vx) * relax;
        p.vy += (driftY - p.vy) * relax;

        if (pointerInside) {
          const dx = p.x - curX;
          const dy = p.y - curY;
          const dSq = dx * dx + dy * dy;
          if (dSq > 0.01 && dSq < interactRSq) {
            const dist = Math.sqrt(dSq);
            const falloff = 1 - dist / MOUSE_INTERACT_RADIUS;
            const proximity = falloff * falloff;
            const depthWeight = 0.4 + p.depth * 0.95;
            const invDist = 1 / Math.max(dist, 12);

            // Estela aerodinámica + remolino tangencial guiado por (ptrVelX, ptrVelY)
            if (ptrSpeed > 3) {
              const wakeFactor = proximity * depthWeight * dt;
              p.vx += ptrVelX * wakeFactor * 0.95;
              p.vy += ptrVelY * wakeFactor * 0.95;

              const cross = (dx * ptrVelY - dy * ptrVelX) * invDist;
              const swirlSign = cross >= 0 ? 1 : -1;
              const swirlMag = Math.min(ptrSpeed, 1100) * wakeFactor * 0.58;
              p.vx += -dy * invDist * swirlSign * swirlMag;
              p.vy += dx * invDist * swirlSign * swirlMag;
            }

            // Fuerza radial orgánica de apertura ponderada por profundidad 3D
            const partBase = p.kind === 'ember' ? 245 : p.kind === 'speck' ? 205 : 165;
            const partForce = partBase * proximity * depthWeight * dt;
            p.vx += dx * invDist * partForce;
            p.vy += dy * invDist * partForce;

            // Iluminación especular dorada tipo haz de linterna
            if (falloff > p.glow) {
              p.glow = falloff;
            }
          }
        }

        // Empuje suave del frente de ondas de choque por clic
        for (let s = 0; s < shockwaves.length; s++) {
          const sw = shockwaves[s];
          const sdx = p.x - sw.x;
          const sdy = p.y - sw.y;
          const sdSq = sdx * sdx + sdy * sdy;
          const bandOuter = sw.radius + 46;
          if (sdSq > 0.01 && sdSq < bandOuter * bandOuter) {
            const sDist = Math.sqrt(sdSq);
            const bandDiff = Math.abs(sDist - sw.radius);
            if (bandDiff < 46) {
              const bandFactor = 1 - bandDiff / 46;
              const lifeLeft = 1 - sw.age / sw.duration;
              const push = bandFactor * lifeLeft * (0.45 + p.depth * 0.85) * 430 * dt;
              const invS = 1 / Math.max(sDist, 10);
              p.vx += sdx * invS * push;
              p.vy += sdy * invS * push;
              const waveGlow = bandFactor * lifeLeft * 0.88;
              if (waveGlow > p.glow) p.glow = waveGlow;
            }
          }
        }

        p.vx = clamp(p.vx, -420, 420);
        p.vy = clamp(p.vy, -420, 420);
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.glow *= glowDecay;
        if (p.glow < 0.005) p.glow = 0;

        if (p.x < -42) {
          p.x = viewportW + 32;
        } else if (p.x > viewportW + 42) {
          p.x = -32;
        }

        if (p.y < -38) {
          particles[i] = createParticle(i, false, 'bottom');
          continue;
        }
        if (p.y > viewportH + 52) {
          particles[i] = createParticle(i, false, 'top');
          continue;
        }

        const baseRGB =
          p.kind === 'bokeh'
            ? bokehRGB
            : p.kind === 'speck'
              ? speckRGB
              : p.emberTone === 0
                ? goldRGB
                : p.emberTone === 1
                  ? amberRGB
                  : accentRGB;

        const specMix = p.glow * (light ? 0.55 : 0.72);
        const cr = Math.round(baseRGB[0] + (specRGB[0] - baseRGB[0]) * specMix);
        const cg = Math.round(baseRGB[1] + (specRGB[1] - baseRGB[1]) * specMix);
        const cb = Math.round(baseRGB[2] + (specRGB[2] - baseRGB[2]) * specMix);

        const pulse = 0.72 + 0.28 * Math.sin(tSec * p.pulseSpeed + p.phase);
        const alpha = light
          ? clamp(
              p.baseAlpha * pulse * 0.86 + p.glow * (p.kind === 'bokeh' ? 0.22 : 0.34),
              0,
              0.6
            )
          : clamp(
              p.baseAlpha * pulse + p.glow * (p.kind === 'bokeh' ? 0.36 : 0.52),
              0,
              0.94
            );

        if (alpha <= 0.01) continue;

        if (p.kind === 'bokeh') {
          ambientCtx.beginPath();
          ambientCtx.fillStyle = `rgba(${cr}, ${cg}, ${cb}, ${(alpha * (light ? 0.16 : 0.18)).toFixed(3)})`;
          ambientCtx.arc(p.x, p.y, p.radius * 3.1, 0, Math.PI * 2);
          ambientCtx.fill();

          ambientCtx.beginPath();
          ambientCtx.fillStyle = `rgba(${cr}, ${cg}, ${cb}, ${(alpha * (light ? 0.34 : 0.38)).toFixed(3)})`;
          ambientCtx.arc(p.x, p.y, p.radius * 1.8, 0, Math.PI * 2);
          ambientCtx.fill();

          ambientCtx.beginPath();
          ambientCtx.fillStyle = `rgba(${cr}, ${cg}, ${cb}, ${(alpha * (light ? 0.74 : 0.84)).toFixed(3)})`;
          ambientCtx.arc(p.x, p.y, p.radius * 0.9, 0, Math.PI * 2);
          ambientCtx.fill();
        } else if (p.kind === 'speck') {
          if (p.glow > 0.12) {
            ambientCtx.beginPath();
            ambientCtx.fillStyle = `rgba(${specRGB[0]}, ${specRGB[1]}, ${specRGB[2]}, ${(
              alpha *
              p.glow *
              (light ? 0.26 : 0.34)
            ).toFixed(3)})`;
            ambientCtx.arc(p.x, p.y, p.radius * (2.2 + p.glow * 1.5), 0, Math.PI * 2);
            ambientCtx.fill();
          }
          ambientCtx.beginPath();
          ambientCtx.fillStyle = `rgba(${cr}, ${cg}, ${cb}, ${alpha.toFixed(3)})`;
          ambientCtx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
          ambientCtx.fill();
        } else {
          ambientCtx.beginPath();
          ambientCtx.fillStyle = `rgba(${cr}, ${cg}, ${cb}, ${(alpha * (light ? 0.14 : 0.18)).toFixed(3)})`;
          ambientCtx.arc(p.x, p.y, p.radius * 3.25, 0, Math.PI * 2);
          ambientCtx.fill();

          ambientCtx.beginPath();
          ambientCtx.fillStyle = `rgba(${cr}, ${cg}, ${cb}, ${(alpha * (light ? 0.32 : 0.38)).toFixed(3)})`;
          ambientCtx.arc(p.x, p.y, p.radius * 1.75, 0, Math.PI * 2);
          ambientCtx.fill();

          ambientCtx.beginPath();
          ambientCtx.fillStyle = `rgba(${cr}, ${cg}, ${cb}, ${Math.min(0.96, alpha * 1.15).toFixed(3)})`;
          ambientCtx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
          ambientCtx.fill();

          if (!light && p.glow > 0.15) {
            ambientCtx.beginPath();
            ambientCtx.fillStyle = `rgba(255, 244, 214, ${Math.min(0.9, p.glow * 0.72).toFixed(3)})`;
            ambientCtx.arc(p.x, p.y, p.radius * 0.45, 0, Math.PI * 2);
            ambientCtx.fill();
          }
        }
      }

      // Dibujar ondas expansivas por clic
      for (let s = 0; s < shockwaves.length; s++) {
        const sw = shockwaves[s];
        const progress = sw.age / sw.duration;
        const fade = (1 - progress) * (1 - progress);
        const ringAlpha = fade * (light ? 0.28 : 0.38);
        if (ringAlpha <= 0.008) continue;

        const ringRGB = light ? goldRGB : specRGB;
        ambientCtx.beginPath();
        ambientCtx.strokeStyle = `rgba(${ringRGB[0]}, ${ringRGB[1]}, ${ringRGB[2]}, ${ringAlpha.toFixed(3)})`;
        ambientCtx.lineWidth = Math.max(0.55, 1.65 - progress * 1.05);
        ambientCtx.arc(sw.x, sw.y, sw.radius, 0, Math.PI * 2);
        ambientCtx.stroke();

        if (sw.radius > 20) {
          ambientCtx.beginPath();
          ambientCtx.strokeStyle = `rgba(${goldRGB[0]}, ${goldRGB[1]}, ${goldRGB[2]}, ${(ringAlpha * 0.42).toFixed(3)})`;
          ambientCtx.lineWidth = 0.75;
          ambientCtx.arc(sw.x, sw.y, sw.radius * 0.74, 0, Math.PI * 2);
          ambientCtx.stroke();
        }
      }

      // Actualizar y dibujar micro-chispas doradas de clic
      const sparkDrag = Math.exp(-dt * 4.2);
      for (let k = clickSparks.length - 1; k >= 0; k--) {
        const sp = clickSparks[k];
        sp.age += dt;
        if (sp.age >= sp.duration) {
          clickSparks.splice(k, 1);
          continue;
        }
        const prevX = sp.x;
        const prevY = sp.y;
        sp.vx *= sparkDrag;
        sp.vy = sp.vy * sparkDrag - 16 * dt;
        sp.x += sp.vx * dt;
        sp.y += sp.vy * dt;

        const spFade = 1 - sp.age / sp.duration;
        const spAlpha = spFade * (light ? 0.68 : 0.92);
        const spRGB = sp.warmGold ? specRGB : goldRGB;

        ambientCtx.beginPath();
        ambientCtx.strokeStyle = `rgba(${spRGB[0]}, ${spRGB[1]}, ${spRGB[2]}, ${(spAlpha * 0.52).toFixed(3)})`;
        ambientCtx.lineWidth = Math.max(0.7, sp.radius * 0.85);
        ambientCtx.moveTo(prevX, prevY);
        ambientCtx.lineTo(sp.x, sp.y);
        ambientCtx.stroke();

        ambientCtx.beginPath();
        ambientCtx.fillStyle = `rgba(${spRGB[0]}, ${spRGB[1]}, ${spRGB[2]}, ${spAlpha.toFixed(3)})`;
        ambientCtx.arc(sp.x, sp.y, sp.radius * (0.65 + spFade * 0.45), 0, Math.PI * 2);
        ambientCtx.fill();
      }
    }

    rafId = window.requestAnimationFrame(renderAmbientFrame);
  }

  function startAmbientLoopIfAllowed() {
    if (!shouldRunAmbientLoop() || rafId) return;
    if (viewportW <= 0 || viewportH <= 0) {
      resizeAmbientCanvas();
    }
    ensureParticles();
    lastFrameTime = 0;
    rafId = window.requestAnimationFrame(renderAmbientFrame);
  }

  function onDesktopPointerMove(e) {
    if (!desktopFXActive || e.pointerType === 'touch') return;
    if (!Number.isFinite(e.clientX) || !Number.isFinite(e.clientY)) return;

    const now = performance.now();
    if (pointerInside) {
      const elapsed = clamp((now - lastPtrMoveTime) / 1000, 0.008, 0.1);
      const instVx = clamp((e.clientX - targetX) / elapsed, -1800, 1800);
      const instVy = clamp((e.clientY - targetY) / elapsed, -1800, 1800);
      ptrVelX = ptrVelX * 0.52 + instVx * 0.48;
      ptrVelY = ptrVelY * 0.52 + instVy * 0.48;
    }

    targetX = e.clientX;
    targetY = e.clientY;
    lastPtrMoveTime = now;

    if (!pointerInside) {
      curX = targetX;
      curY = targetY;
      ptrVelX = 0;
      ptrVelY = 0;
      pointerInside = true;
      if (cursorGlowEl) {
        cursorGlowEl.style.setProperty('--mx', `${curX.toFixed(1)}px`);
        cursorGlowEl.style.setProperty('--my', `${curY.toFixed(1)}px`);
        cursorGlowEl.classList.add('is-active');
      }
    }
    startAmbientLoopIfAllowed();
  }

  function onDesktopPointerDown(e) {
    if (!shouldRunAmbientLoop() || e.pointerType === 'touch') return;
    if (e.button !== undefined && e.button !== 0) return;
    if (!Number.isFinite(e.clientX) || !Number.isFinite(e.clientY)) return;
    if (document.querySelector('dialog[open]')) return;

    const target = e.target;
    if (
      target &&
      typeof target.closest === 'function' &&
      target.closest('dialog, #forge-intro, #temple-hub')
    ) {
      return;
    }

    spawnClickShockwave(e.clientX, e.clientY);
  }

  function onDesktopPointerLeave() {
    pointerInside = false;
    ptrVelX = 0;
    ptrVelY = 0;
    if (cursorGlowEl) {
      cursorGlowEl.classList.remove('is-active');
    }
    resetRoomParallax();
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
    roomBackdropEl = document.getElementById('room-backdrop');
    ambientCtx = ambientCanvas ? ambientCanvas.getContext('2d') : null;
    if (!cursorGlowEl && !ambientCanvas && !roomBackdropEl) return;

    desktopFXActive = true;
    refreshPaletteColors();
    ensureParticles();
    resizeAmbientCanvas();

    document.addEventListener('pointermove', onDesktopPointerMove, { passive: true });
    document.addEventListener('pointerdown', onDesktopPointerDown, { passive: true });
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
        let wasTempleOpen = document.body.classList.contains('is-temple-open');
        bodyPauseObserver = new MutationObserver(() => {
          const nowTempleOpen = document.body.classList.contains('is-temple-open');
          syncRoomBackdrop();
          if (wasTempleOpen && !nowTempleOpen) {
            scheduleActiveViewReveal();
          }
          wasTempleOpen = nowTempleOpen;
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
    ptrVelX = 0;
    ptrVelY = 0;

    document.removeEventListener('pointermove', onDesktopPointerMove);
    document.removeEventListener('pointerdown', onDesktopPointerDown);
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
    resetRoomParallax();
  }

  // ---------------------------------------------------------------------------
  // 6. Specular Sheen delegado (--card-mx / --card-my) + Tilt 3D (±2.0° máx)
  // ---------------------------------------------------------------------------
  let appMainEl = null;
  let cardFXActive = false;
  let activeSheenCard = null;
  let activeTiltEl = null;

  function clearCardSheen(el) {
    if (!el) return;
    el.classList.remove('has-card-sheen');
    el.style.removeProperty('--card-mx');
    el.style.removeProperty('--card-my');
  }

  function resetTiltElement(el) {
    if (!el) return;
    el.classList.remove('is-fx-glint');
    el.style.removeProperty('--rx');
    el.style.removeProperty('--ry');
    el.style.removeProperty('--gx');
    el.style.removeProperty('--gy');
  }

  function clearAllActiveCardFX() {
    if (activeSheenCard) {
      clearCardSheen(activeSheenCard);
      activeSheenCard = null;
    }
    if (activeTiltEl) {
      resetTiltElement(activeTiltEl);
      activeTiltEl = null;
    }
  }

  function updateCardInteractionFX(e) {
    if (!isDesktopFXAllowed() || e.pointerType === 'touch') {
      clearAllActiveCardFX();
      return;
    }
    if (!appMainEl || !Number.isFinite(e.clientX) || !Number.isFinite(e.clientY)) return;

    const target = e.target;
    if (!target || typeof target.closest !== 'function') return;

    // A. Brillo especular delegado (.has-card-sheen + --card-mx / --card-my)
    const sheenCard = target.closest(CARD_SHEEN_SELECTOR);
    if (sheenCard && appMainEl.contains(sheenCard)) {
      if (activeSheenCard && activeSheenCard !== sheenCard) {
        clearCardSheen(activeSheenCard);
      }
      const rect = sheenCard.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        const mx = clamp(((e.clientX - rect.left) / rect.width) * 100, 0, 100);
        const my = clamp(((e.clientY - rect.top) / rect.height) * 100, 0, 100);
        sheenCard.style.setProperty('--card-mx', `${mx.toFixed(1)}%`);
        sheenCard.style.setProperty('--card-my', `${my.toFixed(1)}%`);
        sheenCard.classList.add('has-card-sheen');
        activeSheenCard = sheenCard;
      }
    } else if (activeSheenCard) {
      clearCardSheen(activeSheenCard);
      activeSheenCard = null;
    }

    // B. Tilt 3D sutil ampliado (±2.0° máx, delegado sin fugas)
    const tiltCard = target.closest(TILT_SELECTOR);
    if (tiltCard && appMainEl.contains(tiltCard)) {
      if (activeTiltEl && activeTiltEl !== tiltCard) {
        resetTiltElement(activeTiltEl);
      }
      const rect = tiltCard.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        const nx = clamp((e.clientX - rect.left) / rect.width, 0, 1);
        const ny = clamp((e.clientY - rect.top) / rect.height, 0, 1);
        tiltCard.style.setProperty('--gx', `${(nx * 100).toFixed(2)}%`);
        tiltCard.style.setProperty('--gy', `${(ny * 100).toFixed(2)}%`);

        if (tiltCard.matches(':focus-within')) {
          tiltCard.style.setProperty('--rx', '0deg');
          tiltCard.style.setProperty('--ry', '0deg');
        } else {
          const ry = (nx - 0.5) * (MAX_TILT_DEG * 2);
          const rx = (0.5 - ny) * (MAX_TILT_DEG * 2);
          tiltCard.style.setProperty('--rx', `${rx.toFixed(2)}deg`);
          tiltCard.style.setProperty('--ry', `${ry.toFixed(2)}deg`);
        }

        tiltCard.classList.add('is-fx-glint');
        activeTiltEl = tiltCard;
      }
    } else if (activeTiltEl) {
      resetTiltElement(activeTiltEl);
      activeTiltEl = null;
    }
  }

  function onAppMainPointerOut(e) {
    const related = e.relatedTarget;
    if (
      activeSheenCard &&
      (!related || !(related instanceof Node) || !activeSheenCard.contains(related))
    ) {
      clearCardSheen(activeSheenCard);
      activeSheenCard = null;
    }
    if (
      activeTiltEl &&
      (!related || !(related instanceof Node) || !activeTiltEl.contains(related))
    ) {
      resetTiltElement(activeTiltEl);
      activeTiltEl = null;
    }
  }

  function onAppMainFocusIn(e) {
    if (!activeTiltEl || !activeTiltEl.classList.contains('is-fx-glint')) return;
    if (e.target instanceof Node && activeTiltEl.contains(e.target)) {
      activeTiltEl.style.setProperty('--rx', '0deg');
      activeTiltEl.style.setProperty('--ry', '0deg');
    }
  }

  function activateTiltFX() {
    if (cardFXActive) return;
    appMainEl = document.querySelector('.app-main');
    if (!appMainEl) return;

    cardFXActive = true;
    appMainEl.addEventListener('pointermove', updateCardInteractionFX, { passive: true });
    appMainEl.addEventListener('pointerover', updateCardInteractionFX, { passive: true });
    appMainEl.addEventListener('pointerout', onAppMainPointerOut, { passive: true });
    appMainEl.addEventListener('pointerleave', clearAllActiveCardFX);
    appMainEl.addEventListener('focusin', onAppMainFocusIn);
  }

  function destroyTiltFX() {
    if (!cardFXActive) {
      clearAllActiveCardFX();
      return;
    }
    cardFXActive = false;
    if (appMainEl) {
      appMainEl.removeEventListener('pointermove', updateCardInteractionFX);
      appMainEl.removeEventListener('pointerover', updateCardInteractionFX);
      appMainEl.removeEventListener('pointerout', onAppMainPointerOut);
      appMainEl.removeEventListener('pointerleave', clearAllActiveCardFX);
      appMainEl.removeEventListener('focusin', onAppMainFocusIn);
    }
    clearAllActiveCardFX();
  }

  // ---------------------------------------------------------------------------
  // 6B. Entradas cinéticas escalonadas (garantía 0 elementos ocultos)
  // ---------------------------------------------------------------------------
  let revealObserver = null;
  let revealDomObserver = null;
  let revealScheduledRaf = 0;
  let revealWatchdogTimer = 0;
  let revealObserved = new WeakSet();
  let revealDone = new WeakSet();

  function finishRevealElement(el) {
    if (!el) return;
    el.classList.remove('fx-enter', 'fx-animate-in');
    el.style.removeProperty('--fx-delay');
  }

  function animateRevealElement(el, staggerIndex) {
    if (!el || !el.isConnected) return;
    if (reducedMotionMQ.matches) {
      finishRevealElement(el);
      return;
    }
    revealDone.add(el);
    const delayMs = Math.min(Math.max(0, staggerIndex || 0), 5) * 24;
    el.style.setProperty('--fx-delay', `${delayMs}ms`);
    el.classList.remove('fx-enter', 'fx-animate-in');
    void el.offsetWidth;
    el.classList.add('fx-enter', 'fx-animate-in');

    let settled = false;
    const onAnimEnd = (ev) => {
      if (ev && ev.target !== el) return;
      cleanup();
    };
    const cleanup = () => {
      if (settled) return;
      settled = true;
      el.removeEventListener('animationend', onAnimEnd);
      finishRevealElement(el);
    };
    el.addEventListener('animationend', onAnimEnd);
    window.setTimeout(cleanup, REVEAL_WATCHDOG_MS + delayMs + 60);
  }

  function sweepRevealSafety() {
    revealWatchdogTimer = 0;
    const container = document.querySelector('.app-main');
    if (!container) return;
    const nodes = container.querySelectorAll(REVEAL_SELECTOR);
    for (let i = 0; i < nodes.length; i++) {
      const el = nodes[i];
      el.classList.remove('fx-enter', 'fx-animate-in');
      el.style.removeProperty('--fx-delay');
    }
  }

  function observeRevealCandidates(resetViewReveals) {
    const container = document.querySelector('.app-main');
    if (!container) return;

    if (reducedMotionMQ.matches || typeof IntersectionObserver !== 'function') {
      sweepRevealSafety();
      return;
    }

    if (!revealObserver) {
      revealObserver = new IntersectionObserver(
        (entries) => {
          let batchIdx = 0;
          for (let i = 0; i < entries.length; i++) {
            const entry = entries[i];
            if (!entry.isIntersecting) continue;
            const target = entry.target;
            revealObserver.unobserve(target);
            if (!revealDone.has(target)) {
              animateRevealElement(target, batchIdx++);
            }
          }
        },
        { threshold: 0.04, rootMargin: '0px 0px -12px 0px' }
      );
    }

    const activeView = container.querySelector('.view.is-active') || container;
    const candidates = activeView.querySelectorAll(REVEAL_SELECTOR);
    const vh = window.innerHeight || 800;
    let visibleIdx = 0;

    for (let i = 0; i < candidates.length; i++) {
      const el = candidates[i];
      if (resetViewReveals) {
        revealDone.delete(el);
        revealObserved.delete(el);
      }
      if (revealDone.has(el)) continue;

      const rect = el.getBoundingClientRect();
      const inViewNow = rect.height > 0 && rect.top < vh * 1.04 && rect.bottom > -20;
      if (inViewNow) {
        animateRevealElement(el, visibleIdx++);
      } else if (!revealObserved.has(el)) {
        revealObserved.add(el);
        revealObserver.observe(el);
      }
    }

    if (revealWatchdogTimer) {
      clearTimeout(revealWatchdogTimer);
    }
    revealWatchdogTimer = window.setTimeout(sweepRevealSafety, REVEAL_WATCHDOG_MS);
  }

  function scheduleActiveViewReveal() {
    if (revealScheduledRaf) return;
    revealScheduledRaf = window.requestAnimationFrame(() => {
      revealScheduledRaf = 0;
      observeRevealCandidates(true);
    });
  }

  function initKineticReveals() {
    const container = document.querySelector('.app-main');
    if (!container) return;

    if (reducedMotionMQ.matches || typeof IntersectionObserver !== 'function') {
      sweepRevealSafety();
      return;
    }

    observeRevealCandidates(false);

    if (!revealDomObserver && typeof MutationObserver === 'function') {
      revealDomObserver = new MutationObserver(() => {
        if (reducedMotionMQ.matches) return;
        if (revealScheduledRaf) return;
        revealScheduledRaf = window.requestAnimationFrame(() => {
          revealScheduledRaf = 0;
          observeRevealCandidates(false);
        });
      });
      revealDomObserver.observe(container, { childList: true, subtree: true });
    }
  }

  function destroyKineticReveals() {
    if (revealScheduledRaf) {
      window.cancelAnimationFrame(revealScheduledRaf);
      revealScheduledRaf = 0;
    }
    if (revealWatchdogTimer) {
      clearTimeout(revealWatchdogTimer);
      revealWatchdogTimer = 0;
    }
    if (revealObserver) {
      revealObserver.disconnect();
      revealObserver = null;
    }
    if (revealDomObserver) {
      revealDomObserver.disconnect();
      revealDomObserver = null;
    }
    revealObserved = new WeakSet();
    revealDone = new WeakSet();
    sweepRevealSafety();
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
      tabObserver = new MutationObserver(() => {
        scheduleTabIndicatorUpdate();
        syncRoomBackdrop();
        if (shouldRunAmbientLoop()) startAmbientLoopIfAllowed();
        else stopAmbientLoop();
      });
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

    // Pestañas: whoosh + indicador deslizante + cámara de fondo
    const tabBtn = target.closest('[data-tab]');
    if (tabBtn) {
      const meta = captureMeta.get(tabBtn);
      if (!meta || !meta.wasActive) {
        playWhooshTab();
      }
      const tabKey = (tabBtn.getAttribute('data-tab') || '').trim().toLowerCase();
      syncRoomBackdrop(VALID_ROOMS.has(tabKey) ? tabKey : undefined);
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
    roomBackdropEl = document.getElementById('room-backdrop');

    initIntro();
    syncRoomBackdrop();
    syncDesktopCapabilities();
    initTabIndicator();
    initKineticReveals();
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
        destroyKineticReveals();
      } else {
        initKineticReveals();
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
