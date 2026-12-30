(() => {
  'use strict';

  /* ==========================================================================
     FORJA MESETA v15 — temple.js (Aislado, cero mutaciones de datos)
     - Controlador de Vista Templo (#temple-hub) 2.5D full-viewport, 0 flash.
     - Motor de Lava Fluida HD e Iluminación Dinámica (#temple-lava-canvas)
       en el mismo rAF único que #temple-dust-canvas, pixel-locked a
       temple-hall.jpg (1344×756 cover).
     - Solo lectura; sin escrituras de almacenamiento, sin llamadas de red,
       sin inserción HTML cruda ni ejecución dinámica.
     ========================================================================== */

  const DATA_STORAGE_KEY = 'libreta_meseta_v1';
  const STATION_ZOOM_MS = 260;
  const STATION_ZOOM_WATCHDOG_MS = 520;
  const DUST_COUNT = 40;
  const LAVA_SPARK_COUNT = 48;
  const LAVA_BASIN_SPARK_COUNT = 8;
  const LAVA_IMG_RATIO = 1344 / 756;
  const MAX_DPR = 1.5;

  const VALID_STATIONS = new Set(['hoy', 'quick', 'semana', 'historial', 'ajustes']);

  // Coordenadas normalizadas [0..1] sobre temple-hall.jpg (1344×756)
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
    hazeTopY: 0.495,
    hazeBotY: 0.584,
  };

  const CASCADE_BEADS = [
    { offset: 0.02, speed: 0.48, size: 1.15, bright: 0.92, hot: true },
    { offset: 0.13, speed: 0.62, size: 0.85, bright: 0.78, hot: false },
    { offset: 0.24, speed: 0.54, size: 1.05, bright: 0.88, hot: true },
    { offset: 0.35, speed: 0.68, size: 0.76, bright: 0.74, hot: false },
    { offset: 0.46, speed: 0.5, size: 1.24, bright: 0.96, hot: true },
    { offset: 0.57, speed: 0.6, size: 0.9, bright: 0.82, hot: false },
    { offset: 0.68, speed: 0.45, size: 1.1, bright: 0.9, hot: true },
    { offset: 0.79, speed: 0.66, size: 0.82, bright: 0.76, hot: false },
    { offset: 0.88, speed: 0.52, size: 1.18, bright: 0.94, hot: true },
    { offset: 0.96, speed: 0.58, size: 0.88, bright: 0.8, hot: false },
  ];

  const FG_RIVER_CELLS = [
    { uBase: 0.28, vOffset: 0.04, speed: 0.052, swayAmp: 0.09, swayFreq: 0.7, size: 1.05, phase: 0.3, hot: true },
    { uBase: 0.52, vOffset: 0.14, speed: 0.084, swayAmp: 0.12, swayFreq: 0.9, size: 1.25, phase: 1.7, hot: true },
    { uBase: 0.74, vOffset: 0.23, speed: 0.056, swayAmp: 0.08, swayFreq: 0.65, size: 0.95, phase: 2.9, hot: false },
    { uBase: 0.42, vOffset: 0.34, speed: 0.078, swayAmp: 0.13, swayFreq: 0.85, size: 1.18, phase: 4.1, hot: true },
    { uBase: 0.64, vOffset: 0.45, speed: 0.068, swayAmp: 0.11, swayFreq: 0.75, size: 1.1, phase: 5.2, hot: false },
    { uBase: 0.24, vOffset: 0.55, speed: 0.048, swayAmp: 0.07, swayFreq: 0.6, size: 0.92, phase: 0.9, hot: false },
    { uBase: 0.5, vOffset: 0.66, speed: 0.088, swayAmp: 0.14, swayFreq: 0.95, size: 1.3, phase: 2.2, hot: true },
    { uBase: 0.76, vOffset: 0.76, speed: 0.054, swayAmp: 0.09, swayFreq: 0.72, size: 0.98, phase: 3.6, hot: false },
    { uBase: 0.38, vOffset: 0.86, speed: 0.074, swayAmp: 0.11, swayFreq: 0.82, size: 1.15, phase: 4.8, hot: true },
    { uBase: 0.6, vOffset: 0.94, speed: 0.066, swayAmp: 0.1, swayFreq: 0.78, size: 1.06, phase: 5.9, hot: true },
  ];

  const FAR_GRATE_CELLS = [
    { uBase: 0.32, vOffset: 0.1, speed: 0.075, size: 1.0, phase: 0.4, hot: true },
    { uBase: 0.65, vOffset: 0.36, speed: 0.092, size: 1.15, phase: 2.1, hot: true },
    { uBase: 0.46, vOffset: 0.62, speed: 0.084, size: 0.95, phase: 3.8, hot: false },
    { uBase: 0.56, vOffset: 0.88, speed: 0.07, size: 1.08, phase: 5.1, hot: true },
  ];

  const REAR_EMBERS = [
    { u: 0.08, freq: 1.1, phase: 0.2, width: 0.13, hot: false },
    { u: 0.22, freq: 1.45, phase: 1.5, width: 0.15, hot: true },
    { u: 0.37, freq: 0.95, phase: 2.8, width: 0.16, hot: true },
    { u: 0.51, freq: 1.3, phase: 4.0, width: 0.18, hot: true },
    { u: 0.66, freq: 1.05, phase: 5.3, width: 0.15, hot: true },
    { u: 0.8, freq: 1.5, phase: 0.9, width: 0.14, hot: false },
    { u: 0.93, freq: 1.2, phase: 3.1, width: 0.12, hot: true },
  ];

  // ---------------------------------------------------------------------------
  // 1. Helpers seguros (solo lectura)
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

  function readStoredState() {
    try {
      const raw = window.localStorage.getItem(DATA_STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : null;
    } catch {
      return null;
    }
  }

  function isLightPalette() {
    const root = document.documentElement;
    return (
      root.getAttribute('data-palette') === 'tiza' ||
      root.getAttribute('data-theme') === 'light'
    );
  }

  function toLocalISO(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function shiftLocalISO(iso, daysDelta) {
    const parts = String(iso).split('-').map((n) => parseInt(n, 10));
    if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return iso;
    const dt = new Date(parts[0], parts[1] - 1, parts[2]);
    dt.setDate(dt.getDate() + daysDelta);
    return toLocalISO(dt);
  }

  function countExerciseSets(exercises) {
    if (!Array.isArray(exercises)) return 0;
    let total = 0;
    for (let i = 0; i < exercises.length; i++) {
      const n = parseInt(exercises[i] && exercises[i].sets, 10);
      if (Number.isFinite(n) && n > 0) {
        total += Math.min(20, n);
      }
    }
    return total;
  }

  function isBlockedByAuthOrDialog() {
    if (document.body && document.body.classList.contains('auth-locked')) return true;
    return Boolean(document.querySelector('dialog[open]'));
  }

  function isIntroVisible() {
    const intro = document.getElementById('forge-intro');
    return Boolean(intro && !intro.hidden);
  }

  function isIntroEntering() {
    const intro = document.getElementById('forge-intro');
    return Boolean(intro && !intro.hidden && intro.classList.contains('is-entering'));
  }

  // ---------------------------------------------------------------------------
  // 2. Media queries y estado del Templo
  // ---------------------------------------------------------------------------
  const finePointerMQ = createMediaQuery('(hover: hover) and (pointer: fine)');
  const reducedMotionMQ = createMediaQuery('(prefers-reduced-motion: reduce)');
  const desktopLayoutMQ = createMediaQuery('(min-width: 720px)');

  function isDesktopStageFXAllowed() {
    return Boolean(
      finePointerMQ.matches && !reducedMotionMQ.matches && desktopLayoutMQ.matches
    );
  }

  let templeHubEl = null;
  let templeStageEl = null;
  let templeToggleEl = null;
  let templeDustCanvas = null;
  let templeDustCtx = null;
  let templeLavaCanvas = null;
  let templeLavaCtx = null;
  const magmaCanvas = document.getElementById('temple-magma-canvas');

  let templeOpen = false;
  let isZooming = false;
  let zoomTimer = 0;
  let zoomWatchdogTimer = 0;
  let activeHoverStation = null;
  let badgesDirty = true;
  let badgeRefreshRaf = 0;

  // Parallax & spotlight rAF throttle
  let parallaxBound = false;
  let parallaxRafId = 0;
  let pendingTx = 0;
  let pendingTy = 0;

  // Single stage rAF loop (shared by #temple-lava-canvas + #temple-dust-canvas)
  let stageRafId = 0;
  let stageLastTime = 0;
  let stageResizeBound = false;

  // Dust state
  let dustW = 0;
  let dustH = 0;
  let dustParticles = [];

  // Lava state (pixel-locked to 1344×756 cover rect of temple-hall.jpg)
  let lavaW = 0;
  let lavaH = 0;
  let lavaGeo = null;
  let lavaSparks = [];
  let lavaBasinSparks = [];

  // Observers
  let bodyAuthObserver = null;

  // ---------------------------------------------------------------------------
  // 3. Motor único rAF: Lava Fluida HD (#temple-lava-canvas) + Polvo (#temple-dust-canvas)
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

  function drawEllipticalGlow(ctx, cx, cy, rx, ry, innerColor, midColor, outerColor, rotRad) {
    if (rx <= 0.5 || ry <= 0.5) return;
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

  function buildLavaGeometry(w, h) {
    const canvasRatio = w / h;
    const drawW = canvasRatio > LAVA_IMG_RATIO ? w : h * LAVA_IMG_RATIO;
    const drawH = canvasRatio > LAVA_IMG_RATIO ? w / LAVA_IMG_RATIO : h;
    const drawX = (w - drawW) * 0.5;
    const drawY = (h - drawH) * 0.5;
    const toPx = (nx, ny) => [drawX + nx * drawW, drawY + ny * drawH];
    const mapQuad = (quad) => quad.map((pt) => toPx(pt[0], pt[1]));

    return {
      w,
      h,
      drawW,
      drawH,
      drawX,
      drawY,
      toPx,
      cascades: LAVA_CASCADES.map((c) => ({
        spout: toPx(c.spout[0], c.spout[1]),
        ctrl: toPx(c.ctrl[0], c.ctrl[1]),
        basin: toPx(c.basin[0], c.basin[1]),
        glow: toPx(c.glow[0], c.glow[1]),
        grateBounce: toPx(c.grateBounce[0], c.grateBounce[1]),
        phase: c.phase,
      })),
      trenches: {
        leftFar: mapQuad(LAVA_TRENCHES.leftFar),
        leftFg: mapQuad(LAVA_TRENCHES.leftFg),
        rightFar: mapQuad(LAVA_TRENCHES.rightFar),
        rightFg: mapQuad(LAVA_TRENCHES.rightFg),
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

  function createLavaSpark(index, randomAge) {
    let nx = 0.5;
    let ny = 0.8;
    let scale = 1.0;

    // Reparto de las chispas entre fosos, cuencas y rejilla: de 18 en 18
    const zone = index % 18;
    if (zone < 5) {
      const pt = quadPoint(LAVA_TRENCHES.leftFg, 0.14 + Math.random() * 0.72, 0.08 + Math.random() * 0.86);
      nx = pt[0];
      ny = pt[1];
      scale = 0.95 + Math.random() * 0.45;
    } else if (zone < 10) {
      const pt = quadPoint(LAVA_TRENCHES.rightFg, 0.14 + Math.random() * 0.72, 0.08 + Math.random() * 0.86);
      nx = pt[0];
      ny = pt[1];
      scale = 0.95 + Math.random() * 0.45;
    } else if (zone < 13) {
      nx = 0.092 + (Math.random() - 0.5) * 0.044;
      ny = 0.59 + (Math.random() - 0.5) * 0.012;
      scale = 0.72 + Math.random() * 0.3;
    } else if (zone < 16) {
      nx = 0.908 + (Math.random() - 0.5) * 0.044;
      ny = 0.59 + (Math.random() - 0.5) * 0.012;
      scale = 0.72 + Math.random() * 0.3;
    } else {
      nx = LAVA_REAR_GRATE.x0 + Math.random() * (LAVA_REAR_GRATE.x1 - LAVA_REAR_GRATE.x0);
      ny = LAVA_REAR_GRATE.y + (Math.random() - 0.5) * 0.008;
      scale = 0.65 + Math.random() * 0.25;
    }

    const maxLife = 2.1 + Math.random() * 2.3;
    const age = randomAge ? Math.random() * maxLife : 0;
    const vny = -(0.026 + Math.random() * 0.036);
    const vnx = (Math.random() - 0.5) * 0.011;

    return {
      slot: index,
      nx: nx + vnx * age,
      ny: ny + vny * age,
      vnx,
      vny,
      age,
      maxLife,
      scale,
      swayAmp: 0.004 + Math.random() * 0.008,
      swayFreq: 1.2 + Math.random() * 1.4,
      phase: Math.random() * Math.PI * 2,
      hot: Math.random() < 0.55,
    };
  }

  function createBasinSplashSpark(index, randomAge) {
    const isLeft = index < LAVA_BASIN_SPARK_COUNT / 2;
    const base = isLeft ? LAVA_CASCADES[0].glow : LAVA_CASCADES[1].glow;
    const maxLife = 0.75 + Math.random() * 0.75;
    const age = randomAge ? Math.random() * maxLife : 0;
    const vnx = (Math.random() - 0.5) * 0.024;
    const vny = -(0.036 + Math.random() * 0.042);

    return {
      slot: index,
      nx: base[0] + (Math.random() - 0.5) * 0.014 + vnx * age,
      ny: base[1] + vny * age + 0.018 * age * age,
      vnx,
      vny: vny + 0.036 * age,
      age,
      maxLife,
      size: 0.65 + Math.random() * 0.55,
      hot: Math.random() < 0.7,
    };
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

  function renderAmbientBounce(ctx, geo, tSec) {
    const { drawW, drawH, bounces, cascades } = geo;
    const leftPulse = 0.84 + 0.16 * Math.sin(tSec * 1.15);
    const rightPulse = 0.84 + 0.16 * Math.sin(tSec * 1.15 + 1.9);
    const farPulse = 0.86 + 0.14 * Math.sin(tSec * 1.4 + 0.8);

    // Calidez rebotada sobre esterillas, mancuernas y banco metálico
    drawEllipticalGlow(
      ctx,
      bounces.leftFg[0],
      bounces.leftFg[1],
      drawW * 0.145,
      drawH * 0.135,
      `rgba(255, 102, 22, ${(0.125 * leftPulse).toFixed(3)})`,
      `rgba(225, 58, 10, ${(0.055 * leftPulse).toFixed(3)})`,
      'rgba(180, 32, 4, 0)',
      -0.22
    );

    drawEllipticalGlow(
      ctx,
      bounces.rightFg[0],
      bounces.rightFg[1],
      drawW * 0.145,
      drawH * 0.135,
      `rgba(255, 102, 22, ${(0.125 * rightPulse).toFixed(3)})`,
      `rgba(225, 58, 10, ${(0.055 * rightPulse).toFixed(3)})`,
      'rgba(180, 32, 4, 0)',
      0.22
    );

    // Rebotes sutiles de las rejillas lejanas
    drawEllipticalGlow(
      ctx,
      bounces.leftFar[0],
      bounces.leftFar[1],
      drawW * 0.044,
      drawH * 0.036,
      `rgba(255, 114, 24, ${(0.1 * farPulse).toFixed(3)})`,
      `rgba(220, 62, 12, ${(0.04 * farPulse).toFixed(3)})`,
      'rgba(180, 32, 4, 0)',
      0
    );

    drawEllipticalGlow(
      ctx,
      bounces.rightFar[0],
      bounces.rightFar[1],
      drawW * 0.044,
      drawH * 0.036,
      `rgba(255, 114, 24, ${(0.1 * farPulse).toFixed(3)})`,
      `rgba(220, 62, 12, ${(0.04 * farPulse).toFixed(3)})`,
      'rgba(180, 32, 4, 0)',
      0
    );

    // Iluminación cálida del horno sobre las rejillas laterales de hormigón
    for (let i = 0; i < cascades.length; i++) {
      const c = cascades[i];
      const wallPulse = 0.84 + 0.16 * Math.sin(tSec * 2.1 + c.phase);
      drawEllipticalGlow(
        ctx,
        c.grateBounce[0],
        c.grateBounce[1],
        drawW * 0.056,
        drawH * 0.115,
        `rgba(255, 112, 22, ${(0.115 * wallPulse).toFixed(3)})`,
        `rgba(220, 56, 10, ${(0.048 * wallPulse).toFixed(3)})`,
        'rgba(180, 30, 4, 0)',
        0
      );
    }
  }

  function renderRearGrate(ctx, geo, tSec) {
    const { drawW, drawH, rear } = geo;
    const x0 = rear.left[0];
    const x1 = rear.right[0];
    const y = rear.left[1];
    const spanW = x1 - x0;
    const breathe = 0.8 + 0.2 * Math.sin(tSec * 0.95);

    // Calima cálida ascendente iluminando la base del muro de acero remachado (y: 0.50..0.58)
    ctx.save();
    const hazeGrad = ctx.createLinearGradient(0, rear.hazeBotY, 0, rear.hazeTopY);
    hazeGrad.addColorStop(0, `rgba(255, 108, 24, ${(0.155 * breathe).toFixed(3)})`);
    hazeGrad.addColorStop(0.45, `rgba(232, 74, 14, ${(0.078 * breathe).toFixed(3)})`);
    hazeGrad.addColorStop(1, 'rgba(180, 36, 6, 0)');
    ctx.fillStyle = hazeGrad;
    ctx.fillRect(x0 - spanW * 0.06, rear.hazeTopY, spanW * 1.12, rear.hazeBotY - rear.hazeTopY);

    // Tres penachos suaves de calor ascendente
    for (let i = 0; i < 3; i++) {
      const u = 0.22 + i * 0.28 + Math.sin(tSec * 0.55 + i * 2.1) * 0.045;
      const px = x0 + spanW * u;
      const plumePulse = 0.72 + 0.28 * Math.sin(tSec * 1.25 + i * 1.85);
      drawEllipticalGlow(
        ctx,
        px,
        y - drawH * 0.026,
        spanW * 0.22,
        drawH * 0.056,
        `rgba(255, 126, 30, ${(0.105 * plumePulse).toFixed(3)})`,
        `rgba(225, 68, 14, ${(0.046 * plumePulse).toFixed(3)})`,
        'rgba(180, 32, 4, 0)',
        0
      );
    }

    // Franja incandescente pulsante en la rejilla trasera (x: 0.405..0.595, y: 0.575)
    for (let i = 0; i < REAR_EMBERS.length; i++) {
      const e = REAR_EMBERS[i];
      const pulse = 0.65 + 0.35 * Math.sin(tSec * e.freq + e.phase);
      const driftU = clamp(e.u + Math.sin(tSec * 0.45 + e.phase) * 0.025, 0.04, 0.96);
      const ex = x0 + spanW * driftU;
      const rx = spanW * e.width * (0.9 + 0.16 * pulse);
      const ry = drawH * (e.hot ? 0.0085 : 0.007);
      drawEllipticalGlow(
        ctx,
        ex,
        y,
        rx,
        ry,
        e.hot
          ? `rgba(255, 224, 126, ${(0.29 * pulse).toFixed(3)})`
          : `rgba(255, 152, 42, ${(0.24 * pulse).toFixed(3)})`,
        `rgba(255, 96, 18, ${(0.15 * pulse).toFixed(3)})`,
        'rgba(210, 42, 6, 0)',
        0
      );
    }
    ctx.restore();
  }

  function renderForegroundRiver(ctx, quad, geo, tSec, phaseOffset) {
    const { drawW, drawH } = geo;
    ctx.save();
    clipPolygon(ctx, quad);

    // Brillo base respirando suavemente a lo largo del canal
    const topMid = quadPoint(quad, 0.5, 0);
    const botMid = quadPoint(quad, 0.5, 1);
    const riverBreathe = 0.82 + 0.18 * Math.sin(tSec * 0.9 + phaseOffset);
    const baseGrad = ctx.createLinearGradient(topMid[0], topMid[1], botMid[0], botMid[1]);
    baseGrad.addColorStop(0, `rgba(255, 108, 22, ${(0.1 * riverBreathe).toFixed(3)})`);
    baseGrad.addColorStop(0.55, `rgba(255, 126, 26, ${(0.135 * riverBreathe).toFixed(3)})`);
    baseGrad.addColorStop(1, `rgba(255, 148, 36, ${(0.16 * riverBreathe).toFixed(3)})`);
    ctx.fillStyle = baseGrad;
    ctx.fillRect(geo.drawX, geo.drawY, drawW, drawH);

    // 2 vetas sinuosas de magma fluido deslizándose hacia el primer plano
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let vIdx = 0; vIdx < 2; vIdx++) {
      const baseU = vIdx === 0 ? 0.36 : 0.64;
      const veinSpeed = vIdx === 0 ? 0.52 : 0.44;
      const veinPhase = phaseOffset + vIdx * 2.4;
      const veinPulse = 0.72 + 0.28 * Math.sin(tSec * 1.1 + veinPhase);

      ctx.beginPath();
      const steps = 14;
      for (let s = 0; s <= steps; s++) {
        const frac = s / steps;
        const wave =
          Math.sin(frac * 6.2 - tSec * veinSpeed + veinPhase) * 0.14 +
          Math.cos(frac * 3.6 - tSec * (veinSpeed * 0.65) + veinPhase * 0.7) * 0.06;
        const u = clamp(baseU + wave, 0.12, 0.88);
        const pt = quadPoint(quad, u, frac);
        if (s === 0) ctx.moveTo(pt[0], pt[1]);
        else ctx.lineTo(pt[0], pt[1]);
      }

      ctx.strokeStyle = `rgba(255, 124, 24, ${(0.19 * veinPulse).toFixed(3)})`;
      ctx.lineWidth = drawW * 0.011;
      ctx.stroke();

      ctx.strokeStyle = `rgba(255, 220, 124, ${(0.18 * veinPulse).toFixed(3)})`;
      ctx.lineWidth = drawW * 0.0036;
      ctx.stroke();
    }

    // Corrientes de magma brillantes avanzando en perspectiva hacia el observador
    for (let i = 0; i < FG_RIVER_CELLS.length; i++) {
      const cell = FG_RIVER_CELLS[i];
      const rawV = (cell.vOffset + tSec * cell.speed + phaseOffset * 0.07) % 1.0;
      const vPersp = rawV * (0.58 + 0.42 * rawV);
      const u = clamp(
        cell.uBase + Math.sin(tSec * cell.swayFreq + cell.phase + rawV * 3.2) * cell.swayAmp,
        0.12,
        0.88
      );
      const pt = quadPoint(quad, u, vPersp);
      const topPt = quadPoint(quad, u, 0);
      const botPt = quadPoint(quad, u, 1);
      const flowAngle = Math.atan2(botPt[1] - topPt[1], botPt[0] - topPt[0]);

      const edgeFade = Math.min(1, rawV * 5.0) * Math.min(1, (1 - rawV) * 4.5 + 0.2);
      const shimmer = 0.74 + 0.26 * Math.sin(tSec * 1.9 + cell.phase);
      const a = edgeFade * shimmer;
      if (a <= 0.02) continue;

      const perspScale = 0.44 + 0.86 * vPersp;
      const rx = drawW * 0.03 * cell.size * perspScale;
      const ry = drawW * 0.0115 * cell.size * perspScale;

      drawEllipticalGlow(
        ctx,
        pt[0],
        pt[1],
        rx,
        ry,
        cell.hot
          ? `rgba(255, 232, 148, ${(0.29 * a).toFixed(3)})`
          : `rgba(255, 162, 46, ${(0.24 * a).toFixed(3)})`,
        `rgba(255, 102, 20, ${(0.155 * a).toFixed(3)})`,
        'rgba(210, 38, 6, 0)',
        flowAngle
      );
    }

    ctx.restore();
  }

  function renderFarGrate(ctx, quad, geo, tSec, phaseOffset) {
    const { drawW } = geo;
    ctx.save();
    clipPolygon(ctx, quad);

    for (let i = 0; i < FAR_GRATE_CELLS.length; i++) {
      const cell = FAR_GRATE_CELLS[i];
      const rawV = (cell.vOffset + tSec * cell.speed + phaseOffset * 0.11) % 1.0;
      const u = clamp(cell.uBase + Math.sin(tSec * 0.9 + cell.phase) * 0.1, 0.15, 0.85);
      const pt = quadPoint(quad, u, rawV);
      const topPt = quadPoint(quad, u, 0);
      const botPt = quadPoint(quad, u, 1);
      const flowAngle = Math.atan2(botPt[1] - topPt[1], botPt[0] - topPt[0]);
      const edgeFade = Math.min(1, rawV * 4.5) * Math.min(1, (1 - rawV) * 4.5 + 0.2);
      const pulse = 0.72 + 0.28 * Math.sin(tSec * 2.1 + cell.phase);
      const a = edgeFade * pulse;
      if (a <= 0.02) continue;

      drawEllipticalGlow(
        ctx,
        pt[0],
        pt[1],
        drawW * 0.013 * cell.size,
        drawW * 0.0052 * cell.size,
        cell.hot
          ? `rgba(255, 234, 152, ${(0.34 * a).toFixed(3)})`
          : `rgba(255, 158, 44, ${(0.26 * a).toFixed(3)})`,
        `rgba(255, 102, 20, ${(0.16 * a).toFixed(3)})`,
        'rgba(210, 38, 6, 0)',
        flowAngle
      );
    }

    ctx.restore();
  }

  function renderCascades(ctx, geo, tSec) {
    const { drawW, drawH, cascades } = geo;

    for (let i = 0; i < cascades.length; i++) {
      const c = cascades[i];
      const shimmer = 0.84 + 0.16 * Math.sin(tSec * 3.1 + c.phase);

      // Núcleo continuo incandescente de la cascada (3 pases graduados)
      ctx.save();
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(c.spout[0], c.spout[1]);
      ctx.quadraticCurveTo(c.ctrl[0], c.ctrl[1], c.basin[0], c.basin[1]);

      ctx.strokeStyle = `rgba(255, 104, 18, ${(0.21 * shimmer).toFixed(3)})`;
      ctx.lineWidth = drawW * 0.0145;
      ctx.stroke();

      ctx.strokeStyle = `rgba(255, 184, 58, ${(0.31 * shimmer).toFixed(3)})`;
      ctx.lineWidth = drawW * 0.0072;
      ctx.stroke();

      ctx.strokeStyle = `rgba(255, 244, 198, ${(0.36 * shimmer).toFixed(3)})`;
      ctx.lineWidth = drawW * 0.003;
      ctx.stroke();
      ctx.restore();

      // Destello sutil en la boca de salida de la rejilla
      const spoutPulse = 0.78 + 0.22 * Math.sin(tSec * 3.8 + c.phase);
      drawEllipticalGlow(
        ctx,
        c.spout[0],
        c.spout[1],
        drawW * 0.013,
        drawH * 0.014,
        `rgba(255, 232, 158, ${(0.3 * spoutPulse).toFixed(3)})`,
        `rgba(255, 134, 28, ${(0.16 * spoutPulse).toFixed(3)})`,
        'rgba(210, 42, 6, 0)',
        0
      );

      // Cuentas incandescentes de lava cayendo aceleradas por la curva Bezier
      for (let b = 0; b < CASCADE_BEADS.length; b++) {
        const bead = CASCADE_BEADS[b];
        const s = (bead.offset + tSec * bead.speed + c.phase * 0.17) % 1.0;
        const u = s * (0.45 + 0.55 * s);
        const pos = evalQuadBezier(c.spout, c.ctrl, c.basin, u);
        const fade = Math.min(1, s * 6.5) * Math.min(1, (1 - s) * 7.5 + 0.15);
        const a = fade * bead.bright;
        if (a <= 0.02) continue;

        const rx = drawW * (0.0068 + 0.0034 * s) * bead.size;
        const ry = drawW * 0.0032 * bead.size;
        drawEllipticalGlow(
          ctx,
          pos.x,
          pos.y,
          rx,
          ry,
          bead.hot
            ? `rgba(255, 250, 220, ${(0.52 * a).toFixed(3)})`
            : `rgba(255, 196, 78, ${(0.42 * a).toFixed(3)})`,
          `rgba(255, 126, 24, ${(0.24 * a).toFixed(3)})`,
          'rgba(215, 42, 6, 0)',
          pos.angle
        );
      }

      // Resplandor pulsante e impacto en la cuenca inferior
      const splashPulse =
        0.8 +
        0.13 * Math.sin(tSec * 4.4 + c.phase) +
        0.07 * Math.cos(tSec * 7.1 + c.phase * 1.4);

      // Halo amplio de la cuenca
      drawEllipticalGlow(
        ctx,
        c.glow[0],
        c.glow[1],
        drawW * 0.048 * (0.94 + 0.08 * splashPulse),
        drawH * 0.021 * (0.94 + 0.08 * splashPulse),
        `rgba(255, 146, 36, ${(0.29 * splashPulse).toFixed(3)})`,
        `rgba(240, 84, 14, ${(0.14 * splashPulse).toFixed(3)})`,
        'rgba(180, 32, 4, 0)',
        0
      );

      // Núcleo blanco-oro del chapoteo
      drawEllipticalGlow(
        ctx,
        c.basin[0],
        c.basin[1],
        drawW * 0.017 * splashPulse,
        drawH * 0.01 * splashPulse,
        `rgba(255, 248, 212, ${(0.52 * splashPulse).toFixed(3)})`,
        `rgba(255, 174, 52, ${(0.28 * splashPulse).toFixed(3)})`,
        'rgba(220, 56, 10, 0)',
        0
      );

      // Onda concéntrica sutil expandiéndose en la cuenca fundida
      const ripple = (tSec * 0.65 + c.phase * 0.3) % 1.0;
      const rippleA = Math.sin(ripple * Math.PI) * 0.24;
      if (rippleA > 0.01) {
        ctx.save();
        ctx.translate(c.glow[0], c.glow[1]);
        ctx.scale(1, 0.34);
        ctx.beginPath();
        ctx.arc(0, 0, drawW * (0.008 + ripple * 0.028), 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(255, 218, 128, ${rippleA.toFixed(3)})`;
        ctx.lineWidth = Math.max(1, drawW * 0.0014);
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  function renderLavaSparks(ctx, geo, dt, tSec) {
    const { drawW, toPx } = geo;

    // 18 chispas cálidas flotantes desde trincheras y cuencas
    for (let i = 0; i < lavaSparks.length; i++) {
      const s = lavaSparks[i];
      s.age += dt;
      if (s.age >= s.maxLife || s.ny < 0.08) {
        lavaSparks[i] = createLavaSpark(s.slot, false);
        continue;
      }

      const sway = Math.sin(tSec * s.swayFreq + s.phase) * s.swayAmp;
      s.nx += (s.vnx + sway) * dt;
      s.ny += s.vny * dt;

      const lifeT = s.age / s.maxLife;
      const env = Math.min(1, lifeT * 6.0) * Math.pow(1 - lifeT, 1.55);
      const twinkle = 0.72 + 0.28 * Math.sin(tSec * 5.8 + s.phase);
      const a = clamp(env * twinkle * 0.78, 0, 0.82);
      if (a <= 0.015) continue;

      const pt = toPx(s.nx, s.ny);
      const r = Math.max(0.95, drawW * 0.00115 * s.scale);

      ctx.beginPath();
      ctx.fillStyle = s.hot
        ? `rgba(255, 236, 174, ${a.toFixed(3)})`
        : `rgba(255, 154, 46, ${a.toFixed(3)})`;
      ctx.arc(pt[0], pt[1], r, 0, Math.PI * 2);
      ctx.fill();

      ctx.beginPath();
      ctx.fillStyle = `rgba(255, 114, 24, ${(a * 0.34).toFixed(3)})`;
      ctx.arc(pt[0], pt[1], r * 2.8, 0, Math.PI * 2);
      ctx.fill();
    }

    // Micro-chispas delicadas saltando desde ambas cuencas de cascada
    for (let i = 0; i < lavaBasinSparks.length; i++) {
      const sp = lavaBasinSparks[i];
      sp.age += dt;
      if (sp.age >= sp.maxLife) {
        lavaBasinSparks[i] = createBasinSplashSpark(sp.slot, false);
        continue;
      }

      sp.vny += 0.036 * dt;
      sp.nx += sp.vnx * dt;
      sp.ny += sp.vny * dt;

      const lifeT = sp.age / sp.maxLife;
      const a = clamp(Math.min(1, lifeT * 8.0) * (1 - lifeT) * 0.76, 0, 0.8);
      if (a <= 0.015) continue;

      const pt = toPx(sp.nx, sp.ny);
      const r = Math.max(0.8, drawW * 0.0009 * sp.size);

      ctx.beginPath();
      ctx.fillStyle = sp.hot
        ? `rgba(255, 246, 202, ${a.toFixed(3)})`
        : `rgba(255, 168, 52, ${a.toFixed(3)})`;
      ctx.arc(pt[0], pt[1], r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function renderLavaFrame(dt, tSec) {
    if (!templeLavaCanvas || !templeLavaCtx) return;

    // Auto-ajuste si el layout del lienzo cambió sin disparar window resize
    const cw = templeLavaCanvas.clientWidth;
    const ch = templeLavaCanvas.clientHeight;
    if (cw > 0 && ch > 0 && (Math.abs(cw - lavaW) > 2 || Math.abs(ch - lavaH) > 2)) {
      resizeLavaCanvas();
    }
    if (!lavaGeo || lavaW <= 0 || lavaH <= 0) return;

    const ctx = templeLavaCtx;
    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, lavaW, lavaH);
    ctx.globalCompositeOperation = 'lighter';

    // Con la lava de lava.js en marcha, aquí solo quedan las chispas.
    if (!magmaCanvas?.classList.contains('is-live')) {
      renderAmbientBounce(ctx, lavaGeo, tSec);
      renderRearGrate(ctx, lavaGeo, tSec);
      renderFarGrate(ctx, lavaGeo.trenches.leftFar, lavaGeo, tSec, 0.0);
      renderFarGrate(ctx, lavaGeo.trenches.rightFar, lavaGeo, tSec, 2.7);
      renderForegroundRiver(ctx, lavaGeo.trenches.leftFg, lavaGeo, tSec, 0.0);
      renderForegroundRiver(ctx, lavaGeo.trenches.rightFg, lavaGeo, tSec, 3.1);
      renderCascades(ctx, lavaGeo, tSec);
    }
    renderLavaSparks(ctx, lavaGeo, dt, tSec);

    ctx.globalCompositeOperation = 'source-over';
  }

  function createDustParticle(randomPos) {
    const w = dustW || 1280;
    const h = dustH || 720;
    const isEmber = Math.random() < 0.45;
    return {
      isEmber,
      x: Math.random() * w,
      y: randomPos ? Math.random() * h : isEmber ? h + Math.random() * 24 : Math.random() * h * 0.72,
      vx: isEmber ? (Math.random() - 0.5) * 14 : 6 + Math.random() * 10,
      vy: isEmber ? -(11 + Math.random() * 18) : -(1.5 + Math.random() * 5.5),
      radius: isEmber ? 0.9 + Math.random() * 1.5 : 0.8 + Math.random() * 1.5,
      alpha: isEmber ? 0.16 + Math.random() * 0.28 : 0.1 + Math.random() * 0.19,
      phase: Math.random() * Math.PI * 2,
      sway: 6 + Math.random() * 12,
      speed: 0.4 + Math.random() * 0.65,
    };
  }

  function resizeDustCanvas() {
    if (!templeDustCanvas || !templeDustCtx || !templeStageEl) return;
    const w = Math.max(1, Math.round(templeStageEl.clientWidth || window.innerWidth || 1280));
    const h = Math.max(1, Math.round(templeStageEl.clientHeight || window.innerHeight || 720));
    dustW = w;
    dustH = h;
    const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
    templeDustCanvas.width = Math.max(1, Math.floor(w * dpr));
    templeDustCanvas.height = Math.max(1, Math.floor(h * dpr));
    templeDustCanvas.style.width = `${w}px`;
    templeDustCanvas.style.height = `${h}px`;
    templeDustCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function resizeLavaCanvas() {
    if (!templeLavaCanvas || !templeLavaCtx || !templeStageEl) return;
    const backdropEl = templeStageEl.querySelector('.temple-backdrop');
    const fallbackW = Math.round((templeStageEl.clientWidth || window.innerWidth || 1280) * 1.06);
    const fallbackH = Math.round((templeStageEl.clientHeight || window.innerHeight || 720) * 1.06);
    const w = Math.max(
      1,
      Math.round(
        templeLavaCanvas.clientWidth ||
          (backdropEl ? backdropEl.clientWidth : 0) ||
          fallbackW
      )
    );
    const h = Math.max(
      1,
      Math.round(
        templeLavaCanvas.clientHeight ||
          (backdropEl ? backdropEl.clientHeight : 0) ||
          fallbackH
      )
    );
    lavaW = w;
    lavaH = h;
    const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
    templeLavaCanvas.width = Math.max(1, Math.floor(w * dpr));
    templeLavaCanvas.height = Math.max(1, Math.floor(h * dpr));
    templeLavaCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    lavaGeo = buildLavaGeometry(w, h);
  }

  function resizeStageCanvases() {
    resizeLavaCanvas();
    resizeDustCanvas();
  }

  function shouldRunStageLoop() {
    return Boolean(
      templeOpen &&
        !isIntroVisible() &&
        !document.hidden &&
        isDesktopStageFXAllowed() &&
        ((templeDustCanvas && templeDustCtx) || (templeLavaCanvas && templeLavaCtx))
    );
  }

  function stopTempleStageFX(clearSize) {
    if (stageRafId) {
      window.cancelAnimationFrame(stageRafId);
      stageRafId = 0;
    }
    stageLastTime = 0;
    if (stageResizeBound) {
      stageResizeBound = false;
      window.removeEventListener('resize', resizeStageCanvases);
    }
    if (templeDustCtx && dustW > 0 && dustH > 0) {
      templeDustCtx.clearRect(0, 0, dustW, dustH);
    }
    if (templeLavaCtx && lavaW > 0 && lavaH > 0) {
      templeLavaCtx.globalCompositeOperation = 'source-over';
      templeLavaCtx.clearRect(0, 0, lavaW, lavaH);
    }
    if (clearSize) {
      if (templeDustCanvas) {
        templeDustCanvas.width = 0;
        templeDustCanvas.height = 0;
        templeDustCanvas.style.removeProperty('width');
        templeDustCanvas.style.removeProperty('height');
      }
      if (templeLavaCanvas) {
        templeLavaCanvas.width = 0;
        templeLavaCanvas.height = 0;
      }
      dustW = 0;
      dustH = 0;
      lavaW = 0;
      lavaH = 0;
      lavaGeo = null;
    }
  }

  function renderDustFrame(dt, tSec) {
    if (!templeDustCanvas || !templeDustCtx || dustW <= 0 || dustH <= 0) return;

    templeDustCtx.clearRect(0, 0, dustW, dustH);
    const light = isLightPalette();

    for (let i = 0; i < dustParticles.length; i++) {
      const p = dustParticles[i];
      p.x += (p.vx + Math.sin(tSec * p.speed + p.phase) * p.sway * 0.4) * dt;
      p.y += p.vy * dt;

      if (p.y < -16 || p.x < -20 || p.x > dustW + 20) {
        dustParticles[i] = createDustParticle(false);
        continue;
      }

      const pulse = 0.72 + 0.28 * Math.sin(tSec * (p.speed * 1.6) + p.phase);
      const a = clamp(p.alpha * pulse * (light ? 0.65 : 1), 0, 0.55);

      let rgb = '242, 232, 214';
      if (p.isEmber) {
        rgb = light ? '210, 128, 36' : '238, 168, 62';
      }

      templeDustCtx.beginPath();
      templeDustCtx.fillStyle = `rgba(${rgb}, ${a.toFixed(3)})`;
      templeDustCtx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      templeDustCtx.fill();

      if (p.isEmber && p.radius > 1.35) {
        templeDustCtx.beginPath();
        templeDustCtx.fillStyle = `rgba(${rgb}, ${(a * 0.26).toFixed(3)})`;
        templeDustCtx.arc(p.x, p.y, p.radius * 2.5, 0, Math.PI * 2);
        templeDustCtx.fill();
      }
    }
  }

  function renderStageFrame(now) {
    stageRafId = 0;
    if (!shouldRunStageLoop()) {
      stopTempleStageFX(true);
      return;
    }

    if (!stageLastTime) stageLastTime = now;
    const dt = Math.min((now - stageLastTime) / 1000, 0.05);
    stageLastTime = now;
    const tSec = now * 0.001;

    renderLavaFrame(dt, tSec);
    renderDustFrame(dt, tSec);

    stageRafId = window.requestAnimationFrame(renderStageFrame);
  }

  function startTempleStageFXIfAllowed() {
    if (!isDesktopStageFXAllowed()) {
      stopTempleStageFX(true);
      return;
    }
    if (!templeDustCanvas) {
      templeDustCanvas = document.getElementById('temple-dust-canvas');
    }
    if (templeDustCanvas && !templeDustCtx) {
      templeDustCtx = templeDustCanvas.getContext('2d');
    }
    if (!templeLavaCanvas) {
      templeLavaCanvas = document.getElementById('temple-lava-canvas');
    }
    if (templeLavaCanvas && !templeLavaCtx) {
      templeLavaCtx = templeLavaCanvas.getContext('2d');
    }
    if (!shouldRunStageLoop()) {
      stopTempleStageFX(true);
      return;
    }

    resizeStageCanvases();

    if (dustParticles.length !== DUST_COUNT) {
      dustParticles = [];
      for (let i = 0; i < DUST_COUNT; i++) {
        dustParticles.push(createDustParticle(true));
      }
    }
    if (lavaSparks.length !== LAVA_SPARK_COUNT) {
      lavaSparks = [];
      for (let i = 0; i < LAVA_SPARK_COUNT; i++) {
        lavaSparks.push(createLavaSpark(i, true));
      }
    }
    if (lavaBasinSparks.length !== LAVA_BASIN_SPARK_COUNT) {
      lavaBasinSparks = [];
      for (let i = 0; i < LAVA_BASIN_SPARK_COUNT; i++) {
        lavaBasinSparks.push(createBasinSplashSpark(i, true));
      }
    }

    if (!stageResizeBound) {
      stageResizeBound = true;
      window.addEventListener('resize', resizeStageCanvases, { passive: true });
    }
    if (!stageRafId) {
      stageLastTime = 0;
      stageRafId = window.requestAnimationFrame(renderStageFrame);
    }
  }

  // ---------------------------------------------------------------------------
  // 4. Parallax y foco spotlight en escritorio
  // ---------------------------------------------------------------------------
  function getStationCoordsPercent(stationEl) {
    if (!stationEl) return { x: 50, y: 50 };
    const cs = window.getComputedStyle(stationEl);
    const rawX = parseFloat(cs.getPropertyValue('--st-x'));
    const rawY = parseFloat(cs.getPropertyValue('--st-y'));
    if (Number.isFinite(rawX) && Number.isFinite(rawY)) {
      return { x: clamp(rawX, 0, 100), y: clamp(rawY, 0, 100) };
    }
    if (templeStageEl) {
      const sRect = templeStageEl.getBoundingClientRect();
      const bRect = stationEl.getBoundingClientRect();
      if (sRect.width > 0 && sRect.height > 0) {
        const px = ((bRect.left + bRect.width / 2 - sRect.left) / sRect.width) * 100;
        const py = ((bRect.top + bRect.height / 2 - sRect.top) / sRect.height) * 100;
        return { x: clamp(px, 0, 100), y: clamp(py, 0, 100) };
      }
    }
    return { x: 50, y: 50 };
  }

  function applyParallaxVars() {
    parallaxRafId = 0;
    if (!templeStageEl || !templeOpen || isZooming) return;
    templeStageEl.style.setProperty('--tx', pendingTx.toFixed(3));
    templeStageEl.style.setProperty('--ty', pendingTy.toFixed(3));
  }

  function clearStationHoverState() {
    activeHoverStation = null;
    if (templeStageEl) {
      templeStageEl.classList.remove('has-spotlight', 'has-station-focus');
      const hovered = templeStageEl.querySelectorAll('.temple-station.is-hovered');
      for (let i = 0; i < hovered.length; i++) {
        hovered[i].classList.remove('is-hovered');
      }
    }
  }

  function resetParallaxAndSpotlight() {
    if (parallaxRafId) {
      window.cancelAnimationFrame(parallaxRafId);
      parallaxRafId = 0;
    }
    pendingTx = 0;
    pendingTy = 0;
    if (templeStageEl) {
      templeStageEl.style.setProperty('--tx', '0');
      templeStageEl.style.setProperty('--ty', '0');
    }
    clearStationHoverState();
  }

  function setSpotlightFromStation(stationEl) {
    if (!templeStageEl || !isDesktopStageFXAllowed() || !templeOpen || !stationEl) return;
    const isNewStation = activeHoverStation !== stationEl;
    if (isNewStation) {
      const prev = templeStageEl.querySelectorAll('.temple-station.is-hovered');
      for (let i = 0; i < prev.length; i++) {
        prev[i].classList.remove('is-hovered');
      }
      stationEl.classList.add('is-hovered');
      activeHoverStation = stationEl;
      if (window.ForjaFX && typeof window.ForjaFX.playStationHover === 'function') {
        window.ForjaFX.playStationHover();
      }
    }
    const coords = getStationCoordsPercent(stationEl);
    templeStageEl.style.setProperty('--spot-x', `${coords.x.toFixed(1)}%`);
    templeStageEl.style.setProperty('--spot-y', `${coords.y.toFixed(1)}%`);
    templeStageEl.classList.add('has-spotlight', 'has-station-focus');
  }

  function clearSpotlight() {
    clearStationHoverState();
  }

  function onStagePointerMove(e) {
    if (!templeOpen || isZooming || !isDesktopStageFXAllowed() || e.pointerType === 'touch') {
      return;
    }
    if (!templeStageEl) return;
    const rect = templeStageEl.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const nx = clamp(((e.clientX - rect.left) / rect.width - 0.5) * 2, -1, 1);
    const ny = clamp(((e.clientY - rect.top) / rect.height - 0.5) * 2, -1, 1);
    pendingTx = nx;
    pendingTy = ny;

    if (!parallaxRafId) {
      parallaxRafId = window.requestAnimationFrame(applyParallaxVars);
    }
  }

  function onStagePointerLeave() {
    pendingTx = 0;
    pendingTy = 0;
    if (templeStageEl && !isZooming) {
      templeStageEl.style.setProperty('--tx', '0');
      templeStageEl.style.setProperty('--ty', '0');
    }
    clearSpotlight();
  }

  function onStagePointerOver(e) {
    if (!templeOpen || !isDesktopStageFXAllowed()) return;
    const target = e.target;
    if (!target || typeof target.closest !== 'function') return;
    const stationEl = target.closest('[data-station]');
    if (stationEl && templeStageEl && templeStageEl.contains(stationEl)) {
      setSpotlightFromStation(stationEl);
    }
  }

  function onStagePointerOut(e) {
    if (!templeOpen || !isDesktopStageFXAllowed()) return;
    const related = e.relatedTarget;
    if (
      related &&
      typeof related.closest === 'function' &&
      templeStageEl &&
      templeStageEl.contains(related) &&
      related.closest('[data-station]')
    ) {
      return;
    }
    clearSpotlight();
  }

  function onStageFocusIn(e) {
    if (!templeOpen || !isDesktopStageFXAllowed()) return;
    const target = e.target;
    if (!target || typeof target.closest !== 'function') return;
    const stationEl = target.closest('[data-station]');
    if (stationEl) setSpotlightFromStation(stationEl);
  }

  function onStageFocusOut(e) {
    const related = e.relatedTarget;
    if (
      related &&
      typeof related.closest === 'function' &&
      templeStageEl &&
      templeStageEl.contains(related) &&
      related.closest('[data-station]')
    ) {
      return;
    }
    clearSpotlight();
  }

  function bindStageParallax() {
    if (parallaxBound || !templeStageEl || !isDesktopStageFXAllowed()) return;
    parallaxBound = true;
    templeStageEl.addEventListener('pointermove', onStagePointerMove, { passive: true });
    templeStageEl.addEventListener('pointerleave', onStagePointerLeave);
    templeStageEl.addEventListener('pointerover', onStagePointerOver);
    templeStageEl.addEventListener('pointerout', onStagePointerOut);
    templeStageEl.addEventListener('focusin', onStageFocusIn);
    templeStageEl.addEventListener('focusout', onStageFocusOut);
  }

  function unbindStageParallax() {
    if (!parallaxBound) {
      resetParallaxAndSpotlight();
      return;
    }
    parallaxBound = false;
    if (templeStageEl) {
      templeStageEl.removeEventListener('pointermove', onStagePointerMove);
      templeStageEl.removeEventListener('pointerleave', onStagePointerLeave);
      templeStageEl.removeEventListener('pointerover', onStagePointerOver);
      templeStageEl.removeEventListener('pointerout', onStagePointerOut);
      templeStageEl.removeEventListener('focusin', onStageFocusIn);
      templeStageEl.removeEventListener('focusout', onStageFocusOut);
    }
    resetParallaxAndSpotlight();
  }

  // ---------------------------------------------------------------------------
  // 5. Telemetría solo lectura (refreshTempleBadges)
  // ---------------------------------------------------------------------------
  function setBadgeText(key, text) {
    const els = document.querySelectorAll(`[data-temple-badge="${key}"]`);
    for (let i = 0; i < els.length; i++) {
      els[i].textContent = text;
    }
  }

  function refreshTempleBadges() {
    badgesDirty = false;
    const state = readStoredState();
    const sessions = state && Array.isArray(state.sessions) ? state.sessions : [];
    const splits = state && Array.isArray(state.splits) ? state.splits : [];

    const headerWeekEl = document.getElementById('header-week-badge');
    const rankBadgeEl = document.getElementById('rank-badge');
    const rankTitleEl = document.getElementById('rank-title');
    const activeSplitCodeEl = document.querySelector('.split-btn.is-active .split-code');

    const activeSplitLabel =
      (activeSplitCodeEl && activeSplitCodeEl.textContent
        ? activeSplitCodeEl.textContent.trim()
        : '') ||
      (splits[0] && typeof splits[0].label === 'string' && splits[0].label.trim()) ||
      'Día A';

    const todayISO = toLocalISO(new Date());
    const start7ISO = shiftLocalISO(todayISO, -6);

    let todaySets = 0;
    let weekSets = 0;
    let weekSessions = 0;

    for (let i = 0; i < sessions.length; i++) {
      const s = sessions[i];
      if (!s || typeof s !== 'object' || typeof s.date !== 'string') continue;
      const sets = countExerciseSets(s.exercises);
      if (s.date === todayISO) {
        todaySets += sets;
      }
      if (s.date >= start7ISO && s.date <= todayISO) {
        weekSets += sets;
        if (sets > 0) weekSessions += 1;
      }
    }

    const headerWeekText =
      headerWeekEl && headerWeekEl.textContent ? headerWeekEl.textContent.trim() : '';
    const semanaLabel =
      headerWeekText || `${weekSets} ${weekSets === 1 ? 'serie' : 'series'}`;

    const hoyLabel =
      todaySets > 0
        ? `${activeSplitLabel} · ${todaySets} series hoy`
        : activeSplitLabel;

    const quickLabel = 'Apunta series sueltas';

    const totalSessions = sessions.length;
    const rankText =
      rankBadgeEl && rankBadgeEl.textContent ? rankBadgeEl.textContent.trim() : '';
    const rankTitle =
      rankTitleEl && rankTitleEl.textContent ? rankTitleEl.textContent.trim() : '';

    let historialLabel = `${totalSessions} ${totalSessions === 1 ? 'sesión' : 'sesiones'}`;
    if (totalSessions === 0 && rankText) {
      historialLabel = `Rango ${rankText}`;
    }

    const splitCount = splits.length > 0 ? splits.length : 3;
    const ajustesLabel = `${splitCount} ${splitCount === 1 ? 'rutina' : 'rutinas'}`;

    setBadgeText('hoy', hoyLabel);
    setBadgeText('quick', quickLabel);
    setBadgeText('semana', semanaLabel);
    setBadgeText('historial', historialLabel);
    setBadgeText('ajustes', ajustesLabel);

    const summaryEl = document.getElementById('temple-live-summary');
    if (summaryEl) {
      const parts = [];
      if (rankText) {
        parts.push(rankTitle ? `Rango ${rankText} · ${rankTitle}` : `Rango ${rankText}`);
      }
      parts.push(semanaLabel);
      if (weekSessions > 0) {
        parts.push(`${weekSessions} ${weekSessions === 1 ? 'sesión' : 'sesiones'}`);
      }
      parts.push(activeSplitLabel);
      summaryEl.textContent = parts.join(' · ');
    }
  }

  function scheduleTempleBadgeRefresh() {
    badgesDirty = true;
    if (isIntroEntering()) return;
    if (badgeRefreshRaf) return;
    badgeRefreshRaf = window.requestAnimationFrame(() => {
      badgeRefreshRaf = 0;
      if (isIntroEntering()) return;
      if (badgesDirty) {
        refreshTempleBadges();
      }
    });
  }

  // ---------------------------------------------------------------------------
  // 6. Apertura / cierre de Vista Templo
  // ---------------------------------------------------------------------------
  function clearZoomTimers() {
    if (zoomTimer) {
      clearTimeout(zoomTimer);
      zoomTimer = 0;
    }
    if (zoomWatchdogTimer) {
      clearTimeout(zoomWatchdogTimer);
      zoomWatchdogTimer = 0;
    }
  }

  function syncToggleButton() {
    if (!templeToggleEl) {
      templeToggleEl = document.getElementById('btn-temple-toggle');
    }
    if (!templeToggleEl) return;
    templeToggleEl.setAttribute('aria-pressed', templeOpen ? 'true' : 'false');
    templeToggleEl.classList.toggle('is-active', templeOpen);
  }

  function openTemple(options) {
    if (!templeHubEl) templeHubEl = document.getElementById('temple-hub');
    if (!templeStageEl) {
      templeStageEl = templeHubEl ? templeHubEl.querySelector('.temple-stage') : null;
    }
    if (!templeHubEl) return;

    const opts = options || {};
    const force = Boolean(opts.force);
    if (!force && isBlockedByAuthOrDialog()) return;

    const alreadyMounted = Boolean(
      templeOpen &&
        !templeHubEl.hidden &&
        document.body &&
        document.body.classList.contains('is-temple-open')
    );

    // Camino rápido idempotente: cero trabajo redundante ni JSON.parse en el tap
    if (opts.ensureMountedOnly && alreadyMounted) {
      if (opts.pauseStageFX && stageRafId) {
        stopTempleStageFX(false);
      }
      return;
    }

    if (!alreadyMounted) {
      clearZoomTimers();
      isZooming = false;
      if (templeStageEl) {
        templeStageEl.classList.remove('is-zooming');
      }

      templeOpen = true;
      document.body.classList.add('is-temple-open');
      templeHubEl.removeAttribute('hidden');
      syncToggleButton();
    }

    if (opts.deferBadges) {
      scheduleTempleBadgeRefresh();
    } else if (!opts.skipBadges && (badgesDirty || !alreadyMounted)) {
      refreshTempleBadges();
    }

    const pauseStageFX = Boolean(opts.pauseStageFX);
    if (isDesktopStageFXAllowed()) {
      bindStageParallax();
      if (!pauseStageFX && !isIntroVisible()) {
        startTempleStageFXIfAllowed();
      } else if (stageRafId) {
        stopTempleStageFX(true);
      }
    } else {
      unbindStageParallax();
      if (stageRafId || dustW > 0 || lavaW > 0) {
        stopTempleStageFX(true);
      }
    }

    const skipFocus = Boolean(opts.skipFocus);
    if (!skipFocus && opts.focusFirst && !isIntroVisible()) {
      const firstStation = templeHubEl.querySelector('[data-station="hoy"]');
      if (firstStation && typeof firstStation.focus === 'function') {
        try {
          firstStation.focus({ preventScroll: true });
        } catch {
          // ignore
        }
      }
    }
  }

  function closeTemple(options) {
    clearZoomTimers();
    isZooming = false;
    if (templeStageEl) {
      templeStageEl.classList.remove('is-zooming');
    }

    unbindStageParallax();
    stopTempleStageFX(true);

    const wasOpen = templeOpen;
    templeOpen = false;
    document.body.classList.remove('is-temple-open');
    if (templeHubEl) {
      templeHubEl.setAttribute('hidden', '');
    }
    syncToggleButton();

    if (wasOpen && options && options.restoreFocus) {
      if (!templeToggleEl) templeToggleEl = document.getElementById('btn-temple-toggle');
      if (templeToggleEl && typeof templeToggleEl.focus === 'function') {
        try {
          templeToggleEl.focus({ preventScroll: true });
        } catch {
          // ignore
        }
      }
    }
  }

  // ---------------------------------------------------------------------------
  // 7. Navegación a estaciones del Templo
  // ---------------------------------------------------------------------------
  function activateStationTarget(station) {
    if (!VALID_STATIONS.has(station)) return;
    if (station === 'hoy') {
      const hoyTab = document.querySelector('.tab-btn[data-tab="hoy"]');
      if (hoyTab) hoyTab.click();
      const exModeBtn = document.querySelector('.log-mode-btn[data-log-mode="exercises"]');
      if (exModeBtn) exModeBtn.click();
      return;
    }

    if (station === 'quick') {
      const hoyTab = document.querySelector('.tab-btn[data-tab="hoy"]');
      if (hoyTab) hoyTab.click();
      const quickModeBtn = document.querySelector('.log-mode-btn[data-log-mode="quick"]');
      if (quickModeBtn) quickModeBtn.click();
      window.requestAnimationFrame(() => {
        const panel = document.getElementById('quick-sets-panel');
        if (panel && typeof panel.scrollIntoView === 'function') {
          try {
            panel.scrollIntoView({
              behavior: reducedMotionMQ.matches ? 'auto' : 'smooth',
              block: 'start',
            });
          } catch {
            panel.scrollIntoView();
          }
        }
      });
      return;
    }

    const targetTab = document.querySelector(`.tab-btn[data-tab="${station}"]`);
    if (targetTab) targetTab.click();
  }

  function triggerStationNavigation(station, stationEl) {
    if (!VALID_STATIONS.has(station) || isZooming) return;

    if (window.ForjaFX && typeof window.ForjaFX.playStationClick === 'function') {
      window.ForjaFX.playStationClick();
    }

    if (isDesktopStageFXAllowed() && templeStageEl) {
      isZooming = true;
      const coords = getStationCoordsPercent(stationEl);
      templeStageEl.style.setProperty('--zoom-x', `${coords.x.toFixed(1)}%`);
      templeStageEl.style.setProperty('--zoom-y', `${coords.y.toFixed(1)}%`);
      void templeStageEl.offsetWidth;
      templeStageEl.classList.add('is-zooming');

      let completed = false;
      const finish = () => {
        if (completed) return;
        completed = true;
        closeTemple();
        activateStationTarget(station);
      };

      clearZoomTimers();
      zoomTimer = window.setTimeout(finish, STATION_ZOOM_MS);
      zoomWatchdogTimer = window.setTimeout(finish, STATION_ZOOM_WATCHDOG_MS);
      return;
    }

    closeTemple();
    activateStationTarget(station);
  }

  // ---------------------------------------------------------------------------
  // 8. Listeners globales y sincronización dual
  // ---------------------------------------------------------------------------
  function onDocumentClick(e) {
    const target = e.target;
    if (!target || typeof target.closest !== 'function') return;

    // Nuevo botón fijo en .tab-nav para volver en 1 clic desde cualquier pestaña
    if (target.closest('#tab-btn-temple')) {
      if (isBlockedByAuthOrDialog()) return;
      if (window.ForjaFX && typeof window.ForjaFX.playStationClick === 'function') {
        window.ForjaFX.playStationClick();
      }
      openTemple({ focusFirst: true });
      return;
    }

    // Toggle principal del Templo en cabecera
    if (target.closest('#btn-temple-toggle')) {
      if (isBlockedByAuthOrDialog()) return;
      if (templeOpen) {
        closeTemple({ restoreFocus: true });
      } else {
        openTemple({ focusFirst: true });
      }
      return;
    }

    // Ir directo a Hoy desde el dock del Templo
    if (target.closest('#btn-temple-enter-hoy')) {
      if (window.ForjaFX && typeof window.ForjaFX.playStationClick === 'function') {
        window.ForjaFX.playStationClick();
      }
      closeTemple();
      activateStationTarget('hoy');
      return;
    }

    // Repetir intro de la puerta manteniendo Templo detrás (0 flash)
    if (target.closest('#btn-temple-replay-door')) {
      if (!isBlockedByAuthOrDialog()) {
        openTemple({ silent: true, skipFocus: true, pauseStageFX: true });
      }
      if (window.ForjaFX && typeof window.ForjaFX.replayIntro === 'function') {
        window.ForjaFX.replayIntro();
      }
      return;
    }

    // Clic en estación del Templo
    const stationEl = target.closest('[data-station]');
    if (stationEl && templeHubEl && templeHubEl.contains(stationEl)) {
      const station = stationEl.getAttribute('data-station') || '';
      triggerStationNavigation(station, stationEl);
      return;
    }

    // Sincronización dual: cualquier pestaña .tab-btn[data-tab] marca elección y cierra Templo
    if (target.closest('.tab-btn[data-tab]')) {
      if (templeOpen) {
        closeTemple();
      }
    }
  }

  function onDocumentKeyDown(e) {
    if (!templeOpen) return;
    if (e.key !== 'Escape') return;
    if (document.querySelector('dialog[open]')) return;
    if (isIntroVisible()) return;

    e.preventDefault();
    closeTemple({ restoreFocus: true });
  }

  function onVisibilityChange() {
    if (document.hidden) {
      stopTempleStageFX(true);
    } else if (templeOpen) {
      startTempleStageFXIfAllowed();
    }
  }

  function handleEnvChange() {
    if (isDesktopStageFXAllowed() && templeOpen) {
      bindStageParallax();
      startTempleStageFXIfAllowed();
    } else {
      unbindStageParallax();
      stopTempleStageFX(true);
    }
  }

  function init() {
    templeHubEl = document.getElementById('temple-hub');
    templeStageEl = templeHubEl ? templeHubEl.querySelector('.temple-stage') : null;
    templeToggleEl = document.getElementById('btn-temple-toggle');
    templeDustCanvas = document.getElementById('temple-dust-canvas');
    templeLavaCanvas = document.getElementById('temple-lava-canvas');

    syncToggleButton();

    // Solo pre-montar #temple-hub detrás de #forge-intro cuando la puerta está abierta
    // (1.ª visita o repetición); en visitas directas a Hoy, dejar Hoy visible sin montar Templo encima.
    if (!isBlockedByAuthOrDialog() && isIntroVisible()) {
      openTemple({
        silent: true,
        skipFocus: true,
        pauseStageFX: true,
        ensureMountedOnly: true,
        deferBadges: true,
      });
    } else {
      scheduleTempleBadgeRefresh();
    }

    // Regla de aterrizaje v22: Templo pre-montado detrás de #forge-intro fuera del tap (idempotente)
    window.addEventListener('forja:intro-preparing', (ev) => {
      if (isBlockedByAuthOrDialog()) return;
      const phase = ev && ev.detail ? ev.detail.phase : '';
      if (phase === 'entering' || phase === 'skipping') {
        openTemple({
          silent: true,
          skipFocus: true,
          pauseStageFX: true,
          ensureMountedOnly: true,
          skipBadges: true,
        });
        return;
      }
      openTemple({
        silent: true,
        skipFocus: true,
        pauseStageFX: true,
        ensureMountedOnly: true,
        deferBadges: true,
      });
    });
    window.addEventListener('forja:intro-entered', () => {
      if (isBlockedByAuthOrDialog()) return;
      openTemple({ focusFirst: true, deferBadges: true });
    });
    window.addEventListener('forja:workout-resumed', () => closeTemple());
    window.addEventListener('forja:intro-skipped', () => {
      if (isBlockedByAuthOrDialog()) return;
      openTemple({ focusFirst: true, deferBadges: true });
    });

    // Telemetría reactiva (solo lectura; evita trabajo síncrono durante apertura de puerta)
    window.addEventListener('forja:state-saved', () => {
      if (templeOpen && !isIntroEntering()) {
        refreshTempleBadges();
      } else {
        badgesDirty = true; // se recalculan al abrir el Templo
      }
    });
    window.addEventListener('forja:cloud-loaded', scheduleTempleBadgeRefresh);
    window.addEventListener('forja:auth-unlocked', () => {
      if (!isBlockedByAuthOrDialog() && isIntroVisible()) {
        openTemple({
          silent: true,
          skipFocus: true,
          pauseStageFX: true,
          ensureMountedOnly: true,
          deferBadges: true,
        });
      } else {
        scheduleTempleBadgeRefresh();
      }
    });

    // Interacción global
    document.addEventListener('click', onDocumentClick);
    document.addEventListener('keydown', onDocumentKeyDown);
    document.addEventListener('visibilitychange', onVisibilityChange);

    // Seguridad ante auth-locked repentino
    if (typeof MutationObserver === 'function' && document.body) {
      bodyAuthObserver = new MutationObserver(() => {
        if (templeOpen && document.body.classList.contains('auth-locked')) {
          closeTemple();
        }
      });
      bodyAuthObserver.observe(document.body, {
        attributes: true,
        attributeFilter: ['class'],
      });
    }

    listenMediaQuery(finePointerMQ, handleEnvChange);
    listenMediaQuery(reducedMotionMQ, handleEnvChange);
    listenMediaQuery(desktopLayoutMQ, handleEnvChange);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})();
