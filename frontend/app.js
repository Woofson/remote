/**
 * 🐕 Remote — High-Performance Remote Gateway Client
 * Part of the Woofson Suite (CommanderDog, NoteDog, DotDog)
 */

// ================= Terminal Theme (Woofson Golden Amber) =================
const TERMINAL_THEME = {
  background: '#090a0d',
  foreground: '#f4f4f5',
  cursor: '#f59e0b',
  cursorAccent: '#121214',
  selectionBackground: 'rgba(245, 158, 11, 0.35)',
  selectionForeground: '#ffffff',
  selectionInactiveBackground: 'rgba(245, 158, 11, 0.20)',
  black: '#18181b',
  red: '#ef4444',
  green: '#10b981',
  yellow: '#f59e0b',
  blue: '#3b82f6',
  magenta: '#d946ef',
  cyan: '#06b6d4',
  white: '#e4e4e7',
  brightBlack: '#52525b',
  brightRed: '#f87171',
  brightGreen: '#34d399',
  brightYellow: '#fbbf24',
  brightBlue: '#60a5fa',
  brightMagenta: '#e879f9',
  brightCyan: '#22d3ee',
  brightWhite: '#fafafa',
};

// ================= Global State =================
const state = {
  currentUser: null,
  jwtToken: localStorage.getItem('remote_token') || localStorage.getItem('remotedog_token') || '',
  activePaneIndex: 1,
  paneLayout: 1,
  connections: [],
  filesPath: '',
  filesArea: 'my',
  filesWritable: true,
  fsToolbar: { x: null, y: null, hidden: false, min: false, bx: null, by: null },
  panes: {
    1: { id: 1, socket: null, conn: null, type: null, canvas: null, ctx: null, terminal: null, fitAddon: null, resizeObserver: null },
    2: { id: 2, socket: null, conn: null, type: null, canvas: null, ctx: null, terminal: null, fitAddon: null, resizeObserver: null },
    3: { id: 3, socket: null, conn: null, type: null, canvas: null, ctx: null, terminal: null, fitAddon: null, resizeObserver: null },
    4: { id: 4, socket: null, conn: null, type: null, canvas: null, ctx: null, terminal: null, fitAddon: null, resizeObserver: null },
  },
};

// ================= Keyboard Layouts & Hardware Scancodes =================
const KEYBOARD_LAYOUTS = [
  { id: 'no', code: 'no', name: 'Norwegian', flag: '🇳🇴', label: 'NO' },
  { id: 'en_us', code: 'en_us', name: 'English (US)', flag: '🇺🇸', label: 'US' },
  { id: 'en_gb', code: 'en_gb', name: 'English (UK)', flag: '🇬🇧', label: 'GB' },
  { id: 'sv', code: 'sv', name: 'Swedish', flag: '🇸🇪', label: 'SE' },
  { id: 'da', code: 'da', name: 'Danish', flag: '🇩🇰', label: 'DK' },
  { id: 'fi', code: 'fi', name: 'Finnish', flag: '🇫🇮', label: 'FI' },
  { id: 'de', code: 'de', name: 'German', flag: '🇩🇪', label: 'DE' },
  { id: 'fr', code: 'fr', name: 'French', flag: '🇫🇷', label: 'FR' },
  { id: 'es', code: 'es', name: 'Spanish', flag: '🇪🇸', label: 'ES' },
  { id: 'it', code: 'it', name: 'Italian', flag: '🇮🇹', label: 'IT' },
  { id: 'auto', code: 'auto', name: 'Auto-Detect', flag: '🌐', label: 'Auto' },
];

const CODE_TO_SCANCODE = {
  // Row 1 (Esc & Function Keys)
  Escape: [0x01, false],
  F1: [0x3b, false],
  F2: [0x3c, false],
  F3: [0x3d, false],
  F4: [0x3e, false],
  F5: [0x3f, false],
  F6: [0x40, false],
  F7: [0x41, false],
  F8: [0x42, false],
  F9: [0x43, false],
  F10: [0x44, false],
  F11: [0x57, false],
  F12: [0x58, false],

  // Row 2 (Numbers)
  Backquote: [0x29, false],     // § | on NO / ` ~ on US
  Digit1: [0x02, false],
  Digit2: [0x03, false],
  Digit3: [0x04, false],
  Digit4: [0x05, false],
  Digit5: [0x06, false],
  Digit6: [0x07, false],
  Digit7: [0x08, false],
  Digit8: [0x09, false],
  Digit9: [0x0a, false],
  Digit0: [0x0b, false],
  Minus: [0x0c, false],         // + ? on NO / - _ on US
  Equal: [0x0d, false],         // \ ` on NO / = + on US
  Backspace: [0x0e, false],

  // Row 3 (QWERTY top)
  Tab: [0x0f, false],
  KeyQ: [0x10, false],
  KeyW: [0x11, false],
  KeyE: [0x12, false],
  KeyR: [0x13, false],
  KeyT: [0x14, false],
  KeyY: [0x15, false],
  KeyU: [0x16, false],
  KeyI: [0x17, false],
  KeyO: [0x18, false],
  KeyP: [0x19, false],
  BracketLeft: [0x1a, false],   // Å on NO / [ { on US
  BracketRight: [0x1b, false],  // ¨ ^ ~ on NO / ] } on US

  // Row 4 (Home row)
  CapsLock: [0x3a, false],
  KeyA: [0x1e, false],
  KeyS: [0x1f, false],
  KeyD: [0x20, false],
  KeyF: [0x21, false],
  KeyG: [0x22, false],
  KeyH: [0x23, false],
  KeyJ: [0x24, false],
  KeyK: [0x25, false],
  KeyL: [0x26, false],
  Semicolon: [0x27, false],     // Ø on NO / ; : on US
  Quote: [0x28, false],         // Æ on NO / ' " on US
  Backslash: [0x2b, false],     // ' * on NO / \ | on US
  Enter: [0x1c, false],

  // Row 5 (Bottom row)
  ShiftLeft: [0x2a, false],
  IntlBackslash: [0x56, false], // < > | on ISO / European / NO keyboards
  KeyZ: [0x2c, false],
  KeyX: [0x2d, false],
  KeyC: [0x2e, false],
  KeyV: [0x2f, false],
  KeyB: [0x30, false],
  KeyN: [0x31, false],
  KeyM: [0x32, false],
  Comma: [0x33, false],
  Period: [0x34, false],
  Slash: [0x35, false],         // - _ on NO / / ? on US
  ShiftRight: [0x36, false],

  // Bottom Row / Controls
  ControlLeft: [0x1d, false],
  MetaLeft: [0x5b, true],       // Windows / Cmd Left
  AltLeft: [0x38, false],
  Space: [0x39, false],
  AltRight: [0x38, true],       // AltGr
  AltGraph: [0x38, true],       // AltGr alias
  MetaRight: [0x5c, true],
  ContextMenu: [0x5d, true],
  ControlRight: [0x1d, true],

  // Navigation & Editing (Extended E0)
  Insert: [0x52, true],
  Delete: [0x53, true],
  Home: [0x47, true],
  End: [0x4f, true],
  PageUp: [0x49, true],
  PageDown: [0x51, true],
  ArrowUp: [0x48, true],
  ArrowDown: [0x50, true],
  ArrowLeft: [0x4b, true],
  ArrowRight: [0x4d, true],
  PrintScreen: [0x37, true],
  ScrollLock: [0x46, false],
  Pause: [0x45, false],
  NumLock: [0x45, false],

  // Numpad
  Numpad0: [0x52, false],
  Numpad1: [0x4f, false],
  Numpad2: [0x50, false],
  Numpad3: [0x51, false],
  Numpad4: [0x4b, false],
  Numpad5: [0x4c, false],
  Numpad6: [0x4d, false],
  Numpad7: [0x47, false],
  Numpad8: [0x48, false],
  Numpad9: [0x49, false],
  NumpadDecimal: [0x53, false],
  NumpadDivide: [0x35, true],
  NumpadMultiply: [0x37, false],
  NumpadSubtract: [0x4a, false],
  NumpadAdd: [0x4e, false],
  NumpadEnter: [0x1c, true],
};

// ================= API Helper =================
async function apiFetch(url, options = {}) {
  const headers = Object.assign({}, options.headers || {});
  if (state.jwtToken && !headers['Authorization']) {
    headers['Authorization'] = `Bearer ${state.jwtToken}`;
  }
  if (!headers['Content-Type'] && options.body && typeof options.body === 'string') {
    headers['Content-Type'] = 'application/json';
  }
  const res = await fetch(url, Object.assign({}, options, { headers }));
  if (res.status === 403 || res.status === 401 || res.status === 423) {
    res.clone().json().then((d) => {
      if (!d || !d.code) return;
      if (d.code === 'password_change_required') showPasswordRequired();
      else if (d.code === 'two_factor_setup_required') openTwoFactorSetup(true);
      else if (d.code === 'session_locked') lockSession(true);
      else if (d.code === 'session_expired') sessionExpired(d.error);
    }).catch(() => {});
  }
  return res;
}

// ================= Initialization & Lifecycle =================
document.addEventListener('DOMContentLoaded', async () => {
  setupTouchScreen();
  applyCachedTheme();
  loadThemes();
  setupPanels();
  loadAppVersion();
  loadBranding();
  loadPasswordPolicy();
  setupPasswordDialogs();
  setupKeyboardShortcuts();
  setupGlobalDragAndDrop();
  initPaneStyles();
  initPaneTabs();
  initAllPaneKbdBadges();
  try { restoreLayout(localStorage.getItem(LAYOUT_KEY)); } catch (e) {}
  const resetMatch = /^#reset=([A-Za-z0-9_-]+)$/.exec(location.hash);
  if (resetMatch) {
    // Keep the secret out of the address bar and history.
    history.replaceState(null, '', location.pathname + location.search);
    showLoginModal();
    openEmailReset(resetMatch[1]);
    return;
  }
  captureConnectLink();
  captureShareLink();
  await checkAuth();
});

// Version badges read the version from the server (Cargo.toml is the single source of truth).
async function loadAppVersion() {
  try {
    const res = await fetch('api/version');
    if (!res.ok) return;
    state.appVersion = await res.json();
    updateVersionText();
  } catch (e) {}
}

/** Version badges. The login and lock screen corner names Remote and its build while custom branding is on. */
function updateVersionText() {
  const v = state.appVersion;
  if (!v) return;
  const custom = !!(state.branding && state.branding.custom);
  const details = `Remote v${v.version} (Build #${v.build_number} · ${v.build_commit} · ${v.build_timestamp})`;
  document.querySelectorAll('.app-version').forEach((el) => {
    if (el.classList.contains('login-corner-version-link')) {
      el.textContent = custom ? `Remote ${v.version} (Build #${v.build_number})` : `v${v.version}`;
      el.title = `${details} on GitHub`;
    } else {
      el.textContent = `v${v.version}`;
    }
  });
  // About: the exact build, with the commit linked to that code on GitHub.
  const about = document.getElementById('about-build');
  if (about) {
    const commit = String(v.build_commit || '');
    const base = commit.replace(/-dirty$/, '');
    const dirty = commit.endsWith('-dirty');
    const parts = [`Build #${escapeHtml(String(v.build_number))}`];
    if (/^[0-9a-f]{7,40}$/.test(base)) {
      parts.push(`<a href="https://github.com/Woofson/remote/commit/${base}" target="_blank" rel="noopener noreferrer" title="${dirty ? 'Built from this code plus changes that are not pushed yet' : 'This exact code on GitHub'}">${escapeHtml(commit)}</a>`);
    }
    parts.push(`built ${escapeHtml(String(v.build_timestamp || '').replace(/:\d\d UTC$/, ' UTC'))}`);
    about.innerHTML = parts.join(' · ');
  }
}

// ================= Authentication =================
async function checkAuth() {
  if (!state.jwtToken) {
    if (!(await tryHeaderLogin())) showLoginModal();
    return;
  }

  try {
    const res = await fetch('api/auth/me', {
      headers: { Authorization: `Bearer ${state.jwtToken}` },
    });

    if (res.ok) {
      state.currentUser = await res.json();
      continueAfterLogin();
    } else {
      // The saved login is no longer valid: forget it, and say why on the login screen.
      const data = await res.json().catch(() => ({}));
      if (data.code === 'session_expired' && data.error) sessionStorage.setItem('remote_logout_reason', data.error);
      forgetSavedToken();
      if (!(await tryHeaderLogin())) showLoginModal();
    }
  } catch (err) {
    console.error('Auth check error:', err);
    showLoginModal();
  }
}

function renderAvatarElement(el, avatar, fallbackText) {
  if (!el) return;
  const isImage = avatar && (avatar.startsWith('data:image') || avatar.startsWith('http://') || avatar.startsWith('https://') || avatar.startsWith('/'));
  if (isImage) {
    el.innerHTML = `<img src="${avatar}" alt="Avatar" style="width: 100%; height: 100%; object-fit: cover; border-radius: inherit; display: block;">`;
  } else {
    el.innerHTML = '';
    el.textContent = (fallbackText || 'A').toUpperCase();
  }
}

function handleAvatarFileUpload(event) {
  const file = event.target.files?.[0];
  if (!file) return;

  if (!file.type.startsWith('image/')) {
    showToast('Please select a valid image file (JPEG, PNG, WebP)', 'warning');
    return;
  }

  const reader = new FileReader();
  reader.onload = function(e) {
    const img = new Image();
    img.onload = function() {
      const canvas = document.createElement('canvas');
      const targetSize = 160;
      canvas.width = targetSize;
      canvas.height = targetSize;
      const ctx = canvas.getContext('2d');

      const minDim = Math.min(img.width, img.height);
      const startX = (img.width - minDim) / 2;
      const startY = (img.height - minDim) / 2;

      ctx.drawImage(img, startX, startY, minDim, minDim, 0, 0, targetSize, targetSize);

      let dataUri = canvas.toDataURL('image/webp', 0.85);
      if (!dataUri.startsWith('data:image/webp')) {
        dataUri = canvas.toDataURL('image/jpeg', 0.85);
      }

      const avatarInput = document.getElementById('profile-avatar-data');
      const avatarPreview = document.getElementById('profile-modal-avatar');
      if (avatarInput) avatarInput.value = dataUri;
      if (avatarPreview) renderAvatarElement(avatarPreview, dataUri);
      showToast('Profile photo ready! Click "Save Changes" to apply.', 'info');
    };
    img.src = e.target.result;
  };
  reader.readAsDataURL(file);
}

function resetAvatarToDefault() {
  const avatarInput = document.getElementById('profile-avatar-data');
  const avatarPreview = document.getElementById('profile-modal-avatar');
  if (avatarInput) avatarInput.value = '';
  const initial = (state.currentUser?.username?.[0] || 'A').toUpperCase();
  if (avatarPreview) renderAvatarElement(avatarPreview, '', initial);
  showToast('Photo cleared. Click "Save Changes" to apply.', 'info');
}

function updateHeaderProfile(user) {
  if (!user) user = state.currentUser;
  if (!user) return;
  const uname = user.display_name || user.username || 'admin';
  const initial = (user.username?.[0] || 'A').toUpperCase();
  const roleStr = (user.role || 'operator').toUpperCase();
  const avatar = user.avatar_data || '';

  const navName = document.getElementById('nav-user-name');
  if (navName) navName.textContent = uname;
  const navAvatar = document.getElementById('nav-user-avatar');
  if (navAvatar) renderAvatarElement(navAvatar, avatar, initial);
  const navRole = document.getElementById('nav-user-role');
  if (navRole) navRole.textContent = roleStr;

  const menuName = document.getElementById('menu-user-name');
  if (menuName) menuName.textContent = uname;
  const menuEmail = document.getElementById('menu-user-email');
  if (menuEmail) menuEmail.textContent = user.email || `${user.username}@remote.local`;
  const menuAvatar = document.getElementById('menu-avatar-large');
  if (menuAvatar) renderAvatarElement(menuAvatar, avatar, initial);

  const lockName = document.getElementById('lock-screen-name');
  if (lockName) lockName.textContent = uname;
  const lockAvatar = document.getElementById('lock-screen-avatar');
  if (lockAvatar) renderAvatarElement(lockAvatar, avatar, initial);

  const adminItem = document.getElementById('admin-nav-item');
  if (adminItem) {
    adminItem.style.display = user.role === 'admin' ? 'flex' : 'none';
  }
}

function onAuthenticated() {
  state.lastUsername = state.currentUser && state.currentUser.username;
  refreshSessionInfo();
  const prefsLoaded = loadUserTheme();
  const modal = document.getElementById('login-modal');
  if (modal) {
    modal.classList.remove('active');
    modal.style.display = 'none';
  }
  updateHeaderProfile();
  Promise.all([loadConnections(), prefsLoaded, loadLauncherSettings()]).then(restoreRememberedTabs).then(openPendingConnection).then(openPendingShare).then(showLauncherIfIdle).then(maybeStartTour);
  startLoginWatch();
  const serverLocked = !!state.currentUser.locked;
  if (serverLocked || sessionStorage.getItem('remote_session_locked') === 'true') {
    lockSession(serverLocked);
  } else {
    setAppHidden(false);
    showToast(`Welcome back, ${state.currentUser.display_name || state.currentUser.username}!`);
  }
}

// A fresh, slightly different amber glow each time the login or lock screen appears (as in Brum).
function randomizeLoginBackground(targetEl = null) {
  const elements = targetEl ? [targetEl] : [document.getElementById('login-modal'), document.getElementById('session-lock-screen')].filter(Boolean);
  if (!elements.length) return;

  // Admin wallpapers (#30): one picked at random, slightly dimmed so the card stays readable.
  const brand = state.branding || {};
  const walls = brand.wallpaper_urls || [];
  if (walls.length) {
    const url = walls[Math.floor(Math.random() * walls.length)];
    elements.forEach((el) => {
      el.style.backgroundImage = `linear-gradient(rgba(0, 0, 0, 0.35), rgba(0, 0, 0, 0.35)), url("${url}")`;
      el.style.backgroundSize = 'cover';
      el.style.backgroundPosition = 'center';
    });
    return;
  }
  elements.forEach((el) => { el.style.backgroundSize = ''; el.style.backgroundPosition = ''; });
  // Glow colours follow the admin accent colour, if set.
  const rgb = hexToRgb(brand.accent) || [245, 158, 11];
  const shade = (f) => rgb.map((c) => Math.round(c * f)).join(', ');

  const randInt = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;
  const randFloat = (min, max) => (Math.random() * (max - min) + min).toFixed(2);

  const x1 = randInt(10, 35), y1 = randInt(10, 35);
  const x2 = randInt(65, 90), y2 = randInt(65, 90);
  const x3 = randInt(35, 65), y3 = randInt(35, 65);
  const angle = randInt(125, 160);

  const op1 = randFloat(0.12, 0.20);
  const op2 = randFloat(0.09, 0.16);
  const op3 = randFloat(0.05, 0.10);

  const rx1 = randInt(60, 80), ry1 = randInt(45, 65);
  const rx2 = randInt(55, 75), ry2 = randInt(40, 60);
  const circleSize = randInt(450, 650);

  const bgStyle = `
    radial-gradient(ellipse ${rx1}% ${ry1}% at ${x1}% ${y1}%, rgba(${rgb.join(', ')}, ${op1}) 0%, transparent 70%),
    radial-gradient(ellipse ${rx2}% ${ry2}% at ${x2}% ${y2}%, rgba(${shade(0.85)}, ${op2}) 0%, transparent 65%),
    radial-gradient(circle ${circleSize}px at ${x3}% ${y3}%, rgba(${shade(0.45)}, ${op3}) 0%, transparent 100%),
    linear-gradient(${angle}deg, #0e0e11 0%, #15151a 45%, #181512 100%)
  `;

  elements.forEach(el => { el.style.backgroundImage = bgStyle; });
}

// ---- Remembered devices for 2FA: this browser's key per account (kept across sign-outs) ----
const DEVICE_KEYS = 'remote_2fa_devices';

function rememberedDevices() {
  try { return JSON.parse(localStorage.getItem(DEVICE_KEYS)) || {}; } catch (e) { return {}; }
}

/** { key, id } for this account on this browser, or null. */
function rememberedDevice(username) {
  return username ? rememberedDevices()[username.trim().toLowerCase()] || null : null;
}

function rememberedDeviceKey(username) {
  const d = rememberedDevice(username);
  return d ? d.key : null;
}

function saveRememberedDevice(username, key, id) {
  const all = rememberedDevices();
  all[username.trim().toLowerCase()] = { key, id };
  localStorage.setItem(DEVICE_KEYS, JSON.stringify(all));
}

function dropRememberedDevice(username) {
  const all = rememberedDevices();
  delete all[username.trim().toLowerCase()];
  localStorage.setItem(DEVICE_KEYS, JSON.stringify(all));
}

/** Hide or show the app behind the sign-in screens (see body.auth-gate in app.css). */
function setAppHidden(hidden) {
  document.body.classList.toggle('auth-gate', hidden);
}

/** Drop the saved login token (it was refused by the server). */
function forgetSavedToken() {
  state.jwtToken = '';
  localStorage.removeItem('remote_token');
  localStorage.removeItem('remotedog_token');
  for (const path of new Set([cookiePath(), '/'])) {
    document.cookie = `remote_token=; path=${path}; max-age=0; SameSite=Lax`;
  }
}

function showLoginModal() {
  setAppHidden(true);
  const modal = document.getElementById('login-modal');
  modal.classList.add('active');
  modal.style.display = 'flex';
  randomizeLoginBackground(modal);
  state.login2fa = null;
  showLogin2faStep(false);
  document.getElementById('login-error').classList.remove('login-ok-msg');
  const reason = sessionStorage.getItem('remote_logout_reason');
  if (reason) {
    sessionStorage.removeItem('remote_logout_reason');
    const errEl = document.getElementById('login-error');
    errEl.textContent = reason;
    errEl.style.display = 'block';
  }
  setTimeout(() => {
    const userInput = document.getElementById('login-username');
    if (userInput) userInput.focus();
  }, 100);
}

async function fetchAuthProviders() {
  try {
    const res = await fetch('api/auth/providers');
    if (res.ok) {
      const data = await res.json();
      if (data.oidc && data.oidc.enabled) {
        document.getElementById('oidc-login-section').style.display = 'block';
        document.getElementById('oidc-provider-btn-label').textContent = `Sign in with ${data.oidc.provider_name || 'single sign-on'}`;
      } else {
        document.getElementById('oidc-login-section').style.display = 'none';
      }
      const hl = document.getElementById('header-login-section');
      if (hl) hl.style.display = data.header_login && !state.login2fa ? 'block' : 'none';
      state.emailReady = !!data.password_reset;
      const fl = document.getElementById('login-forgot-link');
      if (fl) fl.style.display = data.password_reset && !state.login2fa && !state.loginForgot ? '' : 'none';
    }
  } catch (e) {}
}

/** Behind Authelia/Authentik forward auth: sign in as the user the proxy already checked.
 *  Returns true when signed in. After an explicit log out it waits for a click. */
async function tryHeaderLogin(manual = false) {
  if (!manual && sessionStorage.getItem('remote_no_header_login')) return false;
  try {
    const prov = await fetch('api/auth/providers').then((r) => r.json());
    if (!prov.header_login) return false;
    const res = await fetch('api/auth/header-login', { method: 'POST' });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      if (manual) {
        const errEl = document.getElementById('login-error');
        errEl.textContent = data.error || 'Sign-in through the proxy failed';
        errEl.style.display = 'block';
      }
      return false;
    }
    sessionStorage.removeItem('remote_no_header_login');
    const modal = document.getElementById('login-modal');
    if (modal) { modal.classList.remove('active'); modal.style.display = 'none'; }
    finishLogin(data);
    return true;
  } catch (e) {
    return false;
  }
}

async function handleLoginSubmit() {
  if (state.login2fa) return submitLogin2fa();
  if (state.loginForgot) return submitForgotPassword();
  const username = document.getElementById('login-username').value.trim();
  const password = document.getElementById('login-password').value;
  const errEl = document.getElementById('login-error');
  errEl.style.display = 'none';
  errEl.classList.remove('login-ok-msg');

  if (!username) {
    errEl.textContent = 'Please enter your username';
    errEl.style.display = 'block';
    return;
  }

  try {
    const res = await fetch('api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password, device_key: rememberedDeviceKey(username) }),
    });

    const data = await res.json();
    if (res.ok && data.two_factor_required) {
      // A code was asked although this browser had a key: that key no longer works.
      if (rememberedDeviceKey(username)) dropRememberedDevice(username);
      state.login2fa = { challenge: data.challenge, password, username, rememberDays: data.remember_days || 0 };
      showLogin2faStep(true);
    } else if (res.ok) {
      finishLogin(data, password);
    } else {
      errEl.textContent = data.error || 'Invalid username or password';
      errEl.style.display = 'block';
    }
  } catch (err) {
    errEl.textContent = 'Server connection error. Please try again.';
    errEl.style.display = 'block';
  }
}

/** A login succeeded (password, plus code when 2FA is on): store it and continue. */
function finishLogin(data, password) {
  const previous = state.lastUsername;
  setSessionToken(data.token);
  state.currentUser = data.user;
  state.currentUser.must_change_password = !!data.must_change_password;
  state.currentUser.two_factor_setup_required = !!data.two_factor_setup_required;
  // Panes left open from an expired login belong to that user only.
  if (previous && previous !== data.user.username) {
    stopTabsSaving();
    closeAllFloats();
    for (let i = 1; i <= 4; i++) resetPaneTabs(i);
  }
  if (data.must_change_password) state.loginPassword = password;
  state.login2fa = null;
  showLogin2faStep(false);
  continueAfterLogin();
}

/** After sign-in: a required password change, then required 2FA setup, then the app. */
function continueAfterLogin() {
  const u = state.currentUser || {};
  if (u.must_change_password) showPasswordRequired();
  else if (u.two_factor_setup_required) openTwoFactorSetup(true);
  else onAuthenticated();
}

/** Switch the login card between the password step and the 2FA code step. */
function showLogin2faStep(on) {
  const show = (id, visible) => { const el = document.getElementById(id); if (el) el.style.display = visible ? '' : 'none'; };
  show('login-user-group', !on);
  show('login-pass-group', !on);
  show('login-2fa-group', on);
  show('oidc-login-section', false);
  show('header-login-section', false);
  show('login-forgot-group', false);
  state.loginForgot = false;
  const code = document.getElementById('login-2fa-code');
  if (code) code.value = '';
  const days = on && state.login2fa ? state.login2fa.rememberDays : 0;
  show('login-remember-row', days > 0);
  const remember = document.getElementById('login-remember');
  if (remember) remember.checked = false;
  const rememberText = document.getElementById('login-remember-text');
  if (rememberText && days > 0) rememberText.textContent = `Remember this device for ${days} day${days === 1 ? '' : 's'}`;
  const btn = document.querySelector('#btn-submit-login span');
  if (btn) btn.textContent = on ? 'Verify' : 'Log In';
  document.getElementById('login-error').style.display = 'none';
  if (on) setTimeout(() => code && code.focus(), 30);
  else fetchAuthProviders();
}

function cancelLogin2fa() {
  state.login2fa = null;
  document.getElementById('login-password').value = '';
  showLogin2faStep(false);
  document.getElementById('login-username').focus();
}

async function submitLogin2fa() {
  const errEl = document.getElementById('login-error');
  const code = document.getElementById('login-2fa-code').value.trim();
  errEl.style.display = 'none';
  if (!code) {
    errEl.textContent = 'Enter the code from your authenticator app';
    errEl.style.display = 'block';
    return;
  }
  try {
    const res = await fetch('api/auth/login/2fa', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ challenge: state.login2fa.challenge, code, remember: !!document.getElementById('login-remember')?.checked }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      if (data.device_key) saveRememberedDevice(state.login2fa.username, data.device_key, data.device_id);
      finishLogin(data, state.login2fa.password);
    } else {
      errEl.textContent = data.error || 'That code is not valid';
      errEl.style.display = 'block';
      if (/expired/i.test(data.error || '')) cancelLogin2fa();
      else document.getElementById('login-2fa-code').select();
    }
  } catch (e) {
    errEl.textContent = 'Server connection error. Please try again.';
    errEl.style.display = 'block';
  }
}

/** The login ended (lifetime reached or idle sign-out): ask to sign in again. */
function sessionExpired(message) {
  if (!state.jwtToken) return;
  stopIdleWatch();
  state.lastUsername = state.currentUser && state.currentUser.username;
  forgetSavedToken();
  sessionStorage.removeItem('remote_session_locked');
  const lock = document.getElementById('session-lock-screen');
  if (lock) { lock.classList.remove('active'); lock.style.display = 'none'; }
  showLoginModal();
  const errEl = document.getElementById('login-error');
  if (errEl && message) {
    errEl.textContent = message;
    errEl.style.display = 'block';
  }
}

const handleLogin = (e) => {
  if (e) e.preventDefault();
  handleLoginSubmit();
};

function loginWithOidc() {
  window.location.href = 'api/auth/oidc/login';
}

function logout() {
  stopIdleWatch();
  sessionStorage.setItem('remote_no_header_login', '1');
  if (state.jwtToken) {
    fetch('api/auth/logout', { method: 'POST', headers: { Authorization: `Bearer ${state.jwtToken}` }, keepalive: true }).catch(() => {});
  }
  stopTabsSaving();
  closeAllFloats();
  for (let i = 1; i <= 4; i++) {
    resetPaneTabs(i);
  }
  state.jwtToken = '';
  state.currentUser = null;
  sessionStorage.removeItem('remote_session_locked');
  localStorage.removeItem('remote_token');
  localStorage.removeItem('remotedog_token');
  localStorage.removeItem(LAYOUT_KEY);
  for (const path of new Set([cookiePath(), '/'])) {
    document.cookie = `remote_token=; path=${path}; max-age=0; SameSite=Lax`;
    document.cookie = `remotedog_token=; path=${path}; max-age=0; SameSite=Lax`;
  }
  window.location.reload();
}

function lockSession(serverLocked = false) {
  if (!serverLocked && state.jwtToken) {
    apiFetch('api/auth/lock', { method: 'POST' }).catch(() => {});
  }
  setAppHidden(true);
  const lockEl = document.getElementById('session-lock-screen');
  const alreadyShown = lockEl && lockEl.style.display === 'flex';
  const codeGroup = document.getElementById('lock-2fa-group');
  const remembered = !!(state.sessionPolicy && state.sessionPolicy.remember_2fa_days > 0 && state.currentUser && rememberedDeviceKey(state.currentUser.username));
  const needCode = !remembered && !!(state.sessionPolicy && state.sessionPolicy.lock_requires_2fa && state.currentUser && state.currentUser.two_factor_enabled);
  if (codeGroup) codeGroup.style.display = needCode ? '' : 'none';
  if (alreadyShown) return;
  const menu = document.getElementById('profile-dropdown-menu');
  if (menu) {
    menu.classList.remove('active');
    menu.style.display = 'none';
  }
  const lockScreen = document.getElementById('session-lock-screen');
  if (lockScreen) {
    sessionStorage.setItem('remote_session_locked', 'true');
    const user = state.currentUser;
    const uname = user?.display_name || user?.username || 'admin';
    const initial = (user?.username?.[0] || 'A').toUpperCase();
    const avatar = user?.avatar_data || '';

    const nameEl = document.getElementById('lock-screen-name');
    const avatarEl = document.getElementById('lock-screen-avatar');
    if (nameEl) nameEl.textContent = uname;
    if (avatarEl) renderAvatarElement(avatarEl, avatar, initial);

    randomizeLoginBackground(lockScreen);
    lockScreen.classList.add('active');
    lockScreen.style.display = 'flex';
    const pwdInput = document.getElementById('lock-password');
    if (pwdInput) {
      pwdInput.value = '';
      setTimeout(() => pwdInput.focus(), 50);
    }
  }
  const errEl = document.getElementById('lock-error');
  if (errEl) errEl.style.display = 'none';
}

async function submitUnlockSession() {
  const pwdInput = document.getElementById('lock-password');
  const password = pwdInput ? pwdInput.value : '';
  const errEl = document.getElementById('lock-error');
  if (errEl) errEl.style.display = 'none';

  if (!password) {
    if (errEl) {
      errEl.textContent = 'Please enter your password to unlock.';
      errEl.style.display = 'block';
    }
    return;
  }

  const codeInput = document.getElementById('lock-2fa-code');
  const code = codeInput ? codeInput.value.trim() : '';
  try {
    const res = await apiFetch('api/auth/unlock', {
      method: 'POST',
      body: JSON.stringify({ password, code: code || null, device_key: rememberedDeviceKey(state.currentUser && state.currentUser.username) }),
    });

    if (res.ok) {
      if (codeInput) codeInput.value = '';
      noteActivity(true);
      sessionStorage.removeItem('remote_session_locked');
      const lockScreen = document.getElementById('session-lock-screen');
      if (lockScreen) {
        lockScreen.classList.remove('active');
        lockScreen.style.display = 'none';
      }
      setAppHidden(false);
      if (pwdInput) pwdInput.value = '';
      showToast('Session unlocked', 'success');
      if (sessionStorage.getItem(PENDING_CONNECT_KEY)) {
        openPendingConnection();
        openPendingShare();
        return;
      }

      // Restore focus to active pane
      const p = state.panes[state.activePaneIndex];
      if (p) {
        if (p.terminal) p.terminal.focus();
        else if (p.canvas) p.canvas.focus();
      }
    } else {
      const data = await res.json().catch(() => ({}));
      if (data.code === 'two_factor_required') {
        const g = document.getElementById('lock-2fa-group');
        if (g) g.style.display = '';
        if (codeInput) setTimeout(() => codeInput.focus(), 30);
      }
      if (errEl) {
        errEl.textContent = data.error || 'Incorrect password.';
        errEl.style.display = 'block';
      }
      if (pwdInput) {
        pwdInput.focus();
        pwdInput.select();
      }
    }
  } catch (err) {
    if (errEl) {
      errEl.textContent = 'Failed to verify password with server.';
      errEl.style.display = 'block';
    }
  }
}

function toggleLayoutMenu(e) {
  if (e) e.stopPropagation();
  const profile = document.getElementById('profile-dropdown-menu');
  if (profile) { profile.classList.remove('active'); profile.style.display = 'none'; }
  document.getElementById('layout-dropdown-menu')?.classList.toggle('active');
}

function closeLayoutMenu() {
  document.getElementById('layout-dropdown-menu')?.classList.remove('active');
}

document.addEventListener('click', (e) => {
  if (!e.target.closest('#layout-dropdown-wrapper')) closeLayoutMenu();
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closeLayoutMenu();
});

// ---- Phones: header tools menu (connections, clipboard, files, full window, fullscreen) ----
function toggleHeaderToolsMenu(e) {
  if (e) e.stopPropagation();
  closeLayoutMenu();
  const profile = document.getElementById('profile-dropdown-menu');
  if (profile) { profile.classList.remove('active'); profile.style.display = 'none'; }
  const menu = document.getElementById('header-tools-menu');
  if (!menu) return;
  const fs = document.getElementById('header-tools-fullscreen');
  if (fs) fs.style.display = document.fullscreenEnabled ? '' : 'none';
  menu.classList.toggle('active');
}

function closeHeaderToolsMenu() {
  document.getElementById('header-tools-menu')?.classList.remove('active');
}

document.addEventListener('click', (e) => {
  if (!e.target.closest('.header-tools-wrapper')) closeHeaderToolsMenu();
});

const FS_SHOW_BAR_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="6" rx="3"/><path d="M12 20v-6"/><path d="m9 17 3-3 3 3"/></svg>';
const FS_CENTRE_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="7" y="3" width="10" height="5" rx="2.5"/><path d="M12 21v-9"/><path d="m8 16 4-4 4 4"/></svg>';
const FS_SHRINK_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M3 3l5 5"/><path d="M21 3l-5 5"/><path d="M3 21l5-5"/><path d="M21 21l-5-5"/></svg>';
const KEYBOARD_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="20" height="16" x="2" y="4" rx="2"/><path d="M6 8h.01M10 8h.01M14 8h.01M18 8h.01M8 12h.01M12 12h.01M16 12h.01M7 16h10"/></svg>';

/** Phones: the session bar's extra buttons (files, clipboard, scaling, share, keyboard, full
 *  window, fullscreen) as a list. Each entry presses the hidden button, so it behaves the same. */
function openPaneMoreMenu(e, paneIndex) {
  if (e) { e.preventDefault(); e.stopPropagation(); }
  activatePane(paneIndex);
  const existing = document.getElementById('pane-more-dropdown');
  if (existing) {
    existing.remove();
    if (existing.dataset.pane === String(paneIndex)) return;
  }
  const buttons = [...document.querySelectorAll(`#pane-${paneIndex} .pane-header-right .phone-more`)]
    .filter((b) => b.style.display !== 'none');
  if (!buttons.length) return;
  const popup = document.createElement('div');
  popup.id = 'pane-more-dropdown';
  popup.className = 'pane-settings-dropdown pane-more-menu';
  popup.dataset.pane = String(paneIndex);
  buttons.forEach((btn) => {
    const item = document.createElement('div');
    item.className = 'dropdown-item';
    const svg = btn.querySelector('svg');
    const note = btn.id.endsWith('-kbd-btn') ? btn.textContent.trim() : '';
    item.innerHTML = `${svg ? svg.outerHTML : KEYBOARD_ICON}<span>${escapeHtml(btn.dataset.moreLabel || btn.title)}</span>${note ? `<span class="pane-more-note">${escapeHtml(note)}</span>` : ''}`;
    item.addEventListener('click', (ev) => {
      ev.stopPropagation();
      popup.remove();
      btn.click();
    });
    popup.appendChild(item);
  });
  if (inFsToolbarMode()) {
    // The toolbar's own options in full window and full screen (#54).
    const extra = [[FS_SHRINK_ICON, 'Shrink toolbar to a button', () => setFsToolbarMin(true)]];
    const t = state.fsToolbar;
    if (Number.isFinite(t.x) && Number.isFinite(t.y)) extra.push([FS_CENTRE_ICON, 'Toolbar back to top centre', () => resetFsToolbarPosition()]);
    for (const [icon, label, run] of extra) {
      const item = document.createElement('div');
      item.className = 'dropdown-item';
      item.innerHTML = `${icon}<span>${label}</span>`;
      item.addEventListener('click', (ev) => { ev.stopPropagation(); popup.remove(); run(); });
      popup.appendChild(item);
    }
  }
  (document.fullscreenElement || document.body).appendChild(popup);
  const anchor = e && e.currentTarget && e.currentTarget.getBoundingClientRect ? e.currentTarget.getBoundingClientRect() : { bottom: 80, right: 300 };
  popup.style.top = `${anchor.bottom + 4}px`;
  popup.style.left = `${Math.max(8, anchor.right - 240)}px`;
  popup.style.width = '240px';
  const close = (ev) => {
    if (!document.body.contains(popup)) {
      document.removeEventListener('pointerdown', close, true);
    } else if (!popup.contains(ev.target) && !ev.target.closest(`#pane-${paneIndex} .pane-more-btn`)) {
      popup.remove();
      document.removeEventListener('pointerdown', close, true);
    }
  };
  setTimeout(() => document.addEventListener('pointerdown', close, true), 0);
}

function toggleProfileMenu(e) {
  if (e) e.stopPropagation();
  closeLayoutMenu();
  closeHeaderToolsMenu();
  const menu = document.getElementById('profile-dropdown-menu');
  if (menu) {
    const isVisible = menu.classList.contains('active') || menu.style.display === 'block';
    if (isVisible) {
      menu.classList.remove('active');
      menu.style.display = 'none';
    } else {
      menu.classList.add('active');
      menu.style.display = 'block';
    }
  }
}

document.addEventListener('click', (e) => {
  if (!e.target.closest('.profile-dropdown-wrapper')) {
    const menu = document.getElementById('profile-dropdown-menu');
    if (menu) {
      menu.classList.remove('active');
      menu.style.display = 'none';
    }
  }
});

// ================= Full Window & Fullscreen Toggle System =================
// ================= Full window / full screen toolbar: move and hide =================
// Position is stored as a share of the pane size so it fits any screen; saved on the user profile.
function isFsToolbarKey(e) {
  return e.altKey && !e.ctrlKey && !e.metaKey && (e.key === 't' || e.key === 'T' || e.code === 'KeyT') && inFsToolbarMode();
}

function inFsToolbarMode() {
  const app = document.getElementById('app');
  return !!app && (app.classList.contains('full-window-mode') || app.classList.contains('fullscreen-mode'));
}

function applyFsToolbar(p) {
  state.fsToolbar = { x: null, y: null, hidden: false, min: false, bx: null, by: null, ...(p || {}) };
  const app = document.getElementById('app');
  if (!app) return;
  const t = state.fsToolbar;
  const moved = Number.isFinite(t.x) && Number.isFinite(t.y);
  const bubbleMoved = Number.isFinite(t.bx) && Number.isFinite(t.by);
  app.classList.toggle('fs-bar-moved', moved);
  app.classList.toggle('fs-bar-hidden', !!t.hidden);
  app.classList.toggle('fs-bar-min', !!t.min);
  const pos = [['--fs-bar-x', moved && t.x], ['--fs-bar-y', moved && t.y], ['--fs-bub-x', bubbleMoved && t.bx], ['--fs-bub-y', bubbleMoved && t.by]];
  for (const [prop, v] of pos) {
    if (v === false) app.style.removeProperty(prop);
    else app.style.setProperty(prop, `${v}%`);
  }
  if (t.min) ensureFsBubbles();
}

let fsToolbarSaveTimer = null;
function saveFsToolbar() {
  clearTimeout(fsToolbarSaveTimer);
  fsToolbarSaveTimer = setTimeout(() => {
    if (!state.jwtToken) return;
    const t = state.fsToolbar;
    const moved = Number.isFinite(t.x) && Number.isFinite(t.y);
    const bubbleMoved = Number.isFinite(t.bx) && Number.isFinite(t.by);
    const value = moved || bubbleMoved || t.hidden || t.min
      ? { x: moved ? t.x : null, y: moved ? t.y : null, hidden: !!t.hidden, min: !!t.min, bx: bubbleMoved ? t.bx : null, by: bubbleMoved ? t.by : null }
      : null;
    apiFetch('api/me/preferences', { method: 'PUT', body: JSON.stringify({ fs_toolbar: value }) }).catch(() => {});
  }, 400);
}

function setFsToolbarHidden(hidden) {
  applyFsToolbar({ ...state.fsToolbar, hidden });
  saveFsToolbar();
  if (hidden) showFsToolbarHint();
}

function showFsToolbarHint() {
  showToast('Toolbar hidden. Press Alt+T, or hold the mouse at the top edge of the screen, to show it again.');
}

function startFsToolbarDrag(e) {
  if (e.button !== 0 || !inFsToolbarMode()) return;
  const header = e.currentTarget.closest('.pane-header');
  const box = header && header.offsetParent;
  if (!box) return;
  e.preventDefault();
  e.stopPropagation();
  const boxRect = box.getBoundingClientRect();
  const hRect = header.getBoundingClientRect();
  const grabX = e.clientX - hRect.left;
  const grabY = e.clientY - hRect.top;
  const grip = e.currentTarget;
  grip.setPointerCapture(e.pointerId);
  header.classList.add('fs-bar-dragging');
  const move = (ev) => {
    const maxX = Math.max(0, boxRect.width - hRect.width);
    const maxY = Math.max(0, boxRect.height - hRect.height);
    const x = Math.min(maxX, Math.max(0, ev.clientX - boxRect.left - grabX));
    const y = Math.min(maxY, Math.max(0, ev.clientY - boxRect.top - grabY));
    applyFsToolbar({ ...state.fsToolbar, x: +(x / boxRect.width * 100).toFixed(2), y: +(y / boxRect.height * 100).toFixed(2) });
  };
  const up = () => {
    grip.removeEventListener('pointermove', move);
    grip.removeEventListener('pointerup', up);
    grip.removeEventListener('pointercancel', up);
    header.classList.remove('fs-bar-dragging');
    saveFsToolbar();
  };
  grip.addEventListener('pointermove', move);
  grip.addEventListener('pointerup', up);
  grip.addEventListener('pointercancel', up);
}

function resetFsToolbarPosition(e) {
  if (e) { e.preventDefault(); e.stopPropagation(); }
  applyFsToolbar({ ...state.fsToolbar, x: null, y: null, min: false });
  saveFsToolbar();
}

// ---- Toolbar shrunk to a round button (#54) ----
// Double-click (or double-tap) the grip or an empty spot of the toolbar: the toolbar becomes a
// small movable button. Double-click the button: the toolbar is back. Single click: its menu.
function setFsToolbarMin(min) {
  closeFsBubbleMenu();
  applyFsToolbar({ ...state.fsToolbar, min, hidden: false });
  saveFsToolbar();
}

/** One round button per pane, created on first use. */
function ensureFsBubbles() {
  for (let i = 1; i <= 4; i++) {
    const paneEl = document.getElementById(`pane-${i}`);
    if (!paneEl || paneEl.querySelector(':scope > .fs-bar-bubble')) continue;
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'fs-bar-bubble';
    b.dataset.pane = String(i);
    b.title = isTouchDevice() ? 'Toolbar. Tap: menu. Double-tap: show the toolbar. Drag to move.' : 'Toolbar. Click: menu. Double-click: show the toolbar. Drag to move.';
    b.setAttribute('aria-label', 'Toolbar');
    b.innerHTML = '<img src="assets/icons/remote-160.webp" alt="" draggable="false"/>';
    b.addEventListener('pointerdown', fsBubblePointerDown);
    b.addEventListener('click', (e) => e.stopPropagation());
    b.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openFsBubbleMenu(b); }
    });
    paneEl.appendChild(b);
  }
}

const FS_DOUBLE_MS = 350;
let fsBubbleTap = { time: 0, timer: null };

function fsBubblePointerDown(e) {
  if (e.button !== 0) return;
  const b = e.currentTarget;
  const box = b.offsetParent;
  if (!box) return;
  e.preventDefault();
  e.stopPropagation();
  activatePane(Number(b.dataset.pane));
  const boxRect = box.getBoundingClientRect();
  const bRect = b.getBoundingClientRect();
  const startX = e.clientX;
  const startY = e.clientY;
  let dragging = false;
  b.setPointerCapture(e.pointerId);
  const move = (ev) => {
    if (!dragging && Math.hypot(ev.clientX - startX, ev.clientY - startY) < 6) return;
    if (!dragging) { dragging = true; closeFsBubbleMenu(); b.classList.add('dragging'); }
    const x = Math.min(boxRect.width - bRect.width, Math.max(0, bRect.left - boxRect.left + ev.clientX - startX));
    const y = Math.min(boxRect.height - bRect.height, Math.max(0, bRect.top - boxRect.top + ev.clientY - startY));
    applyFsToolbar({ ...state.fsToolbar, bx: +(x / boxRect.width * 100).toFixed(2), by: +(y / boxRect.height * 100).toFixed(2) });
  };
  const up = (ev) => {
    b.removeEventListener('pointermove', move);
    b.removeEventListener('pointerup', up);
    b.removeEventListener('pointercancel', up);
    b.classList.remove('dragging');
    if (dragging) {
      fsBubbleTap.time = 0;
      saveFsToolbar();
      return;
    }
    if (ev.type === 'pointercancel') return;
    const now = performance.now();
    if (now - fsBubbleTap.time < FS_DOUBLE_MS) {
      clearTimeout(fsBubbleTap.timer);
      fsBubbleTap = { time: 0, timer: null };
      setFsToolbarMin(false);
      return;
    }
    fsBubbleTap.time = now;
    clearTimeout(fsBubbleTap.timer);
    fsBubbleTap.timer = setTimeout(() => { fsBubbleTap.timer = null; openFsBubbleMenu(b); }, FS_DOUBLE_MS);
  };
  b.addEventListener('pointermove', move);
  b.addEventListener('pointerup', up);
  b.addEventListener('pointercancel', up);
}

function closeFsBubbleMenu() {
  const m = document.getElementById('session-tools-menu');
  if (m && m.dataset.bubble) m.remove();
}

function openFsBubbleMenu(bubble) {
  const pane = state.panes[Number(bubble.dataset.pane)];
  if (pane) openSessionToolsMenu(pane, bubble, { bubble: true });
}

// Double-click or double-tap on the grip or an empty spot of the floating toolbar shrinks it.
(() => {
  let last = { time: 0, x: 0, y: 0 };
  let down = null;
  const isSpot = (t) => t instanceof Element && t.closest('.pane-header') && (
    t.closest('.pane-bar-grip')
    || t.matches('.pane-header, .pane-header-left, .pane-header-right, .pane-tabs'));
  document.addEventListener('pointerdown', (e) => {
    down = e.button === 0 && inFsToolbarMode() && isSpot(e.target) ? { x: e.clientX, y: e.clientY } : null;
  }, true);
  document.addEventListener('pointerup', (e) => {
    if (!down) return;
    const still = Math.hypot(e.clientX - down.x, e.clientY - down.y) < 6;
    down = null;
    if (!still) { last.time = 0; return; }
    const now = performance.now();
    if (now - last.time < FS_DOUBLE_MS && Math.hypot(e.clientX - last.x, e.clientY - last.y) < 24) {
      last.time = 0;
      setFsToolbarMin(true);
    } else {
      last = { time: now, x: e.clientX, y: e.clientY };
    }
  }, true);
})();

// Holding the pointer (mouse, pen or finger) at the very top edge for a second brings a hidden toolbar back.
(() => {
  const EDGE_PX = 3;
  const HOLD_MS = 1000;
  let timer = null;
  const cancel = () => { clearTimeout(timer); timer = null; };
  document.addEventListener('pointermove', (e) => {
    if (!state.fsToolbar || !state.fsToolbar.hidden || !inFsToolbarMode() || e.clientY > EDGE_PX) {
      cancel();
      return;
    }
    if (!timer) timer = setTimeout(() => { timer = null; setFsToolbarHidden(false); }, HOLD_MS);
  }, true);
  document.addEventListener('pointerdown', (e) => {
    if (!state.fsToolbar || !state.fsToolbar.hidden || !inFsToolbarMode() || e.clientY > EDGE_PX) return;
    cancel();
    timer = setTimeout(() => { timer = null; setFsToolbarHidden(false); }, HOLD_MS);
  }, true);
  document.addEventListener('pointerup', cancel, true);
  document.addEventListener('pointerleave', cancel, true);
})();

function toggleFullWindow(paneIndex) {
  const app = document.getElementById('app');
  if (!app) return;

  if (paneIndex) {
    const pane = document.getElementById(`pane-${paneIndex}`);
    if (!pane) return;
    const isMax = pane.classList.contains('maximized-pane');
    // Clear maximized on all panes first
    for (let i = 1; i <= 4; i++) {
      document.getElementById(`pane-${i}`)?.classList.remove('maximized-pane');
    }
    if (isMax) {
      app.classList.remove('full-window-mode');
      showToast('Restored standard layout');
    } else {
      activatePane(paneIndex);
      pane.classList.add('maximized-pane');
      app.classList.add('full-window-mode');
      if (state.fsToolbar && state.fsToolbar.hidden) setTimeout(showFsToolbarHint, 1200);
      showToast(`Pane ${paneIndex} Full Window (F10 / Alt+W to restore)`);
    }
  } else {
    // Global Full Window toggle
    const isFull = app.classList.contains('full-window-mode');
    if (isFull) {
      app.classList.remove('full-window-mode');
      for (let i = 1; i <= 4; i++) {
        document.getElementById(`pane-${i}`)?.classList.remove('maximized-pane');
      }
      showToast('Exited Full Window mode');
    } else {
      app.classList.add('full-window-mode');
      showToast('Full Window mode active (F10 / Alt+W to exit)');
      if (state.fsToolbar && state.fsToolbar.hidden) setTimeout(showFsToolbarHint, 1200);
    }
  }

  const btnHeader = document.getElementById('btn-header-fullwindow');
  if (btnHeader) {
    btnHeader.classList.toggle('active', app.classList.contains('full-window-mode'));
  }

  // Trigger resize on visible terminals and canvases
  setTimeout(() => {
    window.dispatchEvent(new Event('resize'));
    for (let i = 1; i <= 4; i++) {
      const p = state.panes[i];
      if (p && p.fitAddon && p.terminal) {
        try { p.fitAddon.fit(); } catch (e) {}
      }
    }
  }, 100);
}

function togglePaneFullWindow(paneIndex) {
  toggleFullWindow(paneIndex);
}

function toggleFullscreen() {
  if (!document.fullscreenElement) {
    document.documentElement.requestFullscreen().catch(() => {
      toggleFullWindow();
    });
  } else {
    document.exitFullscreen().catch(() => {});
  }
}

function togglePaneFullscreen(paneIndex) {
  activatePane(paneIndex);
  const pane = document.getElementById(`pane-${paneIndex}`);
  if (!document.fullscreenElement) {
    if (pane && pane.requestFullscreen) {
      pane.requestFullscreen().catch(() => {
        document.documentElement.requestFullscreen().catch(() => {
          toggleFullWindow(paneIndex);
        });
      });
    } else {
      toggleFullscreen();
    }
  } else {
    document.exitFullscreen().catch(() => {});
  }
}

document.addEventListener('fullscreenchange', () => {
  const app = document.getElementById('app');
  const btnFullscreen = document.getElementById('btn-header-fullscreen');
  const isFs = !!document.fullscreenElement;
  if (app) {
    app.classList.toggle('fullscreen-mode', isFs);
    if (isFs && state.fsToolbar && state.fsToolbar.hidden) setTimeout(showFsToolbarHint, 1200);
  }
  if (btnFullscreen) {
    btnFullscreen.classList.toggle('active', isFs);
  }
  setTimeout(() => {
    window.dispatchEvent(new Event('resize'));
    for (let i = 1; i <= 4; i++) {
      const p = state.panes[i];
      if (p && p.fitAddon && p.terminal) {
        try { p.fitAddon.fit(); } catch (e) {}
      }
    }
  }, 100);
});

function togglePaneScaling(paneIndex) {
  const pane = state.panes[paneIndex];
  if (!pane || !pane.canvas) {
    showToast('Display scaling applies to active graphics sessions (RDP/VNC)');
    return;
  }
  const canvas = pane.canvas;
  const isOriginal = canvas.classList.contains('original-size');
  if (isOriginal) {
    canvas.classList.remove('original-size');
    canvas.classList.add('scaled-fit');
    showToast(`Pane ${paneIndex}: Scaled to fit window`);
  } else {
    canvas.classList.remove('scaled-fit');
    canvas.classList.add('original-size');
    showToast(`Pane ${paneIndex}: Native 1:1 resolution (No scaling)`);
  }
}

// ================= Multi-Pane Layout Controls =================
const LAYOUT_KEY = 'remote_pane_layout';
const VALID_LAYOUTS = ['1', '2', '2h', '3', '4'];
const isPhoneWidth = () => window.innerWidth < 600;

/** Turn a stored value back into a layout id, or null if it is not one. */
function normalizeLayout(v) {
  const str = String(v);
  if (!VALID_LAYOUTS.includes(str)) return null;
  return str === '2h' ? '2h' : parseInt(str, 10);
}

/** Remember the layout for this user (server) and this browser (instant restore). */
let layoutPrefTimer = null;
function saveLayoutPref(layout) {
  try { localStorage.setItem(LAYOUT_KEY, String(layout)); } catch (e) {}
  clearTimeout(layoutPrefTimer);
  layoutPrefTimer = setTimeout(() => {
    if (!state.jwtToken) return;
    apiFetch('api/me/preferences', { method: 'PUT', body: JSON.stringify({ layout: String(layout) }) }).catch(() => {});
  }, 400);
}

/** Apply a saved layout without saving it again. Phones stay on a single pane. */
function restoreLayout(v) {
  const layout = normalizeLayout(v);
  if (layout === null || isPhoneWidth()) return;
  if (String(layout) !== String(state.paneLayout)) setPaneLayout(layout, { save: false });
}

function setPaneLayout(layout, opts = {}) {
  state.paneLayout = layout;
  if (opts.save !== false && !isPhoneWidth()) saveLayoutPref(layout);
  const grid = document.getElementById('viewport-grid');
  if (grid) {
    grid.className = `viewport-grid layout-${layout}`;
  }

  // Update layout menu highlight and the header button's icon/tooltip
  ['1', '2v', '2h', '3', '4'].forEach(id => {
    const item = document.getElementById(`layout-${id}`);
    if (!item) return;
    const isActive = String(layout) === id || (layout === 2 && id === '2v');
    item.classList.toggle('active', isActive);
    if (isActive) {
      const menuBtn = document.getElementById('btn-layout-menu');
      const icon = item.querySelector('.layout-item-icon');
      const label = item.querySelector('.layout-item-label');
      if (menuBtn && icon) menuBtn.innerHTML = icon.innerHTML;
      if (menuBtn && label) menuBtn.title = `Layout: ${label.textContent} (Alt+1 to Alt+4)`;
    }
  });

  const maxPanes = (layout === 1) ? 1 : (layout === 2 || layout === '2v' || layout === '2h') ? 2 : (layout === 3) ? 3 : 4;

  // Sessions in panes this layout hides move as tabs into the panes that stay (#45), live and
  // without reconnecting, instead of running on out of sight: pane 3 goes to pane 1, pane 4 to
  // pane 2. Each receiving pane keeps showing what it showed, unless that was an empty tab.
  let moved = 0;
  const wasActive = state.activePaneIndex;
  for (let i = maxPanes + 1; i <= 4; i++) {
    const tabs = (state.paneTabs && state.paneTabs[i]) || [];
    const keep = tabs.filter(t => t.conn || t.socket || t.lastConn);
    if (!keep.length) continue;
    const to = ((i - 1) % maxPanes) + 1;
    const shown = state.panes[to];
    const keepShown = shown && (shown.conn || shown.socket || shown.lastConn);
    for (const t of keep) { moveTab(t.tabId, to); moved++; }
    if (keepShown && findTab(shown.tabId)) switchTab(shown.tabId);
  }
  if (moved) {
    // The pane that was selected stays selected; a hidden one hands over to where its tabs went.
    activatePane(wasActive <= maxPanes ? wasActive : ((wasActive - 1) % maxPanes) + 1);
    showToast(moved === 1 ? 'Moved 1 session into the remaining panes' : `Moved ${moved} sessions into the remaining panes`);
  }

  // Show/Hide Panes WITHOUT disconnecting background sessions
  for (let i = 1; i <= 4; i++) {
    const paneEl = document.getElementById(`pane-${i}`);
    if (paneEl) {
      const shouldShow = i <= maxPanes;
      paneEl.style.display = shouldShow ? 'flex' : 'none';
      if (shouldShow) {
        const pane = state.panes[i];
        if (pane && pane.fitAddon && pane.terminal) {
          setTimeout(() => {
            try {
              // A size change is reported to the server by the terminal's
              // own resize handler.
              pane.fitAddon.fit();
            } catch (e) {}
          }, 60);
        }
      }
    }
  }

  if (state.activePaneIndex > maxPanes) {
    activatePane(1);
  }
}

// ================= Help, About & Profile Modals =================
/** Help (the profile menu item): opens the Help center (#48). */
function openHelpModal() {
  openHelpCenter();
}

function closeHelpModal() {
  closeHelpCenter();
}

function copyCurrentOriginToClipboard() {
  const origin = window.location.origin;
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(origin).then(() => {
      showToast(`Copied ${origin} to clipboard!`, 'success');
    }).catch(() => {
      uiCopyDialog('Copy origin URL', 'Copy this origin URL for chrome://flags:', origin);
    });
  } else {
    uiCopyDialog('Copy origin URL', 'Copy this origin URL for chrome://flags:', origin);
  }
}

function openAboutModal() {
  const menu = document.getElementById('profile-dropdown-menu');
  if (menu) { menu.classList.remove('active'); menu.style.display = 'none'; }
  const m = document.getElementById('about-modal');
  if (m) { m.classList.add('active'); m.style.display = 'flex'; }
}

function closeAboutModal() {
  const m = document.getElementById('about-modal');
  if (m) { m.classList.remove('active'); m.style.display = 'none'; }
}

function openUserProfileModal() {
  const menu = document.getElementById('profile-dropdown-menu');
  if (menu) { menu.classList.remove('active'); menu.style.display = 'none'; }
  if (state.currentUser) {
    const editUsername = document.getElementById('profile-edit-username');
    if (editUsername) editUsername.textContent = state.currentUser.username || 'user';
    const editRoleBadge = document.getElementById('profile-edit-role-badge');
    if (editRoleBadge) editRoleBadge.textContent = (state.currentUser.role || 'operator').toUpperCase();
    const editAuthType = document.getElementById('profile-edit-auth-type');
    if (editAuthType) editAuthType.textContent = ({ oidc: 'Single sign-on account (OIDC)', ldap: 'Directory account (LDAP / Active Directory)', header: 'Signed in through the reverse proxy' })[state.currentUser.auth_provider] || 'Local Database Account';

    const uInput = document.getElementById('profile-username');
    if (uInput) uInput.value = state.currentUser.username || '';
    const dInput = document.getElementById('profile-display-name');
    if (dInput) dInput.value = state.currentUser.display_name || '';
    const eInput = document.getElementById('profile-email');
    if (eInput) eInput.value = state.currentUser.email || '';
    ['profile-current-password', 'profile-new-password', 'profile-new-password-confirm'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.value = '';
    });
    const pwSection = document.getElementById('profile-password-section');
    if (pwSection) {
      const canChange = state.currentUser.can_change_password ?? state.currentUser.auth_provider === 'local';
      pwSection.style.display = canChange ? '' : 'none';
    }
    const avatarInput = document.getElementById('profile-avatar-data');
    if (avatarInput) avatarInput.value = state.currentUser.avatar_data || '';
    const aPreview = document.getElementById('profile-modal-avatar');
    const initial = (state.currentUser.username?.[0] || 'A').toUpperCase();
    if (aPreview) renderAvatarElement(aPreview, state.currentUser.avatar_data, initial);
    const msgEl = document.getElementById('profile-modal-msg');
    if (msgEl) msgEl.style.display = 'none';
  }
  showPanel('settings-panel', 'account');
}

function closeUserProfileModal() {
  closePersonalSettings();
}

async function handleUpdateProfile(e) {
  e.preventDefault();
  const displayName = document.getElementById('profile-display-name').value.trim();
  const email = document.getElementById('profile-email').value.trim();
  const currentPassword = document.getElementById('profile-current-password').value;
  const newPassword = document.getElementById('profile-new-password').value;
  const newPasswordAgain = document.getElementById('profile-new-password-confirm').value;
  const avatarData = document.getElementById('profile-avatar-data').value;
  const msgEl = document.getElementById('profile-modal-msg');

  const changingPassword = !!(currentPassword || newPassword || newPasswordAgain);
  if (changingPassword) {
    const problem = !currentPassword
      ? 'Enter your current password'
      : passwordProblem(newPassword, newPasswordAgain, state.currentUser.username, currentPassword);
    if (problem) {
      showToast(problem, 'danger');
      return;
    }
  }

  try {
    const payload = {
      display_name: displayName || null,
      email: email || null,
      avatar_data: avatarData || null,
    };
    const res = await apiFetch(`api/users/${state.currentUser.id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
    if (res.ok && changingPassword) {
      const result = await changeOwnPassword(currentPassword, newPassword);
      if (!result.ok) {
        showToast(result.error, 'danger');
        return;
      }
      showToast('Password changed. Other logins have been ended.', 'success');
    }
    if (res.ok) {
      const data = await res.json();
      if (data.user) {
        state.currentUser = Object.assign({}, state.currentUser, data.user);
      } else {
        state.currentUser.display_name = displayName || null;
        state.currentUser.email = email || null;
        state.currentUser.avatar_data = avatarData || null;
      }
      updateHeaderProfile();
      msgEl.textContent = 'Profile updated successfully!';
      msgEl.style.display = 'block';
      showToast(`Profile updated! Nickname set to "${state.currentUser.display_name || state.currentUser.username}"`, 'success');
      setTimeout(() => { closeUserProfileModal(); msgEl.style.display = 'none'; }, 1000);
    } else {
      const d = await res.json();
      showToast(d.error || 'Failed to update profile', 'danger');
    }
  } catch (err) {
    showToast('Error updating profile', 'danger');
  }
}

function activatePane(index) {
  index = paneKey(index);
  state.activePaneIndex = index;
  if (!isFloatKey(index)) state.lastGridPane = index;
  for (let i = 1; i <= 4; i++) {
    const p = document.getElementById(`pane-${i}`);
    if (p) p.classList.toggle('active', i === index);
  }
  document.querySelectorAll('.float-win').forEach((w) => w.classList.toggle('active', w.dataset.key === index));
  const activeInfo = document.getElementById('active-pane-info');
  if (activeInfo) {
    activeInfo.textContent = isFloatKey(index) ? 'Active: floating window' : `Active Pane: ${index}`;
  }

  const activePane = state.panes[index];
  const sftpSection = document.getElementById('sftp-explorer-section');
  if (sftpSection) {
    sftpSection.style.display = (activePane && activePane.conn && activePane.conn.protocol === 'ssh') ? 'block' : 'none';
  }
}

// ================= Connection Management =================
async function loadConnections() {
  try {
    const res = await fetch('api/connections', {
      headers: { Authorization: `Bearer ${state.jwtToken}` },
    });
    if (res.ok) {
      state.connections = await res.json();
      renderConnectionsTable();
      if (launcherVisible()) renderLauncher();
      refreshVmStates();
      refreshInUse();
      loadWebAppsStatus();
    }
  } catch (err) {
    console.error('Failed to load connections:', err);
  }
}

function openConnectionsModal() {
  document.getElementById('connections-modal').style.display = 'flex';
  renderConnectionsTable();
  refreshInUse();
  // Keys go to the window, so typing starts a search (not into a session behind it).
  if (!isTouchDevice()) {
    const box = document.getElementById('connections-box');
    box.tabIndex = -1;
    setTimeout(() => box.focus({ preventScroll: true }), 0);
  }
}

function closeConnectionsModal() {
  document.getElementById('connections-modal').style.display = 'none';
  state.newTabPane = null;
}

const PROTOCOL_ICONS = {
  web: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3a14 14 0 0 1 0 18a14 14 0 0 1 0-18z"/></svg>',
  pool: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="3" width="13" height="9" rx="1.5"/><rect x="9" y="12" width="13" height="9" rx="1.5"/><path d="M6 15v3h3"/><path d="M18 9V6h-3"/></svg>',
  rdp: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="3" width="20" height="14" rx="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/></svg>',
  vnc: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="3" width="20" height="14" rx="2"/><path d="M7 21h10"/><circle cx="12" cy="10" r="2"/></svg>',
  ssh: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="4 17 10 11 4 5"/><line x1="12" y1="19" x2="20" y2="19"/></svg>',
  telnet: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2"/><polyline points="7 10 10 13 7 16"/></svg>',
  local_pty: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="4" width="16" height="16" rx="2"/><path d="M9 9h6v6H9z"/></svg>',
};
const PROTOCOL_LABELS = { rdp: 'RDP', vnc: 'VNC', ssh: 'SSH', telnet: 'Telnet', local_pty: 'Local shell', pool: 'Pool', web: 'Web' };

/** URL for a stored icon reference, or null for the protocol default. */
function iconUrl(ref) {
  if (!ref) return null;
  const [kind, val] = ref.split(':');
  if (kind === 'selfhst' && /^[a-z0-9-]+$/.test(val || '')) return `api/icons/selfhst/${val}.png`;
  if (kind === 'upload' && /^[0-9a-f]{64}$/.test(val || '')) return `api/icons/upload/${val}.png`;
  return null;
}

function connIconHtml(iconRef, protocol, size = '') {
  const url = iconUrl(iconRef);
  const inner = url
    ? `<img src="${url}" alt="" loading="lazy" onerror="this.replaceWith(document.createRange().createContextualFragment(PROTOCOL_ICONS['${protocol in PROTOCOL_ICONS ? protocol : 'ssh'}']))">`
    : (PROTOCOL_ICONS[protocol] || PROTOCOL_ICONS.ssh);
  return `<span class="conn-icon ${size}">${inner}</span>`;
}

function filterConnectionList(filter) {
  const el = document.getElementById('dir-filter-scope');
  if (el) el.value = filter;
  renderConnectionsTable();
}

function onSearchConnections(query) {
  state.connectionSearch = (query || '').toLowerCase().trim();
  renderConnectionsTable();
}

/** The Search button opens (or closes) the card with the search box and the filters. */
function toggleDirSearch(open) {
  const card = document.getElementById('dir-search-card');
  const btn = document.getElementById('dir-search-toggle');
  if (!card || !btn) return;
  const show = typeof open === 'boolean' ? open : card.hidden;
  card.hidden = !show;
  btn.classList.toggle('active', show);
  btn.setAttribute('aria-expanded', String(show));
  if (show) setTimeout(() => document.getElementById('connections-search-input')?.focus(), 30);
}

function clearDirSearch() {
  const input = document.getElementById('connections-search-input');
  if (input) input.value = '';
  state.connectionSearch = '';
  document.getElementById('dir-filter-protocol').value = '';
  document.getElementById('dir-filter-tag').value = '';
  document.getElementById('dir-filter-scope').value = 'all';
  document.getElementById('dir-sort').value = 'name';
  renderConnectionsTable();
}

/** How many filters (and the search text) narrow the list: shown on the Search button. */
function updateDirFilterCount() {
  const n = [
    state.connectionSearch,
    document.getElementById('dir-filter-protocol')?.value,
    document.getElementById('dir-filter-tag')?.value,
    (document.getElementById('dir-filter-scope')?.value || 'all') !== 'all',
  ].filter(Boolean).length;
  const badge = document.getElementById('dir-filter-count');
  if (badge) {
    badge.hidden = n === 0;
    badge.textContent = String(n);
  }
  document.getElementById('dir-search-toggle')?.classList.toggle('filtered', n > 0);
}

function connTags(c) {
  return (c.tags || '').split(',').map((t) => t.trim()).filter(Boolean);
}

function setupDirectory() {
  ['dir-filter-protocol', 'dir-filter-tag', 'dir-filter-scope', 'dir-sort'].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.addEventListener('change', renderConnectionsTable);
  });
  const list = document.getElementById('connections-list');
  if (list) {
    list.addEventListener('click', (e) => {
      const tag = e.target.closest('[data-dir-tag]');
      if (tag) {
        document.getElementById('dir-filter-tag').value = tag.dataset.dirTag;
        renderConnectionsTable();
        return;
      }
      const iu = e.target.closest('[data-in-use]');
      if (iu && isTouchDevice()) { showInUseDetails(iu); return; }
      const btn = e.target.closest('[data-dir-action]');
      if (!btn) {
        // Phones: a tap on a card shows its buttons (and hides those of the card shown before).
        const row = e.target.closest('.dir-row');
        if (row && isPhoneWidth()) {
          const open = !row.classList.contains('open');
          list.querySelectorAll('.dir-row.open').forEach((r) => r.classList.remove('open'));
          row.classList.toggle('open', open);
        }
        return;
      }
      const id = btn.dataset.id;
      if (btn.dataset.dirAction === 'connect') connectToTarget(id);
      if (btn.dataset.dirAction === 'link') showConnectionLink(id);
      if (btn.dataset.dirAction === 'wake') wakeConnection(id);
      if (btn.dataset.dirAction === 'power') openVmPowerMenu(btn, id);
      if (btn.dataset.dirAction === 'edit') openEditConnectionModal(id);
      if (btn.dataset.dirAction === 'duplicate') duplicateConnection(id);
      if (btn.dataset.dirAction === 'delete') deleteConnection(id);
    });
    // Phones: a tap anywhere outside the cards hides the shown card's buttons.
    document.getElementById('connections-box')?.addEventListener('click', (e) => {
      if (!e.target.closest('.dir-row')) list.querySelectorAll('.dir-row.open').forEach((r) => r.classList.remove('open'));
    });
    list.addEventListener('dblclick', (e) => {
      if (isTouchDevice()) return; // a double tap must not connect by accident
      const row = e.target.closest('.dir-row');
      if (row && !e.target.closest('button')) connectToTarget(row.dataset.id);
    });
  }
  makeDraggable(document.getElementById('connections-box'), document.getElementById('connections-header'));
}

function renderConnectionsTable() {
  const listEl = document.getElementById('connections-list');
  if (!listEl) return;
  const conns = state.connections || [];

  // Tag filter options from the current list
  const tagSel = document.getElementById('dir-filter-tag');
  const curTag = tagSel.value;
  const allTags = [...new Set(conns.flatMap(connTags))].sort((a, b) => a.localeCompare(b));
  tagSel.innerHTML = '<option value="">All tags</option>' + allTags.map((t) => `<option value="${escapeHtml(t)}">${escapeHtml(t)}</option>`).join('');
  tagSel.value = allTags.includes(curTag) ? curTag : '';

  const proto = document.getElementById('dir-filter-protocol').value;
  const tag = tagSel.value;
  const scope = document.getElementById('dir-filter-scope').value;
  const sort = document.getElementById('dir-sort').value;
  const q = state.connectionSearch || '';
  updateDirFilterCount();

  const rows = conns
    .filter((c) => !proto || c.protocol === proto)
    .filter((c) => !tag || connTags(c).includes(tag))
    .filter((c) => scope === 'all' || (scope === 'global' ? c.is_global : !c.is_global))
    .filter((c) => !q || `${c.name} ${c.host} ${c.tags || ''} ${c.protocol}`.toLowerCase().includes(q))
    .sort((a, b) => {
      if (sort === 'protocol') return a.protocol.localeCompare(b.protocol) || a.name.localeCompare(b.name);
      if (sort === 'host') return (a.host || '').localeCompare(b.host || '') || a.name.localeCompare(b.name);
      if (sort === 'updated') return (b.updated_at || '').localeCompare(a.updated_at || '');
      return a.name.localeCompare(b.name);
    });

  if (!rows.length) {
    listEl.innerHTML = `<div class="dir-empty">${conns.length ? 'No connections match the filters.' : 'No connections yet. Use the + button to add one.'}</div>`;
    dirHit = null;
    return;
  }

  const pane = connectTargetPane();
  listEl.innerHTML = rows
    .map((c) => {
      const perms = c.user_permissions || {};
      const pool = c.protocol === 'pool' ? poolSettings(c) : null;
      const target = pool
        ? `${pool.members.length} ${PROTOCOL_LABELS[pool.protocol] || pool.protocol} machine${pool.members.length === 1 ? '' : 's'}`
        : c.protocol === 'local_pty' ? 'Remote server' : c.protocol === 'web' ? escapeHtml(webUrlOf(c) || c.host) : `${escapeHtml(c.host)}:${c.port}`;
      const policies = [
        c.view_only ? '<span class="dir-policy" title="View-only">View only</span>' : '',
        c.allow_clipboard === 'disabled' || perms.can_clipboard === false ? '<span class="dir-policy off" title="Clipboard blocked">No clipboard</span>' : '',
        c.allow_transfer === 'disabled' || perms.can_transfer === false ? '<span class="dir-policy off" title="File transfer blocked">No files</span>' : '',
      ].join('');
      const canEdit = perms.can_edit;
      const role = state.currentUser?.role;
      const canDuplicate = canEdit && (role === 'admin' || (role === 'operator' && c.protocol !== 'pool'));
      return `
        <div class="dir-row" data-id="${escapeHtml(c.id)}">
          ${connIconHtml(c.icon, c.protocol)}
          <div class="dir-main">
            <div class="dir-name">${escapeHtml(c.name)} ${connTags(c).map((t) => `<span class="dir-tag" data-dir-tag="${escapeHtml(t)}">${escapeHtml(t)}</span>`).join('')}</div>
            <div class="dir-sub"><span class="pane-protocol-badge">${PROTOCOL_LABELS[c.protocol] || c.protocol}</span><code>${target}</code>${vmStateBadge(c)}${inUseBadge(c)}${connectionAccessLine(c).replace('conn-access-line', 'dir-access')}</div>
          </div>
          <div class="dir-policies">${policies}</div>
          <div class="dir-actions">
            <button class="btn btn-accent btn-sm" data-dir-action="connect" data-id="${escapeHtml(c.id)}" title="Connect in pane ${pane}" ${perms.can_connect === false ? 'disabled' : ''}>Connect</button>
            ${connHasWake(c) && perms.can_connect !== false ? `<button class="dir-icon-btn" data-dir-action="wake" data-id="${escapeHtml(c.id)}" title="Wake: send a Wake-on-LAN packet to start this machine"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2v10"/><path d="M18.4 6.6a9 9 0 1 1-12.77.04"/></svg></button>` : ''}
            ${connVmLink(c) && (state.currentUser?.role === 'admin' || perms.can_power) ? `<button class="dir-icon-btn" data-dir-action="power" data-id="${escapeHtml(c.id)}" title="Virtual machine: start, shut down, reboot or force stop"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/><path d="M12 7v3"/><path d="M14.5 8.2a3 3 0 1 1-5 0"/></svg></button>` : ''}
            <button class="dir-icon-btn" data-dir-action="link" data-id="${escapeHtml(c.id)}" title="Copy link (for bookmarks and shortcuts)"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg></button>
            ${canEdit ? `<button class="dir-icon-btn" data-dir-action="edit" data-id="${escapeHtml(c.id)}" title="Edit"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg></button>` : ''}
            ${canDuplicate ? `<button class="dir-icon-btn" data-dir-action="duplicate" data-id="${escapeHtml(c.id)}" title="Duplicate: a copy with the same settings and saved login, opened for editing"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"/></svg></button>` : ''}
            ${canEdit ? `<button class="dir-icon-btn danger" data-dir-action="delete" data-id="${escapeHtml(c.id)}" title="Delete"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6M14 11v6"/></svg></button>` : ''}
          </div>
        </div>`;
    })
    .join('');
  // Type to find: the best match is highlighted, Enter connects to it.
  if (q) {
    const usable = rows.filter((c) => (c.user_permissions || {}).can_connect !== false);
    const best = usable.find((c) => c.name.toLowerCase().startsWith(q)) || usable[0];
    setDirHit(best ? best.id : null);
  } else {
    setDirHit(null);
  }
}

/** The connection Enter opens while typing in the Connections window. */
let dirHit = null;

function setDirHit(id) {
  dirHit = id;
  document.querySelectorAll('#connections-list .dir-row').forEach((row) => {
    const on = row.dataset.id === id;
    row.classList.toggle('dir-hit', on);
    if (on) row.scrollIntoView({ block: 'nearest' });
  });
}

/** Arrow keys: move the highlight to the next or previous connection that can be opened. */
function moveDirHit(step) {
  const rows = [...document.querySelectorAll('#connections-list .dir-row')]
    .filter((r) => !r.querySelector('[data-dir-action="connect"]')?.disabled);
  if (!rows.length) return;
  const i = rows.findIndex((r) => r.dataset.id === dirHit);
  const next = i < 0 ? (step > 0 ? 0 : rows.length - 1) : Math.min(rows.length - 1, Math.max(0, i + step));
  setDirHit(rows[next].dataset.id);
}

/** Empty the search text (filters stay), for the first Esc. */
function clearDirText() {
  const input = document.getElementById('connections-search-input');
  if (input) input.value = '';
  state.connectionSearch = '';
  renderConnectionsTable();
  if (!isTouchDevice()) document.getElementById('connections-box')?.focus({ preventScroll: true });
}

// Typing in the Connections window searches; arrows move the highlight; Enter connects.
window.addEventListener('keydown', (e) => {
  const modal = document.getElementById('connections-modal');
  if (!modal || topEscLayer() !== modal || e.ctrlKey || e.metaKey || e.altKey) return;
  const input = document.getElementById('connections-search-input');
  const t = e.target;
  const inSearch = t === input;
  const inOtherField = !inSearch && t && t.closest && t.closest('input, select, textarea, [contenteditable="true"]');
  if (inOtherField) return;
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    if (!state.connectionSearch && !dirHit) return;
    e.preventDefault();
    e.stopPropagation();
    moveDirHit(e.key === 'ArrowDown' ? 1 : -1);
  } else if (e.key === 'Enter') {
    if (!dirHit || (!inSearch && t && t.closest && t.closest('button, a'))) return;
    e.preventDefault();
    e.stopPropagation();
    connectToTarget(dirHit);
  } else if (!inSearch && (e.key.length === 1 && e.key !== ' ' || (e.key === 'Backspace' && state.connectionSearch))) {
    e.preventDefault();
    e.stopPropagation();
    toggleDirSearch(true);
    input.value = e.key === 'Backspace' ? input.value.slice(0, -1) : input.value + e.key;
    onSearchConnections(input.value);
    input.focus();
  }
}, true);

function switchConnTab(tab) {
  document.querySelectorAll('.conn-tab').forEach((b) => b.classList.toggle('active', b.dataset.connTab === tab));
  document.querySelectorAll('.conn-section').forEach((s) => s.classList.toggle('active', s.dataset.connSection === tab));
}

function resetConnEditor() {
  switchConnTab('general');
  // Pools (#39) are made by admins only.
  const poolOpt = document.getElementById('conn-proto-pool');
  const admin = !!(state.currentUser && state.currentUser.role === 'admin');
  if (poolOpt) { poolOpt.hidden = !admin; poolOpt.disabled = !admin; }
  document.getElementById('conn-pool-protocol').value = 'rdp';
  document.getElementById('conn-pool-sticky').checked = true;
  document.getElementById('conn-pool-members').innerHTML = '';
  document.querySelectorAll('.conn-tab').forEach((b) => b.classList.remove('has-error'));
  document.querySelectorAll('#connection-edit-form .invalid').forEach((el) => el.classList.remove('invalid'));
  document.getElementById('conn-edit-error').textContent = '';
  document.getElementById('conn-test-result').textContent = '';
  document.getElementById('conn-edit-box').style.transform = '';
}

/** Legacy RDP (#42) is set on this connection. */
function connIsLegacy(c) {
  try { return c.protocol === 'rdp' && JSON.parse(c.settings_json || '{}').rdp_security === 'legacy'; } catch (e) { return false; }
}

/** Security choice for RDP (#42): Legacy shows its warning and hides the TLS-only setting. */
function setRdpSecurity(value) {
  const sel = document.getElementById('conn-rdp-security');
  if (!sel) return;
  if (value) sel.value = value;
  const legacy = sel.value === 'legacy';
  document.getElementById('conn-rdp-legacy-note').style.display = legacy ? '' : 'none';
  document.getElementById('group-rdp-cert').style.display = legacy ? 'none' : '';
}

function setConnIcon(ref) {
  document.getElementById('conn-icon').value = ref || '';
  const preview = document.getElementById('conn-icon-preview');
  const proto = document.getElementById('conn-protocol').value;
  preview.outerHTML = connIconHtml(ref, proto, 'conn-icon-lg').replace('class="conn-icon', 'id="conn-icon-preview" class="conn-icon');
}

/** Single apps (#50): use the icon Windows showed for the app's program as its icon. */
async function useAppIcon() {
  const id = document.getElementById('conn-id').value;
  const url = appIconCache()[id];
  if (!url) return;
  const blob = await (await fetch(url)).blob();
  const icon = await uploadIconFile(new File([blob], 'program.png', { type: 'image/png' }));
  if (icon) {
    setConnIcon(icon);
    markEscDirty('connection-edit-modal');
    showToast('Program icon set; save the connection to keep it', 'success');
  }
}

function openAddConnectionModal() {
  resetConnEditor();
  document.getElementById('conn-icon-app').hidden = true;
  document.getElementById('conn-edit-delete').style.display = 'none';
  document.getElementById('connection-edit-title').textContent = 'New Connection Target';
  fillWakeFields({});
  prepareVmFields(null);
  document.getElementById('group-conn-link').style.display = 'none';
  document.getElementById('conn-id').value = '';
  document.getElementById('conn-name').value = '';
  document.getElementById('conn-protocol').value = 'ssh';
  document.getElementById('conn-host').value = '';
  document.getElementById('conn-port').value = '22';
  document.getElementById('conn-username').value = '';
  document.getElementById('conn-password').value = '';
  document.getElementById('conn-private-key').value = '';
  const certEl = document.getElementById('conn-ssh-certificate');
  if (certEl) certEl.value = '';
  document.getElementById('conn-tags').value = '';
  fillLocalShellSelect('');
  fillWebFields({});

  const isAdm = state.currentUser && state.currentUser.role === 'admin';
  const scopeEl = document.getElementById('conn-is-global');
  if (scopeEl) {
    scopeEl.value = isAdm ? 'true' : 'false';
  }
  const scopeGroup = document.getElementById('group-conn-scope');
  if (scopeGroup) {
    scopeGroup.style.display = isAdm ? 'block' : 'none';
  }
  prepareAssignments(null);

  document.getElementById('conn-allow-clipboard').value = 'bidirectional';
  document.getElementById('conn-allow-transfer').value = 'full';
  setTimeout(() => setConnIcon(''), 0);
  document.getElementById('conn-view-only').value = 'false';

  const ignoreCertEl = document.getElementById('conn-rdp-ignore-cert');
  if (ignoreCertEl) ignoreCertEl.value = 'true';
  setRdpSecurity('auto');
  const domainEl = document.getElementById('conn-rdp-domain');
  if (domainEl) domainEl.value = '';
  const kbdEl = document.getElementById('conn-rdp-keyboard-layout');
  if (kbdEl) kbdEl.value = 'auto';
  for (const id of ['conn-rdp-app-program', 'conn-rdp-app-folder']) { const el = document.getElementById(id); if (el) el.value = ''; }

  const perfPresetEl = document.getElementById('conn-rdp-perf-preset');
  if (perfPresetEl) perfPresetEl.value = 'high_speed';
  const colorDepthEl = document.getElementById('conn-rdp-color-depth');
  if (colorDepthEl) colorDepthEl.value = '32';
  onRdpPresetChanged();

  onProtocolChanged();
  document.getElementById('connection-edit-modal').style.display = 'flex';
}

function openEditConnectionModal(id) {
  const c = state.connections.find(item => item.id === id);
  if (!c) return;
  resetConnEditor();
  document.getElementById('conn-edit-delete').style.display = c.user_permissions && c.user_permissions.can_edit === false ? 'none' : '';
  setTimeout(() => setConnIcon(c.icon || ''), 0);
  // Single apps (#50): the program's own icon, once the app has been opened in this browser.
  document.getElementById('conn-icon-app').hidden = !(isAppConnection(c) && appIconCache()[c.id]);

  document.getElementById('connection-edit-title').textContent = `Edit Target — ${c.name}`;
  document.getElementById('conn-id').value = c.id;
  document.getElementById('conn-name').value = c.name;
  document.getElementById('conn-protocol').value = c.protocol;
  const pool = poolSettings(c);
  if (c.protocol === 'pool' && pool) {
    document.getElementById('conn-pool-protocol').value = pool.protocol || 'rdp';
    document.getElementById('conn-pool-sticky').checked = pool.sticky !== undefined ? !!pool.sticky : pool.protocol === 'rdp';
    // Set after the id is filled in (the pool must not list itself).
    setTimeout(() => renderPoolMembers(pool.members || []), 0);
  }
  document.getElementById('conn-host').value = c.host;
  document.getElementById('conn-port').value = c.port;
  document.getElementById('conn-username').value = c.username || '';
  document.getElementById('conn-password').value = '';
  document.getElementById('conn-private-key').value = '';
  document.getElementById('conn-tags').value = c.tags || '';

  let settings = {};
  try {
    if (c.settings_json) settings = JSON.parse(c.settings_json);
  } catch (err) {}

  const editCertEl = document.getElementById('conn-ssh-certificate');
  if (editCertEl) editCertEl.value = settings.ssh_certificate || settings.certificate || '';
  fillWebFields(settings);
  fillLocalShellSelect(settings.shell || '');

  const isAdm = state.currentUser && state.currentUser.role === 'admin';
  const scopeEl = document.getElementById('conn-is-global');
  if (scopeEl) {
    scopeEl.value = c.is_global ? 'true' : 'false';
  }
  prepareAssignments(c);
  const scopeGroup = document.getElementById('group-conn-scope');
  if (scopeGroup) {
    scopeGroup.style.display = isAdm ? 'block' : 'none';
  }

  document.getElementById('conn-allow-clipboard').value = c.allow_clipboard || 'bidirectional';
  document.getElementById('conn-allow-transfer').value = c.allow_transfer || 'full';
  document.getElementById('conn-view-only').value = c.view_only ? 'true' : 'false';

  const ignoreCertEl = document.getElementById('conn-rdp-ignore-cert');
  if (ignoreCertEl) ignoreCertEl.value = (settings.ignore_cert !== false) ? 'true' : 'false';
  setRdpSecurity(settings.rdp_security === 'legacy' ? 'legacy' : 'auto');
  const domainEl = document.getElementById('conn-rdp-domain');
  if (domainEl) domainEl.value = settings.domain || '';
  const editKbdEl = document.getElementById('conn-rdp-keyboard-layout');
  if (editKbdEl) editKbdEl.value = settings.keyboard_layout || 'auto';
  const appProgEl = document.getElementById('conn-rdp-app-program');
  if (appProgEl) appProgEl.value = settings.app_program || '';
  const appFolderEl = document.getElementById('conn-rdp-app-folder');
  if (appFolderEl) appFolderEl.value = settings.app_folder || '';

  const networkEl = document.getElementById('conn-network');
  if (networkEl) networkEl.value = settings.network === 'lan' ? 'lan' : 'internet';

  const perfPresetEl = document.getElementById('conn-rdp-perf-preset');
  if (perfPresetEl) perfPresetEl.value = settings.perf_preset || 'high_speed';
  const colorDepthEl = document.getElementById('conn-rdp-color-depth');
  if (colorDepthEl) colorDepthEl.value = settings.color_depth ? String(settings.color_depth) : '32';

  const disableWallpaper = document.getElementById('conn-rdp-disable-wallpaper');
  if (disableWallpaper) disableWallpaper.checked = settings.disable_wallpaper !== false;
  const disableWindowDrag = document.getElementById('conn-rdp-disable-window-drag');
  if (disableWindowDrag) disableWindowDrag.checked = settings.disable_window_drag !== false;
  const disableMenuAnim = document.getElementById('conn-rdp-disable-menu-anim');
  if (disableMenuAnim) disableMenuAnim.checked = settings.disable_menu_anim !== false;
  const disableThemes = document.getElementById('conn-rdp-disable-themes');
  if (disableThemes) disableThemes.checked = !!settings.disable_themes;
  const fontSmoothing = document.getElementById('conn-rdp-font-smoothing');
  if (fontSmoothing) fontSmoothing.checked = settings.font_smoothing !== false;
  const driveRedir = document.getElementById('conn-rdp-drive-redirection');
  if (driveRedir) driveRedir.checked = !!settings.enable_drive_redirection;
  const printing = document.getElementById('conn-rdp-printing');
  if (printing) printing.checked = !!settings.enable_printing;
  const mic = document.getElementById('conn-rdp-microphone');
  if (mic) mic.checked = !!settings.enable_microphone;
  const audio = document.getElementById('conn-rdp-audio');
  if (audio) audio.checked = !!settings.enable_audio;
  fillWakeFields(settings);
  prepareVmFields(settings.vm || null);
  document.getElementById('group-conn-link').style.display = '';
  document.getElementById('conn-direct-link').value = connectionLink(c.id);

  onProtocolChanged({ keepPort: true });
  document.getElementById('connection-edit-modal').style.display = 'flex';
}

function closeConnectionEditModal() {
  document.getElementById('connection-edit-modal').style.display = 'none';
}

function onRdpPresetChanged() {
  const presetEl = document.getElementById('conn-rdp-perf-preset');
  if (!presetEl) return;
  const preset = presetEl.value;
  const disableWallpaper = document.getElementById('conn-rdp-disable-wallpaper');
  const disableWindowDrag = document.getElementById('conn-rdp-disable-window-drag');
  const disableMenuAnim = document.getElementById('conn-rdp-disable-menu-anim');
  const disableThemes = document.getElementById('conn-rdp-disable-themes');
  const fontSmoothing = document.getElementById('conn-rdp-font-smoothing');
  const audio = document.getElementById('conn-rdp-audio');

  if (preset === 'high_speed') {
    if (disableWallpaper) disableWallpaper.checked = true;
    if (disableWindowDrag) disableWindowDrag.checked = true;
    if (disableMenuAnim) disableMenuAnim.checked = true;
    if (disableThemes) disableThemes.checked = true;
    if (fontSmoothing) fontSmoothing.checked = false;
    if (audio) audio.checked = false;
  } else if (preset === 'balanced') {
    if (disableWallpaper) disableWallpaper.checked = true;
    if (disableWindowDrag) disableWindowDrag.checked = true;
    if (disableMenuAnim) disableMenuAnim.checked = true;
    if (disableThemes) disableThemes.checked = false;
    if (fontSmoothing) fontSmoothing.checked = true;
    if (audio) audio.checked = false;
  } else if (preset === 'high_quality') {
    if (disableWallpaper) disableWallpaper.checked = false;
    if (disableWindowDrag) disableWindowDrag.checked = false;
    if (disableMenuAnim) disableMenuAnim.checked = false;
    if (disableThemes) disableThemes.checked = false;
    if (fontSmoothing) fontSmoothing.checked = true;
    if (audio) audio.checked = true;
  }
}

/** Fill the local shell's Shell list from the server and select `current`. */
let localShellsCache = null;
async function fillLocalShellSelect(current) {
  const sel = document.getElementById('conn-local-shell');
  if (!sel) return;
  if (current === 'default') current = '';
  const render = (shells) => {
    const list = [...shells];
    if (current && !list.includes(current)) list.push(current);
    sel.innerHTML = '<option value="">Server default</option>' + list
      .map((path) => {
        const name = path.split('/').pop();
        const missing = !shells.includes(path) ? ' (not available)' : '';
        return `<option value="${escapeHtml(path)}">${escapeHtml(name)}${missing} — ${escapeHtml(path)}</option>`;
      })
      .join('');
    sel.value = current || '';
  };
  render(localShellsCache || []);
  if (!localShellsCache) {
    try {
      const res = await apiFetch('api/shells');
      if (res.ok) {
        localShellsCache = (await res.json()).shells || [];
        render(localShellsCache);
      }
    } catch (e) {}
  }
}

// ---- Pools (#39) ----
/** A pool's settings: { protocol, members, sticky }, or null for other connections. */
function poolSettings(conn) {
  try {
    const p = JSON.parse(conn.settings_json || '{}').pool;
    return p && Array.isArray(p.members) ? p : null;
  } catch (e) { return null; }
}

/** A new pool's protocol changed: new machine list; RDP pools keep users on the same machine. */
function onPoolProtocolChanged() {
  renderPoolMembers([]);
  if (!document.getElementById('conn-id').value) {
    document.getElementById('conn-pool-sticky').checked = document.getElementById('conn-pool-protocol').value === 'rdp';
  }
}

/** The machine list in the editor: connections of the chosen protocol, ticked when in the pool. */
function renderPoolMembers(selected) {
  const box = document.getElementById('conn-pool-members');
  if (!box) return;
  const proto = document.getElementById('conn-pool-protocol').value;
  const keep = selected || [...box.querySelectorAll('input:checked')].map((i) => i.value);
  const self = document.getElementById('conn-id').value;
  const list = (state.connections || []).filter((c) => c.protocol === proto && c.id !== self).sort((a, b) => a.name.localeCompare(b.name));
  box.innerHTML = list.length
    ? list.map((c) => `<label class="pool-member"><input type="checkbox" value="${escapeHtml(c.id)}" ${keep.includes(c.id) ? 'checked' : ''}/>
        <span class="pool-member-name">${escapeHtml(c.name)}</span><code>${escapeHtml(c.host)}:${c.port}</code></label>`).join('')
    : `<p class="text-muted text-sm" style="margin:6px 0;">No ${PROTOCOL_LABELS[proto] || proto} connections yet. Add the machines as connections first.</p>`;
}

function onProtocolChanged(opts = {}) {
  const proto = document.getElementById('conn-protocol').value;
  const isPool = proto === 'pool';
  document.getElementById('group-pool').style.display = isPool ? '' : 'none';
  // Tabs that do not apply to this protocol are hidden: Keys only for SSH, Power not for
  // pools and local shells (nothing to switch on), Display not for pools.
  const tabShown = {
    login: proto === 'ssh',
    power: !isPool && proto !== 'local_pty',
    display: !isPool && proto !== 'web',
  };
  for (const [t, shown] of Object.entries(tabShown)) {
    const tab = document.querySelector(`.conn-tab[data-conn-tab="${t}"]`);
    if (tab) tab.style.display = shown ? '' : 'none';
  }
  const activeTab = document.querySelector('.conn-tab.active');
  if (activeTab && activeTab.style.display === 'none') switchConnTab('general');
  if (isPool) {
    const iconVal = document.getElementById('conn-icon');
    if (iconVal && !iconVal.value) setConnIcon('');
    ['group-host', 'group-port', 'group-auth-user', 'group-rdp-conn', 'group-ssh-key', 'group-local-shell', 'group-ssh-cert', 'group-test', 'group-wol', 'group-vm'].forEach((g) => {
      const el = document.getElementById(g);
      if (el) el.style.display = 'none';
    });
    renderPoolMembers();
    return;
  }
  const isLocal = proto === 'local_pty';
  const isSsh = proto === 'ssh';
  const isTelnet = proto === 'telnet';
  const isRdp = proto === 'rdp';
  const isWeb = proto === 'web';

  document.getElementById('group-host').style.display = isLocal || isWeb ? 'none' : 'block';
  document.getElementById('group-port').style.display = isLocal || isWeb ? 'none' : 'block';
  document.getElementById('group-auth-user').style.display = isLocal || isWeb ? 'none' : 'grid';
  document.getElementById('group-web').style.display = isWeb ? 'block' : 'none';
  syncWebProtocolOption();
  document.getElementById('group-ssh-key').style.display = isSsh ? 'block' : 'none';
  const shellGroup = document.getElementById('group-local-shell');
  if (shellGroup) shellGroup.style.display = isLocal ? 'block' : 'none';
  const sshCertGroup = document.getElementById('group-ssh-cert');
  if (sshCertGroup) sshCertGroup.style.display = isSsh ? 'block' : 'none';

  document.getElementById('group-rdp-conn').style.display = isRdp ? 'grid' : 'none';
  const rdpGroup = document.getElementById('group-rdp-settings');
  if (rdpGroup) rdpGroup.style.display = isRdp ? 'flex' : 'none';
  const isDesktop = isRdp || proto === 'vnc';
  const displayNote = document.getElementById('conn-display-note');
  if (displayNote) displayNote.style.display = isDesktop ? 'none' : '';
  const networkGroup = document.getElementById('group-network');
  if (networkGroup) networkGroup.style.display = isDesktop ? '' : 'none';
  const testRow = document.getElementById('group-test');
  if (testRow) testRow.style.display = isLocal || isWeb ? 'none' : '';
  const wolGroup = document.getElementById('group-wol');
  if (wolGroup) wolGroup.style.display = isLocal ? 'none' : '';
  const vmGroup = document.getElementById('group-vm');
  if (vmGroup) vmGroup.style.display = !isLocal && state.currentUser?.role === 'admin' ? '' : 'none';
  const iconVal = document.getElementById('conn-icon');
  if (iconVal && !iconVal.value) setConnIcon('');

  // Default port for the protocol, unless a saved connection is being opened or the port was
  // changed by hand (it used to be reset on every edit, losing custom ports on save).
  const DEFAULT_PORTS = { vnc: '5900', rdp: '3389', ssh: '22', telnet: '23' };
  const portEl = document.getElementById('conn-port');
  if (!opts.keepPort && DEFAULT_PORTS[proto] && (!portEl.value || Object.values(DEFAULT_PORTS).includes(String(portEl.value)))) {
    portEl.value = DEFAULT_PORTS[proto];
  }
}

/** Check the form before saving; marks fields and the tab holding the first problem. */
function validateConnForm() {
  const problems = [];
  const mark = (id, tab, msg) => {
    document.getElementById(id).classList.add('invalid');
    document.querySelector(`.conn-tab[data-conn-tab="${tab}"]`).classList.add('has-error');
    problems.push({ tab, msg, id });
  };
  document.querySelectorAll('#connection-edit-form .invalid').forEach((el) => el.classList.remove('invalid'));
  document.querySelectorAll('.conn-tab').forEach((b) => b.classList.remove('has-error'));

  const proto = document.getElementById('conn-protocol').value;
  if (!document.getElementById('conn-name').value.trim()) mark('conn-name', 'general', 'Give the connection a name');
  if (proto === 'pool') {
    if (!document.querySelector('#conn-pool-members input:checked')) mark('conn-pool-protocol', 'general', 'Tick at least one machine for the pool');
  } else if (proto === 'web') {
    if (!webUrlFromForm()) mark('conn-web-url', 'general', 'Enter the web address, for example https://10.0.0.5:8006');
  } else if (proto !== 'local_pty') {
    const host = document.getElementById('conn-host').value.trim();
    if (!host) mark('conn-host', 'general', 'Enter a host name or address');
    else if (/[\s/]/.test(host)) mark('conn-host', 'general', 'The host must not contain spaces or slashes');
    const port = Number(document.getElementById('conn-port').value);
    if (!Number.isInteger(port) || port < 1 || port > 65535) mark('conn-port', 'general', 'The port must be between 1 and 65535');
    const mac = document.getElementById('conn-wol-mac');
    if (mac && mac.value.trim() && !/^([0-9a-f]{2}[:-]?){5}[0-9a-f]{2}$/i.test(mac.value.trim().replace(/\./g, ''))) {
      mark('conn-wol-mac', 'power', 'The Wake-on-LAN MAC address should look like a4:bb:6d:12:34:56');
    }
  }
  const errEl = document.getElementById('conn-edit-error');
  if (problems.length) {
    errEl.textContent = problems[0].msg;
    switchConnTab(problems[0].tab);
    document.getElementById(problems[0].id).focus();
    return false;
  }
  errEl.textContent = '';
  return true;
}

async function testConnectionTarget() {
  const out = document.getElementById('conn-test-result');
  const host = document.getElementById('conn-host').value.trim();
  const port = Number(document.getElementById('conn-port').value);
  if (!host || !port) {
    out.innerHTML = '<span class="bad">Enter a host and port first</span>';
    return;
  }
  out.textContent = 'Testing…';
  try {
    const res = await apiFetch('api/connections/test', { method: 'POST', body: JSON.stringify({ host, port }) });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) out.innerHTML = `<span class="bad">${escapeHtml(d.error || 'Test failed')}</span>`;
    else if (d.reachable) out.innerHTML = `<span class="ok">Reachable: ${escapeHtml(host)}:${port} answers</span>`;
    else out.innerHTML = `<span class="bad">${escapeHtml(d.error || 'Not reachable')}</span>`;
  } catch (e) {
    out.innerHTML = '<span class="bad">Server connection error</span>';
  }
}

// ---- Wake-on-LAN (#35) ----
function fillWakeFields(settings) {
  const st = settings || {};
  document.getElementById('conn-wol-mac').value = st.wol_mac || '';
  document.getElementById('conn-wol-broadcast').value = st.wol_broadcast || '';
  document.getElementById('conn-wol-port').value = st.wol_port || '';
  document.getElementById('conn-wol-on-connect').checked = !!st.wol_on_connect;
  document.getElementById('conn-wol-wait').value = st.wol_wait || '';
}

function connHasWake(c) {
  try {
    return !!(c.protocol !== 'local_pty' && c.settings_json && JSON.parse(c.settings_json).wol_mac);
  } catch (e) {
    return false;
  }
}

async function wakeConnection(id) {
  const c = state.connections.find((x) => x.id === id);
  const res = await apiFetch(`api/connections/${encodeURIComponent(id)}/wake`, { method: 'POST' });
  if (res.ok) showToast(`Wake-up packet sent to ${c ? c.name : 'the machine'}. It may take a minute to start.`, 'success');
  else showToast(await readError(res, 'Could not send the wake-up packet'), 'danger');
}

async function handleSaveConnection(e) {
  e.preventDefault();
  if (!validateConnForm()) return;
  const id = document.getElementById('conn-id').value;
  const isGlobalVal = document.getElementById('conn-is-global') ? document.getElementById('conn-is-global').value === 'true' : true;

  const connSettings = {
    ssh_certificate: document.getElementById('conn-ssh-certificate') ? document.getElementById('conn-ssh-certificate').value.trim() || null : null,
    ignore_cert: document.getElementById('conn-rdp-ignore-cert') ? document.getElementById('conn-rdp-ignore-cert').value === 'true' : true,
    // Legacy RDP (#42): the old security of Windows XP and Server 2003.
    rdp_security: document.getElementById('conn-protocol').value === 'rdp' && document.getElementById('conn-rdp-security')?.value === 'legacy' ? 'legacy' : null,
    domain: document.getElementById('conn-rdp-domain') ? document.getElementById('conn-rdp-domain').value.trim() || null : null,
    keyboard_layout: document.getElementById('conn-rdp-keyboard-layout') ? document.getElementById('conn-rdp-keyboard-layout').value : 'auto',
    network: document.getElementById('conn-network')?.value === 'lan' ? 'lan' : 'internet',
    perf_preset: document.getElementById('conn-rdp-perf-preset') ? document.getElementById('conn-rdp-perf-preset').value : 'high_speed',
    color_depth: document.getElementById('conn-rdp-color-depth') ? parseInt(document.getElementById('conn-rdp-color-depth').value, 10) : 32,
    disable_wallpaper: document.getElementById('conn-rdp-disable-wallpaper') ? document.getElementById('conn-rdp-disable-wallpaper').checked : true,
    disable_window_drag: document.getElementById('conn-rdp-disable-window-drag') ? document.getElementById('conn-rdp-disable-window-drag').checked : true,
    disable_menu_anim: document.getElementById('conn-rdp-disable-menu-anim') ? document.getElementById('conn-rdp-disable-menu-anim').checked : true,
    disable_themes: document.getElementById('conn-rdp-disable-themes') ? document.getElementById('conn-rdp-disable-themes').checked : false,
    font_smoothing: document.getElementById('conn-rdp-font-smoothing') ? document.getElementById('conn-rdp-font-smoothing').checked : true,
    enable_drive_redirection: document.getElementById('conn-rdp-drive-redirection') ? document.getElementById('conn-rdp-drive-redirection').checked : true,
    enable_audio: document.getElementById('conn-rdp-audio') ? document.getElementById('conn-rdp-audio').checked : false,
    enable_printing: !!document.getElementById('conn-rdp-printing')?.checked,
    enable_microphone: !!document.getElementById('conn-rdp-microphone')?.checked,
    app_program: document.getElementById('conn-protocol').value === 'rdp' ? (document.getElementById('conn-rdp-app-program')?.value.trim() || null) : null,
    app_folder: document.getElementById('conn-protocol').value === 'rdp' ? (document.getElementById('conn-rdp-app-folder')?.value.trim() || null) : null,
    shell: document.getElementById('conn-protocol').value === 'local_pty'
      ? (document.getElementById('conn-local-shell')?.value || null)
      : null,
    // Wake-on-LAN (#35)
    wol_mac: document.getElementById('conn-wol-mac').value.trim() || null,
    wol_broadcast: document.getElementById('conn-wol-broadcast').value.trim() || null,
    wol_port: parseInt(document.getElementById('conn-wol-port').value, 10) || null,
    wol_on_connect: document.getElementById('conn-wol-on-connect').checked,
    wol_wait: parseInt(document.getElementById('conn-wol-wait').value, 10) || null,
  };
  // Virtual machine (#9): only admins set the link; the server keeps it for everyone else.
  if (state.currentUser?.role === 'admin') connSettings.vm = vmFieldValue();
  // Web app (#44): the address, and the certificate the owner chose to trust.
  const webUrl = document.getElementById('conn-protocol').value === 'web' ? webUrlFromForm() : null;
  if (webUrl) {
    connSettings.web_url = webUrl.href;
    connSettings.web_cert = document.getElementById('conn-web-cert').value || null;
    connSettings.web_colors = document.getElementById('conn-web-colors').value || 'follow';
  }

  const isPoolForm = document.getElementById('conn-protocol').value === 'pool';
  if (isPoolForm) {
    connSettings.pool = {
      protocol: document.getElementById('conn-pool-protocol').value,
      members: [...document.querySelectorAll('#conn-pool-members input:checked')].map((i) => i.value),
      sticky: document.getElementById('conn-pool-sticky').checked,
    };
  }
  const payload = {
    name: document.getElementById('conn-name').value.trim(),
    protocol: document.getElementById('conn-protocol').value,
    host: isPoolForm ? '' : webUrl ? webUrl.hostname : document.getElementById('conn-host').value.trim() || 'localhost',
    port: isPoolForm ? 0 : webUrl ? (Number(webUrl.port) || (webUrl.protocol === 'http:' ? 80 : 443)) : parseInt(document.getElementById('conn-port').value, 10) || 22,
    username: document.getElementById('conn-username').value.trim() || null,
    password: document.getElementById('conn-password').value || null,
    private_key: document.getElementById('conn-private-key').value || null,
    tags: document.getElementById('conn-tags').value.trim() || null,
    settings_json: JSON.stringify(connSettings),
    is_global: isGlobalVal,
    allow_clipboard: document.getElementById('conn-allow-clipboard').value,
    allow_transfer: document.getElementById('conn-allow-transfer').value,
    view_only: document.getElementById('conn-view-only').value === 'true',
    icon: document.getElementById('conn-icon').value || null,
  };
  const isAdminUser = state.currentUser && state.currentUser.role === 'admin';
  if (isAdminUser) {
    const owner = document.getElementById('conn-owner').value;
    if (owner) payload.owner_id = owner;
    payload.record_sessions = document.getElementById('conn-record-sessions').checked;
  }

  const url = id ? `api/connections/${id}` : 'api/connections';
  const method = id ? 'PUT' : 'POST';

  try {
    const res = await fetch(url, {
      method,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${state.jwtToken}`,
      },
      body: JSON.stringify(payload),
    });

    if (res.ok) {
      const saved = await res.json().catch(() => ({}));
      const connId = id || saved.id;
      if (isAdminUser && connId) {
        const ok = await saveAssignments(connId);
        if (!ok) return;
      }
      showToast(id ? 'Connection updated!' : 'Connection created!', 'success');
      closeConnectionEditModal();
      await loadConnections();
    } else {
      const err = await res.json();
      showToast(`Error saving connection: ${err.error}`, 'danger');
    }
  } catch (err) {
    showToast(`Failed to save connection: ${err}`, 'danger');
  }
}

/** The editor's Delete button (also how phones delete: the cards have no delete button). */
async function deleteConnectionFromEditor() {
  const id = document.getElementById('conn-id').value;
  if (id && (await deleteConnection(id))) closeConnectionEditModal();
}

/** Copy a connection (the saved password stays on the server), then edit the copy. */
async function duplicateConnection(id) {
  try {
    const res = await fetch(`api/connections/${id}/duplicate`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${state.jwtToken}` },
    });
    if (!res.ok) {
      showToast(await readError(res, 'Could not copy the connection'), 'danger');
      return;
    }
    const copy = await res.json();
    showToast(`Copied as "${copy.name}"`);
    await loadConnections();
    openEditConnectionModal(copy.id);
  } catch (err) {
    showToast(`Could not copy the connection: ${err}`, 'danger');
  }
}

async function deleteConnection(id) {
  const c = (state.connections || []).find((x) => x.id === id);
  if (!(await uiConfirm(`Delete ${c ? `"${c.name}"` : 'this connection'}? This cannot be undone.`, { title: 'Delete connection', okText: 'Delete', danger: true }))) return false;
  try {
    const res = await fetch(`api/connections/${id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${state.jwtToken}` },
    });
    if (res.ok) {
      showToast('Connection deleted');
      await loadConnections();
      return true;
    }
    showToast(await readError(res, 'Could not delete the connection'), 'danger');
  } catch (err) {
    showToast(`Failed to delete connection: ${err}`, 'danger');
  }
  return false;
}

// ================= Direct connection links (#29) =================
// A link like ".../#connect=<id>" opens that saved connection. The link carries
// only the connection id; login and permission checks apply as usual.
const PENDING_CONNECT_KEY = 'remote_pending_connect';
const CONNECT_HASH_RE = /^#connect=([A-Za-z0-9-]{1,64})$/;

function connectionLink(id) {
  return `${location.origin}${location.pathname}#connect=${encodeURIComponent(id)}`;
}

/** Show a connection's direct link, selected, with Copy (and as a real link). */
function showConnectionLink(id) {
  const c = (state.connections || []).find((x) => x.id === id);
  const link = connectionLink(id);
  uiCopyDialog('Direct link', `Opens ${c ? c.name : 'this connection'} directly, for bookmarks and shortcuts. Whoever opens it still signs in and needs access to the connection.`, link, link);
}

function copyEditorLink() {
  const input = document.getElementById('conn-direct-link');
  copyTextToClipboard(input.value, input);
}

/** Take a connect link from the address bar and keep it until the user is in. */
function captureConnectLink() {
  const m = CONNECT_HASH_RE.exec(location.hash);
  if (!m) return false;
  // Stored per tab so it survives a single sign-on redirect.
  sessionStorage.setItem(PENDING_CONNECT_KEY, m[1]);
  history.replaceState(null, '', location.pathname + location.search);
  return true;
}

/** Open the connection from a link once logged in, connections loaded and the screen unlocked. */
function openPendingConnection() {
  const id = sessionStorage.getItem(PENDING_CONNECT_KEY);
  if (!id || !state.currentUser || sessionStorage.getItem('remote_session_locked') === 'true') return;
  sessionStorage.removeItem(PENDING_CONNECT_KEY);
  const conn = (state.connections || []).find((c) => c.id === id);
  if (!conn) {
    showToast('The linked connection does not exist or you have no access to it.', 'warning');
    return;
  }
  if (conn.user_permissions && conn.user_permissions.can_connect === false) {
    showToast(`You are not allowed to connect to ${conn.name}.`, 'warning');
    return;
  }
  // First free pane in the current layout; otherwise the selected pane.
  const l = state.paneLayout;
  const visible = l === 1 || l === '1' ? 1 : (l === 2 || l === '2v' || l === '2h') ? 2 : (l === 3 || l === '3') ? 3 : 4;
  for (let i = 1; i <= visible; i++) {
    if (!state.panes[i].socket) { activatePane(i); break; }
  }
  connectToTarget(conn.id);
}

// A link opened in a tab where Remote is already running only changes the "#" part.
window.addEventListener('hashchange', () => {
  if (captureShareLink()) {
    if (state.currentUser) openPendingShare();
    return;
  }
  if (!captureConnectLink() || !state.currentUser) return;
  loadConnections().then(openPendingConnection);
});

// ================= Remote Gateway WebSocket Tunnel & Protocol Handlers =================
/**
 * Open a connection. Without `opts.session` it goes to the active pane: into its selected tab
 * when that tab has no live session, otherwise into a new tab (#7), so nothing running is
 * closed by accident. With `opts.session` (reconnect) it reuses that exact tab.
 */
function connectToTarget(connectionId, opts = {}) {
  // A shared session (#32) brings its own connection object; a reconnect reuses the tab's.
  const prevConn = opts.session && (opts.session.conn || opts.session.lastConn);
  let conn = opts.conn || (prevConn && prevConn.id === connectionId ? prevConn : null) || state.connections.find(c => c.id === connectionId);
  if (!conn) return;
  // A pool (#39) opens as its machines' protocol; the server picks the machine.
  if (conn.protocol === 'pool') {
    const pool = poolSettings(conn);
    if (!pool) return;
    conn = { ...conn, protocol: pool.protocol, isPool: true };
  }

  hideLauncher();
  // Several apps in one Windows session (#50): an app on the same machine and Windows account
  // as an open app session starts there, instead of a new connection taking that session over.
  const appHost = !opts.session && !opts.conn ? appSessionFor(conn) : null;
  if (appHost) {
    closeConnectionsModal();
    launchAppInSession(appHost, conn);
    return;
  }
  // New sessions go into the grid; with a floating window selected, into the last used pane.
  const target = connectTargetPane();
  const wantNewTab = state.newTabPane === target;
  closeConnectionsModal();
  let pane = opts.session;
  if (!pane) {
    // A remembered tab of this connection in the pane is used rather than adding a second one.
    const remembered = state.paneTabs[target].find(t => t.parked && t.lastConn && t.lastConn.id === connectionId);
    pane = state.panes[target];
    if (remembered) {
      if (remembered !== pane) switchTab(remembered.tabId);
      pane = remembered;
    } else if (pane.socket || pane.parked || (wantNewTab && pane.conn)) {
      pane = addPaneTab(target);
    }
    activatePane(pane.id);
  }
  const paneIndex = pane.id;

  teardownSession(pane);
  const bodyEl = pane.el;
  // Header text belongs to the pane: a session only writes it while its tab is shown.
  const statsEl = {
    set textContent(t) { pane.statsText = t; refreshPaneStats(pane); },
    style: { set color(c) { pane.statsColor = c; refreshPaneStats(pane); } },
  };

  bodyEl.innerHTML = '';
  pane.parked = false;
  pane.conn = conn;
  pane.type = conn.protocol;
  pane.lastError = null;
  pane.endReason = null;
  pane.sessionId = null;
  pane.share = null;
  // App session state (#50): windows, icons and which app each window belongs to.
  pane.appWindows = [];
  pane.appActive = null;
  pane.appTitle = '';
  pane.appOwners = {};
  pane.appIconUrls = {};
  pane.appLaunchQueue = [];
  pane.appLastOwner = null;
  pane.renderAppBar = null;
  pane.statsColor = '';
  pane.status = 'connecting';
  statsEl.textContent = 'Connecting...';
  renderPaneHeader(paneIndex);

  const rect = bodyEl.getBoundingClientRect();
  // A web page (#44) fits the pane exactly, also a narrow phone screen.
  const minW = conn.protocol === 'web' ? 320 : 640;
  const minH = conn.protocol === 'web' ? 240 : 480;
  const initW = Math.min(3840, Math.max(minW, Math.round(rect.width) || 1920));
  const initH = Math.min(2160, Math.max(minH, Math.round(rect.height) || 1080));
  const cols = Math.max(20, Math.floor(initW / 9)) || 120;
  const rows = Math.max(5, Math.floor(initH / 18)) || 32;

  // Relative to the page, so it also works under a sub-path behind a proxy.
  const wsBase = new URL('ws/tunnel/', location.href);
  wsBase.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
  const wsUrl = conn.shareToken
    ? `${new URL(`ws/share/${encodeURIComponent(conn.shareToken)}`, wsBase.href.replace(/ws\/tunnel\/$/, '')).href}?token=${encodeURIComponent(state.jwtToken)}${videoPlayback.ok ? '&video=1' : ''}`
    : `${wsBase.href}${conn.id}?token=${encodeURIComponent(state.jwtToken)}&width=${initW}&height=${initH}&cols=${cols}&rows=${rows}${conn.protocol === 'rdp' ? `&kbd=${encodeURIComponent(effectivePaneKbdLayout(paneIndex))}${videoPlayback.ok ? '&video=1' : ''}` : ''}${conn.protocol === 'web' ? `&dark=${remoteIsDark() ? 1 : 0}` : ''}`;

  const ws = new WebSocket(wsUrl);
  ws.binaryType = 'arraybuffer';
  pane.graphicsScreen = null;
  pane.socket = ws;
  pane.videoInfo = conn.protocol === 'rdp' ? { offer: null, windows: null, playing: false, since: Date.now() } : null;
  if (pane.videoInfo) setTimeout(() => { if (pane.socket === ws) refreshPaneStats(pane); }, 16000);

  const startTime = Date.now();

  ws.onopen = () => {
    ws.openedAt = Date.now();
    // A session that stays up for a minute earns back its automatic reconnects.
    setTimeout(() => { if (pane.socket === ws) pane.autoReconnects = 0; }, 60000);
    const latency = Date.now() - startTime;
    pane.status = 'connected';
    statsEl.textContent = `${latency} ms`;
    renderPaneTabs(pane.id);
    showToast(`Connected to ${conn.name} [${isFloatKey(pane.id) ? 'window' : `Pane ${pane.id}`}]`);
    // Microphone (#37): ask for permission now; it is only used while Windows records.
    if (conn.protocol === 'rdp' && !conn.shareToken && connSetting(conn, 'enable_microphone')) prepareMic(pane);

    if (conn.protocol === 'ssh' && conn.allow_transfer !== 'disabled' && !(conn.user_permissions && !conn.user_permissions.can_transfer)) {
      if (conn.has_password || conn.has_private_key) {
        loadSftpDirectory(pane.id, '.');
      } else {
        showSftpNote('File browsing needs a saved password or key for this connection.');
      }
    }
  };

  ws.onerror = (e) => {
    statsEl.textContent = 'Error';
    showToast(`Connection error on ${conn.name}`, 'danger');
  };

  ws.onclose = (ev) => {
    // Dropped by the network or a proxy (not closed by either side) after the desktop was up:
    // reconnect a few times on its own; Windows and VNC keep the desktop running meanwhile.
    const dropped = ev && ev.code === 1006 && pane.socket === ws && ws.openedAt && Date.now() - ws.openedAt > 10000;
    // Closed by the session relay (#32): the share ended, was cancelled, or the owner removed us.
    if (ev && ev.code === 4000 && ev.reason) pane.endReason = ev.reason;
    const retry = dropped && !pane.endReason && (conn.protocol === 'rdp' || conn.protocol === 'vnc' || conn.protocol === 'web') && (pane.autoReconnects || 0) < 3;
    if (pane.authPending) {
      pane.authPending = false;
      closeUiDialog(null);
    }
    // Single app (#11): Windows ends the session when the last window of the app closes.
    // Another connection to the same Windows account takes over the session: say so plainly.
    const takenOver = !!pane.endReason && !pane.lastError && /another user connected/i.test(pane.endReason);
    if (takenOver) pane.endReason = 'This Windows account was opened from another place, which took over the session';
    const appClosed = !!pane.endReason && !pane.lastError && !takenOver && !conn.shareToken && isAppConnection(conn);
    pane.status = 'disconnected';
    statsEl.textContent = appClosed ? 'Closed' : 'Disconnected';
    statsEl.style.color = 'var(--woofson-danger, #ef4444)';
    renderPaneTabs(pane.id);
    showToast(appClosed ? `${conn.name} was closed` : `Disconnected from ${conn.name}`);

    // Free canvas/terminal resources and clean up pane state
    if (pane.resizeObserver) {
      pane.resizeObserver.disconnect();
      pane.resizeObserver = null;
    }
    if (pane.terminal) {
      try {
        pane.terminal.dispose();
      } catch (e) {}
      pane.terminal = null;
      pane.fitAddon = null;
    }
    if (pane.canvas) {
      pane.canvas = null;
      pane.ctx = null;
    }
    pane.socket = null;

    const errBanner = pane.lastError
      ? `<div style="max-width: 480px; margin-top: 6px; padding: 8px 12px; background: rgba(239, 68, 68, 0.12); border: 1px solid rgba(239, 68, 68, 0.35); border-radius: 6px; color: #fca5a5; font-size: 11px; line-height: 1.4; font-family: var(--font-mono, monospace); word-break: break-word;">${escapeHtml(pane.lastError)}</div>`
      : appClosed
        ? '<div class="session-end-note">The app was closed, so Windows ended the session.</div>'
      : pane.endReason
        ? `<div class="session-end-note">${conn.shareToken ? escapeHtml(pane.endReason) : `Ended by the remote computer (${escapeHtml(pane.endReason)}).`}</div>`
        : '';

    // Display a clean Reconnect banner
    bodyEl.innerHTML = `
      <div class="pane-empty-state" style="padding: 24px; text-align: center; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 12px; height: 100%;">
        <div class="empty-icon" style="opacity: 0.8;">
          <img src="assets/icons/remote-160.webp" alt="Remote" class="empty-brand-img" style="filter: grayscale(30%); width: 44px; height: 44px;" />
        </div>
        <div style="display: flex; flex-direction: column; align-items: center;">
          <h3 style="margin: 0 0 4px 0; font-size: 14px; font-weight: 700; color: var(--woofson-text);">${appClosed ? 'App closed' : 'Session Disconnected'}</h3>
          <p style="margin: 0; font-size: 11px; color: var(--woofson-text-muted);">Disconnected from <strong style="color: var(--woofson-accent);">${escapeHtml(conn.name)}</strong>${conn.shareToken ? '' : ` (${escapeHtml(conn.host)}:${conn.port})`}</p>
          ${errBanner}
        </div>
        <div style="display: flex; gap: 8px; flex-wrap: wrap; justify-content: center; margin-top: 4px;">
          <button class="btn btn-primary" onclick="event.stopPropagation(); reconnectTab(${pane.tabId})" style="display: flex; align-items: center; gap: 6px; font-weight: 600; padding: 6px 14px; font-size: 12px;">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21.5 2v6h-6M21.34 15.57a10 10 0 1 1-.57-8.38l5.67-5.67"/></svg>
            ${appClosed ? `Open ${escapeHtml(conn.name)} again` : `Reconnect to ${escapeHtml(conn.name)}`}
          </button>
          <button class="btn btn-secondary" onclick="openConnectionsModal()" style="display: flex; align-items: center; gap: 6px; padding: 6px 12px; font-size: 12px;">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7"></rect><rect x="14" y="3" width="7" height="7"></rect><rect x="14" y="14" width="7" height="7"></rect><rect x="3" y="14" width="7" height="7"></rect></svg>
            Switch Target
          </button>
          <button class="btn btn-secondary" onclick="event.stopPropagation(); clearTab(${pane.tabId})" style="display: flex; align-items: center; gap: 6px; padding: 6px 10px; font-size: 12px; opacity: 0.8;">
            ✕ Clear
          </button>
        </div>
      </div>
    `;

    if (retry) {
      pane.autoReconnects = (pane.autoReconnects || 0) + 1;
      const delay = [2, 5, 10][pane.autoReconnects - 1];
      const note = document.createElement('p');
      note.className = 'reconnect-note';
      note.textContent = `Connection lost. Reconnecting in ${delay} s (attempt ${pane.autoReconnects} of 3)…`;
      bodyEl.querySelector('.pane-empty-state')?.prepend(note);
      setTimeout(() => {
        // Only if the pane is still showing this disconnected session.
        if (pane.socket || pane.conn !== conn || !document.body.contains(note)) return;
        connectToTarget(conn.id, { session: pane });
      }, delay * 1000);
    }
  };

  // Branch by Protocol
  if (conn.protocol === 'vnc' || conn.protocol === 'rdp' || conn.protocol === 'web') {
    setupGraphicsProtocol(pane, ws, bodyEl);
  } else {
    setupTerminalProtocol(pane, ws, bodyEl);
  }
}

const TERMINAL_FONT_FAMILY = '"JetBrainsMono Nerd Font", "JetBrains Mono", "Symbols Nerd Font Mono", "Fira Code", monospace';

function terminalFontLoaded() {
  try {
    return document.fonts.check('13px "JetBrainsMono Nerd Font"') &&
      document.fonts.check('13px "Symbols Nerd Font Mono"');
  } catch (e) {
    return true;
  }
}

let terminalFontPromise = null;
function loadTerminalFont() {
  if (!terminalFontPromise) {
    try {
      terminalFontPromise = Promise.all([
        document.fonts.load('13px "JetBrainsMono Nerd Font"'),
        document.fonts.load('13px "Symbols Nerd Font Mono"'),
      ]).catch(() => {});
    } catch (e) {
      terminalFontPromise = Promise.resolve();
    }
  }
  return terminalFontPromise;
}
// Start fetching the terminal font right away so it is usually ready
// before the first terminal opens.
loadTerminalFont();

function setupTerminalProtocol(pane, ws, bodyEl) {
  const container = document.createElement('div');
  container.className = 'pane-terminal-container';
  bodyEl.appendChild(container);

  // Initialize xterm.js
  const fontReadyAtOpen = terminalFontLoaded();
  const term = new Terminal({
    cursorBlink: true,
    cursorStyle: 'block',
    fontSize: termFontSize(),
    fontFamily: TERMINAL_FONT_FAMILY,
    lineHeight: 1.2,
    letterSpacing: 0,
    allowProposedApi: true,
    scrollback: 10000,
    theme: terminalThemeFor(currentThemeDef()),
    // The PTY already turns line feeds into CR+LF where needed; rewriting
    // them again breaks cursor movement in full-screen apps (tmux, editors).
    convertEol: false,
  });

  // Fit Addon (not for viewers of a shared terminal: the owner's size is used, #32)
  const sharedView = !!(pane.conn && pane.conn.shareToken);
  const FitAddonClass = (window.FitAddon && window.FitAddon.FitAddon) || window.FitAddon;
  let fitAddon = null;
  if (FitAddonClass && !sharedView) {
    fitAddon = new FitAddonClass();
    term.loadAddon(fitAddon);
  }

  // Web Links Addon
  const WebLinksAddonClass = (window.WebLinksAddon && window.WebLinksAddon.WebLinksAddon) || window.WebLinksAddon;
  if (WebLinksAddonClass) {
    term.loadAddon(new WebLinksAddonClass());
  }

  term.open(container);
  // Alt+T belongs to Remote (toolbar) in full window / full screen; keep it out of the shell.
  term.attachCustomKeyEventHandler((ev) => {
    if (isFsToolbarKey(ev)) return false;
    // Ctrl+Shift+plus / minus / 0: text size (kept out of the shell).
    const step = termFontShortcut(ev);
    if (step === null) return true;
    if (ev.type === 'keydown') {
      ev.preventDefault();
      setTermFontSize(step === 0 ? TERM_FONT_DEFAULT : termFontSize() + step);
      showTermSizeHint(pane);
    }
    return false;
  });
  pane.terminal = term;
  pane.fitAddon = fitAddon;

  // Fit initial size
  if (fitAddon) {
    try {
      fitAddon.fit();
    } catch (e) {}
  }

  // Send window resize event to WebSocket (only when the size really changed,
  // so full-screen apps are not asked to redraw for nothing)
  let lastSentCols = 0;
  let lastSentRows = 0;
  function sendTerminalResize(cols, rows) {
    if (ws.readyState !== WebSocket.OPEN || sharedView) return;
    if (cols === lastSentCols && rows === lastSentRows) return;
    lastSentCols = cols;
    lastSentRows = rows;
    ws.send(JSON.stringify({
      type: 'resize',
      cols: cols,
      rows: rows,
    }));
  }

  // Handle incoming data from WebSocket
  ws.onmessage = (e) => {
    if (typeof e.data === 'string') {
      try {
        const msg = JSON.parse(e.data);
        if (handleSessionMeta(pane, msg, term)) return;
        if (msg.type === 'waking') {
          const name = pane.conn ? pane.conn.name : 'the machine';
          const what = msg.via === 'vm' ? (msg.resume ? 'Resuming' : 'Starting') : 'Waking up';
          term.write(`\r\n\x1b[33m${what} ${name}… (waiting up to ${msg.seconds} seconds)\x1b[0m\r\n`);
          return;
        }
        if (msg.type === 'error') {
          pane.lastError = msg.message;
          term.write(`\r\n\x1b[31m[Remote Error]: ${msg.message}\x1b[0m\r\n`);
          return;
        } else if (msg.type === 'auth_required') {
          askSessionPassword(pane, ws, msg);
          return;
        } else if (msg.type === 'clipboard_sync') {
          if (!pane.conn || (pane.conn.allow_clipboard !== 'disabled' && pane.conn.allow_clipboard !== 'host_to_remote')) {
            onRemoteClipboardSync(msg.text);
          }
          return;
        }
      } catch (err) {
        // Plain text data
      }
      term.write(e.data);
    } else if (e.data instanceof ArrayBuffer) {
      term.write(new Uint8Array(e.data));
    } else if (e.data instanceof Blob) {
      e.data.arrayBuffer().then(buf => term.write(new Uint8Array(buf)));
    }
  };

  // Clipboard paste into terminal
  container.addEventListener('paste', (e) => {
    e.preventDefault();
    if (pane.conn && (pane.conn.view_only || pane.conn.allow_clipboard === 'disabled' || pane.conn.allow_clipboard === 'remote_to_host')) {
      showToast('Clipboard paste blocked by connection policy', 'warning');
      return;
    }
    const text = (e.clipboardData || window.clipboardData)?.getData('text');
    if (text && ws.readyState === WebSocket.OPEN) {
      ws.send(text);
    }
  });

  // On user input in terminal -> send to WebSocket
  term.onData((data) => {
    if (ws.readyState !== WebSocket.OPEN) return;
    if (pane.conn && pane.conn.view_only) return;
    ws.send(applyTerminalTouchMods(pane, data));
  });

  // Phones and tablets (#33): key bar with Esc, Tab, Ctrl, Alt, arrows and F-keys.
  setupTerminalKeybar(pane, ws, term, bodyEl);

  term.onResize(({ cols, rows }) => {
    sendTerminalResize(cols, rows);
  });

  term.onSelectionChange(() => {
    const sel = term.getSelection();
    if (sel && sel.trim().length > 0) {
      const autoClip = document.getElementById('chk-auto-clip')?.checked;
      const bufEl = document.getElementById('clipboard-buffer');
      if (bufEl) bufEl.value = sel;
      if (autoClip && navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(sel).catch(() => {});
      }
    }
  });

  // ResizeObserver for dynamic terminal resizing
  let resizeDebounceTimer = null;
  const resizeObserver = new ResizeObserver((entries) => {
    clearTimeout(resizeDebounceTimer);
    resizeDebounceTimer = setTimeout(() => {
      if (fitAddon && term.element && term.element.parentElement) {
        if (entries && entries.length > 0) {
          const cr = entries[0].contentRect;
          if (cr.width < 50 || cr.height < 50) return;
        }
        try {
          fitAddon.fit();
          sendTerminalResize(term.cols, term.rows);
        } catch (e) {}
      }
    }, 60);
  });

  resizeObserver.observe(bodyEl);
  pane.resizeObserver = resizeObserver;

  // A new text size: refit now, tell the server once the size settles (pinching changes it often).
  let fontResizeTimer = null;
  pane.refitTerminal = () => {
    if (!fitAddon) return;
    try { fitAddon.fit(); } catch (e) { return; }
    clearTimeout(fontResizeTimer);
    fontResizeTimer = setTimeout(() => sendTerminalResize(term.cols, term.rows), 150);
  };
  if (isTouchDevice()) setupTerminalPinch(pane, container);

  // If the terminal font finished loading after the terminal opened, the
  // character size was measured with a fallback font. Re-measure and refit.
  if (!fontReadyAtOpen) {
    loadTerminalFont().then(() => {
      if (pane.terminal !== term) return;
      try {
        term.options.fontFamily = TERMINAL_FONT_FAMILY + ' ';
        term.options.fontFamily = TERMINAL_FONT_FAMILY;
        if (fitAddon) {
          fitAddon.fit();
          sendTerminalResize(term.cols, term.rows);
        }
      } catch (e) {}
    });
  }

  // Tell the server the real size as soon as the connection is open. Behind a slow proxy the
  // early size messages are sent before that and dropped, and the shell would keep a rough
  // first guess: full-screen programs (tmux, editors) then draw outside the visible area.
  ws.addEventListener('open', () => {
    try {
      if (fitAddon) fitAddon.fit();
    } catch (e) {}
    lastSentCols = 0;
    lastSentRows = 0;
    sendTerminalResize(term.cols, term.rows);
  });

  // Initial resize notification and focus after render
  setTimeout(() => {
    if (fitAddon) {
      try {
        fitAddon.fit();
        sendTerminalResize(term.cols, term.rows);
      } catch (e) {}
    }
    term.focus();
  }, 100);
}

// Video from Windows (#52): whether this browser can play H.264. Browsers offer the video
// decoder on secure (HTTPS) pages only; elsewhere desktops keep the picture updates.
const videoPlayback = { ok: false };
if (window.isSecureContext && typeof VideoDecoder !== 'undefined') {
  VideoDecoder.isConfigSupported({ codec: 'avc1.640028', optimizeForLatency: true })
    .then((r) => { videoPlayback.ok = !!(r && r.supported); })
    .catch(() => {});
}

/**
 * Video from Windows (#52): the browser builds the screen from Windows' graphics commands,
 * which Remote sends in order as [0x07, command*]. The picture formats arrive already
 * decoded; the video arrives as Windows sent it and is decoded here, by the device's own
 * video decoder. Each decoded picture is answered with [0x13, seq, width, height], so
 * Windows never runs ahead of what this browser can show.
 */
function createGraphicsScreen(ws, canvas, ctx, frameArrived, playback = false, hooks = {}) {
  const surfaces = new Map(); // id -> { c, x, w, h, ox, oy, mapped, dirty }
  const cache = new Map(); // slot -> canvas
  const frames = []; // decoded pictures not yet drawn, oldest first: { tag, frame }
  let frameWaiters = []; // a recording being played waits here for a picture still decoding
  let rgbCopy = null; // the picture drawn in pieces, converted once
  let rgbOf = null; // ...and which picture that is
  let waiting = []; // pictures given to the decoder and not yet out, in order
  let decoder = null;
  let codec = '';
  let needKey = true;
  let lastRestart = 0;

  const makeCanvas = (w, h) => {
    if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  };
  const markDirty = (s, l, t, r, b) => {
    if (!s.dirty) s.dirty = [l, t, r, b];
    else s.dirty = [Math.min(s.dirty[0], l), Math.min(s.dirty[1], t), Math.max(s.dirty[2], r), Math.max(s.dirty[3], b)];
  };
  const markAll = () => surfaces.forEach((s) => { s.dirty = [0, 0, s.w, s.h]; });

  const answer = (seq, w, h) => {
    if (ws.readyState !== WebSocket.OPEN) return;
    const b = new DataView(new ArrayBuffer(9));
    b.setUint8(0, 0x13);
    b.setUint32(1, seq, false);
    b.setUint16(5, w, false);
    b.setUint16(7, h, false);
    ws.send(b.buffer);
  };
  // The video can only go on from a key frame: ask Windows to start over (not too often).
  const restart = () => {
    const now = Date.now();
    if (now - lastRestart < 3000 || ws.readyState !== WebSocket.OPEN) return;
    lastRestart = now;
    ws.send(JSON.stringify({ type: 'video_restart' }));
  };
  const dropFrames = () => { while (frames.length) frames.shift().frame.close(); };
  const failWaiting = () => { waiting.forEach((seq) => answer(seq, 0, 0)); waiting = []; };

  const newDecoder = () => {
    if (decoder && decoder.state !== 'closed') try { decoder.close(); } catch (e) {}
    decoder = new VideoDecoder({
      output: (frame) => {
        const seq = frame.timestamp;
        waiting = waiting.filter((s) => s !== seq);
        frames.push({ tag: seq & 0xff, frame });
        // Pictures Windows never asks to draw are let go of, so video memory is not held.
        while (frames.length > 16) frames.shift().frame.close();
        const ready = frameWaiters;
        frameWaiters = [];
        ready.forEach((ok) => ok());
        answer(seq, Math.max(frame.codedWidth, frame.displayWidth), Math.max(frame.codedHeight, frame.displayHeight));
      },
      error: () => {
        decoder = null;
        codec = '';
        needKey = true;
        failWaiting();
        restart();
      },
    });
  };

  // H.264 as start-code separated units (Annex B); length-prefixed input is converted.
  const toAnnexB = (d) => {
    if (d.length >= 4 && d[0] === 0 && d[1] === 0 && (d[2] === 1 || (d[2] === 0 && d[3] === 1))) return d;
    const parts = [];
    let at = 0;
    let total = 0;
    while (at + 4 <= d.length) {
      const n = ((d[at] << 24) | (d[at + 1] << 16) | (d[at + 2] << 8) | d[at + 3]) >>> 0;
      at += 4;
      if (at + n > d.length) break;
      parts.push(d.subarray(at, at + n));
      total += n + 4;
      at += n;
    }
    const out = new Uint8Array(total);
    let o = 0;
    for (const p of parts) { out.set([0, 0, 0, 1], o); out.set(p, o + 4); o += p.length + 4; }
    return out;
  };
  // Units in the stream: [type, start] for each.
  const units = (d) => {
    const found = [];
    for (let i = 0; i + 3 < d.length; i++) {
      if (d[i] === 0 && d[i + 1] === 0 && d[i + 2] === 1) {
        found.push([d[i + 3] & 0x1f, i + 3]);
        i += 3;
      }
    }
    return found;
  };
  const hex2 = (v) => v.toString(16).padStart(2, '0');

  function decodeVideo(seq, raw) {
    if (typeof VideoDecoder === 'undefined') return; // a viewer whose browser cannot play it
    const data = toAnnexB(raw);
    const nal = units(data);
    const key = nal.some(([t]) => t === 5);
    const sps = nal.find(([t]) => t === 7);
    if (sps && sps[1] + 3 < data.length) {
      const want = `avc1.${hex2(data[sps[1] + 1])}${hex2(data[sps[1] + 2])}${hex2(data[sps[1] + 3])}`;
      if (!decoder || want !== codec) {
        try {
          if (!decoder) newDecoder();
          decoder.configure({
            codec: want,
            optimizeForLatency: true,
            // As MS-RDPEGFX specifies for this video, whatever the stream itself says.
            colorSpace: { primaries: 'bt709', transfer: 'bt709', matrix: 'bt709', fullRange: true },
          });
          codec = want;
        } catch (e) {
          decoder = null;
          codec = '';
        }
      }
    }
    if (!decoder || decoder.state !== 'configured' || (needKey && !key)) {
      answer(seq, 0, 0);
      restart();
      return;
    }
    needKey = false;
    waiting.push(seq);
    try {
      decoder.decode(new EncodedVideoChunk({ type: key ? 'key' : 'delta', timestamp: seq, data }));
    } catch (e) {
      waiting = waiting.filter((s) => s !== seq);
      answer(seq, 0, 0);
      needKey = true;
      restart();
    }
  }

  async function paintVideo(s, tag, sx, sy, x, y, w, h) {
    // Live, Remote only asks to draw a picture once it is decoded. A recording plays faster
    // than that, so there the picture may still be decoding: wait for it (briefly).
    for (let i = 0; playback && i < 50 && waiting.length && !frames.some((f) => f.tag === tag); i++) {
      await new Promise((ok) => { frameWaiters.push(ok); setTimeout(ok, 40); });
    }
    while (frames.length && frames[0].tag !== tag) frames.shift().frame.close();
    if (!frames.length) return;
    const f = frames[0];
    // Windows can draw one picture in many pieces (full-screen video mode). Each draw from
    // the video picture converts all of it to screen colours, so from the second piece on,
    // the pieces come from one converted copy.
    f.pieces = (f.pieces || 0) + 1;
    if (f.pieces === 2) {
      const fw = f.frame.displayWidth, fh = f.frame.displayHeight;
      if (!rgbCopy || rgbCopy.width !== fw || rgbCopy.height !== fh) rgbCopy = makeCanvas(fw, fh);
      rgbCopy.getContext('2d').drawImage(f.frame, 0, 0);
      rgbOf = f;
    }
    s.x.drawImage(f.pieces > 1 && rgbOf === f ? rgbCopy : f.frame, sx, sy, w, h, x, y, w, h);
    markDirty(s, x, y, x + w, y + h);
  }

  // Show what changed on the surfaces that are on the screen.
  function present() {
    let drew = false;
    surfaces.forEach((s) => {
      if (!s.mapped || !s.dirty) return;
      const [l, t, r, b] = s.dirty;
      s.dirty = null;
      const w = Math.min(r, s.w) - l;
      const h = Math.min(b, s.h) - t;
      if (w <= 0 || h <= 0) return;
      ctx.drawImage(s.c, l, t, w, h, s.ox + l, s.oy + t, w, h);
      drew = true;
    });
    if (drew) frameArrived();
  }

  const readPng = (u8, from, len) => createImageBitmap(new Blob([u8.subarray(from, from + len)], { type: 'image/png' }),
    { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });

  // The PNG bitmaps of a packet are unpacked side by side, then drawn in order.
  function startPngs(u8, dv) {
    const started = new Map(); // where the data starts -> the picture, being unpacked
    const end = u8.length;
    let at = 1;
    while (at < end) {
      const op = u8[at++];
      switch (op) {
        case 0x01: case 0x0e: case 0x0f: break;
        case 0x10: at += 1; break;
        case 0x02: at += 4; break;
        case 0x03: case 0x05: at += 6; break;
        case 0x04: case 0x0a: at += 2; break;
        case 0x06: at += 7 + dv.getUint16(at + 5) * 8; break;
        case 0x07: at += 14 + dv.getUint16(at + 12) * 4; break;
        case 0x08: at += 12; break;
        case 0x09: at += 6 + dv.getUint16(at + 4) * 4; break;
        case 0x0b: {
          const len = dv.getUint32(at + 11);
          if (u8[at + 10] === 1 && at + 15 + len <= end) {
            const p = readPng(u8, at + 15, len);
            p.catch(() => {});
            started.set(at + 15, p);
          }
          at += 15 + len;
          break;
        }
        case 0x0c: at += 8 + dv.getUint32(at + 4); break;
        case 0x0d: at += 15; break;
        default: return started;
      }
    }
    return started;
  }

  const prepared = new WeakMap(); // packet -> its PNG bitmaps, already being unpacked

  /** Start unpacking a packet's PNG bitmaps ahead of drawing it (recording playback). */
  function prepare(buf) {
    if (!prepared.has(buf)) prepared.set(buf, startPngs(new Uint8Array(buf), new DataView(buf)));
  }

  async function handle(buf) {
    const dv = new DataView(buf);
    const u8 = new Uint8Array(buf);
    const end = buf.byteLength;
    const pngs = prepared.get(buf) || startPngs(u8, dv);
    prepared.delete(buf);
    let at = 1;
    const r16 = () => { const v = dv.getUint16(at, false); at += 2; return v; };
    const r32 = () => { const v = dv.getUint32(at, false); at += 4; return v; };
    while (at < end) {
      const op = u8[at++];
      switch (op) {
        case 0x01: // start over
          dropFrames();
          surfaces.clear();
          cache.clear();
          waiting = [];
          needKey = true;
          break;
        case 0x02: // screen size changed
          at += 4;
          markAll();
          break;
        case 0x03: { // create surface
          const id = r16(); const w = r16(); const h = r16();
          const c = makeCanvas(w, h);
          surfaces.set(id, { c, x: c.getContext('2d'), w, h, ox: 0, oy: 0, mapped: false, dirty: null });
          break;
        }
        case 0x04: surfaces.delete(r16()); break;
        case 0x05: { // show surface at
          const s = surfaces.get(r16()); const x = r16(); const y = r16();
          if (s) { s.ox = x; s.oy = y; s.mapped = true; s.dirty = [0, 0, s.w, s.h]; }
          break;
        }
        case 0x06: { // solid fill
          const s = surfaces.get(r16());
          const color = `rgb(${u8[at]},${u8[at + 1]},${u8[at + 2]})`;
          at += 3;
          const n = r16();
          for (let i = 0; i < n; i++) {
            const l = r16(); const t = r16(); const r = r16(); const b = r16();
            if (s && r > l && b > t) { s.x.fillStyle = color; s.x.fillRect(l, t, r - l, b - t); markDirty(s, l, t, r, b); }
          }
          break;
        }
        case 0x07: { // copy between surfaces
          const src = surfaces.get(r16()); const dst = surfaces.get(r16());
          const l = r16(); const t = r16(); const w = r16() - l; const h = r16() - t;
          const n = r16();
          for (let i = 0; i < n; i++) {
            const x = r16(); const y = r16();
            if (src && dst && w > 0 && h > 0) { dst.x.drawImage(src.c, l, t, w, h, x, y, w, h); markDirty(dst, x, y, x + w, y + h); }
          }
          break;
        }
        case 0x08: { // surface to cache
          const s = surfaces.get(r16()); const slot = r16();
          const l = r16(); const t = r16(); const w = r16() - l; const h = r16() - t;
          if (s && w > 0 && h > 0) {
            const c = makeCanvas(w, h);
            c.getContext('2d').drawImage(s.c, l, t, w, h, 0, 0, w, h);
            cache.set(slot, c);
          }
          break;
        }
        case 0x09: { // cache to surface
          const c = cache.get(r16()); const s = surfaces.get(r16());
          const n = r16();
          for (let i = 0; i < n; i++) {
            const x = r16(); const y = r16();
            if (c && s) { s.x.drawImage(c, x, y); markDirty(s, x, y, x + c.width, y + c.height); }
          }
          break;
        }
        case 0x0a: cache.delete(r16()); break;
        case 0x0b: { // bitmap
          const s = surfaces.get(r16());
          const x = r16(); const y = r16(); const w = r16(); const h = r16();
          const kind = u8[at++];
          const len = r32();
          const from = at;
          at += len;
          if (!s || at > end) break;
          if (kind === 1) {
            try {
              const bm = await (pngs.get(from) || readPng(u8, from, len));
              s.x.drawImage(bm, x, y);
              bm.close();
            } catch (e) {}
          } else if (len >= w * h * 4) {
            s.x.putImageData(new ImageData(new Uint8ClampedArray(buf, from, w * h * 4), w, h), x, y);
          }
          markDirty(s, x, y, x + w, y + h);
          break;
        }
        case 0x0c: { // video data
          const seq = r32(); const len = r32();
          const data = u8.slice(at, at + len);
          at += len;
          decodeVideo(seq, data);
          if (hooks.video) hooks.video();
          break;
        }
        case 0x0d: { // draw part of a decoded picture
          const s = surfaces.get(r16());
          const tag = u8[at++];
          const sx = r16(); const sy = r16(); const x = r16(); const y = r16(); const w = r16(); const h = r16();
          if (s) await paintVideo(s, tag, sx, sy, x, y, w, h);
          break;
        }
        case 0x0e: // the video starts over at its next key frame
          dropFrames();
          waiting = [];
          needKey = true;
          break;
        case 0x0f: present(); break;
        case 0x10: { // what Windows agreed to, for the session's status
          const st = u8[at++];
          if (hooks.status) hooks.status(st);
          break;
        }
        default: return; // unknown: the rest cannot be read
      }
    }
  }

  function close() {
    dropFrames();
    if (decoder && decoder.state !== 'closed') try { decoder.close(); } catch (e) {}
    decoder = null;
  }

  return { handle, prepare, close };
}

function setupGraphicsProtocol(pane, ws, bodyEl) {
  const canvas = document.createElement('canvas');
  canvas.className = 'pane-canvas';
  canvas.width = 1280;
  canvas.height = 720;
  canvas.tabIndex = 0;
  bodyEl.appendChild(canvas);

  const ctx = canvas.getContext('2d');
  pane.canvas = canvas;
  pane.ctx = ctx;

  // Dynamic Resolution Engine: Automatically adjust remote desktop resolution when panel resizes
  let resizeDebounceTimer = null;
  const resizeObserver = new ResizeObserver((entries) => {
    if (ws.readyState !== WebSocket.OPEN) return;
    if (pane.conn && !['rdp', 'vnc', 'web'].includes(pane.conn.protocol)) return;
    if (pane.conn && pane.conn.shareToken) return; // only the owner sizes a shared desktop (#32)

    for (const entry of entries) {
      const cr = entry.contentRect;
      // Guard against collapsed / background panes (less than 50px)
      if (cr.width < 50 || cr.height < 50) continue;

      // A web page fits the pane exactly, also a narrow phone screen.
      const web = pane.conn && pane.conn.protocol === 'web';
      const newW = Math.min(3840, Math.max(web ? 320 : 640, Math.round(cr.width)));
      const newH = Math.min(2160, Math.max(web ? 240 : 480, Math.round(cr.height)));

      // If current canvas size differs by more than 32px, request dynamic resolution change
      if (Math.abs(canvas.width - newW) > 32 || Math.abs(canvas.height - newH) > 32) {
        clearTimeout(resizeDebounceTimer);
        resizeDebounceTimer = setTimeout(() => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({
              type: 'resize',
              width: newW,
              height: newH,
            }));
          }
        }, 500); // 500ms debounce
      }
    }
  });
  resizeObserver.observe(bodyEl);
  pane.resizeObserver = resizeObserver;

  watchSessionVisibility(pane, ws, bodyEl);
  if (pane.conn && pane.conn.protocol === 'web') addWebNavBar(pane, ws, bodyEl);

  // Waiting notice over the screen: on a slow network the wait for the first picture (or the
  // redraw after a resize) is long enough to look like a hang, so say what is happening.
  const syncEl = document.createElement('div');
  syncEl.className = 'pane-sync-overlay';
  syncEl.innerHTML = '<div class="pane-sync-card"><span class="pane-sync-spinner"></span><span class="pane-sync-text"></span><span class="pane-sync-hint"></span></div>';
  bodyEl.appendChild(syncEl);
  let gotFrame = false;
  let syncTimers = [];
  const showSync = (text, hint = '') => {
    syncEl.querySelector('.pane-sync-text').textContent = text;
    syncEl.querySelector('.pane-sync-hint').textContent = hint;
    syncEl.classList.add('visible');
    syncTimers.forEach(clearTimeout);
    syncTimers = [
      setTimeout(() => {
        if (!hint) syncEl.querySelector('.pane-sync-hint').textContent = 'Still waiting for the remote computer. On a slow connection this can take a while.';
      }, 6000),
      setTimeout(() => hideSync(), hint ? 660000 : 60000),
    ];
  };
  const hideSync = () => {
    syncTimers.forEach(clearTimeout);
    syncTimers = [];
    syncEl.classList.remove('visible');
  };
  // Drawing has started: the notice goes away (a moment later, so it does not flicker).
  const frameArrived = () => {
    gotFrame = true;
    if (syncEl.classList.contains('visible') && !syncTimers.hiding) {
      syncTimers.hiding = true;
      setTimeout(hideSync, 150);
    }
  };
  showSync(`Connecting to ${pane.conn ? pane.conn.name : 'the remote computer'}…`);
  ws.addEventListener('close', hideSync);

  // Background black fill
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  let mouseMask = 0;

  // Compressed pictures (#40) are unpacked by the browser in the background; whatever
  // arrives meanwhile waits its turn, so everything is still drawn in order.
  let pendingWork = 0;
  let workChain = Promise.resolve();
  ws.onmessage = (e) => {
    if (pendingWork === 0) {
      const work = handleGraphicsMessage(e);
      if (!work) return;
      pendingWork++;
      workChain = work.finally(() => { pendingWork--; });
      return;
    }
    pendingWork++;
    workChain = workChain.then(() => handleGraphicsMessage(e)).catch(() => {}).finally(() => { pendingWork--; });
  };

  /** Draw one compressed update: [0x05, count, (x, y, w, h, length, PNG)*count]; answer "drawn". */
  function drawCompressedUpdate(buf) {
    const dv = new DataView(buf);
    const count = dv.getUint16(1, false);
    const pieces = [];
    let at = 3;
    for (let i = 0; i < count && at + 12 <= buf.byteLength; i++) {
      const x = dv.getUint16(at, false);
      const y = dv.getUint16(at + 2, false);
      const len = dv.getUint32(at + 8, false);
      at += 12;
      if (at + len > buf.byteLength) break;
      pieces.push({ x, y, blob: new Blob([new Uint8Array(buf, at, len)], { type: 'image/png' }) });
      at += len;
    }
    const opts = { colorSpaceConversion: 'none', premultiplyAlpha: 'none' };
    return Promise.all(pieces.map((p) => createImageBitmap(p.blob, opts)))
      .then((bitmaps) => {
        bitmaps.forEach((bm, i) => {
          ctx.drawImage(bm, pieces[i].x, pieces[i].y);
          bm.close();
        });
        if (pieces.length) frameArrived();
      })
      .catch(() => {})
      .finally(() => {
        if (ws.readyState === WebSocket.OPEN) ws.send(new Uint8Array([0x12]));
      });
  }

  /** Handle one message; returns a promise when the work finishes later. */
  function handleGraphicsMessage(e) {
    if (typeof e.data === 'string') {
      try {
        const msg = JSON.parse(e.data);
        if (handleSessionMeta(pane, msg)) return;
        if (msg.type === 'waking') {
          const name = pane.conn ? pane.conn.name : 'the machine';
          if (msg.via === 'vm') {
            showSync(`${msg.resume ? 'Resuming' : 'Starting'} ${name}…`, msg.resume
              ? 'The virtual machine was paused; it continues where it left off.'
              : `The virtual machine was off and is starting; this can take up to ${msg.seconds} seconds.`);
          } else {
            showSync(`Waking up ${name}…`, `Starting it with Wake-on-LAN; this can take up to ${msg.seconds} seconds.`);
          }
          return;
        }
        if (msg.type === 'init') {
          if (gotFrame && canvas.width && canvas.height) {
            // New size after a resize: keep the old picture, stretched and dimmed, until the
            // remote computer has redrawn, instead of a black screen.
            const old = document.createElement('canvas');
            old.width = canvas.width;
            old.height = canvas.height;
            old.getContext('2d').drawImage(canvas, 0, 0);
            canvas.width = msg.width;
            canvas.height = msg.height;
            ctx.drawImage(old, 0, 0, canvas.width, canvas.height);
            ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            showSync('Adjusting to the new size…');
          } else {
            canvas.width = msg.width;
            canvas.height = msg.height;
            ctx.fillStyle = '#000000';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            showSync(`Waiting for the first picture from ${pane.conn ? pane.conn.name : 'the remote computer'}…`);
          }
        } else if (msg.type === 'clipboard_sync') {
          if (!pane.conn || pane.conn.allow_clipboard !== 'disabled' && pane.conn.allow_clipboard !== 'host_to_remote') {
            onRemoteClipboardSync(msg.text);
          }
        } else if (msg.type === 'error') {
          pane.lastError = msg.message;
          showToast(msg.message, 'danger');
        } else if (msg.type === 'print_job') {
          onPrintJob(pane, msg);
        } else if (msg.type === 'mic') {
          onMicState(pane, ws, msg);
        } else if (msg.type === 'video') {
          // Video (#52): whether Remote offered Windows video, or why not.
          pane.videoInfo.offer = msg.offer;
          refreshPaneStats(pane);
        } else if (msg.type === 'app') {
          // Single app (#11): Windows could not start the program.
          if (msg.started === false && msg.message) {
            pane.lastError = msg.message;
            showToast(msg.message, 'danger');
          }
          // Another app started in this session (#50) could not start; the session goes on.
          if (msg.launched === false) {
            (pane.appLaunchQueue || []).shift();
            if (msg.message) showToast(msg.message, 'danger');
          }
        } else if (msg.type === 'app_windows') {
          onAppWindows(pane, ws, bodyEl, msg);
        } else if (msg.type === 'app_icon') {
          onAppIcon(pane, msg);
        } else if (msg.type === 'ended') {
          // Ended on purpose on the remote side (Start menu > Disconnect, sign-out): no reconnect.
          pane.endReason = msg.reason || 'session ended';
        } else if (msg.type === 'web_notice') {
          showToast(msg.message, 'warning');
        } else if (msg.type === 'web_location') {
          pane.webLocation = msg.url;
        } else if (msg.type === 'web_dialog') {
          answerWebDialog(ws, msg);
        } else if (msg.type === 'web_select') {
          showWebSelect(pane, ws, bodyEl, msg);
        }
      } catch (err) {}
    } else {
      // Binary Tile Packet: [type: 0x01, x: u16, y: u16, w: u16, h: u16, rgba...]
      const dv = new DataView(e.data);
      const type = dv.getUint8(0);

      if (type === 0x07) {
        // Video from Windows (#52): the screen is built here from Windows' commands.
        if (!pane.graphicsScreen) {
          pane.graphicsScreen = createGraphicsScreen(ws, canvas, ctx, frameArrived, false, videoStatusHooks(pane));
          ws.addEventListener('close', () => pane.graphicsScreen && pane.graphicsScreen.close());
        }
        return pane.graphicsScreen.handle(e.data);
      } else if (type === 0x05) {
        return drawCompressedUpdate(e.data);
      } else if (type === 0x06) {
        // Web app (#44): one whole picture of the page, as JPEG.
        const blob = new Blob([new Uint8Array(e.data, 1)], { type: 'image/jpeg' });
        return createImageBitmap(blob).then((bm) => {
          ctx.drawImage(bm, 0, 0, canvas.width, canvas.height);
          bm.close();
          frameArrived();
        }).catch(() => {});
      } else if (type === 0x01) {
        // Frame Tile: [0x01, x: u16, y: u16, w: u16, h: u16, rgba...]
        const x = dv.getUint16(1, false);
        const y = dv.getUint16(3, false);
        const w = dv.getUint16(5, false);
        const h = dv.getUint16(7, false);

        const pixelBytes = new Uint8ClampedArray(e.data, 9, w * h * 4);
        const imgData = new ImageData(pixelBytes, w, h);
        ctx.putImageData(imgData, x, y);
        frameArrived();
      } else if (type === 0x03) {
        // Atomic Batch Tiles: [0x03, tile_count: u16, (x: u16, y: u16, w: u16, h: u16, rgba...)*count]
        const tileCount = dv.getUint16(1, false);
        let offset = 3;
        for (let i = 0; i < tileCount; i++) {
          if (offset + 8 > e.data.byteLength) break;
          const x = dv.getUint16(offset, false);
          const y = dv.getUint16(offset + 2, false);
          const w = dv.getUint16(offset + 4, false);
          const h = dv.getUint16(offset + 6, false);
          offset += 8;

          const byteLen = w * h * 4;
          if (offset + byteLen > e.data.byteLength) break;
          const pixelBytes = new Uint8ClampedArray(e.data, offset, byteLen);
          const imgData = new ImageData(pixelBytes, w, h);
          ctx.putImageData(imgData, x, y);
          offset += byteLen;
        }
        frameArrived();
      } else if (type === 0x10) {
        // Sound: [0x10, PCM signed 16-bit little-endian, stereo, 44.1 kHz]
        playPaneAudio(pane, e.data);
      } else if (type === 0x02) {
        // CopyRect
        const x = dv.getUint16(1, false);
        const y = dv.getUint16(3, false);
        const w = dv.getUint16(5, false);
        const h = dv.getUint16(7, false);
        const srcX = dv.getUint16(9, false);
        const srcY = dv.getUint16(11, false);

        ctx.drawImage(canvas, srcX, srcY, w, h, x, y, w, h);
      }
    }
    return null;
  }

  // Mouse Inputs
  let lastPointerPos = { x: -1, y: -1, mask: -1 };
  let pointerThrottleTimer = null;

  function sendPointer(mask, x, y, force = false) {
    if (ws.readyState !== WebSocket.OPEN) return;
    if (pane.conn && pane.conn.view_only) return;
    const clampedX = Math.max(0, Math.min(canvas.width, x));
    const clampedY = Math.max(0, Math.min(canvas.height, y));
    if (!force && lastPointerPos.x === clampedX && lastPointerPos.y === clampedY && lastPointerPos.mask === mask) return;
    lastPointerPos = { x: clampedX, y: clampedY, mask };

    const buf = new ArrayBuffer(6);
    const dv = new DataView(buf);
    dv.setUint8(0, 0x02); // POINTER_EVENT
    dv.setUint8(1, mask);
    dv.setUint16(2, clampedX, false);
    dv.setUint16(4, clampedY, false);
    ws.send(buf);
  }

  function getCanvasCoords(evt) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: Math.round((evt.clientX - rect.left) * scaleX),
      y: Math.round((evt.clientY - rect.top) * scaleY),
    };
  }

  let pendingPointer = null;
  let pointerRaf = null;

  canvas.addEventListener('mousemove', (e) => {
    const pos = getCanvasCoords(e);
    pendingPointer = pos;
    if (!pointerRaf) {
      pointerRaf = requestAnimationFrame(() => {
        if (pendingPointer) {
          sendPointer(mouseMask, pendingPointer.x, pendingPointer.y);
        }
        pointerRaf = null;
      });
    }
  });

  canvas.addEventListener('mousedown', (e) => {
    canvas.focus();
    if (e.button === 0) mouseMask |= 1; // Left
    if (e.button === 1) mouseMask |= 2; // Middle
    if (e.button === 2) mouseMask |= 4; // Right
    const pos = getCanvasCoords(e);
    sendPointer(mouseMask, pos.x, pos.y, true);
    e.preventDefault();
  });

  canvas.addEventListener('mouseup', (e) => {
    if (e.button === 0) mouseMask &= ~1;
    if (e.button === 1) mouseMask &= ~2;
    if (e.button === 2) mouseMask &= ~4;
    const pos = getCanvasCoords(e);
    sendPointer(mouseMask, pos.x, pos.y, true);
    e.preventDefault();
  });

  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  // Web apps scroll by the real distance (smooth on trackpads), gathered per animation frame.
  let webWheel = null;
  canvas.addEventListener('wheel', (e) => {
    const pos = getCanvasCoords(e);
    if (pane.conn && pane.conn.protocol === 'web') {
      e.preventDefault();
      if (pane.conn.view_only || ws.readyState !== WebSocket.OPEN) return;
      const unit = e.deltaMode === 1 ? 40 : e.deltaMode === 2 ? canvas.height : 1;
      if (!webWheel) {
        webWheel = { x: pos.x, y: pos.y, dx: 0, dy: 0 };
        requestAnimationFrame(() => {
          const w = webWheel;
          webWheel = null;
          if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: 'wheel', x: w.x, y: w.y, dx: Math.round(w.dx), dy: Math.round(w.dy) }));
        });
      }
      webWheel.dx += e.deltaX * unit;
      webWheel.dy += e.deltaY * unit;
      return;
    }
    const wheelMask = e.deltaY < 0 ? (mouseMask | 8) : (mouseMask | 16);
    sendPointer(wheelMask, pos.x, pos.y, true);
    sendPointer(mouseMask, pos.x, pos.y, true); // release wheel
    e.preventDefault();
  }, { passive: false });

  // Key Inputs: Direct PS/2 Hardware Scancodes (with E0 extended flag) + Unicode fallback
  // What the remote machine believes is held down (#58). A key's release can happen where this page
  // does not see it (the Windows key or Alt+Tab moves the focus away), so everything is let go of
  // when the session loses the keyboard. Every key is released exactly as it was pressed.
  const heldKeys = new Map();
  const keyId = (e) => e.code || e.key;
  const isKeyHeld = (e) => heldKeys.has(keyId(e));

  function sendKeyEvent(down, { scancode, extended, unicode }) {
    if (ws.readyState !== WebSocket.OPEN) return;
    const buf = new ArrayBuffer(6);
    const dv = new DataView(buf);
    dv.setUint8(0, 0x04); // KEY_EVENT
    dv.setUint8(1, down ? 1 : 0);
    dv.setUint8(2, scancode);
    dv.setUint8(3, extended);
    dv.setUint16(4, unicode, false);
    ws.send(buf);
  }

  function releaseKeys() {
    if (!heldKeys.size) return;
    const held = (...codes) => codes.some((c) => heldKeys.has(c));
    // Letting go of the Windows key or Alt on its own opens a menu on the remote machine. Ctrl in
    // between prevents that. Not with Shift: together they can switch the keyboard layout.
    if (held('MetaLeft', 'MetaRight', 'AltLeft', 'AltRight') && !held('ControlLeft', 'ControlRight', 'ShiftLeft', 'ShiftRight')) {
      const [scancode, ext] = CODE_TO_SCANCODE.ControlLeft;
      const ctrl = { scancode, extended: ext ? 1 : 0, unicode: 0 };
      sendKeyEvent(true, ctrl);
      sendKeyEvent(false, ctrl);
    }
    // Last pressed first, so that letters go before the Ctrl or Shift they were pressed with.
    [...heldKeys.values()].reverse().forEach((key) => sendKeyEvent(false, key));
    heldKeys.clear();
  }

  function sendKey(down, e) {
    if (ws.readyState !== WebSocket.OPEN) return;
    if (pane.conn && pane.conn.view_only) return;

    const before = heldKeys.get(keyId(e));
    if (!down) {
      // Not held: it was pressed elsewhere, or let go of already.
      if (before) sendKeyEvent(false, before);
      heldKeys.delete(keyId(e));
      return;
    }

    let scancode = 0;
    let extended = 0;
    if (e.code && CODE_TO_SCANCODE[e.code]) {
      const [sc, ext] = CODE_TO_SCANCODE[e.code];
      scancode = sc;
      extended = ext ? 1 : 0;
    }

    // VNC gets the typed character. A dead key (^ ~ ¨ ´ ` on many European keyboards) types
    // nothing by itself: the browser combines it with the next key (^ then e gives ê), so it is
    // not sent. Windows (RDP) combines dead keys itself, so there the key is sent as usual.
    const isVnc = pane.conn && (pane.conn.protocol === 'vnc' || pane.conn.protocol === 'web');
    if (isVnc && (e.key === 'Dead' || e.key === 'Process')) return;

    let unicode = (e.key && e.key.length === 1) ? e.key.codePointAt(0) : 0;
    if (unicode > 0xffff) unicode = 0;
    const key = { scancode, extended, unicode };
    // VNC knows keys by their character, and Shift can change that while the key repeats.
    if (isVnc && before && before.unicode !== unicode) sendKeyEvent(false, before);
    heldKeys.set(keyId(e), key);
    sendKeyEvent(true, key);
  }

  const releaseIfHidden = () => { if (document.hidden) releaseKeys(); };
  canvas.addEventListener('blur', releaseKeys);
  window.addEventListener('blur', releaseKeys);
  document.addEventListener('visibilitychange', releaseIfHidden);
  ws.addEventListener('close', () => {
    window.removeEventListener('blur', releaseKeys);
    document.removeEventListener('visibilitychange', releaseIfHidden);
  });

  let lastPasteTimestamp = 0;
  function pushPastedText(text) {
    if (!text) return;
    const now = Date.now();
    if (now - lastPasteTimestamp < 350) return; // Deduplicate paste events within 350ms
    lastPasteTimestamp = now;
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({
        type: 'clipboard_push',
        text: text,
      }));
      showToast(`📋 Pasted into remote session (${text.length} chars)`);
    }
  }

  canvas.addEventListener('keydown', (e) => {
    // If user presses Ctrl+V / Cmd+V (Paste from local device to remote session)
    if ((e.ctrlKey || e.metaKey) && (e.key === 'v' || e.key === 'V' || e.code === 'KeyV')) {
      e.preventDefault();
      e.stopPropagation();
      if (pane.conn && (pane.conn.view_only || pane.conn.allow_clipboard === 'disabled' || pane.conn.allow_clipboard === 'remote_to_host')) {
        showToast('Clipboard paste blocked by connection policy', 'warning');
        return;
      }
      if (navigator.clipboard && navigator.clipboard.readText) {
        navigator.clipboard.readText().then(text => {
          pushPastedText(text);
        }).catch(() => {
          // If readText() is blocked on HTTP, let native paste event fire below
        });
      }
      return;
    }

    // Alt+T belongs to Remote (toolbar) in full window / full screen: not sent to the remote machine.
    if (isFsToolbarKey(e)) return;

    sendKey(true, e);
    // Prevent default browser shortcuts except developer tools
    if (e.key !== 'F12' && !(e.ctrlKey && e.shiftKey && e.key === 'I')) {
      e.preventDefault();
    }
  });

  canvas.addEventListener('keyup', (e) => {
    // A key that was sent when it went down is always released, whatever else is held now.
    if (isKeyHeld(e)) {
      sendKey(false, e);
      e.preventDefault();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && (e.key === 'v' || e.key === 'V' || e.code === 'KeyV')) {
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    if (isFsToolbarKey(e)) return;
    if (e.key !== 'F12' && !(e.ctrlKey && e.shiftKey && e.key === 'I')) {
      e.preventDefault();
    }
  });

  // Native paste event on canvas: captures Ctrl+V and forwards to remote session
  function handleCanvasPaste(e) {
    e.preventDefault();
    e.stopPropagation();
    if (pane.conn && (pane.conn.view_only || pane.conn.allow_clipboard === 'disabled' || pane.conn.allow_clipboard === 'remote_to_host')) {
      showToast('Clipboard paste blocked by connection policy', 'warning');
      return;
    }
    const text = (e.clipboardData || window.clipboardData)?.getData('text');
    if (text) {
      pushPastedText(text);
    }
  }

  canvas.addEventListener('paste', handleCanvasPaste);

  // Phones and tablets (#33): finger gestures, zoom, on-screen keyboard and a key bar.
  setupTouchInput(pane, ws, bodyEl, { canvas, sendPointer, sendKey, isKeyHeld, releaseKeys });

  canvas.focus();
}

// ================= Phones and tablets (#33) =================
// Touchpad mode (default): one finger moves the pointer, tap clicks, two-finger tap right-clicks,
// two-finger drag scrolls, long press starts a drag. Touchscreen mode: tap clicks where the finger
// is, drag drags, long press right-clicks. Pinch zooms in both; while zoomed, two fingers pan.
// A key bar adds the keys phones lack; the keyboard button opens the device keyboard.

function isTouchDevice() {
  return window.matchMedia('(pointer: coarse)').matches || (navigator.maxTouchPoints > 0 && window.matchMedia('(hover: none)').matches);
}

const KEYBAR_MORE = ['F1', 'F2', 'F3', 'F4', 'F5', 'F6', 'F7', 'F8', 'F9', 'F10', 'F11', 'F12', 'Home', 'End', 'PageUp', 'PageDown', 'Delete', 'Insert'];
const KEYBAR_LABELS = { Escape: 'Esc', ArrowLeft: '←', ArrowUp: '↑', ArrowDown: '↓', ArrowRight: '→', PageUp: 'PgUp', PageDown: 'PgDn', Delete: 'Del', Insert: 'Ins' };

/** The key bar under a session on touch devices. `press(key, button)` handles a key. */
function buildKeybar(pane, el, kind, press) {
  const btn = (k, label, title, cls = '') => `<button type="button" class="kb-key ${cls}" data-k="${k}" title="${title}">${label}</button>`;
  const keyBtn = (k) => btn(k, KEYBAR_LABELS[k] || k, k);
  const bar = document.createElement('div');
  bar.className = 'touch-keybar';
  bar.innerHTML = `
    <div class="kb-line">
    <div class="kb-row">
      ${btn('kbd', '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="6" width="20" height="12" rx="2"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10"/></svg>', 'Show or hide the keyboard', 'kb-icon')}
      ${keyBtn('Escape')}${keyBtn('Tab')}
      ${btn('ctrl', 'Ctrl', 'Ctrl: applies to the next key', 'kb-mod')}
      ${btn('alt', 'Alt', 'Alt: applies to the next key', 'kb-mod')}
      ${kind === 'graphics' ? btn('meta', 'Win', 'Windows key: applies to the next key (double-tap to press it alone)', 'kb-mod') : ''}
      ${keyBtn('ArrowLeft')}${keyBtn('ArrowUp')}${keyBtn('ArrowDown')}${keyBtn('ArrowRight')}
      ${btn('fn', 'Fn', 'More keys: F1 to F12, Home, End, Page Up/Down, Delete', 'kb-toggle')}
      ${kind === 'graphics' ? btn('cad', 'Ctrl+Alt+Del', 'Send Ctrl+Alt+Del') : ''}
      ${kind === 'graphics' ? btn('mode', '', 'Switch between touchpad and touchscreen mode', 'kb-mode') : ''}
    </div>
    ${btn('tools', '<svg viewBox="0 0 24 24" fill="currentColor" stroke="none"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg>', 'Session tools: sound, files, clipboard, full window, tabs, disconnect', 'kb-icon kb-tools')}
    </div>
    <div class="kb-row kb-more" hidden>${KEYBAR_MORE.map(keyBtn).join('')}</div>`;
  el.appendChild(bar);
  el.classList.add('has-keybar');
  // The session ends where the key bar starts (one row, or two with Fn open).
  new ResizeObserver(() => el.style.setProperty('--keybar-h', `${bar.offsetHeight}px`)).observe(bar);
  // Pressing a key must not take focus away from the keyboard input.
  bar.addEventListener('pointerdown', (e) => e.preventDefault());
  bar.addEventListener('mousedown', (e) => e.preventDefault());
  const api = {
    updateMods() {
      bar.querySelectorAll('.kb-mod').forEach((m) => m.classList.toggle('active', !!pane.touchMods[m.dataset.k]));
    },
    setMode(text) {
      const m = bar.querySelector('.kb-mode');
      if (m) m.textContent = text;
    },
    el: bar,
  };
  bar.addEventListener('click', (e) => {
    const b = e.target.closest('[data-k]');
    if (!b) return;
    e.stopPropagation();
    const k = b.dataset.k;
    if (k === 'ctrl' || k === 'alt' || k === 'meta') {
      pane.touchMods[k] = !pane.touchMods[k];
    } else if (k === 'tools') {
      openSessionToolsMenu(pane, b);
    } else if (k === 'fn') {
      const more = bar.querySelector('.kb-more');
      more.hidden = !more.hidden;
      b.classList.toggle('active', !more.hidden);
    } else {
      press(k, b);
    }
    api.updateMods();
  });
  return api;
}

/**
 * Touch screens: mark the page, and keep the app inside the part of the screen the on-screen
 * keyboard leaves free. Browsers that honour `interactive-widget=resizes-content` already
 * shrink the page; for the others (and Safari) the visual viewport tells the real size.
 */
function setupTouchScreen() {
  if (!isTouchDevice()) return;
  const root = document.documentElement;
  root.classList.add('touch-ui');
  const vv = window.visualViewport;
  if (!vv) return;
  const update = () => {
    root.style.setProperty('--app-height', `${Math.round(vv.height)}px`);
    root.style.setProperty('--app-top', `${Math.max(0, Math.round(vv.offsetTop))}px`);
  };
  vv.addEventListener('resize', update);
  vv.addEventListener('scroll', update);
  update();
}

/**
 * The key bar's tools button: what the session toolbar offers (sound, microphone, keyboard
 * layout, files, clipboard, scaling, share, full window, fullscreen), the tabs, and Disconnect.
 * Each entry presses the toolbar's own button, so it behaves exactly the same.
 */
function openSessionToolsMenu(pane, anchor, { bubble = false } = {}) {
  const old = document.getElementById('session-tools-menu');
  if (old) {
    old.remove();
    if (old.dataset.tab === String(pane.tabId)) return;
  }
  const paneIndex = pane.id;
  const paneEl = document.getElementById(`pane-${paneIndex}`);
  if (!paneEl) return;
  const menu = document.createElement('div');
  menu.id = 'session-tools-menu';
  menu.className = 'session-tools-menu';
  menu.dataset.tab = String(pane.tabId);
  if (bubble) menu.dataset.bubble = '1';
  const close = () => {
    menu.remove();
    document.removeEventListener('pointerdown', outside, true);
  };
  const outside = (e) => { if (!menu.contains(e.target) && !anchor.contains(e.target)) close(); };
  const add = (icon, label, run, { note = '', cls = '' } = {}) => {
    const item = document.createElement('div');
    item.className = `dropdown-item ${cls}`;
    item.innerHTML = `${icon || ''}<span>${escapeHtml(label)}</span>${note ? `<span class="stm-note">${escapeHtml(note)}</span>` : ''}`;
    item.addEventListener('click', (e) => { e.stopPropagation(); close(); run(); });
    menu.appendChild(item);
  };
  if (bubble) {
    // Opened from the round toolbar button (#54): getting the toolbar back comes first.
    add(FS_SHOW_BAR_ICON, 'Show toolbar', () => setFsToolbarMin(false), { note: isTouchDevice() ? 'double-tap' : 'double-click' });
    const t = state.fsToolbar;
    if (Number.isFinite(t.x) && Number.isFinite(t.y)) add(FS_CENTRE_ICON, 'Toolbar back to top centre', () => resetFsToolbarPosition());
    menu.insertAdjacentHTML('beforeend', '<div class="stm-sep"></div>');
  }
  const app = document.getElementById('app');
  const inFullWindow = app && app.classList.contains('full-window-mode');
  const buttons = [...paneEl.querySelectorAll('.pane-header-right .pane-btn')].filter((b) => b.style.display !== 'none'
    && !b.classList.contains('pane-more-btn') && !b.classList.contains('pane-bar-hide-btn') && !b.classList.contains('pane-close-btn')
    && !(b.id && b.id.endsWith('-float-btn')));
  for (const b of buttons) {
    let label = b.dataset.moreLabel || b.title || '';
    if (b.dataset.moreLabel === 'Full window' && inFullWindow) label = 'Exit full window';
    if (b.dataset.moreLabel === 'Fullscreen') {
      if (!document.fullscreenEnabled) continue;
      if (document.fullscreenElement) label = 'Exit fullscreen';
    }
    const note = b.id && b.id.endsWith('-kbd-btn') ? b.textContent.trim() : '';
    const svg = b.querySelector('svg');
    add(svg ? svg.outerHTML : KEYBOARD_ICON, label, () => b.click(), { note });
  }
  if (pane.terminal) {
    // Text size: the menu stays open while stepping.
    const row = document.createElement('div');
    row.className = 'stm-textsize';
    row.innerHTML = `<span class="stm-textsize-label">Text size</span>
      <button type="button" class="stm-size-btn" data-size="-1" title="Smaller text">A−</button>
      <span class="stm-size-value">${termFontSize()}</span>
      <button type="button" class="stm-size-btn" data-size="1" title="Bigger text">A+</button>
      <button type="button" class="stm-size-btn stm-size-reset" data-size="0" title="Back to ${TERM_FONT_DEFAULT}">Reset</button>`;
    row.addEventListener('click', (e) => {
      const b = e.target.closest('[data-size]');
      if (!b) return;
      e.stopPropagation();
      const step = Number(b.dataset.size);
      setTermFontSize(step === 0 ? TERM_FONT_DEFAULT : termFontSize() + step);
      showTermSizeHint(pane);
    });
    menu.insertAdjacentHTML('beforeend', '<div class="stm-sep"></div>');
    menu.appendChild(row);
  }
  const tabs = (state.paneTabs && state.paneTabs[paneIndex]) || [];
  if (tabs.length > 1) {
    menu.insertAdjacentHTML('beforeend', '<div class="stm-sep"></div><div class="stm-title">Tabs</div>');
    for (const t of tabs) {
      const c = t.conn || t.lastConn;
      const name = c ? c.name : 'New tab';
      add('<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="5" width="18" height="14" rx="2"/></svg>', name,
        () => selectTab(t.tabId), { note: t === pane ? 'shown' : t.conn ? '' : 'not connected' });
    }
  }
  const closeBtn = paneEl.querySelector('.pane-header-right .pane-close-btn');
  if (closeBtn) {
    menu.insertAdjacentHTML('beforeend', '<div class="stm-sep"></div>');
    add('<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>', 'Disconnect', () => closeBtn.click(), { cls: 'danger' });
  }
  // In a pane's own full screen only that pane is shown, so the menu goes inside it.
  (document.fullscreenElement || document.body).appendChild(menu);
  const r = anchor.getBoundingClientRect();
  const vh = window.visualViewport ? window.visualViewport.height + window.visualViewport.offsetTop : window.innerHeight;
  if (bubble) {
    // Next to the round button: below it when there is room, otherwise above; kept on screen.
    const mw = menu.offsetWidth;
    const mh = menu.offsetHeight;
    menu.style.left = `${Math.max(8, Math.min(window.innerWidth - mw - 8, r.left + r.width / 2 - mw / 2))}px`;
    menu.style.top = `${vh - r.bottom - 6 >= mh || r.top < vh / 2 ? Math.min(r.bottom + 6, vh - mh - 8) : Math.max(8, r.top - mh - 6)}px`;
  } else {
    // Above the key bar, at its right end.
    menu.style.right = `${Math.max(8, window.innerWidth - r.right)}px`;
    menu.style.bottom = `${Math.max(8, vh - r.top + 6)}px`;
  }
  setTimeout(() => document.addEventListener('pointerdown', outside, true), 0);
}

/** Touch gestures, zoom, keyboard and key bar for a remote desktop. */
function setupTouchInput(pane, ws, el, { canvas, sendPointer, sendKey, isKeyHeld, releaseKeys }) {
  if (!isTouchDevice()) return;
  canvas.style.touchAction = 'none';
  pane.touchMods = { ctrl: false, alt: false, meta: false };
  const view = { s: 1, tx: 0, ty: 0 };
  const cursor = { x: Math.round(canvas.width / 2), y: Math.round(canvas.height / 2) };
  let tMask = 0;
  let bar = null;
  const mode = () => (sessionPrefs.touchMode === 'touchscreen' ? 'touchscreen' : 'touchpad');
  const modeLabel = () => (mode() === 'touchpad' ? 'Touchpad' : 'Tap');

  // Pointer marker for touchpad mode (the remote pointer may not be drawn in the picture).
  const marker = document.createElement('div');
  marker.className = 'touch-cursor';
  marker.innerHTML = '<svg viewBox="0 0 16 24" width="16" height="24"><path d="M1 1 L1 19 L5.5 14.5 L8.5 22 L11.5 20.8 L8.6 13.4 L15 13.4 Z" fill="#fff" stroke="#000" stroke-width="1.2" stroke-linejoin="round"/></svg>';
  el.appendChild(marker);

  const toRemote = (cx, cy) => {
    const r = canvas.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(canvas.width - 1, Math.round(((cx - r.left) * canvas.width) / r.width))),
      y: Math.max(0, Math.min(canvas.height - 1, Math.round(((cy - r.top) * canvas.height) / r.height))),
    };
  };
  const placeMarker = () => {
    if (mode() !== 'touchpad') { marker.style.display = 'none'; return; }
    const r = canvas.getBoundingClientRect();
    const er = el.getBoundingClientRect();
    marker.style.display = '';
    marker.style.left = `${r.left - er.left + (cursor.x * r.width) / canvas.width}px`;
    marker.style.top = `${r.top - er.top + (cursor.y * r.height) / canvas.height}px`;
  };
  const applyView = () => {
    canvas.style.transformOrigin = '0 0';
    canvas.style.transform = view.s > 1.001 ? `translate(${view.tx}px, ${view.ty}px) scale(${view.s})` : '';
    placeMarker();
  };
  const clampView = () => {
    if (view.s <= 1.001) { view.s = 1; view.tx = 0; view.ty = 0; return; }
    const W = canvas.offsetWidth;
    const H = canvas.offsetHeight;
    view.tx = Math.min(0, Math.max(W - W * view.s, view.tx));
    view.ty = Math.min(0, Math.max(H - H * view.s, view.ty));
  };
  const zoomAt = (cx, cy, s) => {
    const er = el.getBoundingClientRect();
    const ex = cx - er.left - canvas.offsetLeft;
    const ey = cy - er.top - canvas.offsetTop;
    const lx = (ex - view.tx) / view.s;
    const ly = (ey - view.ty) / view.s;
    view.s = Math.max(1, Math.min(4, s));
    view.tx = ex - lx * view.s;
    view.ty = ey - ly * view.s;
    clampView();
    applyView();
  };
  const pan = (dx, dy) => { view.tx += dx; view.ty += dy; clampView(); applyView(); };
  // While zoomed in touchpad mode, the view follows the pointer.
  const followCursor = () => {
    if (view.s <= 1.001) return;
    const r = canvas.getBoundingClientRect();
    const er = el.getBoundingClientRect();
    const px = r.left + (cursor.x * r.width) / canvas.width;
    const py = r.top + (cursor.y * r.height) / canvas.height;
    const m = 40;
    let dx = 0;
    let dy = 0;
    if (px < er.left + m) dx = er.left + m - px;
    if (px > er.right - m) dx = er.right - m - px;
    if (py < er.top + m) dy = er.top + m - py;
    if (py > er.bottom - 50 - m) dy = er.bottom - 50 - m - py;
    if (dx || dy) pan(dx, dy);
  };

  const move = (mask) => sendPointer(mask, cursor.x, cursor.y, true);
  const click = (button) => { move(button); move(0); };
  const wheel = (down) => { sendPointer(tMask | (down ? 16 : 8), cursor.x, cursor.y, true); move(tMask); };

  // ---- keyboard ----
  const kbInput = document.createElement('textarea');
  kbInput.className = 'touch-kb-input';
  kbInput.setAttribute('autocapitalize', 'off');
  kbInput.setAttribute('autocomplete', 'off');
  kbInput.setAttribute('autocorrect', 'off');
  kbInput.setAttribute('spellcheck', 'false');
  kbInput.setAttribute('aria-label', 'Keyboard input for the remote computer');
  el.appendChild(kbInput);

  let g = null;
  const pt = (t) => ({ x: t.clientX, y: t.clientY });
  const mid = (a, b) => ({ x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2 });
  const dist = (a, b) => Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);

  canvas.addEventListener('touchstart', (e) => {
    e.preventDefault();
    if (document.activeElement !== kbInput) canvas.focus({ preventScroll: true });
    const ts = e.touches;
    if (ts.length === 1 && !g) {
      const p = pt(ts[0]);
      g = { type: 'one', t0: Date.now(), p0: p, last: p, moved: false, dragging: false, long: false };
      g.timer = setTimeout(() => {
        if (!g || g.type !== 'one' || g.moved) return;
        g.long = true;
        if (navigator.vibrate) navigator.vibrate(25);
        if (mode() === 'touchpad') {
          tMask = 1; // long press, then move: drag
          g.dragging = true;
          move(1);
        } else {
          Object.assign(cursor, toRemote(g.p0.x, g.p0.y));
          click(4); // long press: right click where the finger is
        }
      }, 500);
    } else if (ts.length >= 2) {
      if (g && g.type === 'one') {
        clearTimeout(g.timer);
        if (g.dragging) { tMask = 0; move(0); }
      }
      const m = mid(ts[0], ts[1]);
      g = { type: 'two', t0: Date.now(), d0: dist(ts[0], ts[1]) || 1, s0: view.s, m0: m, last: m, moved: false, pinch: false, acc: 0 };
    }
  }, { passive: false });

  canvas.addEventListener('touchmove', (e) => {
    e.preventDefault();
    if (!g) return;
    const ts = e.touches;
    if (g.type === 'one' && ts.length === 1) {
      const p = pt(ts[0]);
      if (!g.moved && Math.hypot(p.x - g.p0.x, p.y - g.p0.y) > 8) { g.moved = true; clearTimeout(g.timer); }
      if (!g.moved) return;
      if (mode() === 'touchpad') {
        const r = canvas.getBoundingClientRect();
        const speed = (canvas.width / r.width) * 1.3;
        cursor.x = Math.round(Math.max(0, Math.min(canvas.width - 1, cursor.x + (p.x - g.last.x) * speed)));
        cursor.y = Math.round(Math.max(0, Math.min(canvas.height - 1, cursor.y + (p.y - g.last.y) * speed)));
        move(tMask);
        placeMarker();
        followCursor();
      } else {
        if (!g.dragging) {
          g.dragging = true;
          Object.assign(cursor, toRemote(g.p0.x, g.p0.y));
          tMask = 1;
          move(1);
        }
        Object.assign(cursor, toRemote(p.x, p.y));
        move(1);
      }
      g.last = p;
    } else if (g.type === 'two' && ts.length >= 2) {
      const m = mid(ts[0], ts[1]);
      const d = dist(ts[0], ts[1]);
      if (!g.moved && (Math.abs(d - g.d0) > 12 || Math.hypot(m.x - g.m0.x, m.y - g.m0.y) > 8)) g.moved = true;
      if (!g.pinch && Math.abs(d / g.d0 - 1) > 0.12) g.pinch = true;
      if (g.pinch) {
        zoomAt(m.x, m.y, g.s0 * (d / g.d0));
        pan(m.x - g.last.x, m.y - g.last.y);
      } else if (view.s > 1.001) {
        pan(m.x - g.last.x, m.y - g.last.y);
      } else {
        // Two-finger drag scrolls: finger up scrolls the page down, as on a phone.
        g.acc += m.y - g.last.y;
        while (Math.abs(g.acc) >= 28) {
          wheel(g.acc < 0);
          g.acc += g.acc < 0 ? 28 : -28;
        }
      }
      g.last = m;
    }
  }, { passive: false });

  const end = (e) => {
    e.preventDefault();
    if (!g) return;
    if (g.type === 'one') {
      clearTimeout(g.timer);
      if (g.dragging) {
        tMask = 0;
        move(0);
      } else if (!g.moved && !g.long && Date.now() - g.t0 < 350) {
        if (mode() === 'touchscreen') Object.assign(cursor, toRemote(g.p0.x, g.p0.y));
        click(1);
        placeMarker();
      }
      g = null;
    } else if (g.type === 'two') {
      if (e.touches.length > 0) return; // wait until all fingers are up
      if (!g.moved && Date.now() - g.t0 < 400) {
        if (mode() === 'touchscreen') Object.assign(cursor, toRemote(g.m0.x, g.m0.y));
        click(4); // two-finger tap: right click
      }
      g = null;
    }
  };
  canvas.addEventListener('touchend', end, { passive: false });
  canvas.addEventListener('touchcancel', end, { passive: false });

  const MOD_CODES = { ctrl: 'ControlLeft', alt: 'AltLeft', meta: 'MetaLeft' };
  const activeMods = () => Object.keys(MOD_CODES).filter((m) => pane.touchMods[m]);
  const clearMods = () => {
    pane.touchMods.ctrl = pane.touchMods.alt = pane.touchMods.meta = false;
    if (bar) bar.updateMods();
  };
  const tapCode = (code) => {
    const mods = activeMods();
    mods.forEach((m) => sendKey(true, { code: MOD_CODES[m], key: '' }));
    sendKey(true, { code, key: '' });
    sendKey(false, { code, key: '' });
    mods.slice().reverse().forEach((m) => sendKey(false, { code: MOD_CODES[m], key: '' }));
    clearMods();
  };
  const codeForChar = (ch) => {
    if (/^[a-z]$/i.test(ch)) return `Key${ch.toUpperCase()}`;
    if (/^[0-9]$/.test(ch)) return `Digit${ch}`;
    if (ch === ' ') return 'Space';
    return null;
  };
  const typeText = (text) => {
    for (const ch of text) {
      if (ch === '\n') { tapCode('Enter'); continue; }
      const code = codeForChar(ch);
      if (activeMods().length && code) { tapCode(code); continue; }
      sendKey(true, { key: ch, code: '' });
      sendKey(false, { key: ch, code: '' });
    }
  };
  let composing = false;
  kbInput.addEventListener('compositionstart', () => { composing = true; });
  kbInput.addEventListener('compositionend', (e) => {
    composing = false;
    typeText(e.data || '');
    kbInput.value = '';
  });
  kbInput.addEventListener('input', (e) => {
    if (composing || e.isComposing) return;
    if (e.inputType === 'insertText' && e.data) typeText(e.data);
    else if (e.inputType === 'insertLineBreak' || e.inputType === 'insertParagraph') tapCode('Enter');
    else if (e.inputType === 'deleteContentBackward') tapCode('Backspace');
    kbInput.value = '';
  });
  // A hardware keyboard on a tablet sends real keys; the input event handles typed characters.
  const hardwareKey = (down) => (e) => {
    if (!down && isKeyHeld(e)) {
      e.preventDefault();
      sendKey(false, e);
      return;
    }
    if (e.isComposing || e.key === 'Unidentified' || e.key === 'Process') return;
    if (e.key.length === 1 && !e.ctrlKey && !e.altKey && !e.metaKey) return;
    if (isFsToolbarKey(e)) return;
    e.preventDefault();
    sendKey(down, e);
  };
  kbInput.addEventListener('keydown', hardwareKey(true));
  kbInput.addEventListener('keyup', hardwareKey(false));
  kbInput.addEventListener('blur', releaseKeys);

  // ---- key bar (not for view-only sessions) ----
  if (!(pane.conn && pane.conn.view_only)) {
    bar = buildKeybar(pane, el, 'graphics', (k) => {
      if (k === 'kbd') {
        if (document.activeElement === kbInput) kbInput.blur();
        else kbInput.focus({ preventScroll: true });
      } else if (k === 'cad') {
        ['ControlLeft', 'AltLeft', 'Delete'].forEach((c) => sendKey(true, { code: c, key: '' }));
        ['Delete', 'AltLeft', 'ControlLeft'].forEach((c) => sendKey(false, { code: c, key: '' }));
        clearMods();
      } else if (k === 'mode') {
        sessionPrefs.touchMode = mode() === 'touchpad' ? 'touchscreen' : 'touchpad';
        saveSessionPrefs();
        bar.setMode(modeLabel());
        placeMarker();
        showToast(mode() === 'touchpad' ? 'Touchpad mode: drag to move the pointer, tap to click' : 'Touchscreen mode: tap where you want to click');
      } else {
        tapCode(k);
      }
    });
    bar.setMode(modeLabel());
    // Double-tapping Win presses it on its own (opens the Start menu).
    bar.el.querySelector('[data-k="meta"]')?.addEventListener('dblclick', () => {
      pane.touchMods.meta = false;
      sendKey(true, { code: 'MetaLeft', key: '' });
      sendKey(false, { code: 'MetaLeft', key: '' });
      bar.updateMods();
    });
  }

  // A new remote screen size (resize, reconnect) resets the zoom and keeps the pointer inside.
  let sized = false;
  const resetView = () => {
    view.s = 1; view.tx = 0; view.ty = 0;
    if (!sized) {
      // The real screen size has arrived: start the pointer in the middle.
      sized = true;
      cursor.x = Math.round(canvas.width / 2);
      cursor.y = Math.round(canvas.height / 2);
    }
    cursor.x = Math.min(cursor.x, canvas.width - 1);
    cursor.y = Math.min(cursor.y, canvas.height - 1);
    applyView();
  };
  new MutationObserver(resetView).observe(canvas, { attributes: true, attributeFilter: ['width', 'height'] });
  new ResizeObserver(() => { clampView(); applyView(); }).observe(el);
  applyView();
}

/** Key bar for terminals on touch devices. */
function setupTerminalKeybar(pane, ws, term, el) {
  if (!isTouchDevice() || (pane.conn && pane.conn.view_only)) return;
  pane.touchMods = { ctrl: false, alt: false };
  const FKEYS = { F1: '\x1bOP', F2: '\x1bOQ', F3: '\x1bOR', F4: '\x1bOS', F5: '\x1b[15~', F6: '\x1b[17~', F7: '\x1b[18~', F8: '\x1b[19~', F9: '\x1b[20~', F10: '\x1b[21~', F11: '\x1b[23~', F12: '\x1b[24~' };
  const TILDE = { Insert: 2, Delete: 3, PageUp: 5, PageDown: 6 };
  const CURSOR = { ArrowUp: 'A', ArrowDown: 'B', ArrowRight: 'C', ArrowLeft: 'D', Home: 'H', End: 'F' };
  pane.terminalKeybar = buildKeybar(pane, el, 'terminal', (k) => {
    if (k === 'kbd') {
      if (term.textarea && document.activeElement === term.textarea) term.blur();
      else term.focus();
      return;
    }
    const mod = 1 + (pane.touchMods.alt ? 2 : 0) + (pane.touchMods.ctrl ? 4 : 0);
    let seq = '';
    if (k === 'Escape') seq = '\x1b';
    else if (k === 'Tab') seq = '\t';
    else if (CURSOR[k]) {
      const app = term.modes && term.modes.applicationCursorKeysMode;
      seq = mod > 1 ? `\x1b[1;${mod}${CURSOR[k]}` : `${app ? '\x1bO' : '\x1b['}${CURSOR[k]}`;
    } else if (TILDE[k]) seq = mod > 1 ? `\x1b[${TILDE[k]};${mod}~` : `\x1b[${TILDE[k]}~`;
    else if (FKEYS[k]) seq = FKEYS[k];
    if (!seq) return;
    if (pane.touchMods.alt && (k === 'Escape' || k === 'Tab' || FKEYS[k])) seq = `\x1b${seq}`;
    pane.touchMods.ctrl = pane.touchMods.alt = false;
    if (ws.readyState === WebSocket.OPEN) ws.send(seq);
  });
}

/** Sticky Ctrl / Alt from the key bar turn the next typed character into a control key. */
function applyTerminalTouchMods(pane, data) {
  const m = pane.touchMods;
  if (!m || (!m.ctrl && !m.alt) || data.length !== 1) return data;
  let out = data;
  if (m.ctrl) {
    const c = data.toUpperCase().charCodeAt(0);
    if (c >= 64 && c <= 95) out = String.fromCharCode(c - 64);
    else if (data === ' ') out = '\x00';
  }
  if (m.alt) out = `\x1b${out}`;
  m.ctrl = m.alt = false;
  if (pane.terminalKeybar) pane.terminalKeybar.updateMods();
  return out;
}

// Session preferences (Settings > Sessions), saved per user on the server.
const SESSION_PREF_DEFAULTS = { confirmClose: true, homeAtSignIn: true, closeButton: 'subtle', touchMode: 'touchpad', termFontTouch: 13, termFontDesk: 13 };
let sessionPrefs = { ...SESSION_PREF_DEFAULTS };

function applySessionPrefs(p) {
  sessionPrefs = { ...SESSION_PREF_DEFAULTS, ...(p || {}) };
  if (!['subtle', 'red', 'hidden'].includes(sessionPrefs.closeButton)) sessionPrefs.closeButton = 'subtle';
  document.body.classList.toggle('close-btn-red', sessionPrefs.closeButton === 'red');
  document.body.classList.toggle('close-btn-hidden', sessionPrefs.closeButton === 'hidden');
  const confirmBox = document.getElementById('pref-confirm-close');
  if (confirmBox) confirmBox.checked = !!sessionPrefs.confirmClose;
  const homeBox = document.getElementById('pref-home-at-signin');
  if (homeBox) homeBox.checked = sessionPrefs.homeAtSignIn !== false;
  const closeSel = document.getElementById('pref-close-button');
  if (closeSel) closeSel.value = sessionPrefs.closeButton;
  // Terminals opened before the preferences arrived take the remembered text size.
  setTermFontSize(termFontSize(), { save: false });
}

// ---- Terminal text size: pinch, the tools menu, Ctrl+Shift+plus/minus/0 ----
// Remembered on the account, separately for touch screens and for PCs.
const TERM_FONT_MIN = 8;
const TERM_FONT_MAX = 28;
const TERM_FONT_DEFAULT = 13;
let termFontSaveTimer = null;

function termFontKey() {
  return isTouchDevice() ? 'termFontTouch' : 'termFontDesk';
}

function termFontSize() {
  const v = Math.round(Number(sessionPrefs[termFontKey()]));
  return v >= TERM_FONT_MIN && v <= TERM_FONT_MAX ? v : TERM_FONT_DEFAULT;
}

/** Set the text size of every open terminal (they refit, the servers get the new size). */
function setTermFontSize(size, { save = true } = {}) {
  const n = Math.max(TERM_FONT_MIN, Math.min(TERM_FONT_MAX, Math.round(size)));
  sessionPrefs[termFontKey()] = n;
  for (const list of Object.values(state.paneTabs || {})) {
    for (const sess of list || []) {
      if (sess.terminal && sess.terminal.options.fontSize !== n) {
        sess.terminal.options.fontSize = n;
        if (sess.refitTerminal) sess.refitTerminal();
      }
    }
  }
  document.querySelectorAll('.stm-size-value').forEach((el) => { el.textContent = String(n); });
  if (save) {
    clearTimeout(termFontSaveTimer);
    termFontSaveTimer = setTimeout(saveSessionPrefs, 800);
  }
  return n;
}

/** Ctrl+Shift with plus, minus or 0: +1, -1 or 0 (reset); null for other keys. */
function termFontShortcut(ev) {
  if (!ev.ctrlKey || !ev.shiftKey || ev.altKey || ev.metaKey) return null;
  if (ev.key === '+' || ev.key === '=' || ev.code === 'NumpadAdd') return 1;
  if (ev.key === '-' || ev.key === '_' || ev.code === 'NumpadSubtract') return -1;
  if (ev.key === '0' || ev.key === ')' || ev.code === 'Digit0' || ev.code === 'Numpad0') return 0;
  return null;
}

/** A short "Text 15" in the middle of the terminal while the size changes. */
function showTermSizeHint(pane) {
  if (!pane.el) return;
  let hint = pane.el.querySelector('.term-size-hint');
  if (!hint) {
    hint = document.createElement('div');
    hint.className = 'term-size-hint';
    pane.el.appendChild(hint);
  }
  hint.textContent = `Text ${termFontSize()}`;
  hint.classList.add('show');
  clearTimeout(hint.hideTimer);
  hint.hideTimer = setTimeout(() => hint.classList.remove('show'), 900);
}

/** Two fingers apart or together on a terminal: bigger or smaller text, live. */
function setupTerminalPinch(pane, el) {
  let pinch = null;
  let frame = 0;
  const dist = (t) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
  el.addEventListener('touchstart', (e) => {
    if (e.touches.length === 2) pinch = { d: dist(e.touches) || 1, size: termFontSize() };
  }, { capture: true, passive: true });
  el.addEventListener('touchmove', (e) => {
    if (!pinch || e.touches.length !== 2) return;
    e.preventDefault();
    e.stopPropagation();
    const want = Math.round(pinch.size * (dist(e.touches) / pinch.d));
    if (frame || want === termFontSize()) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      setTermFontSize(want, { save: false });
      showTermSizeHint(pane);
    });
  }, { capture: true, passive: false });
  const end = (e) => {
    if (pinch && e.touches.length < 2) {
      pinch = null;
      setTermFontSize(termFontSize()); // remembered once the fingers lift
    }
  };
  el.addEventListener('touchend', end, { capture: true, passive: true });
  el.addEventListener('touchcancel', end, { capture: true, passive: true });
}

function saveSessionPrefs() {
  apiFetch('api/me/preferences', { method: 'PUT', body: JSON.stringify({ sessions: sessionPrefs }) }).catch(() => {});
}

document.addEventListener('change', (e) => {
  if (!e.target) return;
  if (e.target.id === 'pref-confirm-close') {
    applySessionPrefs({ ...sessionPrefs, confirmClose: e.target.checked });
    saveSessionPrefs();
  } else if (e.target.id === 'pref-home-at-signin') {
    applySessionPrefs({ ...sessionPrefs, homeAtSignIn: e.target.checked });
    saveSessionPrefs();
  } else if (e.target.id === 'pref-close-button') {
    applySessionPrefs({ ...sessionPrefs, closeButton: e.target.value });
    saveSessionPrefs();
  }
});

/** Pane close button: ask first (if enabled) when a live session would be closed. */
async function requestClosePane(paneIndex) {
  const pane = state.panes[paneIndex];
  if (pane) requestCloseTab(pane.tabId);
}

// ================= Sound from remote desktops (#25) =================
// The server forwards the remote machine's sound as raw PCM; it is queued gap-free
// through Web Audio. Browsers block sound until the user has clicked the page.
const AUDIO_RATE = 44100;
const AUDIO_ICON_ON = '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6 9H2v6h4l5 4V5z"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>';
const AUDIO_ICON_OFF = '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6 9H2v6h4l5 4V5z"/><line x1="22" y1="9" x2="16" y2="15"/><line x1="16" y1="9" x2="22" y2="15"/></svg>';

function playPaneAudio(pane, buf) {
  if (!pane.audio) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const gain = ctx.createGain();
    gain.connect(ctx.destination);
    pane.audio = { ctx, gain, nextTime: 0, muted: false };
    ctx.onstatechange = () => updatePaneAudioButton(pane);
    if (ctx.state === 'suspended') {
      // Blocked until a click or key press anywhere on the page.
      const resume = () => {
        if (pane.audio && pane.audio.ctx === ctx) ctx.resume().catch(() => {});
        document.removeEventListener('pointerdown', resume, true);
        document.removeEventListener('keydown', resume, true);
      };
      document.addEventListener('pointerdown', resume, true);
      document.addEventListener('keydown', resume, true);
      ctx.resume().catch(() => {});
    }
    updatePaneAudioButton(pane);
  }
  const a = pane.audio;
  if (a.ctx.state !== 'running') return; // drop sound while blocked instead of piling it up

  const frames = Math.floor((buf.byteLength - 1) / 4);
  if (frames <= 0) return;
  const pcm = new DataView(buf, 1);
  const audioBuf = a.ctx.createBuffer(2, frames, AUDIO_RATE);
  const left = audioBuf.getChannelData(0);
  const right = audioBuf.getChannelData(1);
  for (let i = 0; i < frames; i++) {
    left[i] = pcm.getInt16(i * 4, true) / 32768;
    right[i] = pcm.getInt16(i * 4 + 2, true) / 32768;
  }
  const now = a.ctx.currentTime;
  // Small safety margin; start over if the queue fell behind or ran far ahead (lag).
  if (a.nextTime < now + 0.02 || a.nextTime > now + 0.5) a.nextTime = now + 0.06;
  const src = a.ctx.createBufferSource();
  src.buffer = audioBuf;
  src.connect(a.gain);
  src.start(a.nextTime);
  a.nextTime += audioBuf.duration;
}

// ---- Microphone into RDP sessions (#37) ----
const MIC_ICON_ON = '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="2" width="6" height="12" rx="3"/><path d="M19 10v1a7 7 0 0 1-14 0v-1"/><line x1="12" y1="19" x2="12" y2="22"/></svg>';
const MIC_ICON_OFF = '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="2" y1="2" x2="22" y2="22"/><path d="M18.89 13.23A7 7 0 0 0 19 11v-1"/><path d="M5 10v1a7 7 0 0 0 12 5"/><path d="M15 9.34V5a3 3 0 0 0-5.68-1.33"/><path d="M9 9v2a3 3 0 0 0 5.12 2.12"/><line x1="12" y1="19" x2="12" y2="22"/></svg>';
/** Sends the browser's sound, 128 samples at a time, to the page. */
const MIC_WORKLET = `class RemoteMicTap extends AudioWorkletProcessor {
  process(inputs) { const ch = inputs[0] && inputs[0][0]; if (ch) this.port.postMessage(ch.slice(0)); return true; }
}
registerProcessor('remote-mic-tap', RemoteMicTap);`;

function connSetting(conn, key) {
  try { return !!JSON.parse(conn.settings_json || '{}')[key]; } catch (e) { return false; }
}

// ---- Single apps (#11, #50): the app bar, several apps in one Windows session ----

/** The windows of an app session changed: remember them, update the bar and the tab title. */
function onAppWindows(pane, ws, bodyEl, msg) {
  const known = new Set((pane.appWindows || []).map(w => w.id));
  pane.appWindows = Array.isArray(msg.windows) ? msg.windows : [];
  pane.appActive = msg.active ?? null;
  pane.appOwners = pane.appOwners || {};
  // New main windows belong to the app started last in this session (the first app at first).
  let bringForward = null;
  for (const w of pane.appWindows) {
    if (known.has(w.id) || pane.appOwners[w.id]) continue;
    const launched = (pane.appLaunchQueue || []).shift();
    // Windows opens a program started in a running session behind the others: bring it forward.
    if (launched && !w.minimized) bringForward = w.id;
    const owner = launched || pane.appLastOwner || (pane.conn && pane.conn.id);
    if (!owner) continue;
    pane.appOwners[w.id] = owner;
    pane.appLastOwner = owner;
    const url = pane.appIconUrls && pane.appIconUrls[w.id];
    if (url) rememberAppIcon(owner, url);
  }
  if (bringForward !== null && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify({ type: 'app_window', id: bringForward, action: 'activate' }));
  }
  const active = pane.appWindows.find(w => w.id === pane.appActive);
  const title = active ? active.title : '';
  if (title !== (pane.appTitle || '')) {
    pane.appTitle = title;
    if (state.panes[pane.id] === pane) renderPaneHeader(pane.id);
    else renderPaneTabs(pane.id);
  }
  pane.renderAppBar = () => renderAppBar(pane, ws, bodyEl);
  pane.renderAppBar();
}

/** A window's icon (RGBA pixels from the server) as a picture for the bar. */
function onAppIcon(pane, msg) {
  const w = Number(msg.width), h = Number(msg.height);
  if (!w || !h || w > 256 || h > 256 || typeof msg.rgba !== 'string') return;
  try {
    const bytes = Uint8ClampedArray.from(atob(msg.rgba), ch => ch.charCodeAt(0));
    if (bytes.length !== w * h * 4) return;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    c.getContext('2d').putImageData(new ImageData(bytes, w, h), 0, 0);
    const url = c.toDataURL('image/png');
    pane.appIconUrls = pane.appIconUrls || {};
    pane.appIconUrls[msg.id] = url;
    const owner = pane.appOwners && pane.appOwners[msg.id];
    if (owner) rememberAppIcon(owner, url);
    if (pane.renderAppBar) pane.renderAppBar();
  } catch (e) { /* a broken icon is left out */ }
}

/** The bar at the bottom of an app session: its windows, like a taskbar. */
function renderAppBar(pane, ws, bodyEl) {
  let bar = bodyEl.querySelector('.app-bar');
  if (!bar) {
    bar = document.createElement('div');
    bar.className = 'app-bar';
    bar.setAttribute('role', 'toolbar');
    bar.setAttribute('aria-label', 'Open windows');
    // Clicks on the bar are not clicks in the remote session.
    ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'touchstart', 'touchend', 'wheel', 'contextmenu', 'dblclick']
      .forEach(t => bar.addEventListener(t, e => e.stopPropagation(), { passive: t.startsWith('touch') || t === 'wheel' }));
    bar.addEventListener('click', (e) => {
      e.stopPropagation();
      const btn = e.target.closest('[data-win]');
      if (!btn || ws.readyState !== WebSocket.OPEN) return;
      const id = Number(btn.dataset.win);
      const w = (pane.appWindows || []).find(x => x.id === id);
      if (!w) return;
      // Like a taskbar: a minimised window comes back, the active one is minimised.
      const action = w.minimized ? 'restore' : id === pane.appActive ? 'minimize' : 'activate';
      ws.send(JSON.stringify({ type: 'app_window', id, action }));
      if (pane.canvas) pane.canvas.focus();
    });
    bodyEl.appendChild(bar);
  }
  const wins = pane.appWindows || [];
  bar.hidden = !wins.length;
  const fallback = PROTOCOL_ICONS.rdp;
  bar.innerHTML = wins.map((w) => {
    const icon = pane.appIconUrls && pane.appIconUrls[w.id];
    const active = w.id === pane.appActive && !w.minimized;
    const tip = w.minimized ? `${w.title} (minimised; click to show)` : active ? `${w.title} (click to minimise)` : w.title;
    return `<button type="button" class="app-bar-item${active ? ' active' : ''}${w.minimized ? ' minimized' : ''}" data-win="${w.id}" title="${escapeHtml(tip)}" aria-pressed="${active}">
        <span class="app-bar-icon">${icon ? `<img src="${icon}" alt="">` : fallback}</span><span class="app-bar-title">${escapeHtml(w.title)}</span>
      </button>`;
  }).join('');
}

/** Program icons seen in app sessions, per connection, offered as the connection's icon. */
function appIconCache() {
  try { return JSON.parse(localStorage.getItem('remote_app_icons') || '{}') || {}; } catch (e) { return {}; }
}

function rememberAppIcon(connId, url) {
  const cache = appIconCache();
  if (cache[connId] === url) return;
  cache[connId] = url;
  try { localStorage.setItem('remote_app_icons', JSON.stringify(cache)); } catch (e) { /* full: not kept */ }
}

/** Machine and Windows account of an RDP connection: apps with the same one share a session. */
function windowsAccountKey(c) {
  let settings = {};
  try { settings = JSON.parse(c.settings_json || '{}') || {}; } catch (e) {}
  const raw = String(c.username || '').trim();
  const at = raw.indexOf('\\');
  const [domain, user] = at >= 0 ? [raw.slice(0, at), raw.slice(at + 1)] : [String(settings.domain || '').trim(), raw];
  return [String(c.host || '').trim().toLowerCase(), c.port, user.toLowerCase(), domain.toLowerCase()].join('|');
}

/** An open app session on the same machine and Windows account, which can start this app. */
function appSessionFor(conn) {
  if (conn.protocol !== 'rdp' || !isAppConnection(conn) || conn.view_only || conn.shareToken) return null;
  const key = windowsAccountKey(conn);
  return Object.values(state.paneTabs || {}).flat().find(t => t && t.conn && t.status === 'connected'
    && t.socket && t.socket.readyState === WebSocket.OPEN
    && !t.conn.shareToken && !t.conn.view_only && !t.conn.isPool
    && t.conn.protocol === 'rdp' && isAppConnection(t.conn) && windowsAccountKey(t.conn) === key) || null;
}

/** Show an open session, in its pane or as a floating window. */
function focusSession(sess) {
  if (isFloatKey(sess.id)) {
    if (sess.float && sess.float.minimized) restoreFloat(sess.id);
    focusFloat(sess.id);
    focusFloatSession(sess.id);
  } else {
    switchTab(sess.tabId);
  }
}

/** Open an app in a running session: its window comes forward, or Windows starts it there. */
function launchAppInSession(sess, conn) {
  focusSession(sess);
  const owned = (sess.appWindows || []).find(w => sess.appOwners && sess.appOwners[w.id] === conn.id);
  if (owned) {
    sess.socket.send(JSON.stringify({ type: 'app_window', id: owned.id, action: owned.minimized ? 'restore' : 'activate' }));
    return;
  }
  sess.appLaunchQueue = sess.appLaunchQueue || [];
  sess.appLaunchQueue.push(conn.id);
  sess.socket.send(JSON.stringify({ type: 'app_launch', connection_id: conn.id }));
  showToast(`Opening ${conn.name}…`);
}

/** At session start: check that a microphone may be used (the browser asks once). */
async function prepareMic(pane) {
  pane.mic = { muted: false, live: false, state: 'asking' };
  updatePaneMicButton(pane);
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    pane.mic.state = 'unavailable';
    updatePaneMicButton(pane);
    showToast('The microphone needs Remote to be opened over HTTPS (or on this computer).', 'warning');
    return;
  }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    stream.getTracks().forEach((t) => t.stop());
    if (!pane.mic) return;
    pane.mic.state = 'ready';
  } catch (e) {
    if (!pane.mic) return;
    pane.mic.state = 'denied';
    showToast('The browser did not allow the microphone. Click the microphone button in the pane to try again.', 'warning');
  }
  updatePaneMicButton(pane);
  if (pane.mic.pendingOpen) onMicState(pane, pane.socket, pane.mic.pendingOpen);
}

/** Windows started or stopped recording. */
function onMicState(pane, ws, msg) {
  if (!pane.mic) return;
  if (!msg.open) {
    pane.mic.pendingOpen = null;
    stopMicCapture(pane);
    return;
  }
  if (pane.mic.state !== 'ready') {
    pane.mic.pendingOpen = msg; // started once permission is there
    return;
  }
  startMicCapture(pane, ws, msg.rate, msg.channels);
}

async function startMicCapture(pane, ws, rate, channels) {
  stopMicCapture(pane);
  const m = pane.mic;
  if (!m) return;
  const gen = m.gen; // a newer start or a stop makes this capture stale
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    if (pane.mic !== m || pane.socket !== ws || m.gen !== gen) { stream.getTracks().forEach((t) => t.stop()); return; }
    const ctx = new AudioContext();
    const url = URL.createObjectURL(new Blob([MIC_WORKLET], { type: 'application/javascript' }));
    await ctx.audioWorklet.addModule(url);
    URL.revokeObjectURL(url);
    const src = ctx.createMediaStreamSource(stream);
    const tap = new AudioWorkletNode(ctx, 'remote-mic-tap');
    const silent = ctx.createGain();
    silent.gain.value = 0;
    src.connect(tap);
    tap.connect(silent).connect(ctx.destination);
    // Resample to the rate Windows asked for, 16-bit, in packets of about 20 ms.
    const step = ctx.sampleRate / rate;
    const packetFrames = Math.max(1, Math.round(rate / 50));
    let pos = 0;
    let prev = 0;
    let out = new Int16Array(packetFrames * channels);
    let n = 0;
    tap.port.onmessage = (e) => {
      // Sound still queued from a capture that was stopped (format change, close) is dropped.
      if (m.gen !== gen) return;
      const input = e.data;
      const muted = m.muted;
      while (pos < input.length) {
        const i = Math.floor(pos);
        const frac = pos - i;
        const a = i === 0 ? prev : input[i - 1];
        const b = input[i];
        let v = muted ? 0 : a + (b - a) * frac;
        v = Math.max(-1, Math.min(1, v));
        const s = v < 0 ? v * 0x8000 : v * 0x7fff;
        for (let c = 0; c < channels; c++) out[n++] = s;
        if (n >= out.length) {
          if (ws.readyState === WebSocket.OPEN && ws.bufferedAmount < 256 * 1024) {
            const pkt = new Uint8Array(1 + out.byteLength);
            pkt[0] = 0x11;
            pkt.set(new Uint8Array(out.buffer), 1);
            ws.send(pkt);
          }
          out = new Int16Array(packetFrames * channels);
          n = 0;
        }
        pos += step;
      }
      pos -= input.length;
      prev = input[input.length - 1];
    };
    if (ctx.state !== 'running') ctx.resume().catch(() => {});
    m.capture = { stream, ctx };
    m.live = true;
  } catch (e) {
    m.live = false;
    showToast(`The microphone could not start: ${e.message || e}`, 'warning');
  }
  updatePaneMicButton(pane);
}

function stopMicCapture(pane) {
  const m = pane.mic;
  if (!m) return;
  m.gen = (m.gen || 0) + 1;
  if (m.capture) {
    m.capture.stream.getTracks().forEach((t) => t.stop());
    try { m.capture.ctx.close(); } catch (e) {}
    m.capture = null;
  }
  m.live = false;
  updatePaneMicButton(pane);
}

function stopPaneMic(pane) {
  if (!pane.mic) return;
  stopMicCapture(pane);
  pane.mic = null;
  updatePaneMicButton(pane);
}

function togglePaneMic(paneIndex) {
  const pane = state.panes[paneIndex];
  const m = pane && pane.mic;
  if (!m) return;
  if (m.state === 'denied' || m.state === 'unavailable') {
    prepareMic(pane);
    return;
  }
  m.muted = !m.muted;
  updatePaneMicButton(pane);
}

function updatePaneMicButton(pane) {
  if (state.panes[pane.id] !== pane) return;
  const btn = document.getElementById(`pane-${pane.id}-mic-btn`);
  if (!btn) return;
  const m = pane.mic;
  if (!m) {
    btn.style.display = 'none';
    btn.className = 'pane-btn pane-mic-btn';
    return;
  }
  btn.style.display = '';
  const broken = m.state === 'denied' || m.state === 'unavailable';
  btn.className = `pane-btn pane-mic-btn${broken ? ' blocked' : m.muted ? ' muted' : m.live ? ' live' : ''}`;
  btn.innerHTML = broken || m.muted ? MIC_ICON_OFF : MIC_ICON_ON;
  btn.title = m.state === 'unavailable' ? 'The microphone needs Remote to be opened over HTTPS'
    : m.state === 'denied' ? 'The browser did not allow the microphone: click to try again'
    : m.state === 'asking' ? 'Waiting for permission to use the microphone'
    : m.muted ? (m.live ? 'Microphone muted (Windows hears silence): click to unmute' : 'Microphone muted: click to unmute')
    : m.live ? 'Microphone is live: Windows is recording. Click to mute'
    : 'Microphone ready: it turns on when a program in Windows records. Click to mute';
}

function stopPaneAudio(pane) {
  if (pane.audio) {
    try { pane.audio.ctx.close(); } catch (e) {}
    pane.audio = null;
  }
  updatePaneAudioButton(pane);
}

function togglePaneAudio(paneIndex) {
  const pane = state.panes[paneIndex];
  const a = pane && pane.audio;
  if (!a) return;
  if (a.ctx.state !== 'running') {
    a.ctx.resume().catch(() => {});
    a.muted = false;
  } else {
    a.muted = !a.muted;
  }
  a.gain.gain.value = a.muted ? 0 : 1;
  updatePaneAudioButton(pane);
}

function updatePaneAudioButton(pane) {
  if (state.panes[pane.id] !== pane) return; // a hidden tab: its sound keeps playing, the button is not its
  const btn = document.getElementById(`pane-${pane.id}-audio-btn`);
  if (!btn) return;
  const a = pane.audio;
  if (!a) {
    btn.style.display = 'none';
    btn.classList.remove('blocked');
    return;
  }
  const blocked = a.ctx.state !== 'running';
  btn.style.display = '';
  btn.classList.toggle('blocked', blocked);
  btn.innerHTML = blocked || a.muted ? AUDIO_ICON_OFF : AUDIO_ICON_ON;
  btn.title = blocked ? 'Sound is blocked by the browser: click to enable sound' : a.muted ? 'Unmute sound' : 'Mute sound';
}

/**
 * Remote desktops that cannot be seen (hidden tab, pane hidden by the layout or by another
 * pane in full window, browser tab in the background) ask the server to stop sending screen
 * updates, saving bandwidth and CPU (#7). Pausing waits a moment so quick tab flicks do not
 * cause churn; showing resumes at once and the server repaints the whole screen.
 */
const PAUSE_HIDDEN_AFTER_MS = 1500;
function watchSessionVisibility(pane, ws, el) {
  let onScreen = true;
  let reported = true; // what the server was last told
  let timer = null;
  const report = (visible) => {
    if (visible === reported || ws.readyState !== WebSocket.OPEN) return;
    reported = visible;
    pane.paused = !visible;
    ws.send(JSON.stringify({ type: 'visibility', visible }));
  };
  const update = () => {
    const visible = onScreen && !document.hidden;
    clearTimeout(timer);
    if (visible) report(true);
    else timer = setTimeout(() => report(false), PAUSE_HIDDEN_AFTER_MS);
  };
  const io = new IntersectionObserver((entries) => {
    onScreen = entries[entries.length - 1].isIntersecting;
    update();
  });
  io.observe(el);
  document.addEventListener('visibilitychange', update);
  ws.addEventListener('open', update);
  const stop = () => {
    clearTimeout(timer);
    io.disconnect();
    document.removeEventListener('visibilitychange', update);
  };
  ws.addEventListener('close', stop);
  pane.stopVisibilityWatch = stop;
}

/** Stop a session's connection and free its screen or terminal (the tab itself stays). */
function teardownSession(pane) {
  if (pane.stopVisibilityWatch) {
    pane.stopVisibilityWatch();
    pane.stopVisibilityWatch = null;
  }
  pane.paused = false;
  pane.sessionId = null;
  pane.share = null;
  pane.recording = false;
  pane.poolMember = null;
  if (document.getElementById('pane-share-dropdown')?.dataset.tab === String(pane.tabId)) document.getElementById('pane-share-dropdown').remove();
  if (pane.resizeObserver) {
    pane.resizeObserver.disconnect();
    pane.resizeObserver = null;
  }
  if (pane.terminal) {
    try {
      pane.terminal.dispose();
    } catch (e) {}
    pane.terminal = null;
    pane.fitAddon = null;
  }
  if (pane.canvas) {
    pane.canvas = null;
    pane.ctx = null;
  }
  if (pane.socket) {
    pane.socket.onclose = null;
    pane.socket.close();
    pane.socket = null;
  }
  stopPaneAudio(pane);
  stopPaneMic(pane);
}

/** Disconnect a session and show the "Ready for Session" screen in its tab. */
function disconnectSession(pane) {
  const prevConn = pane.conn;
  teardownSession(pane);
  pane.conn = null;
  pane.parked = false;
  pane.status = 'idle';
  pane.statsText = '';
  pane.statsColor = '';
  pane.lastConn = prevConn || pane.lastConn || null;
  const again = pane.lastConn;

  const reconnectBtn = again ? `
    <button class="btn btn-secondary" onclick="event.stopPropagation(); reconnectTab(${pane.tabId})" style="display: flex; align-items: center; gap: 6px; font-size: 11px; margin-top: 4px; padding: 5px 10px;">
      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21.5 2v6h-6M21.34 15.57a10 10 0 1 1-.57-8.38l5.67-5.67"/></svg>
      Reconnect ${escapeHtml(again.name)}
    </button>
  ` : '';

  pane.el.innerHTML = `
    <div class="pane-empty-state">
      <div class="empty-icon"><img src="assets/icons/remote-160.webp" alt="Remote" class="empty-brand-img" /></div>
      <h3>Ready for Session</h3>
      <div style="display: flex; flex-direction: column; align-items: center; gap: 8px;">
        <button class="btn btn-primary" onclick="openConnectionsModal()">Connect Target</button>
        <button class="btn btn-secondary" onclick="event.stopPropagation(); showLauncher()">Home</button>
        ${reconnectBtn}
      </div>
    </div>
  `;
  renderPaneHeader(pane.id);
}

/** Disconnect the selected tab of a pane. */
function disconnectPane(paneIndex) {
  disconnectSession(state.panes[paneIndex]);
}

// ================= Tabs inside a pane (#7) =================
// Each tab is its own session record; state.panes[i] is the tab shown in pane i and
// state.paneTabs[i] lists all of them. Sessions in hidden tabs keep running.
let nextTabId = 1;

function makeSession(paneIndex) {
  const el = document.createElement('div');
  el.className = 'pane-tab-body';
  return {
    id: paneIndex, tabId: nextTabId++, el,
    socket: null, conn: null, type: null, canvas: null, ctx: null, terminal: null, fitAddon: null, resizeObserver: null,
    status: 'idle', statsText: '', statsColor: '',
  };
}

/** Wrap each pane's starting content in its first tab. */
function initPaneTabs() {
  state.paneTabs = {};
  for (let i = 1; i <= 4; i++) {
    const body = document.getElementById(`pane-${i}-body`);
    const sess = Object.assign(state.panes[i], makeSession(i));
    while (body.firstChild) sess.el.appendChild(body.firstChild);
    body.appendChild(sess.el);
    state.paneTabs[i] = [sess];
    renderPaneHeader(i);
  }
}

function findTab(tabId) {
  for (const list of Object.values(state.paneTabs || {})) {
    const t = list.find(s => s.tabId === tabId);
    if (t) return t;
  }
  return null;
}

/** Add an empty tab to a pane and show it. */
function addPaneTab(paneIndex) {
  const sess = makeSession(paneIndex);
  document.getElementById(`pane-${paneIndex}-body`).appendChild(sess.el);
  state.paneTabs[paneIndex].push(sess);
  switchTab(sess.tabId);
  return sess;
}

/** Show a tab in its pane. */
function switchTab(tabId) {
  const sess = findTab(tabId);
  if (!sess) return;
  const i = sess.id;
  state.panes[i] = sess;
  showSelectedTab(i);
  activatePane(i);
  renderPaneHeader(i);
  // A terminal measured while hidden has no size: fit it now that it is visible.
  setTimeout(() => {
    if (state.panes[i] !== sess) return;
    if (sess.fitAddon && sess.terminal) {
      try { sess.fitAddon.fit(); } catch (e) {}
    }
    if (sess.terminal) sess.terminal.focus();
    else if (sess.canvas) sess.canvas.focus();
  }, 30);
}

/** "+" in the pane header: pick a connection for a new tab in this pane. */
function openNewTab(e, paneIndex) {
  if (e) e.stopPropagation();
  activatePane(paneIndex);
  openConnectionsModal();
  state.newTabPane = paneIndex;
}

function reconnectTab(tabId) {
  const sess = findTab(tabId);
  const conn = sess && (sess.conn || sess.lastConn);
  if (!conn) return;
  if (state.panes[sess.id] !== sess) switchTab(tabId);
  activatePane(sess.id);
  connectToTarget(conn.id, { session: sess });
}

/** "Clear" on a disconnected tab: close it, or empty it when it is the pane's only tab. */
function clearTab(tabId) {
  const sess = findTab(tabId);
  if (!sess) return;
  if (isFloatKey(sess.id)) closeFloat(sess.id);
  else if (state.paneTabs[sess.id].length > 1) removeTab(sess);
  else disconnectSession(sess);
}

/** Close a tab (asks first for a live session when that is switched on in Settings). */
async function requestCloseTab(tabId) {
  const sess = findTab(tabId);
  if (!sess) return;
  if (sess.conn && sess.socket && sessionPrefs.confirmClose) {
    const ok = await uiConfirm(`Disconnect from ${sess.conn.name}?`, { title: 'Close session', okText: 'Disconnect', danger: true });
    if (!ok) return;
  }
  if (isFloatKey(sess.id)) closeFloat(sess.id);
  else if (state.paneTabs[sess.id].length > 1) removeTab(sess);
  else disconnectSession(sess);
}

function removeTab(sess) {
  const i = sess.id;
  const list = state.paneTabs[i];
  const idx = list.indexOf(sess);
  teardownSession(sess);
  sess.conn = null;
  sess.el.remove();
  list.splice(idx, 1);
  if (state.panes[i] === sess) switchTab(list[Math.min(idx, list.length - 1)].tabId);
  else renderPaneHeader(i);
}

/** Close every tab of a pane and leave one empty tab (sign-out, user change). */
function resetPaneTabs(paneIndex) {
  const list = state.paneTabs[paneIndex];
  while (list.length > 1) removeTab(list[list.length - 1]);
  list[0].lastConn = null;
  disconnectSession(list[0]);
}

/** Ping or status text in the pane header, shown only for the selected tab. */
function refreshPaneStats(sess) {
  renderPaneTabs(sess.id);
  if (state.panes[sess.id] !== sess) return;
  const el = document.getElementById(`pane-${sess.id}-stats`);
  if (!el) return;
  el.style.display = sess.statsText ? 'inline-block' : 'none';
  const video = sess.status === 'connected' ? videoStatus(sess) : null;
  el.textContent = video ? `${sess.statsText} · ${video.label}` : sess.statsText;
  el.title = video ? `${video.detail}\n\nClick for help about video.` : '';
  el.style.cursor = video ? 'help' : '';
  el.onclick = video ? (e) => { e.stopPropagation(); openHelp('video'); } : null;
  el.style.color = sess.statsColor || '';
}

/** Video (#52): what the graphics commands tell about video, for the session's status. */
function videoStatusHooks(pane) {
  let idle = null;
  return {
    status(st) {
      if (!pane.videoInfo) return;
      pane.videoInfo.windows = st;
      refreshPaneStats(pane);
    },
    video() {
      const v = pane.videoInfo;
      if (!v) return;
      clearTimeout(idle);
      idle = setTimeout(() => { v.playing = false; refreshPaneStats(pane); }, 3000);
      if (!v.playing) { v.playing = true; refreshPaneStats(pane); }
    },
  };
}

/** Video (#52): whether Windows sends this session video, or why not: { label, detail }. */
function videoStatus(sess) {
  const v = sess.videoInfo;
  if (!v || !sess.conn || sess.conn.protocol !== 'rdp') return null;
  const off = (detail) => ({ label: 'no video', detail });
  if (v.offer === 'legacy') return off('No video: this connection uses the way of signing in of older Windows versions (XP, Server 2003), which have no video.');
  if (v.offer === 'app') return off('No video: single apps do not use video yet. Whole desktops do.');
  if (v.offer === 'browser' || (!videoPlayback.ok && v.windows !== 1)) {
    if (!window.isSecureContext) return off('No video: browsers only play video on secure pages. Open Remote with https:// to get video.');
    if (typeof VideoDecoder === 'undefined') return off('No video: this browser cannot play video. A current browser version can.');
    return off('No video: this device cannot play H.264 video in the browser.');
  }
  if (v.windows === 2) return off('Video is off for everyone while someone watching cannot play it. It comes back when they leave.');
  if (v.windows === 0) return off('No video: Windows did not agree to send video. An older Windows version, or video is turned off on that computer.');
  if (v.windows === 1) {
    return v.playing
      ? { label: '▶ video', detail: 'Video on: Windows is sending video now.' }
      : { label: 'video', detail: 'Video on: Windows sends moving things (videos, animations) as video, and still parts as pictures. With a graphics card and its settings switched on, Windows can send the whole screen as video.' };
  }
  // Nothing from Windows yet: it opens its graphics channel soon after connecting.
  if (Date.now() - v.since < 15000) return null;
  return off('No video: Windows did not open its graphics channel. Older Windows versions (before Windows 8 and Server 2012) have no video.');
}

/** Title, protocol, tabs and buttons in a pane's header, for its selected tab. */
function renderPaneHeader(paneIndex) {
  const sess = state.panes[paneIndex];
  if (!sess || !state.paneTabs) return;
  const titleEl = document.getElementById(`pane-${paneIndex}-title`);
  const protoEl = document.getElementById(`pane-${paneIndex}-proto`);
  const conn = sess.conn;
  if (titleEl) {
    if (conn) {
      const tagText = conn.shareToken ? `SHARED BY ${conn.sharedBy || ''}${conn.view_only ? ' · VIEW ONLY' : ''}` : conn.view_only ? 'VIEW-ONLY' : '';
      const viewOnlyTag = tagText
        ? ` <span class="pane-title-tag">${escapeHtml(tagText)}</span>`
        : '';
      // Recorded sessions say so, for the owner and for share viewers (#31).
      const recTag = sess.recording
        ? ' <span class="pane-title-tag pane-rec-tag" title="This session is being recorded">REC</span>'
        : '';
      const poolTag = conn.isPool && sess.poolMember ? ` <span class="pane-pool-member" title="The pool sent you to this machine">→ ${escapeHtml(sess.poolMember)}</span>` : '';
      // An app session names its active window (#50).
      const appTag = sess.appTitle && sess.appTitle !== conn.name ? ` <span class="pane-title-note pane-app-title">${escapeHtml(sess.appTitle)}</span>` : '';
      titleEl.innerHTML = `${connIconHtml(conn.icon, conn.isPool ? 'pool' : conn.protocol, 'conn-icon-sm')} ${escapeHtml(conn.name)}${appTag}${poolTag}${recTag}${viewOnlyTag}`;
    } else if (sess.parked && sess.lastConn) {
      const c = sess.lastConn;
      titleEl.innerHTML = `${connIconHtml(c.icon, c.protocol, 'conn-icon-sm')} ${escapeHtml(c.name)} <span class="pane-title-note">not connected</span>`;
    } else {
      titleEl.textContent = 'Ready for Session';
    }
  }
  if (protoEl) {
    protoEl.textContent = conn ? (PROTOCOL_LABELS[conn.protocol] || conn.protocol.toUpperCase()) : '';
    protoEl.style.display = conn ? 'inline-block' : 'none';
  }
  updateShareButton(sess);
  const floatBtn = document.getElementById(`pane-${paneIndex}-float-btn`);
  if (floatBtn) floatBtn.style.display = (conn || sess.parked) && floatsAllowed() ? '' : 'none';
  renderPaneTabs(paneIndex);
  refreshPaneStats(sess);
  updatePaneKbdBadge(paneIndex);
  updatePaneAudioButton(sess);
  updatePaneMicButton(sess);
}

/** The tab strip: hidden with one tab (the header then looks as before), shown with more. */
function renderPaneTabs(paneIndex) {
  const strip = document.getElementById(`pane-${paneIndex}-tabs`);
  const addBtn = document.getElementById(`pane-${paneIndex}-tab-add`);
  const paneEl = document.getElementById(`pane-${paneIndex}`);
  const list = (state.paneTabs && state.paneTabs[paneIndex]) || [];
  const multi = list.length > 1;
  if (tabDrag && tabDrag.active) return; // redrawn when the drag ends
  if (paneEl) paneEl.classList.toggle('has-tabs', multi);
  if (addBtn) addBtn.style.display = multi || list.some(t => t.conn || t.parked) ? '' : 'none';
  scheduleTabsSave();
  if (!strip) return;
  if (!multi) { strip.innerHTML = ''; return; }
  const active = state.panes[paneIndex];
  strip.innerHTML = list.map((t) => {
    const c = t.conn || t.lastConn;
    // An app session's tab shows its active window (#50).
    const name = t.conn ? (t.appTitle || `${t.conn.name}${t.conn.isPool && t.poolMember ? ` → ${t.poolMember}` : ''}`) : t.parked && c ? c.name : 'New tab';
    const icon = c ? connIconHtml(c.icon, c.protocol, 'conn-icon-sm') : '';
    const status = t.conn ? t.status : t.parked ? 'parked' : 'idle';
    const tip = t.conn ? `${t.conn.name} (${PROTOCOL_LABELS[t.conn.protocol] || t.conn.protocol}, ${status})`
      : t.parked && c ? `${c.name} (not connected; click to connect)` : 'Empty tab';
    return `<div class="pane-tab${t === active ? ' active' : ''} status-${status}" role="tab" title="${escapeHtml(tip)}" data-tab-id="${t.tabId}"
        onpointerdown="startTabDrag(event, ${t.tabId})" onclick="event.stopPropagation(); selectTab(${t.tabId})" onauxclick="if (event.button === 1) { event.preventDefault(); event.stopPropagation(); requestCloseTab(${t.tabId}); }">
        <span class="pane-tab-dot"></span>${icon}<span class="pane-tab-name">${escapeHtml(name)}</span>
        <button class="pane-tab-close" title="Close tab" onclick="event.stopPropagation(); requestCloseTab(${t.tabId})">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>
        </button>
      </div>`;
  }).join('');
  strip.querySelector('.pane-tab.active')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

// ---- RDP printing (#36): a print job arrived as a PDF in the user's Files (Prints folder) ----
function printJobUrl(path, inline) {
  return `api/files/download?area=my&path=${encodeURIComponent(path)}${inline ? '&inline=true' : ''}`;
}

function onPrintJob(pane, msg) {
  if (msg.error) {
    showToast(`${pane.conn ? pane.conn.name + ': ' : ''}${msg.error}`, 'warning');
    return;
  }
  let box = pane.el.querySelector('.print-notices');
  if (!box) {
    box = document.createElement('div');
    box.className = 'print-notices';
    pane.el.appendChild(box);
  }
  const card = document.createElement('div');
  card.className = 'print-notice';
  const size = msg.size >= 1048576 ? `${(msg.size / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(msg.size / 1024))} KB`;
  card.innerHTML = `
    <svg class="print-notice-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9V2h12v7"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg>
    <div class="print-notice-text"><b>Printed</b><span title="Saved in your Files, Prints folder">${escapeHtml(msg.name)} · ${size}</span></div>
    <button type="button" class="btn btn-accent btn-sm" data-print="open">Open</button>
    <a class="btn btn-secondary btn-sm" data-print="save" href="${printJobUrl(msg.path, false)}" download="${escapeHtml(msg.name)}">Save</a>
    <button type="button" class="print-notice-close" data-print="close" title="Close">×</button>`;
  card.addEventListener('click', (e) => {
    e.stopPropagation();
    const what = e.target.closest('[data-print]')?.dataset.print;
    if (what === 'open') window.open(printJobUrl(msg.path, true), '_blank', 'noopener');
    if (what === 'close' || what === 'open' || what === 'save') setTimeout(() => card.remove(), what === 'close' ? 0 : 400);
  });
  box.appendChild(card);
  // Only the newest few stay; older notices go (the files stay in Prints).
  while (box.children.length > 3) box.firstElementChild.remove();
  // An open Files drawer shows the new file.
  const drawer = document.getElementById('transfer-drawer');
  if (drawer && drawer.style.display !== 'none' && state.filesArea === 'my') loadFiles(state.filesPath);
}

/** Show only the selected tab's screen in a pane; a terminal that was hidden is re-fitted. */
function showSelectedTab(paneIndex) {
  const sel = state.panes[paneIndex];
  for (const t of state.paneTabs[paneIndex]) t.el.classList.toggle('hidden', t !== sel);
  setTimeout(() => {
    if (state.panes[paneIndex] === sel && sel.fitAddon && sel.terminal) {
      try { sel.fitAddon.fit(); } catch (e) {}
    }
  }, 30);
}

/** A click on a tab: show it, and connect it when it is a remembered tab (#7). */
function selectTab(tabId) {
  const sess = findTab(tabId);
  if (!sess) return;
  switchTab(tabId);
  if (sess.parked) reconnectTab(tabId);
}

// ---- Remembered tabs (#7): saved on the user's profile, back as unconnected tabs ----
const MAX_SAVED_TABS = 25;
let tabsSaveTimer = null;
let lastTabsSaved = null;

/** A tab that shows a remembered connection, connected only when the user asks. */
function parkSession(sess, conn) {
  teardownSession(sess);
  sess.conn = null;
  sess.parked = true;
  sess.lastConn = conn;
  sess.status = 'parked';
  sess.statsText = '';
  sess.statsColor = '';
  sess.el.innerHTML = `
    <div class="pane-empty-state">
      <div class="empty-icon">${connIconHtml(conn.icon, conn.protocol, 'conn-icon-lg')}</div>
      <h3>${escapeHtml(conn.name)}</h3>
      <p>Open from your last visit. Not connected yet.</p>
      <button class="btn btn-primary" onclick="event.stopPropagation(); reconnectTab(${sess.tabId})">Connect</button>
    </div>
  `;
}

/** After sign-in: bring back the saved tabs, unless sessions are already open on this page. */
function restoreRememberedTabs() {
  const saved = state.userPrefs && state.userPrefs.tabs;
  const savedFloats = state.userPrefs && Array.isArray(state.userPrefs.floats) ? state.userPrefs.floats : [];
  const busy = floatKeys().length > 0 || [1, 2, 3, 4].some(i => state.paneTabs[i].some(t => t.conn || t.socket || t.parked));
  if (saved && typeof saved === 'object' && !busy) {
    for (let i = 1; i <= 4; i++) {
      const entry = saved[i];
      if (!entry || !Array.isArray(entry.ids)) continue;
      const conns = entry.ids
        .map(id => state.connections.find(c => c.id === id))
        .filter(c => c && !(c.user_permissions && c.user_permissions.can_connect === false));
      if (!conns.length) continue;
      const list = state.paneTabs[i];
      conns.forEach((c, k) => {
        let sess = list[0];
        if (k > 0) {
          sess = makeSession(i);
          document.getElementById(`pane-${i}-body`).appendChild(sess.el);
          list.push(sess);
        }
        parkSession(sess, c);
      });
      state.panes[i] = list[Math.max(0, Math.min(entry.active || 0, list.length - 1))];
      showSelectedTab(i);
      renderPaneHeader(i);
    }
  }
  // After the tabs: on a phone the windows are added to pane 1 as extra tabs.
  if (!busy) restoreRememberedFloats(savedFloats);
  state.tabsReady = true;
}

/** Save which connections are open as tabs in each pane (shortly after the last change). */
function scheduleTabsSave() {
  if (!state.tabsReady || !state.currentUser) return;
  clearTimeout(tabsSaveTimer);
  tabsSaveTimer = setTimeout(() => {
    if (!state.tabsReady || !state.currentUser) return;
    const snap = {};
    for (let i = 1; i <= 4; i++) {
      const list = state.paneTabs[i].filter(t => (t.conn || (t.parked && t.lastConn)) && !(t.conn || t.lastConn).shareToken).slice(0, MAX_SAVED_TABS);
      if (!list.length) continue;
      snap[i] = { ids: list.map(t => (t.conn || t.lastConn).id), active: Math.max(0, list.indexOf(state.panes[i])) };
    }
    const payload = { tabs: snap, floats: floatSnapshot() };
    const json = JSON.stringify(payload);
    if (json === lastTabsSaved) return;
    lastTabsSaved = json;
    apiFetch('api/me/preferences', { method: 'PUT', body: json }).catch(() => {});
  }, 800);
}

/** Sign-out or another user: closing the tabs must not overwrite what was saved. */
function stopTabsSaving() {
  state.tabsReady = false;
  clearTimeout(tabsSaveTimer);
  lastTabsSaved = null;
}

/**
 * Move a tab to a position in a pane: reorder within its own pane, or carry the live session
 * to another pane without reconnecting. An emptied pane gets a fresh empty tab; a pane that
 * only had an unused empty tab drops it.
 */
function moveTab(tabId, toPane, toIndex) {
  const sess = findTab(tabId);
  if (!sess || isFloatKey(sess.id)) return;
  const from = sess.id;
  const src = state.paneTabs[from];
  const idx = src.indexOf(sess);
  if (from === toPane) {
    src.splice(idx, 1);
    if (toIndex > idx) toIndex--;
    src.splice(Math.max(0, Math.min(toIndex, src.length)), 0, sess);
    renderPaneTabs(from);
    return;
  }
  detachFromPane(sess);
  attachToPane(sess, toPane, toIndex);
}

/** Take a session out of its grid pane; an emptied pane gets a fresh empty tab. */
function detachFromPane(sess) {
  const from = sess.id;
  const src = state.paneTabs[from];
  const idx = src.indexOf(sess);
  const wasShown = state.panes[from] === sess;
  src.splice(idx, 1);
  if (!src.length) {
    const fresh = makeSession(from);
    document.getElementById(`pane-${from}-body`).appendChild(fresh.el);
    src.push(fresh);
    state.panes[from] = fresh;
    disconnectSession(fresh);
  } else if (wasShown) {
    state.panes[from] = src[Math.min(idx, src.length - 1)];
  }
  showSelectedTab(from);
  renderPaneHeader(from);
}

/** Put a session into a grid pane as a tab and show it; an unused empty tab there is dropped. */
function attachToPane(sess, toPane, toIndex) {
  const dst = state.paneTabs[toPane];
  if (dst.length === 1 && !dst[0].conn && !dst[0].socket && !dst[0].lastConn) {
    dst[0].el.remove();
    dst.length = 0;
  }
  sess.id = toPane;
  document.getElementById(`pane-${toPane}-body`).appendChild(sess.el);
  dst.splice(Math.max(0, Math.min(toIndex == null ? dst.length : toIndex, dst.length)), 0, sess);
  switchTab(sess.tabId);
}

// ================= Sharing a live session (#32) =================
// The server runs every session behind a relay. The owner creates links over the session's
// own connection; viewers open the link (signed in) and join the same live session.
const PENDING_SHARE_KEY = 'remote_pending_share';
const SHARE_HASH_RE = /^#share=([A-Za-z0-9_-]{16,64})$/;
const SHARE_ICON = '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.59 13.51 6.83 3.98"/><path d="m15.41 6.51-6.82 3.98"/></svg>';
const SHARE_DURATIONS = [[15, '15 minutes'], [60, '1 hour'], [480, '8 hours'], [0, 'Until the session ends']];

function captureShareLink() {
  const m = SHARE_HASH_RE.exec(location.hash);
  if (!m) return false;
  sessionStorage.setItem(PENDING_SHARE_KEY, m[1]);
  history.replaceState(null, '', location.pathname + location.search);
  return true;
}

/** Open a share link once signed in and unlocked. */
async function openPendingShare() {
  const token = sessionStorage.getItem(PENDING_SHARE_KEY);
  if (!token || !state.currentUser || sessionStorage.getItem('remote_session_locked') === 'true') return;
  sessionStorage.removeItem(PENDING_SHARE_KEY);
  try {
    const res = await apiFetch(`api/shares/${encodeURIComponent(token)}`);
    if (!res.ok) {
      showToast(await readError(res, 'This share link cannot be opened'), 'warning');
      return;
    }
    openSharedSession(token, await res.json());
  } catch (e) {
    showToast('This share link cannot be opened', 'warning');
  }
}

/** A shared session opens as a tab, like a connection, with its own connection object. */
function openSharedSession(token, info) {
  const control = info.mode === 'control';
  const conn = {
    id: `share:${token}`,
    shareToken: token,
    name: info.connection,
    sharedBy: info.owner,
    protocol: info.protocol,
    icon: info.icon,
    host: info.owner,
    port: '',
    view_only: !control,
    allow_clipboard: control ? 'host_to_remote' : 'disabled',
    allow_transfer: 'disabled',
    user_permissions: { can_connect: true, can_clipboard: control, can_transfer: false },
  };
  const target = connectTargetPane();
  activatePane(target);
  connectToTarget(conn.id, { conn });
  showToast(control ? `You can see and control ${info.owner}'s session` : `You are watching ${info.owner}'s session (view only)`);
}

/** Session relay messages shared by terminals and remote desktops. True when handled. */
function handleSessionMeta(pane, msg, term) {
  switch (msg.type) {
    case 'pool_member':
      // Which machine of the pool this session landed on (#39).
      pane.poolMember = msg.member;
      if (state.panes[pane.id] === pane) renderPaneHeader(pane.id);
      return true;
    case 'session':
      pane.sessionId = msg.id;
      pane.canShare = !!msg.can_share;
      pane.canShareControl = !!msg.can_share_control;
      pane.share = { links: [], viewers: [] };
      pane.recording = !!msg.recording;
      updateShareButton(pane);
      if (pane.recording && state.panes[pane.id] === pane) renderPaneHeader(pane.id);
      return true;
    case 'share_state':
      if (pane.copyNextLink && msg.links && msg.links.length > ((pane.share && pane.share.links.length) || 0)) {
        pane.copyNextLink = false;
        copyShareLink(msg.links[msg.links.length - 1].token);
      }
      pane.share = { links: msg.links || [], viewers: msg.viewers || [] };
      updateShareButton(pane);
      renderShareMenu(pane);
      return true;
    case 'share_error':
      showToast(msg.message || 'Could not share this session', 'warning');
      return true;
    case 'shared':
      pane.sharedInfo = msg;
      pane.recording = !!msg.recording;
      if (pane.recording && state.panes[pane.id] === pane) renderPaneHeader(pane.id);
      return true;
    case 'term_size':
      if (term && pane.conn && pane.conn.shareToken) {
        try { term.resize(msg.cols, msg.rows); } catch (e) {}
      }
      return true;
    case 'term_reset':
      if (term) term.reset();
      return true;
    default:
      return false;
  }
}

/** The share button: shown for your own live sessions; shows how many are watching. */
function updateShareButton(sess) {
  if (!sess || state.panes[sess.id] !== sess) return;
  const btn = document.getElementById(`pane-${sess.id}-share-btn`);
  if (!btn) return;
  const show = !!(sess.sessionId && sess.socket && sess.canShare && sess.conn && !sess.conn.shareToken);
  btn.style.display = show ? '' : 'none';
  const viewers = (sess.share && sess.share.viewers.length) || 0;
  const links = (sess.share && sess.share.links.length) || 0;
  btn.classList.toggle('sharing', links > 0 || viewers > 0);
  const count = btn.querySelector('.share-count');
  if (count) count.textContent = viewers ? String(viewers) : '';
  btn.title = viewers ? `Shared: ${viewers} watching. Click to manage` : links ? 'Shared: link open, nobody watching yet' : 'Share this session';
}

function shareLinkUrl(token) {
  return `${location.origin}${location.pathname}#share=${token}`;
}

function shareExpiryText(link) {
  if (!link.expires_at) return 'until the session ends';
  const mins = Math.max(0, Math.round((link.expires_at * 1000 - Date.now()) / 60000));
  return mins >= 60 ? `${Math.floor(mins / 60)} h ${mins % 60} min left` : `${mins} min left`;
}

/** The share menu on a pane or window header. */
function openShareMenu(e, paneIndex) {
  if (e) { e.preventDefault(); e.stopPropagation(); }
  paneIndex = paneKey(paneIndex);
  const sess = state.panes[paneIndex];
  const existing = document.getElementById('pane-share-dropdown');
  if (existing) {
    existing.remove();
    if (existing.dataset.tab === String(sess && sess.tabId)) return;
  }
  if (!sess || !sess.sessionId) return;
  const popup = document.createElement('div');
  popup.id = 'pane-share-dropdown';
  popup.className = 'pane-settings-dropdown share-menu';
  popup.dataset.tab = String(sess.tabId);
  document.body.appendChild(popup);
  renderShareMenu(sess);
  const btn = document.getElementById(`pane-${paneIndex}-share-btn`);
  const r = btn ? btn.getBoundingClientRect() : { bottom: 80, left: 80 };
  popup.style.position = 'fixed';
  popup.style.top = `${r.bottom + 4}px`;
  popup.style.left = `${Math.min(window.innerWidth - 330, Math.max(10, r.left - 240))}px`;
  popup.style.width = '320px';
  popup.style.zIndex = '2000';
  const closeHandler = (evt) => {
    if (!document.body.contains(popup)) {
      document.removeEventListener('pointerdown', closeHandler, true);
    } else if (!popup.contains(evt.target) && !(btn && btn.contains(evt.target))) {
      popup.remove();
      document.removeEventListener('pointerdown', closeHandler, true);
    }
  };
  setTimeout(() => document.addEventListener('pointerdown', closeHandler, true), 0);
}

function renderShareMenu(sess) {
  const popup = document.getElementById('pane-share-dropdown');
  if (!popup || popup.dataset.tab !== String(sess.tabId)) return;
  const share = sess.share || { links: [], viewers: [] };
  const mode = popup.dataset.mode || 'view';
  const minutes = popup.dataset.minutes || '60';
  popup.innerHTML = `
    <div class="dock-menu-title">Share this session</div>
    <div class="share-menu-body">
      <div class="share-menu-row">
        <label>Others can</label>
        <select class="form-input" data-share-field="mode">
          <option value="view" ${mode === 'view' ? 'selected' : ''}>Watch only</option>
          ${sess.canShareControl ? `<option value="control" ${mode === 'control' ? 'selected' : ''}>Watch and control</option>` : ''}
        </select>
      </div>
      <div class="share-menu-row">
        <label>Link works for</label>
        <select class="form-input" data-share-field="minutes">
          ${SHARE_DURATIONS.map(([m, t]) => `<option value="${m}" ${String(m) === minutes ? 'selected' : ''}>${t}</option>`).join('')}
        </select>
      </div>
      <button type="button" class="btn btn-primary btn-sm" data-share-action="create">Create link</button>
      <p class="share-menu-note">People need their own Remote login to open the link. Sharing ends when you close this session.</p>
      ${share.links.length ? `<div class="share-menu-section">Open links</div>` : ''}
      ${share.links.map((l) => `
        <div class="share-menu-item">
          <div class="share-menu-item-text"><strong>${l.mode === 'control' ? 'Watch and control' : 'Watch only'}</strong><span>${escapeHtml(shareExpiryText(l))}</span></div>
          <button type="button" class="btn btn-sm" data-share-action="copy" data-token="${escapeHtml(l.token)}">Copy</button>
          <button type="button" class="btn btn-sm" data-share-action="revoke" data-link="${escapeHtml(l.id)}" title="Cancel this link and disconnect the people who joined with it">Cancel</button>
        </div>`).join('')}
      <div class="share-menu-section">Watching now</div>
      ${share.viewers.length ? share.viewers.map((v) => `
        <div class="share-menu-item">
          <div class="share-menu-item-text"><strong>${escapeHtml(v.name)}</strong><span>${v.mode === 'control' ? 'can control' : 'watching'}</span></div>
          <button type="button" class="btn btn-sm" data-share-action="kick" data-viewer="${v.id}">Remove</button>
        </div>`).join('') : '<p class="share-menu-note">Nobody yet.</p>'}
    </div>`;
  popup.querySelectorAll('[data-share-field]').forEach((el) => {
    el.addEventListener('change', () => { popup.dataset[el.dataset.shareField] = el.value; });
  });
  popup.querySelectorAll('[data-share-action]').forEach((el) => {
    el.addEventListener('click', (ev) => {
      ev.stopPropagation();
      shareMenuAction(sess, el.dataset.shareAction, el.dataset);
    });
  });
}

function shareMenuAction(sess, action, data) {
  const ws = sess.socket;
  const send = (obj) => { if (ws && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(obj)); };
  const popup = document.getElementById('pane-share-dropdown');
  if (action === 'create') {
    const mode = (popup && popup.dataset.mode) || 'view';
    const minutes = parseInt((popup && popup.dataset.minutes) || '60', 10);
    sess.copyNextLink = true;
    send({ type: 'share_create', mode, minutes });
  } else if (action === 'copy') {
    copyShareLink(data.token);
  } else if (action === 'revoke') {
    send({ type: 'share_revoke', link: data.link });
  } else if (action === 'kick') {
    send({ type: 'share_kick', viewer: parseInt(data.viewer, 10) });
  }
}

function copyShareLink(token) {
  const url = shareLinkUrl(token);
  const done = () => showToast('Share link copied');
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(url).then(done).catch(() => uiPrompt('Copy this link:', { title: 'Share link', value: url, okText: 'Done' }));
  } else {
    uiPrompt('Copy this link:', { title: 'Share link', value: url, okText: 'Done' });
  }
}

// ================= Floating session windows (#8) =================
// A floating window holds one session record, like a tab; its key is "f1", "f2", ... and it
// uses the same element ids as a pane (pane-f1-title, pane-f1-stats, ...), so the pane code
// (header, keyboard, sound, reconnect) works for it unchanged.
const MAX_FLOATS = 12;
const FLOAT_MIN_W = 320;
const FLOAT_MIN_H = 200;
let nextFloatNum = 1;
let floatZ = 10;

function paneKey(k) { return typeof k === 'string' && /^\d+$/.test(k) ? Number(k) : k; }
function isFloatKey(k) { return typeof k === 'string' && /^f\d+$/.test(k); }
function floatKeys() { return Object.keys(state.paneTabs || {}).filter(isFloatKey); }
/** Floating needs a mouse and a screen wider than a phone; elsewhere sessions stay tabs. */
function floatsAllowed() { return !isPhoneWidth() && !window.matchMedia('(pointer: coarse)').matches; }
/** The grid pane new connections open in (the last used one while a window is selected). */
function connectTargetPane() {
  return isFloatKey(state.activePaneIndex) ? (state.lastGridPane || 1) : state.activePaneIndex;
}
function visiblePaneCount() {
  const l = state.paneLayout;
  return l === 1 || l === '1' ? 1 : (l === 2 || l === '2v' || l === '2h') ? 2 : (l === 3 || l === '3') ? 3 : 4;
}

const FLOAT_ICONS = {
  dock: '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 15h18"/><path d="m9 9 3 3 3-3"/></svg>',
  min: '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M5 18h14"/></svg>',
  max: '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><rect x="5" y="5" width="14" height="14" rx="1.5"/></svg>',
  unmax: '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><rect x="4" y="8" width="12" height="12" rx="1.5"/><path d="M8 8V5.5A1.5 1.5 0 0 1 9.5 4H18.5A1.5 1.5 0 0 1 20 5.5V14.5A1.5 1.5 0 0 1 18.5 16H16"/></svg>',
  close: '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>',
};

/** "Float" button in a pane header: the selected session leaves the grid, still connected. */
function floatPane(paneIndex) {
  const sess = state.panes[paneIndex];
  if (!sess || !(sess.conn || sess.parked)) return;
  if (!floatsAllowed()) {
    showToast('Floating windows need a larger screen with a mouse; sessions stay as tabs here.', 'warning');
    return;
  }
  if (floatKeys().length >= MAX_FLOATS) {
    showToast(`At most ${MAX_FLOATS} floating windows`, 'warning');
    return;
  }
  detachFromPane(sess);
  openFloatWindow(sess);
}

/** Build a window for a session and show it on top. */
function openFloatWindow(sess, geom = null) {
  const key = `f${nextFloatNum++}`;
  const layer = document.getElementById('float-layer');
  const lw = layer.clientWidth || window.innerWidth;
  const lh = layer.clientHeight || window.innerHeight;
  const n = floatKeys().length;
  const f = {
    x: 40 + (n % 8) * 28, y: 24 + (n % 8) * 28,
    w: Math.min(960, Math.round(lw * 0.6)), h: Math.min(640, Math.round(lh * 0.65)),
    minimized: false, maximized: false,
    ...(geom || {}),
  };
  const win = document.createElement('div');
  win.className = 'float-win';
  win.id = `pane-${key}`;
  win.dataset.key = key;
  win.innerHTML = `
    <div class="float-head" onpointerdown="startFloatMove(event, '${key}')" ondblclick="if (!event.target.closest('button')) toggleFloatMax('${key}')">
      <span class="pane-conn-name" id="pane-${key}-title"></span>
      <span class="pane-protocol-badge" id="pane-${key}-proto" style="display:none;"></span>
      <span class="float-head-fill"></span>
      <span class="pane-fps-pill" id="pane-${key}-stats" style="display:none;"></span>
      <button class="pane-btn pane-audio-btn" id="pane-${key}-audio-btn" title="Mute sound" onclick="togglePaneAudio('${key}')" style="display:none;"></button>
      <button class="pane-btn float-kbd-btn" id="pane-${key}-kbd-btn" onclick="openPaneKbdMenu(event, '${key}')" style="display:none;"><span id="pane-${key}-kbd-label"></span></button>
      <button class="pane-btn pane-share-btn" id="pane-${key}-share-btn" title="Share this session" onclick="openShareMenu(event, '${key}')" style="display:none;">${SHARE_ICON}<span class="share-count"></span></button>
      <button class="pane-btn" title="Dock into a pane" onclick="openDockMenu(event, '${key}')">${FLOAT_ICONS.dock}</button>
      <button class="pane-btn" title="Minimise" onclick="minimizeFloat('${key}')">${FLOAT_ICONS.min}</button>
      <button class="pane-btn float-max-btn" title="Maximise" onclick="toggleFloatMax('${key}')">${FLOAT_ICONS.max}</button>
      <button class="pane-btn pane-close-btn" title="Close" onclick="requestCloseTab(${sess.tabId})">${FLOAT_ICONS.close}</button>
    </div>
    <div class="float-body" id="pane-${key}-body"></div>
    ${['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'].map(d => `<div class="float-rs float-rs-${d}" onpointerdown="startFloatResize(event, '${key}', '${d}')"></div>`).join('')}
  `;
  layer.appendChild(win);
  win.addEventListener('pointerdown', () => focusFloat(key), true);

  sess.id = key;
  sess.float = f;
  state.paneTabs[key] = [sess];
  state.panes[key] = sess;
  document.getElementById(`pane-${key}-body`).appendChild(sess.el);
  sess.el.classList.remove('hidden');
  applyFloatGeom(key);
  if (!f.minimized) focusFloat(key);
  renderPaneHeader(key);
  renderFloatDock();
  return key;
}

/** Position, size and state of a window, kept inside the workspace. */
function applyFloatGeom(key) {
  const sess = state.panes[key];
  const win = document.getElementById(`pane-${key}`);
  if (!sess || !win || !sess.float) return;
  const f = sess.float;
  const layer = document.getElementById('float-layer');
  const lw = layer.clientWidth || window.innerWidth;
  const lh = layer.clientHeight || window.innerHeight;
  f.w = Math.max(FLOAT_MIN_W, Math.min(f.w, lw));
  f.h = Math.max(FLOAT_MIN_H, Math.min(f.h, lh));
  // Keep at least the title bar reachable.
  f.x = Math.max(120 - f.w, Math.min(f.x, lw - 120));
  f.y = Math.max(0, Math.min(f.y, lh - 36));
  win.style.left = `${f.x}px`;
  win.style.top = `${f.y}px`;
  win.style.width = `${f.w}px`;
  win.style.height = `${f.h}px`;
  win.classList.toggle('maximized', !!f.maximized);
  win.classList.toggle('minimized', !!f.minimized);
  const maxBtn = win.querySelector('.float-max-btn');
  if (maxBtn) {
    maxBtn.innerHTML = f.maximized ? FLOAT_ICONS.unmax : FLOAT_ICONS.max;
    maxBtn.title = f.maximized ? 'Restore size' : 'Maximise';
  }
}

/** Bring a window to the front and make it the target for typing, clipboard and the toolbar. */
function focusFloat(key) {
  const win = document.getElementById(`pane-${key}`);
  if (!win) return;
  win.style.zIndex = String(++floatZ);
  if (state.activePaneIndex !== key) activatePane(key);
}

function focusFloatSession(key) {
  const sess = state.panes[key];
  if (!sess) return;
  showSelectedTab(key); // re-fits a terminal
  setTimeout(() => {
    if (sess.terminal) sess.terminal.focus();
    else if (sess.canvas) sess.canvas.focus();
  }, 40);
}

function minimizeFloat(key) {
  const sess = state.panes[key];
  if (!sess || !sess.float) return;
  sess.float.minimized = true;
  applyFloatGeom(key);
  if (state.activePaneIndex === key) activatePane(state.lastGridPane || 1);
  renderFloatDock();
  scheduleTabsSave();
}

function restoreFloat(key) {
  const sess = state.panes[key];
  if (!sess || !sess.float) return;
  sess.float.minimized = false;
  applyFloatGeom(key);
  focusFloat(key);
  focusFloatSession(key);
  renderFloatDock();
  scheduleTabsSave();
}

function toggleFloatMax(key) {
  const sess = state.panes[key];
  if (!sess || !sess.float) return;
  sess.float.maximized = !sess.float.maximized;
  sess.float.minimized = false;
  applyFloatGeom(key);
  focusFloat(key);
  focusFloatSession(key);
  renderFloatDock();
  scheduleTabsSave();
}

/** Close a window and its session. */
function closeFloat(key) {
  const sess = state.panes[key];
  if (sess) {
    teardownSession(sess);
    sess.conn = null;
  }
  document.getElementById(`pane-${key}`)?.remove();
  delete state.panes[key];
  delete state.paneTabs[key];
  if (state.activePaneIndex === key) activatePane(state.lastGridPane || 1);
  renderFloatDock();
  scheduleTabsSave();
}

function closeAllFloats() {
  for (const key of floatKeys()) closeFloat(key);
}

/** Put a window's session back into a grid pane as a tab (still connected). */
function dockFloat(key, toPane) {
  const sess = state.panes[key];
  if (!sess) return;
  document.getElementById('pane-dock-dropdown')?.remove();
  document.getElementById(`pane-${key}`)?.remove();
  delete state.panes[key];
  delete state.paneTabs[key];
  sess.float = null;
  attachToPane(sess, paneKey(toPane), null);
  renderFloatDock();
  scheduleTabsSave();
}

/** Small menu on a window's dock button: which pane to put the session in. */
function openDockMenu(e, key) {
  if (e) { e.preventDefault(); e.stopPropagation(); }
  document.getElementById('pane-dock-dropdown')?.remove();
  const popup = document.createElement('div');
  popup.id = 'pane-dock-dropdown';
  popup.className = 'pane-settings-dropdown';
  const panes = Array.from({ length: visiblePaneCount() }, (_, k) => k + 1);
  popup.innerHTML = `
    <div class="dock-menu-title">Dock into</div>
    <div class="dock-menu-list">
      ${panes.map(i => {
        const c = state.panes[i] && (state.panes[i].conn || state.panes[i].lastConn);
        const note = state.paneTabs[i].some(t => t.conn || t.parked) ? `as a new tab next to ${escapeHtml(c ? c.name : 'its sessions')}` : 'empty';
        return `<button type="button" class="btn btn-sm dock-menu-item" onclick="dockFloat('${key}', ${i})"><strong>Pane ${i}</strong><span>${note}</span></button>`;
      }).join('')}
    </div>`;
  document.body.appendChild(popup);
  const btn = e && e.currentTarget;
  const r = btn ? btn.getBoundingClientRect() : { bottom: 80, left: 80 };
  popup.style.position = 'fixed';
  popup.style.top = `${r.bottom + 4}px`;
  popup.style.left = `${Math.min(window.innerWidth - 250, Math.max(10, r.left - 120))}px`;
  popup.style.width = '240px';
  popup.style.zIndex = '2000';
  const closeHandler = (evt) => {
    if (!popup.contains(evt.target)) {
      popup.remove();
      document.removeEventListener('pointerdown', closeHandler, true);
    }
  };
  setTimeout(() => document.addEventListener('pointerdown', closeHandler, true), 0);
}

/** Bar at the bottom of the workspace with the minimised windows. */
function renderFloatDock() {
  const bar = document.getElementById('float-dock-bar');
  if (!bar) return;
  const mins = floatKeys().filter(k => state.panes[k] && state.panes[k].float && state.panes[k].float.minimized);
  bar.style.display = mins.length ? '' : 'none';
  bar.innerHTML = mins.map((k) => {
    const sess = state.panes[k];
    const c = sess.conn || sess.lastConn;
    const name = c ? c.name : 'Window';
    const icon = c ? connIconHtml(c.icon, c.protocol, 'conn-icon-sm') : '';
    return `<button type="button" class="float-dock-item" title="Restore ${escapeHtml(name)}" onclick="restoreFloat('${k}')">${icon}<span>${escapeHtml(name)}</span></button>`;
  }).join('');
}

/** Drag a window by its title bar. */
function startFloatMove(e, key) {
  if (e.button !== 0 || e.target.closest('button')) return;
  const sess = state.panes[key];
  if (!sess || !sess.float || sess.float.maximized) return;
  e.preventDefault();
  const head = e.currentTarget;
  const f = sess.float;
  const start = { x: e.clientX, y: e.clientY, fx: f.x, fy: f.y };
  head.setPointerCapture(e.pointerId);
  document.body.classList.add('float-dragging');
  const move = (ev) => {
    f.x = start.fx + ev.clientX - start.x;
    f.y = start.fy + ev.clientY - start.y;
    applyFloatGeom(key);
  };
  const up = () => {
    head.removeEventListener('pointermove', move);
    head.removeEventListener('pointerup', up);
    head.removeEventListener('pointercancel', up);
    document.body.classList.remove('float-dragging');
    scheduleTabsSave();
  };
  head.addEventListener('pointermove', move);
  head.addEventListener('pointerup', up);
  head.addEventListener('pointercancel', up);
}

/** Resize a window from an edge or corner. */
function startFloatResize(e, key, dir) {
  if (e.button !== 0) return;
  const sess = state.panes[key];
  if (!sess || !sess.float || sess.float.maximized) return;
  e.preventDefault();
  e.stopPropagation();
  const handle = e.currentTarget;
  const f = sess.float;
  const s0 = { x: e.clientX, y: e.clientY, fx: f.x, fy: f.y, fw: f.w, fh: f.h };
  handle.setPointerCapture(e.pointerId);
  document.body.classList.add('float-dragging');
  const move = (ev) => {
    const dx = ev.clientX - s0.x;
    const dy = ev.clientY - s0.y;
    if (dir.includes('e')) f.w = Math.max(FLOAT_MIN_W, s0.fw + dx);
    if (dir.includes('s')) f.h = Math.max(FLOAT_MIN_H, s0.fh + dy);
    if (dir.includes('w')) { f.w = Math.max(FLOAT_MIN_W, s0.fw - dx); f.x = s0.fx + s0.fw - f.w; }
    if (dir.includes('n')) { f.h = Math.max(FLOAT_MIN_H, s0.fh - dy); f.y = s0.fy + s0.fh - f.h; }
    applyFloatGeom(key);
  };
  const up = () => {
    handle.removeEventListener('pointermove', move);
    handle.removeEventListener('pointerup', up);
    handle.removeEventListener('pointercancel', up);
    document.body.classList.remove('float-dragging');
    scheduleTabsSave();
  };
  handle.addEventListener('pointermove', move);
  handle.addEventListener('pointerup', up);
  handle.addEventListener('pointercancel', up);
}

/** What is saved for the windows (step 3): connection, position, size and state. */
function floatSnapshot() {
  return floatKeys().map((k) => {
    const t = state.panes[k];
    const c = t && (t.conn || (t.parked && t.lastConn));
    if (!c || !t.float || c.shareToken) return null;
    const f = t.float;
    return { id: c.id, x: Math.round(f.x), y: Math.round(f.y), w: Math.round(f.w), h: Math.round(f.h), min: !!f.minimized, max: !!f.maximized };
  }).filter(Boolean).slice(0, MAX_FLOATS);
}

/** Saved windows come back unconnected; on phones and tablets they become tabs in pane 1. */
function restoreRememberedFloats(saved) {
  for (const w of saved.slice(0, MAX_FLOATS)) {
    const c = state.connections.find(x => x.id === w.id);
    if (!c || (c.user_permissions && c.user_permissions.can_connect === false)) continue;
    if (floatsAllowed()) {
      const sess = makeSession('f0');
      parkSession(sess, c);
      openFloatWindow(sess, {
        x: Number(w.x) || 40, y: Number(w.y) || 24, w: Number(w.w) || 800, h: Number(w.h) || 520,
        minimized: !!w.min, maximized: !!w.max,
      });
    } else {
      const list = state.paneTabs[1];
      let sess = list[0];
      if (sess.conn || sess.parked || sess.socket) {
        sess = makeSession(1);
        document.getElementById('pane-1-body').appendChild(sess.el);
        list.push(sess);
      }
      parkSession(sess, c);
      showSelectedTab(1);
      renderPaneHeader(1);
    }
  }
}

// Keep windows inside the workspace when the browser window changes size; on a phone-sized
// window they go back into the grid as tabs.
window.addEventListener('resize', () => {
  if (!floatKeys().length) return;
  if (!floatsAllowed()) {
    for (const k of floatKeys()) dockFloat(k, state.lastGridPane || 1);
    return;
  }
  for (const k of floatKeys()) applyFloatGeom(k);
});

// Dragging tabs with the mouse: along the strip to reorder, onto another pane to move it there.
let tabDrag = null;

function startTabDrag(e, tabId) {
  if (e.button !== 0 || e.pointerType === 'touch' || e.target.closest('.pane-tab-close')) return;
  const tabEl = e.currentTarget;
  tabDrag = { tabId, tabEl, pointerId: e.pointerId, x0: e.clientX, y0: e.clientY, active: false, ghost: null, target: null };
  tabEl.setPointerCapture(e.pointerId);
  tabEl.addEventListener('pointermove', onTabDragMove);
  tabEl.addEventListener('pointerup', endTabDrag);
  tabEl.addEventListener('pointercancel', endTabDrag);
}

function clearTabDropMarks() {
  document.querySelectorAll('.pane-tab.drop-before, .pane-tab.drop-after').forEach(el => el.classList.remove('drop-before', 'drop-after'));
  document.querySelectorAll('.remote-pane.tab-drop-target').forEach(el => el.classList.remove('tab-drop-target'));
}

function onTabDragMove(e) {
  const d = tabDrag;
  if (!d) return;
  if (!d.active) {
    if (Math.hypot(e.clientX - d.x0, e.clientY - d.y0) < 6) return;
    d.active = true;
    d.ghost = d.tabEl.cloneNode(true);
    d.ghost.classList.add('pane-tab-ghost');
    d.ghost.removeAttribute('onclick');
    d.ghost.removeAttribute('onpointerdown');
    document.body.appendChild(d.ghost);
    d.tabEl.classList.add('dragging');
    document.body.classList.add('tab-dragging');
  }
  d.ghost.style.left = `${e.clientX + 8}px`;
  d.ghost.style.top = `${e.clientY + 8}px`;

  clearTabDropMarks();
  d.target = null;
  const src = findTab(d.tabId);
  const under = document.elementFromPoint(e.clientX, e.clientY);
  if (!src || !under) return;
  const overTab = under.closest('.pane-tab[data-tab-id]');
  const overPane = under.closest('.remote-pane');
  const paneNum = overPane ? parseInt(overPane.id.replace('pane-', ''), 10) : null;
  if (overTab && paneNum) {
    const t = findTab(parseInt(overTab.dataset.tabId, 10));
    if (t && t !== src) {
      const r = overTab.getBoundingClientRect();
      const after = e.clientX > r.left + r.width / 2;
      overTab.classList.add(after ? 'drop-after' : 'drop-before');
      const index = state.paneTabs[paneNum].indexOf(t) + (after ? 1 : 0);
      d.target = { pane: paneNum, index };
      if (paneNum !== src.id) overPane.classList.add('tab-drop-target');
    }
  } else if (paneNum && paneNum !== src.id) {
    overPane.classList.add('tab-drop-target');
    d.target = { pane: paneNum, index: null };
  }
}

function endTabDrag(e) {
  const d = tabDrag;
  if (!d) return;
  d.tabEl.removeEventListener('pointermove', onTabDragMove);
  d.tabEl.removeEventListener('pointerup', endTabDrag);
  d.tabEl.removeEventListener('pointercancel', endTabDrag);
  try { d.tabEl.releasePointerCapture(d.pointerId); } catch (err) {}
  clearTabDropMarks();
  document.body.classList.remove('tab-dragging');
  d.tabEl.classList.remove('dragging');
  if (d.ghost) d.ghost.remove();
  tabDrag = null;
  if (!d.active) return;
  // The click that follows a drag must not also select a tab or pane.
  const swallow = (ev) => { ev.stopPropagation(); ev.preventDefault(); };
  document.addEventListener('click', swallow, true);
  setTimeout(() => document.removeEventListener('click', swallow, true), 60);
  const src = findTab(d.tabId);
  if (e.type === 'pointerup' && d.target && src) moveTab(d.tabId, d.target.pane, d.target.index);
  else if (src) renderPaneTabs(src.id);
}

// ================= Bi-Directional Clipboard Engine =================
function toggleClipboardDrawer() {
  const drawer = document.getElementById('clipboard-drawer');
  drawer.style.display = drawer.style.display === 'none' ? 'flex' : 'none';
}

function onRemoteClipboardSync(text) {
  const bufEl = document.getElementById('clipboard-buffer');
  if (bufEl) bufEl.value = text;
  const autoClip = document.getElementById('chk-auto-clip')?.checked;

  if (autoClip && navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(() => {
      showToast('📋 Remote clipboard copied to your device!');
    }).catch(() => {
      showToast('📋 Remote clipboard received in Live Drawer');
    });
  } else {
    showToast('📋 Remote clipboard updated in Live Drawer');
  }
}

function pushClipboardToRemote() {
  const text = document.getElementById('clipboard-buffer').value;
  const pane = state.panes[state.activePaneIndex];

  if (!pane || !pane.socket || pane.socket.readyState !== WebSocket.OPEN) {
    showToast('No active remote connection on this pane', 'danger');
    return;
  }

  pane.socket.send(JSON.stringify({
    type: 'clipboard_push',
    text: text,
  }));

  showToast(`📋 Sent ${text.length} characters to remote host!`);
}

async function copyLocalClipboardToBuffer() {
  try {
    if (navigator.clipboard && navigator.clipboard.readText) {
      const text = await navigator.clipboard.readText();
      document.getElementById('clipboard-buffer').value = text;
      showToast('📋 Pasted from local device clipboard!');
      return;
    }
  } catch (err) {}

  // Fallback for non-secure HTTP contexts where readText() is blocked
  const textarea = document.getElementById('clipboard-buffer');
  if (textarea) {
    textarea.focus();
    textarea.select();
  }
  showToast('In HTTP mode: press Ctrl+V into the drawer, then click "Send to Remote Host"', 'info');
}

async function copyBufferToLocalDevice() {
  const text = document.getElementById('clipboard-buffer').value;
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      showToast('📋 Copied buffer to your device clipboard!');
      return;
    }
  } catch (err) {}

  // Fallback using textarea selection and document.execCommand('copy')
  try {
    const textarea = document.getElementById('clipboard-buffer');
    if (textarea) {
      textarea.focus();
      textarea.select();
      const successful = document.execCommand('copy');
      if (successful) {
        showToast('📋 Copied buffer to your device clipboard!');
        return;
      }
    }
  } catch (e) {}

  showToast('Press Ctrl+C in the drawer buffer to copy text', 'warning');
}

// ================= Files (shared folder) & SFTP Transfers =================
const FOLDER_ICON = '<svg class="icon" viewBox="0 0 24 24"><path fill="currentColor" d="M10 4H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V8c0-1.1-.9-2-2-2h-8l-2-2z"/></svg>';
const FILE_ICON = '<svg class="icon" viewBox="0 0 24 24"><path fill="currentColor" d="M14 2H6c-1.1 0-2 .9-2 2v16c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V8l-6-6zm-1 7V3.5L18.5 9H13z"/></svg>';

function toggleTransferDrawer() {
  const drawer = document.getElementById('transfer-drawer');
  const opening = drawer.style.display === 'none';
  drawer.style.display = opening ? 'flex' : 'none';
  if (opening) loadFiles(state.filesPath);
}

function openPaneFiles(paneIndex) {
  activatePane(paneIndex);
  toggleTransferDrawer();
}

function triggerFileInput() {
  document.getElementById('file-input').click();
}

async function handleFileInputChange(e) {
  const files = e.target.files;
  if (!files || files.length === 0) return;
  await uploadFiles(files);
  e.target.value = '';
}

function setupGlobalDragAndDrop() {
  for (let i = 1; i <= 4; i++) {
    const paneEl = document.getElementById(`pane-${i}`);
    const dropzone = document.getElementById(`pane-${i}-dropzone`);
    if (!paneEl || !dropzone) continue;

    paneEl.addEventListener('dragover', (e) => {
      e.preventDefault();
      dropzone.classList.add('active');
    });

    paneEl.addEventListener('dragleave', (e) => {
      e.preventDefault();
      if (!paneEl.contains(e.relatedTarget)) {
        dropzone.classList.remove('active');
      }
    });

    paneEl.addEventListener('drop', async (e) => {
      e.preventDefault();
      dropzone.classList.remove('active');
      const files = e.dataTransfer.files;
      if (files.length > 0) {
        activatePane(i);
        await uploadFiles(files);
      }
    });
  }

  const drawerZone = document.getElementById('drawer-dropzone');
  if (drawerZone) {
    drawerZone.addEventListener('dragover', (e) => e.preventDefault());
    drawerZone.addEventListener('drop', async (e) => {
      e.preventDefault();
      if (e.dataTransfer.files.length > 0) await uploadFiles(e.dataTransfer.files);
    });
  }

  document.querySelectorAll('[data-files-area]').forEach((btn) => {
    btn.addEventListener('click', () => switchFilesArea(btn.dataset.filesArea));
  });

  const listEl = document.getElementById('files-list');
  if (listEl) listEl.addEventListener('click', onFilesListClick);
  const crumbEl = document.getElementById('files-breadcrumb');
  if (crumbEl) {
    crumbEl.addEventListener('click', (e) => {
      const el = e.target.closest('[data-path]');
      if (el) loadFiles(el.dataset.path);
    });
  }
}

async function readError(res, fallback) {
  try {
    const data = await res.json();
    return data.error || fallback;
  } catch (e) {
    return fallback;
  }
}

function filesQuery(path) {
  return `area=${state.filesArea}&path=${encodeURIComponent(path || '')}`;
}

function switchFilesArea(area) {
  if (area === state.filesArea) return;
  state.filesArea = area;
  state.filesPath = '';
  document.querySelectorAll('[data-files-area]').forEach((b) => b.classList.toggle('active', b.dataset.filesArea === area));
  loadFiles('');
}

/** Show or hide changing controls depending on whether this area is writable. */
function applyFilesWritable() {
  const w = state.filesWritable;
  const zone = document.getElementById('drawer-dropzone');
  if (zone) zone.style.display = w ? '' : 'none';
  const nf = document.getElementById('files-new-folder');
  if (nf) nf.style.display = w ? '' : 'none';
  const hint = document.getElementById('files-area-hint');
  if (hint) {
    hint.textContent = state.filesArea === 'shared'
      ? 'Shared with everyone; only admins can change it. In RDP sessions: \\\\tsclient\\Shared.'
      : 'Your private files. In RDP sessions: \\\\tsclient\\Files.';
  }
  let note = document.getElementById('files-readonly-note');
  if (!w) {
    if (!note) {
      note = document.createElement('div');
      note.id = 'files-readonly-note';
      note.className = 'files-readonly-note';
      document.querySelector('.files-areas').after(note);
    }
    note.textContent = state.filesArea === 'shared'
      ? 'Read-only: only admins can change the Shared folder.'
      : 'Read-only for your role.';
  } else if (note) {
    note.remove();
  }
}

async function loadFiles(path) {
  const listEl = document.getElementById('files-list');
  try {
    const res = await apiFetch(`api/files/list?${filesQuery(path)}`);
    if (!res.ok) {
      // Folder vanished (e.g. deleted from inside Windows): fall back to the top level.
      if (path) return loadFiles('');
      listEl.innerHTML = `<div class="text-muted text-sm p-3 text-center">${escapeHtml(await readError(res, 'Could not load files'))}</div>`;
      return;
    }
    const data = await res.json();
    state.filesPath = data.path;
    state.filesWritable = !!data.writable;
    applyFilesWritable();
    renderFiles(data.entries);
  } catch (err) {
    listEl.innerHTML = `<div class="text-muted text-sm p-3 text-center">Could not load files</div>`;
  }
}

function renderFiles(entries) {
  const crumbEl = document.getElementById('files-breadcrumb');
  const listEl = document.getElementById('files-list');

  const parts = state.filesPath ? state.filesPath.split('/') : [];
  let crumbs = `<span class="files-crumb" data-path="">${state.filesArea === 'shared' ? 'Shared' : 'My files'}</span>`;
  parts.forEach((part, i) => {
    const p = parts.slice(0, i + 1).join('/');
    crumbs += `<span class="files-crumb-sep">/</span><span class="files-crumb" data-path="${escapeHtml(p)}">${escapeHtml(part)}</span>`;
  });
  crumbEl.innerHTML = crumbs;

  if (!entries || entries.length === 0) {
    listEl.innerHTML = `<div class="text-muted text-sm p-3 text-center">This folder is empty.</div>`;
    return;
  }

  const pane = state.panes[state.activePaneIndex];
  const sshPane = canSendToSsh(pane && pane.conn);

  listEl.innerHTML = entries
    .map((f) => {
      const p = escapeHtml(f.path);
      const when = f.modified ? new Date(f.modified).toLocaleString() : '';
      const meta = f.is_dir ? when : `${formatBytes(f.size)}${when ? ' • ' + when : ''}`;
      const actions = f.is_dir
        ? ''
        : `<a href="api/files/download?${filesQuery(f.path)}" class="pane-btn" title="Download" download>
             <svg class="icon" viewBox="0 0 24 24"><path fill="currentColor" d="M19 9h-4V3H9v6H5l7 7 7-7zM5 18v2h14v-2H5z"/></svg>
           </a>
           ${sshPane ? `<button class="pane-btn" title="Send to SSH host" data-action="push" data-path="${p}">
             <svg class="icon" viewBox="0 0 24 24"><path fill="currentColor" d="M2.01 21 23 12 2.01 3 2 10l15 2-15 2z"/></svg>
           </button>` : ''}`;
      return `
        <div class="transfer-item files-item${f.is_dir ? ' is-dir' : ''}" ${f.is_dir ? `data-action="open" data-path="${p}"` : ''}>
          <div class="files-item-left">
            ${f.is_dir ? FOLDER_ICON : FILE_ICON}
            <div class="transfer-info">
              <span class="transfer-name">${escapeHtml(f.name)}</span>
              <span class="transfer-meta">${escapeHtml(meta)}</span>
            </div>
          </div>
          <div class="files-item-actions">
            ${actions}
            ${state.filesWritable ? `<button class="pane-btn files-delete" title="Delete" data-action="delete" data-path="${p}" data-dir="${f.is_dir ? '1' : ''}">
              <svg class="icon" viewBox="0 0 24 24"><path fill="currentColor" d="M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z"/></svg>
            </button>` : ''}
          </div>
        </div>`;
    })
    .join('');
}

/** Mirrors the server's rules for "Send to SSH host" so the button only shows when allowed. */
function canSendToSsh(conn) {
  if (!conn || conn.protocol !== 'ssh' || conn.view_only) return false;
  if (!['full', 'upload_only'].includes(conn.allow_transfer)) return false;
  if (conn.user_permissions && !conn.user_permissions.can_transfer) return false;
  const role = state.currentUser && state.currentUser.role;
  return role === 'admin' || role === 'operator';
}

function onFilesListClick(e) {
  const el = e.target.closest('[data-action]');
  if (!el) return;
  const path = el.dataset.path;
  switch (el.dataset.action) {
    case 'open':
      loadFiles(path);
      break;
    case 'delete':
      e.stopPropagation();
      deleteFilesEntry(path, el.dataset.dir === '1');
      break;
    case 'push': {
      e.stopPropagation();
      const pane = state.panes[state.activePaneIndex];
      if (pane && pane.conn) {
        const name = path.split('/').pop();
        pushFileToSftp(pane.conn.id, path, `./${name}`);
      }
      break;
    }
  }
}

async function uploadFiles(files) {
  if (!state.filesWritable && state.filesArea !== 'my') {
    showToast('Shared is read-only; uploading to My files instead', 'warning');
    state.filesArea = 'my';
    state.filesPath = '';
    document.querySelectorAll('[data-files-area]').forEach((b) => b.classList.toggle('active', b.dataset.filesArea === 'my'));
  }
  const formData = new FormData();
  for (let i = 0; i < files.length; i++) {
    formData.append(`file_${i}`, files[i]);
  }

  showToast(`Uploading ${files.length} file(s)...`);

  try {
    const res = await apiFetch(`api/files/upload?${filesQuery(state.filesPath)}`, {
      method: 'POST',
      body: formData,
    });

    if (!res.ok) {
      showToast(await readError(res, 'Upload failed'), 'danger');
      return;
    }

    const data = await res.json();
    showToast(`Uploaded ${data.files.length} file(s) to ${state.filesArea === 'shared' ? 'Shared' : 'My files'}`, 'success');
    const drawer = document.getElementById('transfer-drawer');
    if (drawer.style.display === 'none') toggleTransferDrawer();
    else loadFiles(state.filesPath);

    // If the active pane is SSH, offer to push the first file to the remote host
    const pane = state.panes[state.activePaneIndex];
    if (pane && canSendToSsh(pane.conn) && data.files.length > 0) {
      const first = data.files[0].path;
      const name = first.split('/').pop();
      if (await uiConfirm(`Push uploaded file "${name}" directly to the remote SSH host?`, { title: 'Send to SSH host', okText: 'Send' })) {
        await pushFileToSftp(pane.conn.id, first, `./${name}`);
      }
    }
  } catch (err) {
    showToast('Upload failed', 'danger');
  }
}

async function createFilesFolder() {
  const name = await uiPrompt('', { title: 'New folder', placeholder: 'Folder name', okText: 'Create' });
  if (!name || !name.trim()) return;
  try {
    const res = await apiFetch('api/files/mkdir', {
      method: 'POST',
      body: JSON.stringify({ path: state.filesPath, name: name.trim(), area: state.filesArea }),
    });
    if (!res.ok) {
      showToast(await readError(res, 'Could not create folder'), 'danger');
      return;
    }
    loadFiles(state.filesPath);
  } catch (err) {
    showToast('Could not create folder', 'danger');
  }
}

async function deleteFilesEntry(path, isDir) {
  const name = path.split('/').pop();
  const question = isDir
    ? `Delete folder "${name}" and everything in it?`
    : `Delete "${name}"?`;
  if (!(await uiConfirm(question, { title: isDir ? 'Delete folder' : 'Delete file', okText: 'Delete', danger: true }))) return;
  try {
    const res = await apiFetch('api/files/delete', {
      method: 'POST',
      body: JSON.stringify({ path, area: state.filesArea }),
    });
    if (!res.ok) {
      showToast(await readError(res, 'Delete failed'), 'danger');
      return;
    }
    loadFiles(state.filesPath);
  } catch (err) {
    showToast('Delete failed', 'danger');
  }
}

async function loadSftpDirectory(paneIndex, path) {
  const pane = state.panes[paneIndex];
  if (!pane || !pane.conn || pane.conn.protocol !== 'ssh') return;

  try {
    const res = await fetch(`api/transfers/sftp/${pane.conn.id}/list`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${state.jwtToken}`,
      },
      body: JSON.stringify({ path: path }),
    });

    if (res.ok) {
      const data = await res.json();
      document.getElementById('sftp-current-path').textContent = path;
      renderSftpFiles(paneIndex, data.entries, path);
    } else {
      showSftpNote(`File browsing unavailable: ${await readError(res, 'unknown error')}`);
    }
  } catch (err) {
    showSftpNote('File browsing unavailable');
  }
}

function showSftpNote(text) {
  const listEl = document.getElementById('sftp-files-list');
  if (listEl) listEl.innerHTML = `<div class="text-muted text-sm p-2 text-center">${escapeHtml(text)}</div>`;
}

/** Ask for an SSH password when the server reports that login needs one. */
async function askSessionPassword(pane, ws, msg) {
  pane.authPending = true;
  const who = msg.username ? `${msg.username}@${msg.host}` : msg.host;
  const password = await uiPassword(msg.reason || '', {
    title: `Password for ${who}`,
    okText: 'Connect',
  });
  if (!pane.authPending) return; // session closed meanwhile
  pane.authPending = false;
  if (ws.readyState !== WebSocket.OPEN) return;
  if (password === null) {
    ws.send(JSON.stringify({ type: 'auth_cancel' }));
  } else {
    ws.send(JSON.stringify({ type: 'auth', password }));
    if (pane.terminal) pane.terminal.focus();
  }
}

function renderSftpFiles(paneIndex, entries, currentPath) {
  const listEl = document.getElementById('sftp-files-list');
  if (!entries || entries.length === 0) {
    listEl.innerHTML = `<div class="text-muted text-sm p-2 text-center">Empty directory</div>`;
    return;
  }

  let html = '';
  if (currentPath !== '.' && currentPath !== '/') {
    const parentPath = currentPath.substring(0, currentPath.lastIndexOf('/')) || '/';
    html += `
      <div class="sftp-item" onclick="loadSftpDirectory(${paneIndex}, '${parentPath}')">
        <div class="sftp-item-left">
          <span>📁</span>
          <strong>.. (Up one level)</strong>
        </div>
      </div>
    `;
  }

  html += entries.map(item => `
    <div class="sftp-item" onclick="${item.is_dir ? `loadSftpDirectory(${paneIndex}, '${item.path}')` : ''}">
      <div class="sftp-item-left">
        <span>${item.is_dir ? '📁' : '📄'}</span>
        <span>${escapeHtml(item.name)}</span>
      </div>
      <div class="text-muted text-sm">
        ${item.is_dir ? 'DIR' : formatBytes(item.size)}
      </div>
    </div>
  `).join('');

  listEl.innerHTML = html;
}

async function pushFileToSftp(connectionId, filePath, remotePath) {
  showToast('Transferring file to remote server via SFTP...');
  try {
    const res = await apiFetch(`api/transfers/sftp/${connectionId}/upload`, {
      method: 'POST',
      body: JSON.stringify({ file_path: filePath, remote_path: remotePath, area: state.filesArea }),
    });

    if (res.ok) {
      showToast('File transfer to remote SSH host complete!', 'success');
      loadSftpDirectory(state.activePaneIndex, '.');
    } else {
      showToast(await readError(res, 'SFTP transfer failed'), 'danger');
    }
  } catch (err) {
    showToast('Failed to push file via SFTP', 'danger');
  }
}

// ================= Users & RBAC Modal =================
async function openUsersModal() {
  fetch('api/auth/providers').then((r) => r.json()).then((d) => { state.emailReady = !!d.password_reset; }).catch(() => {});
  showPanel('admin-panel', 'users');
  try {
    const res = await fetch('api/users', {
      headers: { Authorization: `Bearer ${state.jwtToken}` },
    });
    if (res.ok) {
      const users = await res.json();
      state.usersCache = users;
      renderUsersTable(users);
      await loadGroups();
    }
  } catch (err) {
    console.error('Failed to load users:', err);
  }
}

function closeUsersModal() {
  closeAdminPanel();
}

function renderUsersTable(users) {
  const list = document.getElementById('users-table-body');
  list.innerHTML = users.map(u => {
    const avatarHtml = u.avatar_data && u.avatar_data.startsWith('data:image')
      ? `<img class="user-row-avatar" src="${u.avatar_data}" alt="">`
      : `<span class="user-row-avatar user-row-initial">${escapeHtml((u.username[0] || 'U').toUpperCase())}</span>`;

    const roleName = u.role.toUpperCase();
    const statusBadge = u.is_active
      ? `<span class="user-status on" title="May sign in">ACTIVE</span>`
      : `<span class="user-status off" title="Cannot sign in">DISABLED</span>`;
    const twoFactor = !['local', 'ldap'].includes(u.auth_provider)
      ? ''
      : u.two_factor
        ? '<span class="tf-pill on" title="Two-factor authentication is on">2FA ON</span>'
        : '<span class="tf-pill off" title="Two-factor authentication is off">2FA off</span>';
    const providerTitle = u.auth_provider === 'ldap'
      ? 'Directory account: signs in with the directory password; the role follows the directory groups at every sign-in'
      : 'How this user signs in';
    const groups = u.groups && u.groups.length
      ? `<span class="user-row-meta" title="Groups">Groups: ${u.groups.map(escapeHtml).join(', ')}</span>`
      : '';

    const toggleBtn = u.is_active
      ? `<button class="btn btn-secondary btn-sm" onclick="toggleUserStatus('${u.id}', false)" title="Disable user login">Disable</button>`
      : `<button class="btn btn-sm" style="color: #10b981; border-color: rgba(16,185,129,0.4);" onclick="toggleUserStatus('${u.id}', true)" title="Enable user login">Enable</button>`;

    return `
      <div class="user-row">
        <div class="user-row-who">
          ${avatarHtml}
          <div class="user-row-names">
            <div><strong>${escapeHtml(u.username)}</strong>${u.display_name && u.display_name !== u.username ? ` <span class="text-muted text-sm">(${escapeHtml(u.display_name)})</span>` : ''}</div>
            <div class="user-row-meta">${u.email ? escapeHtml(u.email) : 'No email'}</div>
          </div>
        </div>
        <div class="user-row-tags">
          <span class="user-role-badge" title="Role">${roleName}</span>
          <span class="pane-protocol-badge" title="${providerTitle}">${escapeHtml(u.auth_provider.toUpperCase())}</span>
          ${twoFactor}
          ${statusBadge}
          <label class="user-row-check" title="May arrange their own Home page: order, hidden tiles, titles and icons"><input type="checkbox" class="user-customize" ${u.can_customize !== false ? 'checked' : ''} onchange="setUserCustomize('${escapeHtml(u.id)}', this)" /> Own Home</label>
          ${groups}
          <span class="user-row-meta" title="Created">Created ${new Date(u.created_at).toLocaleDateString()}</span>
        </div>
        <div class="user-row-actions">
          <button class="btn btn-secondary btn-sm" data-access-user="${escapeHtml(u.id)}" title="Choose the connections this user may use">Connections…</button>
          ${toggleBtn}
          ${u.auth_provider === 'local' ? `<button class="btn btn-secondary btn-sm" data-reset-user="${escapeHtml(u.id)}" data-reset-name="${escapeHtml(u.username)}" data-reset-email="${escapeHtml(u.email || '')}" title="Give this user a new password">Reset password</button>` : ''}
          ${u.two_factor ? `<button class="btn btn-secondary btn-sm" onclick="resetUserTwoFactor('${escapeHtml(u.id)}', '${escapeHtml(u.username)}')" title="Turn off two-factor authentication (lost phone)">Reset 2FA</button>
            <button class="btn btn-secondary btn-sm" onclick="forgetUserDevices('${escapeHtml(u.id)}', '${escapeHtml(u.username)}')" title="Forget the devices this user chose to remember (they ask for a code again)">Forget devices</button>` : ''}
          <button class="btn btn-secondary btn-sm text-danger" onclick="deleteUser('${u.id}')">Delete</button>
        </div>
      </div>
    `;
  }).join('') || '<div class="text-muted text-sm">No users.</div>';
}

async function setUserCustomize(userId, box) {
  const res = await apiFetch(`api/users/${userId}`, { method: 'PUT', body: JSON.stringify({ can_customize: box.checked }) });
  if (res.ok) showToast(box.checked ? 'May now arrange their own Home page' : 'Sees the Home page as you arranged it', 'success');
  else {
    box.checked = !box.checked;
    showToast(await readError(res, 'Could not change it'), 'danger');
  }
}

async function toggleUserStatus(userId, newActive) {
  const actionName = newActive ? 'enable' : 'disable';
  if (!(await uiConfirm(`Are you sure you want to ${actionName} this user account?`, { title: newActive ? 'Enable user' : 'Disable user', okText: newActive ? 'Enable' : 'Disable', danger: !newActive }))) return;

  try {
    const res = await apiFetch(`api/users/${userId}`, {
      method: 'PUT',
      body: JSON.stringify({ is_active: newActive }),
    });
    if (res.ok) {
      showToast(`User account ${newActive ? 'enabled' : 'disabled'}!`, 'success');
      openUsersModal();
    } else {
      const err = await res.json();
      showToast(`Failed to update status: ${err.error || 'Unknown error'}`, 'danger');
    }
  } catch (err) {
    showToast(`Failed: ${err}`, 'danger');
  }
}

function updateAddUserPasswordMode() {
  const link = document.getElementById('edit-user-email-link').checked;
  document.getElementById('group-edit-user-pw').style.display = link ? 'none' : 'grid';
  document.getElementById('edit-user-must-change-row').style.display = link ? 'none' : '';
}

function randomPassword() {
  const chars = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789!@#$%^&*';
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return [...bytes].map((b) => chars[b % chars.length]).join('');
}

function openAddUserModal() {
  document.getElementById('user-edit-form').reset();
  document.getElementById('edit-user-email-link-row').style.display = state.emailReady ? '' : 'none';
  updateAddUserPasswordMode();
  const errEl = document.getElementById('add-user-error');
  if (errEl) errEl.style.display = 'none';
  document.getElementById('user-edit-modal').style.display = 'flex';
}

function closeUserEditModal() {
  document.getElementById('user-edit-modal').style.display = 'none';
}

async function handleSaveUser(e) {
  e.preventDefault();
  const username = document.getElementById('edit-user-username').value.trim();
  const displayName = document.getElementById('edit-user-displayname').value.trim();
  const email = document.getElementById('edit-user-email').value.trim();
  const emailLink = document.getElementById('edit-user-email-link').checked;
  // With an emailed link the user picks their own password; the one set here is random and never shown.
  const password = emailLink ? randomPassword() : document.getElementById('edit-user-password').value;
  const passwordAgain = emailLink ? password : document.getElementById('edit-user-password-confirm').value;
  const mustChange = emailLink ? false : document.getElementById('edit-user-must-change').checked;
  const role = document.getElementById('edit-user-role').value;
  const isActive = document.getElementById('edit-user-active') ? document.getElementById('edit-user-active').value === 'true' : true;
  const errEl = document.getElementById('add-user-error');

  const problem = emailLink && !email ? 'Enter an email address to send the link to' : passwordProblem(password, passwordAgain, username);
  if (problem) {
    errEl.textContent = problem;
    errEl.style.display = 'block';
    return;
  }

  try {
    const res = await fetch('api/users', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${state.jwtToken}`,
      },
      body: JSON.stringify({
        username,
        display_name: displayName || null,
        email: email || null,
        password,
        role,
        is_active: isActive,
        must_change_password: mustChange,
      }),
    });

    if (res.ok) {
      const created = await res.json().catch(() => ({}));
      closeUserEditModal();
      if (emailLink && created.id) {
        const lr = await apiFetch(`api/users/${created.id}/password-link`, { method: 'POST' });
        const ld = await lr.json().catch(() => ({}));
        showToast(lr.ok ? `User created. ${ld.message || 'Link sent'}` : `User created, but the email failed: ${ld.error || 'unknown error'}`, lr.ok ? 'success' : 'warning');
      } else {
        showToast('User account created', 'success');
      }
      openUsersModal();
    } else {
      const data = await res.json();
      if (errEl) {
        errEl.textContent = `Error: ${data.error || 'Failed to create user'}`;
        errEl.style.display = 'block';
      } else {
        showToast(`Error creating user: ${data.error}`, 'danger');
      }
    }
  } catch (err) {
    if (errEl) {
      errEl.textContent = `Failed: ${err}`;
      errEl.style.display = 'block';
    } else {
      showToast(`Failed: ${err}`, 'danger');
    }
  }
}

async function deleteUser(id) {
  if (!(await uiConfirm('Are you sure you want to delete this user?', { title: 'Delete user', okText: 'Delete', danger: true }))) return;
  try {
    const res = await fetch(`api/users/${id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${state.jwtToken}` },
    });
    if (res.ok) {
      showToast('User deleted');
      openUsersModal();
    }
  } catch (err) {
    showToast(`Failed: ${err}`, 'danger');
  }
}

// ================= Settings & Audit Modals =================
// ================= Admin Control Panel & Settings panels =================
const panelLoaders = {
  'admin-panel': {
    users: () => openUsersModal(),
    connections: () => loadAdminConnections(),
    activity: () => loadActivityLog(),
    security: () => loadAdminSecurity(),
    email: () => loadAdminEmail(),
    webapps: () => loadAdminWebApps(),
    directory: () => loadAdminDirectory(),
    vms: () => loadAdminVms(),
    branding: () => loadAdminBranding(),
    server: () => loadServerPage(),
  },
  'settings-panel': {
    account: () => {},
    security: () => loadSecurityPage(),
    appearance: () => renderThemeGrid(),
    shortcuts: () => {},
  },
};

function setupPanels() {
  setupHelpCenter();
  for (const id of ['admin-panel', 'settings-panel']) {
    const overlay = document.getElementById(id);
    if (!overlay) continue;
    makeDraggable(document.getElementById(`${id}-box`), document.getElementById(`${id}-header`));
    overlay.querySelectorAll('.panel-nav-btn').forEach((btn) => {
      btn.addEventListener('click', () => showPanel(id, btn.dataset.panelPage));
    });
    const search = document.getElementById(`${id}-search`);
    search.addEventListener('input', () => filterPanelNav(id, search.value));
    search.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        const first = overlay.querySelector('.panel-nav-btn:not(.search-miss)');
        if (first) showPanel(id, first.dataset.panelPage);
      }
    });
    overlay.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !document.querySelector('.ui-dialog-overlay[style*="flex"]')) {
        e.stopPropagation();
        overlay.style.display = 'none';
      }
    });
  }
  ['audit-filter-text', 'audit-filter-action', 'audit-filter-user'].forEach((fid) => {
    const el = document.getElementById(fid);
    if (el) el.addEventListener('input', renderActivityLog);
  });
}

/** Show a panel on one page (and close the profile menu). Loads the page's data. */
function showPanel(id, page) {
  const menu = document.getElementById('profile-dropdown-menu');
  if (menu) { menu.classList.remove('active'); menu.style.display = 'none'; }
  const overlay = document.getElementById(id);
  const wasOpen = overlay.style.display === 'flex';
  overlay.style.display = 'flex';
  if (!wasOpen) document.getElementById(`${id}-box`).style.transform = '';
  overlay.querySelectorAll('.panel-nav-btn').forEach((b) => b.classList.toggle('active', b.dataset.panelPage === page));
  overlay.querySelectorAll('.panel-page').forEach((p) => p.classList.toggle('active', p.dataset.page === page));
  const loader = panelLoaders[id] && panelLoaders[id][page];
  if (loader && overlay.dataset.loading !== page) {
    overlay.dataset.loading = page;
    Promise.resolve(loader()).finally(() => { delete overlay.dataset.loading; });
  }
}

/** "Find a setting": hide sections whose name and keywords don't match. */
function filterPanelNav(id, query) {
  const q = query.trim().toLowerCase();
  const overlay = document.getElementById(id);
  overlay.querySelectorAll('.panel-nav-btn').forEach((btn) => {
    const hay = `${btn.textContent} ${btn.dataset.keywords || ''}`.toLowerCase();
    btn.classList.toggle('search-miss', !!q && !q.split(/\s+/).every((w) => hay.includes(w)));
  });
}

function openAdminPanel(page = 'users') {
  showPanel('admin-panel', page);
}

function closeAdminPanel() {
  document.getElementById('admin-panel').style.display = 'none';
}

function openPersonalSettings(page = 'account') {
  if (page === 'account') {
    openUserProfileModal();
  } else {
    showPanel('settings-panel', page);
  }
}

function closePersonalSettings() {
  document.getElementById('settings-panel').style.display = 'none';
}

// Kept for older call sites.
function openSettingsModal() { openAdminPanel('server'); }
function closeSettingsModal() { closeAdminPanel(); }
function openAuditModal() { openAdminPanel('activity'); }
function closeAuditModal() { closeAdminPanel(); }

// ---- Connections page ----
async function loadAdminConnections() {
  const res = await apiFetch('api/connections');
  if (!res.ok) return;
  const list = await res.json();
  const body = document.getElementById('admin-conn-body');
  const global = list.filter((c) => c.is_global);
  const localShell = global.find((c) => c.protocol === 'local_pty');
  const warn = document.getElementById('admin-conn-warning');
  warn.innerHTML = global.length
    ? `<div class="panel-warning ${localShell ? 'danger' : ''}">
        <div><strong>${global.length} connection${global.length === 1 ? ' is' : 's are'} global</strong>: every user sees ${global.length === 1 ? 'it' : 'them'}.
        ${localShell ? `<br><strong>${escapeHtml(localShell.name)}</strong> opens a shell on the Remote server itself; make it private unless every user should have that.` : ''}
        <br>Make connections private and assign them to the right users or groups.</div>
      </div>`
    : '';
  body.innerHTML = list
    .map((c) => `
      <tr>
        <td class="conn-pick-cell"><input type="checkbox" class="conn-pick" value="${escapeHtml(c.id)}" ${connPicked.has(c.id) ? 'checked' : ''} aria-label="Select ${escapeHtml(c.name)}" /></td>
        <td><span style="display:inline-flex;align-items:center;gap:8px;">${connIconHtml(c.icon, c.protocol, 'conn-icon-sm')}<strong>${escapeHtml(c.name)}</strong></span></td>
        <td><span class="pane-protocol-badge">${PROTOCOL_LABELS[c.protocol] || c.protocol.toUpperCase()}</span>${connIsLegacy(c) ? ' <span class="legacy-badge" title="Legacy RDP: the old RC4 security of Windows XP / Server 2003">Legacy</span>' : ''} <code>${c.protocol === 'local_pty' ? 'Remote server' : `${escapeHtml(c.host)}:${c.port}`}</code></td>
        <td class="nowrap">${c.is_global ? '<span class="text-danger" style="font-weight:700;">Global</span>' : 'Private'}</td>
        <td>${c.owner_name ? escapeHtml(c.owner_name) : '—'}</td>
        <td class="text-sm">${accessSummaryHtml(c)}</td>
        <td style="white-space:nowrap;">
          <button class="btn btn-secondary btn-sm" data-conn-edit="${escapeHtml(c.id)}">Edit</button>
          <button class="btn btn-secondary btn-sm" data-conn-scope="${escapeHtml(c.id)}" data-global="${c.is_global ? '1' : ''}">${c.is_global ? 'Make private' : 'Make global'}</button>
          <button class="btn btn-secondary btn-sm" data-conn-export="${escapeHtml(c.id)}" title="Save this connection to a file">Export</button>
        </td>
      </tr>`)
    .join('');
  state.connections = list;
  for (const id of [...connPicked]) if (!list.some((c) => c.id === id)) connPicked.delete(id);
  updateConnPicks();
}

document.addEventListener('click', async (e) => {
  const edit = e.target.closest('[data-conn-edit]');
  if (edit) {
    openEditConnectionModal(edit.dataset.connEdit);
    return;
  }
  const scope = e.target.closest('[data-conn-scope]');
  if (scope) {
    const makeGlobal = !scope.dataset.global;
    if (makeGlobal && !(await uiConfirm('Every user will see this connection. Make it global?', { title: 'Make global', okText: 'Make global' }))) return;
    const res = await apiFetch(`api/connections/${scope.dataset.connScope}/scope`, {
      method: 'POST',
      body: JSON.stringify({ is_global: makeGlobal }),
    });
    if (!res.ok) {
      showToast(await readError(res, 'Could not change scope'), 'danger');
      return;
    }
    showToast(makeGlobal ? 'Connection is now global' : 'Connection is now private', 'success');
    loadAdminConnections();
    if (typeof loadConnections === 'function') loadConnections();
  }
});

// ---- Activity page ----
let activityLogs = [];

async function loadActivityLog() {
  const res = await apiFetch('api/audit-logs');
  if (!res.ok) return;
  activityLogs = await res.json();
  const fill = (id, values, label) => {
    const el = document.getElementById(id);
    const current = el.value;
    el.innerHTML = `<option value="">${label}</option>` + [...new Set(values)].sort().map((v) => `<option value="${escapeHtml(v)}">${escapeHtml(v)}</option>`).join('');
    el.value = current;
  };
  fill('audit-filter-action', activityLogs.map((l) => l.action), 'All actions');
  fill('audit-filter-user', activityLogs.map((l) => l.username), 'All users');
  renderActivityLog();
}

function renderActivityLog() {
  const text = document.getElementById('audit-filter-text').value.trim().toLowerCase();
  const action = document.getElementById('audit-filter-action').value;
  const user = document.getElementById('audit-filter-user').value;
  const rows = activityLogs.filter((l) =>
    (!action || l.action === action) &&
    (!user || l.username === user) &&
    (!text || `${l.username} ${l.connection_name || ''} ${l.details || ''} ${l.action}`.toLowerCase().includes(text)));
  document.getElementById('audit-count').textContent = `${rows.length} of ${activityLogs.length} entries`;
  document.getElementById('audit-table-body').innerHTML = rows
    .map((l) => `
      <tr>
        <td class="text-muted" style="white-space:nowrap;">${new Date(l.timestamp).toLocaleString()}</td>
        <td><strong>${escapeHtml(l.username)}</strong></td>
        <td><span class="pane-protocol-badge" ${/DENIED|FAILED/.test(l.action) ? 'style="color:#f87171;border-color:rgba(239,68,68,0.5);"' : ''}>${escapeHtml(l.action)}</span></td>
        <td>${l.connection_name ? escapeHtml(l.connection_name) : '—'}</td>
        <td><span class="text-muted">${escapeHtml(l.details || '')}</span></td>
      </tr>`)
    .join('');
}

// ---- Server page ----
async function loadServerPage() {
  const res = await apiFetch('api/settings');
  if (!res.ok) return;
  const s = await res.json();
  document.getElementById('server-version').textContent = `Remote v${s.version}`;
  const st = s.status;
  const item = (level, html) => `<div class="status-item"><span class="status-dot ${level}"></span><div>${html}</div></div>`;
  const items = [];
  items.push(st.secret_source === 'file'
    ? item('', `Secret key in <code>${escapeHtml(st.secret_file)}</code>. <strong>Back it up together with the database</strong>; without it saved connection passwords cannot be unlocked.`)
    : item('warn', 'Using a private <code>jwt_secret</code> from config.toml. Keep config.toml out of git and backed up.'));
  items.push(st.global_local_shell
    ? item('bad', 'The local server shell is a <strong>global</strong> connection: every user can open a shell on the Remote server. See Connections.')
    : st.global_connections.length
      ? item('warn', `${st.global_connections.length} global connection(s): ${st.global_connections.map(escapeHtml).join(', ')}. See Connections.`)
      : item('', 'No global connections; every connection is private or assigned.'));
  if (st.local_users_without_2fa && st.local_users_without_2fa.length) {
    items.push(item(st.require_2fa_roles && st.require_2fa_roles.length ? '' : 'warn',
      `${st.local_users_without_2fa.length} local account(s) without two-factor authentication: ${st.local_users_without_2fa.map(escapeHtml).join(', ')}. See Security.`));
  } else {
    items.push(item('', 'Every local account uses two-factor authentication.'));
  }
  if (!st.email_ready) {
    items.push(item('warn', 'Email is not set up, so people cannot reset a forgotten password themselves. See Email.'));
  } else if (st.local_users_without_email && st.local_users_without_email.length) {
    items.push(item('warn', `${st.local_users_without_email.length} local account(s) without an email address cannot reset their password: ${st.local_users_without_email.map(escapeHtml).join(', ')}.`));
  } else {
    items.push(item('', 'Email is set up and every local account has an address.'));
  }
  const tls = st.tls || { mode: 'off' };
  if (tls.mode === 'off') {
    items.push(item(location.protocol === 'https:' ? '' : 'warn', location.protocol === 'https:'
      ? 'Remote itself serves plain http; https comes from the reverse proxy in front of it.'
      : 'Remote is opened over plain http. Browsers then block the clipboard and the microphone. Turn on https in <code>config.toml</code> (<code>[tls] mode = "self-signed"</code>) or use a reverse proxy with https.'));
  } else {
    items.push(item('', `HTTPS with ${tls.mode === 'self-signed' ? 'a self-signed certificate' : `the certificate in <code>${escapeHtml(tls.cert_file)}</code>`}, valid until ${escapeHtml(tls.expires || '?')}. Fingerprint (SHA-256), to compare with the browser warning: <code class="vm-fp">${escapeHtml(tls.fingerprint)}</code>${tls.names && tls.names.length ? `. Names: ${tls.names.map(escapeHtml).join(', ')}` : ''}.`));
  }
  if (st.admin_must_change) items.push(item('warn', 'The built-in <code>admin</code> account must still choose its own password.'));
  if (st.admin_note_present) items.push(item('warn', 'The first-login note <code>initial_admin_credentials.txt</code> still exists in the data folder.'));
  items.push(item(s.auth.default_role === 'admin' ? 'bad' : '', `New single sign-on users get the role <strong>${escapeHtml(s.auth.default_role)}</strong>.`));
  document.getElementById('admin-server-status').innerHTML = items.join('');

  const row = (k, v) => `<dt>${k}</dt><dd>${v === undefined || v === null || v === '' ? '—' : escapeHtml(String(v))}</dd>`;
  document.getElementById('admin-server-settings').innerHTML = `
    <div class="settings-section-title">Server</div>
    <dl class="settings-grid">${row('Address', s.server.bind_address)}${row('Data folder', s.server.data_dir)}${row('Login lifetime (hours, set under Security)', s.server.token_expiry_hours)}</dl>
    <div class="settings-section-title">Files</div>
    <dl class="settings-grid">${row('Files folder', s.storage.staging_dir)}${row('Upload limit (MB)', s.storage.max_upload_size_mb)}</dl>
    <div class="settings-section-title">Logins</div>
    <dl class="settings-grid">${row('Local logins', s.auth.allow_local_login ? 'on' : 'off')}${row('System (PAM) logins', s.auth.allow_pam_login ? 'on' : 'off')}${row('Minimum password length', s.auth.min_password_length)}${row('Default role (single sign-on)', s.auth.default_role)}</dl>
    <div class="settings-section-title">Single sign-on (OpenID Connect)</div>
    <dl class="settings-grid">${row('Status', s.oidc.enabled ? 'enabled' : 'disabled')}${row('Provider', s.oidc.provider_name)}${row('Issuer', s.oidc.issuer_url)}${row('Redirect URI', s.oidc.redirect_uri)}${row('Admin group', s.oidc.admin_group)}${row('Operator group', s.oidc.operator_group)}</dl>
    <div class="settings-section-title">Clipboard &amp; appearance</div>
    <dl class="settings-grid">${row('Default clipboard mode', s.clipboard.default_mode)}${row('Themes available', st.themes)}</dl>`;
}

// ================= Themes =================
const THEME_CACHE_KEY = 'remote_theme_def';
state.themes = [];
state.themePref = null; // null = follow the browser

function hexToRgb(hex) {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec((hex || '').trim());
  if (!m) return null;
  let h = m[1];
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
}

function mixHex(a, b, t) {
  const x = hexToRgb(a), y = hexToRgb(b);
  if (!x || !y) return a;
  return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('');
}

function isLightTheme(def) {
  const c = hexToRgb(def.bg_dark);
  return c ? (0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]) > 150 : false;
}

/** Apply a theme definition to the page and to open terminals. */
function applyThemeDef(def) {
  if (!def) return;
  const r = document.documentElement.style;
  const light = isLightTheme(def);
  const rgb = hexToRgb(def.accent) || [245, 158, 11];
  r.setProperty('--woofson-bg-void', def.bg_dark);
  r.setProperty('--woofson-bg-panel', def.bg_panel);
  r.setProperty('--woofson-bg-header', mixHex(def.bg_panel, def.bg_active, 0.45));
  r.setProperty('--woofson-bg-active', def.bg_active);
  r.setProperty('--woofson-bg-selected', `rgba(${rgb.join(',')}, ${light ? 0.14 : 0.18})`);
  r.setProperty('--woofson-accent', def.accent);
  r.setProperty('--woofson-accent-hover', def.accent_hover);
  r.setProperty('--woofson-accent-dark', mixHex(def.accent, light ? '#000000' : '#000000', 0.15));
  r.setProperty('--woofson-border', def.border);
  r.setProperty('--woofson-border-focus', def.accent);
  r.setProperty('--woofson-text-main', def.text_main);
  r.setProperty('--woofson-text-muted', def.text_muted);
  r.setProperty('--woofson-text-dim', mixHex(def.text_muted, def.bg_dark, 0.35));
  if (def.radius) r.setProperty('--radius-md', def.radius);
  document.documentElement.dataset.theme = def.id;
  document.documentElement.classList.toggle('theme-light', light);
  // Web apps set to "Follow Remote" switch along (#44).
  Object.values(state.paneTabs || {}).flat().forEach((p) => {
    if (p && p.conn && p.conn.protocol === 'web' && p.socket && p.socket.readyState === WebSocket.OPEN) {
      p.socket.send(JSON.stringify({ type: 'web_theme', dark: !light }));
    }
  });
  try { localStorage.setItem(THEME_CACHE_KEY, JSON.stringify(def)); } catch (e) {}

  const termTheme = terminalThemeFor(def);
  r.setProperty('--woofson-term-bg', termTheme.background);
  r.setProperty('--woofson-pane-bg', light ? def.bg_dark : mixHex(def.bg_dark, '#000000', 0.5));
  Object.values(state.paneTabs || state.panes || {}).flat().forEach((p) => {
    if (p && p.terminal) {
      try { p.terminal.options.theme = termTheme; } catch (e) {}
    }
  });
  document.querySelectorAll('.theme-card').forEach((c) => c.classList.toggle('active', c.dataset.themeId === def.id));
}

/** Terminal colours: the ANSI palette stays, background/text/cursor follow the theme. */
function terminalThemeFor(def) {
  if (!def) return TERMINAL_THEME;
  const light = isLightTheme(def);
  const rgb = hexToRgb(def.accent) || [245, 158, 11];
  return Object.assign({}, TERMINAL_THEME, {
    background: light ? def.bg_dark : mixHex(def.bg_dark, '#000000', 0.35),
    foreground: def.text_main,
    cursor: def.accent,
    cursorAccent: def.bg_dark,
    selectionBackground: `rgba(${rgb.join(',')}, 0.35)`,
    selectionInactiveBackground: `rgba(${rgb.join(',')}, 0.20)`,
    selectionForeground: light ? '#000000' : '#ffffff',
    black: light ? '#3f3f46' : TERMINAL_THEME.black,
    white: light ? '#52525b' : TERMINAL_THEME.white,
    brightWhite: light ? '#18181b' : TERMINAL_THEME.brightWhite,
  });
}

function currentThemeDef() {
  try { return JSON.parse(localStorage.getItem(THEME_CACHE_KEY) || 'null'); } catch (e) { return null; }
}

/** Before login: reuse the last theme so nothing flashes. */
function applyCachedTheme() {
  const def = currentThemeDef();
  if (def) applyThemeDef(def);
}

async function loadThemes() {
  try {
    const res = await fetch('api/themes');
    if (!res.ok) return;
    const d = await res.json();
    state.themes = d.themes || [];
    state.defaultTheme = d.default;
  } catch (e) {}
}

function browserThemeId() {
  const light = window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches;
  return light ? 'zink' : (state.defaultTheme || 'amber-charcoal');
}

/** After login: load the user's saved theme (or follow the browser) and apply it. */
async function loadUserTheme() {
  if (!state.themes.length) await loadThemes();
  let pref = null;
  let sessions = null;
  try {
    const res = await apiFetch('api/me/preferences');
    if (res.ok) {
      const prefs = await res.json();
      state.userPrefs = prefs;
      pref = prefs.theme || null;
      sessions = prefs.sessions || null;
      if (prefs.panes) applyServerPanePrefs(prefs.panes);
      if (prefs.layout) restoreLayout(prefs.layout);
      if (prefs.fs_toolbar) applyFsToolbar(prefs.fs_toolbar);
    }
  } catch (e) {}
  applySessionPrefs(sessions);
  state.themePref = pref;
  const id = pref || browserThemeId();
  applyThemeDef(state.themes.find((t) => t.id === id) || state.themes.find((t) => t.id === state.defaultTheme));
}

function renderThemeGrid() {
  const grid = document.getElementById('theme-grid');
  const follow = document.getElementById('theme-follow-browser');
  follow.checked = !state.themePref;
  const active = (currentThemeDef() || {}).id;
  grid.innerHTML = state.themes
    .map((t) => `
      <button type="button" class="theme-card ${t.id === active ? 'active' : ''}" data-theme-id="${escapeHtml(t.id)}" title="${escapeHtml(t.name)}">
        <div class="theme-card-preview">
          <span style="background:${t.bg_dark}"></span><span style="background:${t.bg_panel}"></span>
          <span style="background:${t.bg_active}"></span><span style="background:${t.accent}"></span>
        </div>
        <div class="theme-card-name" style="background:${t.bg_panel};color:${t.text_main};">${escapeHtml(t.name)}</div>
      </button>`)
    .join('');
}

async function chooseTheme(id) {
  state.themePref = id;
  applyThemeDef(state.themes.find((t) => t.id === id));
  const follow = document.getElementById('theme-follow-browser');
  if (follow) follow.checked = !id;
  try {
    await apiFetch('api/me/preferences', { method: 'PUT', body: JSON.stringify({ theme: id }) });
  } catch (e) {}
}

document.addEventListener('click', (e) => {
  const card = e.target.closest('.theme-card');
  if (card) chooseTheme(card.dataset.themeId);
});

document.addEventListener('change', (e) => {
  if (e.target && e.target.id === 'theme-follow-browser') {
    if (e.target.checked) {
      state.themePref = null;
      apiFetch('api/me/preferences', { method: 'PUT', body: JSON.stringify({ theme: null }) }).catch(() => {});
      applyThemeDef(state.themes.find((t) => t.id === browserThemeId()));
      renderThemeGrid();
    } else {
      chooseTheme((currentThemeDef() || {}).id || state.defaultTheme);
    }
  }
});

if (window.matchMedia) {
  window.matchMedia('(prefers-color-scheme: light)').addEventListener('change', () => {
    if (!state.themePref && state.themes.length) applyThemeDef(state.themes.find((t) => t.id === browserThemeId()));
  });
}

// ================= Keyboard Shortcuts =================
function setupKeyboardShortcuts() {
  document.addEventListener('keydown', (e) => {
    // If session is locked or login modal is visible, don't trigger global navigation shortcuts
    const lockScreen = document.getElementById('session-lock-screen');
    if (lockScreen && (lockScreen.classList.contains('active') || lockScreen.style.display === 'flex')) return;
    const loginModal = document.getElementById('login-modal');
    if (loginModal && (loginModal.classList.contains('active') || loginModal.style.display === 'flex')) return;

    // F10 or Alt+W -> Full Window Toggle
    if (e.key === 'F10' || (e.altKey && (e.key === 'w' || e.key === 'W'))) {
      e.preventDefault();
      toggleFullWindow();
      return;
    }

    // Alt+T -> show or hide the full window / full screen toolbar
    if (e.type === 'keydown' && isFsToolbarKey(e)) {
      e.preventDefault();
      setFsToolbarHidden(!state.fsToolbar.hidden);
      return;
    }

    // F11 -> Fullscreen Toggle
    if (e.key === 'F11') {
      e.preventDefault();
      toggleFullscreen();
      return;
    }

    // Escape -> Exit Full Window / Fullscreen or Close open modals
    if (e.key === 'Escape') {
      const app = document.getElementById('app');
      if (document.fullscreenElement) {
        document.exitFullscreen().catch(() => {});
        return;
      }
      if (app && app.classList.contains('full-window-mode')) {
        toggleFullWindow();
        return;
      }
      // Close open menus
      document.getElementById('profile-dropdown-menu')?.classList.remove('active');
      const pm = document.getElementById('profile-dropdown-menu');
      if (pm) pm.style.display = 'none';
      // Windows close one at a time (see "Esc closes the top window"), not all at once.
      document.getElementById('pane-settings-popup')?.remove();
      document.getElementById('pane-kbd-dropdown')?.remove();
      return;
    }

    // Alt+1 to Alt+4 -> Multi-Pane Switching
    if (e.altKey && e.key >= '1' && e.key <= '4') {
      setPaneLayout(parseInt(e.key, 10));
      e.preventDefault();
      return;
    }

    // Ctrl+Shift+V -> Clipboard Drawer
    if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'v') {
      toggleClipboardDrawer();
      e.preventDefault();
      return;
    }
  });
}

// ================= Toast Notifications & Helpers =================
const TOAST_ICONS = {
  info: '<circle cx="12" cy="12" r="9"/><line x1="12" y1="11" x2="12" y2="16"/><line x1="12" y1="8" x2="12.01" y2="8"/>',
  success: '<polyline points="6 12.5 10 16.5 18 8"/>',
  warning: '<path d="M12 4 3 20h18L12 4z"/><line x1="12" y1="10" x2="12" y2="14"/><line x1="12" y1="17" x2="12.01" y2="17"/>',
  danger: '<line x1="8" y1="8" x2="16" y2="16"/><line x1="16" y1="8" x2="8" y2="16"/>',
};

function showToast(msg, type = 'info') {
  const container = document.getElementById('toast-container');
  if (!container) return;
  const kind = TOAST_ICONS[type] ? type : 'info';
  const toast = document.createElement('div');
  toast.className = `toast toast-${kind}`;
  toast.setAttribute('role', kind === 'danger' ? 'alert' : 'status');
  toast.innerHTML = `<span class="toast-icon"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">${TOAST_ICONS[kind]}</svg></span><span class="toast-msg">${escapeHtml(msg)}</span>`;
  container.appendChild(toast);

  setTimeout(() => {
    toast.classList.add('toast-leaving');
    setTimeout(() => toast.remove(), 220);
  }, 3500);
}

// ================= Connection icon picker (selfh.st via the server) & upload =================
let iconSearchTimer = null;

/** Where a picked icon goes: the connection editor, unless someone else asks (Home tiles). */
let iconPickCallback = null;
let iconPickCurrent = null;

function openIconPicker(onPick, seed, current) {
  iconPickCallback = typeof onPick === 'function' ? onPick : null;
  iconPickCurrent = typeof onPick === 'function' ? (current || '') : null;
  const overlay = document.getElementById('icon-picker');
  overlay.style.display = 'flex';
  document.getElementById('icon-picker-box').style.transform = '';
  const input = document.getElementById('icon-picker-search');
  if (iconPickCallback) input.value = (seed || '').trim().split(/\s+/)[0] || '';
  else if (!input.value) input.value = document.getElementById('conn-name').value.trim().split(/\s+/)[0] || '';
  searchIcons(input.value);
  setTimeout(() => input.focus(), 0);
}

function closeIconPicker() {
  document.getElementById('icon-picker').style.display = 'none';
}

async function searchIcons(q) {
  const grid = document.getElementById('icon-picker-grid');
  grid.innerHTML = '<div class="dir-empty" style="grid-column:1/-1;">Searching…</div>';
  try {
    const res = await apiFetch(`api/icons/selfhst?q=${encodeURIComponent(q || '')}`);
    const d = await res.json().catch(() => ({}));
    if (!res.ok) {
      grid.innerHTML = `<div class="dir-empty" style="grid-column:1/-1;">${escapeHtml(d.error || 'Icons unavailable')}</div>`;
      return;
    }
    const current = iconPickCurrent !== null ? iconPickCurrent : document.getElementById('conn-icon').value;
    grid.innerHTML = d.icons.length
      ? d.icons.map((i) => `
          <button type="button" class="icon-cell ${current === 'selfhst:' + i.slug ? 'active' : ''}" data-icon-slug="${escapeHtml(i.slug)}" title="${escapeHtml(i.name)}">
            <img src="api/icons/selfhst/${encodeURIComponent(i.slug)}.png" alt="" loading="lazy">
            <span>${escapeHtml(i.name)}</span>
          </button>`).join('')
      : '<div class="dir-empty" style="grid-column:1/-1;">No icons found.</div>';
  } catch (e) {
    grid.innerHTML = '<div class="dir-empty" style="grid-column:1/-1;">Server connection error</div>';
  }
}

/** Shrink an image file to a 128 px square PNG in the browser before upload. */
function imageToPng(file, size = 128) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');
      const scale = Math.min(size / img.width, size / img.height);
      const w = img.width * scale, h = img.height * scale;
      ctx.drawImage(img, (size - w) / 2, (size - h) / 2, w, h);
      URL.revokeObjectURL(img.src);
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not convert image'))), 'image/png');
    };
    img.onerror = () => reject(new Error('Not a supported image'));
    img.src = URL.createObjectURL(file);
  });
}

/** Upload a picture as an icon; resolves to its reference, or null (after telling why). */
async function uploadIconFile(file) {
  if (!file) return null;
  if (!/^image\/(png|jpeg|webp)$/.test(file.type)) {
    showToast('Use a PNG, JPG or WebP image', 'warning');
    return null;
  }
  try {
    const png = await imageToPng(file);
    const form = new FormData();
    form.append('icon', png, 'icon.png');
    const res = await apiFetch('api/icons/upload', { method: 'POST', body: form });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) {
      showToast(d.error || 'Upload failed', 'danger');
      return null;
    }
    return d.icon;
  } catch (err) {
    showToast(err.message || 'Upload failed', 'danger');
    return null;
  }
}

async function uploadConnIcon(e) {
  const file = e.target.files && e.target.files[0];
  e.target.value = '';
  const icon = await uploadIconFile(file);
  if (icon) {
    setConnIcon(icon);
    markEscDirty('connection-edit-modal');
    showToast('Icon uploaded; save the connection to keep it', 'success');
  }
}

document.addEventListener('DOMContentLoaded', () => {
  setupDirectory();
  setupLauncher();
  makeDraggable(document.getElementById('conn-edit-box'), document.getElementById('conn-edit-header'));
  makeDraggable(document.getElementById('icon-picker-box'), document.getElementById('icon-picker-header'));
  document.querySelectorAll('.conn-tab').forEach((b) => b.addEventListener('click', () => switchConnTab(b.dataset.connTab)));
  const search = document.getElementById('icon-picker-search');
  search.addEventListener('input', () => {
    clearTimeout(iconSearchTimer);
    iconSearchTimer = setTimeout(() => searchIcons(search.value), 250);
  });
  const overlay = document.getElementById('icon-picker');
  overlay.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Escape') closeIconPicker();
  });
  document.getElementById('icon-picker-grid').addEventListener('click', (e) => {
    const cell = e.target.closest('[data-icon-slug]');
    if (!cell) return;
    const ref = `selfhst:${cell.dataset.iconSlug}`;
    if (iconPickCallback) iconPickCallback(ref);
    else { setConnIcon(ref); markEscDirty('connection-edit-modal'); }
    closeIconPicker();
  });
});

// ================= Groups & Connection Assignments =================
state.usersCache = [];
state.groupsCache = [];

async function loadGroups() {
  try {
    const res = await apiFetch('api/groups');
    if (!res.ok) return;
    state.groupsCache = await res.json();
    renderGroups();
  } catch (e) {}
}

function renderGroups() {
  const el = document.getElementById('groups-list');
  if (!el) return;
  if (!state.groupsCache.length) {
    el.innerHTML = `<div class="text-muted text-sm">No groups yet.</div>`;
    return;
  }
  const nameOf = (id) => (state.usersCache.find((u) => u.id === id) || {}).username;
  el.innerHTML = state.groupsCache
    .map((g) => {
      const members = (g.member_ids || []).map(nameOf).filter(Boolean);
      return `
        <div class="group-row">
          <div class="group-row-name">${escapeHtml(g.name)}
            <span class="group-row-meta">· ${members.length} member${members.length === 1 ? '' : 's'}${members.length ? ': ' + members.map(escapeHtml).join(', ') : ''}</span>
          </div>
          <button class="btn btn-secondary btn-sm group-rec-btn${g.record_sessions ? ' on' : ''}" data-group-action="recording" data-group-id="${escapeHtml(g.id)}" title="${g.record_sessions ? 'Sessions of all members are recorded. Click to stop.' : 'Record the sessions of all members'}">${g.record_sessions ? 'Recording on' : 'Recording off'}</button>
          <button class="btn btn-secondary btn-sm group-dir-btn${g.directory_group ? ' on' : ''}" data-group-action="directory" data-group-id="${escapeHtml(g.id)}" title="${g.directory_group ? `Directory accounts in the directory group ${escapeHtml(g.directory_group)} are put in this group at sign-in, and taken out when they leave it. Click to change.` : 'Let this group follow a directory group (directory sign-in)'}">${g.directory_group ? `Directory: ${escapeHtml(g.directory_group)}` : 'Directory'}</button>
          <button class="btn btn-secondary btn-sm" data-group-action="access" data-group-id="${escapeHtml(g.id)}" title="Choose the connections the members of this group may use">Connections…</button>
          <button class="btn btn-secondary btn-sm" data-group-action="members" data-group-id="${escapeHtml(g.id)}">Members</button>
          <button class="btn btn-secondary btn-sm" data-group-action="rename" data-group-id="${escapeHtml(g.id)}">Rename</button>
          <button class="btn btn-secondary btn-sm text-danger" data-group-action="delete" data-group-id="${escapeHtml(g.id)}">Delete</button>
        </div>`;
    })
    .join('');
}

document.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-group-action]');
  if (!btn) return;
  const group = state.groupsCache.find((g) => g.id === btn.dataset.groupId);
  if (!group) return;
  if (btn.dataset.groupAction === 'members') openGroupMembers(group);
  if (btn.dataset.groupAction === 'access') openAccessFor('group', group.id);
  if (btn.dataset.groupAction === 'rename') renameGroup(group);
  if (btn.dataset.groupAction === 'delete') deleteGroup(group);
  if (btn.dataset.groupAction === 'recording') setGroupRecording(group, !group.record_sessions);
  if (btn.dataset.groupAction === 'directory') setGroupDirectory(group);
});

/** Let a group follow a directory group (#34): directory accounts are put in or taken out at sign-in. */
async function setGroupDirectory(group) {
  const value = await uiPrompt('Directory accounts that are members of this directory group (name or full DN) are put in this group when they sign in, and taken out when they leave it. Local accounts and other members are not touched. Leave empty to stop following.', {
    title: `"${group.name}" follows a directory group`,
    value: group.directory_group || '',
    placeholder: 'e.g. Finance-Staff',
    okText: 'Save',
  });
  if (value === null || value === undefined) return;
  const res = await apiFetch(`api/groups/${encodeURIComponent(group.id)}/directory`, { method: 'PUT', body: JSON.stringify({ directory_group: value.trim() || null }) });
  if (!res.ok) {
    showToast(await readError(res, 'Could not save'), 'danger');
    return;
  }
  showToast(value.trim() ? `"${group.name}" now follows ${value.trim()}` : `"${group.name}" no longer follows a directory group`, 'success');
  loadGroups();
}

/** Record the sessions of every member of a group (#31). */
async function setGroupRecording(group, on) {
  if (on && !(await uiConfirm(`Every session opened by members of "${group.name}" will be recorded. They see a REC marker while it runs. Continue?`, { title: 'Record group sessions', okText: 'Turn on' }))) return;
  const res = await apiFetch(`api/groups/${encodeURIComponent(group.id)}/recording`, { method: 'PUT', body: JSON.stringify({ record_sessions: on }) });
  if (!res.ok) {
    showToast(await readError(res, 'Could not change recording'), 'danger');
    return;
  }
  showToast(on ? `Sessions of "${group.name}" are now recorded` : `Recording turned off for "${group.name}"`, 'success');
  loadGroups();
}

async function createGroup() {
  const name = await uiPrompt('', { title: 'New group', placeholder: 'e.g. Finance', okText: 'Create' });
  if (!name || !name.trim()) return;
  const res = await apiFetch('api/groups', { method: 'POST', body: JSON.stringify({ name: name.trim() }) });
  if (!res.ok) {
    showToast(await readError(res, 'Could not create group'), 'danger');
    return;
  }
  showToast(`Group "${name.trim()}" created`, 'success');
  loadGroups();
}

async function renameGroup(group) {
  const name = await uiPrompt('', { title: 'Rename group', value: group.name, okText: 'Rename' });
  if (!name || !name.trim() || name.trim() === group.name) return;
  const res = await apiFetch(`api/groups/${group.id}`, {
    method: 'PUT',
    body: JSON.stringify({ name: name.trim(), description: group.description || null }),
  });
  if (!res.ok) {
    showToast(await readError(res, 'Could not rename group'), 'danger');
    return;
  }
  await openUsersModal();
}

async function deleteGroup(group) {
  const ok = await uiConfirm(
    `Delete group "${group.name}"? Its members keep their accounts, but lose access given through this group.`,
    { title: 'Delete group', okText: 'Delete', danger: true },
  );
  if (!ok) return;
  const res = await apiFetch(`api/groups/${group.id}`, { method: 'DELETE' });
  if (!res.ok) {
    showToast(await readError(res, 'Could not delete group'), 'danger');
    return;
  }
  showToast(`Group "${group.name}" deleted`, 'success');
  await openUsersModal();
}

let membersTarget = null;

function openGroupMembers(group) {
  membersTarget = group;
  document.getElementById('group-members-title').textContent = `Members of ${group.name}`;
  const ids = new Set(group.member_ids || []);
  document.getElementById('group-members-list').innerHTML = state.usersCache
    .map(
      (u) => `
      <label class="pw-check">
        <input type="checkbox" value="${escapeHtml(u.id)}" ${ids.has(u.id) ? 'checked' : ''} />
        <span>${escapeHtml(u.username)}${u.display_name && u.display_name !== u.username ? ` <span class="text-muted">(${escapeHtml(u.display_name)})</span>` : ''}</span>
      </label>`,
    )
    .join('');
  document.getElementById('group-members-box').style.transform = '';
  document.getElementById('group-members').style.display = 'flex';
}

function closeGroupMembers() {
  document.getElementById('group-members').style.display = 'none';
  membersTarget = null;
}

async function saveGroupMembers() {
  if (!membersTarget) return;
  const user_ids = [...document.querySelectorAll('#group-members-list input:checked')].map((i) => i.value);
  const res = await apiFetch(`api/groups/${membersTarget.id}/members`, {
    method: 'PUT',
    body: JSON.stringify({ user_ids }),
  });
  if (!res.ok) {
    showToast(await readError(res, 'Could not save members'), 'danger');
    return;
  }
  closeGroupMembers();
  showToast('Members saved', 'success');
  await openUsersModal();
}

document.addEventListener('DOMContentLoaded', () => {
  makeDraggable(document.getElementById('group-members-box'), document.getElementById('group-members-header'));
  const save = document.getElementById('group-members-save');
  if (save) save.addEventListener('click', saveGroupMembers);
  const overlay = document.getElementById('group-members');
  if (overlay) {
    overlay.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Escape') closeGroupMembers();
    });
  }
  const list = document.getElementById('conn-assign-list');
  if (list) {
    list.addEventListener('click', (e) => {
      const rm = e.target.closest('.assign-remove');
      if (rm) rm.closest('.assign-row').remove();
    });
  }
});

/** One line under a connection's name: where it comes from (users) or owner/assignees (admins). */
function connectionAccessLine(c) {
  if (c.access === 'admin') {
    const parts = [];
    if (c.owner_name) parts.push(`Owner: ${escapeHtml(c.owner_name)}`);
    if (c.assigned_to && c.assigned_to.length) parts.push(`Assigned: ${c.assigned_to.map(escapeHtml).join(', ')}`);
    return parts.length ? `<span class="conn-access-line">${parts.join(' · ')}</span>` : '';
  }
  const label = {
    own: 'Mine',
    assigned: 'Assigned to me',
    group: `Via group ${escapeHtml(c.access_group || '')}`,
    global: 'Shared with everyone',
  }[c.access];
  return label ? `<span class="conn-access-line">${label}</span>` : '';
}

/** Admins: fill the Owner and Assigned-to section of the connection dialog. */
async function prepareAssignments(conn) {
  const section = document.getElementById('conn-assign-section');
  const list = document.getElementById('conn-assign-list');
  const isAdm = state.currentUser && state.currentUser.role === 'admin';
  list.innerHTML = '';
  section.style.display = isAdm ? '' : 'none';
  // Session recording is an admin decision (#31); the server ignores it from anyone else.
  document.getElementById('conn-record-group').style.display = isAdm ? '' : 'none';
  document.getElementById('conn-record-sessions').checked = !!(conn && conn.record_sessions);
  if (!isAdm) return;

  try {
    const [uRes, gRes] = await Promise.all([apiFetch('api/users'), apiFetch('api/groups')]);
    if (uRes.ok) state.usersCache = await uRes.json();
    if (gRes.ok) state.groupsCache = await gRes.json();
  } catch (e) {}

  const ownerId = conn ? conn.created_by : state.currentUser.id;
  document.getElementById('conn-owner').innerHTML = state.usersCache
    .map((u) => `<option value="${escapeHtml(u.id)}" ${u.id === ownerId ? 'selected' : ''}>${escapeHtml(u.username)}${u.id === state.currentUser.id ? ' (me)' : ''}</option>`)
    .join('');

  if (conn) {
    try {
      const res = await apiFetch(`api/connections/${conn.id}/permissions`);
      if (res.ok) {
        const d = await res.json();
        d.grants.forEach((g) => addAssignmentRow(g));
      }
    } catch (e) {}
  }
}

function addAssignmentRow(grant) {
  const g = grant || { can_connect: true, can_edit: false, can_clipboard: true, can_transfer: true, can_power: false };
  const target = g.user_id ? `u:${g.user_id}` : g.group_id ? `g:${g.group_id}` : '';
  const userOpts = state.usersCache
    .map((u) => `<option value="u:${escapeHtml(u.id)}" ${target === 'u:' + u.id ? 'selected' : ''}>${escapeHtml(u.username)}</option>`)
    .join('');
  const groupOpts = state.groupsCache
    .map((x) => `<option value="g:${escapeHtml(x.id)}" ${target === 'g:' + x.id ? 'selected' : ''}>${escapeHtml(x.name)}</option>`)
    .join('');
  const row = document.createElement('div');
  row.className = 'assign-row';
  row.innerHTML = `
    <select class="form-input assign-target">
      <option value="">Choose user or group…</option>
      <optgroup label="Users">${userOpts}</optgroup>
      ${groupOpts ? `<optgroup label="Groups">${groupOpts}</optgroup>` : ''}
    </select>
    <label class="pw-check"><input type="checkbox" class="assign-connect" ${g.can_connect ? 'checked' : ''}/>Connect</label>
    <label class="pw-check"><input type="checkbox" class="assign-edit" ${g.can_edit ? 'checked' : ''}/>Edit</label>
    <label class="pw-check"><input type="checkbox" class="assign-clipboard" ${g.can_clipboard ? 'checked' : ''}/>Clipboard</label>
    <label class="pw-check"><input type="checkbox" class="assign-transfer" ${g.can_transfer ? 'checked' : ''}/>Files</label>
    <label class="pw-check" title="Start, shut down, reboot and force stop the virtual machine linked to this connection"><input type="checkbox" class="assign-power" ${g.can_power ? 'checked' : ''}/>Power</label>
    <button type="button" class="assign-remove" title="Remove">
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
    </button>`;
  document.getElementById('conn-assign-list').appendChild(row);
}

async function saveAssignments(connId) {
  const grants = [];
  for (const row of document.querySelectorAll('#conn-assign-list .assign-row')) {
    const target = row.querySelector('.assign-target').value;
    if (!target) continue;
    const [kind, targetId] = [target.slice(0, 1), target.slice(2)];
    grants.push({
      user_id: kind === 'u' ? targetId : null,
      group_id: kind === 'g' ? targetId : null,
      can_connect: row.querySelector('.assign-connect').checked,
      can_edit: row.querySelector('.assign-edit').checked,
      can_clipboard: row.querySelector('.assign-clipboard').checked,
      can_transfer: row.querySelector('.assign-transfer').checked,
      can_power: row.querySelector('.assign-power').checked,
    });
  }
  const res = await apiFetch(`api/connections/${connId}/permissions`, {
    method: 'PUT',
    body: JSON.stringify({ grants }),
  });
  if (!res.ok) {
    showToast(`Connection saved, but assignments failed: ${await readError(res, 'unknown error')}`, 'danger');
    return false;
  }
  return true;
}

// ================= Passwords =================
let minPasswordLength = 12;

async function loadPasswordPolicy() {
  try {
    const res = await fetch('api/auth/providers');
    if (!res.ok) return;
    const d = await res.json();
    if (d.min_password_length) minPasswordLength = d.min_password_length;
  } catch (e) {}
  document.querySelectorAll('.pw-min-text').forEach((el) => {
    el.textContent = `At least ${minPasswordLength} characters`;
  });
}

/** The folder Remote is served from ("/" or e.g. "/remote/"), so the login cookie
 *  stays with Remote when other apps share the same address behind a proxy. */
function cookiePath() {
  return location.pathname.replace(/[^/]*$/, '') || '/';
}

function setSessionToken(token) {
  state.jwtToken = token;
  localStorage.setItem('remote_token', token);
  localStorage.setItem('remotedog_token', token);
  document.cookie = `remote_token=${token}; path=${cookiePath()}; max-age=86400; SameSite=Lax${location.protocol === 'https:' ? '; Secure' : ''}`;
}

/** Client-side check matching the server's rules. Returns an error message or null. */
function passwordProblem(password, again, username, current) {
  if (!password) return 'Enter a password';
  if (password !== again) return 'Passwords do not match';
  if ([...password].length < minPasswordLength) return `Password must be at least ${minPasswordLength} characters`;
  if (username && password.toLowerCase() === username.toLowerCase()) return 'Password must not be the username';
  if (current && password === current) return 'New password must differ from the current one';
  return null;
}

async function changeOwnPassword(current, next) {
  try {
    const res = await apiFetch('api/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ current_password: current, new_password: next }),
    });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) return { ok: false, error: d.error || 'Could not change password' };
    if (d.token) setSessionToken(d.token);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: 'Server connection error' };
  }
}

function setupPasswordDialogs() {
  makeDraggable(document.getElementById('pw-required-box'), document.getElementById('pw-required-header'));
  makeDraggable(document.getElementById('pw-reset-box'), document.getElementById('pw-reset-header'));

  document.getElementById('pw-required-form').addEventListener('submit', (e) => {
    e.preventDefault();
    submitPasswordRequired();
  });
  document.getElementById('pw-required-save').addEventListener('click', submitPasswordRequired);
  document.getElementById('pw-required').addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Enter') {
      e.preventDefault();
      submitPasswordRequired();
    }
  });

  document.getElementById('pw-reset-save').addEventListener('click', submitPasswordReset);
  document.getElementById('pw-reset').addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Escape') closePasswordReset();
    if (e.key === 'Enter' && e.target.tagName === 'INPUT' && e.target.type === 'password') {
      e.preventDefault();
      submitPasswordReset();
    }
  });

  // Reset buttons live in the re-rendered users table.
  document.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-reset-user]');
    if (btn) openPasswordReset(btn.dataset.resetUser, btn.dataset.resetName, btn.dataset.resetEmail);
  });
}

function showPasswordRequired() {
  const overlay = document.getElementById('pw-required');
  if (!overlay || overlay.style.display === 'flex') return;
  ['pw-required-current', 'pw-required-new', 'pw-required-confirm'].forEach((id) => {
    document.getElementById(id).value = '';
  });
  document.getElementById('pw-required-error').textContent = '';
  document.getElementById('pw-required-current-group').style.display = state.loginPassword ? 'none' : '';
  document.getElementById('pw-required-box').style.transform = '';
  overlay.style.display = 'flex';
  setTimeout(() => {
    document.getElementById(state.loginPassword ? 'pw-required-new' : 'pw-required-current').focus();
  }, 0);
}

async function submitPasswordRequired() {
  const errEl = document.getElementById('pw-required-error');
  const current = state.loginPassword || document.getElementById('pw-required-current').value;
  const next = document.getElementById('pw-required-new').value;
  const again = document.getElementById('pw-required-confirm').value;
  const username = state.currentUser && state.currentUser.username;

  const problem = !current ? 'Enter your current password' : passwordProblem(next, again, username, current);
  if (problem) {
    errEl.textContent = problem;
    return;
  }
  errEl.textContent = '';
  const result = await changeOwnPassword(current, next);
  if (!result.ok) {
    errEl.textContent = result.error;
    if (/current password/i.test(result.error)) {
      state.loginPassword = null;
      document.getElementById('pw-required-current-group').style.display = '';
    }
    return;
  }
  state.loginPassword = null;
  if (state.currentUser) state.currentUser.must_change_password = false;
  document.getElementById('pw-required').style.display = 'none';
  showToast('Password changed', 'success');
  continueAfterLogin();
}

let pwResetTarget = null;

function openPasswordReset(userId, username, email) {
  pwResetTarget = { id: userId, username, email };
  const emailOpt = document.getElementById('pw-reset-email-option');
  if (emailOpt) emailOpt.style.display = state.emailReady && email ? '' : 'none';
  const emailTo = document.getElementById('pw-reset-email-to');
  if (emailTo) emailTo.textContent = email ? `(${email})` : '';
  document.getElementById('pw-reset-title').textContent = `Reset password for ${username}`;
  document.querySelector('input[name="pw-reset-mode"][value="generate"]').checked = true;
  document.getElementById('pw-reset-new').value = '';
  document.getElementById('pw-reset-confirm').value = '';
  document.getElementById('pw-reset-must-change').checked = true;
  document.getElementById('pw-reset-error').textContent = '';
  document.getElementById('pw-reset-box').style.transform = '';
  updatePasswordResetMode();
  document.getElementById('pw-reset').style.display = 'flex';
  setTimeout(() => document.getElementById('pw-reset-save').focus(), 0);
}

function updatePasswordResetMode() {
  const mode = document.querySelector('input[name="pw-reset-mode"]:checked').value;
  const set = mode === 'set';
  const email = mode === 'email';
  document.getElementById('pw-reset-fields').style.display = set ? '' : 'none';
  document.getElementById('pw-reset-must-change-row').style.display = email ? 'none' : '';
  document.getElementById('pw-reset-hint').textContent = email
    ? 'Their current password keeps working until they choose a new one with the link (valid 72 hours).'
    : "All of this user's current logins end.";
  document.getElementById('pw-reset-save').textContent = email ? 'Send link' : 'Reset password';
  if (set) setTimeout(() => document.getElementById('pw-reset-new').focus(), 0);
}

function closePasswordReset() {
  document.getElementById('pw-reset').style.display = 'none';
  document.getElementById('pw-reset-new').value = '';
  document.getElementById('pw-reset-confirm').value = '';
  pwResetTarget = null;
}

async function submitPasswordReset() {
  if (!pwResetTarget) return;
  const errEl = document.getElementById('pw-reset-error');
  if (document.querySelector('input[name="pw-reset-mode"]:checked').value === 'email') {
    const res = await apiFetch(`api/users/${pwResetTarget.id}/password-link`, { method: 'POST' });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) {
      errEl.textContent = d.error || 'Could not send the link';
      return;
    }
    closePasswordReset();
    showToast(d.message || 'Link sent', 'success');
    return;
  }
  const set = document.querySelector('input[name="pw-reset-mode"]:checked').value === 'set';
  const mustChange = document.getElementById('pw-reset-must-change').checked;
  const body = { must_change_password: mustChange };
  if (set) {
    const pw = document.getElementById('pw-reset-new').value;
    const problem = passwordProblem(pw, document.getElementById('pw-reset-confirm').value, pwResetTarget.username);
    if (problem) {
      errEl.textContent = problem;
      return;
    }
    body.password = pw;
  }
  const target = pwResetTarget;
  try {
    const res = await apiFetch(`api/users/${target.id}/reset-password`, {
      method: 'POST',
      body: JSON.stringify(body),
    });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) {
      errEl.textContent = d.error || 'Could not reset password';
      return;
    }
    closePasswordReset();
    if (d.password) {
      await uiCopyDialog(
        `New password for ${target.username}`,
        `Give this password to ${target.username}. It is shown only once.` +
          (mustChange ? ' They will be asked to choose their own at next login.' : ''),
        d.password,
      );
    } else {
      showToast(`Password for ${target.username} has been reset`, 'success');
    }
  } catch (e) {
    errEl.textContent = 'Server connection error';
  }
}

/** Make a dialog box draggable by its header (RULES 9: whole header is a drag handle). */
function makeDraggable(box, header) {
  if (!box || !header) return;
  let drag = null;
  header.addEventListener('mousedown', (e) => {
    if (e.target.closest('button')) return;
    const m = (box.style.transform.match(/-?[\d.]+/g) || [0, 0]).map(Number);
    drag = { x: e.clientX - m[0], y: e.clientY - m[1] };
    e.preventDefault();
  });
  document.addEventListener('mousemove', (e) => {
    if (drag) box.style.transform = `translate(${e.clientX - drag.x}px, ${e.clientY - drag.y}px)`;
  });
  document.addEventListener('mouseup', () => { drag = null; });
}

// ================= In-app Dialog (replaces confirm/prompt/alert) =================
let uiDialogResolve = null;
let uiDialogMode = 'confirm';
/** What the Cancel button resolves to (Esc, the X and clicking outside always give null). */
let uiDialogCancelValue = null;
let uiDialogCopyValue = '';

function setupUiDialog() {
  const overlay = document.getElementById('ui-dialog');
  if (!overlay || overlay.dataset.ready) return;
  overlay.dataset.ready = '1';
  const box = document.getElementById('ui-dialog-box');
  const header = document.getElementById('ui-dialog-header');
  const input = document.getElementById('ui-dialog-input');

  document.getElementById('ui-dialog-ok').addEventListener('click', uiDialogAccept);
  document.getElementById('ui-dialog-cancel').addEventListener('click', () => closeUiDialog(uiDialogCancelValue));
  document.getElementById('ui-dialog-x').addEventListener('click', () => closeUiDialog(null));
  overlay.addEventListener('mousedown', (e) => {
    if (e.target === overlay) closeUiDialog(null);
  });
  // Keep keys inside the dialog away from pane shortcuts and remote sessions.
  overlay.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Escape') {
      e.preventDefault();
      closeUiDialog(null);
    } else if (e.key === 'Enter' && (e.target === input || e.target === overlay || e.target === box)) {
      e.preventDefault();
      uiDialogAccept();
    }
  });

  // While open, keep focus inside the dialog (terminals and canvases try to grab it).
  document.addEventListener('focusin', (e) => {
    if (overlay.style.display !== 'none' && !overlay.contains(e.target)) {
      e.stopPropagation();
      focusUiDialog();
    }
  }, true);

  makeDraggable(box, header);
}

function openUiDialog({ title, message = '', mode = 'confirm', value = '', placeholder = '', okText = 'OK', cancelText = 'Cancel', danger = false, link = '', cancelValue = null }) {
  setupUiDialog();
  if (uiDialogResolve) closeUiDialog(null);

  return new Promise((resolve) => {
    uiDialogResolve = resolve;
    uiDialogMode = mode;
    uiDialogCancelValue = cancelValue;
    uiDialogCopyValue = value;

    const overlay = document.getElementById('ui-dialog');
    const input = document.getElementById('ui-dialog-input');
    const ok = document.getElementById('ui-dialog-ok');
    const cancel = document.getElementById('ui-dialog-cancel');

    document.getElementById('ui-dialog-title').textContent = title;
    document.getElementById('ui-dialog-message').textContent = message;
    document.getElementById('ui-dialog-box').style.transform = '';

    const hasInput = mode === 'prompt' || mode === 'copy' || mode === 'password';
    input.type = mode === 'password' ? 'password' : 'text';
    input.autocomplete = mode === 'password' ? 'current-password' : 'off';
    input.style.display = hasInput ? '' : 'none';
    input.value = hasInput ? value : '';
    input.placeholder = placeholder;
    input.readOnly = mode === 'copy';
    // A real link as well: right click > copy link address works without https.
    const linkEl = document.getElementById('ui-dialog-link');
    linkEl.style.display = link ? '' : 'none';
    linkEl.href = link || '#';

    ok.textContent = okText;
    ok.className = danger ? 'btn btn-danger' : 'btn btn-accent';
    cancel.textContent = cancelText;

    overlay.style.display = 'flex';
    setTimeout(focusUiDialog, 0);
  });
}

function focusUiDialog() {
  const input = document.getElementById('ui-dialog-input');
  if (input.style.display !== 'none') {
    input.focus();
    if (input.readOnly) input.select();
  } else {
    document.getElementById('ui-dialog-ok').focus();
  }
}

function uiDialogAccept() {
  const input = document.getElementById('ui-dialog-input');
  if (uiDialogMode === 'prompt' || uiDialogMode === 'password') {
    const value = input.value;
    input.value = '';
    closeUiDialog(value);
  } else if (uiDialogMode === 'copy') {
    // Close only once it is copied; otherwise the text stays selected for Ctrl+C.
    copyTextToClipboard(uiDialogCopyValue, input, (ok) => {
      if (ok) closeUiDialog(true);
      else input.select();
    });
  } else {
    closeUiDialog(true);
  }
}

function closeUiDialog(result) {
  const overlay = document.getElementById('ui-dialog');
  if (overlay) overlay.style.display = 'none';
  const input = document.getElementById('ui-dialog-input');
  if (input && input.type === 'password') input.value = '';
  const resolve = uiDialogResolve;
  uiDialogResolve = null;
  if (resolve) resolve(result);
}

/** In-app replacement for confirm(). Resolves to true or false. */
async function uiConfirm(message, { title = 'Confirm', okText = 'OK', danger = false } = {}) {
  return (await openUiDialog({ title, message, okText, danger })) === true;
}

/** In-app replacement for prompt(). Resolves to the text, or null when cancelled. */
async function uiPrompt(message, { title = 'Enter a value', value = '', placeholder = '', okText = 'OK' } = {}) {
  const r = await openUiDialog({ title, message, mode: 'prompt', value, placeholder, okText });
  return typeof r === 'string' ? r : null;
}

/** Masked password entry. Resolves to the password, or null when cancelled. */
async function uiPassword(message, { title = 'Password', okText = 'OK' } = {}) {
  const r = await openUiDialog({ title, message, mode: 'password', placeholder: 'Password', okText });
  return typeof r === 'string' ? r : null;
}

/** Shows a value in a read-only field with a Copy button (and as a real link when given). */
function uiCopyDialog(title, message, value, link = '') {
  return openUiDialog({ title, message, mode: 'copy', value, okText: 'Copy', cancelText: 'Close', link });
}

/** Copy text; onResult(true/false) tells whether it worked. */
function copyTextToClipboard(text, fallbackInput, onResult) {
  const done = (ok) => {
    if (ok) showToast('Copied to clipboard', 'success');
    else showToast('Copy failed: select the text and press Ctrl+C', 'warning');
    if (onResult) onResult(ok);
  };
  if (navigator.clipboard && window.isSecureContext) {
    navigator.clipboard.writeText(text).then(() => done(true)).catch(() => done(legacyCopy(text, fallbackInput)));
  } else {
    done(legacyCopy(text, fallbackInput));
  }
}

/** Copy through a selected text field (works without https in most browsers). */
function legacyCopy(text, input) {
  let temp = null;
  try {
    let field = input;
    if (!field || field.value !== text) {
      temp = document.createElement('textarea');
      temp.value = text;
      temp.setAttribute('readonly', '');
      temp.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:1px;opacity:0;';
      document.body.appendChild(temp);
      field = temp;
    }
    field.focus();
    field.select();
    field.setSelectionRange(0, text.length);
    return document.execCommand('copy');
  } catch (e) {
    return false;
  } finally {
    if (temp) temp.remove();
    if (input) input.select();
  }
}

function formatBytes(bytes, decimals = 2) {
  if (!+bytes) return '0 Bytes';
  const k = 1024;
  const dm = decimals < 0 ? 0 : decimals;
  const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(dm))} ${sizes[i]}`;
}

function escapeHtml(str) {
  if (!str) return '';
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// ================= Pane Appearance (Brum-style: name, two-tone border, width, ring, glow) =================
// Same presets as Brum. "default" follows the theme's border/accent colours.
const PANE_COLOR_PRESETS = {
  default: { name: 'Default', c1: null, c2: null },
  amber: { name: 'Amber Gold', c1: '#f59e0b', c2: '#f97316' },
  emerald: { name: 'Emerald Cyan', c1: '#10b981', c2: '#06b6d4' },
  sky: { name: 'Sky Indigo', c1: '#38bdf8', c2: '#818cf8' },
  purple: { name: 'Purple Rose', c1: '#c084fc', c2: '#f43f5e' },
  rose: { name: 'Rose Coral', c1: '#f43f5e', c2: '#fb923c' },
  indigo: { name: 'Indigo Violet', c1: '#6366f1', c2: '#a855f7' },
  teal: { name: 'Teal Mint', c1: '#14b8a6', c2: '#10b981' },
  orange: { name: 'Orange Amber', c1: '#f97316', c2: '#eab308' },
};
const PANE_ANGLES = ['45deg', '90deg', '135deg', '180deg', '270deg', '0deg'];
const PANE_KEYS = {
  colors: 'rd_pane_colors',
  names: 'rd_pane_names',
  widths: 'rd_pane_border_widths',
  width: 'rd_border_width',
  ring: 'rd_ring_style',
  glow: 'rd_pane_glow',
  angle: 'rd_border_angle',
};

function readJson(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) || fallback; } catch (e) { return fallback; }
}
function getPaneColors() { return readJson(PANE_KEYS.colors, {}); }
function getPaneNames() { return readJson(PANE_KEYS.names, {}); }
function getPaneBorderWidths() { return readJson(PANE_KEYS.widths, {}); }

/** A pane's colour choice as {c1, c2}: preset id, "custom:#a,#b", or an older single "#hex". */
function paneColorPair(value) {
  if (!value || value === 'default') return { id: 'default', c1: null, c2: null };
  if (PANE_COLOR_PRESETS[value]) return { id: value, ...PANE_COLOR_PRESETS[value] };
  if (value.startsWith('custom:')) {
    const [c1, c2] = value.slice(7).split(',');
    return { id: 'custom', c1, c2: c2 || c1 };
  }
  if (/^#[0-9a-f]{3,6}$/i.test(value)) return { id: 'custom', c1: value, c2: value };
  return { id: 'default', c1: null, c2: null };
}

function rgbaOf(hex, alpha) {
  const rgb = hexToRgb(hex);
  return rgb ? `rgba(${rgb.join(',')}, ${alpha})` : hex;
}

/** Save pane appearance locally and (debounced) on the server, so it follows the user. */
let panePrefsTimer = null;
function savePanePrefs() {
  clearTimeout(panePrefsTimer);
  panePrefsTimer = setTimeout(() => {
    if (!state.jwtToken) return;
    const panes = {
      colors: getPaneColors(),
      names: getPaneNames(),
      widths: getPaneBorderWidths(),
      width: localStorage.getItem(PANE_KEYS.width) || '1px',
      ring: localStorage.getItem(PANE_KEYS.ring) || 'subtle',
      glow: localStorage.getItem(PANE_KEYS.glow) || 'subtle',
      angle: localStorage.getItem(PANE_KEYS.angle) || '45deg',
    };
    apiFetch('api/me/preferences', { method: 'PUT', body: JSON.stringify({ panes }) }).catch(() => {});
  }, 400);
}

/** Apply pane appearance saved on the server (called after login). */
function applyServerPanePrefs(p) {
  if (!p || typeof p !== 'object') return;
  if (p.colors) localStorage.setItem(PANE_KEYS.colors, JSON.stringify(p.colors));
  if (p.names) localStorage.setItem(PANE_KEYS.names, JSON.stringify(p.names));
  if (p.widths) localStorage.setItem(PANE_KEYS.widths, JSON.stringify(p.widths));
  for (const k of ['width', 'ring', 'glow', 'angle']) {
    if (typeof p[k] === 'string') localStorage.setItem(PANE_KEYS[k], p[k]);
  }
  initPaneStyles();
}

function setPaneColorPref(paneIndex, value) {
  const colors = getPaneColors();
  if (!value || value === 'default') delete colors[paneIndex];
  else colors[paneIndex] = value;
  localStorage.setItem(PANE_KEYS.colors, JSON.stringify(colors));
  applyPaneStyle(paneIndex);
  savePanePrefs();
}

function applyPaneRenameFromInput(paneIndex) {
  const input = document.getElementById(`pane-setting-name-input-${paneIndex}`);
  if (!input) return;
  const name = input.value.trim().slice(0, 40);
  const names = getPaneNames();
  if (name && name !== String(paneIndex)) names[paneIndex] = name;
  else delete names[paneIndex];
  localStorage.setItem(PANE_KEYS.names, JSON.stringify(names));
  applyPaneStyle(paneIndex);
  savePanePrefs();
  showToast(`Pane ${paneIndex} renamed`, 'success');
}

function resetPaneName(paneIndex) {
  const names = getPaneNames();
  delete names[paneIndex];
  localStorage.setItem(PANE_KEYS.names, JSON.stringify(names));
  applyPaneStyle(paneIndex);
  savePanePrefs();
}

function cyclePaneColor(paneIndex) {
  const keys = Object.keys(PANE_COLOR_PRESETS);
  const cur = paneColorPair(getPaneColors()[paneIndex]).id;
  const next = keys[(Math.max(0, keys.indexOf(cur)) + 1) % keys.length];
  setPaneColorPref(paneIndex, next);
}

/** Border width (per pane when paneIndex is given), ring style, glow and fade direction. */
function applyBorderSettings(borderWidth, ringStyle, paneIndex, glow, angle) {
  if (borderWidth) {
    if (paneIndex) {
      const bws = getPaneBorderWidths();
      bws[paneIndex] = borderWidth;
      localStorage.setItem(PANE_KEYS.widths, JSON.stringify(bws));
    } else {
      localStorage.setItem(PANE_KEYS.width, borderWidth);
    }
  }
  if (ringStyle) localStorage.setItem(PANE_KEYS.ring, ringStyle);
  if (glow) localStorage.setItem(PANE_KEYS.glow, glow);
  if (angle) localStorage.setItem(PANE_KEYS.angle, angle);
  initPaneStyles();
  savePanePrefs();
}

function applyPaneStyle(paneIndex) {
  const paneEl = document.getElementById(`pane-${paneIndex}`);
  if (!paneEl) return;
  const pair = paneColorPair(getPaneColors()[paneIndex]);
  const bw = getPaneBorderWidths()[paneIndex] || localStorage.getItem(PANE_KEYS.width) || '1px';
  const name = getPaneNames()[paneIndex] || String(paneIndex);

  const props = ['--pane-c1', '--pane-c2', '--pane-active-c1', '--pane-active-c2', '--pane-glow', '--pane-custom-border', '--pane-custom-color'];
  if (pair.c1) {
    paneEl.style.setProperty('--pane-c1', rgbaOf(pair.c1, 0.45));
    paneEl.style.setProperty('--pane-c2', rgbaOf(pair.c2, 0.45));
    paneEl.style.setProperty('--pane-active-c1', pair.c1);
    paneEl.style.setProperty('--pane-active-c2', pair.c2);
    paneEl.style.setProperty('--pane-glow', rgbaOf(pair.c1, 0.35));
    paneEl.style.setProperty('--pane-custom-border', rgbaOf(pair.c1, 0.55));
    paneEl.style.setProperty('--pane-custom-color', pair.c1);
  } else {
    props.forEach((p) => paneEl.style.removeProperty(p));
  }
  paneEl.classList.toggle('pane-colored', !!pair.c1);

  paneEl.style.borderWidth = bw;
  paneEl.classList.toggle('borderless-pane', bw === '0px');
  paneEl.style.borderRadius = bw === '0px' ? '0px' : '';

  const dot = document.getElementById(`pane-dot-${paneIndex}`);
  if (dot) dot.style.background = pair.c1 ? `linear-gradient(135deg, ${pair.c1}, ${pair.c2})` : 'var(--woofson-accent)';
  const label = document.getElementById(`pane-label-${paneIndex}`);
  if (label) label.textContent = name;
}

function initPaneStyles() {
  const root = document.documentElement;
  root.style.setProperty('--pane-border-width', localStorage.getItem(PANE_KEYS.width) || '1px');
  root.style.setProperty('--pane-border-angle', localStorage.getItem(PANE_KEYS.angle) || '45deg');
  const ring = localStorage.getItem(PANE_KEYS.ring) || 'subtle';
  root.style.setProperty('--pane-active-ring-width', { none: '0px', bold: '2.5px', glow: '1.5px' }[ring] || '1px');
  root.dataset.paneGlow = localStorage.getItem(PANE_KEYS.glow) || 'subtle';
  for (let i = 1; i <= 4; i++) applyPaneStyle(i);
}

function applyPaneCustomTwoTone(paneIndex) {
  const c1 = document.getElementById(`pane-custom-t1-${paneIndex}`).value.trim();
  const c2 = document.getElementById(`pane-custom-t2-${paneIndex}`).value.trim();
  const ok = (c) => /^#[0-9a-f]{6}$/i.test(c);
  if (!ok(c1) || !ok(c2)) {
    showToast('Use colours like #f59e0b', 'warning');
    return;
  }
  setPaneColorPref(paneIndex, `custom:${c1},${c2}`);
  openPaneSettingsMenu(null, paneIndex);
}

function updatePaneGradientPreview(paneIndex) {
  const c1 = document.getElementById(`pane-custom-t1-${paneIndex}`).value;
  const c2 = document.getElementById(`pane-custom-t2-${paneIndex}`).value;
  const angle = localStorage.getItem(PANE_KEYS.angle) || '45deg';
  const prev = document.getElementById(`pane-gradient-preview-${paneIndex}`);
  if (prev) prev.style.background = `linear-gradient(${angle}, ${c1}, ${c2})`;
}

/** Keep the pane settings popup on screen; scroll its body only if the window is too short. */
function fitPaneSettingsPopup(popup) {
  if (!popup.isConnected) return;
  const body = popup.querySelector('.pane-settings-body');
  const margin = 10;
  const top = parseFloat(popup.style.top) || margin;
  const fullHeight = popup.getBoundingClientRect().height;
  // Move it up if it would run past the bottom, but never above the top margin
  const newTop = Math.max(margin, Math.min(top, window.innerHeight - fullHeight - margin));
  popup.style.top = `${newTop}px`;
  if (body) {
    const head = popup.getBoundingClientRect().height - body.getBoundingClientRect().height;
    body.style.maxHeight = `${Math.max(120, window.innerHeight - newTop - margin - head)}px`;
  }
}

function openPaneSettingsMenu(e, paneIndex) {
  if (e) {
    e.preventDefault();
    e.stopPropagation();
  }
  document.getElementById('pane-settings-popup')?.remove();

  const pair = paneColorPair(getPaneColors()[paneIndex]);
  const name = getPaneNames()[paneIndex] || String(paneIndex);
  const width = getPaneBorderWidths()[paneIndex] || localStorage.getItem(PANE_KEYS.width) || '1px';
  const ring = localStorage.getItem(PANE_KEYS.ring) || 'subtle';
  const glow = localStorage.getItem(PANE_KEYS.glow) || 'subtle';
  const angle = localStorage.getItem(PANE_KEYS.angle) || '45deg';
  const c1 = pair.c1 || '#f59e0b';
  const c2 = pair.c2 || '#f97316';
  const chip = (active, attrs, content, left) =>
    `<button type="button" class="pane-chip ${left ? 'left' : ''} ${active ? 'active' : ''}" ${attrs}>${content}</button>`;

  const popup = document.createElement('div');
  popup.id = 'pane-settings-popup';
  popup.className = 'pane-settings-dropdown';
  popup.innerHTML = `
    <div class="pane-settings-head">
      <span>Pane ${paneIndex} appearance</span>
      <button type="button" class="ui-dialog-close" data-ps="close" title="Close" style="width:26px;height:26px;">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
      </button>
    </div>
    <div class="pane-settings-body">
      <div class="pane-settings-section">
        <div class="pane-settings-label"><span>Pane name / label</span></div>
        <div class="pane-settings-row">
          <input type="text" class="pane-settings-input" id="pane-setting-name-input-${paneIndex}" value="${escapeHtml(name)}" placeholder="${paneIndex}" maxlength="40">
          <button type="button" class="btn btn-sm btn-accent" data-ps="rename">Save</button>
          <button type="button" class="btn btn-sm btn-secondary" data-ps="reset-name" title="Back to ${paneIndex}">Reset</button>
        </div>
      </div>

      <div class="pane-settings-section">
        <div class="pane-settings-label"><span>Two-tone colour presets</span><span class="link" data-ps="cycle">Cycle ↻</span></div>
        <div class="pane-settings-grid" style="grid-template-columns: repeat(3, 1fr);">
          ${Object.entries(PANE_COLOR_PRESETS).map(([id, p]) => chip(pair.id === id, `data-ps="preset" data-value="${id}" title="${p.name}"`,
            `<span class="pane-chip-dot" style="background:${p.c1 ? `linear-gradient(135deg, ${p.c1}, ${p.c2})` : 'var(--woofson-accent)'}"></span><span style="overflow:hidden;text-overflow:ellipsis;">${p.name}</span>`, true)).join('')}
        </div>
        <div class="pane-custom-box">
          <div class="pane-settings-label"><span>Custom border style</span><span style="text-transform:none;font-weight:500;">Colour 1 → Colour 2</span></div>
          <div class="pane-settings-row" style="margin-bottom:6px;">
            <div class="pane-color-field">
              <input type="color" id="pane-custom-c1-${paneIndex}" value="${c1}" data-ps-color="1">
              <input type="text" id="pane-custom-t1-${paneIndex}" value="${c1}" maxlength="7" data-ps-text="1">
            </div>
            <div class="pane-color-field">
              <input type="color" id="pane-custom-c2-${paneIndex}" value="${c2}" data-ps-color="2">
              <input type="text" id="pane-custom-t2-${paneIndex}" value="${c2}" maxlength="7" data-ps-text="2">
            </div>
          </div>
          <div class="pane-settings-row">
            <div class="pane-gradient-preview" id="pane-gradient-preview-${paneIndex}" style="background: linear-gradient(${angle}, ${c1}, ${c2});"></div>
            <button type="button" class="btn btn-sm btn-accent" data-ps="custom">Apply</button>
          </div>
        </div>
      </div>

      <div class="pane-settings-section">
        <div class="pane-settings-label"><span>Colour fade direction</span><span style="text-transform:none;font-weight:500;">all panes</span></div>
        <div class="pane-settings-grid" style="grid-template-columns: repeat(6, 1fr);">
          ${PANE_ANGLES.map((a) => chip(angle === a, `data-ps="angle" data-value="${a}"`, a.replace('deg', '°'))).join('')}
        </div>
      </div>

      <div class="pane-settings-section">
        <div class="pane-settings-label"><span>Border width (pane ${paneIndex})</span></div>
        <div class="pane-settings-grid" style="grid-template-columns: repeat(5, 1fr);">
          ${['0px', '1px', '2px', '3px', '4px'].map((w) => chip(width === w, `data-ps="width" data-value="${w}"`, w === '0px' ? 'None' : w)).join('')}
        </div>
      </div>

      <div class="pane-settings-section">
        <div class="pane-settings-label"><span>Active pane ring</span><span style="text-transform:none;font-weight:500;">all panes</span></div>
        <div class="pane-settings-grid" style="grid-template-columns: repeat(4, 1fr);">
          ${[['subtle', 'Subtle'], ['bold', 'Bold'], ['glow', 'Thin'], ['none', 'None']].map(([k, n]) => chip(ring === k, `data-ps="ring" data-value="${k}"`, n)).join('')}
        </div>
        <div class="pane-settings-label" style="margin-top:8px;"><span>Active pane glow</span></div>
        <div class="pane-settings-grid" style="grid-template-columns: repeat(3, 1fr);">
          ${[['off', 'Off'], ['subtle', 'Subtle'], ['strong', 'Strong']].map(([k, n]) => chip(glow === k, `data-ps="glow" data-value="${k}"`, n)).join('')}
        </div>
      </div>
    </div>`;

  document.body.appendChild(popup);

  popup.addEventListener('click', (ev) => {
    ev.stopPropagation();
    const el = ev.target.closest('[data-ps]');
    if (!el) return;
    const v = el.dataset.value;
    switch (el.dataset.ps) {
      case 'close': popup.remove(); return;
      case 'rename': applyPaneRenameFromInput(paneIndex); return;
      case 'reset-name': resetPaneName(paneIndex); break;
      case 'cycle': cyclePaneColor(paneIndex); break;
      case 'preset': setPaneColorPref(paneIndex, v); break;
      case 'custom': applyPaneCustomTwoTone(paneIndex); return;
      case 'angle': applyBorderSettings(null, null, null, null, v); break;
      case 'width': applyBorderSettings(v, null, paneIndex); break;
      case 'ring': applyBorderSettings(null, v); break;
      case 'glow': applyBorderSettings(null, null, null, v); break;
      default: return;
    }
    openPaneSettingsMenu(null, paneIndex);
  });
  popup.addEventListener('input', (ev) => {
    const t = ev.target;
    if (t.dataset.psColor) {
      document.getElementById(`pane-custom-t${t.dataset.psColor}-${paneIndex}`).value = t.value;
      updatePaneGradientPreview(paneIndex);
    } else if (t.dataset.psText && /^#[0-9a-f]{6}$/i.test(t.value)) {
      document.getElementById(`pane-custom-c${t.dataset.psText}-${paneIndex}`).value = t.value;
      updatePaneGradientPreview(paneIndex);
    }
  });
  popup.addEventListener('keydown', (ev) => {
    ev.stopPropagation();
    if (ev.key === 'Escape') popup.remove();
    if (ev.key === 'Enter' && ev.target.id === `pane-setting-name-input-${paneIndex}`) applyPaneRenameFromInput(paneIndex);
  });

  const btn = document.getElementById(`pane-badge-btn-${paneIndex}`);
  popup.style.position = 'fixed';
  if (btn) {
    const rect = btn.getBoundingClientRect();
    popup.style.top = `${Math.min(rect.bottom + 4, window.innerHeight - 80)}px`;
    popup.style.left = `${Math.min(window.innerWidth - 310, Math.max(10, rect.left))}px`;
  }
  fitPaneSettingsPopup(popup);
  const closeHandler = (evt) => {
    if (!popup.isConnected) {
      document.removeEventListener('click', closeHandler);
      return;
    }
    if (!popup.contains(evt.target) && (!btn || !btn.contains(evt.target))) {
      popup.remove();
      document.removeEventListener('click', closeHandler);
    }
  };
  setTimeout(() => document.addEventListener('click', closeHandler), 10);
}

// ================= Keyboard Layout & Locale Management =================
// Only RDP uses a layout (#6): Remote sends key positions and Windows turns them into
// letters with the layout it was told at connect. VNC, SSH and terminals receive the
// characters your own keyboard typed, so they always follow it.

/** Guess the user's keyboard from the browser language; US English when unknown. */
function resolveAutoKbdLayout() {
  const map = { nb: 'no', nn: 'no', no: 'no', sv: 'sv', da: 'da', fi: 'fi', de: 'de', fr: 'fr', es: 'es', it: 'it' };
  for (const lang of (navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || ''])) {
    const [base, region] = String(lang).toLowerCase().split('-');
    if (base === 'en') return region === 'gb' || region === 'ie' ? 'en_gb' : 'en_us';
    if (map[base]) return map[base];
  }
  return 'en_us';
}

/** The layout chosen for a pane: its own choice for this connection, else the connection's, else Auto. */
function getPaneKbdLayout(paneIndex) {
  const pane = state.panes[paneIndex];
  if (pane && pane.conn && pane.kbdOverride && pane.kbdOverride.connId === pane.conn.id) return pane.kbdOverride.layout;
  if (pane && pane.conn && pane.conn.settings_json) {
    try {
      const s = JSON.parse(pane.conn.settings_json);
      if (s.keyboard_layout) return s.keyboard_layout;
    } catch (e) {}
  }
  return 'auto';
}

/** The real layout sent to Windows ("auto" resolved). */
function effectivePaneKbdLayout(paneIndex) {
  const id = getPaneKbdLayout(paneIndex);
  return id === 'auto' || !KEYBOARD_LAYOUTS.some(l => l.id === id) ? resolveAutoKbdLayout() : id;
}

/** Windows only reads the layout when a session starts, so a change reconnects the pane. */
function setPaneKbdLayout(paneIndex, layoutId) {
  paneIndex = paneKey(paneIndex);
  const pane = state.panes[paneIndex];
  if (!pane || !pane.conn) return;
  const before = effectivePaneKbdLayout(paneIndex);
  pane.kbdOverride = { connId: pane.conn.id, layout: layoutId };
  updatePaneKbdBadge(paneIndex);
  const layout = KEYBOARD_LAYOUTS.find(l => l.id === layoutId);
  if (effectivePaneKbdLayout(paneIndex) === before || pane.conn.protocol !== 'rdp') {
    showToast(`Keyboard layout set to ${layout ? layout.name : layoutId.toUpperCase()}`);
    return;
  }
  showToast(`Reconnecting with the ${layout ? layout.name : layoutId.toUpperCase()} keyboard layout…`);
  connectToTarget(pane.conn.id, { session: pane });
}

function updatePaneKbdBadge(paneIndex) {
  const pane = state.panes[paneIndex];
  const btnEl = document.getElementById(`pane-${paneIndex}-kbd-btn`);
  const labelEl = document.getElementById(`pane-${paneIndex}-kbd-label`);
  const isRdp = !!(pane && pane.conn && pane.conn.protocol === 'rdp');
  if (btnEl) btnEl.style.display = isRdp ? '' : 'none';
  if (!isRdp) return;
  const chosen = getPaneKbdLayout(paneIndex);
  const real = KEYBOARD_LAYOUTS.find(l => l.id === effectivePaneKbdLayout(paneIndex)) || KEYBOARD_LAYOUTS[0];
  if (labelEl) labelEl.textContent = chosen === 'auto' ? `🌐 ${real.label}` : `${real.flag} ${real.label}`;
  if (btnEl) {
    btnEl.title = chosen === 'auto'
      ? `Keyboard layout: Auto (${real.name}, from your browser language). Click to change`
      : `Keyboard layout: ${real.name}. Click to change`;
  }
}

function initAllPaneKbdBadges() {
  for (let i = 1; i <= 4; i++) {
    updatePaneKbdBadge(i);
  }
}

function openPaneKbdMenu(e, paneIndex) {
  if (e) {
    e.preventDefault();
    e.stopPropagation();
  }
  document.getElementById('pane-kbd-dropdown')?.remove();

  const currentLayout = getPaneKbdLayout(paneIndex);

  const popup = document.createElement('div');
  popup.id = 'pane-kbd-dropdown';
  popup.className = 'pane-settings-dropdown';

  popup.innerHTML = `
    <div style="padding: 8px 12px; font-weight: 700; font-size: 11px; color: var(--woofson-accent); background: var(--woofson-bg-void); border-bottom: 1px solid var(--woofson-border); display: flex; justify-content: space-between; align-items: center;">
      <span style="display: flex; align-items: center; gap: 6px;">
        ⌨️ Keyboard Layout (${isFloatKey(paneIndex) ? 'window' : `Pane ${paneIndex}`})
      </span>
      <span style="font-size: 11px; color: var(--woofson-text-dim); cursor: pointer;" onclick="document.getElementById('pane-kbd-dropdown')?.remove();">✕</span>
    </div>
    <div style="padding: 6px; display: flex; flex-direction: column; gap: 4px; max-height: 320px; overflow-y: auto;">
      ${KEYBOARD_LAYOUTS.map(l => {
        const isSelected = currentLayout === l.id;
        return `
          <button type="button" class="btn btn-sm ${isSelected ? 'active' : ''}" 
                  style="display: flex; align-items: center; gap: 8px; padding: 6px 8px; font-size: 11px; width: 100%; text-align: left; justify-content: flex-start;"
                  onclick="setPaneKbdLayout('${paneIndex}', '${l.id}'); document.getElementById('pane-kbd-dropdown')?.remove();">
            <span style="font-size: 14px;">${l.flag}</span>
            <span style="flex: 1; ${isSelected ? 'font-weight: 700; color: var(--woofson-accent);' : ''}">${l.name}</span>
            <span style="font-family: var(--font-mono); font-size: 10px; color: var(--woofson-text-dim);">${l.label}</span>
          </button>
        `;
      }).join('')}
    </div>
  `;

  document.body.appendChild(popup);

  const btn = document.getElementById(`pane-${paneIndex}-kbd-btn`);
  if (btn) {
    const rect = btn.getBoundingClientRect();
    popup.style.position = 'fixed';
    popup.style.top = `${rect.bottom + 4}px`;
    popup.style.left = `${Math.min(window.innerWidth - 220, Math.max(10, rect.left - 80))}px`;
    popup.style.width = '220px';
    popup.style.zIndex = '1000';
  }

  const closeHandler = (evt) => {
    if (!popup.contains(evt.target) && (!btn || !btn.contains(evt.target))) {
      popup.remove();
      document.removeEventListener('click', closeHandler);
    }
  };
  setTimeout(() => document.addEventListener('click', closeHandler), 10);
}

// ================= Two-factor authentication & session policy (#26) =================

/** Load the session policy and 2FA state for the signed-in user, then watch for idleness. */
async function refreshSessionInfo() {
  try {
    const res = await apiFetch('api/auth/me');
    if (!res.ok) return;
    const me = await res.json();
    state.currentUser = Object.assign(state.currentUser || {}, me);
    state.sessionPolicy = me.session_policy || null;
    startIdleWatch();
  } catch (e) {}
}

// ---- Idle watch: report activity to the server, lock or sign out when idle ----
const idleWatch = { lastInput: Date.now(), lastBeat: 0, timer: null, bound: false };
const ACTIVITY_BEAT_MS = 60 * 1000;

function isLockShown() {
  const el = document.getElementById('session-lock-screen');
  return !!el && el.style.display === 'flex';
}

/** Called on typing, clicking and similar. `force` sends the heartbeat now. */
function noteActivity(force = false) {
  if (isLockShown() && !force) return;
  idleWatch.lastInput = Date.now();
  if (!state.jwtToken) return;
  if (force || idleWatch.lastInput - idleWatch.lastBeat > ACTIVITY_BEAT_MS) {
    idleWatch.lastBeat = idleWatch.lastInput;
    apiFetch('api/auth/activity', { method: 'POST' }).catch(() => {});
  }
}

function startIdleWatch() {
  if (!idleWatch.bound) {
    idleWatch.bound = true;
    let lastMove = 0;
    const onInput = () => noteActivity();
    // Capture phase: also sees keys typed into terminals and remote desktops.
    ['keydown', 'mousedown', 'wheel', 'touchstart'].forEach((t) => window.addEventListener(t, onInput, { capture: true, passive: true }));
    window.addEventListener('mousemove', () => {
      const now = Date.now();
      if (now - lastMove > 5000) { lastMove = now; noteActivity(); }
    }, { capture: true, passive: true });
  }
  idleWatch.lastInput = Date.now();
  clearInterval(idleWatch.timer);
  idleWatch.timer = setInterval(checkIdle, 10 * 1000);
}

// ---- Login watch: notice an ended or locked login even when the page is left alone ----
const loginWatch = { timer: null, last: 0, bound: false };
const LOGIN_CHECK_MS = 60 * 1000;

/** Ask the server whether this login is still valid. Does not count as activity. */
async function checkLoginStillValid(force = false) {
  if (!state.jwtToken || !state.currentUser) return;
  const now = Date.now();
  if (!force && now - loginWatch.last < 5000) return;
  loginWatch.last = now;
  try {
    // An ended login answers with session_expired, which apiFetch turns into the login screen.
    const res = await apiFetch('api/auth/me');
    if (!res.ok) return;
    const me = await res.json();
    if (me.locked && !isLockShown()) lockSession(true);
  } catch (e) {
    // Server unreachable: keep the page; the next check tries again.
  }
}

function startLoginWatch() {
  if (!loginWatch.bound) {
    loginWatch.bound = true;
    const soon = () => { if (document.visibilityState === 'visible') checkLoginStillValid(); };
    document.addEventListener('visibilitychange', soon);
    window.addEventListener('focus', soon);
    window.addEventListener('online', soon);
    window.addEventListener('pageshow', (e) => { if (e.persisted) checkLoginStillValid(true); });
  }
  loginWatch.last = Date.now();
  clearInterval(loginWatch.timer);
  loginWatch.timer = setInterval(() => checkLoginStillValid(true), LOGIN_CHECK_MS);
}

function stopIdleWatch() {
  clearInterval(idleWatch.timer);
  idleWatch.timer = null;
}

function checkIdle() {
  const p = state.sessionPolicy;
  if (!p || !p.idle_minutes || !state.jwtToken || isLockShown()) return;
  if (Date.now() - idleWatch.lastInput < p.idle_minutes * 60 * 1000) return;
  if (p.idle_action === 'logout') {
    sessionStorage.setItem('remote_logout_reason', 'You were signed out after a period of inactivity.');
    logout();
  } else {
    lockSession();
  }
}

// ---- Setup dialog ----
const tfSetup = { forced: false, codes: [], secret: '' };

async function openTwoFactorSetup(forced = false) {
  const overlay = document.getElementById('tf-setup');
  if (!overlay) return;
  if (overlay.style.display === 'flex' && tfSetup.forced === forced) return;
  tfSetup.forced = forced;
  tfSetup.codes = [];
  document.getElementById('tf-setup-error').textContent = '';
  document.getElementById('tf-step-scan').style.display = '';
  document.getElementById('tf-step-codes').style.display = 'none';
  document.getElementById('tf-setup-code').value = '';
  document.getElementById('tf-qr').innerHTML = '<span class="text-muted text-sm">Loading…</span>';
  document.getElementById('tf-secret').textContent = '';
  document.getElementById('tf-setup-intro').textContent = forced
    ? 'Your administrator requires two-factor authentication for your account. Scan this code with your authenticator app.'
    : 'Scan this code with your authenticator app.';
  document.getElementById('tf-setup-title').textContent = 'Set up two-factor authentication';
  document.getElementById('tf-setup-x').style.display = forced ? 'none' : '';
  const cancelBtn = document.getElementById('tf-setup-cancel');
  cancelBtn.textContent = forced ? 'Log out' : 'Cancel';
  cancelBtn.style.display = '';
  const ok = document.getElementById('tf-setup-ok');
  ok.textContent = 'Turn on';
  ok.disabled = false;
  document.getElementById('tf-setup-box').style.transform = '';
  overlay.style.display = 'flex';

  try {
    const res = await apiFetch('api/me/2fa/setup', { method: 'POST' });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) {
      document.getElementById('tf-qr').innerHTML = '';
      document.getElementById('tf-setup-error').textContent = d.error || 'Could not start the setup';
      return;
    }
    tfSetup.secret = d.secret;
    // The QR code is an SVG made by the Remote server (no outside service sees the secret).
    document.getElementById('tf-qr').innerHTML = d.qr_svg || '';
    document.getElementById('tf-secret').textContent = d.secret.replace(/(.{4})/g, '$1 ').trim();
    setTimeout(() => document.getElementById('tf-setup-code').focus(), 30);
  } catch (e) {
    document.getElementById('tf-setup-error').textContent = 'Server connection error';
  }
}

function closeTwoFactorSetup() {
  if (tfSetup.forced && !tfSetup.codes.length) {
    logout();
    return;
  }
  document.getElementById('tf-setup').style.display = 'none';
  if (tfSetup.codes.length) finishTwoFactorSetup();
}

async function submitTwoFactorSetup() {
  const errEl = document.getElementById('tf-setup-error');
  // Second step: the user confirms they saved the recovery codes.
  if (tfSetup.codes.length) {
    if (!document.getElementById('tf-codes-saved').checked) {
      errEl.textContent = 'Tick the box once you have saved your recovery codes';
      return;
    }
    document.getElementById('tf-setup').style.display = 'none';
    finishTwoFactorSetup();
    return;
  }
  const code = document.getElementById('tf-setup-code').value.replace(/\s/g, '');
  if (!/^\d{6}$/.test(code)) {
    errEl.textContent = 'Enter the 6-digit code from the app';
    return;
  }
  errEl.textContent = '';
  try {
    const res = await apiFetch('api/me/2fa/enable', { method: 'POST', body: JSON.stringify({ code }) });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) {
      errEl.textContent = d.error || 'That code is not valid';
      document.getElementById('tf-setup-code').select();
      return;
    }
    tfSetup.codes = d.recovery_codes || [];
    document.getElementById('tf-codes-intro').textContent = 'Two-factor authentication is on. Save these recovery codes somewhere safe, such as your password manager. Each code signs you in once if you lose your phone. They are shown only now.';
    document.getElementById('tf-codes').innerHTML = tfSetup.codes.map((c) => `<code>${escapeHtml(c)}</code>`).join('');
    document.getElementById('tf-codes-saved').checked = false;
    document.getElementById('tf-step-scan').style.display = 'none';
    document.getElementById('tf-step-codes').style.display = '';
    document.getElementById('tf-setup-x').style.display = 'none';
    document.getElementById('tf-setup-cancel').style.display = 'none';
    document.getElementById('tf-setup-ok').textContent = 'Done';
    if (state.currentUser) state.currentUser.two_factor_enabled = true;
  } catch (e) {
    errEl.textContent = 'Server connection error';
  }
}

function finishTwoFactorSetup() {
  document.getElementById('tf-setup-cancel').style.display = '';
  const wasForced = tfSetup.forced;
  tfSetup.codes = [];
  tfSetup.forced = false;
  showToast('Two-factor authentication is on', 'success');
  if (wasForced) {
    if (state.currentUser) state.currentUser.two_factor_setup_required = false;
    onAuthenticated();
  } else {
    loadSecurityPage();
  }
}

function copyTwoFactorSecret() {
  copyTextToClipboard(tfSetup.secret);
}

function recoveryCodesText() {
  const user = state.currentUser ? state.currentUser.username : '';
  return `Remote recovery codes for ${user} (${window.location.host})\n`
    + `Each code works once. Created ${new Date().toLocaleString()}.\n\n${tfSetup.codes.join('\n')}\n`;
}

function copyRecoveryCodes() {
  copyTextToClipboard(recoveryCodesText());
}

function downloadRecoveryCodes() {
  const blob = new Blob([recoveryCodesText()], { type: 'text/plain' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `remote-recovery-codes-${state.currentUser ? state.currentUser.username : 'user'}.txt`;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}

/** Show recovery codes in the setup dialog's second step (after renewing them). */
function showRecoveryCodes(codes) {
  tfSetup.forced = false;
  tfSetup.codes = codes;
  document.getElementById('tf-setup-title').textContent = 'New recovery codes';
  document.getElementById('tf-codes-intro').textContent = 'Your old recovery codes no longer work. Save these new ones somewhere safe, such as your password manager. Each code signs you in once if you lose your phone. They are shown only now.';
  document.getElementById('tf-step-scan').style.display = 'none';
  document.getElementById('tf-step-codes').style.display = '';
  document.getElementById('tf-codes').innerHTML = codes.map((c) => `<code>${escapeHtml(c)}</code>`).join('');
  document.getElementById('tf-codes-saved').checked = false;
  document.getElementById('tf-setup-error').textContent = '';
  document.getElementById('tf-setup-x').style.display = 'none';
  document.getElementById('tf-setup-cancel').style.display = 'none';
  document.getElementById('tf-setup-ok').textContent = 'Done';
  document.getElementById('tf-setup-box').style.transform = '';
  document.getElementById('tf-setup').style.display = 'flex';
}

// ---- Confirm with password + code ----
function tfConfirm({ title, message, okText = 'Confirm', danger = false, run }) {
  const overlay = document.getElementById('tf-confirm');
  document.getElementById('tf-confirm-title').textContent = title;
  document.getElementById('tf-confirm-message').textContent = message;
  document.getElementById('tf-confirm-password').value = '';
  document.getElementById('tf-confirm-code').value = '';
  document.getElementById('tf-confirm-error').textContent = '';
  const ok = document.getElementById('tf-confirm-ok');
  ok.textContent = okText;
  ok.className = danger ? 'btn btn-danger' : 'btn btn-accent';
  document.getElementById('tf-confirm-box').style.transform = '';
  overlay.style.display = 'flex';
  setTimeout(() => document.getElementById('tf-confirm-password').focus(), 30);

  const close = () => { overlay.style.display = 'none'; cleanup(); };
  const submit = async () => {
    const password = document.getElementById('tf-confirm-password').value;
    const code = document.getElementById('tf-confirm-code').value.trim();
    const errEl = document.getElementById('tf-confirm-error');
    if (!password || !code) {
      errEl.textContent = 'Enter your password and a code';
      return;
    }
    ok.disabled = true;
    const error = await run(password, code);
    ok.disabled = false;
    if (error) errEl.textContent = error;
    else close();
  };
  const onKey = (e) => {
    e.stopPropagation();
    if (e.key === 'Escape') close();
    if (e.key === 'Enter') { e.preventDefault(); submit(); }
  };
  const cancel = document.getElementById('tf-confirm-cancel');
  ok.addEventListener('click', submit);
  cancel.addEventListener('click', close);
  overlay.addEventListener('keydown', onKey);
  function cleanup() {
    ok.removeEventListener('click', submit);
    cancel.removeEventListener('click', close);
    overlay.removeEventListener('keydown', onKey);
  }
}

// ---- Settings > Security (own account) ----
async function loadSecurityPage() {
  const body = document.getElementById('tf-security-body');
  if (!body) return;
  let st;
  try {
    const res = await apiFetch('api/me/2fa');
    if (!res.ok) return;
    st = await res.json();
  } catch (e) { return; }

  const intro = '<p class="pw-hint" style="margin:0 0 12px;">Two-factor authentication asks for a code from your phone after your password, so a stolen password alone cannot open your sessions.</p>';
  if (!st.available) {
    body.innerHTML = `${intro}<div class="tf-card"><div class="tf-card-title">Two-factor authentication</div>
      <p class="text-muted text-sm">Your account signs in through your organisation's sign-in provider. Set up two-factor authentication there.</p></div>`;
    return;
  }
  if (!st.enabled) {
    body.innerHTML = `${intro}<div class="tf-card">
      <div class="tf-card-title">Two-factor authentication <span class="tf-pill off">Off</span></div>
      <p class="text-muted text-sm">You need an authenticator app on your phone.</p>
      <button type="button" class="btn btn-accent btn-sm" onclick="openTwoFactorSetup(false)">Set up two-factor authentication</button>
    </div>`;
    return;
  }
  const low = st.recovery_codes_left <= 3;
  body.innerHTML = `${intro}<div class="tf-card">
    <div class="tf-card-title">Two-factor authentication <span class="tf-pill on">On</span></div>
    <p class="text-sm ${low ? 'text-warning' : 'text-muted'}">${st.recovery_codes_left} recovery code(s) left.${low ? ' Make new ones soon.' : ''}</p>
    <div class="tf-card-actions">
      <button type="button" class="btn btn-secondary btn-sm" onclick="renewRecoveryCodes()">New recovery codes</button>
      ${st.required
        ? '<span class="text-muted text-sm">Required for your role by your administrator.</span>'
        : '<button type="button" class="btn btn-secondary btn-sm text-danger" onclick="turnOffTwoFactor()">Turn off</button>'}
    </div>
  </div>
  <div class="tf-card" id="tf-devices-card" style="margin-top:12px; display:none;"></div>`;
  loadRememberedDevices();
}

/** Settings > Security: browsers that may skip the 2FA code. */
async function loadRememberedDevices() {
  const card = document.getElementById('tf-devices-card');
  if (!card) return;
  let d;
  try {
    const res = await apiFetch('api/me/2fa/devices');
    if (!res.ok) return;
    d = await res.json();
  } catch (e) { return; }
  const mine = rememberedDevice(state.currentUser && state.currentUser.username);
  if (!d.remember_days && !d.devices.length) { card.style.display = 'none'; return; }
  card.style.display = '';
  const when = (t) => new Date(t * 1000).toLocaleString();
  const rows = d.devices.map((x) => `<tr>
      <td><b>${escapeHtml(x.label)}</b>${mine && mine.id === x.id ? ' <span class="tf-pill on">This device</span>' : ''}
        <div class="text-muted">Added ${when(x.created_at)} · last used ${when(x.last_used_at)} · until ${when(x.expires_at)}</div></td>
      <td><button type="button" class="btn btn-secondary btn-sm" onclick="forgetRememberedDevice('${escapeHtml(x.id)}')">Forget</button></td>
    </tr>`).join('');
  card.innerHTML = `<div class="tf-card-title">Remembered devices</div>
    <p class="text-muted text-sm">${d.remember_days
      ? `Tick "Remember this device" at the code step and that browser skips the code for ${d.remember_days} day${d.remember_days === 1 ? '' : 's'}, both when signing in and when unlocking. Your password is still needed.`
      : 'Your administrator has turned remembering devices off.'}</p>
    ${d.devices.length ? `<table class="tf-devices">${rows}</table>
      <div class="tf-card-actions"><button type="button" class="btn btn-secondary btn-sm text-danger" onclick="forgetAllRememberedDevices()">Forget all</button></div>`
      : '<p class="text-muted text-sm">No remembered devices.</p>'}`;
}

async function forgetRememberedDevice(id) {
  const res = await apiFetch(`api/me/2fa/devices/${encodeURIComponent(id)}`, { method: 'DELETE' });
  if (!res.ok) {
    const d = await res.json().catch(() => ({}));
    showToast(d.error || 'Could not forget the device', 'danger');
    return;
  }
  const mine = rememberedDevice(state.currentUser && state.currentUser.username);
  if (mine && mine.id === id) dropRememberedDevice(state.currentUser.username);
  showToast('Device forgotten', 'success');
  loadRememberedDevices();
}

async function forgetAllRememberedDevices() {
  if (!(await uiConfirm('Forget all remembered devices? Each of them asks for a code again at the next sign-in.', { title: 'Forget all devices', okText: 'Forget all', danger: true }))) return;
  const res = await apiFetch('api/me/2fa/devices', { method: 'DELETE' });
  if (!res.ok) {
    showToast('Could not forget the devices', 'danger');
    return;
  }
  if (state.currentUser) dropRememberedDevice(state.currentUser.username);
  showToast('All remembered devices forgotten', 'success');
  loadRememberedDevices();
}

function renewRecoveryCodes() {
  tfConfirm({
    title: 'New recovery codes',
    message: 'Your old recovery codes stop working. Confirm with your password and a code from your app.',
    okText: 'Make new codes',
    run: async (password, code) => {
      const res = await apiFetch('api/me/2fa/recovery-codes', { method: 'POST', body: JSON.stringify({ password, code }) });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) return d.error || 'Could not make new codes';
      showRecoveryCodes(d.recovery_codes || []);
      return null;
    },
  });
}

function turnOffTwoFactor() {
  tfConfirm({
    title: 'Turn off two-factor authentication',
    message: 'Signing in will only need your password again. Confirm with your password and a code from your app.',
    okText: 'Turn off',
    danger: true,
    run: async (password, code) => {
      const res = await apiFetch('api/me/2fa/disable', { method: 'POST', body: JSON.stringify({ password, code }) });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) return d.error || 'Could not turn it off';
      if (state.currentUser) state.currentUser.two_factor_enabled = false;
      showToast('Two-factor authentication is off', 'warning');
      loadSecurityPage();
      return null;
    },
  });
}

// ---- Admin > Security (session policy) ----
async function loadAdminSecurity() {
  const body = document.getElementById('admin-security-body');
  if (!body) return;
  let p, users = [];
  try {
    const [pr, ur] = await Promise.all([apiFetch('api/admin/security-policy'), apiFetch('api/users')]);
    if (!pr.ok) return;
    p = await pr.json();
    if (ur.ok) users = await ur.json();
  } catch (e) { return; }
  const missing = users.filter((u) => u.is_active && ['local', 'ldap'].includes(u.auth_provider) && !u.two_factor);
  const roleBox = (role, label) => `<label class="pw-check"><input type="checkbox" class="sec-role" value="${role}" ${p.require_2fa_roles.includes(role) ? 'checked' : ''}/> <span>${label}</span></label>`;
  body.innerHTML = `
    <div class="settings-section-title">Two-factor authentication</div>
    <div class="sec-row">
      <div class="sec-label">Required for<div class="pw-hint">Local and directory accounts with these roles must set it up at their next sign-in. Single sign-on users use their provider's 2FA.</div></div>
      <div class="sec-roles">${roleBox('admin', 'Admin')}${roleBox('operator', 'Operator')}${roleBox('viewer', 'Viewer')}</div>
    </div>
    <div class="sec-row">
      <div class="sec-label">Lock screen<div class="pw-hint">Also ask for a code when unlocking, for users who have 2FA on.</div></div>
      <label class="pw-check"><input type="checkbox" id="sec-lock-2fa" ${p.lock_requires_2fa ? 'checked' : ''}/> <span>Ask for a 2FA code to unlock</span></label>
    </div>
    <div class="sec-row">
      <div class="sec-label">Remember devices<div class="pw-hint">Users can tick "Remember this device" at the code step. That browser then skips the code, at sign-in and on the lock screen, for this many days; the password is still needed. Changing the password or turning 2FA off ends it. 0 turns it off and forgets every remembered device.</div></div>
      <div class="sec-field"><input type="number" id="sec-remember-days" class="form-input" min="0" max="90" value="${p.remember_2fa_days || 0}"/><span class="text-muted text-sm">days</span></div>
    </div>
    <div class="settings-section-title">Sessions</div>
    <div class="sec-row">
      <div class="sec-label">Login lifetime<div class="pw-hint">After this, everyone signs in again. Open connections keep running until then.</div></div>
      <div class="sec-field"><input type="number" id="sec-max-hours" class="form-input" min="1" max="720" value="${p.max_login_hours}"/><span class="text-muted text-sm">hours</span></div>
    </div>
    <div class="sec-row">
      <div class="sec-label">Idle timeout<div class="pw-hint">Time without typing or clicking. 0 turns it off.</div></div>
      <div class="sec-field"><input type="number" id="sec-idle-min" class="form-input" min="0" max="1440" value="${p.idle_minutes}"/><span class="text-muted text-sm">minutes</span></div>
    </div>
    <div class="sec-row">
      <div class="sec-label">When idle<div class="pw-hint">Locking keeps connections running behind the lock screen.</div></div>
      <select id="sec-idle-action" class="form-input sec-select">
        <option value="lock" ${p.idle_action === 'lock' ? 'selected' : ''}>Lock the screen</option>
        <option value="logout" ${p.idle_action === 'logout' ? 'selected' : ''}>Sign out</option>
      </select>
    </div>
    <div class="settings-section-title">Session sharing</div>
    <div class="sec-row">
      <div class="sec-label">Sharing live sessions<div class="pw-hint">Users can share a session they have open through a link; viewers sign in with their own login. Turning it off also stops people joining with links already given out. People already watching stay until the owner removes them or closes the session.</div></div>
      <select id="sec-sharing" class="form-input sec-select">
        <option value="full" ${p.sharing === 'full' ? 'selected' : ''}>Allowed: watch or control</option>
        <option value="view" ${p.sharing === 'view' ? 'selected' : ''}>Watch-only links only</option>
        <option value="off" ${p.sharing === 'off' ? 'selected' : ''}>Off</option>
      </select>
    </div>
    <div class="settings-section-title">Session recordings</div>
    <div class="sec-row">
      <div class="sec-label">Sharing recordings<div class="pw-hint">Users can share their own recordings with other users or groups, watch-only or with download. Admins can share any recording. Turning it off also stops access through shares already made; they come back if you turn it on again.</div></div>
      <label class="pw-check"><input type="checkbox" id="sec-rec-sharing" ${p.recording_sharing ? 'checked' : ''}/> <span>Allow sharing recordings</span></label>
    </div>
    <div class="sec-actions">
      <span class="pw-error" id="sec-error"></span>
      <button type="button" class="btn btn-accent btn-sm" onclick="saveSecurityPolicy()">Save</button>
    </div>
    <div class="settings-section-title">Local accounts without 2FA</div>
    <p class="text-sm ${missing.length ? '' : 'text-muted'}">${missing.length ? missing.map((u) => `<code>${escapeHtml(u.username)}</code>`).join(' ') : 'None. Every local account uses two-factor authentication.'}</p>`;
}

async function saveSecurityPolicy() {
  const errEl = document.getElementById('sec-error');
  const policy = {
    max_login_hours: parseInt(document.getElementById('sec-max-hours').value, 10),
    idle_minutes: parseInt(document.getElementById('sec-idle-min').value, 10) || 0,
    idle_action: document.getElementById('sec-idle-action').value,
    lock_requires_2fa: document.getElementById('sec-lock-2fa').checked,
    remember_2fa_days: parseInt(document.getElementById('sec-remember-days').value, 10) || 0,
    require_2fa_roles: [...document.querySelectorAll('.sec-role:checked')].map((b) => b.value),
    sharing: document.getElementById('sec-sharing').value,
    recording_sharing: document.getElementById('sec-rec-sharing').checked,
  };
  const me = state.currentUser || {};
  if (policy.require_2fa_roles.includes(me.role) && !me.two_factor_enabled
    && !(await uiConfirm('Your own role will require two-factor authentication. You will be asked to set it up right away. Continue?', { title: 'Require 2FA', okText: 'Save' }))) {
    return;
  }
  errEl.textContent = '';
  const res = await apiFetch('api/admin/security-policy', { method: 'PUT', body: JSON.stringify(policy) });
  const d = await res.json().catch(() => ({}));
  if (!res.ok) {
    errEl.textContent = d.error || 'Could not save';
    return;
  }
  state.sessionPolicy = {
    max_login_hours: d.max_login_hours,
    idle_minutes: d.idle_minutes,
    idle_action: d.idle_action,
    lock_requires_2fa: d.lock_requires_2fa,
    remember_2fa_days: d.remember_2fa_days,
  };
  showToast('Security settings saved', 'success');
  refreshSessionInfo().then(() => {
    if (state.currentUser && state.currentUser.two_factor_setup_required) openTwoFactorSetup(true);
  });
}

async function forgetUserDevices(id, username) {
  if (!(await uiConfirm(`Forget all devices ${username} chose to remember? Each of them asks for a 2FA code again at the next sign-in or unlock.`, { title: 'Forget devices', okText: 'Forget devices', danger: true }))) return;
  const res = await apiFetch(`api/users/${encodeURIComponent(id)}/2fa-devices`, { method: 'DELETE' });
  const d = await res.json().catch(() => ({}));
  if (!res.ok) {
    showToast(d.error || 'Could not forget the devices', 'danger');
    return;
  }
  showToast(d.message || 'Devices forgotten', 'success');
}

async function resetUserTwoFactor(id, username) {
  if (!(await uiConfirm(`Turn off two-factor authentication for ${username}? Their current logins end, and they can set it up again (or must, if their role requires it).`, { title: 'Reset 2FA', okText: 'Reset 2FA', danger: true }))) return;
  const res = await apiFetch(`api/users/${encodeURIComponent(id)}/reset-2fa`, { method: 'POST' });
  const d = await res.json().catch(() => ({}));
  if (!res.ok) {
    showToast(d.error || 'Could not reset 2FA', 'danger');
    return;
  }
  showToast(d.message || 'Two-factor authentication reset', 'success');
  openUsersModal();
}

document.addEventListener('DOMContentLoaded', () => {
  makeDraggable(document.getElementById('tf-setup-box'), document.getElementById('tf-setup-header'));
  makeDraggable(document.getElementById('tf-confirm-box'), document.getElementById('tf-confirm-header'));
  document.getElementById('tf-setup').addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Enter') { e.preventDefault(); submitTwoFactorSetup(); }
    if (e.key === 'Escape' && !tfSetup.forced && !tfSetup.codes.length) closeTwoFactorSetup();
  });
});


// ================= Email: forgot password, reset links, admin settings (#27) =================

// A reset link pasted into a tab where Remote is already open only changes the "#" part.
window.addEventListener('hashchange', () => {
  const m = /^#reset=([A-Za-z0-9_-]+)$/.exec(location.hash);
  if (!m) return;
  history.replaceState(null, '', location.pathname + location.search);
  showLoginModal();
  openEmailReset(m[1]);
});

function showLoginForgot(on) {
  state.loginForgot = on;
  const show = (id, visible) => { const el = document.getElementById(id); if (el) el.style.display = visible ? '' : 'none'; };
  show('login-user-group', !on);
  show('login-pass-group', !on);
  show('login-forgot-group', on);
  show('oidc-login-section', false);
  show('header-login-section', false);
  const btn = document.querySelector('#btn-submit-login span');
  if (btn) btn.textContent = on ? 'Send link' : 'Log In';
  const errEl = document.getElementById('login-error');
  errEl.style.display = 'none';
  errEl.classList.remove('login-ok-msg');
  if (on) {
    const input = document.getElementById('login-forgot-input');
    input.value = document.getElementById('login-username').value.trim();
    setTimeout(() => input.focus(), 30);
  } else {
    fetchAuthProviders();
  }
}

async function submitForgotPassword() {
  const login = document.getElementById('login-forgot-input').value.trim();
  const errEl = document.getElementById('login-error');
  errEl.classList.remove('login-ok-msg');
  if (!login) {
    errEl.textContent = 'Enter your username or email address';
    errEl.style.display = 'block';
    return;
  }
  try {
    const res = await fetch('api/auth/forgot', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ login }) });
    const d = await res.json().catch(() => ({}));
    errEl.textContent = res.ok ? d.message : (d.error || 'Could not send the link');
    if (res.ok) errEl.classList.add('login-ok-msg');
    errEl.style.display = 'block';
  } catch (e) {
    errEl.textContent = 'Server connection error. Please try again.';
    errEl.style.display = 'block';
  }
}

let emailResetToken = null;

async function openEmailReset(token) {
  emailResetToken = token;
  const overlay = document.getElementById('email-reset');
  document.getElementById('email-reset-fields').style.display = 'none';
  document.getElementById('email-reset-error').textContent = '';
  document.getElementById('email-reset-save').style.display = 'none';
  document.getElementById('email-reset-title').textContent = 'Choose a new password';
  document.getElementById('email-reset-message').textContent = 'Checking the link…';
  overlay.style.display = 'flex';
  try {
    const d = await fetch(`api/auth/reset/check?token=${encodeURIComponent(token)}`).then((r) => r.json());
    if (!d.valid) {
      document.getElementById('email-reset-message').textContent = 'This link has expired or was already used. Use "Forgot password?" on the sign-in page to get a new one.';
      return;
    }
    emailResetToken = token;
    state.resetUsername = d.username;
    if (d.invite) document.getElementById('email-reset-title').textContent = 'Choose your password';
    document.getElementById('email-reset-message').textContent = `Account: ${d.username}`;
    document.getElementById('email-reset-fields').style.display = '';
    document.getElementById('email-reset-save').style.display = '';
    setTimeout(() => document.getElementById('email-reset-new').focus(), 30);
  } catch (e) {
    document.getElementById('email-reset-message').textContent = 'Server connection error. Please try the link again.';
  }
}

function closeEmailReset() {
  emailResetToken = null;
  document.getElementById('email-reset').style.display = 'none';
  ['email-reset-new', 'email-reset-confirm'].forEach((id) => { document.getElementById(id).value = ''; });
}

async function submitEmailReset() {
  const errEl = document.getElementById('email-reset-error');
  const pw = document.getElementById('email-reset-new').value;
  const problem = passwordProblem(pw, document.getElementById('email-reset-confirm').value, state.resetUsername);
  if (problem) {
    errEl.textContent = problem;
    return;
  }
  errEl.textContent = '';
  const res = await fetch('api/auth/reset', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token: emailResetToken, password: pw }) });
  const d = await res.json().catch(() => ({}));
  if (!res.ok) {
    errEl.textContent = d.error || 'Could not save the password';
    return;
  }
  closeEmailReset();
  // Every login of this account has ended; sign in with the new password.
  state.jwtToken = '';
  localStorage.removeItem('remote_token');
  localStorage.removeItem('remotedog_token');
  showLoginModal();
  document.getElementById('login-username').value = d.username || '';
  const msg = document.getElementById('login-error');
  msg.textContent = d.message || 'Password saved. You can sign in now.';
  msg.classList.add('login-ok-msg');
  msg.style.display = 'block';
  setTimeout(() => document.getElementById('login-password').focus(), 30);
}

// ---- Launcher / Home page (#10) ----
/** A single-app connection (#11): RDP that starts one program instead of the desktop. */
function isAppConnection(c) {
  if (c.protocol !== 'rdp') return false;
  try { return !!String(JSON.parse(c.settings_json || '{}').app_program || '').trim(); } catch (e) { return false; }
}
const LAUNCHER_GROUPS = [
  { key: 'desktops', title: 'Desktops', match: (c) => ['rdp', 'vnc', 'pool'].includes(c.protocol) && !isAppConnection(c) },
  { key: 'apps', title: 'Apps', match: (c) => isAppConnection(c) || c.protocol === 'web' },
  { key: 'terminals', title: 'Terminals', match: (c) => ['ssh', 'telnet', 'local_pty'].includes(c.protocol) },
];
const LAUNCHER_BUILTIN = { desktops: 'Desktops', apps: 'Apps', terminals: 'Terminals' };

/** The group list with the built-in groups always present (missing ones at the end). */
function normalizeLauncherGroups(list) {
  const out = Array.isArray(list) ? list.filter((g) => g && typeof g.key === 'string').map((g) => ({ ...g })) : [];
  for (const k of Object.keys(LAUNCHER_BUILTIN)) if (!out.some((g) => g.key === k)) out.push({ key: k });
  return out;
}

/** Groups (#43) in use: the draft while arranging, else the user's own, else the admins'. */
function launcherGroupState() {
  if (launcherDraft && launcherDraft.groups) return { groups: launcherDraft.groups, assign: launcherDraft.assign };
  const custom = launcherArrange === 'admin' ? null : launcherCustom();
  const src = custom && Array.isArray(custom.groups) ? custom : (state.launcher || {});
  return { groups: normalizeLauncherGroups(src.groups), assign: src.assign && typeof src.assign === 'object' ? src.assign : {} };
}

/** The group a tile is in: where it was put, else by type. */
function launcherGroupOf(c, gs = launcherGroupState()) {
  const put = gs.assign[c.id];
  if (put && gs.groups.some((g) => g.key === put)) return put;
  return (LAUNCHER_GROUPS.find((g) => g.match(c)) || LAUNCHER_GROUPS[0]).key;
}

function launcherGroupTitle(g) {
  return g.name || LAUNCHER_BUILTIN[g.key] || 'Group';
}

function launcherGroupIconHtml(icon) {
  const url = iconUrl(icon);
  return url ? `<span class="conn-icon conn-icon-sm lgroup-icon"><img src="${url}" alt=""></span>` : '';
}

let launcherArrange = false; // false, 'admin' (for everyone) or 'user' (own Home page)
let launcherDraft = null; // { order: [...], hidden: Set, names: {}, icons: {} } while arranging
let launcherQuery = '';

async function loadLauncherSettings() {
  try {
    const res = await apiFetch('api/launcher');
    state.launcher = res.ok ? await res.json() : { order: [], hidden: [] };
  } catch (e) {
    state.launcher = { order: [], hidden: [] };
  }
}

function launcherVisible() {
  const el = document.getElementById('launcher');
  return !!el && !el.hidden;
}

function workspaceBusy() {
  return floatKeys().length > 0 || [1, 2, 3, 4].some((i) => state.paneTabs[i].some((t) => t.conn || t.socket || t.parked));
}

/** After sign-in: Home when nothing is open, unless the user switched that off. */
function showLauncherIfIdle() {
  if (sessionPrefs.homeAtSignIn !== false && !workspaceBusy()) showLauncher();
}

function showLauncher() {
  const el = document.getElementById('launcher');
  if (!el) return;
  closeConnectionsModal();
  el.hidden = false;
  document.getElementById('btn-header-home')?.classList.add('active');
  renderLauncher();
  refreshVmStates();
  refreshInUse();
  // Keys go to the Home page, so typing starts a search.
  if (!isTouchDevice()) setTimeout(() => { el.tabIndex = -1; el.focus({ preventScroll: true }); }, 0);
}

function hideLauncher() {
  const el = document.getElementById('launcher');
  if (!el) return;
  if (launcherArrange) cancelLauncherArrange();
  el.hidden = true;
  document.getElementById('btn-header-home')?.classList.remove('active');
}

function toggleLauncher() {
  if (launcherVisible()) hideLauncher();
  else showLauncher();
}

function mayCustomizeHome() {
  return !!state.currentUser && state.currentUser.can_customize !== false;
}

/** The user's own Home page layout (when allowed): order, hidden, shown, names, icons. */
function launcherCustom() {
  const c = mayCustomizeHome() && state.userPrefs && state.userPrefs.launcher_custom;
  return c && typeof c === 'object' ? c : null;
}

function launcherName(c) {
  const draft = launcherArrange === 'user' ? launcherDraft : null;
  const names = draft ? draft.names : (launcherCustom() || {}).names || {};
  return names[c.id] || c.name;
}

function launcherIcon(c) {
  const draft = launcherArrange === 'user' ? launcherDraft : null;
  const icons = draft ? draft.icons : (launcherCustom() || {}).icons || {};
  return icons[c.id] || c.icon;
}

function launcherPins() {
  const p = state.userPrefs && state.userPrefs.launcher_pins;
  return Array.isArray(p) ? p : [];
}

function saveLauncherPrefs(update) {
  state.userPrefs = { ...(state.userPrefs || {}), ...update };
  apiFetch('api/me/preferences', { method: 'PUT', body: JSON.stringify(update) }).catch(() => {});
}

function toggleLauncherPin(id) {
  const pins = launcherPins();
  saveLauncherPrefs({ launcher_pins: pins.includes(id) ? pins.filter((x) => x !== id) : [...pins, id] });
  renderLauncher();
}

/** Connections for the Home page: usable ones, without machines that sit inside a pool. */
function launcherConnections() {
  const conns = (state.connections || []).filter((c) => !(c.user_permissions && c.user_permissions.can_connect === false));
  const inPools = new Set(conns.filter((c) => c.protocol === 'pool').flatMap((c) => (poolSettings(c) || { members: [] }).members));
  const adminOrder = (state.launcher && state.launcher.order) || [];
  const custom = launcherArrange === 'admin' ? null : launcherCustom();
  // Own order first; connections the user has not placed follow in the admin's order.
  const own = launcherDraft ? launcherDraft.order : (custom && Array.isArray(custom.order) ? custom.order : []);
  const adminRank = new Map(adminOrder.map((id, i) => [id, i]));
  const ownRank = new Map(own.map((id, i) => [id, i]));
  const key = (c) => [ownRank.has(c.id) ? ownRank.get(c.id) : Infinity, adminRank.has(c.id) ? adminRank.get(c.id) : Infinity];
  return conns
    .filter((c) => !inPools.has(c.id))
    .sort((a, b) => {
      const [oa, ra] = key(a);
      const [ob, rb] = key(b);
      return oa - ob || ra - rb || a.name.localeCompare(b.name);
    });
}

/** Hidden tiles: the admin's, plus the user's own, minus those the user brought back. */
function launcherHidden() {
  if (launcherDraft) return launcherDraft.hidden;
  const hidden = new Set((state.launcher && state.launcher.hidden) || []);
  const custom = launcherCustom();
  if (custom) {
    (custom.hidden || []).forEach((id) => hidden.add(id));
    (custom.shown || []).forEach((id) => hidden.delete(id));
  }
  return hidden;
}

function launcherTile(c) {
  const perms = c.user_permissions || {};
  const admin = state.currentUser?.role === 'admin';
  const pinned = launcherPins().includes(c.id);
  const hidden = launcherHidden().has(c.id);
  const id = escapeHtml(c.id);
  const pool = c.protocol === 'pool' ? poolSettings(c) : null;
  const kind = pool ? `Pool · ${pool.members.length} ${PROTOCOL_LABELS[pool.protocol] || pool.protocol}` : c.protocol === 'web' ? 'Web app' : isAppConnection(c) ? 'App' : (PROTOCOL_LABELS[c.protocol] || c.protocol);
  const vm = connVmLink(c);
  const power = vm && (admin || perms.can_power) && !launcherArrange
    ? `<button class="ltile-btn ltile-power" data-launcher-power="${id}" title="Virtual machine: start, shut down, reboot or force stop"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2v10"/><path d="M18.4 6.6a9 9 0 1 1-12.77.04"/></svg></button>`
    : '';
  const pin = launcherArrange ? '' : `<button class="ltile-btn ltile-pin${pinned ? ' on' : ''}" data-launcher-pin="${id}" title="${pinned ? 'Unpin' : 'Pin to the front of your Home page'}"><svg width="14" height="14" viewBox="0 0 24 24" fill="${pinned ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.1 8.3 22 9.3 17 14.1 18.2 21 12 17.8 5.8 21 7 14.1 2 9.3 8.9 8.3 12 2"/></svg></button>`;
  const arrange = launcherArrange ? `
      <div class="ltile-arrange">
        <button class="ltile-btn" data-launcher-move="-1" data-id="${id}" title="Move earlier">‹</button>
        <button class="ltile-btn" data-launcher-hide="${id}" title="${hidden ? 'Show on the Home page' : 'Hide from the Home page'}">${hidden ? 'Show' : 'Hide'}</button>
        <button class="ltile-btn" data-launcher-edit="${id}" title="${launcherArrange === 'user' ? 'Change the title, icon and group' : 'Choose the group'}">Edit</button>
        <button class="ltile-btn" data-launcher-move="1" data-id="${id}" title="Move later">›</button>
      </div>` : '';
  return `
    <div class="ltile${hidden ? ' hidden-tile' : ''}${launcherArrange ? ' arranging' : ''}" data-id="${id}" ${launcherArrange ? 'draggable="true"' : ''}>
      <button class="ltile-main" ${launcherArrange ? 'tabindex="-1"' : `data-launch="${id}"`} title="${launcherArrange ? 'Drag to change the order' : `Open ${escapeHtml(launcherName(c))}${launcherName(c) !== c.name ? ` (${escapeHtml(c.name)})` : ''}`}">
        <span class="ltile-icon">${connIconHtml(launcherIcon(c), c.protocol, 'conn-icon-xl')}</span>
        <span class="ltile-name">${escapeHtml(launcherName(c))}</span>
        <span class="ltile-sub">${vm ? vmStateBadge(c) : `<span class="ltile-kind">${escapeHtml(kind)}</span>`}${launcherArrange ? '' : inUseBadge(c)}</span>
      </button>
      <div class="ltile-corner">${pin}${power}</div>
      ${arrange}
    </div>`;
}

// ---- Home page look: background, tile alignment and size ----
const LAUNCHER_LOOK_DEFAULT = { bg: 'plain', align: 'left', size: 'normal' };

/** The look in use: while arranging the draft; otherwise the user's own, else the admins'. */
function launcherLook() {
  if (homeCustomizePreview) return { ...LAUNCHER_LOOK_DEFAULT, ...homeCustomizePreview };
  if (launcherDraft && launcherDraft.look) return { ...LAUNCHER_LOOK_DEFAULT, ...launcherDraft.look };
  const custom = launcherCustom();
  const look = (custom && custom.look) || (state.launcher && state.launcher.look) || {};
  return { ...LAUNCHER_LOOK_DEFAULT, ...look };
}

/** Where the browser loads a background from: an uploaded picture or a safe http(s) address. */
function launcherImageUrl(image) {
  if (typeof image !== 'string') return null;
  const up = /^upload:([0-9a-f]{64}\.(?:png|jpg|webp))$/.exec(image);
  if (up) return `api/home-backgrounds/${up[1]}`;
  if (/^https?:\/\/[^\s"'()\\<>]{1,2040}$/.test(image)) return image;
  return null;
}

let launcherBgFailed = null; // a picture address that could not be loaded (falls back to plain)

function applyLauncherLook() {
  const el = document.getElementById('launcher');
  if (!el) return;
  const look = launcherLook();
  const url = look.bg === 'image' ? launcherImageUrl(look.image) : null;
  el.classList.toggle('look-glow', look.bg === 'glow');
  el.classList.toggle('look-image', !!url && url !== launcherBgFailed);
  el.classList.toggle('align-center', look.align === 'center');
  el.classList.toggle('align-right', look.align === 'right');
  el.classList.toggle('size-small', look.size === 'small');
  el.classList.toggle('size-large', look.size === 'large');
  if (url && el.dataset.bg !== url) {
    el.dataset.bg = url;
    el.style.setProperty('--launcher-bg', `url("${url}")`);
    // A picture that cannot be loaded leaves the plain background instead of a dark box.
    const probe = new Image();
    probe.onload = () => { if (launcherBgFailed === url) { launcherBgFailed = null; applyLauncherLook(); } };
    probe.onerror = () => {
      launcherBgFailed = url;
      applyLauncherLook();
      const note = document.getElementById('look-image-note');
      if (note) note.textContent = 'This picture could not be loaded; the plain background is shown.';
    };
    probe.src = url;
  } else if (!url) {
    delete el.dataset.bg;
    el.style.removeProperty('--launcher-bg');
  }
}

const LAUNCHER_GREETING_DEFAULT = 'Welcome, {name}';

/** The greeting above the tiles; {name} is the person's display name. Empty: no greeting. */
function launcherGreeting(look = launcherLook()) {
  const name = state.currentUser ? (state.currentUser.display_name || state.currentUser.username) : '';
  const text = typeof look.greeting === 'string' ? look.greeting : LAUNCHER_GREETING_DEFAULT;
  if (!name && text === LAUNCHER_GREETING_DEFAULT) return 'Home';
  return text.replace(/\{name\}/g, name).trim();
}

/** Open or close the small search field in the Home page's top bar. */
function setLauncherSearch(open) {
  const wrap = document.getElementById('launcher-search-wrap');
  const input = document.getElementById('launcher-search');
  if (!wrap || !input) return;
  wrap.classList.toggle('open', open);
  input.tabIndex = open ? 0 : -1;
  document.getElementById('launcher-search-btn')?.setAttribute('aria-expanded', String(open));
  if (open) input.focus();
}

// While the Customise dialog is open, the Home page shows its choices at once.
let homeCustomizePreview = null;

/** The background, alignment and tile size choices, wired to a look object. */
function lookControlsHtml() {
  const choice = (key, value, label) => `<button type="button" class="btn btn-secondary btn-sm" data-look="${key}" data-value="${value}">${label}</button>`;
  return `
    <label class="look-label">Background</label>
    <div class="look-row">${choice('bg', 'plain', 'Plain')}${choice('bg', 'glow', 'Glow')}${choice('bg', 'image', 'Picture')}</div>
    <div class="look-image-box">
      <div class="look-row">
        <button type="button" class="btn btn-secondary btn-sm" data-look-upload>Upload picture…</button>
        <input type="file" data-look-file accept="image/png,image/jpeg,image/webp" hidden />
        <input type="url" data-look-url class="form-input" placeholder="or a picture address: https://…" style="flex:1; min-width:180px;" />
      </div>
      <div class="look-preview" data-look-preview></div>
      <div class="text-sm text-muted" data-look-note style="margin-top:4px;"></div>
    </div>
    <label class="look-label">Tile alignment</label>
    <div class="look-row">${choice('align', 'left', 'Left')}${choice('align', 'center', 'Centre')}${choice('align', 'right', 'Right')}</div>
    <label class="look-label">Tile size</label>
    <div class="look-row">${choice('size', 'small', 'Small')}${choice('size', 'normal', 'Normal')}${choice('size', 'large', 'Large')}</div>`;
}

function wireLookControls(box, getLook, onChange) {
  const q = (sel) => box.querySelector(sel);
  const refresh = () => {
    const look = getLook();
    const cur = { ...LAUNCHER_LOOK_DEFAULT, ...look };
    box.querySelectorAll('[data-look]').forEach((b) => b.classList.toggle('on', cur[b.dataset.look] === b.dataset.value));
    q('.look-image-box').hidden = cur.bg !== 'image';
    const url = launcherImageUrl(look.image);
    q('[data-look-preview]').style.backgroundImage = url ? `url("${url}")` : '';
    q('[data-look-url]').value = look.image && !String(look.image).startsWith('upload:') ? look.image : '';
    q('[data-look-note]').textContent = !look.image
      ? 'Upload a picture or paste an address.'
      : launcherBgFailed === url ? 'This picture could not be loaded; the plain background is shown.' : '';
  };
  box.querySelectorAll('[data-look]').forEach((b) => {
    b.onclick = () => { getLook()[b.dataset.look] = b.dataset.value; onChange(); refresh(); };
  });
  q('[data-look-url]').addEventListener('change', (e) => {
    const look = getLook();
    const v = e.target.value.trim();
    if (!v) { delete look.image; onChange(); refresh(); return; }
    if (!launcherImageUrl(v)) { showToast('Use a picture address starting with https:// (without spaces or quotes)', 'warning'); return; }
    look.image = v;
    look.bg = 'image';
    onChange();
    refresh();
  });
  q('[data-look-upload]').onclick = () => q('[data-look-file]').click();
  q('[data-look-file]').onchange = async (e) => {
    const file = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!file) return;
    try {
      const blob = await brandShrinkImage(file, 2560, 1440, 'image/webp');
      const form = new FormData();
      form.append('file', blob, 'image');
      const res = await apiFetch('api/home-backgrounds', { method: 'POST', body: form });
      if (!res.ok) { showToast(await readError(res, 'Could not upload the picture'), 'danger'); return; }
      const look = getLook();
      look.image = (await res.json()).image;
      look.bg = 'image';
      onChange();
      refresh();
    } catch (err) {
      showToast(String(err.message || err), 'danger');
    }
  };
  return refresh;
}

/** One dialog for the Home page: greeting, look, and arranging the tiles (own page and, for admins, everyone's). */
function openHomeCustomize() {
  if (launcherArrange) return;
  document.getElementById('home-customize')?.remove();
  const admin = state.currentUser?.role === 'admin';
  const own = mayCustomizeHome();
  if (!admin && !own) return;
  const adminLook = () => ({ ...((state.launcher && state.launcher.look) || {}) });
  const drafts = {
    user: { look: { ...((launcherCustom() || {}).look || adminLook()) }, touched: false },
    admin: { look: adminLook(), touched: false },
  };
  let tab = own ? 'user' : 'admin';
  const overlay = document.createElement('div');
  overlay.id = 'home-customize';
  overlay.className = 'modal-overlay';
  overlay.style.cssText = 'display:flex; z-index:1400;';
  overlay.innerHTML = `
    <div class="modal-box ui-dialog-box home-customize-box" role="dialog" aria-modal="true" aria-labelledby="home-customize-title">
      <div class="ui-dialog-header">
        <span class="modal-title" id="home-customize-title">Customise Home</span>
        <button type="button" class="ui-dialog-close" title="Close" data-hc-cancel>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
        </button>
      </div>
      ${own && admin ? `<div class="conn-tabs hc-tabs" role="tablist">
        <button type="button" class="conn-tab" data-hc-tab="user" role="tab">My Home</button>
        <button type="button" class="conn-tab" data-hc-tab="admin" role="tab">Everyone</button>
      </div>` : ''}
      <div class="ui-dialog-body hc-body">
        <p class="ui-dialog-message" data-hc-who></p>
        <label class="look-label" for="hc-greeting">Greeting</label>
        <input type="text" id="hc-greeting" class="form-input" maxlength="80" placeholder="No greeting" autocomplete="off" />
        <div class="text-sm text-muted hc-greeting-note"><code>{name}</code> becomes the person's name. Leave empty for no greeting. <span data-hc-shows></span></div>
        <div data-hc-look>${lookControlsHtml()}</div>
        <label class="look-label">Tiles</label>
        <div class="look-row">
          <button type="button" class="btn btn-secondary btn-sm" data-hc-arrange title="Order, hide, and (on your own Home page) titles and icons, on the page itself">Arrange tiles…</button>
          <button type="button" class="btn btn-secondary btn-sm" data-hc-reset hidden title="Go back to the Home page your administrator set up">Reset to default</button>
        </div>
      </div>
      <div class="ui-dialog-footer">
        <button type="button" class="btn btn-secondary" data-hc-cancel>Cancel</button>
        <button type="button" class="btn btn-accent" data-hc-save>Save</button>
      </div>
    </div>`;
  document.body.appendChild(overlay);
  const q = (sel) => overlay.querySelector(sel);
  const greeting = q('#hc-greeting');
  const preview = () => {
    homeCustomizePreview = drafts[tab].look;
    renderLauncher();
    const shows = launcherGreeting({ ...LAUNCHER_LOOK_DEFAULT, ...drafts[tab].look });
    q('[data-hc-shows]').textContent = shows ? `Shows as: ${shows}` : 'No greeting is shown.';
  };
  const changed = () => { drafts[tab].touched = true; overlay.dataset.dirty = '1'; preview(); };
  const refreshLook = wireLookControls(q('[data-hc-look]'), () => drafts[tab].look, changed);
  const showTab = () => {
    overlay.querySelectorAll('[data-hc-tab]').forEach((b) => {
      b.classList.toggle('active', b.dataset.hcTab === tab);
      b.setAttribute('aria-selected', String(b.dataset.hcTab === tab));
    });
    q('[data-hc-who]').textContent = tab === 'user'
      ? 'Your own Home page. Only you see these changes.'
      : 'The Home page for everyone who has not changed their own.';
    const look = drafts[tab].look;
    greeting.value = typeof look.greeting === 'string' ? look.greeting : LAUNCHER_GREETING_DEFAULT;
    q('[data-hc-reset]').style.display = tab === 'user' && launcherCustom() ? '' : 'none';
    refreshLook();
    preview();
  };
  greeting.addEventListener('input', () => { drafts[tab].look.greeting = greeting.value.slice(0, 80); changed(); });
  overlay.querySelectorAll('[data-hc-tab]').forEach((b) => { b.onclick = () => { tab = b.dataset.hcTab; showTab(); }; });
  const close = () => {
    homeCustomizePreview = null;
    overlay.remove();
    renderLauncher();
  };
  overlay.querySelectorAll('[data-hc-cancel]').forEach((b) => { b.onclick = close; });
  overlay.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
  q('[data-hc-arrange]').onclick = () => {
    const d = drafts[tab];
    close();
    startLauncherArrange(tab, d.touched ? d.look : null);
  };
  q('[data-hc-reset]').onclick = async () => {
    close();
    await resetLauncherCustom();
  };
  q('[data-hc-save]').onclick = async () => {
    const save = q('[data-hc-save]');
    save.disabled = true;
    let ok = true;
    if (drafts.admin.touched) {
      const body = { order: (state.launcher && state.launcher.order) || [], hidden: (state.launcher && state.launcher.hidden) || [], look: drafts.admin.look };
      const res = await apiFetch('api/admin/launcher', { method: 'PUT', body: JSON.stringify(body) });
      if (res.ok) state.launcher = await res.json();
      else { ok = false; showToast(await readError(res, 'Could not save the Home page'), 'danger'); }
    }
    if (ok && drafts.user.touched) {
      const custom = { ...(launcherCustom() || {}), look: drafts.user.look };
      const res = await apiFetch('api/me/preferences', { method: 'PUT', body: JSON.stringify({ launcher_custom: custom }) });
      if (res.ok) state.userPrefs = await res.json();
      else { ok = false; showToast(await readError(res, 'Could not save your Home page'), 'danger'); }
    }
    save.disabled = false;
    if (!ok) return;
    if (drafts.admin.touched || drafts.user.touched) showToast(drafts.admin.touched && !drafts.user.touched ? 'Home page saved for everyone' : 'Home page saved', 'success');
    close();
  };
  showTab();
  setTimeout(() => greeting.focus(), 0);
}

function renderLauncher() {
  const body = document.getElementById('launcher-body');
  if (!body) return;
  applyLauncherLook();
  const admin = state.currentUser?.role === 'admin';
  document.getElementById('launcher-customize-btn').hidden = !(admin || mayCustomizeHome()) || !!launcherArrange;
  document.getElementById('launcher-arrange-bar').hidden = !launcherArrange;
  document.getElementById('launcher-reset-btn').hidden = launcherArrange !== 'user';
  document.getElementById('launcher-arrange-text').textContent = launcherArrange === 'user'
    ? 'Your own Home page: drag tiles or use ‹ › to change the order (drag onto another group to move them there), Hide what you do not use, Edit for title, icon and group. + New group at the bottom. Only you see this.'
    : 'For everyone: drag tiles or use ‹ › to change the order (drag onto another group to move them there); Hide removes a tile from everyone\'s Home page; Edit chooses its group. + New group at the bottom. People who arranged their own Home page keep their order.';
  const openIn = state.userPrefs?.launcher_open === 'window' && floatsAllowed() ? 'window' : 'workspace';
  const seg = document.getElementById('launcher-open-seg');
  seg.hidden = !floatsAllowed();
  seg.querySelectorAll('[data-launcher-open]').forEach((b) => {
    b.classList.toggle('on', b.dataset.launcherOpen === openIn);
    b.setAttribute('aria-pressed', String(b.dataset.launcherOpen === openIn));
  });
  const title = document.getElementById('launcher-title');
  title.textContent = launcherGreeting();
  title.classList.toggle('empty', !title.textContent);

  const hidden = launcherHidden();
  const q = launcherQuery.trim().toLowerCase();
  let conns = launcherConnections();
  if (!launcherArrange) conns = conns.filter((c) => !hidden.has(c.id));
  if (q) conns = conns.filter((c) => `${launcherName(c)} ${c.name} ${c.tags || ''} ${c.host || ''}`.toLowerCase().includes(q));

  const sections = [];
  const pins = launcherPins();
  const pinned = launcherArrange || q ? [] : pins.map((id) => conns.find((c) => c.id === id)).filter(Boolean);
  if (pinned.length) sections.push({ title: 'Pinned', key: 'pinned', items: pinned });
  const gs = launcherGroupState();
  gs.groups.forEach((g, i) => {
    const items = conns.filter((c) => !pinned.includes(c) && launcherGroupOf(c, gs) === g.key);
    const own = g.key.startsWith('g-');
    // While arranging, own groups show even when empty, so tiles can be put in them.
    if (items.length || (launcherArrange && own)) {
      sections.push({ title: launcherGroupTitle(g), key: g.key, icon: g.icon, items, own, first: i === 0, last: i === gs.groups.length - 1 });
    }
  });
  if (!sections.length) {
    body.innerHTML = `<div class="launcher-empty">${q ? 'Nothing matches your search.' : (state.connections || []).length
      ? 'Nothing on your Home page yet.'
      : 'No connections yet.'}${admin || state.currentUser?.role === 'operator' ? ' <button class="btn btn-secondary btn-sm" onclick="openConnectionsModal()">Open the connections list</button>' : ' Ask an administrator to give you access to a desktop.'}</div>`;
    return;
  }
  renderSetupChecklist();
  body.innerHTML = sections
    .map((sec) => {
      const key = escapeHtml(sec.key);
      const tools = launcherArrange && sec.key !== 'pinned' ? `
        <span class="lgroup-tools">
          <button type="button" class="ltile-btn" data-group-move="-1" data-group-key="${key}" title="Move this group up" ${sec.first ? 'disabled' : ''}>↑</button>
          <button type="button" class="ltile-btn" data-group-move="1" data-group-key="${key}" title="Move this group down" ${sec.last ? 'disabled' : ''}>↓</button>
          <button type="button" class="ltile-btn" data-group-edit="${key}" title="Rename this group or change its icon">Edit</button>
          ${sec.own ? `<button type="button" class="ltile-btn" data-group-remove="${key}" title="Remove this group (its tiles go back to their usual group)">Remove</button>` : ''}
        </span>` : '';
      const empty = launcherArrange && !sec.items.length ? '<div class="lgroup-empty">Empty group: drag tiles here, or use Edit on a tile.</div>' : '';
      return `<section class="launcher-group" data-group="${key}"><h3>${launcherGroupIconHtml(sec.icon)}<span>${escapeHtml(sec.title)}</span>${tools}</h3><div class="launcher-grid">${sec.items.map(launcherTile).join('')}${empty}</div></section>`;
    })
    .join('');
  if (launcherArrange) {
    body.insertAdjacentHTML('beforeend', '<div class="lgroup-new"><button type="button" class="btn btn-secondary btn-sm" data-group-new="1">+ New group</button></div>');
  }
}

function launchFromHome(id) {
  const where = state.userPrefs?.launcher_open === 'window' && floatsAllowed() ? 'window' : 'workspace';
  hideLauncher();
  connectToTarget(id);
  if (where === 'window' && !isFloatKey(state.activePaneIndex)) floatPane(state.activePaneIndex);
}

function setupLauncher() {
  const el = document.getElementById('launcher');
  if (!el || el.dataset.ready) return;
  el.dataset.ready = '1';
  const search = document.getElementById('launcher-search');
  search.addEventListener('input', (e) => {
    launcherQuery = e.target.value;
    renderLauncher();
  });
  search.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      const first = el.querySelector('[data-launch]');
      if (first) launchFromHome(first.dataset.launch);
    } else if (e.key === 'Escape') {
      e.stopPropagation();
      if (search.value) {
        search.value = '';
        launcherQuery = '';
        renderLauncher();
      }
      setLauncherSearch(false);
    }
  });
  search.addEventListener('blur', () => { if (!search.value) setLauncherSearch(false); });
  document.getElementById('launcher-search-btn').addEventListener('click', () => {
    const open = document.getElementById('launcher-search-wrap').classList.contains('open');
    setLauncherSearch(!open || !!search.value);
  });
  document.getElementById('launcher-open-seg').addEventListener('click', (e) => {
    const b = e.target.closest('[data-launcher-open]');
    if (!b) return;
    saveLauncherPrefs({ launcher_open: b.dataset.launcherOpen });
    renderLauncher();
  });
  // Typing on the Home page starts a search; Esc goes back to the workspace when something is open.
  document.addEventListener('keydown', (e) => {
    if (!launcherVisible() || launcherArrange) return;
    if (document.querySelector('.modal-overlay[style*="flex"], .modal-overlay.active, #home-customize')) return;
    const t = e.target;
    if (t !== document.body && !el.contains(t)) return;
    if (t.matches && t.matches('input, textarea, select, [contenteditable="true"]')) return;
    if (e.key === 'Escape' && workspaceBusy()) {
      hideLauncher();
      return;
    }
    if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey && e.key !== ' ') setLauncherSearch(true);
  });
  el.addEventListener('click', (e) => {
    const g = e.target.closest('[data-group-move],[data-group-edit],[data-group-remove],[data-group-new]');
    if (g && launcherDraft) {
      if (g.dataset.groupNew) newLauncherGroup();
      else if (g.dataset.groupEdit) editLauncherGroup(g.dataset.groupEdit);
      else if (g.dataset.groupRemove) removeLauncherGroup(g.dataset.groupRemove);
      else moveLauncherGroup(g.dataset.groupKey, Number(g.dataset.groupMove));
      return;
    }
    const iu = e.target.closest('[data-in-use]');
    if (iu && isTouchDevice()) { showInUseDetails(iu); return; }
    const t = e.target.closest('[data-launch],[data-launcher-pin],[data-launcher-power],[data-launcher-move],[data-launcher-hide],[data-launcher-edit]');
    if (!t) return;
    if (t.dataset.launch) launchFromHome(t.dataset.launch);
    else if (t.dataset.launcherPin) toggleLauncherPin(t.dataset.launcherPin);
    else if (t.dataset.launcherPower) openVmPowerMenu(t, t.dataset.launcherPower);
    else if (t.dataset.launcherMove) moveLauncherTile(t.dataset.id, Number(t.dataset.launcherMove));
    else if (t.dataset.launcherEdit) editLauncherTile(t.dataset.launcherEdit);
    else if (t.dataset.launcherHide) {
      const h = launcherDraft.hidden;
      if (h.has(t.dataset.launcherHide)) h.delete(t.dataset.launcherHide);
      else h.add(t.dataset.launcherHide);
      renderLauncher();
    }
  });
  // Arranging on a PC: drag a tile onto another one of the same group.
  let dragId = null;
  el.addEventListener('dragstart', (e) => {
    const tile = e.target.closest('.ltile.arranging');
    if (!tile) return;
    dragId = tile.dataset.id;
    tile.classList.add('dragging');
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', dragId);
  });
  el.addEventListener('dragend', () => {
    dragId = null;
    el.querySelectorAll('.dragging, .drop-before').forEach((x) => x.classList.remove('dragging', 'drop-before'));
  });
  el.addEventListener('dragover', (e) => {
    const tile = e.target.closest('.ltile.arranging');
    if (dragId && !tile && e.target.closest('.launcher-group[data-group]:not([data-group="pinned"])')) {
      e.preventDefault(); // onto a group's free space: move the tile into that group
      return;
    }
    if (!dragId || !tile || tile.dataset.id === dragId) return;
    e.preventDefault();
    el.querySelectorAll('.drop-before').forEach((x) => x.classList.remove('drop-before'));
    tile.classList.add('drop-before');
  });
  el.addEventListener('drop', (e) => {
    const tile = e.target.closest('.ltile.arranging');
    const section = e.target.closest('.launcher-group[data-group]');
    if (!dragId || !section || section.dataset.group === 'pinned' || (tile && tile.dataset.id === dragId)) return;
    e.preventDefault();
    putLauncherTile(dragId, section.dataset.group);
    const order = launcherConnections().map((c) => c.id).filter((id) => id !== dragId);
    if (tile) order.splice(order.indexOf(tile.dataset.id), 0, dragId);
    else order.push(dragId);
    launcherDraft.order = order;
    renderLauncher();
  });
}

/** mode: 'admin' arranges for everyone, 'user' the user's own Home page. */
function startLauncherArrange(mode = 'admin', look = null) {
  launcherQuery = '';
  document.getElementById('launcher-search').value = '';
  setLauncherSearch(false);
  launcherArrange = mode;
  const custom = mode === 'user' ? launcherCustom() || {} : {};
  launcherDraft = {
    order: launcherConnections().map((c) => c.id),
    hidden: mode === 'admin' ? new Set((state.launcher && state.launcher.hidden) || []) : null,
    names: { ...(custom.names || {}) },
    icons: { ...(custom.icons || {}) },
    look: { ...(look || (mode === 'user' && custom.look) || (state.launcher && state.launcher.look) || {}) },
    lookTouched: !!look,
  };
  // Groups (#43): own ones when the user has them, else the admins'.
  const gsrc = mode === 'user' && Array.isArray(custom.groups) ? custom : (state.launcher || {});
  launcherDraft.groups = normalizeLauncherGroups(gsrc.groups);
  launcherDraft.assign = { ...(gsrc.assign && typeof gsrc.assign === 'object' ? gsrc.assign : {}) };
  launcherDraft.groupsTouched = false;
  if (mode === 'user') {
    launcherDraft.hidden = null;
    const h = new Set((state.launcher && state.launcher.hidden) || []);
    (custom.hidden || []).forEach((id) => h.add(id));
    (custom.shown || []).forEach((id) => h.delete(id));
    launcherDraft.hidden = h;
  }
  renderLauncher();
}

/** Change a tile's title and icon on the user's own Home page. */
function editLauncherTile(id) {
  const c = (state.connections || []).find((x) => x.id === id);
  if (!c) return;
  document.getElementById('tile-edit')?.remove();
  let icon = launcherDraft.icons[id] || '';
  const overlay = document.createElement('div');
  overlay.id = 'tile-edit';
  overlay.className = 'modal-overlay';
  overlay.style.cssText = 'display:flex; z-index:1400;';
  overlay.innerHTML = `
    <div class="modal-box ui-dialog-box" role="dialog" aria-modal="true" aria-label="Change tile">
      <div class="ui-dialog-header"><span class="modal-title">Change tile</span></div>
      <div class="ui-dialog-body">
        ${launcherArrange === 'admin' ? `<p class="ui-dialog-message">The group ${escapeHtml(c.name)} is shown in, for everyone who has not arranged their own Home page.</p>` : `<p class="ui-dialog-message">Only on your own Home page. The connection itself is called ${escapeHtml(c.name)}.</p>`}
        <label class="text-sm" for="tile-edit-group">Group</label>
        <select id="tile-edit-group" class="form-input">
          <option value="">Automatic (${escapeHtml(LAUNCHER_BUILTIN[(LAUNCHER_GROUPS.find((g) => g.match(c)) || LAUNCHER_GROUPS[0]).key])})</option>
          ${launcherDraft.groups.map((g) => `<option value="${escapeHtml(g.key)}" ${launcherDraft.assign[id] === g.key ? 'selected' : ''}>${escapeHtml(launcherGroupTitle(g))}</option>`).join('')}
        </select>
        <div class="tile-edit-own" ${launcherArrange === 'admin' ? 'hidden' : ''}>
        <label class="text-sm" for="tile-edit-name">Title</label>
        <input type="text" id="tile-edit-name" class="form-input" maxlength="80" value="${escapeHtml(launcherDraft.names[id] || '')}" placeholder="${escapeHtml(c.name)}" />
        <div class="tile-edit-icon">
          <span id="tile-edit-preview"></span>
          <button type="button" class="btn btn-secondary btn-sm" id="tile-edit-choose">Choose…</button>
          <button type="button" class="btn btn-secondary btn-sm" id="tile-edit-upload">Upload</button>
          <button type="button" class="btn btn-secondary btn-sm" id="tile-edit-default" title="Use the connection's own icon">Default</button>
          <input type="file" id="tile-edit-file" accept="image/png,image/jpeg,image/webp" hidden />
        </div>
        </div>
      </div>
      <div class="ui-dialog-footer">
        <button type="button" class="btn btn-secondary" id="tile-edit-cancel">Cancel</button>
        <button type="button" class="btn btn-accent" id="tile-edit-ok">OK</button>
      </div>
    </div>`;
  document.body.appendChild(overlay);
  const preview = () => {
    document.getElementById('tile-edit-preview').innerHTML = connIconHtml(icon || c.icon, c.protocol, 'conn-icon-lg');
  };
  preview();
  const close = () => overlay.remove();
  overlay.querySelector('#tile-edit-choose').onclick = () => openIconPicker((ref) => { icon = ref; overlay.dataset.dirty = '1'; preview(); }, document.getElementById('tile-edit-name').value || c.name, icon);
  overlay.querySelector('#tile-edit-upload').onclick = () => overlay.querySelector('#tile-edit-file').click();
  overlay.querySelector('#tile-edit-file').onchange = async (e) => {
    const ref = await uploadIconFile(e.target.files && e.target.files[0]);
    e.target.value = '';
    if (ref) { icon = ref; overlay.dataset.dirty = '1'; preview(); }
  };
  overlay.querySelector('#tile-edit-default').onclick = () => { icon = ''; overlay.dataset.dirty = '1'; preview(); };
  overlay.querySelector('#tile-edit-cancel').onclick = close;
  overlay.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); if (e.key === 'Enter' && e.target.id === 'tile-edit-name') overlay.querySelector('#tile-edit-ok').click(); });
  overlay.querySelector('#tile-edit-ok').onclick = () => {
    const name = document.getElementById('tile-edit-name').value.trim();
    if (name && name !== c.name) launcherDraft.names[id] = name.slice(0, 80);
    else delete launcherDraft.names[id];
    if (icon && icon !== c.icon) launcherDraft.icons[id] = icon;
    else delete launcherDraft.icons[id];
    putLauncherTile(id, document.getElementById('tile-edit-group').value);
    close();
    renderLauncher();
  };
  setTimeout(() => document.getElementById(launcherArrange === 'admin' ? 'tile-edit-group' : 'tile-edit-name').focus(), 0);
}

/** Put a tile in a group ('' or its usual group = automatic). */
function putLauncherTile(id, key) {
  const c = (state.connections || []).find((x) => x.id === id);
  const usual = c ? (LAUNCHER_GROUPS.find((g) => g.match(c)) || LAUNCHER_GROUPS[0]).key : '';
  const before = launcherDraft.assign[id] || '';
  if (!key || key === usual) delete launcherDraft.assign[id];
  else launcherDraft.assign[id] = key;
  if ((launcherDraft.assign[id] || '') !== before) launcherDraft.groupsTouched = true;
}

function moveLauncherGroup(key, dir) {
  const list = launcherDraft.groups;
  const i = list.findIndex((g) => g.key === key);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= list.length) return;
  [list[i], list[j]] = [list[j], list[i]];
  launcherDraft.groupsTouched = true;
  renderLauncher();
}

async function removeLauncherGroup(key) {
  const g = launcherDraft.groups.find((x) => x.key === key);
  if (!g || !key.startsWith('g-')) return;
  if (!(await uiConfirm(`Remove the group "${launcherGroupTitle(g)}"? Its tiles go back to their usual group.`, { title: 'Remove group', okText: 'Remove' }))) return;
  launcherDraft.groups = launcherDraft.groups.filter((x) => x.key !== key);
  for (const [id, k] of Object.entries(launcherDraft.assign)) if (k === key) delete launcherDraft.assign[id];
  launcherDraft.groupsTouched = true;
  renderLauncher();
}

function newLauncherGroup() {
  const rand = Math.random().toString(36).slice(2, 10).replace(/[^a-z0-9]/g, '') || 'x';
  const key = `g-${rand}`;
  launcherDraft.groups.push({ key, name: 'New group' });
  launcherDraft.groupsTouched = true;
  renderLauncher();
  editLauncherGroup(key, true);
}

/** Rename a group and choose its icon. `fresh`: just made (Cancel removes it again). */
function editLauncherGroup(key, fresh = false) {
  const g = launcherDraft.groups.find((x) => x.key === key);
  if (!g) return;
  document.getElementById('group-edit')?.remove();
  let icon = g.icon || '';
  const builtin = LAUNCHER_BUILTIN[key];
  const overlay = document.createElement('div');
  overlay.id = 'group-edit';
  overlay.className = 'modal-overlay';
  overlay.style.cssText = 'display:flex; z-index:1400;';
  overlay.innerHTML = `
    <div class="modal-box ui-dialog-box" role="dialog" aria-modal="true" aria-label="Group">
      <div class="ui-dialog-header"><span class="modal-title">${fresh ? 'New group' : 'Group'}</span></div>
      <div class="ui-dialog-body">
        <label class="text-sm" for="group-edit-name">Name</label>
        <input type="text" id="group-edit-name" class="form-input" maxlength="40" value="${escapeHtml(g.name || '')}" placeholder="${escapeHtml(builtin || 'Group name')}" />
        ${builtin ? `<p class="pw-hint">Leave empty for the usual name (${escapeHtml(builtin)}).</p>` : ''}
        <div class="tile-edit-icon">
          <span id="group-edit-preview"></span>
          <button type="button" class="btn btn-secondary btn-sm" id="group-edit-choose">Choose icon…</button>
          <button type="button" class="btn btn-secondary btn-sm" id="group-edit-upload">Upload</button>
          <button type="button" class="btn btn-secondary btn-sm" id="group-edit-none">No icon</button>
          <input type="file" id="group-edit-file" accept="image/png,image/jpeg,image/webp" hidden />
        </div>
      </div>
      <div class="ui-dialog-footer">
        <button type="button" class="btn btn-secondary" id="group-edit-cancel">Cancel</button>
        <button type="button" class="btn btn-accent" id="group-edit-ok">OK</button>
      </div>
    </div>`;
  document.body.appendChild(overlay);
  const preview = () => {
    document.getElementById('group-edit-preview').innerHTML = launcherGroupIconHtml(icon) || '<span class="text-muted text-sm">No icon</span>';
  };
  preview();
  const close = () => {
    overlay.remove();
    if (fresh) {
      launcherDraft.groups = launcherDraft.groups.filter((x) => x.key !== key);
      renderLauncher();
    }
  };
  const changed = () => { overlay.dataset.dirty = '1'; preview(); };
  overlay.querySelector('#group-edit-choose').onclick = () => openIconPicker((ref) => { icon = ref; changed(); }, document.getElementById('group-edit-name').value || builtin || '', icon);
  overlay.querySelector('#group-edit-upload').onclick = () => overlay.querySelector('#group-edit-file').click();
  overlay.querySelector('#group-edit-file').onchange = async (e) => {
    const ref = await uploadIconFile(e.target.files && e.target.files[0]);
    e.target.value = '';
    if (ref) { icon = ref; changed(); }
  };
  overlay.querySelector('#group-edit-none').onclick = () => { icon = ''; changed(); };
  overlay.querySelector('#group-edit-cancel').onclick = close;
  overlay.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.id === 'group-edit-name') overlay.querySelector('#group-edit-ok').click(); });
  overlay.querySelector('#group-edit-ok').onclick = () => {
    const name = document.getElementById('group-edit-name').value.trim().slice(0, 40);
    if (name && name !== builtin) g.name = name;
    else if (builtin) delete g.name;
    else g.name = name || 'Group';
    if (icon) g.icon = icon;
    else delete g.icon;
    launcherDraft.groupsTouched = true;
    fresh = false;
    overlay.remove();
    renderLauncher();
  };
  setTimeout(() => { const n = document.getElementById('group-edit-name'); n.focus(); n.select(); }, 0);
}

async function resetLauncherCustom() {
  if (!(await uiConfirm('Go back to the Home page your administrator set up? Your own order, hidden tiles, titles, icons and look are removed. Pins stay.', { title: 'Reset Home page', okText: 'Reset' }))) return;
  saveLauncherPrefs({ launcher_custom: null });
  if (state.userPrefs) delete state.userPrefs.launcher_custom;
  launcherArrange = false;
  launcherDraft = null;
  showToast('Home page reset', 'success');
  renderLauncher();
}

function cancelLauncherArrange() {
  launcherArrange = false;
  launcherDraft = null;
  renderLauncher();
}

/** Move a tile one place within its group. */
function moveLauncherTile(id, dir) {
  const all = launcherConnections();
  const me = all.find((c) => c.id === id);
  const gs = launcherGroupState();
  const key = launcherGroupOf(me, gs);
  const same = all.filter((c) => launcherGroupOf(c, gs) === key).map((c) => c.id);
  const i = same.indexOf(id);
  const j = i + dir;
  if (j < 0 || j >= same.length) return;
  const order = all.map((c) => c.id);
  const a = order.indexOf(same[i]);
  const b = order.indexOf(same[j]);
  [order[a], order[b]] = [order[b], order[a]];
  launcherDraft.order = order;
  renderLauncher();
}

async function saveLauncherArrange() {
  if (launcherArrange === 'user') {
    const adminHidden = new Set((state.launcher && state.launcher.hidden) || []);
    const hidden = [...launcherDraft.hidden].filter((id) => !adminHidden.has(id));
    const shown = [...adminHidden].filter((id) => !launcherDraft.hidden.has(id));
    const custom = { order: launcherDraft.order, hidden, shown, names: launcherDraft.names, icons: launcherDraft.icons };
    // Keep an own look only once the user changed it, so later changes by the admins still apply.
    const prev = launcherCustom();
    if (launcherDraft.lookTouched || (prev && prev.look)) custom.look = launcherDraft.look;
    // Own groups only once the user changed them, so the admins' groups keep applying.
    if (launcherDraft.groupsTouched || (prev && Array.isArray(prev.groups))) {
      custom.groups = launcherDraft.groups;
      custom.assign = launcherDraft.assign;
    }
    const res = await apiFetch('api/me/preferences', { method: 'PUT', body: JSON.stringify({ launcher_custom: custom }) });
    if (!res.ok) {
      showToast(await readError(res, 'Could not save your Home page'), 'danger');
      return;
    }
    state.userPrefs = await res.json();
    if (!state.userPrefs.launcher_custom) {
      showToast('Your administrator does not let you change your Home page', 'warning');
    } else {
      showToast('Your Home page is saved', 'success');
    }
    launcherArrange = false;
    launcherDraft = null;
    renderLauncher();
    return;
  }
  const body = { order: launcherDraft.order, hidden: [...launcherDraft.hidden], look: launcherDraft.look, groups: launcherDraft.groups, assign: launcherDraft.assign };
  const res = await apiFetch('api/admin/launcher', { method: 'PUT', body: JSON.stringify(body) });
  if (!res.ok) {
    showToast(await readError(res, 'Could not save the Home page'), 'danger');
    return;
  }
  state.launcher = await res.json();
  launcherArrange = false;
  launcherDraft = null;
  showToast('Home page saved for everyone', 'success');
  renderLauncher();
}

// ---- Virtual machines (#9) ----
const VM_STATE_LABELS = { running: 'Running', stopped: 'Stopped', paused: 'Paused', unknown: 'Unknown' };

function connVmLink(c) {
  try {
    const vm = c.settings_json ? JSON.parse(c.settings_json).vm : null;
    return vm && vm.server && vm.vmid ? vm : null;
  } catch (e) {
    return null;
  }
}

function vmStateBadge(c) {
  if (!connVmLink(c)) return '';
  const st = (state.vmStates || {})[c.id];
  if (!st) return '<span class="vm-state" title="Virtual machine: checking…">VM</span>';
  const label = VM_STATE_LABELS[st.state] || st.state;
  const title = st.error ? `Virtual machine: ${st.error}` : `Virtual machine ${st.vm || ''} (${st.vmid}): ${label.toLowerCase()}`;
  return `<span class="vm-state ${escapeHtml(st.state)}" title="${escapeHtml(title)}">${escapeHtml(label)}</span>`;
}

let vmStatesBusy = false;
async function refreshVmStates() {
  if (vmStatesBusy || !(state.connections || []).some(connVmLink)) return;
  vmStatesBusy = true;
  try {
    const res = await apiFetch('api/vm-states');
    if (res.ok) {
      state.vmStates = await res.json();
      renderConnectionsTable();
      if (launcherVisible() && !launcherArrange) renderLauncher();
    }
  } catch (e) {
    // Keep the last known state.
  } finally {
    vmStatesBusy = false;
  }
}

// Refresh while the connections list is open.
setInterval(() => {
  const modal = document.getElementById('connections-modal');
  if (document.visibilityState === 'visible' && ((modal && modal.style.display !== 'none') || launcherVisible())) refreshVmStates();
}, 15000);

// ---- Who is using a connection right now (#45) ----
// Everyone sees that a connection is in use and how many of the sessions are their own;
// admins and the connection's owner also see who and for how long (hover, or tap on touch).
state.inUse = {};
let inUseJson = '{}';
let inUseBusy = false;

/** Sessions of this connection open in this browser tab (panes, tabs and floating windows). */
function localSessionCount(connId) {
  let n = 0;
  for (const list of Object.values(state.paneTabs || {})) {
    n += list.filter((t) => t.socket && t.conn && t.conn.id === connId).length;
  }
  return n;
}

function minutesText(m) {
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  return `${h} h ${m % 60} min`;
}

/** The details shown on hover (and tap): one line per session. */
function inUseDetails(c, u) {
  const lines = [];
  if (u.users) {
    lines.push('In use by:');
    for (const p of u.users) lines.push(`${p.name}${p.you ? ' (you)' : ''}, ${minutesText(p.minutes)}`);
  } else {
    const others = u.count - u.mine;
    lines.push(`In use: ${u.count} session${u.count === 1 ? '' : 's'}`);
    if (u.mine) lines.push(`${u.mine} of them yours, ${others} by others`);
  }
  const elsewhere = u.mine - localSessionCount(c.id);
  if (elsewhere > 0) lines.push(`You have ${elsewhere} session${elsewhere === 1 ? '' : 's'} open in another tab or device`);
  return lines;
}

function inUseBadge(c) {
  const u = (state.inUse || {})[c.id];
  if (!u || !u.count) return '';
  const mineOnly = u.mine === u.count;
  const label = u.count > 1 ? `In use · ${u.count}` : 'In use';
  return `<span class="in-use${mineOnly ? ' mine' : ''}" data-in-use="1" title="${escapeHtml(inUseDetails(c, u).join('\n'))}">${label}</span>`;
}

/** Touch screens have no hover: a tap on the badge shows the details instead of connecting. */
function showInUseDetails(el) {
  showToast(el.title.split('\n').join('; ').replace('In use by:;', 'In use by'), 'info');
}

async function refreshInUse() {
  if (inUseBusy || !state.currentUser) return;
  inUseBusy = true;
  try {
    const res = await apiFetch('api/sessions/active');
    if (res.ok) {
      const data = await res.json();
      const json = JSON.stringify(data);
      if (json !== inUseJson) {
        inUseJson = json;
        state.inUse = data;
        renderConnectionsTable();
        if (launcherVisible() && !launcherArrange) renderLauncher();
      }
    }
  } catch (e) {
    // Keep the last known state.
  } finally {
    inUseBusy = false;
  }
}

// Refresh while Home or the connections list is open.
setInterval(() => {
  const modal = document.getElementById('connections-modal');
  if (document.visibilityState === 'visible' && ((modal && modal.style.display !== 'none') || launcherVisible())) refreshInUse();
}, 15000);

function closeVmPowerMenu() {
  document.getElementById('vm-power-menu')?.remove();
}

function openVmPowerMenu(btn, id) {
  const open = document.getElementById('vm-power-menu');
  closeVmPowerMenu();
  if (open && open.dataset.id === id) return;
  const c = state.connections.find((x) => x.id === id);
  const st = ((state.vmStates || {})[id] || {}).state;
  const item = (action, label, icon, enabled, danger) =>
    `<div class="dropdown-item${danger ? ' danger' : ''}${enabled ? '' : ' disabled'}" data-vm-action="${action}">${icon}<span>${label}</span></div>`;
  const svg = (d) => `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
  const menu = document.createElement('div');
  menu.id = 'vm-power-menu';
  menu.className = 'vm-power-menu';
  menu.dataset.id = id;
  menu.innerHTML = `
    <div class="vm-power-title">${escapeHtml(c ? c.name : 'Virtual machine')}: ${escapeHtml((VM_STATE_LABELS[st] || 'state unknown').toLowerCase())}</div>
    ${item('start', st === 'paused' ? 'Resume' : 'Start', svg('<polygon points="6 4 20 12 6 20 6 4"/>'), st !== 'running')}
    ${item('shutdown', 'Shut down', svg('<path d="M12 2v10"/><path d="M18.4 6.6a9 9 0 1 1-12.77.04"/>'), st !== 'stopped')}
    ${item('reboot', 'Reboot', svg('<path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/>'), st !== 'stopped')}
    ${item('stop', 'Force stop', svg('<rect x="5" y="5" width="14" height="14" rx="1"/>'), st !== 'stopped', true)}`;
  document.body.appendChild(menu);
  const r = btn.getBoundingClientRect();
  const w = menu.offsetWidth;
  if (!r.width) {
    // The button is not on screen (hidden card buttons on phones): centre the menu.
    menu.style.top = `${Math.max(8, (window.innerHeight - menu.offsetHeight) / 2)}px`;
    menu.style.left = `${Math.max(8, (window.innerWidth - w) / 2)}px`;
  } else {
    menu.style.top = `${Math.min(r.bottom + 4, window.innerHeight - menu.offsetHeight - 8)}px`;
    menu.style.left = `${Math.max(8, Math.min(r.right - w, window.innerWidth - w - 8))}px`;
  }
  menu.addEventListener('click', (e) => {
    const it = e.target.closest('[data-vm-action]');
    if (!it || it.classList.contains('disabled')) return;
    closeVmPowerMenu();
    vmPower(id, it.dataset.vmAction);
  });
  setTimeout(() => document.addEventListener('click', function away(e) {
    if (!e.target.closest('#vm-power-menu')) {
      closeVmPowerMenu();
      document.removeEventListener('click', away, true);
    }
  }, true), 0);
}

async function vmPower(id, action) {
  const c = state.connections.find((x) => x.id === id);
  const name = c ? c.name : 'this machine';
  const ask = {
    shutdown: [`Shut down ${name}? Anyone working on it is signed out and unsaved work may be lost.`, 'Shut down'],
    reboot: [`Reboot ${name}? Anyone working on it is disconnected and unsaved work may be lost.`, 'Reboot'],
    stop: [`Force stop ${name}? This is like pulling the power plug: unsaved work is lost. Use it only when Shut down does not work.`, 'Force stop'],
  }[action];
  if (ask && !(await uiConfirm(ask[0], { title: 'Virtual machine', okText: ask[1], danger: true }))) return;
  const res = await apiFetch(`api/connections/${encodeURIComponent(id)}/power`, { method: 'POST', body: JSON.stringify({ action }) });
  const d = await res.json().catch(() => ({}));
  if (!res.ok) {
    showToast(d.error || 'The virtual machine did not respond', 'danger');
    return;
  }
  showToast(d.message || 'Done', 'success');
  // Follow the change for a while.
  [2000, 6000, 15000, 30000, 60000].forEach((ms) => setTimeout(refreshVmStates, ms));
}

// Connection editor: link to a VM (admins).
async function prepareVmFields(vm) {
  const serverSel = document.getElementById('conn-vm-server');
  const vmSel = document.getElementById('conn-vm-id');
  state.vmEditOriginal = vm;
  document.getElementById('conn-vm-start').checked = !vm || vm.start_on_connect !== false;
  document.getElementById('conn-vm-wait').value = vm && vm.wait ? vm.wait : '';
  document.getElementById('conn-vm-idle').value = vm && ['shutdown', 'pause'].includes(vm.idle) ? vm.idle : 'nothing';
  document.getElementById('conn-vm-idle-minutes').value = vm && vm.idle_minutes ? vm.idle_minutes : '';
  serverSel.innerHTML = '<option value="">None</option>';
  vmSel.innerHTML = '';
  vmSel.disabled = true;
  if (state.currentUser?.role !== 'admin') return;
  const res = await apiFetch('api/admin/vm-servers').catch(() => null);
  const servers = res && res.ok ? await res.json() : [];
  serverSel.innerHTML = '<option value="">None</option>' + servers.map((s) => `<option value="${escapeHtml(s.id)}">${escapeHtml(s.name)}</option>`).join('');
  if (vm && !servers.some((s) => s.id === vm.server)) {
    serverSel.insertAdjacentHTML('beforeend', `<option value="${escapeHtml(vm.server)}">Removed server</option>`);
  }
  serverSel.value = vm ? vm.server : '';
  await onVmServerChanged(vm ? vm.vmid : undefined);
}

async function onVmServerChanged(keepVmid) {
  const serverId = document.getElementById('conn-vm-server').value;
  document.getElementById('conn-vm-start-row').style.display = serverId ? '' : 'none';
  document.getElementById('conn-vm-idle-row').style.display = serverId ? '' : 'none';
  const vmSel = document.getElementById('conn-vm-id');
  vmSel.innerHTML = '';
  vmSel.disabled = true;
  if (!serverId) return;
  vmSel.innerHTML = '<option value="">Loading…</option>';
  const res = await apiFetch(`api/admin/vm-servers/${encodeURIComponent(serverId)}/vms`).catch(() => null);
  const list = res && res.ok ? await res.json() : null;
  if (document.getElementById('conn-vm-server').value !== serverId) return;
  if (!list) {
    const why = res ? await readError(res, 'not reachable') : 'not reachable';
    // Keep the saved choice when the server cannot be asked right now.
    vmSel.innerHTML = keepVmid ? `<option value="${keepVmid}">VM ${keepVmid} (server ${escapeHtml(why)})</option>` : `<option value="">Server ${escapeHtml(why)}</option>`;
    vmSel.disabled = !keepVmid;
    return;
  }
  vmSel.innerHTML = '<option value="">Choose a virtual machine</option>' + list
    .map((v) => `<option value="${v.vmid}">${v.vmid} ${escapeHtml(v.name || '')}${v.kind === 'lxc' ? ' (container)' : ''} – ${escapeHtml((VM_STATE_LABELS[v.state] || v.state).toLowerCase())}</option>`)
    .join('');
  if (keepVmid && !list.some((v) => v.vmid === Number(keepVmid))) {
    vmSel.insertAdjacentHTML('beforeend', `<option value="${keepVmid}">VM ${keepVmid} (not found)</option>`);
  }
  vmSel.value = keepVmid ? String(keepVmid) : '';
  vmSel.disabled = false;
}

function vmFieldValue() {
  const proto = document.getElementById('conn-protocol').value;
  if (proto === 'pool' || proto === 'local_pty') return null;
  const server = document.getElementById('conn-vm-server').value;
  const vmid = parseInt(document.getElementById('conn-vm-id').value, 10);
  if (!server || !vmid) return null;
  const wait = parseInt(document.getElementById('conn-vm-wait').value, 10);
  const idle = document.getElementById('conn-vm-idle').value;
  const idleMinutes = parseInt(document.getElementById('conn-vm-idle-minutes').value, 10);
  return {
    server,
    vmid,
    start_on_connect: document.getElementById('conn-vm-start').checked,
    ...(wait ? { wait: Math.min(900, Math.max(30, wait)) } : {}),
    idle: ['shutdown', 'pause'].includes(idle) ? idle : 'nothing',
    ...(idleMinutes ? { idle_minutes: Math.min(1440, Math.max(5, idleMinutes)) } : {}),
  };
}

// ---- Admin > Virtual machines (#9) ----
async function loadAdminVms() {
  const body = document.getElementById('admin-vms-body');
  if (!body) return;
  const res = await apiFetch('api/admin/vm-servers');
  if (!res.ok) return;
  state.adminVmServers = await res.json();
  const rows = state.adminVmServers.map((s) => `
    <tr>
      <td>${escapeHtml(s.name)}</td>
      <td><code>${escapeHtml(s.url)}</code></td>
      <td><code>${escapeHtml(s.token_id)}</code></td>
      <td>${s.fingerprint ? '<span title="Trusted by its fingerprint">Trusted by you</span>' : 'Checked normally'}</td>
      <td class="table-actions">
        <button class="btn btn-secondary btn-sm" onclick="openVmServerForm('${escapeHtml(s.id)}')">Edit</button>
        <button class="btn btn-danger btn-sm" onclick="deleteVmServer('${escapeHtml(s.id)}')">Remove</button>
      </td>
    </tr>`).join('');
  body.innerHTML = `
    <p class="pw-hint" style="margin:0 0 8px;">Remote can show whether a virtual machine is running and start or stop it. Add the Proxmox server here, then link a connection to its virtual machine in the connection editor (General tab).</p>
    ${state.adminVmServers.length ? `<table class="data-table"><thead><tr><th>Name</th><th>Address</th><th>API token</th><th>Certificate</th><th>Actions</th></tr></thead><tbody>${rows}</tbody></table>` : '<div class="dir-empty">No Proxmox servers yet.</div>'}
    <div id="vm-server-form"></div>
    <div class="settings-section-title">Setting up the API token in Proxmox</div>
    <ol class="vm-howto">
      <li>Datacenter &gt; Permissions &gt; Roles: create a role, for example <code>RemoteVM</code>, with the privileges <code>VM.Audit</code> (see virtual machines) and <code>VM.PowerMgmt</code> (start and stop them). Nothing more is needed.</li>
      <li>Datacenter &gt; Permissions &gt; Users: add a user for Remote, for example <code>remote</code> in the realm <code>pve</code>. It needs no password.</li>
      <li>Datacenter &gt; Permissions &gt; API Tokens: add a token for that user, for example <code>remote</code>, with privilege separation on. Copy the secret: Proxmox shows it only once.</li>
      <li>Datacenter &gt; Permissions: add the role on the path <code>/vms</code> twice, once for the user and once for the token (with privilege separation, the token gets only what both have). To limit Remote to some VMs, use a pool or <code>/vms/100</code> instead of <code>/vms</code>.</li>
    </ol>`;
}

function openVmServerForm(id) {
  if (!document.getElementById('admin-vms-body').innerHTML) return;
  const s = id ? (state.adminVmServers || []).find((x) => x.id === id) : null;
  const v = (x) => escapeHtml(x == null ? '' : String(x));
  const box = document.getElementById('vm-server-form');
  box.dataset.id = s ? s.id : '';
  box.dataset.fingerprint = s && s.fingerprint ? s.fingerprint : '';
  box.innerHTML = `
    <div class="settings-section-title">${s ? `Edit ${v(s.name)}` : 'Add a Proxmox server'}</div>
    <div class="sec-row">
      <div class="sec-label">Name<div class="pw-hint">How the server is called in Remote.</div></div>
      <input type="text" id="vms-name" class="form-input mail-wide" value="${v(s && s.name)}" placeholder="Proxmox" spellcheck="false"/>
    </div>
    <div class="sec-row">
      <div class="sec-label">Address<div class="pw-hint">For example pve.example.local or 10.0.0.5. Port 8006 unless you give another one.</div></div>
      <input type="text" id="vms-url" class="form-input mail-wide" value="${v(s && s.url)}" placeholder="pve.example.local" spellcheck="false"/>
    </div>
    <div class="sec-row">
      <div class="sec-label">API token<div class="pw-hint">The token ID (user@realm!name) and its secret. The secret is stored encrypted.</div></div>
      <div class="sec-field"><input type="text" id="vms-token-id" class="form-input mail-wide" value="${v(s && s.token_id)}" placeholder="remote@pve!remote" autocomplete="off" spellcheck="false"/><input type="password" id="vms-token-secret" class="form-input mail-wide" placeholder="${s && s.has_secret ? 'Saved (leave empty to keep)' : 'Secret'}" autocomplete="new-password"/></div>
    </div>
    <div class="sec-row">
      <div class="sec-label">Certificate</div>
      <div class="sec-field" id="vms-cert"></div>
    </div>
    <div class="sec-actions">
      <span class="pw-error" id="vms-error"></span>
      <button type="button" class="btn btn-secondary btn-sm" onclick="document.getElementById('vm-server-form').innerHTML=''">Cancel</button>
      <button type="button" class="btn btn-secondary btn-sm" id="vms-test-btn" onclick="testVmServer()">Test</button>
      <button type="button" class="btn btn-accent btn-sm" onclick="saveVmServer()">Save</button>
    </div>
    <div id="vms-test-result" class="dir-test-result" style="display:none;"></div>`;
  renderVmCert();
  box.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  document.getElementById('vms-name').focus();
}

function renderVmCert() {
  const box = document.getElementById('vm-server-form');
  const fp = box.dataset.fingerprint;
  document.getElementById('vms-cert').innerHTML = fp
    ? `<span class="text-sm">Trusted by its fingerprint <code class="vm-fp">${escapeHtml(fp)}</code></span> <button type="button" class="btn btn-secondary btn-sm" onclick="trustVmCert('')">Stop trusting</button>`
    : '<span class="text-sm text-muted">Checked the normal way. For a server with its own certificate, press Test and trust it.</span>';
}

function trustVmCert(fp) {
  document.getElementById('vm-server-form').dataset.fingerprint = fp;
  renderVmCert();
  if (fp) testVmServer();
}

function vmServerFormBody() {
  return {
    name: document.getElementById('vms-name').value.trim(),
    url: document.getElementById('vms-url').value.trim(),
    token_id: document.getElementById('vms-token-id').value.trim(),
    token_secret: document.getElementById('vms-token-secret').value || null,
    fingerprint: document.getElementById('vm-server-form').dataset.fingerprint || null,
  };
}

async function testVmServer() {
  const btn = document.getElementById('vms-test-btn');
  const out = document.getElementById('vms-test-result');
  const id = document.getElementById('vm-server-form').dataset.id || null;
  btn.disabled = true;
  btn.textContent = 'Testing…';
  out.style.display = '';
  out.innerHTML = '<span class="text-muted">Contacting Proxmox…</span>';
  try {
    const res = await apiFetch('api/admin/vm-servers/test', { method: 'POST', body: JSON.stringify({ id, server: vmServerFormBody() }) });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) {
      out.innerHTML = `<div class="dir-step bad">${escapeHtml(d.error || 'The test could not run')}</div>`;
      return;
    }
    out.innerHTML = (d.steps || []).map((s) => `<div class="dir-step ${s.ok ? 'good' : 'bad'}">${s.ok ? '✓' : '✗'} ${escapeHtml(s.text)}</div>`).join('')
      + (d.fingerprint ? `<div class="vm-trust"><span class="text-sm">Certificate fingerprint (SHA-256):</span> <code class="vm-fp">${escapeHtml(d.fingerprint)}</code> <button type="button" class="btn btn-secondary btn-sm" onclick="trustVmCert('${escapeHtml(d.fingerprint)}')">Trust this certificate</button></div>` : '');
  } catch (e) {
    out.innerHTML = '<div class="dir-step bad">Server connection error</div>';
  } finally {
    btn.disabled = false;
    btn.textContent = 'Test';
  }
}

async function saveVmServer() {
  const errEl = document.getElementById('vms-error');
  const id = document.getElementById('vm-server-form').dataset.id;
  errEl.textContent = '';
  const res = await apiFetch(id ? `api/admin/vm-servers/${encodeURIComponent(id)}` : 'api/admin/vm-servers', {
    method: id ? 'PUT' : 'POST',
    body: JSON.stringify(vmServerFormBody()),
  });
  const d = await res.json().catch(() => ({}));
  if (!res.ok) {
    errEl.textContent = d.error || 'Could not save';
    return;
  }
  showToast('Proxmox server saved', 'success');
  loadAdminVms();
}

async function deleteVmServer(id) {
  const s = (state.adminVmServers || []).find((x) => x.id === id);
  if (!(await uiConfirm(`Remove ${s ? s.name : 'this server'}? Connections linked to its virtual machines keep working, but no longer show the power state or power buttons.`, { title: 'Remove Proxmox server', okText: 'Remove', danger: true }))) return;
  const res = await apiFetch(`api/admin/vm-servers/${encodeURIComponent(id)}`, { method: 'DELETE' });
  if (res.ok) {
    showToast('Proxmox server removed', 'success');
    loadAdminVms();
  } else {
    showToast(await readError(res, 'Could not remove'), 'danger');
  }
}

// ---- Admin > Email ----
// ---- Admin > Directory (LDAP / Active Directory sign-in, #34) ----
const DIRECTORY_PRESETS = {
  ad: {
    user_filter: '(&(objectCategory=person)(objectClass=user)(|(sAMAccountName={username})(userPrincipalName={username})))',
    username_attr: 'sAMAccountName', name_attr: 'displayName', email_attr: 'mail',
  },
  ldap: {
    user_filter: '(&(objectClass=inetOrgPerson)(uid={username}))',
    username_attr: 'uid', name_attr: 'cn', email_attr: 'mail',
  },
};

async function loadAdminDirectory() {
  const body = document.getElementById('admin-directory-body');
  if (!body) return;
  const res = await apiFetch('api/admin/directory');
  if (!res.ok) return;
  const s = await res.json();
  const v = (x) => escapeHtml(x == null ? '' : String(x));
  const opt = (val, cur, label) => `<option value="${val}" ${val === cur ? 'selected' : ''}>${label}</option>`;
  body.innerHTML = `
    <p class="pw-hint" style="margin:0 0 6px;">People sign in with their directory account (Active Directory or another LDAP server) in the normal login form. Their Remote account is made at the first sign-in, and the role follows their directory groups at every sign-in. Local accounts keep working, also when the directory cannot be reached.</p>
    <div class="sec-row">
      <div class="sec-label">Directory sign-in</div>
      <label class="pw-check"><input type="checkbox" id="dir-enabled" ${s.enabled ? 'checked' : ''}/> <span>Allow signing in with directory accounts</span></label>
    </div>
    <div class="sec-row">
      <div class="sec-label">Type<div class="pw-hint">Active Directory also follows groups inside groups and refuses accounts disabled in the directory. The buttons fill in the usual search settings.</div></div>
      <div class="sec-field">
        <select id="dir-kind" class="form-input sec-select">${opt('ad', s.kind, 'Active Directory')}${opt('ldap', s.kind, 'OpenLDAP / other LDAP')}</select>
        <button type="button" class="btn btn-secondary btn-sm" onclick="applyDirectoryPreset()">Use usual settings</button>
      </div>
    </div>
    <div class="settings-section-title">Server</div>
    <div class="sec-row">
      <div class="sec-label">Server and port<div class="pw-hint">For example dc1.example.local. Leave the port empty for the usual one (636 for LDAPS, 389 otherwise).</div></div>
      <div class="sec-field"><input type="text" id="dir-host" class="form-input mail-wide" value="${v(s.host)}" placeholder="dc1.example.local" spellcheck="false"/><input type="number" id="dir-port" class="form-input" value="${s.port || ''}" placeholder="636" min="1" max="65535"/></div>
    </div>
    <div class="sec-row">
      <div class="sec-label">Connection<div class="pw-hint">LDAPS or StartTLS keep passwords encrypted on the way. Without encryption, passwords cross the network readable.</div></div>
      <select id="dir-security" class="form-input sec-select">${opt('ldaps', s.security, 'LDAPS (encrypted)')}${opt('starttls', s.security, 'StartTLS (encrypted)')}${opt('none', s.security, 'None (not encrypted)')}</select>
    </div>
    <div class="sec-row">
      <div class="sec-label">Certificate<div class="pw-hint">Turn off only for a server with a self-made certificate on your own network.</div></div>
      <label class="pw-check"><input type="checkbox" id="dir-verify" ${s.verify_cert ? 'checked' : ''}/> <span>Check the server's certificate</span></label>
    </div>
    <div class="sec-row">
      <div class="sec-label">Service account<div class="pw-hint">The account Remote uses to look people up, for example remote-svc@example.local or a full DN. Leave empty for anonymous look-ups. The password is stored encrypted.</div></div>
      <div class="sec-field"><input type="text" id="dir-bind-dn" class="form-input mail-wide" value="${v(s.bind_dn)}" placeholder="remote-svc@example.local" autocomplete="off" spellcheck="false"/><input type="password" id="dir-bind-pass" class="form-input mail-wide" placeholder="${s.has_password ? 'Saved (leave empty to keep)' : 'Password'}" autocomplete="new-password"/></div>
    </div>
    <div class="settings-section-title">People</div>
    <div class="sec-row">
      <div class="sec-label">Where to look<div class="pw-hint">For example DC=example,DC=local, or a narrower OU.</div></div>
      <input type="text" id="dir-user-base" class="form-input dir-wide" value="${v(s.user_base)}" placeholder="DC=example,DC=local" spellcheck="false"/>
    </div>
    <div class="sec-row">
      <div class="sec-label">User filter<div class="pw-hint">{username} is the name typed at sign-in.</div></div>
      <input type="text" id="dir-user-filter" class="form-input dir-wide dir-mono" value="${v(s.user_filter)}" spellcheck="false"/>
    </div>
    <div class="sec-row">
      <div class="sec-label">Attributes<div class="pw-hint">Which attributes hold the username, the full name and the email address.</div></div>
      <div class="sec-field"><input type="text" id="dir-attr-user" class="form-input dir-attr" value="${v(s.username_attr)}" placeholder="username" spellcheck="false" title="Username"/><input type="text" id="dir-attr-name" class="form-input dir-attr" value="${v(s.name_attr)}" placeholder="full name" spellcheck="false" title="Full name"/><input type="text" id="dir-attr-mail" class="form-input dir-attr" value="${v(s.email_attr)}" placeholder="email" spellcheck="false" title="Email"/></div>
    </div>
    <div class="settings-section-title">Groups and roles</div>
    <div class="sec-row">
      <div class="sec-label">Where to look for groups<div class="pw-hint">Leave empty to look in the same place as people.</div></div>
      <input type="text" id="dir-group-base" class="form-input dir-wide" value="${v(s.group_base)}" placeholder="Same as people" spellcheck="false"/>
    </div>
    <div class="sec-row">
      <div class="sec-label">Admin and Operator<div class="pw-hint">Members of these directory groups get that role (group name or full DN).</div></div>
      <div class="sec-field"><input type="text" id="dir-admin-group" class="form-input mail-wide" value="${v(s.admin_group)}" placeholder="Admin group" spellcheck="false"/><input type="text" id="dir-operator-group" class="form-input mail-wide" value="${v(s.operator_group)}" placeholder="Operator group" spellcheck="false"/></div>
    </div>
    <div class="sec-row">
      <div class="sec-label">Everyone else</div>
      <select id="dir-default-role" class="form-input sec-select">${opt('viewer', s.default_role, 'Viewer')}${opt('operator', s.default_role, 'Operator')}${opt('admin', s.default_role, 'Admin')}</select>
    </div>
    <div class="sec-row">
      <div class="sec-label">Only this group may sign in<div class="pw-hint">Leave empty to let everyone the user filter finds sign in.</div></div>
      <input type="text" id="dir-required-group" class="form-input mail-wide" value="${v(s.required_group)}" placeholder="Optional" spellcheck="false"/>
    </div>
    <div class="sec-actions">
      <span class="pw-error" id="dir-error"></span>
      <button type="button" class="btn btn-accent btn-sm" onclick="saveDirectorySettings()">Save</button>
    </div>
    <div class="settings-section-title">Test</div>
    <div class="sec-row">
      <div class="sec-label">Test the settings<div class="pw-hint">Uses the form as it is now, saved or not. Add a username (and password) to also check finding that person, their groups and the role they would get.</div></div>
      <div class="sec-field"><input type="text" id="dir-test-user" class="form-input mail-wide" placeholder="Username (optional)" autocomplete="off" spellcheck="false"/><input type="password" id="dir-test-pass" class="form-input mail-wide" placeholder="Password (optional)" autocomplete="new-password"/><button type="button" class="btn btn-secondary btn-sm" id="dir-test-btn" onclick="testDirectorySettings()">Test</button></div>
    </div>
    <div id="dir-test-result" class="dir-test-result" style="display:none;"></div>`;
}

function applyDirectoryPreset() {
  const p = DIRECTORY_PRESETS[document.getElementById('dir-kind').value];
  document.getElementById('dir-user-filter').value = p.user_filter;
  document.getElementById('dir-attr-user').value = p.username_attr;
  document.getElementById('dir-attr-name').value = p.name_attr;
  document.getElementById('dir-attr-mail').value = p.email_attr;
}

function directoryForm() {
  const pass = document.getElementById('dir-bind-pass').value;
  const bindDn = document.getElementById('dir-bind-dn').value.trim();
  return {
    enabled: document.getElementById('dir-enabled').checked,
    kind: document.getElementById('dir-kind').value,
    host: document.getElementById('dir-host').value.trim(),
    port: parseInt(document.getElementById('dir-port').value, 10) || 0,
    security: document.getElementById('dir-security').value,
    verify_cert: document.getElementById('dir-verify').checked,
    bind_dn: bindDn,
    // Empty keeps the saved password; no service account means no password.
    bind_password: !bindDn ? '' : (pass ? pass : null),
    user_base: document.getElementById('dir-user-base').value.trim(),
    user_filter: document.getElementById('dir-user-filter').value.trim(),
    username_attr: document.getElementById('dir-attr-user').value.trim(),
    name_attr: document.getElementById('dir-attr-name').value.trim(),
    email_attr: document.getElementById('dir-attr-mail').value.trim(),
    group_base: document.getElementById('dir-group-base').value.trim(),
    admin_group: document.getElementById('dir-admin-group').value.trim(),
    operator_group: document.getElementById('dir-operator-group').value.trim(),
    required_group: document.getElementById('dir-required-group').value.trim(),
    default_role: document.getElementById('dir-default-role').value,
  };
}

async function saveDirectorySettings() {
  const errEl = document.getElementById('dir-error');
  const body = directoryForm();
  if (body.enabled && body.security === 'none'
    && !(await uiConfirm('Without LDAPS or StartTLS, passwords cross the network readable. Save anyway?', { title: 'Not encrypted', okText: 'Save', danger: true }))) {
    return;
  }
  errEl.textContent = '';
  const res = await apiFetch('api/admin/directory', { method: 'PUT', body: JSON.stringify(body) });
  const d = await res.json().catch(() => ({}));
  if (!res.ok) {
    errEl.textContent = d.error || 'Could not save';
    return;
  }
  showToast('Directory settings saved', 'success');
  loadAdminDirectory();
}

async function testDirectorySettings() {
  const btn = document.getElementById('dir-test-btn');
  const out = document.getElementById('dir-test-result');
  btn.disabled = true;
  btn.textContent = 'Testing…';
  out.style.display = '';
  out.innerHTML = '<span class="text-muted">Contacting the directory…</span>';
  try {
    const res = await apiFetch('api/admin/directory/test', {
      method: 'POST',
      body: JSON.stringify({
        settings: directoryForm(),
        username: document.getElementById('dir-test-user').value.trim() || null,
        password: document.getElementById('dir-test-pass').value || null,
      }),
    });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) {
      out.innerHTML = `<div class="dir-step bad">${escapeHtml(d.error || 'The test could not run')}</div>`;
      return;
    }
    out.innerHTML = (d.steps || []).map((s) => `<div class="dir-step ${s.ok ? 'good' : 'bad'}">${s.ok ? '✓' : '✗'} ${escapeHtml(s.text)}</div>`).join('');
  } catch (e) {
    out.innerHTML = '<div class="dir-step bad">Server connection error</div>';
  } finally {
    btn.disabled = false;
    btn.textContent = 'Test';
  }
}

async function loadAdminEmail() {
  const body = document.getElementById('admin-email-body');
  if (!body) return;
  const res = await apiFetch('api/admin/email');
  if (!res.ok) return;
  const s = await res.json();
  const v = (x) => escapeHtml(x == null ? '' : String(x));
  body.innerHTML = `
    <p class="pw-hint" style="margin:0 0 6px;">With email set up, people can reset a forgotten password themselves, admins can send set-your-password links, and users are told about important changes to their account.</p>
    <div class="sec-row">
      <div class="sec-label">Email<div class="pw-hint">${s.ready ? 'Set up and switched on.' : 'Off until switched on here.'}</div></div>
      <label class="pw-check"><input type="checkbox" id="mail-enabled" ${s.enabled ? 'checked' : ''}/> <span>Send email</span></label>
    </div>
    <div class="settings-section-title">Mail server</div>
    <div class="sec-row">
      <div class="sec-label">Server and port<div class="pw-hint">For example smtp.gmail.com, or your provider's SMTP server.</div></div>
      <div class="sec-field"><input type="text" id="mail-host" class="form-input mail-wide" value="${v(s.host)}" placeholder="smtp.example.com" spellcheck="false"/><input type="number" id="mail-port" class="form-input" value="${s.port || ''}" placeholder="587" min="1" max="65535"/></div>
    </div>
    <div class="sec-row">
      <div class="sec-label">Encryption<div class="pw-hint">STARTTLS normally uses port 587, TLS port 465.</div></div>
      <select id="mail-security" class="form-input sec-select">
        <option value="starttls" ${s.security === 'starttls' ? 'selected' : ''}>STARTTLS</option>
        <option value="tls" ${s.security === 'tls' ? 'selected' : ''}>TLS</option>
        <option value="none" ${s.security === 'none' ? 'selected' : ''}>None (local relay only)</option>
      </select>
    </div>
    <div class="sec-row">
      <div class="sec-label">Login<div class="pw-hint">Leave empty if the server needs no login. The password is stored encrypted.</div></div>
      <div class="sec-field"><input type="text" id="mail-user" class="form-input mail-wide" value="${v(s.username)}" placeholder="Username" autocomplete="off" spellcheck="false"/><input type="password" id="mail-pass" class="form-input mail-wide" placeholder="${s.has_password ? 'Saved (leave empty to keep)' : 'Password'}" autocomplete="new-password"/></div>
    </div>
    <div class="settings-section-title">Sender and links</div>
    <div class="sec-row">
      <div class="sec-label">From</div>
      <div class="sec-field"><input type="text" id="mail-from-name" class="form-input mail-wide" value="${v(s.from_name)}" placeholder="Remote"/><input type="email" id="mail-from" class="form-input mail-wide" value="${v(s.from_address)}" placeholder="remote@example.com"/></div>
    </div>
    <div class="sec-row">
      <div class="sec-label">Remote's public address<div class="pw-hint">The address people open Remote at; links in emails point here.</div></div>
      <input type="url" id="mail-public-url" class="form-input" value="${v(s.public_url)}" placeholder="https://remote.example.com" spellcheck="false"/>
    </div>
    <div class="sec-actions">
      <span class="pw-error" id="mail-error"></span>
      <button type="button" class="btn btn-accent btn-sm" onclick="saveEmailSettings()">Save</button>
    </div>
    <div class="settings-section-title">Test</div>
    <div class="sec-row">
      <div class="sec-label">Send a test email<div class="pw-hint">Save first. Leave empty to send to your own address.</div></div>
      <div class="sec-field"><input type="email" id="mail-test-to" class="form-input mail-wide" placeholder="${v(state.currentUser && state.currentUser.email) || 'you@example.com'}"/><button type="button" class="btn btn-secondary btn-sm" id="mail-test-btn" onclick="sendTestEmail()">Send test</button></div>
    </div>`;
}

async function saveEmailSettings() {
  const errEl = document.getElementById('mail-error');
  const pass = document.getElementById('mail-pass').value;
  const body = {
    enabled: document.getElementById('mail-enabled').checked,
    host: document.getElementById('mail-host').value.trim(),
    port: parseInt(document.getElementById('mail-port').value, 10) || 0,
    security: document.getElementById('mail-security').value,
    username: document.getElementById('mail-user').value.trim(),
    password: pass ? pass : null,
    from_name: document.getElementById('mail-from-name').value.trim(),
    from_address: document.getElementById('mail-from').value.trim(),
    public_url: document.getElementById('mail-public-url').value.trim(),
  };
  if (!body.username) body.password = '';
  errEl.textContent = '';
  const res = await apiFetch('api/admin/email', { method: 'PUT', body: JSON.stringify(body) });
  const d = await res.json().catch(() => ({}));
  if (!res.ok) {
    errEl.textContent = d.error || 'Could not save';
    return;
  }
  state.emailReady = !!d.ready;
  showToast('Email settings saved', 'success');
  loadAdminEmail();
}

async function sendTestEmail() {
  const btn = document.getElementById('mail-test-btn');
  btn.disabled = true;
  btn.textContent = 'Sending…';
  try {
    const res = await apiFetch('api/admin/email/test', { method: 'POST', body: JSON.stringify({ to: document.getElementById('mail-test-to').value.trim() || null }) });
    const d = await res.json().catch(() => ({}));
    showToast(res.ok ? d.message : (d.error || 'Sending failed'), res.ok ? 'success' : 'danger');
  } finally {
    btn.disabled = false;
    btn.textContent = 'Send test';
  }
}


// ================= Help center (#48) =================
// The guides in docs/ are built into Remote and shown here, with search over all of them,
// keyboard shortcuts, browser setup and support details. Links in the guides to other
// guides stay inside the Help center.

const help = { guides: null, docs: {}, current: null, searchTimer: null };

/** Which guide (and section) the "?" on an Admin page opens. */
const ADMIN_HELP = {
  users: ['best-practices', 'accounts-and-roles'],
  connections: ['getting-started', '3-add-your-first-connection'],
  activity: ['best-practices', 'keeping-an-eye-on-it'],
  recordings: ['best-practices', 'connections'],
  security: ['best-practices', 'signing-in'],
  directory: ['best-practices', 'accounts-and-roles'],
  vms: ['virtual-machines', ''],
  webapps: ['web-apps', ''],
  email: ['best-practices', 'checklist'],
  branding: ['getting-started', '7-optional-extras'],
  server: ['best-practices', 'backups'],
};

const HELP_ICON_Q = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>';

async function loadHelpGuides() {
  if (help.guides) return help.guides;
  try {
    const res = await apiFetch('api/help');
    help.guides = res.ok ? (await res.json()).guides || [] : [];
  } catch (e) {
    help.guides = [];
  }
  return help.guides;
}

async function loadHelpDoc(slug) {
  if (help.docs[slug] != null) return help.docs[slug];
  const res = await apiFetch(`api/help/${encodeURIComponent(slug)}`);
  if (!res.ok) throw new Error(await readError(res, 'This guide could not be loaded'));
  help.docs[slug] = await res.text();
  return help.docs[slug];
}

function helpTitle(slug) {
  const g = (help.guides || []).find((x) => x.slug === slug);
  return g ? g.title : slug;
}

/** Open the Help center, on a page or a guide (and a section of it). */
async function openHelpCenter(page = 'start') {
  const menu = document.getElementById('profile-dropdown-menu');
  if (menu) { menu.classList.remove('active'); menu.style.display = 'none'; }
  const overlay = document.getElementById('help-panel');
  if (!overlay) return;
  const wasOpen = overlay.style.display === 'flex';
  overlay.style.display = 'flex';
  if (!wasOpen) document.getElementById('help-panel-box').style.transform = '';
  await loadHelpGuides();
  renderHelpNav();
  if (help.guides.some((g) => g.slug === page)) return openHelp(page);
  showHelpPage(page);
}

function closeHelpCenter() {
  const overlay = document.getElementById('help-panel');
  if (overlay) overlay.style.display = 'none';
}

/** Open a guide inside the Help center, optionally at a section ("anchor"). */
async function openHelp(slug, anchor = '') {
  const overlay = document.getElementById('help-panel');
  if (overlay.style.display !== 'flex') {
    overlay.style.display = 'flex';
    document.getElementById('help-panel-box').style.transform = '';
  }
  await loadHelpGuides();
  renderHelpNav();
  showHelpPage('guide', slug);
  const box = document.getElementById('help-doc');
  box.innerHTML = '<p class="pw-hint">Loading…</p>';
  try {
    const md = await loadHelpDoc(slug);
    box.innerHTML = mdToHtml(md);
  } catch (e) {
    box.innerHTML = `<p class="pw-error">${escapeHtml(e.message)}</p>`;
    return;
  }
  help.current = slug;
  const content = document.getElementById('help-panel-content');
  const target = anchor ? box.querySelector(`[id="${CSS.escape(anchor)}"]`) : null;
  if (target) {
    target.scrollIntoView({ block: 'start' });
    target.classList.add('help-flash');
    setTimeout(() => target.classList.remove('help-flash'), 1600);
  } else {
    content.scrollTop = 0;
  }
}

function showHelpPage(page, guide = null) {
  const overlay = document.getElementById('help-panel');
  overlay.querySelectorAll('.panel-page').forEach((p) => p.classList.toggle('active', p.dataset.page === page));
  overlay.querySelectorAll('.panel-nav-btn').forEach((b) => {
    b.classList.toggle('active', guide ? b.dataset.helpGuide === guide : b.dataset.helpPage === page);
  });
  if (page !== 'search') document.getElementById('help-panel-search').value = '';
  if (page === 'start') renderHelpStart();
  if (page === 'shortcuts') renderHelpShortcuts();
  if (page === 'support') renderHelpSupport();
  if (page === 'browser') {
    const tag = document.getElementById('help-origin-tag');
    if (tag) tag.textContent = window.location.origin;
  }
  if (page !== 'guide') document.getElementById('help-panel-content').scrollTop = 0;
}

function renderHelpNav() {
  const nav = document.getElementById('help-panel-nav');
  const guides = help.guides || [];
  const btn = (attrs, label) => `<button type="button" class="panel-nav-btn" ${attrs}>${escapeHtml(label)}</button>`;
  const userGuides = guides.filter((g) => !g.admin);
  const adminGuides = guides.filter((g) => g.admin);
  nav.innerHTML = [
    btn('data-help-page="start"', 'Getting started'),
    ...userGuides.map((g) => btn(`data-help-guide="${escapeHtml(g.slug)}"`, g.title)),
    btn('data-help-page="shortcuts"', 'Keyboard shortcuts'),
    btn('data-help-page="browser"', 'Browser setup'),
    adminGuides.length ? '<div class="help-nav-title">For administrators</div>' : '',
    ...adminGuides.map((g) => btn(`data-help-guide="${escapeHtml(g.slug)}"`, g.title)),
    '<div class="help-nav-sep"></div>',
    btn('data-help-page="support"', 'Support'),
  ].join('');
  const active = document.querySelector('#help-panel .panel-page.active');
  const page = active ? active.dataset.page : 'start';
  nav.querySelectorAll('.panel-nav-btn').forEach((b) => b.classList.toggle('active', page === 'guide' ? b.dataset.helpGuide === help.current : b.dataset.helpPage === page));
}

function renderHelpStart() {
  const guides = help.guides || [];
  const card = (action, title, text) => `<button type="button" class="help-card" ${action}><b>${escapeHtml(title)}</b><span>${escapeHtml(text)}</span></button>`;
  const has = (slug) => guides.some((g) => g.slug === slug);
  const cards = [
    has('using-remote') ? card('data-help-guide="using-remote"', 'Using Remote', 'Home, sessions, panes, tabs, clipboard, files, phones and tablets.') : '',
    has('troubleshooting') ? card('data-help-guide="troubleshooting"', 'Troubleshooting', 'Common problems and what to do about them.') : '',
    has('video') ? card('data-help-guide="video"', 'Video and graphics cards', 'Smooth video in remote desktops, and using a graphics card.') : '',
    card('data-help-page="shortcuts"', 'Keyboard shortcuts', 'Layouts, full screen, clipboard and more.'),
    card('data-help-page="support"', 'Support', 'Version, details for a bug report, where to ask.'),
    has('getting-started') ? card('data-help-guide="getting-started"', 'Setting up Remote', 'Install, first connection, https, adding people.') : '',
    has('docker') ? card('data-help-guide="docker"', 'Docker', 'Compose, backups, updates, logs and troubleshooting.') : '',
    has('install-lxc') ? card('data-help-guide="install-lxc"', 'Proxmox and Linux install', 'One command: a Proxmox container, or a service on Debian or Ubuntu.') : '',
    has('best-practices') ? card('data-help-guide="best-practices"', 'Running Remote well', 'Security, backups, updates, monitoring and sizing.') : '',
  ];
  document.getElementById('help-start-cards').innerHTML = cards.join('');
}

function renderHelpShortcuts() {
  const box = document.getElementById('help-shortcuts');
  const table = document.querySelector('#settings-panel section[data-page="shortcuts"] table');
  box.innerHTML = '';
  if (table) box.appendChild(table.cloneNode(true));
  box.insertAdjacentHTML('beforeend', `<table class="data-table shortcuts-table help-more-keys"><tbody>
    <tr><td><kbd>Alt</kbd> + <kbd>T</kbd></td><td>Show or hide the toolbar in full window or full screen</td></tr>
    <tr><td><kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>V</kbd></td><td>Clipboard drawer</td></tr>
    <tr><td><kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>+</kbd> / <kbd>−</kbd> / <kbd>0</kbd></td><td>Terminal text size</td></tr>
    <tr><td>Typing in the connections list or on Home</td><td>Search; <kbd>Enter</kbd> opens the best match</td></tr>
  </tbody></table>`);
}

/** Details someone can paste into a bug report or a message to their administrator. */
async function helpSupportDetails() {
  let v = {};
  try { v = await (await fetch('api/version')).json(); } catch (e) {}
  const touch = isTouchDevice();
  return [
    `Remote ${v.version || '?'} (build ${v.build_number || '?'}, commit ${v.build_commit || '?'})`,
    `Browser: ${navigator.userAgent}`,
    `Screen: ${screen.width}x${screen.height} @${window.devicePixelRatio || 1}x, window ${window.innerWidth}x${window.innerHeight}${touch ? ', touch screen' : ''}`,
    `Address: ${location.protocol === 'https:' ? 'https' : 'http'}${location.pathname !== '/' ? ', under a sub-path' : ''}`,
    `Theme: ${remoteIsDark() ? 'dark' : 'light'}; language ${navigator.language}; time zone ${Intl.DateTimeFormat().resolvedOptions().timeZone || '?'}`,
    `Role: ${(state.currentUser && state.currentUser.role) || '?'}`,
  ].join('\n');
}

async function renderHelpSupport() {
  const box = document.getElementById('help-support');
  const details = await helpSupportDetails();
  box.innerHTML = `
    <p class="pw-hint" style="margin-top:0;">Something not working? Look in <a href="#" data-help-guide="troubleshooting">Troubleshooting</a> first. To ask for help, include the details below: they say which version and browser you use, and nothing else.</p>
    <pre class="help-details" id="help-support-details">${escapeHtml(details)}</pre>
    <div class="help-support-actions">
      <button type="button" class="btn btn-accent btn-sm" id="help-copy-details">Copy details</button>
    </div>
    <div class="settings-section-title">Where to ask</div>
    <ul class="help-links">
      <li><b>Your administrator</b>: for access, passwords and connections on this server.</li>
      <li><a href="https://github.com/Woofson/remote/issues" target="_blank" rel="noopener">Report a problem or suggest an idea</a> on GitHub (public).</li>
      <li><a href="mailto:labs@boop.no">labs@boop.no</a>: contact the maker of Remote.</li>
      <li><a href="https://github.com/Woofson/remote/blob/main/CHANGELOG.md" target="_blank" rel="noopener">What changed in each version</a> (changelog).</li>
      <li><a href="https://ko-fi.com/J7P327BXTR" target="_blank" rel="noopener">Support Remote on Ko-fi</a>: Remote stays free and open source.</li>
    </ul>`;
  box.querySelector('#help-copy-details').addEventListener('click', () => copyTextToClipboard(details));
}

// ---- Search over all guides and the built-in pages ----

/** Sections of every guide this person can read: { slug, title, heading, anchor, text }. */
async function helpSections() {
  const guides = await loadHelpGuides();
  await Promise.all(guides.map((g) => loadHelpDoc(g.slug).catch(() => '')));
  const out = [];
  for (const g of guides) {
    const md = help.docs[g.slug] || '';
    let heading = g.title;
    let anchor = '';
    let buf = [];
    const flush = () => {
      const text = mdPlain(buf.join('\n'));
      if (text.trim() || anchor) out.push({ slug: g.slug, title: g.title, heading, anchor, text });
      buf = [];
    };
    let inCode = false;
    for (const line of md.split('\n')) {
      if (/^\s*```/.test(line)) inCode = !inCode;
      const h = !inCode && /^(#{1,4})\s+(.*)$/.exec(line);
      if (h) {
        flush();
        heading = mdPlain(h[2]);
        anchor = h[1].length === 1 ? '' : helpSlug(h[2]);
      } else {
        buf.push(line);
      }
    }
    flush();
  }
  // The built-in pages can be found too.
  for (const [page, title] of [['shortcuts', 'Keyboard shortcuts'], ['browser', 'Browser setup']]) {
    if (page === 'shortcuts') renderHelpShortcuts();
    const el = document.querySelector(`#help-panel section[data-page="${page}"]`);
    if (el) out.push({ page, title, heading: title, anchor: '', text: el.innerText || '' });
  }
  return out;
}

async function runHelpSearch(q) {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return showHelpPage('start');
  showHelpPage('search');
  document.getElementById('help-panel-search').value = q;
  const box = document.getElementById('help-search-results');
  const sections = await helpSections();
  const hits = sections
    .map((s) => {
      const head = s.heading.toLowerCase();
      const body = s.text.toLowerCase();
      if (!words.every((w) => head.includes(w) || body.includes(w) || s.title.toLowerCase().includes(w))) return null;
      const score = words.reduce((n, w) => n + (head.includes(w) ? 5 : 0) + (body.split(w).length - 1), 0);
      return { s, score };
    })
    .filter(Boolean)
    .sort((a, b) => b.score - a.score)
    .slice(0, 30);
  if (!hits.length) {
    box.innerHTML = `<p class="pw-hint">Nothing found for "${escapeHtml(q)}". Try other words, or look in <a href="#" data-help-guide="troubleshooting">Troubleshooting</a>.</p>`;
    return;
  }
  const mark = (text) => {
    let out = escapeHtml(text);
    for (const w of words) out = out.replace(new RegExp(`(${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi'), '<mark>$1</mark>');
    return out;
  };
  box.innerHTML = hits.map(({ s }) => {
    const body = s.text.replace(/\s+/g, ' ').trim();
    const at = Math.max(0, words.map((w) => body.toLowerCase().indexOf(w)).filter((i) => i >= 0).sort((a, b) => a - b)[0] || 0);
    const from = Math.max(0, at - 60);
    const snippet = (from > 0 ? '…' : '') + body.slice(from, from + 200) + (body.length > from + 200 ? '…' : '');
    const attrs = s.page ? `data-help-page="${s.page}"` : `data-help-guide="${escapeHtml(s.slug)}" data-help-anchor="${escapeHtml(s.anchor)}"`;
    return `<button type="button" class="help-hit" ${attrs}>
      <span class="help-hit-where">${escapeHtml(s.title)}${s.heading !== s.title ? ` › ${mark(s.heading)}` : ''}</span>
      <span class="help-hit-text">${mark(snippet)}</span>
    </button>`;
  }).join('');
}

// ---- Markdown, as the guides use it ----

/** GitHub-style section ids, so links like guide.md#section work the same here. */
function helpSlug(text) {
  return mdPlain(text).toLowerCase().trim().replace(/[^\p{L}\p{N}\s-]/gu, '').replace(/\s/g, '-');
}

/** Text without Markdown marks (for search and section ids). */
function mdPlain(md) {
  return md
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/^\s*([-*+]|\d+\.)\s+(\[[ x]\]\s+)?/gm, '')
    .replace(/[`*_>#|]/g, '')
    .replace(/^\s*[-:]{3,}\s*$/gm, '');
}

function mdInline(text) {
  const codes = [];
  let t = escapeHtml(text).replace(/`([^`]+)`/g, (_, c) => { codes.push(c); return `\u0000${codes.length - 1}\u0000`; });
  t = t.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, '$1');
  t = t.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, label, href) => mdLink(label, href.replace(/&amp;/g, '&')));
  t = t.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  t = t.replace(/(^|[\s(])\*([^*\s][^*]*)\*/g, '$1<em>$2</em>');
  t = t.replace(/\u0000(\d+)\u0000/g, (_, i) => `<code>${codes[Number(i)]}</code>`);
  return t;
}

/** Links between guides stay in the Help center; files of the project open on GitHub. */
function mdLink(label, href) {
  const guide = /^(?:\.\/|docs\/)?([\w-]+)\.md(?:#([\w-]+))?$/.exec(href);
  if (guide && (help.guides || []).some((g) => g.slug === guide[1])) {
    return `<a href="#" data-help-guide="${escapeHtml(guide[1])}" data-help-anchor="${escapeHtml(guide[2] || '')}">${label}</a>`;
  }
  if (href.startsWith('#')) return `<a href="#" data-help-guide="${escapeHtml(help.current || '')}" data-help-anchor="${escapeHtml(href.slice(1))}">${label}</a>`;
  let url = href;
  if (!/^(https?:|mailto:)/.test(href)) {
    const path = href.replace(/^(\.\.\/)+/, '').replace(/^\.\//, '');
    url = `https://github.com/Woofson/remote/blob/main/${href.startsWith('../') ? '' : 'docs/'}${path}`;
  }
  return `<a href="${escapeHtml(url)}" target="_blank" rel="noopener">${label}</a>`;
}

function mdToHtml(md) {
  return mdBlocks(md.replace(/\r/g, '').split('\n'));
}

function mdBlocks(lines) {
  const out = [];
  const indentOf = (l) => l.match(/^ */)[0].length;
  const listRe = /^( *)([-*+]|\d+\.) +(.*)$/;
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) { i++; continue; }
    // Code block
    const fence = /^( *)```/.exec(line);
    if (fence) {
      const pad = fence[1].length;
      const code = [];
      i++;
      while (i < lines.length && !/^ *```/.test(lines[i])) { code.push(lines[i].slice(Math.min(pad, indentOf(lines[i])))); i++; }
      i++;
      out.push(`<pre><code>${escapeHtml(code.join('\n'))}</code></pre>`);
      continue;
    }
    // Heading
    const h = /^(#{1,6})\s+(.*)$/.exec(line);
    if (h) {
      const level = Math.min(h[1].length + 1, 6);
      out.push(`<h${level} id="${escapeHtml(helpSlug(h[2]))}">${mdInline(h[2])}</h${level}>`);
      i++;
      continue;
    }
    // Rule
    if (/^ *(-{3,}|\*{3,})\s*$/.test(line)) { out.push('<hr>'); i++; continue; }
    // Table
    if (/^\s*\|/.test(line) && i + 1 < lines.length && /^\s*\|?\s*:?-{3,}/.test(lines[i + 1])) {
      const cells = (l) => l.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
      const head = cells(line);
      i += 2;
      const rows = [];
      while (i < lines.length && /^\s*\|/.test(lines[i])) { rows.push(cells(lines[i])); i++; }
      out.push(`<div class="help-table"><table><thead><tr>${head.map((c) => `<th>${mdInline(c)}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${mdInline(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`);
      continue;
    }
    // Quote (notes)
    if (/^ *>/.test(line)) {
      const q = [];
      while (i < lines.length && /^ *>/.test(lines[i])) { q.push(lines[i].replace(/^ *> ?/, '')); i++; }
      out.push(`<blockquote>${mdBlocks(q)}</blockquote>`);
      continue;
    }
    // List: each item takes the lines indented under it (nested lists, code, more text)
    const li = listRe.exec(line);
    if (li) {
      const base = li[1].length;
      const ordered = /\d/.test(li[2]);
      const items = [];
      const start = ordered ? parseInt(li[2], 10) : 1;
      while (i < lines.length) {
        // Blank lines between items (after a code block, say) keep the list going.
        if (!lines[i].trim()) {
          let j = i;
          while (j < lines.length && !lines[j].trim()) j++;
          const nm = j < lines.length && listRe.exec(lines[j]);
          if (nm && nm[1].length === base && /\d/.test(nm[2]) === ordered) { i = j; continue; }
          break;
        }
        const m = listRe.exec(lines[i]);
        if (!m || m[1].length !== base || /\d/.test(m[2]) !== ordered) break;
        const inner = base + m[2].length + 1;
        const body = [m[3]];
        i++;
        while (i < lines.length) {
          const l = lines[i];
          if (!l.trim()) {
            const next = lines.slice(i + 1).find((x) => x.trim());
            if (next !== undefined && indentOf(next) > base) { body.push(''); i++; continue; }
            break;
          }
          if (indentOf(l) <= base) break;
          body.push(l.slice(Math.min(inner, indentOf(l))));
          i++;
        }
        items.push(body);
      }
      const tag = ordered ? 'ol' : 'ul';
      out.push(`<${tag}${ordered && start !== 1 ? ` start="${start}"` : ''}>${items.map((body) => {
        const check = /^\[( |x)\] /.exec(body[0]);
        if (check) body[0] = body[0].slice(4);
        let html = mdBlocks(body);
        // A one-paragraph item has no paragraph around it.
        const single = html.match(/^<p>([\s\S]*?)<\/p>/);
        if (single && html.indexOf('<p>', 3) === -1) html = single[1] + html.slice(single[0].length);
        return `<li${check ? ' class="help-check"' : ''}>${check ? `<span class="help-box">${check[1] === 'x' ? '✓' : ''}</span>` : ''}${html}</li>`;
      }).join('')}</${tag}>`);
      continue;
    }
    // Paragraph
    const para = [];
    while (i < lines.length && lines[i].trim() && !/^(#{1,6}\s|\s*```|\s*>|\s*\|)/.test(lines[i]) && !listRe.exec(lines[i])) { para.push(lines[i].trim()); i++; }
    if (!para.length) { out.push(`<p>${mdInline(lines[i].trim())}</p>`); i++; continue; }
    out.push(`<p>${mdInline(para.join(' '))}</p>`);
  }
  return out.join('\n');
}

function setupHelpCenter() {
  const overlay = document.getElementById('help-panel');
  if (!overlay) return;
  makeDraggable(document.getElementById('help-panel-box'), document.getElementById('help-panel-header'));
  // Navigation, cards, search hits and links inside guides.
  overlay.addEventListener('click', (e) => {
    const g = e.target.closest('[data-help-guide]');
    if (g) { e.preventDefault(); if (g.dataset.helpGuide) openHelp(g.dataset.helpGuide, g.dataset.helpAnchor || ''); return; }
    const p = e.target.closest('[data-help-page]');
    if (p) { e.preventDefault(); showHelpPage(p.dataset.helpPage); }
  });
  const search = document.getElementById('help-panel-search');
  search.addEventListener('input', () => {
    clearTimeout(help.searchTimer);
    help.searchTimer = setTimeout(() => runHelpSearch(search.value), 180);
  });
  search.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); document.querySelector('#help-search-results .help-hit')?.click(); }
  });
  // "?" on every Admin page: opens the guide that explains it.
  document.querySelectorAll('#admin-panel section.panel-page[data-page]').forEach((sec) => {
    const target = ADMIN_HELP[sec.dataset.page];
    const header = sec.querySelector('.panel-page-header');
    if (!target || !header || header.querySelector('.help-q')) return;
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'help-q';
    b.title = 'Help for this page';
    b.setAttribute('aria-label', 'Help for this page');
    b.innerHTML = HELP_ICON_Q;
    b.addEventListener('click', () => openHelp(target[0], target[1]));
    header.querySelector('h3')?.after(b);
  });
}


// ================= Getting started (#47) =================
// A guided tour for people new to Remote (once, at their first sign-in; again from Help), and
// for admins of a new installation a setup checklist on the Home page. Whether the tour was
// done or skipped is kept on the account, so it does not come back on another device.

const TOUR_HOME_ICON = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 11l9-8 9 8"/><path d="M5 10v10h14V10"/></svg>';

/** Visible on screen (not hidden, not zero-sized). */
function tourVisible(el) {
  if (!el) return false;
  const r = el.getBoundingClientRect();
  return r.width > 4 && r.height > 4 && getComputedStyle(el).visibility !== 'hidden';
}

const isStaffRole = () => ['admin', 'operator'].includes(state.currentUser?.role);

/**
 * The steps. `target` finds what the step points at (none: the card sits in the middle);
 * `before` gets the screen ready (Home shown or hidden); `when` leaves a step out.
 */
function tourSteps() {
  const phone = isPhoneWidth();
  const name = state.currentUser ? (state.currentUser.display_name || state.currentUser.username) : '';
  const hasTiles = () => !!document.querySelector('#launcher-body .ltile');
  return [
    {
      title: `Welcome${name ? `, ${name}` : ''}`,
      text: 'Remote opens your remote desktops, terminals and web apps right here in the browser. This short tour shows where everything is. Skip it any time; Help > Take the tour shows it again.',
      before: () => showLauncher(),
    },
    {
      title: 'Your Home page',
      text: () => hasTiles()
        ? 'Everything you can use, as tiles: desktops, apps, web apps and terminals. Click a tile to open it. The star pins a tile to the front. An "In use" badge shows when someone has it open.'
        : 'Your desktops, apps and terminals appear here as tiles. Nothing is assigned to you yet: an administrator gives you access.',
      target: () => document.querySelector('#launcher-body .ltile') ? document.querySelector('#launcher-body .launcher-group') : document.getElementById('launcher-body'),
      before: () => showLauncher(),
    },
    {
      title: 'Back to Home',
      text: 'This button brings you back to the Home page from anywhere.',
      target: () => document.getElementById('btn-header-home'),
      when: () => !phone,
    },
    {
      title: phone ? 'The menu' : 'All connections',
      text: (phone
        ? 'This menu opens the connections list (start typing to find one), the clipboard for copy and paste, your files, and full screen.'
        : 'The connections list shows everything you can use. Start typing to find one; Enter connects.')
        + (isStaffRole() ? ' In the connections list, + adds a new connection.' : ''),
      target: () => document.getElementById(phone ? 'btn-header-tools' : 'btn-header-connections'),
    },
    {
      title: 'The workspace',
      text: phone
        ? 'Sessions open here, full screen. Several sessions become tabs at the top of the pane; swipe or tap a tab to switch.'
        : 'Sessions open here, in a pane. Several sessions in one pane become tabs: + adds one, and tabs can be dragged to reorder them or to another pane.',
      target: () => document.querySelector('#pane-1 .pane-header'),
      before: () => hideLauncher(),
    },
    {
      title: 'Panes side by side',
      text: 'Split the workspace into 1 to 4 panes, for example a desktop next to a terminal. Shortcut: Alt+1 to Alt+4. Going back to fewer panes moves their sessions over as tabs.',
      target: () => document.getElementById('btn-layout-menu'),
      when: () => !phone,
      before: () => hideLauncher(),
    },
    {
      title: 'Session tools',
      text: phone
        ? 'With a session open, the ⋯ button in the pane holds its tools: clipboard, files, keyboard, full screen and sharing.'
        : 'With a session open, its tools appear on the right of the pane: clipboard, files, keyboard layout, full window, full screen, share, and floating it out into its own window.',
      target: () => document.querySelector('#pane-1 .pane-header-right'),
      before: () => hideLauncher(),
    },
    {
      title: 'Clipboard and files',
      text: 'Copy and paste between your computer and a session through the clipboard, and keep files in your own folder or the shared one; Windows sessions see them as drives.',
      target: () => document.getElementById('btn-header-clipboard'),
      when: () => !phone,
    },
    {
      title: 'Your account',
      text: 'Settings for your account: photo and password, two-factor sign-in, theme, and how sessions behave.' + (state.currentUser?.role === 'admin' ? ' As an admin you also find the Admin Control Panel here: users, access, security and more.' : '') + ' Help is here too.',
      target: () => document.getElementById('btn-user-profile'),
    },
    {
      title: 'That was it',
      text: hasTiles() ? 'Open a tile on the Home page to start. Have fun!' : 'Once something is assigned to you, it appears on the Home page.',
      before: () => showLauncher(),
    },
  ];
}

let tour = null;

/** After sign-in: the tour once for people new to Remote, when nothing else is in the way. */
function maybeStartTour(attempt = 0) {
  const prefs = state.userPrefs || {};
  if (prefs.tour || tour || !state.currentUser) return;
  const busy = state.currentUser.must_change_password
    || sessionStorage.getItem('remote_session_locked') === 'true'
    || [...document.querySelectorAll('.modal-overlay')].some((m) => m.style.display === 'flex');
  if (busy) {
    // Wait for the password change, the lock screen or an open window (up to half an hour).
    if (attempt < 900) setTimeout(() => maybeStartTour(attempt + 1), 2000);
    return;
  }
  setTimeout(() => { if (!tour && !(state.userPrefs || {}).tour) startTour(); }, 700);
}

function startTour() {
  endTour(null);
  const steps = tourSteps().filter((st) => !st.when || st.when());
  tour = { steps, index: 0 };
  const spot = document.createElement('div');
  spot.className = 'tour-spot';
  const card = document.createElement('div');
  card.className = 'tour-card';
  card.setAttribute('role', 'dialog');
  card.setAttribute('aria-live', 'polite');
  document.body.append(spot, card);
  tour.spot = spot;
  tour.card = card;
  tour.onKey = (e) => {
    if (!tour) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); endTour('skipped'); }
    else if (e.key === 'ArrowRight' || (e.key === 'Enter' && document.activeElement && card.contains(document.activeElement) && !document.activeElement.matches('button'))) { e.preventDefault(); e.stopPropagation(); tourGo(1); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); e.stopPropagation(); tourGo(-1); }
  };
  tour.onMove = () => tourPlace();
  document.addEventListener('keydown', tour.onKey, true);
  window.addEventListener('resize', tour.onMove);
  showTourStep();
}

function tourGo(step) {
  if (!tour) return;
  const next = tour.index + step;
  if (next >= tour.steps.length) return endTour('done');
  if (next < 0) return;
  tour.index = next;
  showTourStep();
}

function showTourStep() {
  const st = tour.steps[tour.index];
  if (st.before) { try { st.before(); } catch (e) {} }
  const last = tour.index === tour.steps.length - 1;
  const text = typeof st.text === 'function' ? st.text() : st.text;
  tour.card.innerHTML = `
    <div class="tour-progress" aria-hidden="true">${tour.steps.map((_, i) => `<span class="${i === tour.index ? 'on' : i < tour.index ? 'past' : ''}"></span>`).join('')}</div>
    <h4 class="tour-title">${escapeHtml(st.title)}</h4>
    <p class="tour-text">${escapeHtml(text)}</p>
    <div class="tour-actions">
      <button type="button" class="tour-skip" data-tour="skip">${last ? '' : 'Skip tour'}</button>
      <span class="tour-count">${tour.index + 1} of ${tour.steps.length}</span>
      ${tour.index > 0 ? '<button type="button" class="btn btn-secondary btn-sm" data-tour="back">Back</button>' : ''}
      <button type="button" class="btn btn-accent btn-sm" data-tour="next">${last ? 'Done' : tour.index === 0 ? 'Show me' : 'Next'}</button>
    </div>`;
  tour.card.querySelector('[data-tour="skip"]').hidden = last;
  tour.card.querySelectorAll('[data-tour]').forEach((b) => b.addEventListener('click', (e) => {
    e.stopPropagation();
    const a = b.dataset.tour;
    if (a === 'skip') endTour('skipped');
    else if (a === 'back') tourGo(-1);
    else tourGo(1);
  }));
  // Wait a moment for the screen to settle (Home shown or hidden) before measuring.
  requestAnimationFrame(() => requestAnimationFrame(() => {
    tourPlace();
    tour && tour.card.querySelector('[data-tour="next"]').focus({ preventScroll: true });
  }));
}

/** Put the light on the step's target and the card next to it (in the middle without one). */
function tourPlace() {
  if (!tour) return;
  const st = tour.steps[tour.index];
  const el = st.target ? st.target() : null;
  const card = tour.card;
  const spot = tour.spot;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const cw = card.offsetWidth;
  const ch = card.offsetHeight;
  const pad = 6;
  if (!tourVisible(el)) {
    spot.classList.add('none');
    spot.style.cssText = '';
    card.style.left = `${Math.max(12, (vw - cw) / 2)}px`;
    card.style.top = `${Math.max(12, (vh - ch) / 2)}px`;
    return;
  }
  spot.classList.remove('none');
  const r = el.getBoundingClientRect();
  const box = {
    left: Math.max(4, r.left - pad),
    top: Math.max(4, r.top - pad),
    right: Math.min(vw - 4, r.right + pad),
    bottom: Math.min(vh - 4, r.bottom + pad),
  };
  Object.assign(spot.style, { left: `${box.left}px`, top: `${box.top}px`, width: `${box.right - box.left}px`, height: `${box.bottom - box.top}px` });
  // Below the target when there is room, else above, else in the middle of the free side.
  let top = box.bottom + 12;
  if (top + ch > vh - 12) top = box.top - ch - 12;
  if (top < 12) top = Math.max(12, Math.min(vh - ch - 12, (vh - ch) / 2));
  let left = box.left + (box.right - box.left) / 2 - cw / 2;
  left = Math.max(12, Math.min(vw - cw - 12, left));
  card.style.left = `${left}px`;
  card.style.top = `${top}px`;
}

/** Close the tour; `how` ("done" or "skipped") is saved so it does not open again by itself. */
function endTour(how) {
  if (!tour) return;
  document.removeEventListener('keydown', tour.onKey, true);
  window.removeEventListener('resize', tour.onMove);
  tour.spot.remove();
  tour.card.remove();
  tour = null;
  if (how) {
    state.userPrefs = Object.assign({}, state.userPrefs, { tour: how });
    apiFetch('api/me/preferences', { method: 'PUT', body: JSON.stringify({ tour: how }) }).catch(() => {});
  }
}

// ---- Setup checklist (admins of a new installation) ----
let setupStatus = null;
let setupStatusAt = 0;

async function loadSetupStatus() {
  if (setupStatus && Date.now() - setupStatusAt < 20000) return setupStatus;
  const [settings, users] = await Promise.all([
    apiFetch('api/settings').then((r) => (r.ok ? r.json() : null)).catch(() => null),
    apiFetch('api/users').then((r) => (r.ok ? r.json() : null)).catch(() => null),
  ]);
  if (!settings) return null;
  setupStatus = { status: settings.status || {}, users: Array.isArray(users) ? users : (users && users.users) || [] };
  setupStatusAt = Date.now();
  return setupStatus;
}

/** The checklist items: done or not, and where to go. */
function setupItems(st) {
  const me = state.currentUser || {};
  const s = st.status;
  return [
    { label: 'Choose your own admin password', done: !s.admin_must_change, go: () => openPersonalSettings('account') },
    { label: 'Turn on https', done: location.protocol === 'https:', go: () => openHelp('https'), note: 'Guide' },
    { label: 'Two-factor sign-in for your account', done: !(s.local_users_without_2fa || []).includes(me.username), go: () => openPersonalSettings('security') },
    { label: 'Email for password resets and invitations', done: !!s.email_ready, go: () => openAdminPanel('email') },
    { label: 'Add your first connection', done: (state.connections || []).some((c) => c.protocol !== 'local_pty'), go: () => openAddConnectionModal() },
    { label: 'Add people', done: st.users.length > 1, go: () => openAdminPanel('users') },
    { label: 'Web apps (optional)', done: !!state.webAppsOn, go: () => openAdminPanel('webapps'), optional: true },
  ];
}

async function renderSetupChecklist() {
  const body = document.getElementById('launcher-body');
  if (!body) return;
  let box = document.getElementById('setup-checklist');
  const wanted = state.currentUser?.role === 'admin' && !(state.userPrefs || {}).setup_checklist && !launcherArrange;
  if (!wanted) { box?.remove(); return; }
  const st = await loadSetupStatus();
  if (!st) return;
  const items = setupItems(st);
  const required = items.filter((i) => !i.optional);
  const doneCount = required.filter((i) => i.done).length;
  if (doneCount === required.length) { box?.remove(); return; }
  if (!box) {
    box = document.createElement('div');
    box.id = 'setup-checklist';
    box.className = 'setup-card';
  }
  if (box.nextElementSibling !== body) body.before(box);
  box.innerHTML = `
    <div class="setup-head">
      <h3>Set up Remote</h3>
      <span class="setup-count">${doneCount} of ${required.length} done</span>
      <button type="button" class="setup-close" title="Hide this list" aria-label="Hide this list"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg></button>
    </div>
    <div class="setup-bar"><i style="width:${Math.round((doneCount / required.length) * 100)}%"></i></div>
    <ul class="setup-list">${items.map((it, i) => `
      <li class="${it.done ? 'done' : ''}${it.optional ? ' optional' : ''}">
        <span class="setup-tick" aria-hidden="true">${it.done ? '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="5 12.5 10 17 19 7"/></svg>' : ''}</span>
        <span class="setup-label">${escapeHtml(it.label)}</span>
        ${it.done ? '' : `<button type="button" class="btn btn-secondary btn-sm" data-setup="${i}">${escapeHtml(it.note || 'Go')}</button>`}
      </li>`).join('')}
    </ul>`;
  box.querySelector('.setup-close').addEventListener('click', () => {
    state.userPrefs = Object.assign({}, state.userPrefs, { setup_checklist: 'dismissed' });
    apiFetch('api/me/preferences', { method: 'PUT', body: JSON.stringify({ setup_checklist: 'dismissed' }) }).catch(() => {});
    box.remove();
    showToast('Setup list hidden. The same settings are in the Admin Control Panel.');
  });
  box.querySelectorAll('[data-setup]').forEach((b) => b.addEventListener('click', () => {
    setupStatus = null; // check again when Home is shown next
    items[Number(b.dataset.setup)].go();
  }));
}


// ================= Web apps (#44) =================
// A web page on the LAN, opened by the browser host and shown in a pane as a picture.
state.webAppsOn = false;

/** Whether Remote's own theme is dark (web apps set to "Follow Remote" match it). */
function remoteIsDark() {
  return !document.documentElement.classList.contains('theme-light');
}

/** The saved web address of a web connection. */
function webUrlOf(c) {
  try { return JSON.parse(c.settings_json || '{}').web_url || ''; } catch (e) { return ''; }
}

/** The address typed in the editor, as a URL (https when no scheme is typed), or null. */
function webUrlFromForm() {
  const raw = document.getElementById('conn-web-url').value.trim();
  if (!raw) return null;
  try {
    const u = new URL(raw.includes('://') ? raw : `https://${raw}`);
    return (u.protocol === 'https:' || u.protocol === 'http:') && u.hostname && !u.username ? u : null;
  } catch (e) {
    return null;
  }
}

function fillWebFields(settings) {
  document.getElementById('conn-web-url').value = settings.web_url || '';
  document.getElementById('conn-web-cert').value = settings.web_cert || '';
  document.getElementById('conn-web-colors').value = ['light', 'dark', 'force_dark'].includes(settings.web_colors) ? settings.web_colors : 'follow';
  setWebCertNote(settings.web_cert ? `Trusted certificate ${shortFingerprint(settings.web_cert)}` : '');
}

function shortFingerprint(fp) {
  return String(fp).split(':').slice(0, 4).join(':') + '…';
}

function setWebCertNote(text, trustFp) {
  const note = document.getElementById('conn-web-cert-note');
  note.textContent = text;
  if (trustFp) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'btn btn-accent btn-sm';
    b.textContent = 'Trust this certificate';
    b.addEventListener('click', () => {
      document.getElementById('conn-web-cert').value = trustFp;
      setWebCertNote(`Trusted certificate ${shortFingerprint(trustFp)} (kept when you save)`);
    });
    note.append(' ', b);
  }
}

/** A new address needs its certificate checked again. */
function onWebUrlChanged() {
  if (document.getElementById('conn-web-cert').value) {
    document.getElementById('conn-web-cert').value = '';
    setWebCertNote('The address changed: check the certificate again if it is self-signed.');
  }
}

async function checkWebCert() {
  const url = webUrlFromForm();
  if (!url) {
    setWebCertNote('Enter the web address first.');
    return;
  }
  const btn = document.getElementById('conn-web-cert-btn');
  btn.disabled = true;
  setWebCertNote('Checking…');
  try {
    const res = await apiFetch('api/web-apps/cert', { method: 'POST', body: JSON.stringify({ url: url.href }) });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) return setWebCertNote(d.error || 'Could not check the certificate');
    if (d.kind === 'http') return setWebCertNote('Plain http: there is no certificate to check.');
    if (d.kind === 'trusted') {
      document.getElementById('conn-web-cert').value = '';
      return setWebCertNote('The certificate is trusted: nothing to do.');
    }
    const saved = document.getElementById('conn-web-cert').value;
    const same = saved && saved.replace(/[^0-9a-f]/gi, '').toUpperCase() === d.fingerprint.replace(/[^0-9a-f]/gi, '').toUpperCase();
    if (same) return setWebCertNote(`Trusted certificate ${shortFingerprint(d.fingerprint)}`);
    setWebCertNote(`Self-signed certificate, fingerprint ${d.fingerprint}. Trust it only if this is the right machine.`, d.fingerprint);
  } finally {
    btn.disabled = false;
  }
}

/** The Web type is offered only while web apps are switched on (or for a saved web connection). */
function syncWebProtocolOption() {
  const opt = document.getElementById('conn-proto-web');
  if (!opt) return;
  opt.hidden = !state.webAppsOn && document.getElementById('conn-protocol').value !== 'web';
}

async function loadWebAppsStatus() {
  try {
    const res = await apiFetch('api/web-apps');
    if (res.ok) state.webAppsOn = !!(await res.json()).enabled;
  } catch (e) {}
  syncWebProtocolOption();
}

/** A page's alert, confirm or prompt: asked here, the answer goes back to the page. */
function answerWebDialog(ws, msg) {
  setTimeout(() => {
    let reply;
    const text = msg.message || '';
    if (msg.kind === 'confirm' || msg.kind === 'beforeunload') {
      reply = { accept: window.confirm(text || 'Leave this page?') };
    } else if (msg.kind === 'prompt') {
      const answer = window.prompt(text, msg.default || '');
      reply = answer === null ? { accept: false } : { accept: true, text: answer };
    } else {
      window.alert(text);
      reply = { accept: true };
    }
    if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: 'web_dialog_reply', ...reply }));
  }, 0);
}

/** A page's dropdown list, shown by Remote (the headless browser cannot show its own). */
function showWebSelect(pane, ws, bodyEl, msg) {
  bodyEl.querySelector('.web-select-menu')?.remove();
  const canvas = pane.canvas;
  if (!canvas || !Array.isArray(msg.options)) return;
  const cr = canvas.getBoundingClientRect();
  const br = bodyEl.getBoundingClientRect();
  const scale = cr.width / canvas.width;
  const menu = document.createElement('div');
  menu.className = 'web-select-menu';
  menu.setAttribute('role', 'listbox');
  let lastGroup = '';
  msg.options.forEach((o, i) => {
    if (o.group && o.group !== lastGroup) {
      const g = document.createElement('div');
      g.className = 'web-select-group';
      g.textContent = o.group;
      menu.appendChild(g);
    }
    lastGroup = o.group || '';
    const item = document.createElement('button');
    item.type = 'button';
    item.className = `web-select-item${o.selected ? ' selected' : ''}`;
    item.textContent = o.label || '\u00a0';
    item.disabled = !!o.disabled;
    item.addEventListener('click', (e) => {
      e.stopPropagation();
      if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: 'web_select_pick', id: msg.id, index: i, ctx: msg.ctx }));
      close();
    });
    menu.appendChild(item);
  });
  const left = cr.left - br.left + (Number(msg.x) || 0) * scale;
  const top = cr.top - br.top + (Number(msg.y) || 0) * scale;
  menu.style.left = `${Math.max(4, Math.min(left, br.width - 180))}px`;
  menu.style.top = `${Math.max(4, top)}px`;
  menu.style.minWidth = `${Math.max(120, (Number(msg.w) || 0) * scale)}px`;
  menu.style.maxHeight = `${Math.max(120, br.height - top - 8)}px`;
  if (br.height - top < 160) {
    // Not enough room below: open upwards from the dropdown.
    menu.style.top = '';
    menu.style.bottom = `${Math.max(4, br.height - top + 4)}px`;
    menu.style.maxHeight = `${Math.max(120, top - 8)}px`;
  }
  const close = () => {
    menu.remove();
    document.removeEventListener('pointerdown', outside, true);
    document.removeEventListener('keydown', onKey, true);
    canvas.focus();
  };
  const outside = (e) => { if (!menu.contains(e.target)) close(); };
  const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); close(); } };
  bodyEl.appendChild(menu);
  menu.querySelector('.selected')?.scrollIntoView({ block: 'nearest' });
  (menu.querySelector('.selected') || menu.querySelector('.web-select-item'))?.focus();
  setTimeout(() => {
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('keydown', onKey, true);
  }, 0);
}

const WEB_NAV_ICONS = {
  back: '<polyline points="15 18 9 12 15 6"/>',
  forward: '<polyline points="9 18 15 12 9 6"/>',
  reload: '<path d="M21 12a9 9 0 1 1-2.64-6.36"/><polyline points="21 3 21 9 15 9"/>',
  home: '<path d="M3 11l9-8 9 8"/><path d="M5 10v10h14V10"/>',
};

/** Back, Forward, Reload and Start page, in a small bar over the web page. */
function addWebNavBar(pane, ws, bodyEl) {
  const bar = document.createElement('div');
  bar.className = 'web-nav-bar';
  const items = [['back', 'Back'], ['forward', 'Forward'], ['reload', 'Reload'], ['home', 'Start page']];
  bar.innerHTML = items.map(([a, label]) => `<button type="button" class="web-nav-btn" data-web-nav="${a}" title="${label}" aria-label="${label}"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${WEB_NAV_ICONS[a]}</svg></button>`).join('');
  bar.addEventListener('click', (e) => {
    const b = e.target.closest('[data-web-nav]');
    if (!b || ws.readyState !== WebSocket.OPEN) return;
    ws.send(JSON.stringify({ type: 'web_nav', action: b.dataset.webNav }));
    pane.canvas && pane.canvas.focus();
  });
  bodyEl.appendChild(bar);
}

async function loadAdminWebApps() {
  const body = document.getElementById('admin-webapps-body');
  if (!body) return;
  const res = await apiFetch('api/admin/web-apps');
  if (!res.ok) return;
  const s = await res.json();
  body.innerHTML = `
    <p class="pw-hint" style="margin:0 0 6px;">Web apps open web pages on your network (admin pages, dashboards) inside Remote, without opening their ports to the internet. A browser on a <b>browser host</b> opens the page, and Remote shows it in a pane like a remote desktop. Remote does not include the browser: run one next to Remote, see <a href="#" onclick="event.preventDefault(); openHelp('web-apps')">the web apps guide</a>.</p>
    <div class="sec-row">
      <div class="sec-label">Web apps<div class="pw-hint">${s.enabled ? 'Switched on: the Web connection type is offered.' : 'Off: the Web connection type is hidden and web apps do not open.'}</div></div>
      <label class="pw-check"><input type="checkbox" id="webapps-enabled" ${s.enabled ? 'checked' : ''}/> <span>Allow web apps</span></label>
    </div>
    <div class="sec-row">
      <div class="sec-label">Browser host<div class="pw-hint">Address of the browser's remote-control port, for example <code>browser:9222</code> in the same Docker setup.</div></div>
      <div class="sec-field"><input type="text" id="webapps-host" class="form-input mail-wide" value="${escapeHtml(s.browser_host || '')}" placeholder="browser:9222" spellcheck="false" autocomplete="off"/><button type="button" class="btn btn-secondary btn-sm" id="webapps-test-btn" onclick="testWebApps()">Test</button></div>
    </div>
    <p class="pw-hint conn-legacy-note">The browser's remote-control port has no password: whoever reaches it can browse your network with it. Make sure only Remote can reach it (same Docker network, port not published, or a firewall rule).</p>
    <div class="sec-actions">
      <span class="pw-error" id="webapps-error"></span>
      <button type="button" class="btn btn-accent btn-sm" onclick="saveWebApps()">Save</button>
    </div>`;
}

async function saveWebApps() {
  const errEl = document.getElementById('webapps-error');
  errEl.textContent = '';
  const body = {
    enabled: document.getElementById('webapps-enabled').checked,
    browser_host: document.getElementById('webapps-host').value.trim(),
  };
  const res = await apiFetch('api/admin/web-apps', { method: 'PUT', body: JSON.stringify(body) });
  const d = await res.json().catch(() => ({}));
  if (!res.ok) {
    errEl.textContent = d.error || 'Could not save';
    return;
  }
  showToast('Web app settings saved', 'success');
  loadAdminWebApps();
  loadWebAppsStatus();
}

async function testWebApps() {
  const btn = document.getElementById('webapps-test-btn');
  btn.disabled = true;
  btn.textContent = 'Testing…';
  try {
    const res = await apiFetch('api/admin/web-apps/test', { method: 'POST', body: JSON.stringify({ browser_host: document.getElementById('webapps-host').value.trim() }) });
    const d = await res.json().catch(() => ({}));
    showToast(res.ok ? d.message : (d.error || 'The browser host does not answer'), res.ok ? 'success' : 'danger');
  } finally {
    btn.disabled = false;
    btn.textContent = 'Test';
  }
}


// ================= Login and lock screen branding (#30) =================
const BRAND_DEFAULTS = {
  title: 'Hello friend.',
  subtitle: 'Remote is ready when you are.',
  logo: 'assets/icons/remote-logo-384.webp',
  headerLogo: 'assets/icons/remote-160.webp',
};

function hexToRgb(hex) {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex || '');
  return m ? [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)] : null;
}

/** A lighter variant of the accent for hover states. */
function lightenHex(hex, amount = 0.25) {
  const rgb = hexToRgb(hex);
  if (!rgb) return hex;
  return '#' + rgb.map((c) => Math.round(c + (255 - c) * amount).toString(16).padStart(2, '0')).join('');
}

async function loadBranding() {
  try {
    const res = await fetch('api/branding');
    if (!res.ok) return;
    state.branding = await res.json();
    applyBranding();
  } catch (e) {}
}

function applyBranding() {
  const b = state.branding || {};
  const title = document.getElementById('login-title-text');
  const subtitle = document.getElementById('login-subtitle-text');
  if (title) title.textContent = b.title || BRAND_DEFAULTS.title;
  if (subtitle) subtitle.textContent = b.subtitle || BRAND_DEFAULTS.subtitle;
  document.querySelectorAll('#login-brand-img, .login-corner-logo').forEach((img) => {
    img.src = b.logo_url || BRAND_DEFAULTS.logo;
  });
  const rgb = hexToRgb(b.accent);
  ['login-modal', 'session-lock-screen'].forEach((id) => {
    const el = document.getElementById(id);
    if (!el) return;
    if (rgb) {
      el.style.setProperty('--woofson-accent', b.accent);
      el.style.setProperty('--woofson-accent-hover', lightenHex(b.accent));
      el.style.setProperty('--login-accent-rgb', rgb.join(', '));
    } else {
      ['--woofson-accent', '--woofson-accent-hover', '--login-accent-rgb'].forEach((p) => el.style.removeProperty(p));
    }
  });
  applyHeaderBranding(b);
  randomizeLoginBackground();
  updateVersionText();
}

/** The app header's logo and name (#53). Clicking them always opens About Remote. */
function applyHeaderBranding(b) {
  const btn = document.getElementById('header-brand');
  const img = document.getElementById('header-brand-logo');
  const name = document.getElementById('header-brand-name');
  if (!btn || !img || !name) return;
  const show = ['logo_name', 'logo', 'name'].includes(b.header_show) ? b.header_show : 'logo_name';
  btn.classList.remove('show-logo_name', 'show-logo', 'show-name');
  btn.classList.add(`show-${show}`);
  const text = b.header_name || 'Remote';
  name.textContent = text;
  img.src = b.header_logo_url || BRAND_DEFAULTS.headerLogo;
  img.alt = text;
  btn.setAttribute('aria-label', `${text}: about Remote`);
}

// ---- Admin > Branding ----
let brandDraft = null;

async function loadAdminBranding() {
  try {
    const res = await fetch('api/branding');
    if (res.ok) state.branding = await res.json();
  } catch (e) {}
  const b = state.branding || {};
  brandDraft = {
    title: b.title || '',
    subtitle: b.subtitle || '',
    logo: b.logo || null,
    wallpapers: [...(b.wallpapers || [])],
    accent: b.accent || null,
    header_show: b.header_show || 'logo_name',
    header_name: b.header_name || '',
    header_picture: b.header_picture || '',
    header_logo: b.header_logo || null,
  };
  renderAdminBranding();
}

const brandFileUrl = (f) => `api/branding/file/${f}`;
const BRAND_X = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>';

function renderAdminBranding() {
  const body = document.getElementById('admin-branding-body');
  if (!body || !brandDraft) return;
  const d = brandDraft;
  const v = (x) => escapeHtml(x == null ? '' : String(x));
  const accent = d.accent || '#f59e0b';
  body.innerHTML = `
    <h4 class="brand-subhead">Login and lock screens</h4>
    <p class="pw-hint" style="margin:0 0 6px;">Make the login and lock screens your own. Everyone sees these before signing in. Empty fields and removed pictures fall back to Remote's defaults.</p>
    <div class="sec-row">
      <div class="sec-label">Logo<div class="pw-hint">Shown on the login screen. Square pictures work best; transparent PNG or WebP is fine.</div></div>
      <div class="sec-field">
        <div class="brand-thumb logo" style="background-image:url('${d.logo ? brandFileUrl(d.logo) : BRAND_DEFAULTS.logo}')"></div>
        <button type="button" class="btn btn-secondary btn-sm" onclick="document.getElementById('brand-logo-file').click()">Upload</button>
        <button type="button" class="btn btn-secondary btn-sm" onclick="brandReset('logo')" ${d.logo ? '' : 'disabled'}>Reset</button>
        <input type="file" id="brand-logo-file" accept="image/png,image/jpeg,image/webp" style="display:none" onchange="brandUpload(event, 'logo')"/>
      </div>
    </div>
    <div class="sec-row">
      <div class="sec-label">Title</div>
      <div class="sec-field">
        <input type="text" id="brand-title" class="form-input mail-wide" maxlength="60" value="${v(d.title)}" placeholder="${v(BRAND_DEFAULTS.title)}" oninput="brandDraft.title = this.value"/>
        <button type="button" class="btn btn-secondary btn-sm" onclick="brandReset('title')">Reset</button>
      </div>
    </div>
    <div class="sec-row">
      <div class="sec-label">Welcome text</div>
      <div class="sec-field">
        <input type="text" id="brand-subtitle" class="form-input mail-wide" maxlength="160" value="${v(d.subtitle)}" placeholder="${v(BRAND_DEFAULTS.subtitle)}" oninput="brandDraft.subtitle = this.value"/>
        <button type="button" class="btn btn-secondary btn-sm" onclick="brandReset('subtitle')">Reset</button>
      </div>
    </div>
    <div class="sec-row">
      <div class="sec-label">Wallpapers<div class="pw-hint">One is picked at random for each visit to the login or lock screen. Without any, Remote's amber glow is shown. Up to 20.</div></div>
      <div class="sec-field" style="flex-direction:column; align-items:flex-start;">
        <div class="brand-thumbs">
          ${d.wallpapers.map((w, i) => `<div class="brand-thumb" style="background-image:url('${brandFileUrl(w)}')"><button type="button" class="brand-thumb-remove" title="Remove" onclick="brandRemoveWallpaper(${i})">${BRAND_X}</button></div>`).join('') || '<span class="pw-hint">Remote default (amber glow)</span>'}
        </div>
        <div style="display:flex; gap:6px;">
          <button type="button" class="btn btn-secondary btn-sm" onclick="document.getElementById('brand-wall-file').click()" ${d.wallpapers.length >= 20 ? 'disabled' : ''}>Add pictures</button>
          <button type="button" class="btn btn-secondary btn-sm" onclick="brandReset('wallpapers')" ${d.wallpapers.length ? '' : 'disabled'}>Reset</button>
        </div>
        <input type="file" id="brand-wall-file" accept="image/png,image/jpeg,image/webp" multiple style="display:none" onchange="brandUpload(event, 'wallpaper')"/>
      </div>
    </div>
    <div class="sec-row">
      <div class="sec-label">Accent colour<div class="pw-hint">Buttons, highlights and the glow on the login and lock screens.</div></div>
      <div class="sec-field brand-accent-row">
        <input type="color" id="brand-accent" value="${v(accent)}" oninput="brandDraft.accent = this.value; document.getElementById('brand-accent-label').textContent = this.value"/>
        <code id="brand-accent-label">${d.accent ? v(d.accent) : 'Remote default'}</code>
        <button type="button" class="btn btn-secondary btn-sm" onclick="brandReset('accent')" ${d.accent ? '' : 'disabled'}>Reset</button>
      </div>
    </div>
    <h4 class="brand-subhead">App header</h4>
    <p class="pw-hint" style="margin:0 0 6px;">The logo and name at the top left, shown to everyone after signing in. Clicking them always opens About Remote.</p>
    <div class="sec-row">
      <div class="sec-label">Show</div>
      <div class="sec-field">
        <select id="brand-header-show" class="form-input brand-select" onchange="brandDraft.header_show = this.value; renderAdminBranding()">
          ${[['logo_name', 'Logo and name'], ['logo', 'Logo only'], ['name', 'Name only']].map(([val, label]) => `<option value="${val}" ${d.header_show === val ? 'selected' : ''}>${label}</option>`).join('')}
        </select>
      </div>
    </div>
    ${d.header_show !== 'name' ? `<div class="sec-row">
      <div class="sec-label">Header logo<div class="pw-hint">Height is fixed at 22 px. Width up to 160 px on computers, 120 px on tablets and 96 px on phones; wider pictures are shrunk to fit. On phones, "Logo and name" shows the logo only.</div></div>
      <div class="sec-field" style="flex-direction:column; align-items:flex-start;">
        <select id="brand-header-picture" class="form-input brand-select" onchange="brandHeaderPicture(this.value)">
          <option value="" ${!d.header_picture ? 'selected' : ''}>Remote logo</option>
          <option value="login" ${d.header_picture === 'login' ? 'selected' : ''} ${d.logo ? '' : 'disabled'}>Same as the login logo${d.logo ? '' : ' (none uploaded)'}</option>
          <option value="own" ${d.header_picture === 'own' ? 'selected' : ''}>Own header picture</option>
        </select>
        <div class="brand-header-preview">${brandHeaderPreview(d)}</div>
        ${d.header_picture === 'own' ? `<div style="display:flex; gap:6px;">
          <button type="button" class="btn btn-secondary btn-sm" onclick="document.getElementById('brand-header-file').click()">${d.header_logo ? 'Replace picture' : 'Upload picture'}</button>
        </div>` : ''}
        <input type="file" id="brand-header-file" accept="image/png,image/jpeg,image/webp" style="display:none" onchange="brandUpload(event, 'header')"/>
      </div>
    </div>` : ''}
    ${d.header_show !== 'logo' ? `<div class="sec-row">
      <div class="sec-label">Header name</div>
      <div class="sec-field">
        <input type="text" id="brand-header-name" class="form-input mail-wide" maxlength="30" value="${v(d.header_name)}" placeholder="Remote" oninput="brandDraft.header_name = this.value"/>
        <button type="button" class="btn btn-secondary btn-sm" onclick="brandReset('header_name')">Reset</button>
      </div>
    </div>` : ''}
    <div class="sec-actions">
      <span class="pw-error" id="brand-error"></span>
      <button type="button" class="btn btn-secondary btn-sm" onclick="brandResetAll()">Reset all to Remote defaults</button>
      <button type="button" class="btn btn-accent btn-sm" onclick="saveBranding()">Save</button>
    </div>`;
}

function brandReset(what) {
  if (what === 'logo') brandDraft.logo = null;
  if (what === 'title') brandDraft.title = '';
  if (what === 'subtitle') brandDraft.subtitle = '';
  if (what === 'wallpapers') brandDraft.wallpapers = [];
  if (what === 'accent') brandDraft.accent = null;
  if (what === 'header_name') brandDraft.header_name = '';
  renderAdminBranding();
}

/** What the header picture will look like, at its real size. */
function brandHeaderPreview(d) {
  let src = BRAND_DEFAULTS.headerLogo;
  if (d.header_picture === 'login' && d.logo) src = brandFileUrl(d.logo);
  if (d.header_picture === 'own') {
    if (!d.header_logo) return '<span class="pw-hint">No picture uploaded yet</span>';
    src = brandFileUrl(d.header_logo);
  }
  return `<img src="${escapeHtml(src)}" alt="" class="header-brand-logo"/>`;
}

function brandHeaderPicture(value) {
  brandDraft.header_picture = value;
  renderAdminBranding();
  if (value === 'own' && !brandDraft.header_logo) document.getElementById('brand-header-file')?.click();
}

function brandRemoveWallpaper(i) {
  brandDraft.wallpapers.splice(i, 1);
  renderAdminBranding();
}

/** Shrink a picture in the browser before upload: wallpapers to 2560x1440 at most, logos to 256x256. */
function brandShrinkImage(file, maxW, maxH, type) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      const scale = Math.min(1, maxW / img.width, maxH / img.height);
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
      canvas.toBlob((blob) => {
        if (blob && blob.type === type) return resolve(blob);
        // Browsers without WebP encoding: PNG keeps logo transparency, JPEG keeps wallpapers small.
        canvas.toBlob((b2) => (b2 ? resolve(b2) : reject(new Error('Could not read the picture'))), maxW > 512 ? 'image/jpeg' : 'image/png', 0.85);
      }, type, 0.85);
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Not a picture this browser can read')); };
    img.src = url;
  });
}

async function brandUpload(event, kind) {
  const files = [...(event.target.files || [])];
  event.target.value = '';
  const errEl = document.getElementById('brand-error');
  if (errEl) errEl.textContent = '';
  for (const file of files) {
    if (kind === 'wallpaper' && brandDraft.wallpapers.length >= 20) break;
    try {
      // Header pictures: four times the largest shown size (160 x 22), so they stay sharp.
      const blob = kind === 'logo'
        ? await brandShrinkImage(file, 256, 256, 'image/webp')
        : kind === 'header'
          ? await brandShrinkImage(file, 640, 88, 'image/webp')
          : await brandShrinkImage(file, 2560, 1440, 'image/webp');
      const form = new FormData();
      form.append('file', blob, 'image');
      const res = await apiFetch('api/admin/branding/image', { method: 'POST', body: form });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Upload failed');
      if (kind === 'logo') brandDraft.logo = data.file;
      else if (kind === 'header') { brandDraft.header_logo = data.file; brandDraft.header_picture = 'own'; }
      else if (!brandDraft.wallpapers.includes(data.file)) brandDraft.wallpapers.push(data.file);
    } catch (e) {
      if (errEl) errEl.textContent = `${file.name}: ${e.message}`;
    }
  }
  renderAdminBranding();
}

async function saveBranding(payload = null) {
  const errEl = document.getElementById('brand-error');
  if (errEl) errEl.textContent = '';
  const d = payload || brandDraft;
  const res = await apiFetch('api/admin/branding', {
    method: 'PUT',
    body: JSON.stringify({
      title: d.title, subtitle: d.subtitle, logo: d.logo, wallpapers: d.wallpapers, accent: d.accent,
      header_show: d.header_show || 'logo_name', header_name: d.header_name || '', header_picture: d.header_picture || '', header_logo: d.header_logo || null,
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (errEl) errEl.textContent = data.error || 'Saving failed';
    return;
  }
  state.branding = data;
  applyBranding();
  await loadAdminBranding();
  showToast(data.custom ? 'Branding saved' : 'Branding reset to Remote defaults', 'success');
}

async function brandResetAll() {
  const ok = await uiConfirm('Reset the logos, texts, wallpapers, accent colour and app header to Remote\'s defaults? Uploaded pictures are deleted.', { title: 'Reset branding', okText: 'Reset all', danger: true });
  if (!ok) return;
  await saveBranding({ title: '', subtitle: '', logo: null, wallpapers: [], accent: null, header_show: 'logo_name', header_name: '', header_picture: '', header_logo: null });
}

// ==========================================================================
// Admin: export and import connections (moving between installations)
// ==========================================================================
const connPicked = new Set();
let connIoAction = null;
let connImportFile = null;

function updateConnPicks() {
  const btn = document.getElementById('conn-export-selected');
  if (!btn) return;
  btn.disabled = connPicked.size === 0;
  btn.textContent = connPicked.size ? `Export selected (${connPicked.size})` : 'Export selected';
  const assign = document.getElementById('conn-assign-selected');
  if (assign) {
    assign.disabled = connPicked.size === 0;
    assign.textContent = connPicked.size ? `Assign selected (${connPicked.size})…` : 'Assign selected…';
  }
  const all = document.getElementById('conn-pick-all');
  const total = document.querySelectorAll('#admin-conn-body .conn-pick').length;
  all.checked = total > 0 && connPicked.size === total;
  all.indeterminate = connPicked.size > 0 && connPicked.size < total;
}

document.addEventListener('change', (e) => {
  if (e.target.matches('#admin-conn-body .conn-pick')) {
    if (e.target.checked) connPicked.add(e.target.value);
    else connPicked.delete(e.target.value);
    updateConnPicks();
  } else if (e.target.id === 'conn-pick-all') {
    document.querySelectorAll('#admin-conn-body .conn-pick').forEach((box) => {
      box.checked = e.target.checked;
      if (box.checked) connPicked.add(box.value);
      else connPicked.delete(box.value);
    });
    updateConnPicks();
  } else if (e.target.id === 'conn-import-file') {
    const file = e.target.files && e.target.files[0];
    e.target.value = '';
    if (file) startConnImport(file);
  } else if (e.target.id === 'conn-io-secrets') {
    document.getElementById('conn-io-pass-fields').style.display = e.target.checked ? '' : 'none';
    if (e.target.checked) document.getElementById('conn-io-pass').focus();
  } else if (e.target.matches('.conn-io-item')) {
    const sel = e.target.closest('.conn-io-row').querySelector('select');
    if (sel) sel.disabled = !e.target.checked;
    updateImportCount();
  } else if (e.target.id === 'conn-io-all') {
    document.querySelectorAll('.conn-io-item').forEach((box) => {
      box.checked = e.target.checked;
      const sel = box.closest('.conn-io-row').querySelector('select');
      if (sel) sel.disabled = !box.checked;
    });
    updateImportCount();
  }
});

document.addEventListener('click', (e) => {
  if (e.target.closest('#conn-export-selected')) openConnExport([...connPicked]);
  else if (e.target.closest('#conn-export-all')) openConnExport(null);
  else if (e.target.closest('#conn-import')) document.getElementById('conn-import-file').click();
  else if (e.target.closest('[data-conn-export]')) openConnExport([e.target.closest('[data-conn-export]').dataset.connExport]);
  else if (e.target.closest('#conn-io-ok') && connIoAction) connIoAction();
});

function showConnIo(title, html, okText, action) {
  document.getElementById('conn-io-title').textContent = title;
  document.getElementById('conn-io-body').innerHTML = html;
  const ok = document.getElementById('conn-io-ok');
  ok.textContent = okText;
  ok.style.display = action ? '' : 'none';
  ok.disabled = false;
  document.getElementById('conn-io-cancel').textContent = action ? 'Cancel' : 'Close';
  connIoAction = action;
  delete document.getElementById('conn-io').dataset.dirty;
  document.getElementById('conn-io').style.display = 'flex';
}

function closeConnIo() {
  document.getElementById('conn-io').style.display = 'none';
  document.getElementById('conn-io-body').innerHTML = '';
  connIoAction = null;
  connImportFile = null;
}

function openConnExport(ids) {
  const count = ids ? ids.length : (state.connections || []).length;
  if (!count) return;
  const what = ids && ids.length === 1
    ? `<strong>${escapeHtml(((state.connections || []).find((c) => c.id === ids[0]) || {}).name || 'This connection')}</strong> is saved to a file`
    : `<strong>${count} connection${count === 1 ? '' : 's'}</strong> ${count === 1 ? 'is' : 'are'} saved to a file`;
  showConnIo('Export connections', `
    <p class="conn-io-text">${what}, with all settings, icons, owner and assignments (by user and group name). Import the file in the Admin panel of another Remote.</p>
    <label class="pw-check"><input type="checkbox" id="conn-io-secrets" /> <span>Include passwords and keys</span></label>
    <div id="conn-io-pass-fields" style="display:none;">
      <p class="pw-hint">They are locked in the file with a passphrase you choose now. You type it again when importing. Without it nobody can read them, and it cannot be recovered.</p>
      <input type="password" id="conn-io-pass" class="form-input" placeholder="Passphrase (at least 10 characters)" autocomplete="new-password" />
      <input type="password" id="conn-io-pass2" class="form-input" placeholder="Type it again" autocomplete="new-password" />
    </div>
    <p class="pw-hint">Without passwords, the connections arrive without their saved logins.</p>
    <div id="conn-io-error" class="conn-io-error"></div>`, 'Export', () => doConnExport(ids));
}

async function doConnExport(ids) {
  const err = document.getElementById('conn-io-error');
  const secrets = document.getElementById('conn-io-secrets').checked;
  const pass = document.getElementById('conn-io-pass').value;
  if (secrets) {
    if (pass.length < 10) { err.textContent = 'The passphrase needs at least 10 characters.'; return; }
    if (pass !== document.getElementById('conn-io-pass2').value) { err.textContent = 'The two passphrases are not the same.'; return; }
  }
  const ok = document.getElementById('conn-io-ok');
  ok.disabled = true;
  err.textContent = '';
  const res = await apiFetch('api/admin/connections/export', { method: 'POST', body: JSON.stringify({ ids, passphrase: secrets ? pass : null }) });
  ok.disabled = false;
  if (!res.ok) { err.textContent = await readError(res, 'Could not export'); return; }
  const blob = await res.blob();
  const name = (/filename="([^"]+)"/.exec(res.headers.get('Content-Disposition') || '') || [])[1] || 'remote-connections.json';
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  const unreadable = Number(res.headers.get('X-Unreadable-Secrets') || 0);
  closeConnIo();
  showToast(unreadable
    ? `Exported. ${unreadable} saved password${unreadable === 1 ? '' : 's'} could not be read and ${unreadable === 1 ? 'was' : 'were'} left out.`
    : `Exported to ${name}`, unreadable ? 'warning' : 'success');
}

async function startConnImport(file) {
  let data;
  try {
    data = JSON.parse(await file.text());
  } catch (e) {
    showToast('This file is not a Remote connections file', 'danger');
    return;
  }
  const res = await apiFetch('api/admin/connections/import/check', { method: 'POST', body: JSON.stringify(data) });
  if (!res.ok) { showToast(await readError(res, 'Could not read the file'), 'danger'); return; }
  const check = await res.json();
  connImportFile = data;
  const rows = check.connections.map((c) => `
    <div class="conn-io-row${c.exists ? ' exists' : ''}">
      <label class="conn-io-pick">
        <input type="checkbox" class="conn-io-item" value="${c.index}" ${c.exists ? '' : 'checked'} />
        <span class="conn-io-name">${escapeHtml(c.name || '(no name)')}</span>
      </label>
      <span class="pane-protocol-badge">${escapeHtml(PROTOCOL_LABELS[c.protocol] || c.protocol)}</span>
      <span class="conn-io-target">${c.protocol === 'local_pty' ? 'Remote server' : c.protocol === 'pool' ? '' : `${escapeHtml(c.host)}${c.port ? ':' + c.port : ''}`}</span>
      ${c.exists ? `<span class="conn-io-exists" title="A connection with the same name, type and address is already here">Already here</span>
        <select class="form-input conn-io-action" data-index="${c.index}" disabled>
          <option value="copy">Import as a copy</option>
          <option value="replace">Replace the one here</option>
        </select>` : ''}
    </div>`).join('');
  const existing = check.connections.filter((c) => c.exists).length;
  showConnIo('Import connections', `
    <p class="conn-io-text">Tick the connections to import.${existing ? ` ${existing} ${existing === 1 ? 'is' : 'are'} already here and ${existing === 1 ? 'is' : 'are'} skipped unless you tick ${existing === 1 ? 'it' : 'them'}.` : ''}</p>
    <label class="pw-check conn-io-allrow"><input type="checkbox" id="conn-io-all" /> <span>All</span></label>
    <div class="conn-io-list">${rows || '<div class="text-muted text-sm">The file holds no connections.</div>'}</div>
    ${check.has_secrets ? `<div class="conn-io-pass-row">
      <label class="conn-io-label" for="conn-io-pass">Passphrase for the saved passwords</label>
      <input type="password" id="conn-io-pass" class="form-input" placeholder="Leave empty to import without passwords" autocomplete="off" />
    </div>` : ''}
    <div id="conn-io-error" class="conn-io-error"></div>`, 'Import', doConnImport);
  updateImportCount();
}

function updateImportCount() {
  const boxes = [...document.querySelectorAll('.conn-io-item')];
  const n = boxes.filter((b) => b.checked).length;
  const ok = document.getElementById('conn-io-ok');
  if (!ok || !connImportFile) return;
  ok.textContent = n ? `Import ${n}` : 'Import';
  ok.disabled = n === 0;
  const all = document.getElementById('conn-io-all');
  if (all) {
    all.checked = boxes.length > 0 && n === boxes.length;
    all.indeterminate = n > 0 && n < boxes.length;
  }
}

async function doConnImport() {
  const err = document.getElementById('conn-io-error');
  const items = [...document.querySelectorAll('.conn-io-item')].map((box) => {
    const sel = box.closest('.conn-io-row').querySelector('select');
    return { index: Number(box.value), action: !box.checked ? 'skip' : sel ? sel.value : 'new' };
  });
  const passEl = document.getElementById('conn-io-pass');
  const ok = document.getElementById('conn-io-ok');
  ok.disabled = true;
  err.textContent = '';
  const res = await apiFetch('api/admin/connections/import', {
    method: 'POST',
    body: JSON.stringify({ file: connImportFile, passphrase: passEl ? passEl.value : null, items }),
  });
  ok.disabled = false;
  if (!res.ok) {
    err.textContent = await readError(res, 'Could not import');
    if (passEl) passEl.focus();
    return;
  }
  const r = await res.json();
  const line = (label, list) => list && list.length ? `<li>${label}: ${list.map(escapeHtml).join(', ')}</li>` : '';
  const notes = [
    line('Users not found here (left out)', r.missing_users),
    line('Groups not found here (left out)', r.missing_groups),
    line('Virtual machine servers not found here (link dropped)', r.missing_vm_servers),
    r.dropped_members ? `<li>${r.dropped_members} pool member${r.dropped_members === 1 ? ' was' : 's were'} not in the file or not imported, and ${r.dropped_members === 1 ? 'was' : 'were'} left out of the pool.</li>` : '',
    r.passwords_left_out ? `<li>${r.passwords_left_out} saved password${r.passwords_left_out === 1 ? '' : 's'} left out (no passphrase).</li>` : '',
    line('Not imported', r.failed),
  ].join('');
  connImportFile = null;
  showConnIo('Import finished', `
    <p class="conn-io-text"><strong>${r.added} added</strong>, ${r.replaced} replaced, ${r.skipped} skipped${r.passwords ? `, ${r.passwords} saved password${r.passwords === 1 ? '' : 's'} brought along` : ''}.</p>
    ${notes ? `<ul class="conn-io-notes">${notes}</ul>` : '<p class="pw-hint">Everything came across.</p>'}
    <p class="pw-hint">Connections whose owner was not found here belong to you now.</p>`, '', null);
  loadAdminConnections();
  if (typeof loadConnections === 'function') loadConnections();
}

// ================= Access: from the user's side, and many at once =================
// The connection editor lists who has one connection. These dialogs work the other way
// round: everything one user or group is given, and giving or removing access for many
// ticked connections at once. They reuse the export dialog (same fixed size).

const ACCESS_PERMS = [
  ['can_connect', 'Connect', 'Open the connection'],
  ['can_edit', 'Edit', 'Change the connection settings'],
  ['can_clipboard', 'Clipboard', 'Copy and paste (within what the connection allows)'],
  ['can_transfer', 'Files', 'Move files (within what the connection allows)'],
  ['can_power', 'Power', 'Start, shut down, reboot and force stop the linked virtual machine'],
];
const ACCESS_DEFAULT = { can_connect: true, can_edit: false, can_clipboard: true, can_transfer: true, can_power: false };

function accessPermsHtml(perms, cls = '') {
  return `<div class="access-perms ${cls}">${ACCESS_PERMS.map(([k, label, title]) =>
    `<label class="pw-check" title="${escapeHtml(title)}"><input type="checkbox" data-perm="${k}" ${perms[k] ? 'checked' : ''}/>${label}</label>`).join('')}</div>`;
}

function accessPermsFrom(el) {
  const p = {};
  el.querySelectorAll('[data-perm]').forEach((box) => { p[box.dataset.perm] = box.checked; });
  return p;
}

function accessTarget(c) {
  return c.protocol === 'local_pty' ? 'Remote server' : c.protocol === 'pool' ? 'Pool' : `${c.host}:${c.port}`;
}

/** Filter the rows of an access list by the text in its search box. */
function filterAccessRows(input) {
  const q = input.value.trim().toLowerCase();
  document.querySelectorAll('#conn-io-body .access-row').forEach((row) => {
    row.style.display = !q || row.dataset.search.includes(q) ? '' : 'none';
  });
}

async function loadAccessBasics() {
  const [cRes, uRes, gRes] = await Promise.all([apiFetch('api/connections'), apiFetch('api/users'), apiFetch('api/groups')]);
  if (!cRes.ok || !uRes.ok || !gRes.ok) throw new Error('Could not load connections, users and groups');
  state.usersCache = await uRes.json();
  state.groupsCache = await gRes.json();
  return (await cRes.json()).filter((c) => !c.shareToken);
}

/** "Connections…" on a user or group: tick what they may use. */
async function openAccessFor(kind, id) {
  const who = kind === 'user'
    ? (state.usersCache.find((u) => u.id === id) || {}).username
    : (state.groupsCache.find((g) => g.id === id) || {}).name;
  showConnIo(`Connections for ${who || kind}`, '<p class="conn-io-text">Loading…</p>', 'Save', null);
  try {
    const conns = await loadAccessBasics();
    const q = kind === 'user' ? `user_id=${encodeURIComponent(id)}` : `group_id=${encodeURIComponent(id)}`;
    const res = await apiFetch(`api/admin/access?${q}`);
    if (!res.ok) throw new Error(await readError(res, 'Could not load access'));
    const mine = new Map((await res.json()).grants.map((g) => [g.connection_id, g]));
    // A user may also get connections through groups: show that, so nothing is a surprise.
    const via = new Map();
    if (kind === 'user') {
      const groups = state.groupsCache.filter((g) => (g.member_ids || []).includes(id));
      const lists = await Promise.all(groups.map((g) => apiFetch(`api/admin/access?group_id=${encodeURIComponent(g.id)}`)
        .then((r) => (r.ok ? r.json() : { grants: [] })).then((d) => [g.name, d.grants])));
      for (const [name, grants] of lists) {
        for (const gr of grants) via.set(gr.connection_id, [...(via.get(gr.connection_id) || []), name]);
      }
    }
    const rows = conns.map((c) => {
      const g = mine.get(c.id);
      const notes = [
        c.is_global ? '<span class="access-note" title="Every user sees a global connection">Global</span>' : '',
        via.has(c.id) ? `<span class="access-note" title="Given through group membership">via ${via.get(c.id).map(escapeHtml).join(', ')}</span>` : '',
      ].join('');
      return `
        <div class="conn-io-row access-row" data-search="${escapeHtml(`${c.name} ${accessTarget(c)} ${c.tags || ''}`.toLowerCase())}">
          <label class="conn-io-pick">
            <input type="checkbox" class="access-pick" value="${escapeHtml(c.id)}" ${g ? 'checked' : ''} />
            ${connIconHtml(c.icon, c.protocol, 'conn-icon-sm')}
            <span class="conn-io-name">${escapeHtml(c.name)}</span>
            <span class="conn-io-target">${escapeHtml(accessTarget(c))}</span>
          </label>
          ${notes}
          ${accessPermsHtml(g || ACCESS_DEFAULT, g ? '' : 'off')}
        </div>`;
    }).join('');
    showConnIo(`Connections for ${who || kind}`, `
      <p class="conn-io-text">Tick the connections ${kind === 'user' ? 'this user' : 'the members of this group'} may use, and what they may do there. Untick to take access away.</p>
      <input type="search" class="form-input access-search" placeholder="Find a connection" autocomplete="off" />
      <div class="conn-io-list">${rows || '<p class="conn-io-text">No connections yet.</p>'}</div>
      <div id="conn-io-error" class="conn-io-error"></div>`, 'Save', () => saveAccessFor(kind, id));
  } catch (err) {
    showConnIo(`Connections for ${who || kind}`, `<p class="conn-io-error">${escapeHtml(err.message)}</p>`, '', null);
  }
}

async function saveAccessFor(kind, id) {
  const grants = [...document.querySelectorAll('#conn-io-body .access-pick:checked')].map((box) => ({
    connection_id: box.value,
    ...accessPermsFrom(box.closest('.access-row')),
  }));
  const ok = document.getElementById('conn-io-ok');
  ok.disabled = true;
  const res = await apiFetch('api/admin/access', {
    method: 'PUT',
    body: JSON.stringify({ [kind === 'user' ? 'user_id' : 'group_id']: id, grants }),
  });
  if (!res.ok) {
    document.getElementById('conn-io-error').textContent = await readError(res, 'Could not save');
    ok.disabled = false;
    return;
  }
  closeConnIo();
  showToast('Access saved', 'success');
  loadAdminConnections();
}

/** "Assign selected…" on Admin > Connections: give or remove access in one go. */
async function openBulkAccess() {
  const ids = [...connPicked];
  if (!ids.length) return;
  showConnIo('Assign connections', '<p class="conn-io-text">Loading…</p>', 'Give access', null);
  try {
    const conns = await loadAccessBasics();
    const names = ids.map((cid) => (conns.find((c) => c.id === cid) || {}).name).filter(Boolean);
    const shown = names.slice(0, 6).map((n) => `<strong>${escapeHtml(n)}</strong>`).join(', ') + (names.length > 6 ? ` and ${names.length - 6} more` : '');
    const row = (kind, x, label) => `
      <div class="conn-io-row access-row" data-search="${escapeHtml(label.toLowerCase())}">
        <label class="conn-io-pick">
          <input type="checkbox" class="access-target" data-kind="${kind}" value="${escapeHtml(x.id)}" />
          <span class="conn-io-name">${escapeHtml(label)}</span>
          ${kind === 'group' ? `<span class="access-note">Group · ${(x.member_ids || []).length} member${(x.member_ids || []).length === 1 ? '' : 's'}</span>` : ''}
          ${kind === 'user' && x.role === 'admin' ? '<span class="access-note" title="Admins can use every connection anyway">Admin · has all</span>' : ''}
        </label>
      </div>`;
    const rows = state.groupsCache.map((g) => row('group', g, g.name)).join('') +
      state.usersCache.map((u) => row('user', u, u.username)).join('');
    showConnIo('Assign connections', `
      <p class="conn-io-text">${ids.length} connection${ids.length === 1 ? '' : 's'}: ${shown}.</p>
      <div class="access-mode" role="radiogroup">
        <label class="pw-check"><input type="radio" name="access-mode" value="give" checked /> Give access</label>
        <label class="pw-check"><input type="radio" name="access-mode" value="remove" /> Remove access</label>
      </div>
      <div id="access-bulk-perms">
        <span class="conn-io-label">They may</span>
        ${accessPermsHtml(ACCESS_DEFAULT)}
      </div>
      <p class="pw-hint" id="access-bulk-hint">Anyone ticked who already has some of these connections gets these permissions instead. Others keep their access.</p>
      <input type="search" class="form-input access-search" placeholder="Find a user or group" autocomplete="off" />
      <div class="conn-io-list">${rows || '<p class="conn-io-text">No users or groups.</p>'}</div>
      <div id="conn-io-error" class="conn-io-error"></div>`, 'Give access', () => saveBulkAccess(ids));
  } catch (err) {
    showConnIo('Assign connections', `<p class="conn-io-error">${escapeHtml(err.message)}</p>`, '', null);
  }
}

async function saveBulkAccess(ids) {
  const action = document.querySelector('#conn-io-body [name="access-mode"]:checked').value;
  const targets = [...document.querySelectorAll('#conn-io-body .access-target:checked')].map((box) =>
    (box.dataset.kind === 'user' ? { user_id: box.value } : { group_id: box.value }));
  const err = document.getElementById('conn-io-error');
  if (!targets.length) {
    err.textContent = 'Tick at least one user or group';
    return;
  }
  const ok = document.getElementById('conn-io-ok');
  ok.disabled = true;
  const res = await apiFetch('api/admin/access/bulk', {
    method: 'POST',
    body: JSON.stringify({ connection_ids: ids, targets, action, ...accessPermsFrom(document.getElementById('access-bulk-perms')) }),
  });
  if (!res.ok) {
    err.textContent = await readError(res, 'Could not save');
    ok.disabled = false;
    return;
  }
  const d = await res.json();
  closeConnIo();
  showToast(action === 'give'
    ? `Access given: ${d.targets} × ${d.connections} connection${d.connections === 1 ? '' : 's'}`
    : (d.changed ? `Access removed (${d.changed})` : 'Nothing to remove: they had no access'), 'success');
  loadAdminConnections();
}

/** "Who has access" cell on Admin > Connections. */
function accessSummaryHtml(c) {
  const list = c.assigned_to || [];
  const chips = list.map((n) => n.startsWith('Group: ')
    ? `<span class="access-chip group" title="Group">${escapeHtml(n.slice(7))}</span>`
    : `<span class="access-chip">${escapeHtml(n)}</span>`);
  const shown = chips.slice(0, 3).join('') + (chips.length > 3 ? `<span class="access-chip more" title="${escapeHtml(list.slice(3).map((n) => n.replace(/^Group: /, '')).join(', '))}">+${chips.length - 3}</span>` : '');
  const everyone = c.is_global ? '<span class="access-chip global" title="Global: every user sees it">Everyone</span>' : '';
  return `<button type="button" class="access-cell" data-conn-access="${escapeHtml(c.id)}" title="Change who has access">${everyone}${shown || (everyone ? '' : '<span class="text-muted">Nobody yet</span>')}</button>`;
}

document.addEventListener('input', (e) => {
  if (e.target.matches('#conn-io-body .access-search')) filterAccessRows(e.target);
});

document.addEventListener('change', (e) => {
  if (e.target.matches('#conn-io-body .access-pick')) {
    e.target.closest('.access-row').querySelector('.access-perms').classList.toggle('off', !e.target.checked);
  } else if (e.target.matches('#conn-io-body [name="access-mode"]')) {
    const give = e.target.value === 'give';
    document.getElementById('access-bulk-perms').style.display = give ? '' : 'none';
    document.getElementById('access-bulk-hint').textContent = give
      ? 'Anyone ticked who already has some of these connections gets these permissions instead. Others keep their access.'
      : 'The ticked users and groups lose these connections. Others keep their access. Global connections stay visible to everyone.';
    document.getElementById('conn-io-ok').textContent = give ? 'Give access' : 'Remove access';
  }
});

document.addEventListener('click', (e) => {
  const u = e.target.closest('[data-access-user]');
  if (u) return void openAccessFor('user', u.dataset.accessUser);
  if (e.target.closest('#conn-assign-selected')) return void openBulkAccess();
  const cell = e.target.closest('[data-conn-access]');
  if (cell) {
    openEditConnectionModal(cell.dataset.connAccess);
    if (typeof switchConnTab === 'function') setTimeout(() => switchConnTab('access'), 0);
  }
});

// ================= Esc closes the top window =================
// One Esc closes only the window on top (the one below stays open). A window with a form
// asks first when something in it was changed and not saved, so a stray Esc never throws
// away a half-filled connection. Runs before every other key handler.

/** Windows Esc may close, with how; `guard` asks before discarding unsaved changes. */
const ESC_LAYERS = {
  'connection-edit-modal': { close: () => closeConnectionEditModal(), guard: true },
  'user-edit-modal': { close: () => closeUserEditModal(), guard: true },
  'conn-io': { close: () => closeConnIo(), guard: true },
  'group-members': { close: () => closeGroupMembers(), guard: true },
  'home-customize': { close: (o) => o.querySelector('[data-hc-cancel]')?.click(), guard: true },
  'tile-edit': { close: (o) => o.querySelector('#tile-edit-cancel')?.click(), guard: true },
  'group-edit': { close: (o) => o.querySelector('#group-edit-cancel')?.click(), guard: true },
  'icon-picker': { close: () => closeIconPicker() },
  'connections-modal': { close: () => (state.connectionSearch ? clearDirText() : closeConnectionsModal()) },
  'admin-panel': { close: () => closeAdminPanel() },
  'settings-panel': { close: () => closePersonalSettings() },
  'help-panel': { close: () => closeHelpCenter() },
  'about-modal': { close: () => closeAboutModal() },
};

function markEscDirty(id) {
  const el = document.getElementById(id);
  if (el) el.dataset.dirty = '1';
}

/** The visible window on top: highest stacking level, then the one added last. */
function topEscLayer() {
  let top = null;
  let topZ = -Infinity;
  for (const el of document.querySelectorAll('.modal-overlay')) {
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden') continue;
    const z = parseInt(cs.zIndex, 10) || 0;
    if (z >= topZ) { top = el; topZ = z; }
  }
  return top;
}

let escAsking = false;

window.addEventListener('keydown', async (e) => {
  if (e.key !== 'Escape') return;
  const top = topEscLayer();
  const layer = top && ESC_LAYERS[top.id];
  if (!layer) return; // no window, or one with its own Esc rules (prompts, sign-in, 2FA)
  e.preventDefault();
  e.stopImmediatePropagation();
  // A held-down Esc closes one window, not a whole stack (and never answers the question).
  if (escAsking || e.repeat) return;
  if (layer.guard && top.dataset.dirty) {
    escAsking = true;
    const r = await openUiDialog({
      title: 'Discard your changes?',
      message: 'Something in this window was changed and not saved yet.',
      okText: 'Keep editing',
      cancelText: 'Discard',
      cancelValue: 'discard',
    });
    escAsking = false;
    if (r !== 'discard') return; // Keep editing, Esc, the X: nothing is lost
  }
  delete top.dataset.dirty;
  layer.close(top);
}, true);

// Typing, ticking and choosing in a guarded window counts as a change (search boxes do not).
for (const type of ['input', 'change']) {
  document.addEventListener(type, (e) => {
    const t = e.target;
    if (!t || !t.closest || t.type === 'search' || t.type === 'file') return;
    const overlay = t.closest('.modal-overlay');
    if (overlay && ESC_LAYERS[overlay.id]?.guard) overlay.dataset.dirty = '1';
  }, true);
}
// Adding or removing an assignment row in the editor is a change too.
document.addEventListener('click', (e) => {
  if (e.target.closest && e.target.closest('#connection-edit-modal .assign-remove, #connection-edit-modal [onclick^="addAssignmentRow"]')) markEscDirty('connection-edit-modal');
}, true);
// A window that opens or closes starts clean.
document.addEventListener('DOMContentLoaded', () => {
  const watch = new MutationObserver((list) => {
    for (const m of list) {
      const el = m.target;
      const shown = el.style.display !== 'none' && el.style.display !== '';
      if (el.dataset.escShown !== String(shown)) {
        el.dataset.escShown = String(shown);
        delete el.dataset.dirty;
      }
    }
  });
  for (const id of ['connection-edit-modal', 'user-edit-modal', 'conn-io', 'group-members']) {
    const el = document.getElementById(id);
    if (el) watch.observe(el, { attributes: true, attributeFilter: ['style'] });
  }
});
