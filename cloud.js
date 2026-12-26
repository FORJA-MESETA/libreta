(() => {
  'use strict';

  const SUPABASE_URL = 'https://oueulhtanrkdhhldiusj.supabase.co';
  const SUPABASE_KEY = 'sb_publishable_48JxIBSFE1uVYABTSMDZSg_t16BOdAD';
  const STORAGE_KEY = 'libreta_meseta_v1';
  const SYNC_META_KEY = 'forja_sync_meta';
  const REMEMBER_KEY = 'forja_remember_me';
  const TABLE_NAME = 'user_notebooks';
  const SYNC_DEBOUNCE_MS = 1200;
  const CONFLICT_DIFF_MS = 60 * 1000;
  const REQUIRE_AUTH = true;

  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => Array.from(document.querySelectorAll(sel));

  let els = {};

  function bindEls() {
    els = {
      openBtn: $('#auth-open-btn'),
      btnLabel: $('#auth-btn-label'),
      syncDot: $('#sync-dot'),
      dialog: $('#auth-dialog'),
      closeBtn: $('#auth-close-btn'),
      loggedOutView: $('#auth-logged-out'),
      loggedInView: $('#auth-logged-in'),
      modeTabsWrap: $('#auth-mode-tabs'),
      modeTabs: $$('[data-auth-mode]'),
      form: $('#auth-form'),
      nameWrap: $('#auth-name-wrap'),
      nameInput: $('#auth-name'),
      emailInput: $('#auth-email'),
      passwordInput: $('#auth-password'),
      rememberInput: $('#auth-remember'),
      message: $('#auth-message'),
      submitBtn: $('#auth-submit-btn'),
      btnForgotPassword: $('#btn-forgot-password'),
      recoveryWrap: $('#auth-recovery-wrap'),
      newPasswordInput: $('#auth-new-password'),
      btnSaveNewPassword: $('#btn-save-new-password'),
      userLabel: $('#auth-user-label'),
      syncStatus: $('#auth-sync-status'),
      editNameInput: $('#auth-edit-name'),
      btnSaveDisplayName: $('#btn-save-display-name'),
      clearOnLogoutInput: $('#auth-clear-on-logout'),
      btnSyncNow: $('#btn-sync-now'),
      btnPullCloud: $('#btn-pull-cloud'),
      btnLogout: $('#btn-logout'),
      btnDeleteAccount: $('#btn-delete-account'),
      conflictDialog: $('#sync-conflict-dialog'),
      conflictSummary: $('#conflict-summary'),
      btnConflictLocal: $('#btn-conflict-local'),
      btnConflictCloud: $('#btn-conflict-cloud'),
      btnConflictExport: $('#btn-conflict-export'),
    };
  }

  let sb = null;
  let currentUser = null;
  let authMode = 'login';
  let syncTimer = null;
  let isPulling = false;
  let isSyncing = false;
  let syncQueued = false;
  let isRecoveryMode = false;
  let lastDotState = 'offline';
  let lastStatusText = '';

  // ---------------------------------------------------------------------------
  // Storage & Sync Metadata
  // ---------------------------------------------------------------------------
  function defaultSyncMeta() {
    return {
      lastSyncedAt: null,
      dirty: false,
      pendingCount: 0,
      ownerUserId: null,
    };
  }

  function readSyncMeta() {
    try {
      const raw = localStorage.getItem(SYNC_META_KEY);
      if (!raw) return defaultSyncMeta();
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return defaultSyncMeta();
      return {
        lastSyncedAt: typeof parsed.lastSyncedAt === 'string' ? parsed.lastSyncedAt : null,
        dirty: Boolean(parsed.dirty),
        pendingCount: Math.max(0, parseInt(parsed.pendingCount, 10) || 0),
        ownerUserId: typeof parsed.ownerUserId === 'string' ? parsed.ownerUserId : null,
        ...(typeof parsed.lastLocalEditAt === 'string' ? { lastLocalEditAt: parsed.lastLocalEditAt } : {}),
      };
    } catch {
      return defaultSyncMeta();
    }
  }

  function writeSyncMeta(meta) {
    try {
      const clean = {
        lastSyncedAt: typeof meta.lastSyncedAt === 'string' ? meta.lastSyncedAt : null,
        dirty: Boolean(meta.dirty),
        pendingCount: Math.max(0, parseInt(meta.pendingCount, 10) || 0),
        ownerUserId: typeof meta.ownerUserId === 'string' ? meta.ownerUserId : null,
      };
      if (typeof meta.lastLocalEditAt === 'string') {
        clean.lastLocalEditAt = meta.lastLocalEditAt;
      }
      localStorage.setItem(SYNC_META_KEY, JSON.stringify(clean));
      return clean;
    } catch {
      return meta;
    }
  }

  function readLocalState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : null;
    } catch {
      return null;
    }
  }

  function writeLocalStateAndNotify(nextState) {
    const prevPulling = isPulling;
    isPulling = true;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(nextState));
      window.dispatchEvent(new CustomEvent('forja:cloud-loaded'));
      return true;
    } catch {
      return false;
    } finally {
      isPulling = prevPulling;
    }
  }

  function clearLocalNotebookAndMeta() {
    try {
      localStorage.removeItem(STORAGE_KEY);
      localStorage.removeItem(SYNC_META_KEY);
    } catch {
      // ignore
    }
    const prevPulling = isPulling;
    isPulling = true;
    try {
      window.dispatchEvent(new CustomEvent('forja:cloud-loaded'));
    } finally {
      isPulling = prevPulling;
    }
  }

  function isNonEmptyNotebookState(obj) {
    return Boolean(obj && typeof obj === 'object' && Object.keys(obj).length > 0);
  }

  function hasUserContent(obj) {
    if (!obj || typeof obj !== 'object') return false;
    if (Array.isArray(obj.sessions) && obj.sessions.length > 0) return true;
    if (obj.restDays && typeof obj.restDays === 'object' && Object.values(obj.restDays).some(Boolean)) return true;
    if (obj.drafts && typeof obj.drafts === 'object') {
      for (const d of Object.values(obj.drafts)) {
        if (d && Array.isArray(d.exercises) && d.exercises.length > 0) return true;
        if (d && typeof d.notes === 'string' && d.notes.trim()) return true;
      }
    }
    return false;
  }

  function safeSaveBackup(reason) {
    try {
      if (window.FORJA_API && typeof window.FORJA_API.saveBackup === 'function') {
        window.FORJA_API.saveBackup(reason);
      }
    } catch {
      // ignore backup hook errors
    }
  }

  function downloadJsonFile(filename, dataObj) {
    try {
      const json = JSON.stringify(dataObj, null, 2);
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      return true;
    } catch {
      return false;
    }
  }

  function getTodayISO() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function isOnline() {
    return typeof navigator === 'undefined' ? true : navigator.onLine !== false;
  }

  // ---------------------------------------------------------------------------
  // UI Helpers
  // ---------------------------------------------------------------------------
  function formatHHMM(date = new Date()) {
    if (!(date instanceof Date) || Number.isNaN(date.getTime())) date = new Date();
    const h = String(date.getHours()).padStart(2, '0');
    const m = String(date.getMinutes()).padStart(2, '0');
    return `${h}:${m}`;
  }

  function getDisplayName(user) {
    if (!user) return '';
    const metaName = user.user_metadata?.display_name;
    if (typeof metaName === 'string' && metaName.trim()) {
      return metaName.trim();
    }
    if (typeof user.email === 'string' && user.email.includes('@')) {
      return user.email.split('@')[0];
    }
    return 'Atleta';
  }

  function getPendingLabel(count) {
    return count === 1 ? 'Offline · 1 pendiente' : `Offline · ${count} pendientes`;
  }

  function setSyncDot(status) {
    lastDotState = status;
    if (!els.syncDot) return;
    els.syncDot.classList.remove('is-online', 'is-syncing', 'is-error');
    if (status === 'online') els.syncDot.classList.add('is-online');
    if (status === 'syncing') els.syncDot.classList.add('is-syncing');
    if (status === 'error') els.syncDot.classList.add('is-error');
  }

  function setSyncStatus(text) {
    lastStatusText = text || '';
    if (els.syncStatus) els.syncStatus.textContent = lastStatusText;
  }

  function setMessage(text, type = '') {
    if (!els.message) return;
    els.message.textContent = text || '';
    els.message.classList.remove('is-error', 'is-ok');
    if (type === 'error') els.message.classList.add('is-error');
    if (type === 'ok') els.message.classList.add('is-ok');
  }

  function refreshConnectivityUI() {
    const meta = readSyncMeta();
    const pending = meta.pendingCount || (meta.dirty ? 1 : 0);

    if (!isOnline()) {
      setSyncDot('offline');
      const labelText = pending > 0 ? getPendingLabel(pending) : 'Offline';
      if (els.btnLabel) els.btnLabel.textContent = labelText;
      setSyncStatus(pending > 0 ? getPendingLabel(pending) : 'Offline · Sin cambios pendientes');
      return;
    }

    if (currentUser) {
      if (els.btnLabel) els.btnLabel.textContent = getDisplayName(currentUser);
      if (isSyncing || isPulling) {
        setSyncDot('syncing');
      } else if (lastDotState === 'error') {
        setSyncDot('error');
      } else {
        setSyncDot('online');
      }
      if (pending > 0 && lastStatusText.startsWith('Offline')) {
        setSyncStatus(`${pending} cambio${pending === 1 ? '' : 's'} pendiente${pending === 1 ? '' : 's'}…`);
      } else if (!lastStatusText && meta.lastSyncedAt) {
        setSyncStatus(`Sincronizado ${formatHHMM(new Date(meta.lastSyncedAt))}`);
      }
    } else {
      if (els.btnLabel) els.btnLabel.textContent = 'Entrar';
      setSyncDot('offline');
    }
  }

  function setAuthMode(mode) {
    authMode = mode === 'signup' ? 'signup' : 'login';
    for (const btn of els.modeTabs) {
      const active = btn.dataset.authMode === authMode;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', String(active));
    }
    if (els.nameWrap) {
      els.nameWrap.hidden = authMode !== 'signup';
    }
    if (els.passwordInput) {
      els.passwordInput.setAttribute('autocomplete', authMode === 'signup' ? 'new-password' : 'current-password');
    }
    if (els.submitBtn) {
      els.submitBtn.textContent = authMode === 'signup' ? 'Crear cuenta' : 'Entrar';
    }
    setMessage('');
  }

  function setRecoveryView(active) {
    isRecoveryMode = Boolean(active);
    if (els.recoveryWrap) {
      els.recoveryWrap.hidden = !isRecoveryMode;
    }
    if (els.form) {
      els.form.hidden = isRecoveryMode;
    }
    if (els.modeTabsWrap) {
      els.modeTabsWrap.hidden = isRecoveryMode;
    }
    if (isRecoveryMode) {
      if (els.loggedOutView) els.loggedOutView.hidden = false;
      if (els.loggedInView) els.loggedInView.hidden = true;
      setMessage('Introduce tu nueva contraseña para completar la recuperación.', 'ok');
      openDialog();
      setTimeout(() => els.newPasswordInput?.focus(), 60);
    }
  }

  function updateGateState() {
    const locked = Boolean(REQUIRE_AUTH && sb && !currentUser);
    document.body.classList.toggle('auth-locked', locked);
    if (els.closeBtn) els.closeBtn.hidden = locked;
    if (locked) {
      openDialog();
    }
  }

  function renderAuthState() {
    if (isRecoveryMode) {
      setRecoveryView(true);
      document.body.classList.remove('auth-locked');
      if (els.closeBtn) els.closeBtn.hidden = false;
      return;
    }

    if (currentUser) {
      const name = getDisplayName(currentUser);
      if (els.userLabel) {
        els.userLabel.textContent = currentUser.email
          ? `${name} (${currentUser.email})`
          : name;
      }
      if (els.editNameInput && document.activeElement !== els.editNameInput) {
        els.editNameInput.value = name;
      }
      if (els.loggedOutView) els.loggedOutView.hidden = true;
      if (els.loggedInView) els.loggedInView.hidden = false;
      if (els.recoveryWrap) els.recoveryWrap.hidden = true;
      if (els.form) els.form.hidden = false;
      if (els.modeTabsWrap) els.modeTabsWrap.hidden = false;
      refreshConnectivityUI();
      document.body.classList.remove('auth-locked');
      if (els.closeBtn) els.closeBtn.hidden = false;
      window.dispatchEvent(new CustomEvent('forja:auth-unlocked'));
    } else {
      if (els.loggedOutView) els.loggedOutView.hidden = false;
      if (els.loggedInView) els.loggedInView.hidden = true;
      if (els.recoveryWrap) els.recoveryWrap.hidden = true;
      if (els.form) els.form.hidden = false;
      if (els.modeTabsWrap) els.modeTabsWrap.hidden = false;
      setSyncStatus('');
      refreshConnectivityUI();
      updateGateState();
    }
  }

  function openDialog() {
    if (!els.dialog) return;
    if (!isRecoveryMode) setMessage('');
    if (!sb) {
      setMessage('Sin conexión con la nube. Tus datos siguen guardándose en este dispositivo.', 'error');
    }
    if (typeof els.dialog.showModal === 'function') {
      if (!els.dialog.open) els.dialog.showModal();
    } else {
      els.dialog.setAttribute('open', '');
    }
  }

  function closeDialog() {
    if (!els.dialog) return;
    if (typeof els.dialog.close === 'function') {
      if (els.dialog.open) els.dialog.close();
    } else {
      els.dialog.removeAttribute('open');
    }
  }

  // ---------------------------------------------------------------------------
  // Smart Non-Destructive Merge
  // ---------------------------------------------------------------------------
  function parseIsoMs(iso) {
    if (!iso || typeof iso !== 'string') return 0;
    const ms = Date.parse(iso);
    return Number.isFinite(ms) ? ms : 0;
  }

  function stableExercisesSignature(exercises) {
    if (!Array.isArray(exercises)) return '[]';
    const norm = exercises.map((ex) => ({
      name: String(ex?.name || '').trim(),
      muscle: String(ex?.muscle || '').trim(),
      sets: Number(ex?.sets) || 0,
      weight: String(ex?.weight ?? '').trim(),
      reps: String(ex?.reps ?? '').trim(),
      rir: String(ex?.rir ?? '').trim(),
      superset: Boolean(ex?.superset),
      notes: String(ex?.notes || '').trim(),
      quickLog: Boolean(ex?.quickLog),
    }));
    return JSON.stringify(norm);
  }

  function sessionKeyForMerge(session, fallbackIdx) {
    if (session && typeof session.id === 'string' && session.id.trim()) {
      return session.id.trim();
    }
    const date = typeof session?.date === 'string' ? session.date : 'nodate';
    const split = typeof session?.split === 'string' ? session.split : 'A';
    return `legacy_${date}_${split}_${fallbackIdx}`;
  }

  function sessionTotalSets(session) {
    if (!session || !Array.isArray(session.exercises)) return 0;
    return session.exercises.reduce((sum, ex) => sum + (Number(ex?.sets) || 0), 0);
  }

  function pickSectionByTime(localVal, cloudVal, localTs, cloudTs, preferLocalOnTie) {
    if (localVal === undefined && cloudVal === undefined) return undefined;
    if (localVal === undefined) return cloudVal;
    if (cloudVal === undefined) return localVal;
    if (localTs > cloudTs) return localVal;
    if (cloudTs > localTs) return cloudVal;
    return preferLocalOnTie ? localVal : cloudVal;
  }

  function getSectionTimestamp(stateObj, fieldKey, fallbackMs) {
    if (!stateObj || typeof stateObj !== 'object') return 0;
    const explicitKey = `${fieldKey}UpdatedAt`;
    const explicitMs = parseIsoMs(stateObj[explicitKey]);
    if (explicitMs > 0) return explicitMs;
    const val = stateObj[fieldKey];
    if (val && typeof val === 'object' && !Array.isArray(val)) {
      const innerMs = parseIsoMs(val.updatedAt);
      if (innerMs > 0) return innerMs;
    }
    return fallbackMs;
  }

  function mergeNotebookStates(localState, cloudState, meta, cloudUpdatedAt) {
    const localEditMs = parseIsoMs(meta?.lastLocalEditAt);
    const cloudMs = parseIsoMs(cloudUpdatedAt);
    const preferLocalOnTie = Boolean(meta?.dirty);

    // 1. Sessions (map by id)
    const localMap = new Map();
    const cloudMap = new Map();
    const allIds = [];
    const seen = new Set();

    (Array.isArray(cloudState.sessions) ? cloudState.sessions : []).forEach((s, i) => {
      if (!s || typeof s !== 'object') return;
      const key = sessionKeyForMerge(s, i);
      cloudMap.set(key, s);
      if (!seen.has(key)) {
        seen.add(key);
        allIds.push(key);
      }
    });

    (Array.isArray(localState.sessions) ? localState.sessions : []).forEach((s, i) => {
      if (!s || typeof s !== 'object') return;
      const key = sessionKeyForMerge(s, i);
      localMap.set(key, s);
      if (!seen.has(key)) {
        seen.add(key);
        allIds.push(key);
      }
    });

    const mergedSessions = [];
    const conflicts = [];
    let backedUpDivergent = false;

    for (const id of allIds) {
      const loc = localMap.get(id);
      const cld = cloudMap.get(id);
      if (loc && !cld) {
        mergedSessions.push(loc);
        continue;
      }
      if (cld && !loc) {
        mergedSessions.push(cld);
        continue;
      }

      const locExSig = stableExercisesSignature(loc.exercises);
      const cldExSig = stableExercisesSignature(cld.exercises);
      const locMs = parseIsoMs(loc.updatedAt);
      const cldMs = parseIsoMs(cld.updatedAt);

      if (locExSig === cldExSig) {
        const winner = locMs > cldMs ? loc : cldMs > locMs ? cld : (preferLocalOnTie ? loc : cld);
        mergedSessions.push(winner);
        continue;
      }

      const diffMs = Math.abs(locMs - cldMs);
      if (locMs > 0 && cldMs > 0 && diffMs > CONFLICT_DIFF_MS) {
        // Keep the most recent session and back up the other copy if FORJA_API.saveBackup is available
        const winner = locMs >= cldMs ? loc : cld;
        const loser = locMs >= cldMs ? 'nube' : 'local';
        if (!backedUpDivergent) {
          safeSaveBackup(`conflicto_sync_${loser}`);
          backedUpDivergent = true;
        }
        mergedSessions.push(winner);
      } else {
        // Unresolvable real conflict (<= 60s difference or missing timestamps)
        conflicts.push({ id, local: loc, cloud: cld });
        mergedSessions.push(preferLocalOnTie ? loc : cld);
      }
    }

    // 2. restDays (union of truthy keys)
    const mergedRestDays = {};
    for (const src of [cloudState.restDays, localState.restDays]) {
      if (src && typeof src === 'object') {
        for (const [iso, val] of Object.entries(src)) {
          if (/^\d{4}-\d{2}-\d{2}$/.test(iso) && val) {
            mergedRestDays[iso] = true;
          }
        }
      }
    }

    // 3. drafts (merge by key, keeping newer or both when distinct)
    const mergedDrafts = {};
    const cloudDrafts = cloudState.drafts && typeof cloudState.drafts === 'object' ? cloudState.drafts : {};
    const localDrafts = localState.drafts && typeof localState.drafts === 'object' ? localState.drafts : {};
    const draftKeys = new Set([...Object.keys(cloudDrafts), ...Object.keys(localDrafts)]);

    for (const key of draftKeys) {
      const ld = localDrafts[key];
      const cd = cloudDrafts[key];
      if (ld && !cd) {
        mergedDrafts[key] = ld;
      } else if (cd && !ld) {
        mergedDrafts[key] = cd;
      } else if (ld && cd) {
        const ldMs = parseIsoMs(ld.updatedAt) || localEditMs;
        const cdMs = parseIsoMs(cd.updatedAt) || cloudMs;
        mergedDrafts[key] = ldMs > cdMs ? ld : cdMs > ldMs ? cd : (preferLocalOnTie ? ld : cd);
      }
    }

    // 4. Base metadata & versioned sections (splits, targets, profile)
    const baseState = localEditMs >= cloudMs
      ? { ...cloudState, ...localState }
      : { ...localState, ...cloudState };

    const merged = {
      ...baseState,
      version: Math.max(Number(localState.version) || 1, Number(cloudState.version) || 1),
      sessions: mergedSessions,
      restDays: mergedRestDays,
      drafts: mergedDrafts,
    };

    for (const section of ['splits', 'targets', 'profile']) {
      const locTs = getSectionTimestamp(localState, section, localEditMs);
      const cldTs = getSectionTimestamp(cloudState, section, cloudMs);
      const chosen = pickSectionByTime(localState[section], cloudState[section], locTs, cldTs, preferLocalOnTie);
      if (chosen !== undefined) {
        merged[section] = chosen;
      }
      const tsKey = `${section}UpdatedAt`;
      if (locTs > cldTs && localState[tsKey]) merged[tsKey] = localState[tsKey];
      else if (cldTs > locTs && cloudState[tsKey]) merged[tsKey] = cloudState[tsKey];
    }

    return { merged, conflicts, backedUpDivergent };
  }

  function buildConflictSummaryText(conflicts) {
    const lines = conflicts.map((c) => {
      const date = c.local?.date || c.cloud?.date || '?';
      const split = c.local?.split || c.cloud?.split || '';
      const lEx = Array.isArray(c.local?.exercises) ? c.local.exercises.length : 0;
      const cEx = Array.isArray(c.cloud?.exercises) ? c.cloud.exercises.length : 0;
      const lSets = sessionTotalSets(c.local);
      const cSets = sessionTotalSets(c.cloud);
      return `${date} (${split}) — Local: ${lEx} ej. (${lSets} series) · Nube: ${cEx} ej. (${cSets} series)`;
    });
    return `Se detectó un conflicto simultáneo en ${conflicts.length} sesión${conflicts.length === 1 ? '' : 'es'}: ${lines.join(' | ')}. Elige qué versión conservar.`;
  }

  function promptConflictResolution(conflicts, localState, cloudState) {
    const summaryText = buildConflictSummaryText(conflicts);

    if (els.conflictDialog && els.btnConflictLocal && els.btnConflictCloud) {
      return new Promise((resolve) => {
        if (els.conflictSummary) {
          els.conflictSummary.textContent = summaryText;
        }

        const cleanup = () => {
          els.btnConflictLocal?.removeEventListener('click', onLocal);
          els.btnConflictCloud?.removeEventListener('click', onCloud);
          els.btnConflictExport?.removeEventListener('click', onExport);
          els.conflictDialog?.removeEventListener('cancel', onCancel);
          if (typeof els.conflictDialog?.close === 'function' && els.conflictDialog.open) {
            els.conflictDialog.close();
          } else {
            els.conflictDialog?.removeAttribute('open');
          }
        };

        const onLocal = () => {
          cleanup();
          resolve('local');
        };
        const onCloud = () => {
          cleanup();
          resolve('cloud');
        };
        const onExport = () => {
          downloadJsonFile(`forja-conflicto-${getTodayISO()}.json`, {
            exportedAt: new Date().toISOString(),
            conflicts,
            localState,
            cloudState,
          });
        };
        const onCancel = (e) => {
          e.preventDefault();
          cleanup();
          resolve('cancel');
        };

        els.btnConflictLocal.addEventListener('click', onLocal);
        els.btnConflictCloud.addEventListener('click', onCloud);
        els.btnConflictExport?.addEventListener('click', onExport);
        els.conflictDialog.addEventListener('cancel', onCancel);

        if (typeof els.conflictDialog.showModal === 'function') {
          if (!els.conflictDialog.open) els.conflictDialog.showModal();
        } else {
          els.conflictDialog.setAttribute('open', '');
        }
      });
    }

    // Clean fallback when dialog is not present in the DOM
    const keepLocal = window.confirm(
      `${summaryText}\n\nAceptar = conservar copia LOCAL.\nCancelar = usar copia de la NUBE.`
    );
    return Promise.resolve(keepLocal ? 'local' : 'cloud');
  }

  function applyConflictChoice(mergedState, conflicts, choice) {
    if (!conflicts.length || !Array.isArray(mergedState.sessions)) return mergedState;
    const map = new Map();
    conflicts.forEach((c) => {
      map.set(c.id, choice === 'cloud' ? c.cloud : c.local);
    });
    const nextSessions = mergedState.sessions.map((s, idx) => {
      const key = sessionKeyForMerge(s, idx);
      return map.has(key) ? map.get(key) : s;
    });
    return { ...mergedState, sessions: nextSessions };
  }

  function hasCloudChangedSinceSync(cloudRow, meta) {
    if (!cloudRow || !isNonEmptyNotebookState(cloudRow.state)) return false;
    if (!meta.lastSyncedAt) return true;
    const cloudMs = parseIsoMs(cloudRow.updated_at);
    const lastMs = parseIsoMs(meta.lastSyncedAt);
    if (cloudMs === 0) return false;
    return cloudMs > lastMs;
  }

  // ---------------------------------------------------------------------------
  // Cloud Sync (Push / Pull / Merge / Queue)
  // ---------------------------------------------------------------------------
  async function writeStateToCloud(stateToUpload) {
    const writeIso = new Date().toISOString();
    const { data: savedRow, error } = await sb
      .from(TABLE_NAME)
      .upsert(
        {
          user_id: currentUser.id,
          display_name: getDisplayName(currentUser),
          state: stateToUpload,
          updated_at: writeIso,
        },
        { onConflict: 'user_id' }
      )
      .select('updated_at')
      .maybeSingle();

    return { error, updatedAt: savedRow?.updated_at || writeIso };
  }

  async function pushToCloud({ silent = false } = {}) {
    if (!sb || !currentUser) return false;

    if (!isOnline()) {
      refreshConnectivityUI();
      return false;
    }

    if (isSyncing) {
      syncQueued = true;
      return false;
    }

    const localState = readLocalState();
    if (!localState) return false;

    const metaBefore = readSyncMeta();
    const pendingSnapshot = metaBefore.pendingCount;
    const localEditSnapshot = metaBefore.lastLocalEditAt || null;

    isSyncing = true;
    let networkFailed = false;
    setSyncDot('syncing');
    if (!silent) setSyncStatus('Sincronizando cambios…');

    try {
      // Read cloud first to detect concurrent edits on another device
      const { data: cloudRow, error: readErr } = await sb
        .from(TABLE_NAME)
        .select('state, updated_at, display_name')
        .eq('user_id', currentUser.id)
        .maybeSingle();

      if (readErr) {
        setSyncDot('error');
        setSyncStatus(`Error al comprobar nube: ${readErr.message}`);
        return false;
      }

      let stateToUpload = localState;
      let mergedFromCloud = false;

      if (hasCloudChangedSinceSync(cloudRow, metaBefore)) {
        if (!metaBefore.dirty && metaBefore.lastSyncedAt) {
          // Local has no unsynced edits while cloud moved ahead: refresh local instead of overwriting cloud
          writeLocalStateAndNotify(cloudRow.state);
          writeSyncMeta({
            lastSyncedAt: cloudRow.updated_at || new Date().toISOString(),
            dirty: false,
            pendingCount: 0,
            ownerUserId: currentUser.id,
          });
          setSyncDot('online');
          const stamp = cloudRow.updated_at ? formatHHMM(new Date(cloudRow.updated_at)) : formatHHMM();
          setSyncStatus(`Sincronizado desde la nube ${stamp}`);
          refreshConnectivityUI();
          return true;
        }

        const { merged, conflicts } = mergeNotebookStates(
          localState,
          cloudRow.state,
          metaBefore,
          cloudRow.updated_at
        );
        stateToUpload = merged;
        mergedFromCloud = true;

        if (conflicts.length > 0) {
          safeSaveBackup('conflicto_sync_previo');
          const choice = await promptConflictResolution(conflicts, localState, cloudRow.state);
          if (choice === 'cancel') {
            setSyncDot('error');
            setSyncStatus('Conflicto pendiente de elegir. Cambios guardados en local.');
            return false;
          }
          stateToUpload = applyConflictChoice(merged, conflicts, choice);
        }

        // Persist merged result locally before uploading
        writeLocalStateAndNotify(stateToUpload);
      }

      const { error, updatedAt } = await writeStateToCloud(stateToUpload);

      if (error) {
        setSyncDot('error');
        setSyncStatus(`Error al sincronizar: ${error.message}`);
        return false;
      }

      // Preserve any new edits made while the network request was in flight
      const metaAfter = readSyncMeta();
      const remainingPending = Math.max(0, metaAfter.pendingCount - pendingSnapshot);
      const stillDirty = remainingPending > 0 || syncQueued || (metaAfter.lastLocalEditAt && metaAfter.lastLocalEditAt !== localEditSnapshot);
      writeSyncMeta({
        ...metaAfter,
        lastSyncedAt: updatedAt,
        dirty: Boolean(stillDirty),
        pendingCount: remainingPending,
        ownerUserId: currentUser.id,
        ...(stillDirty ? {} : { lastLocalEditAt: undefined }),
      });

      setSyncDot('online');
      const stamp = formatHHMM(new Date(updatedAt));
      setSyncStatus(
        mergedFromCloud
          ? `Fusionado y sincronizado ${stamp}`
          : `Sincronizado ${stamp}`
      );
      if (isOnline() && els.btnLabel && currentUser) {
        els.btnLabel.textContent = getDisplayName(currentUser);
      }
      return true;
    } catch {
      networkFailed = true;
      setSyncDot(isOnline() ? 'error' : 'offline');
      if (!isOnline()) {
        refreshConnectivityUI();
      } else {
        setSyncStatus('Sin conexión. Guardado localmente.');
      }
      return false;
    } finally {
      isSyncing = false;
      if (syncQueued && !networkFailed && isOnline() && sb && currentUser) {
        syncQueued = false;
        setTimeout(() => {
          pushToCloud({ silent: true });
        }, 0);
      }
    }
  }

  async function pullFromCloud({ pushIfMissing = false, manual = false, foreignAccount = false } = {}) {
    if (!sb || !currentUser) return false;

    if (!isOnline()) {
      refreshConnectivityUI();
      return false;
    }

    isPulling = true;
    setSyncDot('syncing');
    if (manual) setSyncStatus('Descargando de la nube…');

    try {
      const { data: cloudRow, error } = await sb
        .from(TABLE_NAME)
        .select('state, updated_at, display_name')
        .eq('user_id', currentUser.id)
        .maybeSingle();

      if (error) {
        setSyncDot('error');
        setSyncStatus(`Error al leer nube: ${error.message}`);
        return false;
      }

      const meta = readSyncMeta();
      const localState = readLocalState();

      if (cloudRow && isNonEmptyNotebookState(cloudRow.state)) {
        // Non-destructive merge if this same account has unsynced local edits or first sync with local data
        if (!foreignAccount && (meta.dirty || !meta.lastSyncedAt) && isNonEmptyNotebookState(localState) && hasUserContent(localState)) {
          const { merged, conflicts } = mergeNotebookStates(
            localState,
            cloudRow.state,
            meta,
            cloudRow.updated_at
          );
          let finalState = merged;

          if (conflicts.length > 0) {
            safeSaveBackup('conflicto_sync_previo');
            const choice = await promptConflictResolution(conflicts, localState, cloudRow.state);
            if (choice === 'cancel') {
              setSyncDot('error');
              setSyncStatus('Conflicto pendiente de elegir. Cambios guardados en local.');
              return false;
            }
            finalState = applyConflictChoice(merged, conflicts, choice);
          }

          if (!writeLocalStateAndNotify(finalState)) {
            setSyncDot('error');
            setSyncStatus('No se pudo guardar localmente.');
            return false;
          }

          isPulling = false;
          writeSyncMeta({
            ...meta,
            lastSyncedAt: cloudRow.updated_at || meta.lastSyncedAt,
            dirty: true,
            pendingCount: Math.max(1, meta.pendingCount),
            ownerUserId: currentUser.id,
          });
          return await pushToCloud({ silent: !manual });
        }

        // Direct cloud load (clean local, manual replace when not dirty, or foreign account switch)
        if (!writeLocalStateAndNotify(cloudRow.state)) {
          setSyncDot('error');
          setSyncStatus('No se pudo guardar localmente.');
          return false;
        }

        writeSyncMeta({
          lastSyncedAt: cloudRow.updated_at || new Date().toISOString(),
          dirty: false,
          pendingCount: 0,
          ownerUserId: currentUser.id,
        });

        setSyncDot('online');
        const stamp = cloudRow.updated_at ? formatHHMM(new Date(cloudRow.updated_at)) : formatHHMM();
        setSyncStatus(foreignAccount ? `Cuenta cambiada · Nube cargada ${stamp}` : `Sincronizado ${stamp}`);
        return true;
      }

      // No cloud row yet
      if (foreignAccount) {
        clearLocalNotebookAndMeta();
        writeSyncMeta({
          lastSyncedAt: null,
          dirty: false,
          pendingCount: 0,
          ownerUserId: currentUser.id,
        });
        setSyncDot('online');
        setSyncStatus('Cuenta nueva iniciada limpia.');
        return false;
      }

      if (pushIfMissing && isNonEmptyNotebookState(localState)) {
        writeSyncMeta({
          ...meta,
          ownerUserId: currentUser.id,
          dirty: true,
          pendingCount: Math.max(1, meta.pendingCount),
        });
        isPulling = false;
        return await pushToCloud({ silent: true });
      }

      writeSyncMeta({
        ...meta,
        ownerUserId: currentUser.id,
      });
      setSyncDot('online');
      setSyncStatus('Aún no hay copia en la nube.');
      return false;
    } catch {
      setSyncDot(isOnline() ? 'error' : 'offline');
      if (!isOnline()) {
        refreshConnectivityUI();
      } else {
        setSyncStatus('Sin conexión con la nube.');
      }
      return false;
    } finally {
      isPulling = false;
    }
  }

  async function syncOnUserLogin(user) {
    const meta = readSyncMeta();
    const localState = readLocalState();
    const isDifferentOwner = Boolean(
      meta.ownerUserId &&
      user?.id &&
      meta.ownerUserId !== user.id &&
      isNonEmptyNotebookState(localState) &&
      hasUserContent(localState)
    );

    if (isDifferentOwner) {
      safeSaveBackup('cambio_cuenta_local_previa');
      const allowMergeForeign = window.confirm(
        'Este navegador contiene datos locales de otra cuenta.\n\nCancelar (recomendado): priorizar la nube o iniciar limpio sin mezclar.\nAceptar: fusionar y subir estos datos a la cuenta actual.'
      );
      if (!allowMergeForeign) {
        await pullFromCloud({ pushIfMissing: false, manual: true, foreignAccount: true });
        return;
      }
      // User explicitly confirmed merging local data into the new account
      writeSyncMeta({
        ...meta,
        lastSyncedAt: null,
        dirty: true,
        pendingCount: Math.max(1, meta.pendingCount),
        ownerUserId: user.id,
      });
    }

    await pullFromCloud({ pushIfMissing: true });
  }

  function handleLocalStateSaved() {
    if (isPulling) return;
    const localState = readLocalState();
    if (!isNonEmptyNotebookState(localState)) return;

    const meta = readSyncMeta();
    writeSyncMeta({
      ...meta,
      dirty: true,
      pendingCount: (meta.pendingCount || 0) + 1,
      ownerUserId: currentUser?.id || meta.ownerUserId || null,
      lastLocalEditAt: new Date().toISOString(),
    });

    if (!isOnline()) {
      refreshConnectivityUI();
      return;
    }

    if (!sb || !currentUser) return;

    if (isSyncing) {
      syncQueued = true;
      setSyncDot('syncing');
      return;
    }

    if (syncTimer) clearTimeout(syncTimer);
    setSyncDot('syncing');
    syncTimer = setTimeout(() => {
      syncTimer = null;
      pushToCloud({ silent: true });
    }, SYNC_DEBOUNCE_MS);
  }

  function flushPendingSync() {
    if (!sb || !currentUser || !isOnline()) return;
    const meta = readSyncMeta();
    if (!meta.dirty && !syncQueued) return;
    if (syncTimer) {
      clearTimeout(syncTimer);
      syncTimer = null;
    }
    if (isSyncing) {
      syncQueued = true;
      return;
    }
    pushToCloud({ silent: true });
  }

  // ---------------------------------------------------------------------------
  // Auth & Account Lifecycle Actions
  // ---------------------------------------------------------------------------
  async function handleAuthSubmit(e) {
    e.preventDefault();
    if (!sb) {
      setMessage('No se pudo conectar con Supabase. Revisa tu conexión.', 'error');
      return;
    }

    const email = (els.emailInput?.value || '').trim();
    const password = els.passwordInput?.value || '';
    const displayName = (els.nameInput?.value || '').trim();

    if (!email || !password) {
      setMessage('Introduce tu correo y contraseña.', 'error');
      return;
    }
    if (password.length < 6) {
      setMessage('La contraseña debe tener al menos 6 caracteres.', 'error');
      return;
    }

    if (els.submitBtn) els.submitBtn.disabled = true;
    setMessage('');

    try {
      if (authMode === 'signup') {
        const emailRedirectTo = window.location.origin + window.location.pathname;
        const { data, error } = await sb.auth.signUp({
          email,
          password,
          options: {
            data: displayName ? { display_name: displayName } : {},
            emailRedirectTo,
          },
        });
        if (error) {
          setMessage(error.message || 'No se pudo crear la cuenta.', 'error');
          return;
        }
        if (els.passwordInput) els.passwordInput.value = '';
        if (!data.session) {
          setMessage('Cuenta creada. Revisa tu correo para confirmarla y luego inicia sesión.', 'ok');
          return;
        }
        currentUser = data.user;
        renderAuthState();
        setMessage('Cuenta creada y conectada.', 'ok');
        await syncOnUserLogin(currentUser);
      } else {
        const { data, error } = await sb.auth.signInWithPassword({ email, password });
        if (error) {
          setMessage('Correo o contraseña incorrectos.', 'error');
          return;
        }
        if (els.passwordInput) els.passwordInput.value = '';
        currentUser = data.user;
        renderAuthState();
        setMessage('Sesión iniciada.', 'ok');
        await syncOnUserLogin(currentUser);
      }
    } catch {
      setMessage('Error de red al conectar con la nube.', 'error');
    } finally {
      if (els.submitBtn) els.submitBtn.disabled = false;
    }
  }

  async function handleForgotPassword() {
    if (!sb) {
      setMessage('No se pudo conectar con Supabase. Revisa tu conexión.', 'error');
      return;
    }
    const email = (els.emailInput?.value || '').trim();
    if (!email) {
      setMessage('Escribe tu correo electrónico arriba para enviarte el enlace.', 'error');
      els.emailInput?.focus();
      return;
    }

    if (els.btnForgotPassword) els.btnForgotPassword.disabled = true;
    try {
      const redirectTo = window.location.origin + window.location.pathname;
      const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo });
      if (error) {
        setMessage(error.message || 'No se pudo enviar el correo de recuperación.', 'error');
        return;
      }
      setMessage('Enlace de recuperación enviado. Revisa tu bandeja de entrada.', 'ok');
    } catch {
      setMessage('Error de red al solicitar recuperación.', 'error');
    } finally {
      if (els.btnForgotPassword) els.btnForgotPassword.disabled = false;
    }
  }

  async function handleSaveNewPassword() {
    if (!sb) {
      setMessage('Sin conexión con Supabase.', 'error');
      return;
    }
    const newPassword = els.newPasswordInput?.value || '';
    if (newPassword.length < 6) {
      setMessage('La nueva contraseña debe tener al menos 6 caracteres.', 'error');
      els.newPasswordInput?.focus();
      return;
    }

    if (els.btnSaveNewPassword) els.btnSaveNewPassword.disabled = true;
    try {
      const { data, error } = await sb.auth.updateUser({ password: newPassword });
      if (error) {
        setMessage(error.message || 'No se pudo actualizar la contraseña.', 'error');
        return;
      }
      if (els.newPasswordInput) els.newPasswordInput.value = '';
      if (data?.user) currentUser = data.user;
      setRecoveryView(false);
      renderAuthState();
      if (currentUser) {
        setSyncStatus('Contraseña actualizada correctamente.');
      } else {
        setMessage('Contraseña actualizada. Ya puedes iniciar sesión.', 'ok');
      }
    } catch {
      setMessage('Error de red al actualizar la contraseña.', 'error');
    } finally {
      if (els.btnSaveNewPassword) els.btnSaveNewPassword.disabled = false;
    }
  }

  async function handleSaveDisplayName() {
    if (!sb || !currentUser) return;
    const nextName = (els.editNameInput?.value || '').trim().slice(0, 40);
    if (!nextName) {
      setSyncStatus('Escribe un nombre válido.');
      els.editNameInput?.focus();
      return;
    }

    if (els.btnSaveDisplayName) els.btnSaveDisplayName.disabled = true;
    setSyncStatus('Guardando nombre…');
    try {
      const { data, error } = await sb.auth.updateUser({
        data: { display_name: nextName },
      });
      if (error) {
        setSyncStatus(`No se pudo actualizar el nombre: ${error.message}`);
        return;
      }
      if (data?.user) {
        currentUser = data.user;
      } else {
        currentUser = {
          ...currentUser,
          user_metadata: { ...(currentUser.user_metadata || {}), display_name: nextName },
        };
      }

      // Sync display_name in public.user_notebooks without risking overwriting newer cloud state
      const { data: updatedRows, error: updErr } = await sb
        .from(TABLE_NAME)
        .update({ display_name: nextName })
        .eq('user_id', currentUser.id)
        .select('user_id');

      if (updErr) {
        renderAuthState();
        setSyncStatus(`Nombre guardado en cuenta, pero falló en la libreta: ${updErr.message}`);
        return;
      }

      if (!Array.isArray(updatedRows) || updatedRows.length === 0) {
        const localState = readLocalState();
        const { error: upsertErr } = await sb
          .from(TABLE_NAME)
          .upsert(
            {
              user_id: currentUser.id,
              display_name: nextName,
              state: localState || {},
              updated_at: new Date().toISOString(),
            },
            { onConflict: 'user_id' }
          );
        if (upsertErr) {
          renderAuthState();
          setSyncStatus(`Nombre guardado en cuenta, pero falló al sincronizar: ${upsertErr.message}`);
          return;
        }
      }

      renderAuthState();
      setSyncStatus('Nombre actualizado.');
    } catch {
      setSyncStatus('Error de red al guardar el nombre.');
    } finally {
      if (els.btnSaveDisplayName) els.btnSaveDisplayName.disabled = false;
    }
  }

  async function handleLogout() {
    if (syncTimer) {
      clearTimeout(syncTimer);
      syncTimer = null;
    }

    const meta = readSyncMeta();
    if (meta.dirty && sb && currentUser && isOnline()) {
      setSyncStatus('Subiendo cambios pendientes…');
      await pushToCloud({ silent: true });
    }

    const metaAfterPush = readSyncMeta();
    if (metaAfterPush.dirty) {
      const proceed = window.confirm(
        'Tienes cambios locales pendientes de subir a la nube. ¿Cerrar sesión igualmente?'
      );
      if (!proceed) return;
    }

    let rememberDisabled = false;
    try {
      rememberDisabled = localStorage.getItem(REMEMBER_KEY) === '0';
    } catch {
      // ignore
    }
    const shouldClearLocal = Boolean(els.clearOnLogoutInput?.checked) || rememberDisabled;

    if (sb) {
      try {
        await sb.auth.signOut();
      } catch {
        // ignore signOut errors
      }
    }

    if (shouldClearLocal) {
      clearLocalNotebookAndMeta();
    }

    currentUser = null;
    isRecoveryMode = false;
    renderAuthState();
    setMessage(
      shouldClearLocal
        ? 'Sesión cerrada y copia local eliminada de este dispositivo.'
        : 'Sesión cerrada. Tus datos siguen guardados en local.',
      'ok'
    );
  }

  async function handleDeleteAccount() {
    if (!sb || !currentUser) return;

    const firstConfirm = window.confirm(
      '¿Seguro que quieres eliminar TODOS tus datos en la nube y cerrar sesión?\n\nSe descargará automáticamente una copia JSON de seguridad antes de borrar.'
    );
    if (!firstConfirm) return;

    const secondConfirm = window.prompt(
      'Confirmación final: escribe ELIMINAR en mayúsculas para borrar tus datos.'
    );
    if (secondConfirm !== 'ELIMINAR') {
      setSyncStatus('Eliminación cancelada.');
      return;
    }

    if (syncTimer) {
      clearTimeout(syncTimer);
      syncTimer = null;
    }

    // Recommended automatic JSON backup before deleting
    const localSnapshot = readLocalState();
    if (localSnapshot) {
      downloadJsonFile(`forja-respaldo-antes-eliminar-${getTodayISO()}.json`, localSnapshot);
    }

    if (els.btnDeleteAccount) els.btnDeleteAccount.disabled = true;
    setSyncStatus('Eliminando tus datos de la nube…');
    try {
      const { error } = await sb
        .from(TABLE_NAME)
        .delete()
        .eq('user_id', currentUser.id);

      if (error) {
        setSyncStatus(`No se pudieron borrar tus datos: ${error.message}`);
        return;
      }

      try {
        await sb.auth.signOut();
      } catch {
        // ignore
      }

      clearLocalNotebookAndMeta();
      currentUser = null;
      isRecoveryMode = false;
      renderAuthState();
      setMessage(
        'Tus datos de la nube y de este dispositivo han sido eliminados y la sesión se ha cerrado. (Se descargó copia JSON previa si había datos. La baja definitiva del acceso auth requiere borrarla desde el panel de Supabase).',
        'ok'
      );
    } catch {
      setSyncStatus('Error de red al eliminar los datos.');
    } finally {
      if (els.btnDeleteAccount) els.btnDeleteAccount.disabled = false;
    }
  }

  // ---------------------------------------------------------------------------
  // Service Worker Registration
  // ---------------------------------------------------------------------------
  function registerServiceWorker() {
    if (
      typeof navigator !== 'undefined' &&
      'serviceWorker' in navigator &&
      (window.location.protocol === 'https:' ||
        window.location.hostname === 'localhost' ||
        window.location.hostname === '127.0.0.1')
    ) {
      navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(() => {});
    }
  }

  // ---------------------------------------------------------------------------
  // Public API
  // ---------------------------------------------------------------------------
  window.FORJA_CLOUD = {
    pushNow: () => {
      if (syncTimer) {
        clearTimeout(syncTimer);
        syncTimer = null;
      }
      return pushToCloud({ silent: false });
    },
    pullNow: () => pullFromCloud({ pushIfMissing: false, manual: true }),
    isOnline,
    isDirty: () => Boolean(readSyncMeta().dirty),
  };

  // ---------------------------------------------------------------------------
  // Event Binding & Init
  // ---------------------------------------------------------------------------
  function bindEvents() {
    els.openBtn?.addEventListener('click', openDialog);
    els.closeBtn?.addEventListener('click', () => {
      if (document.body.classList.contains('auth-locked')) return;
      closeDialog();
    });
    els.dialog?.addEventListener('cancel', (e) => {
      if (document.body.classList.contains('auth-locked')) e.preventDefault();
    });
    els.dialog?.addEventListener('click', (e) => {
      if (document.body.classList.contains('auth-locked')) return;
      if (e.target === els.dialog) closeDialog();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && els.dialog?.hasAttribute('open')) {
        if (els.conflictDialog?.hasAttribute('open')) return;
        if (document.body.classList.contains('auth-locked')) {
          e.preventDefault();
          return;
        }
        closeDialog();
      }
    });
    els.rememberInput?.addEventListener('change', () => {
      try {
        localStorage.setItem(REMEMBER_KEY, els.rememberInput.checked ? '1' : '0');
      } catch {
        // ignore
      }
    });

    for (const btn of els.modeTabs) {
      btn.addEventListener('click', () => setAuthMode(btn.dataset.authMode));
    }

    els.form?.addEventListener('submit', handleAuthSubmit);
    els.btnForgotPassword?.addEventListener('click', handleForgotPassword);
    els.btnSaveNewPassword?.addEventListener('click', handleSaveNewPassword);
    els.btnSaveDisplayName?.addEventListener('click', handleSaveDisplayName);
    els.editNameInput?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        handleSaveDisplayName();
      }
    });
    els.btnSyncNow?.addEventListener('click', () => {
      if (syncTimer) {
        clearTimeout(syncTimer);
        syncTimer = null;
      }
      pushToCloud({ silent: false });
    });
    els.btnPullCloud?.addEventListener('click', () => pullFromCloud({ pushIfMissing: false, manual: true }));
    els.btnLogout?.addEventListener('click', handleLogout);
    els.btnDeleteAccount?.addEventListener('click', handleDeleteAccount);

    window.addEventListener('forja:state-saved', handleLocalStateSaved);
    window.addEventListener('online', () => {
      refreshConnectivityUI();
      flushPendingSync();
    });
    window.addEventListener('offline', () => {
      refreshConnectivityUI();
    });
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') {
        flushPendingSync();
      }
    });
    window.addEventListener('pagehide', flushPendingSync);
  }

  async function init() {
    bindEls();
    registerServiceWorker();
    setAuthMode('login');
    bindEvents();

    if (!window.supabase || typeof window.supabase.createClient !== 'function') {
      refreshConnectivityUI();
      return;
    }

    try {
      const rememberSaved = localStorage.getItem(REMEMBER_KEY);
      const shouldRemember = rememberSaved !== '0';
      if (els.rememberInput) els.rememberInput.checked = shouldRemember;
      const authStorage = shouldRemember ? window.localStorage : window.sessionStorage;
      sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true,
          storage: authStorage,
        },
      });
    } catch {
      sb = null;
      refreshConnectivityUI();
      return;
    }

    try {
      const hash = window.location.hash || '';
      if (hash.includes('error_description=')) {
        const params = new URLSearchParams(hash.replace(/^#/, ''));
        const desc = params.get('error_description');
        if (desc) setMessage(`Enlace no válido o caducado (${desc}).`, 'error');
        try {
          window.history.replaceState(null, '', window.location.pathname);
        } catch {
          // ignore
        }
      }
      const { data } = await sb.auth.getSession();
      if (data?.session?.user) {
        currentUser = data.session.user;
        if (hash.includes('access_token=') || window.location.search.includes('code=')) {
          try {
            window.history.replaceState(null, '', window.location.pathname);
          } catch {
            // ignore
          }
        }
        renderAuthState();
        await syncOnUserLogin(currentUser);
      } else {
        renderAuthState();
      }
    } catch {
      setSyncDot('error');
      refreshConnectivityUI();
    }

    sb.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY') {
        currentUser = session?.user || currentUser;
        setRecoveryView(true);
        return;
      }

      const nextUser = session?.user || null;
      const changed = nextUser?.id !== currentUser?.id;
      currentUser = nextUser;
      renderAuthState();
      if (changed && currentUser && event === 'SIGNED_IN') {
        const h = window.location.hash || '';
        if (h.includes('access_token=') || window.location.search.includes('code=')) {
          try {
            window.history.replaceState(null, '', window.location.pathname);
          } catch {
            // ignore
          }
        }
        syncOnUserLogin(currentUser);
      }
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
