(() => {
  'use strict';

  /* ==========================================================================
     FORJA MESETA v10 — temple.js (Aislado, cero mutaciones de datos)
     - Controlador de Vista Templo (#temple-hub) 2.5D y sincronización dual.
     - Solo lectura; sin escrituras de almacenamiento, sin llamadas de red,
       sin inserción HTML cruda ni ejecución dinámica.
     ========================================================================== */

  const DATA_STORAGE_KEY = 'libreta_meseta_v1';
  const STATION_ZOOM_MS = 260;
  const STATION_ZOOM_WATCHDOG_MS = 520;
  const DUST_COUNT = 22;
  const MAX_DPR = 1.5;

  const VALID_STATIONS = new Set(['hoy', 'quick', 'semana', 'historial', 'ajustes']);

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

  let templeOpen = false;
  let isZooming = false;
  let zoomTimer = 0;
  let zoomWatchdogTimer = 0;

  // Parallax & spotlight rAF throttle
  let parallaxBound = false;
  let parallaxRafId = 0;
  let pendingTx = 0;
  let pendingTy = 0;

  // Dust canvas loop
  let dustRafId = 0;
  let dustLastTime = 0;
  let dustW = 0;
  let dustH = 0;
  let dustResizeBound = false;
  let dustParticles = [];

  // Observers
  let bodyAuthObserver = null;

  // ---------------------------------------------------------------------------
  // 3. Canvas de polvo/brasas sutil en escritorio (#temple-dust-canvas)
  // ---------------------------------------------------------------------------
  function createDustParticle(randomPos) {
    const w = dustW || 1280;
    const h = dustH || 720;
    const isEmber = Math.random() < 0.3;
    return {
      isEmber,
      x: Math.random() * w,
      y: randomPos ? Math.random() * h : h + Math.random() * 24,
      vx: (Math.random() - 0.5) * (isEmber ? 14 : 8),
      vy: isEmber ? -(10 + Math.random() * 18) : -(4 + Math.random() * 9),
      radius: isEmber ? 0.9 + Math.random() * 1.4 : 0.7 + Math.random() * 1.2,
      alpha: isEmber ? 0.14 + Math.random() * 0.24 : 0.08 + Math.random() * 0.15,
      phase: Math.random() * Math.PI * 2,
      sway: 6 + Math.random() * 10,
      speed: 0.4 + Math.random() * 0.6,
    };
  }

  function resizeDustCanvas() {
    if (!templeDustCanvas || !templeDustCtx || !templeStageEl) return;
    const rect = templeStageEl.getBoundingClientRect();
    const w = Math.max(1, Math.round(rect.width || window.innerWidth || 1280));
    const h = Math.max(1, Math.round(rect.height || window.innerHeight || 720));
    dustW = w;
    dustH = h;
    const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
    templeDustCanvas.width = Math.max(1, Math.floor(w * dpr));
    templeDustCanvas.height = Math.max(1, Math.floor(h * dpr));
    templeDustCanvas.style.width = `${w}px`;
    templeDustCanvas.style.height = `${h}px`;
    templeDustCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function shouldRunDustLoop() {
    return Boolean(
      templeOpen &&
        !document.hidden &&
        isDesktopStageFXAllowed() &&
        templeDustCanvas &&
        templeDustCtx
    );
  }

  function stopTempleDust(clearSize) {
    if (dustRafId) {
      window.cancelAnimationFrame(dustRafId);
      dustRafId = 0;
    }
    dustLastTime = 0;
    if (dustResizeBound) {
      dustResizeBound = false;
      window.removeEventListener('resize', resizeDustCanvas);
    }
    if (templeDustCtx && dustW > 0 && dustH > 0) {
      templeDustCtx.clearRect(0, 0, dustW, dustH);
    }
    if (clearSize && templeDustCanvas) {
      templeDustCanvas.width = 0;
      templeDustCanvas.height = 0;
      templeDustCanvas.style.removeProperty('width');
      templeDustCanvas.style.removeProperty('height');
      dustW = 0;
      dustH = 0;
    }
  }

  function renderDustFrame(now) {
    dustRafId = 0;
    if (!shouldRunDustLoop()) {
      dustLastTime = 0;
      return;
    }

    if (!dustLastTime) dustLastTime = now;
    const dt = Math.min((now - dustLastTime) / 1000, 0.05);
    dustLastTime = now;

    templeDustCtx.clearRect(0, 0, dustW, dustH);
    const tSec = now * 0.001;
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

    dustRafId = window.requestAnimationFrame(renderDustFrame);
  }

  function startTempleDustIfAllowed() {
    if (!isDesktopStageFXAllowed()) {
      stopTempleDust(true);
      return;
    }
    if (!templeDustCanvas) {
      templeDustCanvas = document.getElementById('temple-dust-canvas');
    }
    if (!templeDustCanvas) return;
    templeDustCtx = templeDustCanvas.getContext('2d');
    if (!shouldRunDustLoop()) return;

    resizeDustCanvas();
    if (dustParticles.length !== DUST_COUNT) {
      dustParticles = [];
      for (let i = 0; i < DUST_COUNT; i++) {
        dustParticles.push(createDustParticle(true));
      }
    }
    if (!dustResizeBound) {
      dustResizeBound = true;
      window.addEventListener('resize', resizeDustCanvas, { passive: true });
    }
    if (!dustRafId) {
      dustLastTime = 0;
      dustRafId = window.requestAnimationFrame(renderDustFrame);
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
      templeStageEl.classList.remove('has-spotlight');
    }
  }

  function setSpotlightFromStation(stationEl) {
    if (!templeStageEl || !isDesktopStageFXAllowed() || !templeOpen) return;
    const coords = getStationCoordsPercent(stationEl);
    templeStageEl.style.setProperty('--spot-x', `${coords.x.toFixed(1)}%`);
    templeStageEl.style.setProperty('--spot-y', `${coords.y.toFixed(1)}%`);
    templeStageEl.classList.add('has-spotlight');
  }

  function clearSpotlight() {
    if (!templeStageEl) return;
    templeStageEl.classList.remove('has-spotlight');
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
        ? `${activeSplitLabel} · ${todaySets}s`
        : activeSplitLabel;

    const quickLabel = todaySets > 0 ? `Exprés · ${todaySets}s` : 'Exprés · 0s';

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
      parts.push(/\b7d\b/i.test(semanaLabel) ? semanaLabel : `${semanaLabel} (7d)`);
      if (weekSessions > 0) {
        parts.push(`${weekSessions} ${weekSessions === 1 ? 'sesión' : 'sesiones'}`);
      }
      parts.push(activeSplitLabel);
      summaryEl.textContent = parts.join(' · ');
    }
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

    const force = Boolean(options && options.force);
    if (!force && isBlockedByAuthOrDialog()) return;

    clearZoomTimers();
    isZooming = false;
    if (templeStageEl) {
      templeStageEl.classList.remove('is-zooming');
    }

    templeOpen = true;
    document.body.classList.add('is-temple-open');
    templeHubEl.removeAttribute('hidden');
    syncToggleButton();
    refreshTempleBadges();

    if (isDesktopStageFXAllowed()) {
      bindStageParallax();
      startTempleDustIfAllowed();
    } else {
      unbindStageParallax();
      stopTempleDust(true);
    }

    if (options && options.focusFirst) {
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
    stopTempleDust(true);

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

    // Toggle principal del Templo en cabecera
    if (target.closest('#btn-temple-toggle')) {
      if (isBlockedByAuthOrDialog()) return;
      if (templeOpen) {
        closeTemple({ restoreFocus: true });
      } else {
        openTemple({ focusFirst: false });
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

    // Repetir intro de la puerta desde el dock del Templo
    if (target.closest('#btn-temple-replay-door')) {
      closeTemple();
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

    // Sincronización dual: cualquier pestaña .tab-btn cierra el Templo de inmediato
    if (templeOpen && target.closest('.tab-btn[data-tab]')) {
      closeTemple();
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
      stopTempleDust(false);
    } else if (templeOpen) {
      startTempleDustIfAllowed();
    }
  }

  function handleEnvChange() {
    if (isDesktopStageFXAllowed() && templeOpen) {
      bindStageParallax();
      startTempleDustIfAllowed();
    } else {
      unbindStageParallax();
      stopTempleDust(true);
    }
  }

  function init() {
    templeHubEl = document.getElementById('temple-hub');
    templeStageEl = templeHubEl ? templeHubEl.querySelector('.temple-stage') : null;
    templeToggleEl = document.getElementById('btn-temple-toggle');
    templeDustCanvas = document.getElementById('temple-dust-canvas');

    syncToggleButton();
    refreshTempleBadges();

    // Regla de aterrizaje desde intro de la puerta
    window.addEventListener('forja:intro-entered', () => {
      if (isBlockedByAuthOrDialog()) return;
      openTemple({ focusFirst: true });
    });
    window.addEventListener('forja:intro-skipped', () => {
      closeTemple();
    });

    // Telemetría reactiva (solo lectura; difiere 1 frame tras cambios de nube/auth)
    const scheduleBadgeRefresh = () => {
      window.requestAnimationFrame(refreshTempleBadges);
    };
    window.addEventListener('forja:state-saved', refreshTempleBadges);
    window.addEventListener('forja:cloud-loaded', scheduleBadgeRefresh);
    window.addEventListener('forja:auth-unlocked', scheduleBadgeRefresh);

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
