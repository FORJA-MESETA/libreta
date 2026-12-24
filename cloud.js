(() => {
  'use strict';

  const SUPABASE_URL = 'https://oueulhtanrkdhhldiusj.supabase.co';
  const SUPABASE_KEY = 'sb_publishable_48JxIBSFE1uVYABTSMDZSg_t16BOdAD';
  const STORAGE_KEY = 'libreta_meseta_v1';
  const REMEMBER_KEY = 'forja_remember_me';
  const TABLE_NAME = 'user_notebooks';
  const SYNC_DEBOUNCE_MS = 1200;
  const REQUIRE_AUTH = true;

  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => Array.from(document.querySelectorAll(sel));

  const els = {
    openBtn: $('#auth-open-btn'),
    btnLabel: $('#auth-btn-label'),
    syncDot: $('#sync-dot'),
    dialog: $('#auth-dialog'),
    closeBtn: $('#auth-close-btn'),
    loggedOutView: $('#auth-logged-out'),
    loggedInView: $('#auth-logged-in'),
    modeTabs: $$('[data-auth-mode]'),
    form: $('#auth-form'),
    nameWrap: $('#auth-name-wrap'),
    nameInput: $('#auth-name'),
    emailInput: $('#auth-email'),
    passwordInput: $('#auth-password'),
    rememberInput: $('#auth-remember'),
    message: $('#auth-message'),
    submitBtn: $('#auth-submit-btn'),
    userLabel: $('#auth-user-label'),
    syncStatus: $('#auth-sync-status'),
    btnSyncNow: $('#btn-sync-now'),
    btnPullCloud: $('#btn-pull-cloud'),
    btnLogout: $('#btn-logout'),
  };

  let sb = null;
  let currentUser = null;
  let authMode = 'login';
  let syncTimer = null;
  let isPulling = false;
  let isSyncing = false;

  // ---------------------------------------------------------------------------
  // UI Helpers
  // ---------------------------------------------------------------------------
  function setSyncDot(status) {
    if (!els.syncDot) return;
    els.syncDot.classList.remove('is-online', 'is-syncing', 'is-error');
    if (status === 'online') els.syncDot.classList.add('is-online');
    if (status === 'syncing') els.syncDot.classList.add('is-syncing');
    if (status === 'error') els.syncDot.classList.add('is-error');
  }

  function setMessage(text, type = '') {
    if (!els.message) return;
    els.message.textContent = text || '';
    els.message.classList.remove('is-error', 'is-ok');
    if (type === 'error') els.message.classList.add('is-error');
    if (type === 'ok') els.message.classList.add('is-ok');
  }

  function setSyncStatus(text) {
    if (els.syncStatus) els.syncStatus.textContent = text || '';
  }

  function formatHHMM(date = new Date()) {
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
    if (els.submitBtn) {
      els.submitBtn.textContent = authMode === 'signup' ? 'Crear cuenta' : 'Entrar';
    }
    setMessage('');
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
    if (currentUser) {
      const name = getDisplayName(currentUser);
      if (els.btnLabel) els.btnLabel.textContent = name;
      if (els.userLabel) {
        els.userLabel.textContent = currentUser.email
          ? `${name} (${currentUser.email})`
          : name;
      }
      if (els.loggedOutView) els.loggedOutView.hidden = true;
      if (els.loggedInView) els.loggedInView.hidden = false;
      setSyncDot('online');
      document.body.classList.remove('auth-locked');
      if (els.closeBtn) els.closeBtn.hidden = false;
      window.dispatchEvent(new CustomEvent('forja:auth-unlocked'));
    } else {
      if (els.btnLabel) els.btnLabel.textContent = 'Entrar';
      if (els.loggedOutView) els.loggedOutView.hidden = false;
      if (els.loggedInView) els.loggedInView.hidden = true;
      setSyncStatus('');
      setSyncDot('offline');
      updateGateState();
    }
  }

  function openDialog() {
    if (!els.dialog) return;
    setMessage('');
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

  function isNonEmptyNotebookState(obj) {
    return Boolean(obj && typeof obj === 'object' && Object.keys(obj).length > 0);
  }

  // ---------------------------------------------------------------------------
  // Cloud Sync (Push / Pull)
  // ---------------------------------------------------------------------------
  async function pushToCloud({ silent = false } = {}) {
    if (!sb || !currentUser || isSyncing) return false;
    const localState = readLocalState();
    if (!localState) return false;

    isSyncing = true;
    setSyncDot('syncing');
    if (!silent) setSyncStatus('Subiendo cambios…');

    try {
      const { error } = await sb
        .from(TABLE_NAME)
        .upsert(
          {
            user_id: currentUser.id,
            display_name: getDisplayName(currentUser),
            state: localState,
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'user_id' }
        );

      if (error) {
        setSyncDot('error');
        setSyncStatus(`Error al sincronizar: ${error.message}`);
        return false;
      }

      setSyncDot('online');
      setSyncStatus(`Sincronizado ${formatHHMM()}`);
      return true;
    } catch {
      setSyncDot('error');
      setSyncStatus('Sin conexión. Guardado localmente.');
      return false;
    } finally {
      isSyncing = false;
    }
  }

  async function pullFromCloud({ pushIfMissing = false, manual = false } = {}) {
    if (!sb || !currentUser) return false;

    isPulling = true;
    setSyncDot('syncing');
    if (manual) setSyncStatus('Descargando de la nube…');

    try {
      const { data, error } = await sb
        .from(TABLE_NAME)
        .select('state, updated_at')
        .eq('user_id', currentUser.id)
        .maybeSingle();

      if (error) {
        setSyncDot('error');
        setSyncStatus(`Error al leer nube: ${error.message}`);
        return false;
      }

      if (data && isNonEmptyNotebookState(data.state)) {
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(data.state));
          window.dispatchEvent(new CustomEvent('forja:cloud-loaded'));
        } catch {
          setSyncDot('error');
          setSyncStatus('No se pudo guardar localmente.');
          return false;
        }
        setSyncDot('online');
        const stamp = data.updated_at ? formatHHMM(new Date(data.updated_at)) : formatHHMM();
        setSyncStatus(`Sincronizado ${stamp}`);
        return true;
      }

      // No cloud row yet
      if (pushIfMissing) {
        isPulling = false;
        return await pushToCloud({ silent: true });
      }

      setSyncDot('online');
      setSyncStatus('Aún no hay copia en la nube.');
      return false;
    } catch {
      setSyncDot('error');
      setSyncStatus('Sin conexión con la nube.');
      return false;
    } finally {
      isPulling = false;
    }
  }

  function scheduleAutoSync() {
    if (!sb || !currentUser || isPulling) return;
    if (syncTimer) clearTimeout(syncTimer);
    setSyncDot('syncing');
    syncTimer = setTimeout(() => {
      syncTimer = null;
      pushToCloud({ silent: true });
    }, SYNC_DEBOUNCE_MS);
  }

  // ---------------------------------------------------------------------------
  // Auth Actions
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
        const { data, error } = await sb.auth.signUp({
          email,
          password,
          options: {
            data: displayName ? { display_name: displayName } : {},
          },
        });
        if (error) {
          setMessage(error.message || 'No se pudo crear la cuenta.', 'error');
          return;
        }
        if (!data.session) {
          setMessage('Cuenta creada. Revisa tu correo para confirmarla y luego inicia sesión.', 'ok');
          if (els.passwordInput) els.passwordInput.value = '';
          return;
        }
        currentUser = data.user;
        renderAuthState();
        setMessage('Cuenta creada y conectada.', 'ok');
        await pullFromCloud({ pushIfMissing: true });
      } else {
        const { data, error } = await sb.auth.signInWithPassword({ email, password });
        if (error) {
          setMessage('Correo o contraseña incorrectos.', 'error');
          return;
        }
        currentUser = data.user;
        renderAuthState();
        setMessage('Sesión iniciada.', 'ok');
        await pullFromCloud({ pushIfMissing: true });
      }
    } catch {
      setMessage('Error de red al conectar con la nube.', 'error');
    } finally {
      if (els.submitBtn) els.submitBtn.disabled = false;
    }
  }

  async function handleLogout() {
    if (syncTimer) {
      clearTimeout(syncTimer);
      syncTimer = null;
    }
    if (sb) {
      try {
        await sb.auth.signOut();
      } catch {
        // ignore
      }
    }
    currentUser = null;
    renderAuthState();
    setMessage('Sesión cerrada. Tus datos siguen guardados en local.', 'ok');
  }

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
    els.btnSyncNow?.addEventListener('click', () => pushToCloud({ silent: false }));
    els.btnPullCloud?.addEventListener('click', () => pullFromCloud({ pushIfMissing: false, manual: true }));
    els.btnLogout?.addEventListener('click', handleLogout);

    window.addEventListener('forja:state-saved', scheduleAutoSync);
  }

  async function init() {
    setAuthMode('login');
    bindEvents();

    if (!window.supabase || typeof window.supabase.createClient !== 'function') {
      setSyncDot('offline');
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
      setSyncDot('offline');
      return;
    }

    try {
      const { data } = await sb.auth.getSession();
      if (data?.session?.user) {
        currentUser = data.session.user;
        renderAuthState();
        await pullFromCloud({ pushIfMissing: true });
      } else {
        renderAuthState();
      }
    } catch {
      setSyncDot('error');
    }

    sb.auth.onAuthStateChange((event, session) => {
      const nextUser = session?.user || null;
      const changed = nextUser?.id !== currentUser?.id;
      currentUser = nextUser;
      renderAuthState();
      if (changed && currentUser && event === 'SIGNED_IN') {
        pullFromCloud({ pushIfMissing: true });
      }
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
