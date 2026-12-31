import {
  DEFAULT_BUDGET_RULES,
  ENVELOPE_META,
  computeFinancialState,
  createRequestId,
  formatEuroCents,
  formatMonthAccusative,
  formatMonthTitle,
  formatShortMonthGenitive,
  fromCents,
  generateCSV,
  getMonthKey,
  isAdvanceIncomeTx,
  normalizeBudgetRules,
  normalizeEnvelopeKey,
  previewIncomeDistribution,
  shiftMonth,
  splitEuroCentsParts,
  suggestBillingMonthForExpense,
  suggestBillingMonthForIncome,
  toCents
} from './accounting.js';
import {
  extractPrimaryKeyword,
  matchEnvelopeKey,
  parseVoiceExpenses
} from './parser.js';
import { backend } from './supabaseClient.js';

// Мінімалістичні тонкі SVG-іконки (без емодзі)
const SVG_ICONS = {
  home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V20h14V9.5"/></svg>',
  history: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l3 2"/></svg>',
  settings: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-1.8-.3 1.6 1.6 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.6 1.6 0 0 0-1-1.5 1.6 1.6 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.6 1.6 0 0 0 .3-1.8 1.6 1.6 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.6 1.6 0 0 0 1.5-1 1.6 1.6 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.6 1.6 0 0 0 1.8.3H9a1.6 1.6 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.6 1.6 0 0 0 1 1.5 1.6 1.6 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.6 1.6 0 0 0-.3 1.8V9a1.6 1.6 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.6 1.6 0 0 0-1.5 1Z"/></svg>',
  mic: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0"/><line x1="12" y1="18" x2="12" y2="21"/><line x1="9" y1="21" x2="15" y2="21"/></svg>',
  wallet: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M19 7H5a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2Z"/><circle cx="16.5" cy="13" r="1.2"/></svg>',
  cart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="19" r="1.4"/><circle cx="17" cy="19" r="1.4"/><path d="M3 5h2l2.2 9.5a1.5 1.5 0 0 0 1.5 1.2h8.5a1.5 1.5 0 0 0 1.4-1.1L20 8H6.2"/></svg>',
  fuel: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 20V6a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v14"/><path d="M4 20h12"/><path d="M15 9h2a2 2 0 0 1 2 2v5a1.5 1.5 0 0 1-3 0v-3h-1"/><rect x="7.5" y="7" width="5" height="4" rx="0.8"/></svg>',
  calendar: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/></svg>',
  shield: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l7 3v5c0 4.5-3 8.2-7 10-4-1.8-7-5.5-7-10V6l7-3Z"/></svg>',
  plane: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2Z"/></svg>',
  x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg>'
};

const MONTH_SHORT_LIST = [
  'Січ', 'Лют', 'Бер', 'Кві', 'Тра', 'Чер',
  'Лип', 'Сер', 'Вер', 'Жов', 'Лис', 'Гру'
];

// --- Глобальний UI-стан ---
const ui = {
  activeTab: 'home', // 'home' | 'history' | 'obligations' | 'settings'
  selectedMonth: todayISO().slice(0, 7),
  historyFilter: 'all', // 'all' | 'expense' | 'income' | 'unplanned' | envelopeKey
  historyQuery: '',
  pendingCascade: null, // { label, amountCents, chipsByKey }
  pendingLaunchAction: null, // 'voice' | 'expense' | 'income' | null
  data: {
    settings: {
      id: 1,
      initial_balance: 0,
      voice_mode: 'keyboard',
      voice_lang: 'uk',
      budget_rules: DEFAULT_BUDGET_RULES,
      reconciled_months: {}
    },
    members: [],
    categories: [],
    recurringPayments: [],
    debts: [],
    annualPayments: [],
    incomeAllocations: [],
    envelopeTransfers: [],
    wordRules: [],
    transactions: []
  }
};

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function todayISO() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function formatHumanDate(iso) {
  const t = todayISO();
  const [, m, d] = String(iso || '').split('-').map(Number);
  const shortM = ['січ.', 'лют.', 'бер.', 'квіт.', 'трав.', 'черв.', 'лип.', 'серп.', 'вер.', 'жовт.', 'лист.', 'груд.'];
  const base = `${d || 1} ${shortM[(m || 1) - 1]}`;
  if (iso === t) return `Сьогодні, ${base}`;
  return base;
}

const inFlightSubmits = new Set();
async function withSubmitLock(key, btn, fn) {
  if (inFlightSubmits.has(key)) return;
  inFlightSubmits.add(key);
  const prevDisabled = btn ? btn.disabled : false;
  if (btn) btn.disabled = true;
  try {
    return await fn();
  } finally {
    inFlightSubmits.delete(key);
    if (btn && btn.isConnected) btn.disabled = prevDisabled;
  }
}

let toastTimer = null;
function showToast(msg) {
  const root = document.getElementById('toast-root');
  if (!root) return;
  root.innerHTML = '';
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = msg;
  root.appendChild(el);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.remove(), 2200);
}

function hydrateStaticIcons() {
  document.querySelectorAll('.ico-slot[data-ico]').forEach((el) => {
    const key = el.dataset.ico;
    if (SVG_ICONS[key]) el.innerHTML = SVG_ICONS[key];
  });
}

function getCurrentMember() {
  const user = backend.getCurrentUser();
  if (!user) return ui.data.members[0] || null;
  return ui.data.members.find((m) => m.user_id === user.id) || ui.data.members[0] || null;
}

function getActivePersonalKey() {
  const me = getCurrentMember();
  return (me?.income_role === 'partner' || Number(me?.slot) === 2) ? 'self_partner' : 'self_vlad';
}

function getVoiceLang() {
  return localStorage.getItem('hf_voice_lang') || ui.data.settings?.voice_lang || 'uk';
}

function getEffectiveVoiceMode() {
  return localStorage.getItem('hf_voice_mode_pref') || ui.data.settings?.voice_mode || 'keyboard';
}

function getLearnedRulesObj() {
  const map = {};
  for (const r of ui.data.wordRules || []) {
    if (r.keyword && r.envelope_key) map[r.keyword] = r.envelope_key;
  }
  return map;
}

function getMemberNameByRole(role) {
  const members = ui.data.members || [];
  const match = role === 'partner'
    ? members.find((m) => m.income_role === 'partner' || Number(m.slot) === 2)
    : members.find((m) => m.income_role === 'primary' || Number(m.slot) === 1);
  if (match?.display_name) return match.display_name;
  return role === 'partner' ? 'Masha' : 'Vlad';
}

function getExpenseEnvelopeChoices(activePersonalKey = getActivePersonalKey()) {
  const selfName = activePersonalKey === 'self_partner'
    ? getMemberNameByRole('partner')
    : getMemberNameByRole('primary');
  const selfLabel = `Собі (${selfName})`;
  return [
    { key: 'food', label: 'Їжа', color: '#4B8B6B' },
    { key: 'fuel', label: 'Пальне', color: '#C78338' },
    { key: 'remaining', label: 'Лишається', color: '#1F6B48' },
    { key: activePersonalKey, label: selfLabel, color: '#56708A' },
    { key: 'annual', label: 'Річні', color: '#7F687E' },
    { key: 'deposit', label: 'Депозит', color: '#2F7068' },
    { key: 'travel', label: 'Подорож', color: '#4E6E91' }
  ];
}

function getShortEnvelopeLabel(key) {
  const nk = normalizeEnvelopeKey(key);
  if (nk === 'self_vlad') return `Собі (${getMemberNameByRole('primary')})`;
  if (nk === 'self_partner') return `Собі (${getMemberNameByRole('partner')})`;
  return ENVELOPE_META[nk]?.shortLabel || nk || 'Лишається';
}

function buildRadialDialSVG(litTicks, status, totalTicks = 48) {
  const litColor = status === 'red'
    ? '#F57C73'
    : status === 'yellow'
      ? '#F2B84B'
      : status === 'waiting'
        ? '#B0A79C'
        : '#52DB9D';
  const dimColor = '#3B3530';
  const lines = [];
  for (let i = 0; i < totalTicks; i += 1) {
    const angle = (i / totalTicks) * Math.PI * 2 - Math.PI / 2;
    const isMajor = i % 6 === 0;
    const r1 = isMajor ? 92 : 96;
    const r2 = 104;
    const x1 = (107 + Math.cos(angle) * r1).toFixed(1);
    const y1 = (107 + Math.sin(angle) * r1).toFixed(1);
    const x2 = (107 + Math.cos(angle) * r2).toFixed(1);
    const y2 = (107 + Math.sin(angle) * r2).toFixed(1);
    const isLit = i < litTicks;
    const stroke = isLit ? litColor : dimColor;
    const sw = isLit ? (isMajor ? '2.4' : '1.7') : '1.3';
    const op = isLit ? '0.95' : '0.6';
    lines.push(`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${stroke}" stroke-width="${sw}" stroke-linecap="round" opacity="${op}" />`);
  }
  return `<svg class="dial-svg" viewBox="0 0 214 214" aria-hidden="true">${lines.join('')}</svg>`;
}

const VALID_LAUNCH_ACTIONS = new Set(['voice', 'expense', 'income']);

function readLaunchActionFromURL() {
  try {
    const action = new URLSearchParams(window.location.search).get('action');
    if (action && VALID_LAUNCH_ACTIONS.has(action)) {
      ui.pendingLaunchAction = action;
    }
  } catch {
    ui.pendingLaunchAction = null;
  }
}

function consumeLaunchAction() {
  const action = ui.pendingLaunchAction;
  if (!action) return;
  ui.pendingLaunchAction = null;
  try {
    const url = new URL(window.location.href);
    url.searchParams.delete('action');
    window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
  } catch {
    // Ігноруємо, якщо браузер не дозволяє змінити URL
  }
  if (action === 'voice') openVoiceModal({ autoFocus: true });
  else if (action === 'expense') openExpenseModal();
  else if (action === 'income') openIncomeModal();
}

async function copyTextToClipboard(text) {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Переходимо до резервного способу нижче
    }
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    ta.style.pointerEvents = 'none';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}

// --- ВХІД (Vlad / Masha) ТА FACE ID / TOUCH ID (WebAuthn Platform Lock) ---
const BIOMETRIC_KEY = 'hf_biometric_lock_v1';
const BIOMETRIC_DISABLED_KEY = 'hf_biometric_disabled_v1';
const BIOMETRIC_GRACE_MS = 30000;
const BIOMETRIC_PROMPT_GRACE_MS = 1500;
let unlockedThisLaunch = false;
let lastBackgroundAt = 0;
let lastUnlockAt = 0;
let biometricPromptInFlight = false;
let activeRecognition = null;

function stopActiveRecognition() {
  if (!activeRecognition) return;
  try {
    activeRecognition.onresult = null;
    activeRecognition.onerror = null;
    activeRecognition.onend = null;
    activeRecognition.stop();
  } catch { /* ignore */ }
  activeRecognition = null;
}

function getValidRpId() {
  const host = String(window.location.hostname || '').trim();
  if (!host || /^(\d+\.){3}\d+$/.test(host) || host.includes(':')) return undefined;
  return host;
}

function formatBiometricError(err) {
  if (!err) return 'Невідома помилка Face ID';
  if (err.name === 'NotAllowedError') return 'Скасовано — спробуйте ще раз або увійдіть паролем';
  if (err.name === 'InvalidStateError') return 'Face ID уже прив’язано до цього пристрою';
  if (err.name === 'NotSupportedError') return 'Цей пристрій або браузер не підтримує Face ID';
  if (err.name === 'SecurityError') return `Помилка безпеки (${err.message || 'потрібен HTTPS'})`;
  return err.name ? `${err.name}: ${err.message || ''}`.trim() : (err.message || 'Помилка Face ID');
}

function normalizeLoginEmail(raw) {
  const v = String(raw || '').trim().toLowerCase();
  if (v === 'vlad' || v === 'влад') return 'vlad@home.budget';
  if (v === 'masha' || v === 'маша' || v === 'maria' || v === 'марія') return 'masha@home.budget';
  return v;
}

function bytesToBase64Url(buf) {
  const bytes = new Uint8Array(buf);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 1) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(str) {
  const norm = String(str || '').replace(/-/g, '+').replace(/_/g, '/');
  const padded = norm + '='.repeat((4 - (norm.length % 4)) % 4);
  const bin = atob(padded);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
  return out;
}

function getBiometricConfig() {
  try {
    const raw = localStorage.getItem(BIOMETRIC_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function saveBiometricConfig(cfg) {
  try {
    localStorage.setItem(BIOMETRIC_KEY, JSON.stringify(cfg));
  } catch { /* ignore */ }
}

function clearBiometricConfig() {
  try {
    localStorage.removeItem(BIOMETRIC_KEY);
  } catch { /* ignore */ }
}

function isBiometricAvailable() {
  return Boolean(window.isSecureContext && window.PublicKeyCredential && navigator.credentials);
}

function isBiometricDisabledForCurrentUser() {
  const user = backend.getCurrentUser();
  if (!user?.id) return false;
  try {
    return localStorage.getItem(BIOMETRIC_DISABLED_KEY) === user.id;
  } catch {
    return false;
  }
}

function setBiometricDisabledForUser(userId, disabled) {
  try {
    if (disabled && userId) localStorage.setItem(BIOMETRIC_DISABLED_KEY, userId);
    else localStorage.removeItem(BIOMETRIC_DISABLED_KEY);
  } catch { /* ignore */ }
}

function isBiometricEnabledForCurrentUser() {
  const cfg = getBiometricConfig();
  const user = backend.getCurrentUser();
  return Boolean(cfg?.enabled && cfg.credentialId && user?.id && cfg.userId === user.id);
}

function shouldEnforceBiometricGate() {
  if (!backend.isAuthenticated()) return false;
  if (isBiometricEnabledForCurrentUser()) return true;
  if (backend.mode === 'cloud' && !isBiometricDisabledForCurrentUser()) return true;
  return false;
}

async function enableBiometricLock({ onErrorElId = null, onSuccess = null } = {}) {
  const errEl = onErrorElId ? document.getElementById(onErrorElId) : null;
  if (errEl) errEl.classList.add('hidden');
  if (!isBiometricAvailable()) {
    const msg = 'Face ID недоступний у цьому браузері або без HTTPS';
    if (errEl) {
      errEl.textContent = msg;
      errEl.classList.remove('hidden');
    } else {
      showToast(msg);
    }
    return;
  }
  const user = backend.getCurrentUser();
  const me = getCurrentMember();
  if (!user?.id) return;
  const label = me?.display_name || user.email || 'Користувач';
  const rpId = getValidRpId();

  biometricPromptInFlight = true;
  try {
    const challenge = crypto.getRandomValues(new Uint8Array(32));
    const userIdBytes = new TextEncoder().encode(user.id);
    const rp = rpId ? { name: 'Наш Бюджет', id: rpId } : { name: 'Наш Бюджет' };
    // Важливо: викликаємо credentials.create ДО будь-якого await, щоб iOS не скидав жест користувача
    const cred = await navigator.credentials.create({
      publicKey: {
        challenge,
        rp,
        user: {
          id: userIdBytes,
          name: user.email || label,
          displayName: label
        },
        pubKeyCredParams: [
          { type: 'public-key', alg: -7 },
          { type: 'public-key', alg: -257 }
        ],
        authenticatorSelection: {
          authenticatorAttachment: 'platform',
          userVerification: 'required',
          residentKey: 'preferred'
        },
        timeout: 60000,
        attestation: 'none'
      }
    });
    if (!cred?.rawId) throw new Error('Не вдалося створити ключ Face ID');
    setBiometricDisabledForUser(user.id, false);
    saveBiometricConfig({
      enabled: true,
      credentialId: bytesToBase64Url(cred.rawId),
      userId: user.id,
      label
    });
    unlockedThisLaunch = true;
    lastUnlockAt = Date.now();
    showToast('Face ID увімкнено ✓');
    if (onSuccess) onSuccess();
    else renderAll();
  } catch (err) {
    const msg = formatBiometricError(err);
    if (errEl) {
      errEl.textContent = msg;
      errEl.classList.remove('hidden');
    } else {
      showToast(msg);
    }
  } finally {
    biometricPromptInFlight = false;
  }
}

function disableBiometricLock() {
  const user = backend.getCurrentUser();
  setBiometricDisabledForUser(user?.id, true);
  clearBiometricConfig();
  showToast('Face ID вимкнено');
  renderAll();
}

function hideBiometricSetupScreen() {
  document.getElementById('biometric-setup-screen')?.classList.add('hidden');
  document.getElementById('setup-bio-error')?.classList.add('hidden');
}

function showBiometricSetupScreen() {
  const me = getCurrentMember();
  const labelEl = document.getElementById('setup-bio-label');
  if (labelEl) {
    const name = me?.display_name ? `${me.display_name}, н` : 'Н';
    labelEl.textContent = `${name}атисніть один раз — далі застосунок сам скануватиме Face ID при вході`;
  }
  document.getElementById('setup-bio-error')?.classList.add('hidden');
  document.getElementById('auth-screen')?.classList.add('hidden');
  document.getElementById('app-shell')?.classList.add('hidden');
  document.getElementById('biometric-lock-screen')?.classList.add('hidden');
  document.getElementById('biometric-setup-screen')?.classList.remove('hidden');
}

function hideBiometricLockScreen() {
  document.getElementById('biometric-lock-screen')?.classList.add('hidden');
  document.getElementById('lock-error')?.classList.add('hidden');
}

function showBiometricLockScreen() {
  const me = getCurrentMember();
  const cfg = getBiometricConfig();
  const label = me?.display_name || cfg?.label || 'Користувач';
  const labelEl = document.getElementById('lock-user-label');
  if (labelEl) labelEl.textContent = `${label} · підтвердьте Face ID`;
  document.getElementById('lock-error')?.classList.add('hidden');
  document.getElementById('auth-screen')?.classList.add('hidden');
  document.getElementById('app-shell')?.classList.add('hidden');
  document.getElementById('biometric-setup-screen')?.classList.add('hidden');
  document.getElementById('biometric-lock-screen')?.classList.remove('hidden');
}

async function unlockWithBiometric({ silentCancel = false } = {}) {
  if (biometricPromptInFlight) return;
  const errEl = document.getElementById('lock-error');
  if (errEl && !silentCancel) errEl.classList.add('hidden');
  const cfg = getBiometricConfig();
  if (!cfg?.credentialId || !isBiometricAvailable()) {
    if (errEl && !silentCancel) {
      errEl.textContent = 'Face ID недоступний — увійдіть паролем';
      errEl.classList.remove('hidden');
    }
    return;
  }
  biometricPromptInFlight = true;
  try {
    const challenge = crypto.getRandomValues(new Uint8Array(32));
    const rpId = getValidRpId();
    const publicKey = {
      challenge,
      allowCredentials: [{ id: base64UrlToBytes(cfg.credentialId), type: 'public-key' }],
      userVerification: 'required',
      timeout: 60000
    };
    if (rpId) publicKey.rpId = rpId;
    const assertion = await navigator.credentials.get({ publicKey });
    if (!assertion) throw new Error('Підтвердження не пройдено');
    unlockedThisLaunch = true;
    lastUnlockAt = Date.now();
    hideBiometricLockScreen();
    showAppShell();
    consumeLaunchAction();
  } catch (err) {
    if (silentCancel && (err?.name === 'NotAllowedError' || err?.name === 'AbortError' || err?.name === 'SecurityError')) {
      return;
    }
    if (errEl) {
      errEl.textContent = formatBiometricError(err);
      errEl.classList.remove('hidden');
    }
  } finally {
    biometricPromptInFlight = false;
  }
}

// --- ІНІЦІАЛІЗАЦІЯ ТА ЗАВАНТАЖЕННЯ ---
async function boot() {
  hydrateStaticIcons();
  readLaunchActionFromURL();
  if ('serviceWorker' in navigator) {
    const hadController = Boolean(navigator.serviceWorker.controller);
    let swReloading = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController || swReloading) return;
      swReloading = true;
      window.location.reload();
    });
    navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' })
      .then((reg) => reg.update().catch(() => {}))
      .catch(() => {});
  }
  bindGlobalEvents();

  if (!backend.isAuthenticated()) {
    showAuthScreen();
    return;
  }

  const cached = backend.getCachedSnapshot();
  if (cached) {
    ui.data = cached;
  }

  // На кожному новому відкритті PWA (unlockedThisLaunch === false) блокуємо екран без винятків
  if (!unlockedThisLaunch && isBiometricEnabledForCurrentUser()) {
    showBiometricLockScreen();
    unlockWithBiometric({ silentCancel: true });
    await syncData({ silent: true, keepHidden: true });
    return;
  }

  if (!unlockedThisLaunch && backend.mode === 'cloud' && !isBiometricDisabledForCurrentUser()) {
    showBiometricSetupScreen();
    await syncData({ silent: true, keepHidden: true });
    return;
  }

  unlockedThisLaunch = true;
  showAppShell();
  if (cached) renderAll();
  await syncData({ silent: Boolean(cached) });
  if (backend.isAuthenticated()) consumeLaunchAction();
}

function showAuthScreen() {
  hideBiometricSetupScreen();
  hideBiometricLockScreen();
  document.getElementById('auth-screen').classList.remove('hidden');
  document.getElementById('app-shell').classList.add('hidden');
}

function showAppShell() {
  hideBiometricSetupScreen();
  hideBiometricLockScreen();
  document.getElementById('auth-screen').classList.add('hidden');
  document.getElementById('app-shell').classList.remove('hidden');
}

async function syncData({ silent = false, keepHidden = false } = {}) {
  try {
    const fresh = await backend.fetchAllData();
    ui.data = fresh;
    renderAll();
    if (!silent && !keepHidden) showToast('Дані оновлено');
  } catch (err) {
    if (!backend.isAuthenticated()) {
      showAuthScreen();
      return;
    }
    if (!keepHidden) showToast(err.message || 'Помилка оновлення');
  }
}

// --- СПІЛЬНА ВЕРХНЯ ПАНЕЛЬ (Правка #6: іконки Історія і Налаштування) ---
function renderTopHeader(fin, { title = null } = {}) {
  const me = getCurrentMember();
  const initial = (me?.display_name || 'В').trim().charAt(0).toUpperCase();

  return `
    <header class="hero-header">
      <div class="month-nav">
        <button type="button" class="month-nav-btn tactile" data-action="prev-month" aria-label="Попередній місяць">‹</button>
        <span class="month-title">${esc(formatMonthTitle(fin.viewMonth))}</span>
        <button type="button" class="month-nav-btn tactile" data-action="next-month" aria-label="Наступний місяць">›</button>
      </div>
      <div class="header-icons">
        <button type="button" class="icon-btn tactile ${ui.activeTab === 'history' ? 'active' : ''}" data-tab="history" aria-label="Історія" title="Історія">
          <span class="ico-slot">${SVG_ICONS.history}</span>
        </button>
        <button type="button" class="icon-btn tactile ${ui.activeTab === 'settings' ? 'active' : ''}" data-tab="settings" aria-label="Налаштування" title="Налаштування">
          <span class="ico-slot">${SVG_ICONS.settings}</span>
        </button>
        <span class="user-badge" title="${esc(me?.display_name || '')}">${esc(initial)}</span>
      </div>
    </header>
    ${title ? `<h1 class="subpage-title">${esc(title)}</h1>` : ''}
  `;
}

// --- ГОЛОВНИЙ РЕНДЕР ---
function renderAll() {
  const me = getCurrentMember();
  const fin = computeFinancialState(ui.data, ui.selectedMonth, todayISO(), me?.user_id);

  const modeLabel = document.getElementById('desktop-mode-label');
  if (modeLabel) {
    modeLabel.textContent = backend.mode === 'local' ? 'Локальний режим' : 'Спільні хмарні дані';
  }

  // Синхронізуємо активне кільце кнопки мікрофона зі світлофором
  const statusAccent = fin.pace.status === 'red'
    ? '#F57C73'
    : fin.pace.status === 'yellow'
      ? '#F2B84B'
      : fin.pace.status === 'waiting'
        ? '#B0A79C'
        : '#52DB9D';
  document.documentElement.style.setProperty('--accent-hero', statusAccent);

  document.querySelectorAll('.side-link[data-tab]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tab === ui.activeTab);
  });

  const main = document.getElementById('main-view');
  if (ui.activeTab === 'home') main.innerHTML = renderHomeView(fin);
  else if (ui.activeTab === 'history') main.innerHTML = renderHistoryView(fin);
  else if (ui.activeTab === 'obligations') main.innerHTML = renderObligationsView(fin);
  else if (ui.activeTab === 'settings') main.innerHTML = renderSettingsView(fin);

  if (ui.activeTab === 'home' && ui.pendingCascade) {
    const cascadeData = ui.pendingCascade;
    ui.pendingCascade = null;
    playMoneyCascade(cascadeData);
  }
}

// --- 1. ГОЛОВНИЙ ЕКРАН (V4 + усі 9 правок) ---
function renderHomeView(fin) {
  const parts = splitEuroCentsParts(fin.remainingCents, { forceDecimals: true });
  const isLongNumber = `${parts.sign}${parts.wholeStr}`.length >= 6;
  const heroIntSizeStyle = isLongNumber ? 'font-size:32px;' : '';

  // Правка #4: рівно 1 рядок під цифрою — слово стану і сума на день (або «Чекаємо зарплату» до зарплати)
  const heroEyebrow = fin.pace.status === 'waiting' ? 'До зарплати' : 'Лишається на місяць';
  const paceLine = fin.pace.status === 'waiting'
    ? fin.pace.label
    : `${fin.pace.label} · ${formatEuroCents(fin.pace.perDayCents)} / день`;

  const envelopesHTML = fin.homeEnvelopes.map((env) => {
    const barColor = env.isOverspend ? '#B42318' : env.color;
    return `
      <div class="env-row" data-action="filter-by-envelope" data-env="${esc(env.key)}" role="button" tabindex="0">
        <div class="env-row-icon" style="background:${env.color}20;color:${env.color};">
          ${SVG_ICONS[env.icon] || SVG_ICONS.wallet}
        </div>
        <div class="env-row-body">
          <div class="env-row-top">
            <span class="env-name">${esc(env.label)}</span>
            <div class="env-right tabular">
              <span class="env-plus-chip" data-cascade-chip="${esc(env.key)}"></span>
              <span class="env-val ${env.isOverspend ? 'overspend' : ''}">${esc(env.displayText)}</span>
            </div>
          </div>
          <div class="bar-track">
            <div class="bar-fill" data-cascade-bar="${esc(env.key)}" style="width:${env.progressPct}%;background:${barColor};"></div>
          </div>
        </div>
      </div>
    `;
  }).join('');

  // Правки #1 і #2: найближчий (або прострочений) платіж, ніколи не обрізати, кнопка «Оплатити» → «✓»
  const np = fin.nearestPayment;
  let billHTML = '';
  if (np) {
    const isOverdue = Boolean(np.isOverdue);
    const isPaid = Boolean(np.paid) && !isOverdue;
    const kicker = isOverdue ? `Прострочено · ${np.dateLabel}` : `Найближчий платіж · ${np.dateLabel}`;
    billHTML = `
      <div class="nearest-bill-row ${isOverdue ? 'overdue' : ''}" data-nearest-bill>
        <div class="bill-info">
          <div class="bill-kicker">${esc(kicker)}</div>
          <div class="bill-main-text tabular">${esc(np.name)} · ${esc(formatEuroCents(np.amountCents))}</div>
        </div>
        ${isPaid
          ? '<span class="bill-paid-mark" aria-label="Оплачено">✓</span>'
          : `<button type="button" class="bill-pay-btn tactile" data-action="pay-bill" data-kind="${esc(np.kind)}" data-id="${esc(np.id)}" data-month="${esc(np.billingMonth)}" data-amt-cents="${np.amountCents}">Оплатити</button>`}
      </div>
    `;
  } else {
    billHTML = `
      <div class="nearest-bill-row">
        <div class="bill-info">
          <div class="bill-kicker">Найближчий платіж</div>
          <div class="bill-main-text">Усі платежі закрито або ще не додані</div>
        </div>
        <button type="button" class="bill-pay-btn tactile" data-tab="obligations">Відкрити</button>
      </div>
    `;
  }

  // Нижче першого екрана (прокрутка): тиждень, попередження за 2 міс., незаплановане за місяць
  const prevShort = formatShortMonthGenitive(fin.prevMonth);
  const unplannedCountText = fin.unplannedThisMonth.count === 1
    ? '1 покупка'
    : `${fin.unplannedThisMonth.count} покупок`;
  const prevUnplannedText = `${fin.unplannedPrevMonth.count} · ${formatEuroCents(fin.unplannedPrevMonth.totalCents)}`;

  const invariantErrorHTML = !fin.invariant.ok
    ? `<div class="info-card danger" data-invariant-error>
         <div style="font-size:13px;font-weight:700;">Помилка балансу конвертів</div>
         <div style="font-size:12.5px;margin-top:2px;" class="tabular">
           Розбіжність: ${esc(formatEuroCents(fin.invariant.diffCents, { showPlus: true }))} (сума 9 конвертів не збігається з рахунком).
         </div>
       </div>`
    : '';

  const unallocatedHTML = fin.invariant.hasUnallocated
    ? `<div class="info-card warn" data-unallocated-notice>
         <div style="font-size:13px;font-weight:700;">Є нерозподілений дохід: ${esc(formatEuroCents(fin.invariant.unallocatedIncomeCents))}</div>
         <div style="font-size:12.5px;margin-top:2px;">Старий запис без розбиття по конвертах — перевірте в Історії.</div>
       </div>`
    : '';

  const advanceHTML = fin.upcomingAdvance
    ? `<div class="info-card" data-upcoming-advance>
         <div class="week-row">
           <span class="week-label">Уже на ${esc(fin.upcomingAdvance.label)}</span>
           <span class="week-val tabular" style="font-size:16px;">${esc(formatEuroCents(fin.upcomingAdvance.amountCents))}</span>
         </div>
       </div>`
    : '';

  const salaryAlertHTML = fin.salaryMissingAlert
    ? `<div class="info-card warn" data-salary-missing-alert>
         <div class="week-row" style="align-items:center;">
           <div>
             <div style="font-size:13px;font-weight:700;">Ще не додано зарплату</div>
             <div style="font-size:12px;">Після ${fin.rules.salaryDueByDay}-го числа новий місяць ще не почався.</div>
           </div>
           <button type="button" class="bill-pay-btn tactile" data-action="open-income">Додати</button>
         </div>
       </div>`
    : '';

  const depositLoanHTML = fin.depositLoans.totalOutstandingCents > 0
    ? `<div class="info-card warn" data-deposit-loan-notice>
         <div class="week-row">
           <span style="font-size:13px;font-weight:700;">Позичено з депозиту</span>
           <span class="tabular" style="font-size:14px;font-weight:700;">${esc(formatEuroCents(fin.depositLoans.totalOutstandingCents))}</span>
         </div>
         <div style="font-size:12px;margin-top:2px;">Автоматично повернеться із «Фіксованих» після зарплати.</div>
       </div>`
    : '';

  const depositWarningsHTML = (fin.depositWarnings || []).map((w) => `
    <div class="info-card warn" data-deposit-warning>
      <div style="font-size:13px;font-weight:700;">${esc(w.message)}</div>
      <div style="font-size:12.5px;margin-top:2px;">${esc(w.advice)}</div>
    </div>
  `).join('');

  const monthCloseHTML = fin.monthClosePrompt
    ? `<div class="info-card" data-month-close-prompt>
         <div class="week-row" style="align-items:center;">
           <div style="min-width:0;">
             <div style="font-size:13px;font-weight:700;">Залишок за ${esc(fin.monthClosePrompt.fromLabel)}: ${esc(formatEuroCents(fin.monthClosePrompt.amountCents))}</div>
             <div style="font-size:12px;color:var(--oat-muted);">
               ${fin.monthClosePrompt.toDepositCents > 0 ? `У Депозит ${esc(formatEuroCents(fin.monthClosePrompt.toDepositCents))}` : ''}${fin.monthClosePrompt.toDepositCents > 0 && fin.monthClosePrompt.toTravelCents > 0 ? ' · ' : ''}${fin.monthClosePrompt.toTravelCents > 0 ? `у Подорож ${esc(formatEuroCents(fin.monthClosePrompt.toTravelCents))}` : ''}
             </div>
           </div>
           <button type="button" class="btn btn-primary btn-sm tactile" style="white-space:nowrap;"
             data-action="accept-month-close"
             data-from-month="${esc(fin.monthClosePrompt.fromMonth)}"
             data-to-deposit="${fin.monthClosePrompt.toDepositCents}"
             data-to-travel="${fin.monthClosePrompt.toTravelCents}">Перенести</button>
         </div>
       </div>`
    : '';

  const foodCoverHTML = fin.foodCoverPrompt
    ? `<div class="info-card warn" data-food-cover-prompt>
         <div class="week-row" style="align-items:center;">
           <div style="min-width:0;">
             <div style="font-size:13px;font-weight:700;">Їжа в мінусі: ${esc(formatEuroCents(fin.foodCoverPrompt.deficitCents))}</div>
             <div style="font-size:12px;">Перекрити з «Лишається» (${esc(formatEuroCents(fin.foodCoverPrompt.canCoverCents))})?</div>
           </div>
           <button type="button" class="bill-pay-btn tactile"
             data-action="cover-food-deficit"
             data-amount="${fin.foodCoverPrompt.canCoverCents}">Перекрити</button>
         </div>
       </div>`
    : '';

  const finishedDebtsHTML = (fin.finishedDebtsPrompts || []).map((fd) => `
    <div class="info-card">
      <div style="font-size:13px;font-weight:700;">Борг «${esc(fd.name)}» закрито ✓</div>
      <div style="font-size:12px;color:var(--oat-muted);margin-top:2px;" class="tabular">
        Вивільнено ${esc(formatEuroCents(fd.freedCents))}/міс · типово: Депозит, потім Подорож.
      </div>
    </div>
  `).join('');

  const reconcileHTML = fin.needsReconciliation
    ? `<div class="info-card" data-reconcile-prompt>
         <div class="week-row" style="align-items:center;">
           <div>
             <div style="font-size:13px;font-weight:700;">Звірка з банком</div>
             <div style="font-size:12px;color:var(--oat-muted);">Раз на місяць перевірте реальний залишок на рахунках.</div>
           </div>
           <button type="button" class="btn btn-sand btn-sm tactile" data-action="open-reconcile-modal">Звірити</button>
         </div>
       </div>`
    : '';

  const warningsHTML = fin.annualWarnings.map((w) => `
    <div class="info-card warn">
      <div style="font-size:13px;font-weight:700;">Попередження: ${esc(w.name)} (${esc(w.dueLabel)})</div>
      <div style="font-size:12.5px;margin-top:2px;" class="tabular">
        Потрібно ${esc(formatEuroCents(w.amountCents))} · не вистачить ${esc(formatEuroCents(w.shortfallCents))}
      </div>
    </div>
  `).join('');

  const periodEndShort = `${Number(fin.pace.periodEndDate.slice(8, 10))} ${formatShortMonthGenitive(fin.pace.periodEndDate.slice(0, 7))}`;

  const futureHint = fin.futureIncomeCents > 0
    ? `<div class="info-card">
         <div class="week-row">
           <span class="week-label">Запланований дохід (ще не діє)</span>
           <span class="week-val tabular" style="font-size:15px;">${esc(formatEuroCents(fin.futureIncomeCents))}</span>
         </div>
       </div>`
    : '';

  const moreActionableHTML = fin.actionablePayments.length > 1
    ? `<button type="button" class="btn btn-sand btn-sm btn-block" data-tab="obligations">
         Усі платежі, борги й річні (${fin.actionablePayments.length} до оплати)
       </button>`
    : `<button type="button" class="btn btn-sand btn-sm btn-block" data-tab="obligations">
         Платежі, борги й річні
       </button>`;

  return `
    <section class="home-fold">
      <div class="hero-zone" id="hero-zone">
        <div class="hero-aura status-${fin.pace.status}"></div>

        <svg id="flow-svg" class="flow-svg" viewBox="0 0 375 278" fill="none" aria-hidden="true">
          <path class="flow-path" d="M187 96 C187 160, 56 196, 44 278" stroke="#56708A" stroke-width="2.1" stroke-linecap="round"/>
          <path class="flow-path" d="M187 96 C187 164, 110 202, 102 278" stroke="#4B8B6B" stroke-width="2.1" stroke-linecap="round" style="animation-delay:50ms"/>
          <path class="flow-path" d="M187 96 C187 170, 162 208, 158 278" stroke="#C78338" stroke-width="2.1" stroke-linecap="round" style="animation-delay:100ms"/>
          <path class="flow-path" d="M187 96 C187 170, 214 208, 218 278" stroke="#7F687E" stroke-width="2.1" stroke-linecap="round" style="animation-delay:150ms"/>
          <path class="flow-path" d="M187 96 C187 164, 266 202, 274 278" stroke="#2F7068" stroke-width="2.1" stroke-linecap="round" style="animation-delay:200ms"/>
          <path class="flow-path" d="M187 96 C187 160, 320 196, 332 278" stroke="#4E6E91" stroke-width="2.1" stroke-linecap="round" style="animation-delay:250ms"/>
        </svg>

        ${renderTopHeader(fin)}

        <div id="cascade-pill" class="cascade-pill tabular"></div>

        <div class="dial-wrap" id="dial-wrap">
          ${buildRadialDialSVG(fin.dial.litTicks, fin.pace.status, 48)}
          <div class="dial-center">
            <div class="hero-eyebrow">${esc(heroEyebrow)}</div>
            <div class="hero-number status-${fin.pace.status} tabular" id="hero-balance-value" data-dial-lit="${fin.dial.litTicks}" data-dial-pct="${fin.dial.pct}">
              <span class="hero-int" style="${heroIntSizeStyle}">${esc(parts.sign + parts.wholeStr)}</span><span class="hero-dec">${esc(parts.decStr)}</span>
            </div>
            <div class="hero-pace-line status-${fin.pace.status} tabular">${esc(paceLine)}</div>
          </div>
        </div>
      </div>

      <div class="oat-sheet">
        <div class="sheet-section-head">
          <h2 class="sheet-title">Конверти</h2>
          <button type="button" class="sheet-link" data-tab="obligations">Фіксовані й борги</button>
        </div>

        <div class="env-list">
          ${envelopesHTML}
        </div>

        <div class="sheet-divider"></div>

        ${billHTML}

        <div class="dock-spacer"></div>
      </div>
    </section>

    <section class="below-fold">
      ${invariantErrorHTML}
      ${unallocatedHTML}
      ${advanceHTML}
      ${salaryAlertHTML}
      ${depositLoanHTML}
      ${depositWarningsHTML}
      ${monthCloseHTML}
      ${foodCoverHTML}
      ${finishedDebtsHTML}
      ${reconcileHTML}

      <div class="info-card">
        <div class="week-row">
          <span class="week-label">На цей тиждень</span>
          <span class="week-val tabular">${esc(formatEuroCents(fin.pace.perWeekCents))}</span>
        </div>
        <div class="sub-stat tabular">
          До ${esc(periodEndShort)} лишилось днів: ${fin.pace.daysLeft} · Циферблат: ${fin.dial.pct}% (${fin.dial.litTicks}/48)
        </div>
      </div>

      ${warningsHTML}

      <div class="info-card">
        <div class="week-row">
          <span class="week-label">Незаплановане за місяць</span>
          <span class="week-val tabular" id="unplanned-summary-val">${esc(formatEuroCents(fin.unplannedThisMonth.totalCents))}</span>
        </div>
        <div class="sub-stat tabular" id="unplanned-summary-meta">
          ${esc(unplannedCountText)} · у ${esc(prevShort)}: ${esc(prevUnplannedText)}
        </div>
      </div>

      ${futureHint}

      ${moreActionableHTML}
    </section>
  `;
}

// Характерна анімація «розльоту грошей» (без службових написів і без зеленої плашки!)
function playMoneyCascade({ label, chipsByKey }) {
  const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const pill = document.getElementById('cascade-pill');
  const flowSvg = document.getElementById('flow-svg');
  const dialWrap = document.getElementById('dial-wrap');
  if (!pill || !flowSvg || !dialWrap) return;

  pill.textContent = label;
  pill.classList.add('show');

  if (!reduced) {
    dialWrap.classList.add('dimmed');
    flowSvg.classList.remove('flow-active');
    void flowSvg.offsetWidth;
    flowSvg.classList.add('flow-active');
  }

  let delay = 140;
  Object.entries(chipsByKey || {}).forEach(([envKey, amountCents]) => {
    if (!(amountCents > 0)) return;
    const chip = document.querySelector(`[data-cascade-chip="${envKey}"]`);
    const bar = document.querySelector(`[data-cascade-bar="${envKey}"]`);
    if (bar && !reduced) {
      const targetWidth = bar.style.width;
      bar.style.transition = 'none';
      bar.style.width = '4%';
      setTimeout(() => {
        bar.style.transition = 'width 520ms cubic-bezier(0.23, 1, 0.32, 1)';
        bar.style.width = targetWidth;
      }, delay);
    }
    if (chip) {
      chip.textContent = formatEuroCents(amountCents, { showPlus: true });
      setTimeout(() => chip.classList.add('show'), delay);
    }
    delay += 100;
  });

  setTimeout(() => {
    dialWrap.classList.remove('dimmed');
    pill.classList.remove('show');
    document.querySelectorAll('.env-plus-chip').forEach((el) => el.classList.remove('show'));
  }, reduced ? 1200 : 2100);
}

// --- 2. ІСТОРІЯ ЗАПИСІВ ---
function renderHistoryView(fin) {
  const memMap = new Map((ui.data.members || []).map((m) => [m.user_id, m.display_name]));
  const rows = [];

  for (const tx of ui.data.transactions || []) {
    const mKey = tx.billing_month || getMonthKey(tx.entry_date);
    if (mKey !== fin.viewMonth) continue;

    if (ui.historyFilter === 'expense' && tx.kind !== 'expense') continue;
    if (ui.historyFilter === 'income' && tx.kind !== 'income') continue;
    if (ui.historyFilter === 'unplanned' && !tx.is_unplanned) continue;
    const normEnv = tx.envelope_key ? normalizeEnvelopeKey(tx.envelope_key) : '';
    if (
      !['all', 'expense', 'income', 'unplanned'].includes(ui.historyFilter) &&
      normEnv !== normalizeEnvelopeKey(ui.historyFilter)
    ) continue;

    const whoName = memMap.get(tx.who_user_id) || '';
    const isFutureIncome = tx.kind === 'income' && String(tx.entry_date) > fin.today;
    const isAdvance = isAdvanceIncomeTx(tx);
    const isReconciliation = Boolean(tx.is_reconciliation);
    const envLabel = tx.kind === 'income'
      ? (isFutureIncome ? 'Запланований дохід' : isAdvance ? 'Аванс (розподілено)' : 'Дохід (розподілено)')
      : getShortEnvelopeLabel(normEnv || 'remaining');
    const title = tx.note || (tx.kind === 'income' ? 'Дохід' : envLabel);

    if (ui.historyQuery) {
      const q = ui.historyQuery.toLowerCase();
      if (!title.toLowerCase().includes(q) && !envLabel.toLowerCase().includes(q) && !whoName.toLowerCase().includes(q)) {
        continue;
      }
    }

    rows.push({
      id: tx.id,
      date: tx.entry_date,
      created: tx.created_at || '',
      kind: tx.kind,
      title,
      envLabel,
      whoName,
      isUnplanned: Boolean(tx.is_unplanned),
      isUrgent: Boolean(tx.unplanned_urgent),
      isFutureIncome,
      isAdvance,
      isReconciliation,
      amountCents: toCents(tx.amount)
    });
  }

  rows.sort((a, b) => (b.date + b.created).localeCompare(a.date + a.created));

  const filterChips = [
    ['all', 'Усі'],
    ['expense', 'Витрати'],
    ['income', 'Доходи'],
    ['unplanned', 'Незаплановане'],
    ['food', 'Їжа'],
    ['fuel', 'Пальне'],
    ['remaining', 'Лишається'],
    ['deposit', 'Депозит'],
    ['travel', 'Подорож'],
    ['fixed', 'Фіксовані'],
    ['annual', 'Річні'],
    [fin.activePersonalKey, 'Собі']
  ];

  return `
    <div class="subpage-wrap">
      <div class="subpage-header">
        ${renderTopHeader(fin, { title: 'Історія' })}
      </div>
      <div class="subpage-body">
        <div class="info-card">
          <input id="history-search-input" class="input" type="search" placeholder="Пошук за назвою або конвертом..." value="${esc(ui.historyQuery)}" style="margin-bottom:10px;" />
          <div class="pill-row">
            ${filterChips.map(([k, lbl]) => `
              <button type="button" class="pill ${ui.historyFilter === k ? 'active' : ''}" data-action="history-filter" data-val="${esc(k)}">${esc(lbl)}</button>
            `).join('')}
          </div>
        </div>

        ${rows.length === 0
          ? `<div class="info-card" style="text-align:center;color:var(--oat-muted);">Записів за цим фільтром немає.</div>`
          : `<div class="list-stack">
              ${rows.map((r) => `
                <div class="item-row clickable" data-action="edit-tx" data-id="${r.id}">
                  <div class="item-main">
                    <div class="item-title">${esc(r.title)}</div>
                    <div class="item-meta">
                      ${esc(formatHumanDate(r.date))} · ${esc(r.envLabel)}${r.whoName ? ` · ${esc(r.whoName)}` : ''}
                      ${r.isUnplanned ? ` <span class="badge unplanned">${r.isUrgent ? 'Незаплановане · терміново' : 'Незаплановане'}</span>` : ''}
                      ${r.isAdvance ? ' <span class="badge">Аванс</span>' : ''}
                      ${r.isReconciliation ? ' <span class="badge">Звірка</span>' : ''}
                      ${r.isFutureIncome ? ' <span class="badge">Ще не діє</span>' : ''}
                    </div>
                  </div>
                  <div class="item-amt tabular ${r.kind === 'income' ? 'income' : ''}">
                    ${r.kind === 'income' ? formatEuroCents(r.amountCents, { showPlus: true }) : `−${formatEuroCents(r.amountCents)}`}
                  </div>
                </div>
              `).join('')}
            </div>`}

        <button type="button" class="btn btn-sand btn-sm btn-block" data-tab="home">На головну</button>
      </div>
    </div>
  `;
}

// --- 3. ПЛАТЕЖІ, БОРГИ Й РІЧНІ ---
function renderObligationsView(fin) {
  const overdueHTML = fin.overduePayments.length > 0
    ? `<div class="info-card danger">
         <div class="sheet-title" style="color:var(--danger-badge-text);margin-bottom:8px;">Прострочено (${fin.overduePayments.length})</div>
         <div class="list-stack">
           ${fin.overduePayments.map((p) => `
             <div class="item-row overdue">
               <div class="item-main">
                 <div class="item-title">${esc(p.name)}</div>
                 <div class="item-meta tabular" style="color:var(--danger-badge-text);">${esc(p.dateLabel)} · ${esc(formatEuroCents(p.amountCents))}</div>
               </div>
               <button type="button" class="bill-pay-btn tactile" style="background:var(--danger-text);border-color:var(--danger-text);color:#fff;" data-action="pay-bill" data-kind="${esc(p.kind)}" data-id="${p.id}" data-month="${esc(p.billingMonth)}" data-amt-cents="${p.amountCents}">Оплатити</button>
             </div>
           `).join('')}
         </div>
       </div>`
    : '';

  const fixedHTML = fin.activeFixedView.length === 0
    ? `<div class="sub-stat">Фіксованих платежів ще немає.</div>`
    : `<div class="list-stack">
         ${fin.activeFixedView.map((rp) => {
           const tags = [];
           if (!rp.activeInView) tags.push('завершено');
           if (rp.rollover_unused) tags.push(`залишок ${formatEuroCents(rp.rolloverBalanceCents)}`);
           if (rp.interval_months > 1) tags.push(`раз на ${rp.interval_months} міс.`);
           if (rp.monthsRemaining != null && rp.activeInView) tags.push(`ще ${rp.monthsRemaining} міс.`);
           return `
             <div class="item-row">
               <div class="item-main clickable" data-action="open-fixed-modal" data-id="${rp.id}">
                 <div class="item-title">${esc(rp.name)}</div>
                 <div class="item-meta tabular">
                   ${esc(formatEuroCents(rp.amountCents))} · ${rp.due_day}-го числа${tags.length ? ` · ${esc(tags.join(' · '))}` : ''}
                 </div>
               </div>
               ${!rp.activeInView
                 ? '<span class="badge">Неактивний</span>'
                 : rp.paidView
                   ? '<span class="bill-paid-mark" aria-label="Оплачено">✓</span>'
                   : `<button type="button" class="bill-pay-btn tactile" data-action="pay-bill" data-kind="recurring" data-id="${rp.id}" data-month="${esc(fin.viewMonth)}" data-amt-cents="${rp.amountCents}">Оплатити</button>`}
             </div>
           `;
         }).join('')}
       </div>`;

  const annualHTML = fin.annualPayments.length === 0
    ? `<div class="sub-stat">Річних платежів ще немає.</div>`
    : `<div class="list-stack">
         ${fin.annualPayments.map((ap) => {
           const monthsTxt = (ap.due_months || []).length > 0
             ? ap.due_months.map((m) => MONTH_SHORT_LIST[m - 1]).join(', ')
             : 'вкажіть місяць';
           const warn = fin.annualWarnings.find((w) => w.id === ap.id);
           return `
             <div class="item-row clickable" data-action="open-annual-modal" data-id="${ap.id}">
               <div class="item-main">
                 <div class="item-title">${esc(ap.name)}</div>
                 <div class="item-meta tabular">
                   ${esc(formatEuroCents(ap.amount_cents))} · ${esc(monthsTxt)}
                   ${warn ? ` <span class="badge overdue">не вистачить ${esc(formatEuroCents(warn.shortfallCents))}</span>` : ''}
                 </div>
               </div>
               <span class="badge">Змінити</span>
             </div>
           `;
         }).join('')}
       </div>`;

  const debtsHTML = fin.debtsComputed.length === 0
    ? `<div class="sub-stat">Активних боргів немає.</div>`
    : `<div class="list-stack">
         ${fin.debtsComputed.map((d) => `
           <div class="item-row">
             <div class="item-main clickable" data-action="open-debt-modal" data-id="${d.id}">
               <div class="item-title">${esc(d.name)}</div>
               <div class="item-meta tabular">
                 Залишок: <b>${esc(formatEuroCents(d.remainingCents))}</b> · ${esc(formatEuroCents(d.monthlyCents))}/міс
                 ${d.isLinkedToFixed ? ' · у «Фіксованих»' : ''}
               </div>
             </div>
             ${d.isLinkedToFixed
               ? '<span class="badge">У фікс.</span>'
               : d.paidView
                 ? '<span class="bill-paid-mark" aria-label="Оплачено">✓</span>'
                 : `<button type="button" class="bill-pay-btn tactile" data-action="pay-bill" data-kind="debt" data-id="${d.id}" data-month="${esc(fin.viewMonth)}" data-amt-cents="${d.expectedThisMonthCents}">Оплатити</button>`}
           </div>
         `).join('')}
       </div>`;

  return `
    <div class="subpage-wrap">
      <div class="subpage-header">
        ${renderTopHeader(fin, { title: 'Платежі й борги' })}
      </div>
      <div class="subpage-body">
        ${overdueHTML}

        <div class="info-card">
          <div class="sheet-section-head">
            <h2 class="sheet-title tabular">Фіксовані (${esc(formatEuroCents(fin.activeFixedTotalCents))}/міс)</h2>
            <button type="button" class="btn btn-sand btn-sm" data-action="open-fixed-modal">+ Додати</button>
          </div>
          ${fixedHTML}
        </div>

        <div class="info-card">
          <div class="sheet-section-head">
            <h2 class="sheet-title tabular">Річні · у касі ${esc(formatEuroCents(fin.annualBalanceCents))}</h2>
            <button type="button" class="btn btn-sand btn-sm" data-action="open-annual-modal">+ Додати</button>
          </div>
          ${annualHTML}
        </div>

        <div class="info-card">
          <div class="sheet-section-head">
            <h2 class="sheet-title tabular">Борги · залишок ${esc(formatEuroCents(fin.totalDebtRemainingCents))}</h2>
            <button type="button" class="btn btn-sand btn-sm" data-action="open-debt-modal">+ Додати</button>
          </div>
          ${debtsHTML}
        </div>

        <button type="button" class="btn btn-sand btn-sm btn-block" data-tab="home">На головну</button>
      </div>
    </div>
  `;
}

// --- 4. НАЛАШТУВАННЯ (УСІ СУМИ, ВІДСОТКИ, ЛІМІТИ, МОВА ГОЛОСУ, СЛОВНИК СЛІВ, CSV) ---
function renderSettingsView(fin) {
  const r = fin.rules;
  const voiceLang = getVoiceLang();
  const voiceMode = getEffectiveVoiceMode();
  const rulesList = ui.data.wordRules || [];

  return `
    <div class="subpage-wrap">
      <div class="subpage-header">
        ${renderTopHeader(fin, { title: 'Налаштування' })}
      </div>
      <div class="subpage-body">
        <div class="info-card">
          <h2 class="sheet-title" style="margin-bottom:10px;">Правила розподілу доходу</h2>
          <form id="budget-rules-form">
            <div class="two-col">
              <div class="field">
                <label>Собі — ${esc(getMemberNameByRole('primary'))} (мін. %)</label>
                <input name="selfPercentMin" class="input tabular" type="number" min="15" max="80" value="${r.selfPercentMin}" />
              </div>
              <div class="field">
                <label>Собі — ${esc(getMemberNameByRole('partner'))} (%)</label>
                <input name="partnerSelfPercent" class="input tabular" type="number" min="0" max="80" value="${r.partnerSelfPercent}" />
              </div>
            </div>
            <div class="two-col">
              <div class="field">
                <label>Ліміт «Їжа» (€/міс)</label>
                <input name="partnerFoodCap" class="input tabular" type="text" inputmode="decimal" value="${fromCents(r.partnerFoodCapCents)}" />
              </div>
              <div class="field">
                <label>Перехід на новий план</label>
                <input name="switchMonth" class="input tabular" type="month" value="${esc(r.switchMonth)}" />
              </div>
            </div>
            <div class="two-col">
              <div class="field">
                <label>Річні до переходу (€)</label>
                <input name="annualBefore" class="input tabular" type="text" inputmode="decimal" value="${fromCents(r.vladPlanBeforeSwitch.annualCents)}" />
              </div>
              <div class="field">
                <label>Річні після переходу (€)</label>
                <input name="annualFrom" class="input tabular" type="text" inputmode="decimal" value="${fromCents(r.vladPlanFromSwitch.annualCents)}" />
              </div>
            </div>
            <div class="two-col">
              <div class="field">
                <label>Пальне (€/міс)</label>
                <input name="fuelCents" class="input tabular" type="text" inputmode="decimal" value="${fromCents(r.vladPlanBeforeSwitch.fuelCents)}" />
              </div>
              <div class="field">
                <label>Депозит після переходу (€)</label>
                <input name="depositFrom" class="input tabular" type="text" inputmode="decimal" value="${fromCents(r.vladPlanFromSwitch.depositCents)}" />
              </div>
            </div>
            <div class="two-col">
              <div class="field">
                <label>Ціль «Депозит» (€)</label>
                <input name="depositGoal" class="input tabular" type="text" inputmode="decimal" value="${fromCents(r.depositGoalCents)}" />
              </div>
              <div class="field">
                <label>Кап «Лишається» (€)</label>
                <input name="remainingCap" class="input tabular" type="text" inputmode="decimal" value="${fromCents(r.remainingCapCents)}" />
              </div>
            </div>
            <div class="two-col">
              <div class="field">
                <label>Поріг «Незаплановане» (€)</label>
                <input name="unplannedLimit" class="input tabular" type="text" inputmode="decimal" value="${fromCents(r.unplannedLimitCents)}" />
              </div>
              <div class="field">
                <label>Фіксовані за замовч. (€)</label>
                <input name="fixedDefault" class="input tabular" type="text" inputmode="decimal" value="${fromCents(r.vladPlanBeforeSwitch.fixedCents)}" />
              </div>
            </div>
            <div class="two-col">
              <div class="field">
                <label>Аванс із дня (1–28)</label>
                <input name="advanceFromDay" class="input tabular" type="number" min="1" max="28" value="${r.advanceFromDay}" />
              </div>
              <div class="field">
                <label>Зарплата до дня</label>
                <input name="salaryDueByDay" class="input tabular" type="number" min="1" max="28" value="${r.salaryDueByDay}" />
              </div>
            </div>
            <div class="field">
              <label>«На день» до числа наступного міс.</label>
              <input name="dailyCountUntilDay" class="input tabular" type="number" min="1" max="28" value="${r.dailyCountUntilDay}" />
            </div>
            <button type="submit" class="btn btn-primary btn-block">Зберегти правила</button>
          </form>
        </div>

        <div class="info-card">
          <h2 class="sheet-title" style="margin-bottom:8px;">Голосовий ввід</h2>
          <div class="field">
            <label>Мова розпізнавання</label>
            <div class="segmented" style="margin-bottom:0;">
              <button type="button" class="seg-btn ${voiceLang === 'uk' ? 'active' : ''}" data-action="set-voice-lang" data-val="uk">Українська</button>
              <button type="button" class="seg-btn ${voiceLang === 'es' ? 'active' : ''}" data-action="set-voice-lang" data-val="es">Español</button>
            </div>
          </div>
          <div class="field" style="margin-bottom:8px;">
            <label>Спосіб вводу на iPhone</label>
            <div class="two-col">
              <button type="button" class="btn btn-sm ${voiceMode === 'keyboard' ? 'btn-espresso' : 'btn-sand'}" data-action="set-voice-mode" data-val="keyboard">Клавіатура iOS</button>
              <button type="button" class="btn btn-sm ${voiceMode === 'webspeech' ? 'btn-espresso' : 'btn-sand'}" data-action="set-voice-mode" data-val="webspeech">Кнопка мікрофона</button>
            </div>
          </div>
          <div class="list-stack" style="margin-top:8px;">
            <button type="button" class="btn btn-sand btn-sm btn-block" data-action="copy-voice-shortcut">Скопіювати посилання для «Команд» iPhone</button>
            <details class="shortcut-guide">
              <summary>Як запустити через «Команди» / Siri</summary>
              <ol>
                <li>Натисніть кнопку вище, щоб скопіювати посилання швидкого запуску голосу.</li>
                <li>Відкрийте на iPhone додаток <strong>«Команди»</strong> і натисніть <strong>+</strong>, щоб створити нову команду.</li>
                <li>Додайте дію <strong>«Відкрити URL»</strong> і вставте скопійоване посилання.</li>
                <li>Назвіть команду, наприклад <em>«Запиши витрату»</em> — запускайте її через <em>«Siri, запиши витрату»</em> або винесіть на екран / кнопку дії.</li>
              </ol>
            </details>
            <a href="./voice-test.html" class="btn btn-sand btn-sm btn-block" style="text-decoration:none;">Стенд перевірки голосу</a>
          </div>
        </div>

        <div class="info-card">
          <h2 class="sheet-title" style="margin-bottom:8px;">Вивчені слова для конвертів</h2>
          ${rulesList.length === 0
            ? `<div class="sub-stat">Поки що порожньо. Коли виправите конверт після голосу, правило з'явиться тут.</div>`
            : `<div class="list-stack">
                 ${rulesList.map((wr) => `
                   <div class="item-row">
                     <div class="item-main">
                       <div class="item-title">${esc(wr.keyword)}</div>
                       <div class="item-meta">${esc(getShortEnvelopeLabel(wr.envelope_key))}</div>
                     </div>
                     <button type="button" class="btn btn-danger btn-sm" data-action="delete-word-rule" data-id="${wr.id}" data-kw="${esc(wr.keyword)}">Видалити</button>
                   </div>
                 `).join('')}
               </div>`}
        </div>

        <div class="info-card">
          <h2 class="sheet-title" style="margin-bottom:8px;">Вхід і безпека</h2>
          <div class="list-stack">
            <div id="settings-bio-error" class="form-error hidden"></div>
            ${isBiometricEnabledForCurrentUser()
              ? `<div class="sub-stat">Face ID / Touch ID увімкнено для цього пристрою.</div>
                 <button type="button" class="btn btn-sand btn-sm btn-block" data-action="disable-biometric">Вимкнути Face ID</button>`
              : `<div class="sub-stat">Заблокуйте відкриття бюджету через Face ID або Touch ID.</div>
                 <button type="button" class="btn btn-espresso btn-sm btn-block" data-action="enable-biometric">Увімкнути Face ID / Touch ID</button>`}
            ${backend.mode === 'cloud'
              ? `<button type="button" class="btn btn-sand btn-sm btn-block" data-action="open-password-modal">Змінити пароль входу</button>`
              : ''}
            <button type="button" class="btn btn-sand btn-sm btn-block" data-action="force-app-update">Оновити версію (v12)</button>
          </div>
        </div>

        <div class="info-card">
          <h2 class="sheet-title" style="margin-bottom:8px;">Учасники та дані</h2>
          <div class="list-stack" style="margin-bottom:10px;">
            ${(ui.data.members || []).map((m) => `
              <div style="display:flex;gap:8px;align-items:center;">
                <input class="input" type="text" id="member-name-${esc(m.user_id)}" value="${esc(m.display_name)}" aria-label="Ім'я учасника ${m.slot}" />
                <button type="button" class="btn btn-sand btn-sm" data-action="save-member-name" data-uid="${esc(m.user_id)}">Зберегти</button>
              </div>
            `).join('')}
          </div>

          <div class="list-stack">
            <button type="button" class="btn btn-sand btn-sm btn-block" data-action="seed-defaults">Заповнити стандартні 9 фіксованих і 5 річних</button>
            <button type="button" class="btn btn-sand btn-sm btn-block" data-action="export-csv">Експорт усіх операцій у CSV</button>
            ${backend.mode === 'local'
              ? `<div class="two-col">
                   <button type="button" class="btn btn-sand btn-sm" data-action="switch-local-user" data-slot="1">Активний: ${esc(getMemberNameByRole('primary'))}</button>
                   <button type="button" class="btn btn-sand btn-sm" data-action="switch-local-user" data-slot="2">Активний: ${esc(getMemberNameByRole('partner'))}</button>
                 </div>
                 <button type="button" class="btn btn-sand btn-sm btn-block" data-action="load-local-demo">Завантажити демо (січень 2027, 2 000 €)</button>
                 <button type="button" class="btn btn-danger btn-sm btn-block" data-action="reset-local-demo">Скинути локальні дані</button>`
              : ''}
            <button type="button" class="btn btn-danger btn-sm btn-block" data-action="logout">Вийти з акаунта</button>
          </div>
        </div>

        <button type="button" class="btn btn-sand btn-sm btn-block" data-tab="home">На головну</button>
      </div>
    </div>
  `;
}

// =====================================================================
// ШТОРКИ (MODAL SHEETS)
// =====================================================================

function openModal(html) {
  const root = document.getElementById('modal-root');
  root.innerHTML = `<div class="modal-sheet"><div class="sheet-handle"></div>${html}</div>`;
  root.classList.remove('hidden');
}

function closeModal() {
  stopActiveRecognition();
  const root = document.getElementById('modal-root');
  root.innerHTML = '';
  root.classList.add('hidden');
}

// Обов'язкове підтвердження перед кожним видаленням (TASK.md п. 6)
function openConfirmDeleteModal(message, onConfirm) {
  openModal(`
    <div class="modal-head">
      <h2 class="modal-title">Підтвердіть видалення</h2>
      <button type="button" class="btn btn-sand btn-sm" data-action="close-modal">Ні</button>
    </div>
    <p style="margin:0 0 16px;font-size:14px;color:var(--oat-ink);">${esc(message)}</p>
    <div class="two-col">
      <button type="button" class="btn btn-sand" data-action="close-modal">Скасувати</button>
      <button type="button" id="btn-confirm-delete" class="btn btn-danger">Так, видалити</button>
    </div>
  `);
  document.getElementById('btn-confirm-delete')?.addEventListener('click', async () => {
    try {
      await onConfirm();
      closeModal();
      await syncData({ silent: true });
      showToast('Видалено');
    } catch (err) {
      showToast(err.message || 'Помилка видалення');
    }
  });
}

// --- ШТОРКА 1: «ПРИЙШЛИ ГРОШІ» ---
function openIncomeModal() {
  const me = getCurrentMember();
  const initialRole = (me?.income_role === 'partner' || Number(me?.slot) === 2) ? 'partner' : 'primary';
  const rules0 = normalizeBudgetRules(ui.data.settings?.budget_rules);
  let role = initialRole;
  let amountRaw = '';
  let entryDate = todayISO();
  let billingMonth = suggestBillingMonthForIncome(entryDate, rules0) || ui.selectedMonth;
  let billingMonthTouched = false;
  let depositOverrideCents = null;
  let note = '';
  const reqId = createRequestId();

  const computeIncomePreview = (cents, bm) => {
    const f = computeFinancialState(ui.data, bm, todayISO(), me?.user_id);
    const owedThisMonth = role === 'primary' ? (f.depositLoans.byMonth[bm] || 0) : 0;
    const effectiveDepositCents = Math.max(0, f.depositBalanceCents) + owedThisMonth;
    const pv = previewIncomeDistribution({
      amountCents: cents,
      role,
      monthKey: bm,
      alreadyAllocatedMonth: f.alreadyAllocatedViewMonth,
      currentFuelBalanceCents: f.fuelCarriedBeforeViewCents,
      currentDepositBalanceCents: effectiveDepositCents,
      carryoverFoodDeficitCents: f.foodBalanceCents < 0 ? Math.abs(f.foodBalanceCents) : 0,
      depositOverrideCents,
      rules: f.rules,
      activeFixedTotalCents: f.activeFixedTotalCents > 0 ? f.activeFixedTotalCents : null
    });
    const fixedAlloc = pv.allocations.find((a) => a.envelopeKey === 'fixed');
    const autoRepayCents = owedThisMonth > 0 && fixedAlloc ? Math.min(fixedAlloc.amountCents, owedThisMonth) : 0;
    return { fin: f, pv, autoRepayCents };
  };

  const renderPreviewInner = (cents, bm) => {
    const { pv, autoRepayCents } = computeIncomePreview(cents, bm);
    const rowsHTML = cents > 0
      ? pv.allocations.map((a, idx) => `
          <div class="dist-row tabular ${idx === pv.allocations.length - 1 ? 'highlight' : ''}">
            <span>${esc(a.label)}${a.amountCents === 0 && a.alreadyFilledCents > 0 ? ' (заповнено)' : ''}</span>
            <span>${a.amountCents > 0 ? formatEuroCents(a.amountCents, { showPlus: true }) : '0 €'}</span>
          </div>
        `).join('')
      : `<div class="sub-stat">Введіть суму, щоб побачити розподіл по конвертах.</div>`;

    const repayHTML = autoRepayCents > 0
      ? `<div class="info-card" style="margin-top:8px;padding:9px 12px;font-size:12.5px;" data-auto-repay-note>
           З «Фіксованих» автоматично повернеться в Депозит: <b class="tabular">${esc(formatEuroCents(autoRepayCents))}</b>
         </div>`
      : '';

    const shortfallsHTML = pv.shortfalls.length > 0
      ? `<div class="info-card warn" style="margin-top:10px;padding:10px 12px;">
           <div style="font-size:12.5px;font-weight:700;margin-bottom:4px;">Не вистачає на цей місяць:</div>
           ${pv.shortfalls.map((s) => `
             <div style="font-size:12.5px;" class="tabular">• ${esc(s.label)}: бракує ${esc(formatEuroCents(s.missingCents))}</div>
           `).join('')}
         </div>`
      : '';

    return { pv, rowsHTML, repayHTML, shortfallsHTML };
  };

  const renderIncomeSheet = () => {
    const amountCents = toCents(amountRaw);
    const { pv, rowsHTML, repayHTML, shortfallsHTML } = renderPreviewInner(amountCents, billingMonth);
    const isFuture = entryDate > todayISO();
    const isAdvance = Boolean(entryDate && billingMonth && getMonthKey(entryDate) < billingMonth);
    const showExcessEditor = role === 'primary' && pv.hasExcessOverRemainingCap && pv.excessCents > 0;
    const depChoiceCents = pv.excessDepositCents;

    openModal(`
      <div class="modal-head">
        <h2 class="modal-title">Прийшли гроші</h2>
        <button type="button" class="btn btn-sand btn-sm" data-action="close-modal">Закрити</button>
      </div>

      <div class="segmented">
        <button type="button" class="seg-btn ${role === 'primary' ? 'active' : ''}" data-inc-role="primary">${esc(getMemberNameByRole('primary'))}</button>
        <button type="button" class="seg-btn ${role === 'partner' ? 'active' : ''}" data-inc-role="partner">${esc(getMemberNameByRole('partner'))}</button>
      </div>

      <div class="field">
        <label for="inc-amt">Сума (€)</label>
        <input id="inc-amt" class="input amount-input-big tabular" type="text" inputmode="decimal" placeholder="0" value="${esc(amountRaw)}" />
      </div>

      <div class="two-col">
        <div class="field">
          <label for="inc-date">Дата надходження</label>
          <input id="inc-date" class="input tabular" type="date" value="${esc(entryDate)}" />
        </div>
        <div class="field">
          <label for="inc-month">За який місяць</label>
          <input id="inc-month" class="input tabular" type="month" value="${esc(billingMonth)}" />
        </div>
      </div>

      <div class="field">
        <label for="inc-note">Нотатка</label>
        <input id="inc-note" class="input" type="text" placeholder="${isAdvance ? 'Аванс' : 'Зарплата'}" value="${esc(note)}" />
      </div>

      ${isAdvance ? `<div class="info-card" style="padding:9px 12px;font-size:12.5px;margin-bottom:10px;" data-advance-badge>Аванс на ${esc(formatMonthAccusative(billingMonth))} — не починає новий бюджетний місяць.</div>` : ''}
      ${isFuture ? `<div class="info-card" style="padding:9px 12px;font-size:12.5px;margin-bottom:10px;">Майбутній дохід не вплине на залишки до ${esc(formatHumanDate(entryDate).replace(/\.$/, ''))}.</div>` : ''}

      <div style="margin:6px 0 12px;">
        <div class="sheet-title" style="margin-bottom:4px;">Розподіл по черзі (${esc(formatMonthTitle(billingMonth))})</div>
        <div id="inc-preview-rows">${rowsHTML}</div>
        <div id="inc-auto-repay">${repayHTML}</div>
        <div id="inc-excess-box">
          ${showExcessEditor ? `
            <div class="info-card" style="margin-top:10px;padding:10px 12px;">
              <div style="font-size:12.5px;font-weight:700;margin-bottom:6px;">
                Понад 300 €: <span class="tabular">${esc(formatEuroCents(pv.excessCents))}</span> (можна змінити)
              </div>
              <div class="two-col" style="align-items:center;margin-bottom:6px;">
                <div class="field" style="margin:0;">
                  <label for="inc-dep-override">У Депозит (€)</label>
                  <input id="inc-dep-override" class="input tabular" type="text" inputmode="decimal" value="${esc(String(fromCents(depChoiceCents)).replace('.', ','))}" />
                </div>
                <div class="sub-stat tabular" style="margin:14px 0 0;">
                  У Подорож: <b id="inc-travel-readout">${esc(formatEuroCents(pv.excessTravelCents))}</b>
                </div>
              </div>
              <div style="display:flex;gap:6px;flex-wrap:wrap;">
                <button type="button" class="btn btn-sand btn-sm" data-excess-preset="auto">Авто (Депозит до цілі)</button>
                <button type="button" class="btn btn-sand btn-sm" data-excess-preset="travel">Усе в Подорож</button>
              </div>
            </div>
          ` : ''}
        </div>
        <div id="inc-shortfalls">${shortfallsHTML}</div>
      </div>

      <button type="button" id="btn-confirm-income" class="btn btn-primary btn-block" ${amountCents > 0 ? '' : 'disabled'}>
        Підтвердити
      </button>
    `);

    const syncInputs = () => {
      const a = document.getElementById('inc-amt');
      const d = document.getElementById('inc-date');
      const m = document.getElementById('inc-month');
      const n = document.getElementById('inc-note');
      if (a) amountRaw = a.value;
      if (d && d.value) entryDate = d.value;
      if (m && m.value) billingMonth = m.value;
      if (n) note = n.value;
    };

    const bindExcessControls = () => {
      document.getElementById('inc-dep-override')?.addEventListener('input', (ev) => {
        const centsNow = toCents(amountRaw);
        const { pv: pv0 } = computeIncomePreview(centsNow, billingMonth);
        depositOverrideCents = Math.min(pv0.excessCents, Math.max(0, toCents(ev.target.value)));
        const { pv: pv1, rowsHTML: rHtml, repayHTML: rpHtml } = renderPreviewInner(centsNow, billingMonth);
        const pr = document.getElementById('inc-preview-rows');
        const rp = document.getElementById('inc-auto-repay');
        const tr = document.getElementById('inc-travel-readout');
        if (pr) pr.innerHTML = rHtml;
        if (rp) rp.innerHTML = rpHtml;
        if (tr) tr.textContent = formatEuroCents(pv1.excessTravelCents);
      });
      document.querySelectorAll('[data-excess-preset]').forEach((btn) => {
        btn.addEventListener('click', () => {
          syncInputs();
          depositOverrideCents = btn.dataset.excessPreset === 'travel' ? 0 : null;
          renderIncomeSheet();
        });
      });
    };

    const updateLivePreview = () => {
      const prevExcess = Boolean(document.getElementById('inc-dep-override'));
      syncInputs();
      depositOverrideCents = null;
      const cents = toCents(amountRaw);
      const { pv: pvNow, rowsHTML: rHtml, repayHTML: rpHtml, shortfallsHTML: shHtml } = renderPreviewInner(cents, billingMonth);
      const needExcess = role === 'primary' && pvNow.hasExcessOverRemainingCap && pvNow.excessCents > 0;
      if (prevExcess !== needExcess) {
        renderIncomeSheet();
        const el = document.getElementById('inc-amt');
        el?.focus();
        return;
      }
      const pr = document.getElementById('inc-preview-rows');
      const rp = document.getElementById('inc-auto-repay');
      const sh = document.getElementById('inc-shortfalls');
      const btn = document.getElementById('btn-confirm-income');
      if (pr) pr.innerHTML = rHtml;
      if (rp) rp.innerHTML = rpHtml;
      if (sh) sh.innerHTML = shHtml;
      if (btn) btn.disabled = !(cents > 0);
    };

    document.getElementById('inc-amt')?.addEventListener('input', updateLivePreview);
    document.getElementById('inc-date')?.addEventListener('change', () => {
      syncInputs();
      if (!billingMonthTouched) {
        billingMonth = suggestBillingMonthForIncome(entryDate, rules0) || getMonthKey(entryDate);
        depositOverrideCents = null;
      }
      renderIncomeSheet();
    });
    document.getElementById('inc-month')?.addEventListener('change', () => {
      syncInputs();
      billingMonthTouched = true;
      depositOverrideCents = null;
      renderIncomeSheet();
    });
    document.querySelectorAll('[data-inc-role]').forEach((b) => {
      b.addEventListener('click', () => {
        syncInputs();
        role = b.dataset.incRole;
        depositOverrideCents = null;
        renderIncomeSheet();
      });
    });

    bindExcessControls();

    document.getElementById('btn-confirm-income')?.addEventListener('click', async (ev) => {
      const btn = ev.currentTarget;
      await withSubmitLock('income', btn, async () => {
        syncInputs();
        const cents = toCents(amountRaw);
        if (!(cents > 0)) return;
        const { pv: pvFinal } = computeIncomePreview(cents, billingMonth);
        const whoMember = (ui.data.members || []).find((m) =>
          role === 'partner' ? (m.income_role === 'partner' || Number(m.slot) === 2) : (m.income_role === 'primary' || Number(m.slot) === 1)
        ) || me;
        const isAdv = Boolean(entryDate && billingMonth && getMonthKey(entryDate) < billingMonth);

        try {
          await backend.createIncomeWithAllocations({
            amountCents: cents,
            whoUserId: whoMember?.user_id || null,
            entryDate,
            billingMonth,
            note: note.trim() || (isAdv ? 'Аванс' : 'Дохід'),
            allocations: pvFinal.allocations,
            existingTransfers: ui.data.envelopeTransfers || [],
            clientRequestId: reqId
          });

          const chipsByKey = {};
          for (const a of pvFinal.allocations) {
            if (a.amountCents > 0) chipsByKey[a.envelopeKey] = a.amountCents;
          }
          const whoLabel = getMemberNameByRole(role);
          ui.selectedMonth = isAdv ? getMonthKey(entryDate) : billingMonth;
          ui.activeTab = 'home';
          if (entryDate <= todayISO() && !isAdv) {
            ui.pendingCascade = {
              label: `${formatEuroCents(cents, { showPlus: true })} · ${whoLabel}`,
              amountCents: cents,
              chipsByKey
            };
          }
          closeModal();
          await syncData({ silent: true });
          if (entryDate > todayISO()) showToast('Заплановано на дату надходження');
          else if (isAdv) showToast(`Записано як аванс на ${formatMonthAccusative(billingMonth)} ✓`);
        } catch (err) {
          showToast(err.message || 'Помилка збереження');
        }
      });
    });
  };

  renderIncomeSheet();
  setTimeout(() => document.getElementById('inc-amt')?.focus(), 80);
}

// --- ШТОРКА 2: «ВИТРАТА ДОТИКАМИ» (без вибраного конверта не зберігати!) ---
function openExpenseModal(existingTx = null, prefill = null) {
  const me = getCurrentMember();
  const activePersonalKey = getActivePersonalKey();
  const choices = getExpenseEnvelopeChoices(activePersonalKey);
  const rules = normalizeBudgetRules(ui.data.settings?.budget_rules);
  const reqId = createRequestId();

  let amountRaw = existingTx
    ? String(fromCents(toCents(existingTx.amount))).replace('.', ',')
    : (prefill?.amountCents ? String(fromCents(prefill.amountCents)).replace('.', ',') : '');
  let selectedEnv = existingTx
    ? normalizeEnvelopeKey(existingTx.envelope_key || '')
    : (prefill?.envelopeKey ? normalizeEnvelopeKey(prefill.envelopeKey) : '');
  let note = existingTx?.note ?? (prefill?.note || '');
  let entryDate = existingTx?.entry_date || todayISO();
  let isUnplanned = Boolean(existingTx?.is_unplanned);
  let unplannedUrgent = Boolean(existingTx?.unplanned_urgent);
  let urgentChoiceMade = !existingTx || !isUnplanned || toCents(existingTx.amount) <= rules.unplannedLimitCents;
  let depositNonUrgentConfirmed = Boolean(existingTx && selectedEnv === 'deposit');

  const renderExpenseSheet = () => {
    const cents = toCents(amountRaw);
    const bmPreview = existingTx
      ? (existingTx.billing_month || getMonthKey(existingTx.entry_date))
      : (suggestBillingMonthForExpense(entryDate, ui.data.transactions, rules) || getMonthKey(entryDate));
    const needsUrgentPrompt = isUnplanned && cents > rules.unplannedLimitCents;
    const needsDepositWarn = selectedEnv === 'deposit' && !(isUnplanned && unplannedUrgent) && !depositNonUrgentConfirmed;
    const canSave = cents > 0 && Boolean(selectedEnv) && (!needsUrgentPrompt || urgentChoiceMade) && !needsDepositWarn;

    openModal(`
      <div class="modal-head">
        <h2 class="modal-title">${existingTx ? 'Редагувати витрату' : 'Витрата'}</h2>
        <button type="button" class="btn btn-sand btn-sm" data-action="close-modal">Закрити</button>
      </div>

      <div class="field">
        <label for="exp-amt">Сума (€)</label>
        <input id="exp-amt" class="input amount-input-big tabular" type="text" inputmode="decimal" placeholder="0" value="${esc(amountRaw)}" />
      </div>

      <div class="field">
        <label>Конверт (обов'язково)</label>
        <div class="env-grid">
          ${choices.map((c) => `
            <button type="button" class="env-tile tactile ${selectedEnv === c.key ? 'selected' : ''}" data-exp-env="${esc(c.key)}">
              <span class="env-dot" style="background:${selectedEnv === c.key ? '#52DB9D' : c.color};"></span>
              <span>${esc(c.label)}</span>
            </button>
          `).join('')}
        </div>
      </div>

      ${needsDepositWarn ? `
        <div class="urgent-box" data-deposit-nonurgent-warn style="margin-bottom:12px;">
          <div style="font-weight:700;">Депозит — для термінового або тимчасового. Точно взяти з Депозиту?</div>
          <div class="urgent-actions">
            <button type="button" class="btn btn-sm btn-sand" data-dep-warn="remaining">Обрати «Лишається»</button>
            <button type="button" class="btn btn-sm btn-espresso" data-dep-warn="confirm">Усе одно з Депозиту</button>
          </div>
        </div>
      ` : ''}

      <div class="two-col">
        <div class="field">
          <label for="exp-note">Назва (необов'язково)</label>
          <input id="exp-note" class="input" type="text" placeholder="Кава, продукти..." value="${esc(note)}" />
        </div>
        <div class="field">
          <label for="exp-date">Дата</label>
          <input id="exp-date" class="input tabular" type="date" value="${esc(entryDate)}" />
        </div>
      </div>

      ${bmPreview && bmPreview !== getMonthKey(entryDate)
        ? `<div class="sub-stat" style="margin:-6px 0 10px;">Бюджетний місяць: ${esc(formatMonthTitle(bmPreview))}</div>`
        : ''}

      <div style="margin-bottom:12px;">
        <button type="button" id="btn-toggle-unplanned" class="btn btn-sm ${isUnplanned ? '' : 'btn-sand'}" style="${isUnplanned ? 'background:var(--warn-bg);border-color:#CFA050;color:var(--warn-text);' : ''}">
          ${isUnplanned ? '✓ Незаплановане' : 'Позначити: Незаплановане'}
        </button>

        ${needsUrgentPrompt ? `
          <div class="urgent-box">
            <div style="font-weight:700;">Понад ${esc(formatEuroCents(rules.unplannedLimitCents))}: терміново чи може почекати?</div>
            <div class="urgent-actions">
              <button type="button" class="btn btn-sm ${unplannedUrgent && urgentChoiceMade ? 'btn-espresso' : 'btn-sand'}" data-urgent-opt="deposit">Терміново: із Депозиту</button>
              <button type="button" class="btn btn-sm ${!unplannedUrgent && urgentChoiceMade ? 'btn-espresso' : 'btn-sand'}" data-urgent-opt="remaining">З «Лишається»</button>
              <button type="button" class="btn btn-sm btn-ghost" data-urgent-opt="wait">Може почекати</button>
            </div>
          </div>
        ` : ''}
      </div>

      <div style="display:flex;gap:8px;">
        ${existingTx ? `<button type="button" id="btn-del-tx" class="btn btn-danger">Видалити</button>` : ''}
        <button type="button" id="btn-save-exp" class="btn btn-primary btn-block" ${canSave ? '' : 'disabled'}>
          ${existingTx ? 'Зберегти зміни' : 'Готово'}
        </button>
      </div>
    `);

    const sync = () => {
      const a = document.getElementById('exp-amt');
      const n = document.getElementById('exp-note');
      const d = document.getElementById('exp-date');
      if (a) amountRaw = a.value;
      if (n) note = n.value;
      if (d && d.value) entryDate = d.value;
    };

    const refreshSaveBtn = () => {
      const c = toCents(amountRaw);
      const needs = isUnplanned && c > rules.unplannedLimitCents;
      const dWarn = selectedEnv === 'deposit' && !(isUnplanned && unplannedUrgent) && !depositNonUrgentConfirmed;
      const btn = document.getElementById('btn-save-exp');
      if (btn) btn.disabled = !(c > 0 && Boolean(selectedEnv) && (!needs || urgentChoiceMade) && !dWarn);
    };

    document.getElementById('exp-amt')?.addEventListener('input', () => {
      const prevNeeds = isUnplanned && toCents(amountRaw) > rules.unplannedLimitCents;
      sync();
      const nowNeeds = isUnplanned && toCents(amountRaw) > rules.unplannedLimitCents;
      if (prevNeeds !== nowNeeds) {
        if (nowNeeds) urgentChoiceMade = false;
        renderExpenseSheet();
        const el = document.getElementById('exp-amt');
        el?.focus();
      } else {
        refreshSaveBtn();
      }
    });

    document.getElementById('exp-date')?.addEventListener('change', () => {
      sync();
      renderExpenseSheet();
    });

    document.querySelectorAll('[data-exp-env]').forEach((b) => {
      b.addEventListener('click', () => {
        sync();
        if (selectedEnv !== b.dataset.expEnv && b.dataset.expEnv === 'deposit') {
          depositNonUrgentConfirmed = false;
        }
        selectedEnv = b.dataset.expEnv;
        renderExpenseSheet();
      });
    });

    document.querySelectorAll('[data-dep-warn]').forEach((b) => {
      b.addEventListener('click', () => {
        sync();
        if (b.dataset.depWarn === 'confirm') depositNonUrgentConfirmed = true;
        else selectedEnv = 'remaining';
        renderExpenseSheet();
      });
    });

    document.getElementById('btn-toggle-unplanned')?.addEventListener('click', () => {
      sync();
      isUnplanned = !isUnplanned;
      if (isUnplanned) {
        const c = toCents(amountRaw);
        if (c > rules.unplannedLimitCents) {
          urgentChoiceMade = false;
        } else {
          unplannedUrgent = false;
          selectedEnv = 'remaining';
          urgentChoiceMade = true;
        }
      } else {
        unplannedUrgent = false;
        urgentChoiceMade = true;
      }
      renderExpenseSheet();
    });

    document.querySelectorAll('[data-urgent-opt]').forEach((b) => {
      b.addEventListener('click', () => {
        sync();
        const opt = b.dataset.urgentOpt;
        if (opt === 'wait') {
          closeModal();
          showToast('Відкладено — витрату не записано');
          return;
        }
        if (opt === 'deposit') {
          selectedEnv = 'deposit';
          unplannedUrgent = true;
          depositNonUrgentConfirmed = true;
        } else {
          selectedEnv = 'remaining';
          unplannedUrgent = false;
        }
        urgentChoiceMade = true;
        renderExpenseSheet();
      });
    });

    document.getElementById('btn-save-exp')?.addEventListener('click', async (ev) => {
      const btn = ev.currentTarget;
      await withSubmitLock('expense', btn, async () => {
        sync();
        const c = toCents(amountRaw);
        if (!(c > 0) || !selectedEnv) return;
        try {
          const bm = existingTx
            ? (existingTx.billing_month || getMonthKey(entryDate))
            : (suggestBillingMonthForExpense(entryDate, ui.data.transactions, rules) || getMonthKey(entryDate));
          const payload = {
            kind: 'expense',
            amount_cents: c,
            envelope_key: normalizeEnvelopeKey(selectedEnv),
            who_user_id: existingTx?.who_user_id || me?.user_id || null,
            entry_date: entryDate,
            billing_month: bm,
            note: note.trim(),
            is_unplanned: isUnplanned,
            unplanned_urgent: isUnplanned && unplannedUrgent,
            is_reconciliation: Boolean(existingTx?.is_reconciliation || prefill?.isReconciliation),
            client_request_id: existingTx ? null : reqId
          };
          if (existingTx) {
            await backend.updateTransaction(existingTx.id, payload);
          } else {
            await backend.createTransaction(payload);
          }
          closeModal();
          await syncData({ silent: true });
          showToast('Збережено ✓');
        } catch (err) {
          showToast(err.message || 'Помилка збереження');
        }
      });
    });

    document.getElementById('btn-del-tx')?.addEventListener('click', () => {
      openConfirmDeleteModal(
        `Видалити «${existingTx.note || formatEuroCents(toCents(existingTx.amount))}»?`,
        () => backend.deleteTransaction(existingTx.id)
      );
    });
  };

  renderExpenseSheet();
  if (!existingTx) setTimeout(() => document.getElementById('exp-amt')?.focus(), 80);
}

// --- ШТОРКА 3: «ГОЛОС + ПІДТВЕРДЖЕННЯ» (UA/ES, кілька витрат, навчання слів) ---
function openVoiceModal({ autoFocus = false } = {}) {
  const me = getCurrentMember();
  const activePersonalKey = getActivePersonalKey();
  const choices = getExpenseEnvelopeChoices(activePersonalKey);
  const rules = normalizeBudgetRules(ui.data.settings?.budget_rules);

  let lang = getVoiceLang();
  let phrase = '';
  let draftItems = [];
  let listening = false;
  let micNotice = '';
  let batchReqId = createRequestId();

  const parsePhraseIntoDrafts = () => {
    const clean = phrase.trim();
    if (!clean) {
      draftItems = [];
      return;
    }
    batchReqId = createRequestId();
    const learned = getLearnedRulesObj();
    draftItems = parseVoiceExpenses(clean, { lang, learnedRules: learned }).map((item, idx) => ({
      ...item,
      envelopeKey: normalizeEnvelopeKey(item.envelopeKey),
      suggestedEnvelope: normalizeEnvelopeKey(item.suggestedEnvelope),
      id: idx + 1,
      amountRaw: item.amountCents != null ? String(fromCents(item.amountCents)).replace('.', ',') : '',
      urgentChoiceMade: !item.isUnplanned || (item.amountCents || 0) <= rules.unplannedLimitCents,
      unplannedUrgent: false
    }));
  };

  const renderVoiceSheet = () => {
    const validItems = draftItems.filter((it) => toCents(it.amountRaw) > 0 && it.envelopeKey);
    const allUrgentAnswered = validItems.every(
      (it) => !it.isUnplanned || toCents(it.amountRaw) <= rules.unplannedLimitCents || it.urgentChoiceMade
    );
    const totalCents = validItems.reduce((s, it) => s + toCents(it.amountRaw), 0);
    const canSave = validItems.length > 0 && allUrgentAnswered;

    const cardsHTML = draftItems.length === 0
      ? `<div class="sub-stat" style="text-align:center;padding:12px 4px;">
           Натисніть 🎤 для запису або торкніться поля й скористайтеся диктуванням клавіатури iPhone.
         </div>`
      : `<div class="list-stack" style="margin-bottom:10px;">
           ${draftItems.map((it) => {
             const c = toCents(it.amountRaw);
             const needsUrgent = it.isUnplanned && c > rules.unplannedLimitCents;
             return `
               <div class="voice-card" data-vcard="${it.id}">
                 <div class="voice-card-row">
                   <input class="input" data-v-title="${it.id}" type="text" value="${esc(it.title)}" aria-label="Назва витрати" style="flex:1;min-height:38px;padding:6px 10px;" />
                   <input class="input tabular" data-v-amt="${it.id}" type="text" inputmode="decimal" value="${esc(it.amountRaw)}" aria-label="Сума" placeholder="0" style="width:94px;min-height:38px;padding:6px 8px;text-align:right;font-weight:700;" />
                   <button type="button" class="btn btn-sand btn-sm" data-v-del="${it.id}" aria-label="Прибрати рядок" style="min-height:38px;padding:0 10px;">×</button>
                 </div>
                 <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
                   <select class="select" data-v-env="${it.id}" aria-label="Конверт" style="flex:1;min-width:140px;min-height:38px;padding:6px 10px;font-size:14px;">
                     ${choices.map((ch) => `
                       <option value="${esc(ch.key)}" ${it.envelopeKey === ch.key ? 'selected' : ''}>${esc(ch.label)}</option>
                     `).join('')}
                   </select>
                   <button type="button" class="btn btn-sm ${it.isUnplanned ? '' : 'btn-sand'}" data-v-unplanned="${it.id}" style="${it.isUnplanned ? 'background:var(--warn-bg);border-color:#CFA050;color:var(--warn-text);' : ''}">
                     ${it.isUnplanned ? '✓ Незаплановане' : 'Незаплановане'}
                   </button>
                 </div>
                 ${needsUrgent ? `
                   <div class="urgent-box">
                     <div style="font-weight:700;">Понад ${esc(formatEuroCents(rules.unplannedLimitCents))}: терміново чи може почекати?</div>
                     <div class="urgent-actions">
                       <button type="button" class="btn btn-sm ${it.unplannedUrgent && it.urgentChoiceMade ? 'btn-espresso' : 'btn-sand'}" data-v-urg="${it.id}" data-val="deposit">Терміново: із Депозиту</button>
                       <button type="button" class="btn btn-sm ${!it.unplannedUrgent && it.urgentChoiceMade ? 'btn-espresso' : 'btn-sand'}" data-v-urg="${it.id}" data-val="remaining">З «Лишається»</button>
                       <button type="button" class="btn btn-sm btn-ghost" data-v-urg="${it.id}" data-val="wait">Відкласти</button>
                     </div>
                   </div>
                 ` : ''}
               </div>
             `;
           }).join('')}
         </div>`;

    openModal(`
      <div class="modal-head">
        <h2 class="modal-title">Перевірте запис</h2>
        <div class="segmented" style="width:128px;margin:0;">
          <button type="button" class="seg-btn ${lang === 'uk' ? 'active' : ''}" data-v-lang="uk" style="min-height:30px;font-size:12px;">УКР</button>
          <button type="button" class="seg-btn ${lang === 'es' ? 'active' : ''}" data-v-lang="es" style="min-height:30px;font-size:12px;">ESP</button>
        </div>
      </div>

      <button type="button" id="btn-start-mic" class="voice-mic-cta tactile ${listening ? 'listening' : ''}" aria-label="${listening ? 'Зупинити запис' : 'Говорити'}">
        ${listening
          ? `<span class="voice-mic-dot" aria-hidden="true"></span><span>Слухаю (${lang === 'es' ? 'ES' : 'УКР'})… натисніть, щоб стоп</span>`
          : `<span class="ico-slot">${SVG_ICONS.mic}</span><span>Натисніть і говоріть (${lang === 'es' ? 'ES' : 'УКР'})</span>`}
      </button>

      <div style="display:flex;gap:8px;margin-bottom:8px;">
        <input id="voice-raw-input" class="input" type="text" autocomplete="off"
          placeholder="${lang === 'es' ? 'Ej.: gasolina 40 euros' : 'Напр.: кава 3 євро 50 і навушники 25 євро'}"
          value="${esc(phrase)}" style="flex:1;" />
        <button type="button" id="btn-parse-now" class="btn btn-sand btn-sm" style="min-height:44px;white-space:nowrap;">Розібрати</button>
      </div>

      ${micNotice ? `<div class="sub-stat" style="margin-bottom:8px;color:var(--warn-text);">${esc(micNotice)}</div>` : ''}

      ${cardsHTML}

      <div class="sub-stat" style="text-align:center;margin-bottom:10px;">
        Зміните конверт — запам'ятаю для цього слова. Без натискання «Зберегти» нічого не записується.
      </div>

      <div style="display:flex;gap:8px;">
        <button type="button" class="btn btn-sand" data-action="close-modal">Скасувати</button>
        <button type="button" id="btn-save-voice-items" class="btn btn-primary btn-block tabular" ${canSave ? '' : 'disabled'}>
          Зберегти${validItems.length > 0 ? ` (${validItems.length} · ${formatEuroCents(totalCents)})` : ''}
        </button>
      </div>
    `);

    const syncDraftInputs = () => {
      const rEl = document.getElementById('voice-raw-input');
      if (rEl) phrase = rEl.value;
      draftItems.forEach((it) => {
        const tEl = document.querySelector(`[data-v-title="${it.id}"]`);
        const aEl = document.querySelector(`[data-v-amt="${it.id}"]`);
        if (tEl) it.title = tEl.value;
        if (aEl) it.amountRaw = aEl.value;
      });
    };

    document.querySelectorAll('[data-v-lang]').forEach((b) => {
      b.addEventListener('click', async () => {
        syncDraftInputs();
        lang = b.dataset.vLang;
        localStorage.setItem('hf_voice_lang', lang);
        renderVoiceSheet();
      });
    });

    document.getElementById('voice-raw-input')?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        syncDraftInputs();
        parsePhraseIntoDrafts();
        renderVoiceSheet();
      }
    });

    document.getElementById('btn-parse-now')?.addEventListener('click', () => {
      syncDraftInputs();
      parsePhraseIntoDrafts();
      renderVoiceSheet();
    });

    document.getElementById('btn-start-mic')?.addEventListener('click', () => {
      syncDraftInputs();
      if (listening) {
        stopActiveRecognition();
        listening = false;
        micNotice = '';
        parsePhraseIntoDrafts();
        renderVoiceSheet();
        return;
      }

      const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!SR || !window.isSecureContext) {
        micNotice = 'Вбудований мікрофон тут недоступний — натисніть 🎤 на клавіатурі iPhone у полі нижче, потім «Розібрати».';
        renderVoiceSheet();
        document.getElementById('voice-raw-input')?.focus();
        return;
      }

      try {
        stopActiveRecognition();
        const rec = new SR();
        activeRecognition = rec;
        rec.lang = lang === 'es' ? 'es-ES' : 'uk-UA';
        rec.interimResults = true;
        rec.continuous = false;

        rec.onresult = (ev) => {
          phrase = Array.from(ev.results).map((r) => r[0].transcript).join(' ');
          const inputEl = document.getElementById('voice-raw-input');
          if (inputEl) inputEl.value = phrase;
          const isFinal = Array.from(ev.results).some((r) => r.isFinal);
          if (isFinal) {
            listening = false;
            activeRecognition = null;
            micNotice = '';
            parsePhraseIntoDrafts();
            renderVoiceSheet();
          }
        };
        rec.onerror = (ev) => {
          listening = false;
          activeRecognition = null;
          const code = ev?.error || '';
          micNotice = code === 'not-allowed' || code === 'service-not-allowed'
            ? 'Доступ до мікрофона вимкнено в Safari/iOS — дозвольте його або натисніть 🎤 на клавіатурі iPhone.'
            : 'Не вдалося розпізнати голос — продиктуйте через 🎤 на клавіатурі iPhone у полі нижче.';
          renderVoiceSheet();
          document.getElementById('voice-raw-input')?.focus();
        };
        rec.onend = () => {
          if (activeRecognition === rec) activeRecognition = null;
          if (listening) {
            listening = false;
            parsePhraseIntoDrafts();
            renderVoiceSheet();
          }
        };
        // Запускаємо розпізнавання ДО перемальовки, щоб iOS WebKit зберіг жест користувача
        rec.start();
        listening = true;
        micNotice = `Говоріть (${lang === 'es' ? 'ES' : 'УКР'})…`;
        renderVoiceSheet();
      } catch {
        listening = false;
        activeRecognition = null;
        micNotice = 'Натисніть 🎤 на клавіатурі iPhone у полі нижче, потім «Розібрати».';
        renderVoiceSheet();
        document.getElementById('voice-raw-input')?.focus();
      }
    });

    document.querySelectorAll('[data-v-amt]').forEach((el) => {
      el.addEventListener('change', () => {
        syncDraftInputs();
        const it = draftItems.find((x) => x.id === Number(el.dataset.vAmt));
        if (it && it.isUnplanned && toCents(it.amountRaw) > rules.unplannedLimitCents) {
          it.urgentChoiceMade = false;
        }
        renderVoiceSheet();
      });
    });

    document.querySelectorAll('[data-v-env]').forEach((el) => {
      el.addEventListener('change', () => {
        syncDraftInputs();
        const it = draftItems.find((x) => x.id === Number(el.dataset.vEnv));
        if (it) it.envelopeKey = el.value;
        renderVoiceSheet();
      });
    });

    document.querySelectorAll('[data-v-unplanned]').forEach((el) => {
      el.addEventListener('click', () => {
        syncDraftInputs();
        const it = draftItems.find((x) => x.id === Number(el.dataset.vUnplanned));
        if (!it) return;
        it.isUnplanned = !it.isUnplanned;
        if (it.isUnplanned && toCents(it.amountRaw) > rules.unplannedLimitCents) {
          it.urgentChoiceMade = false;
        } else {
          it.unplannedUrgent = false;
          it.urgentChoiceMade = true;
        }
        renderVoiceSheet();
      });
    });

    document.querySelectorAll('[data-v-urg]').forEach((el) => {
      el.addEventListener('click', () => {
        syncDraftInputs();
        const id = Number(el.dataset.vUrg);
        const val = el.dataset.val;
        if (val === 'wait') {
          draftItems = draftItems.filter((x) => x.id !== id);
        } else {
          const it = draftItems.find((x) => x.id === id);
          if (it) {
            it.envelopeKey = val === 'deposit' ? 'deposit' : 'remaining';
            it.unplannedUrgent = val === 'deposit';
            it.urgentChoiceMade = true;
          }
        }
        renderVoiceSheet();
      });
    });

    document.querySelectorAll('[data-v-del]').forEach((el) => {
      el.addEventListener('click', () => {
        syncDraftInputs();
        draftItems = draftItems.filter((x) => x.id !== Number(el.dataset.vDel));
        renderVoiceSheet();
      });
    });

    document.getElementById('btn-save-voice-items')?.addEventListener('click', async (ev) => {
      const btn = ev.currentTarget;
      await withSubmitLock('voice', btn, async () => {
        syncDraftInputs();
        const toSave = draftItems.filter((it) => toCents(it.amountRaw) > 0 && it.envelopeKey);
        if (toSave.length === 0) return;

        try {
          const dt = todayISO();
          const bm = suggestBillingMonthForExpense(dt, ui.data.transactions, rules) || ui.selectedMonth;
          let learnedCount = 0;

          for (let i = 0; i < toSave.length; i += 1) {
            const it = toSave[i];
            const c = toCents(it.amountRaw);
            const envKey = normalizeEnvelopeKey(it.envelopeKey);
            await backend.createTransaction({
              kind: 'expense',
              amount_cents: c,
              envelope_key: envKey,
              who_user_id: me?.user_id || null,
              entry_date: dt,
              billing_month: bm,
              note: (it.title || '').trim(),
              is_unplanned: Boolean(it.isUnplanned),
              unplanned_urgent: Boolean(it.isUnplanned && it.unplannedUrgent),
              client_request_id: `${batchReqId}-${i}`
            });

            // Якщо користувач змінив запропонований конверт — запам'ятовуємо правило!
            if (envKey !== normalizeEnvelopeKey(it.suggestedEnvelope)) {
              const kw = extractPrimaryKeyword(it.title);
              if (kw) {
                await backend.upsertWordRule(kw, envKey);
                learnedCount += 1;
              }
            }
          }

          closeModal();
          await syncData({ silent: true });
          showToast(learnedCount > 0 ? `Збережено (${toSave.length}) · нове слово запам'ятано` : `Збережено (${toSave.length}) ✓`);
        } catch (err) {
          showToast(err.message || 'Помилка збереження');
        }
      });
    });
  };

  renderVoiceSheet();
  if (autoFocus) setTimeout(() => document.getElementById('voice-raw-input')?.focus(), 80);
}

// --- ШТОРКИ ПЛАТЕЖІВ, БОРГІВ, РІЧНИХ ---
function openFixedModal(id = null) {
  const existing = id ? (ui.data.recurringPayments || []).find((r) => r.id === id) : null;
  const debts = ui.data.debts || [];

  openModal(`
    <div class="modal-head">
      <h2 class="modal-title">${existing ? 'Змінити платіж' : 'Новий фіксований платіж'}</h2>
      <button type="button" class="btn btn-sand btn-sm" data-action="close-modal">Закрити</button>
    </div>
    <form id="fp-form">
      <div class="field">
        <label>Назва</label>
        <input id="fp-name" class="input" type="text" required value="${esc(existing?.name || '')}" />
      </div>
      <div class="two-col">
        <div class="field">
          <label>Сума на місяць (€)</label>
          <input id="fp-amt" class="input tabular" type="text" inputmode="decimal" required value="${existing ? fromCents(toCents(existing.amount)) : ''}" />
        </div>
        <div class="field">
          <label>День місяця (1–31)</label>
          <input id="fp-day" class="input tabular" type="number" min="1" max="31" required value="${esc(existing?.due_day ?? 10)}" />
        </div>
      </div>
      <div class="two-col">
        <div class="field">
          <label>Інтервал (міс.)</label>
          <input id="fp-int" class="input tabular" type="number" min="1" max="12" value="${esc(existing?.interval_months ?? 1)}" />
        </div>
        <div class="field">
          <label>Тривалість (міс., пусто = безліміт)</label>
          <input id="fp-dur" class="input tabular" type="number" min="1" max="600" value="${esc(existing?.duration_months ?? '')}" />
        </div>
      </div>
      <div class="two-col">
        <div class="field">
          <label>Місяць старту</label>
          <input id="fp-start" class="input tabular" type="month" value="${esc(existing?.start_month || '2027-01')}" />
        </div>
        <div class="field">
          <label>Прив'язаний борг</label>
          <select id="fp-debt" class="select">
            <option value="">Без боргу</option>
            ${debts.map((d) => `<option value="${d.id}" ${existing?.debt_id === d.id ? 'selected' : ''}>${esc(d.name)}</option>`).join('')}
          </select>
        </div>
      </div>
      <div class="field">
        <label style="display:flex;align-items:center;gap:8px;color:var(--oat-ink);cursor:pointer;">
          <input id="fp-rollover" type="checkbox" ${existing?.rollover_unused ? 'checked' : ''} />
          Переносити залишок на наступний місяць (світло / вода)
        </label>
      </div>
      <div style="display:flex;gap:8px;">
        ${existing ? `<button type="button" id="fp-del" class="btn btn-danger">Видалити</button>` : ''}
        <button type="submit" class="btn btn-primary btn-block">Зберегти</button>
      </div>
    </form>
  `);

  document.getElementById('fp-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const payload = {
      name: document.getElementById('fp-name').value.trim(),
      amount: fromCents(toCents(document.getElementById('fp-amt').value)),
      due_day: Math.min(31, Math.max(1, Number(document.getElementById('fp-day').value) || 1)),
      interval_months: Math.max(1, Number(document.getElementById('fp-int').value) || 1),
      duration_months: document.getElementById('fp-dur').value ? Math.max(1, Number(document.getElementById('fp-dur').value)) : null,
      start_month: document.getElementById('fp-start').value || null,
      debt_id: document.getElementById('fp-debt').value ? Number(document.getElementById('fp-debt').value) : null,
      rollover_unused: document.getElementById('fp-rollover').checked
    };
    if (!payload.name) return;
    try {
      await backend.saveRecurringPayment(payload, existing?.id || null);
      closeModal();
      await syncData({ silent: true });
      showToast('Платіж збережено ✓');
    } catch (err) {
      showToast(err.message);
    }
  });

  document.getElementById('fp-del')?.addEventListener('click', () => {
    openConfirmDeleteModal(
      `Видалити фіксований платіж «${existing.name}»?`,
      () => backend.deleteRecurringPayment(existing.id)
    );
  });
}

function openAnnualModal(id = null) {
  const existing = id ? (ui.data.annualPayments || []).find((a) => a.id === id) : null;
  const selectedMonths = new Set(existing?.due_months || []);

  const renderSheet = () => {
    openModal(`
      <div class="modal-head">
        <h2 class="modal-title">${existing ? 'Змінити річний платіж' : 'Новий річний платіж'}</h2>
        <button type="button" class="btn btn-sand btn-sm" data-action="close-modal">Закрити</button>
      </div>
      <form id="ap-form">
        <div class="two-col">
          <div class="field">
            <label>Назва</label>
            <input id="ap-name" class="input" type="text" required value="${esc(existing?.name || '')}" />
          </div>
          <div class="field">
            <label>Сума платежу (€)</label>
            <input id="ap-amt" class="input tabular" type="text" inputmode="decimal" required value="${existing ? fromCents(existing.amount_cents) : ''}" />
          </div>
        </div>
        <div class="field">
          <label>Місяці оплати</label>
          <div class="month-chips">
            ${MONTH_SHORT_LIST.map((label, idx) => {
              const mNum = idx + 1;
              return `<button type="button" class="pill ${selectedMonths.has(mNum) ? 'active' : ''}" data-ap-month="${mNum}">${label}</button>`;
            }).join('')}
          </div>
        </div>
        <div style="display:flex;gap:8px;margin-top:8px;">
          ${existing ? `<button type="button" id="ap-del" class="btn btn-danger">Видалити</button>` : ''}
          <button type="submit" class="btn btn-primary btn-block">Зберегти</button>
        </div>
      </form>
    `);

    document.querySelectorAll('[data-ap-month]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const m = Number(btn.dataset.apMonth);
        if (selectedMonths.has(m)) selectedMonths.delete(m);
        else selectedMonths.add(m);
        btn.classList.toggle('active', selectedMonths.has(m));
      });
    });

    document.getElementById('ap-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const name = document.getElementById('ap-name').value.trim();
      const amount_cents = toCents(document.getElementById('ap-amt').value);
      const due_months = Array.from(selectedMonths).sort((a, b) => a - b);
      if (!name) return;
      try {
        await backend.saveAnnualPayment({ name, amount_cents, due_months, is_active: true }, existing?.id || null);
        closeModal();
        await syncData({ silent: true });
        showToast('Річний платіж збережено ✓');
      } catch (err) {
        showToast(err.message);
      }
    });

    document.getElementById('ap-del')?.addEventListener('click', () => {
      openConfirmDeleteModal(
        `Видалити річний платіж «${existing.name}»?`,
        () => backend.deleteAnnualPayment(existing.id)
      );
    });
  };

  renderSheet();
}

function openDebtModal(id = null) {
  const existing = id ? (ui.data.debts || []).find((d) => d.id === id) : null;
  openModal(`
    <div class="modal-head">
      <h2 class="modal-title">${existing ? 'Редагувати борг' : 'Новий борг'}</h2>
      <button type="button" class="btn btn-sand btn-sm" data-action="close-modal">Закрити</button>
    </div>
    <form id="debt-form">
      <div class="field">
        <label>Назва</label>
        <input id="d-name" class="input" type="text" required value="${esc(existing?.name || '')}" />
      </div>
      <div class="two-col">
        <div class="field">
          <label>Поточний залишок (€)</label>
          <input id="d-rem" class="input tabular" type="text" inputmode="decimal" required value="${existing ? fromCents(toCents(existing.remaining_amount)) : ''}" />
        </div>
        <div class="field">
          <label>Платіж на місяць (€)</label>
          <input id="d-mon" class="input tabular" type="text" inputmode="decimal" required value="${existing ? fromCents(toCents(existing.monthly_payment)) : ''}" />
        </div>
      </div>
      <div class="two-col">
        <div class="field">
          <label>Відсоток річних (%)</label>
          <input id="d-rate" class="input tabular" type="text" inputmode="decimal" value="${esc(existing?.interest_rate ?? 0)}" />
        </div>
        <div class="field">
          <label>День платежу (1–31)</label>
          <input id="d-day" class="input tabular" type="number" min="1" max="31" value="${esc(existing?.due_day ?? 15)}" />
        </div>
      </div>
      <div style="display:flex;gap:8px;">
        ${existing ? `<button type="button" id="d-del" class="btn btn-danger">Видалити</button>` : ''}
        <button type="submit" class="btn btn-primary btn-block">Зберегти</button>
      </div>
    </form>
  `);

  document.getElementById('debt-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const payload = {
      name: document.getElementById('d-name').value.trim(),
      remaining_amount: fromCents(toCents(document.getElementById('d-rem').value)),
      monthly_payment: fromCents(toCents(document.getElementById('d-mon').value)),
      interest_rate: Number(String(document.getElementById('d-rate').value || '0').replace(',', '.')) || 0,
      due_day: Math.min(31, Math.max(1, Number(document.getElementById('d-day').value) || 15))
    };
    if (!payload.name) return;
    try {
      await backend.saveDebt(payload, existing?.id || null);
      closeModal();
      await syncData({ silent: true });
      showToast('Борг збережено ✓');
    } catch (err) {
      showToast(err.message);
    }
  });

  document.getElementById('d-del')?.addEventListener('click', () => {
    openConfirmDeleteModal(
      `Видалити борг «${existing.name}»?`,
      () => backend.deleteDebt(existing.id)
    );
  });
}

function openPasswordModal() {
  openModal(`
    <div class="modal-head">
      <h2 class="modal-title">Змінити пароль</h2>
      <button type="button" class="btn btn-sand btn-sm" data-action="close-modal">Закрити</button>
    </div>
    <form id="pw-form">
      <div class="field">
        <label for="new-pw">Новий пароль (мін. 6 символів)</label>
        <input id="new-pw" class="input" type="password" minlength="6" autocomplete="new-password" required />
      </div>
      <div class="field">
        <label for="new-pw-confirm">Повторіть новий пароль</label>
        <input id="new-pw-confirm" class="input" type="password" minlength="6" autocomplete="new-password" required />
      </div>
      <div id="pw-error" class="form-error hidden"></div>
      <button type="submit" class="btn btn-primary btn-block">Оновити пароль</button>
    </form>
  `);
  document.getElementById('pw-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const pw = document.getElementById('new-pw').value;
    const pw2 = document.getElementById('new-pw-confirm').value;
    const errEl = document.getElementById('pw-error');
    errEl.classList.add('hidden');
    if (pw.length < 6) {
      errEl.textContent = 'Мінімум 6 символів';
      errEl.classList.remove('hidden');
      return;
    }
    if (pw !== pw2) {
      errEl.textContent = 'Паролі не збігаються';
      errEl.classList.remove('hidden');
      return;
    }
    try {
      await backend.updatePassword(pw);
      closeModal();
      showToast('Пароль оновлено ✓');
    } catch (err) {
      errEl.textContent = err.message || 'Не вдалося оновити пароль';
      errEl.classList.remove('hidden');
    }
  });
}

// --- ОПЛАТА ПЛАТЕЖУ (Розділ 7: сума, дата, опціональна позика з Депозиту) ---
function openPayBillModal(kind, id, billingMonth, defaultAmountCents) {
  const me = getCurrentMember();
  let item = null;
  let envelopeKey = 'fixed';
  let recurringPaymentId = null;
  let debtId = null;
  let annualPaymentId = null;

  if (kind === 'recurring') {
    item = (ui.data.recurringPayments || []).find((r) => r.id === id);
    recurringPaymentId = id;
    debtId = item?.debt_id || null;
    envelopeKey = 'fixed';
  } else if (kind === 'debt') {
    item = (ui.data.debts || []).find((d) => d.id === id);
    debtId = id;
    envelopeKey = 'fixed';
  } else if (kind === 'annual') {
    item = (ui.data.annualPayments || []).find((a) => a.id === id);
    annualPaymentId = id;
    envelopeKey = 'annual';
  }
  if (!item) return;

  const bm = billingMonth || ui.selectedMonth;
  const reqId = createRequestId();
  let amountRaw = String(fromCents(defaultAmountCents).toFixed(2)).replace('.', ',');
  let entryDate = todayISO();
  let borrowChecked = true;

  const getBorrowCalc = (cents) => {
    const fin = computeFinancialState(ui.data, bm, todayISO(), me?.user_id);
    if (envelopeKey !== 'fixed') return { shortage: 0, borrowMax: 0, depShort: 0 };
    const shortage = Math.max(0, cents - Math.max(0, fin.fixedBalanceCents));
    const depAvail = Math.max(0, fin.depositBalanceCents);
    const borrowMax = Math.min(shortage, depAvail);
    return { shortage, borrowMax, depShort: Math.max(0, shortage - depAvail) };
  };

  const renderPaySheet = () => {
    const cents = toCents(amountRaw);
    const { shortage, borrowMax, depShort } = getBorrowCalc(cents);
    openModal(`
      <div class="modal-head">
        <h2 class="modal-title">Оплатити: ${esc(item.name)}</h2>
        <button type="button" class="btn btn-sand btn-sm" data-action="close-modal">Закрити</button>
      </div>
      <div class="sub-stat" style="margin-bottom:10px;">За місяць: ${esc(formatMonthTitle(bm))}</div>
      <div class="two-col">
        <div class="field">
          <label for="pay-bill-amt">Сума (€)</label>
          <input id="pay-bill-amt" class="input tabular" type="text" inputmode="decimal" value="${esc(amountRaw)}" />
        </div>
        <div class="field">
          <label for="pay-bill-date">Дата оплати</label>
          <input id="pay-bill-date" class="input tabular" type="date" value="${esc(entryDate)}" />
        </div>
      </div>
      <div id="pay-bill-borrow-wrap">
        ${borrowMax > 0 ? `
          <label class="faceid-toggle-row" for="pay-bill-borrow" style="justify-content:flex-start;margin:0 0 12px;">
            <input id="pay-bill-borrow" type="checkbox" ${borrowChecked ? 'checked' : ''} />
            <span class="tabular" style="font-size:13px;">Позичити ${esc(formatEuroCents(borrowMax))} з Депозиту (повернеться із зарплатою)</span>
          </label>
        ` : ''}
        ${depShort > 0 ? `
          <div class="info-card warn" style="padding:9px 12px;margin-bottom:12px;font-size:12.5px;">
            У «Фіксованих» і Депозиті бракує <b class="tabular">${esc(formatEuroCents(depShort))}</b> (усього не вистачає ${esc(formatEuroCents(shortage))}).
          </div>
        ` : ''}
      </div>
      <div style="display:flex;gap:8px;">
        <button type="button" class="btn btn-sand" data-action="close-modal">Скасувати</button>
        <button type="button" id="btn-confirm-pay-bill" class="btn btn-primary btn-block" ${cents > 0 ? '' : 'disabled'}>Підтвердити</button>
      </div>
    `);

    const sync = () => {
      const a = document.getElementById('pay-bill-amt');
      const d = document.getElementById('pay-bill-date');
      const c = document.getElementById('pay-bill-borrow');
      if (a) amountRaw = a.value;
      if (d && d.value) entryDate = d.value;
      if (c) borrowChecked = Boolean(c.checked);
    };

    document.getElementById('pay-bill-amt')?.addEventListener('input', () => {
      sync();
      const centsNow = toCents(amountRaw);
      const calc = getBorrowCalc(centsNow);
      const wrap = document.getElementById('pay-bill-borrow-wrap');
      if (wrap) {
        wrap.innerHTML = `
          ${calc.borrowMax > 0 ? `
            <label class="faceid-toggle-row" for="pay-bill-borrow" style="justify-content:flex-start;margin:0 0 12px;">
              <input id="pay-bill-borrow" type="checkbox" ${borrowChecked ? 'checked' : ''} />
              <span class="tabular" style="font-size:13px;">Позичити ${esc(formatEuroCents(calc.borrowMax))} з Депозиту (повернеться із зарплатою)</span>
            </label>
          ` : ''}
          ${calc.depShort > 0 ? `
            <div class="info-card warn" style="padding:9px 12px;margin-bottom:12px;font-size:12.5px;">
              У «Фіксованих» і Депозиті бракує <b class="tabular">${esc(formatEuroCents(calc.depShort))}</b> (усього не вистачає ${esc(formatEuroCents(calc.shortage))}).
            </div>
          ` : ''}
        `;
      }
      const btn = document.getElementById('btn-confirm-pay-bill');
      if (btn) btn.disabled = !(centsNow > 0);
    });

    document.getElementById('btn-confirm-pay-bill')?.addEventListener('click', async (ev) => {
      const btn = ev.currentTarget;
      await withSubmitLock('pay-bill', btn, async () => {
        sync();
        const centsNow = toCents(amountRaw);
        if (!(centsNow > 0)) return;
        const calc = getBorrowCalc(centsNow);
        const borrowFromDepositCents = (borrowChecked && calc.borrowMax > 0) ? calc.borrowMax : 0;
        try {
          await backend.payBillWithOptionalLoan({
            amountCents: centsNow,
            whoUserId: me?.user_id || null,
            entryDate,
            billingMonth: bm,
            note: item.name,
            envelopeKey,
            recurringPaymentId,
            debtId,
            annualPaymentId,
            borrowFromDepositCents,
            clientRequestId: reqId
          });
          closeModal();
          await syncData({ silent: true });
          showToast(
            borrowFromDepositCents > 0
              ? `${item.name}: ✓ (позичено ${formatEuroCents(borrowFromDepositCents)})`
              : `${item.name}: ✓`
          );
        } catch (err) {
          showToast(err.message || 'Помилка оплати');
        }
      });
    });
  };

  renderPaySheet();
  setTimeout(() => document.getElementById('pay-bill-amt')?.focus(), 80);
}

// --- ЗВІРКА З БАНКОМ (Розділ 8) ---
function openReconcileModal(fin = null) {
  const me = getCurrentMember();
  const f = fin || computeFinancialState(ui.data, ui.selectedMonth, todayISO(), me?.user_id);
  const reqId = createRequestId();
  let bankRaw = '';

  const renderRecDiff = (hasValue, bankCents) => {
    if (!hasValue) return `<div class="sub-stat">Введіть залишок на рахунках, щоб побачити різницю.</div>`;
    const diff = bankCents - f.accountBalanceCents;
    if (diff === 0) {
      return `<div class="info-card" style="padding:10px 12px;margin-bottom:10px;color:var(--ok-text);background:var(--ok-bg);border-color:#9AC9AE;">
        <b>Усе сходиться до цента ✓</b>
      </div>`;
    }
    if (diff < 0) {
      return `<div class="info-card warn" style="padding:10px 12px;margin-bottom:10px;">
        <div style="font-weight:700;" class="tabular">Різниця: −${esc(formatEuroCents(Math.abs(diff)))}</div>
        <div style="font-size:12px;margin-top:2px;">У банку менше, ніж у записах. Додайте забуту витрату або підтвердьте «Звірка».</div>
        <button type="button" id="btn-rec-add-expense" class="btn btn-sand btn-sm" style="margin-top:8px;">Додати забуту витрату</button>
      </div>`;
    }
    return `<div class="info-card" style="padding:10px 12px;margin-bottom:10px;">
      <div style="font-weight:700;" class="tabular">Різниця: ${esc(formatEuroCents(diff, { showPlus: true }))}</div>
      <div style="font-size:12px;color:var(--oat-muted);margin-top:2px;">У банку більше — запис «Звірка» додасть різницю в «Лишається».</div>
    </div>`;
  };

  openModal(`
    <div class="modal-head">
      <h2 class="modal-title">Звірка з банком</h2>
      <button type="button" class="btn btn-sand btn-sm" data-action="close-modal">Закрити</button>
    </div>
    <div class="info-card" style="padding:10px 12px;margin-bottom:12px;">
      <div class="week-row">
        <span class="week-label">За нашими записами</span>
        <span class="tabular" style="font-weight:700;font-size:16px;">${esc(formatEuroCents(f.accountBalanceCents))}</span>
      </div>
    </div>
    <div class="field">
      <label for="rec-bank-amt">Скільки зараз на рахунках (€)?</label>
      <input id="rec-bank-amt" class="input amount-input-big tabular" type="text" inputmode="decimal" placeholder="0" value="" />
    </div>
    <div id="rec-diff-box">${renderRecDiff(false, 0)}</div>
    <div style="display:flex;gap:8px;margin-top:8px;">
      <button type="button" class="btn btn-sand" data-action="close-modal">Пізніше</button>
      <button type="button" id="btn-confirm-reconcile" class="btn btn-primary btn-block" disabled>Підтвердити «Звірка»</button>
    </div>
  `);

  const bindForgotExpenseBtn = (bankCents) => {
    document.getElementById('btn-rec-add-expense')?.addEventListener('click', () => {
      const diff = Math.abs(bankCents - f.accountBalanceCents);
      openExpenseModal(null, { amountCents: diff, note: 'Забута витрата', envelopeKey: 'remaining' });
    });
  };

  document.getElementById('rec-bank-amt')?.addEventListener('input', (ev) => {
    bankRaw = ev.target.value;
    const hasVal = bankRaw.trim() !== '';
    const bankCents = hasVal ? toCents(bankRaw) : 0;
    const box = document.getElementById('rec-diff-box');
    const btn = document.getElementById('btn-confirm-reconcile');
    if (box) box.innerHTML = renderRecDiff(hasVal, bankCents);
    if (btn) btn.disabled = !hasVal;
    if (hasVal && bankCents < f.accountBalanceCents) bindForgotExpenseBtn(bankCents);
  });

  document.getElementById('btn-confirm-reconcile')?.addEventListener('click', async (ev) => {
    const btn = ev.currentTarget;
    await withSubmitLock('reconcile', btn, async () => {
      if (bankRaw.trim() === '') return;
      const bankCents = toCents(bankRaw);
      const diff = bankCents - f.accountBalanceCents;
      const dt = todayISO();
      try {
        if (diff < 0) {
          await backend.createTransaction({
            kind: 'expense',
            amount_cents: Math.abs(diff),
            envelope_key: 'remaining',
            who_user_id: me?.user_id || null,
            entry_date: dt,
            billing_month: f.viewMonth,
            note: 'Звірка з банком',
            is_reconciliation: true,
            client_request_id: reqId
          });
        } else if (diff > 0) {
          await backend.createIncomeWithAllocations({
            amountCents: diff,
            whoUserId: me?.user_id || null,
            entryDate: dt,
            billingMonth: f.viewMonth,
            note: 'Звірка з банком',
            allocations: [{ envelopeKey: 'remaining', amountCents: diff }],
            isReconciliation: true,
            clientRequestId: reqId
          });
        }
        const reconciled_months = {
          ...(ui.data.settings?.reconciled_months || {}),
          [f.viewMonth]: { date: dt, bankCents, diffCents: diff }
        };
        await backend.updateSettings({ reconciled_months });
        closeModal();
        await syncData({ silent: true });
        showToast('Звірку збережено ✓');
      } catch (err) {
        showToast(err.message || 'Помилка звірки');
      }
    });
  });

  setTimeout(() => document.getElementById('rec-bank-amt')?.focus(), 80);
}

function downloadCSV() {
  const csv = generateCSV(ui.data);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `home-finance-${todayISO()}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  showToast('CSV завантажено');
}

// --- ГЛОБАЛЬНІ ПОДІЇ ---
function bindGlobalEvents() {
  document.getElementById('login-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = normalizeLoginEmail(document.getElementById('login-email').value);
    const password = document.getElementById('login-password').value;
    const wantFaceId = Boolean(document.getElementById('login-enable-faceid')?.checked);
    const errBox = document.getElementById('login-error');
    const btn = document.getElementById('login-submit-btn');
    errBox.classList.add('hidden');
    btn.disabled = true;
    btn.textContent = 'Вхід...';

    try {
      await backend.signIn(email, password);
      const user = backend.getCurrentUser();
      if (wantFaceId) setBiometricDisabledForUser(user?.id, false);
      else setBiometricDisabledForUser(user?.id, true);

      if (wantFaceId && isBiometricAvailable() && !isBiometricEnabledForCurrentUser()) {
        unlockedThisLaunch = false;
        showBiometricSetupScreen();
        await syncData({ silent: true, keepHidden: true });
        return;
      }
      unlockedThisLaunch = true;
      lastUnlockAt = Date.now();
      showAppShell();
      await syncData({ silent: true });
      showToast('Успішний вхід ✓');
      consumeLaunchAction();
    } catch (err) {
      errBox.textContent = err.message || 'Невірний логін або пароль';
      errBox.classList.remove('hidden');
    } finally {
      btn.disabled = false;
      btn.textContent = 'Увійти в спільний бюджет';
    }
  });

  const checkLockAfterBackground = ({ force = false, autoScan = true } = {}) => {
    if (!backend.isAuthenticated() || biometricPromptInFlight) return;
    if (!shouldEnforceBiometricGate()) return;
    if (!force) {
      if (Date.now() - lastUnlockAt < BIOMETRIC_PROMPT_GRACE_MS) return;
      if (unlockedThisLaunch && (!lastBackgroundAt || Date.now() - lastBackgroundAt < BIOMETRIC_GRACE_MS)) {
        lastBackgroundAt = 0;
        return;
      }
    }
    unlockedThisLaunch = false;
    lastBackgroundAt = 0;
    if (isBiometricEnabledForCurrentUser()) {
      showBiometricLockScreen();
      if (autoScan) unlockWithBiometric({ silentCancel: true });
    } else if (backend.mode === 'cloud' && !isBiometricDisabledForCurrentUser()) {
      showBiometricSetupScreen();
    }
  };

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      if (!biometricPromptInFlight) lastBackgroundAt = Date.now();
      return;
    }
    if (document.visibilityState === 'visible' && backend.isAuthenticated()) {
      checkLockAfterBackground({ autoScan: true });
      if (backend.mode === 'cloud') syncData({ silent: true, keepHidden: !unlockedThisLaunch });
    }
  });

  window.addEventListener('pagehide', () => {
    if (!biometricPromptInFlight) lastBackgroundAt = Date.now();
  });

  window.addEventListener('pageshow', (e) => {
    if (e.persisted && backend.isAuthenticated()) {
      checkLockAfterBackground({ autoScan: true });
    }
  });

  document.addEventListener('input', (e) => {
    if (e.target.id === 'history-search-input') {
      ui.historyQuery = e.target.value;
      const pos = e.target.selectionStart;
      renderAll();
      const el = document.getElementById('history-search-input');
      if (el) {
        el.focus();
        el.setSelectionRange(pos, pos);
      }
    }
  });

  document.addEventListener('submit', async (e) => {
    if (e.target.id === 'budget-rules-form') {
      e.preventDefault();
      const fd = new FormData(e.target);
      const current = normalizeBudgetRules(ui.data.settings?.budget_rules);
      const nextRules = {
        ...current,
        selfPercentMin: Math.max(15, Number(fd.get('selfPercentMin')) || 15),
        partnerSelfPercent: Math.max(0, Number(fd.get('partnerSelfPercent')) || 15),
        partnerFoodCapCents: toCents(fd.get('partnerFoodCap')),
        switchMonth: String(fd.get('switchMonth') || '2027-04'),
        depositGoalCents: toCents(fd.get('depositGoal')),
        reserveGoalCents: toCents(fd.get('depositGoal')),
        remainingCapCents: toCents(fd.get('remainingCap')),
        unplannedLimitCents: toCents(fd.get('unplannedLimit')),
        advanceFromDay: Math.min(28, Math.max(1, Number(fd.get('advanceFromDay')) || 20)),
        salaryDueByDay: Math.min(28, Math.max(1, Number(fd.get('salaryDueByDay')) || 6)),
        dailyCountUntilDay: Math.min(28, Math.max(1, Number(fd.get('dailyCountUntilDay')) || 5)),
        vladPlanBeforeSwitch: {
          ...current.vladPlanBeforeSwitch,
          fixedCents: toCents(fd.get('fixedDefault')),
          annualCents: toCents(fd.get('annualBefore')),
          fuelCents: toCents(fd.get('fuelCents'))
        },
        vladPlanFromSwitch: {
          ...current.vladPlanFromSwitch,
          fixedCents: toCents(fd.get('fixedDefault')),
          annualCents: toCents(fd.get('annualFrom')),
          fuelCents: toCents(fd.get('fuelCents')),
          depositCents: toCents(fd.get('depositFrom')),
          reserveCents: toCents(fd.get('depositFrom'))
        }
      };
      try {
        await backend.updateSettings({ budget_rules: nextRules });
        await syncData({ silent: true });
        showToast('Правила збережено ✓');
      } catch (err) {
        showToast(err.message || 'Помилка збереження');
      }
    }
  });

  document.getElementById('modal-root')?.addEventListener('click', (e) => {
    if (e.target.id === 'modal-root') closeModal();
  });

  document.addEventListener('click', async (e) => {
    const tabBtn = e.target.closest('[data-tab]');
    if (tabBtn) {
      ui.activeTab = tabBtn.dataset.tab;
      renderAll();
      window.scrollTo({ top: 0, behavior: 'auto' });
      return;
    }

    const actEl = e.target.closest('[data-action]');
    if (!actEl) return;
    const act = actEl.dataset.action;

    if (act === 'fill-login') {
      const slot = actEl.dataset.slot;
      document.getElementById('login-email').value = slot === '2' ? 'masha@home.budget' : 'vlad@home.budget';
      document.querySelectorAll('[data-action="fill-login"]').forEach((b) => {
        const isActive = b.dataset.slot === slot;
        b.classList.toggle('btn-espresso', isActive);
        b.classList.toggle('btn-sand', !isActive);
      });
      document.getElementById('login-password').focus();
    } else if (act === 'enter-local-mode') {
      backend.enterLocalMode(1);
      unlockedThisLaunch = true;
      lastUnlockAt = Date.now();
      showAppShell();
      await syncData({ silent: true });
      consumeLaunchAction();
    } else if (act === 'prev-month') {
      ui.selectedMonth = shiftMonth(ui.selectedMonth, -1);
      renderAll();
    } else if (act === 'next-month') {
      ui.selectedMonth = shiftMonth(ui.selectedMonth, 1);
      renderAll();
    } else if (act === 'open-income') {
      openIncomeModal();
    } else if (act === 'open-expense') {
      openExpenseModal();
    } else if (act === 'open-voice') {
      openVoiceModal();
    } else if (act === 'copy-voice-shortcut') {
      const shortcutUrl = `${window.location.origin}${window.location.pathname}?action=voice`;
      const ok = await copyTextToClipboard(shortcutUrl);
      showToast(ok ? 'Посилання скопійовано ✓' : shortcutUrl);
    } else if (act === 'close-modal') {
      closeModal();
    } else if (act === 'pay-bill') {
      openPayBillModal(
        actEl.dataset.kind,
        Number(actEl.dataset.id),
        actEl.dataset.month,
        Number(actEl.dataset.amtCents)
      );
    } else if (act === 'accept-month-close') {
      await withSubmitLock('month-close', actEl, async () => {
        const fromMonth = actEl.dataset.fromMonth;
        const toDeposit = Number(actEl.dataset.toDeposit) || 0;
        const toTravel = Number(actEl.dataset.toTravel) || 0;
        const dt = todayISO();
        const reqId = createRequestId();
        try {
          if (toDeposit > 0) {
            await backend.createEnvelopeTransfer({
              from_envelope: 'remaining',
              to_envelope: 'deposit',
              amount_cents: toDeposit,
              billing_month: fromMonth,
              entry_date: dt,
              reason: 'month_close',
              client_request_id: `${reqId}-dep`,
              note: `Перенесено в Депозит із ${fromMonth}`
            });
          }
          if (toTravel > 0) {
            await backend.createEnvelopeTransfer({
              from_envelope: 'remaining',
              to_envelope: 'travel',
              amount_cents: toTravel,
              billing_month: fromMonth,
              entry_date: dt,
              reason: 'month_close',
              client_request_id: `${reqId}-trv`,
              note: `Перенесено в Подорож із ${fromMonth}`
            });
          }
          await syncData({ silent: true });
          showToast('Залишок перенесено ✓');
        } catch (err) {
          showToast(err.message || 'Помилка переносу');
        }
      });
    } else if (act === 'cover-food-deficit') {
      await withSubmitLock('food-cover', actEl, async () => {
        const amt = Number(actEl.dataset.amount) || 0;
        if (!(amt > 0)) return;
        try {
          await backend.createEnvelopeTransfer({
            from_envelope: 'remaining',
            to_envelope: 'food',
            amount_cents: amt,
            billing_month: ui.selectedMonth,
            entry_date: todayISO(),
            reason: 'food_cover',
            client_request_id: createRequestId(),
            note: 'Перекриття мінусу «Їжа»'
          });
          await syncData({ silent: true });
          showToast('Їжу перекрито ✓');
        } catch (err) {
          showToast(err.message || 'Помилка переносу');
        }
      });
    } else if (act === 'open-reconcile-modal') {
      openReconcileModal();
    } else if (act === 'filter-by-envelope') {
      ui.historyFilter = actEl.dataset.env;
      ui.activeTab = 'history';
      renderAll();
      window.scrollTo({ top: 0, behavior: 'auto' });
    } else if (act === 'history-filter') {
      ui.historyFilter = actEl.dataset.val;
      renderAll();
    } else if (act === 'edit-tx') {
      const tx = (ui.data.transactions || []).find((t) => t.id === Number(actEl.dataset.id));
      if (!tx) return;
      if (tx.kind === 'income') {
        openConfirmDeleteModal(
          `Видалити дохід ${formatEuroCents(toCents(tx.amount))} (${tx.entry_date})?`,
          () => backend.deleteTransaction(tx.id)
        );
      } else {
        openExpenseModal(tx);
      }
    } else if (act === 'open-fixed-modal') {
      openFixedModal(actEl.dataset.id ? Number(actEl.dataset.id) : null);
    } else if (act === 'open-annual-modal') {
      openAnnualModal(actEl.dataset.id ? Number(actEl.dataset.id) : null);
    } else if (act === 'open-debt-modal') {
      openDebtModal(actEl.dataset.id ? Number(actEl.dataset.id) : null);
    } else if (act === 'export-csv') {
      downloadCSV();
    } else if (act === 'sync-now') {
      await syncData({ silent: false });
    } else if (act === 'force-app-update') {
      showToast('Оновлюю застосунок...');
      try {
        if ('caches' in window) {
          const keys = await caches.keys();
          await Promise.all(keys.map((k) => caches.delete(k)));
        }
        if ('serviceWorker' in navigator) {
          const regs = await navigator.serviceWorker.getRegistrations();
          await Promise.all(regs.map((r) => r.unregister()));
        }
      } catch { /* ignore */ }
      const url = new URL(window.location.href);
      url.searchParams.set('u', String(Date.now()));
      window.location.replace(url.toString());
    } else if (act === 'set-voice-lang') {
      const val = actEl.dataset.val;
      localStorage.setItem('hf_voice_lang', val);
      try {
        await backend.updateSettings({ voice_lang: val });
        await syncData({ silent: true });
      } catch {
        renderAll();
      }
    } else if (act === 'set-voice-mode') {
      const val = actEl.dataset.val;
      localStorage.setItem('hf_voice_mode_pref', val);
      try {
        await backend.updateSettings({ voice_mode: val });
        await syncData({ silent: true });
      } catch {
        renderAll();
      }
    } else if (act === 'delete-word-rule') {
      openConfirmDeleteModal(
        `Видалити правило для слова «${actEl.dataset.kw}»?`,
        () => backend.deleteWordRule(Number(actEl.dataset.id))
      );
    } else if (act === 'save-member-name') {
      const uid = actEl.dataset.uid;
      const input = document.getElementById(`member-name-${uid}`);
      if (!input) return;
      try {
        await backend.updateMember(uid, { display_name: input.value });
        await syncData({ silent: true });
        showToast("Ім'я оновлено ✓");
      } catch (err) {
        showToast(err.message);
      }
    } else if (act === 'seed-defaults') {
      try {
        await backend.seedDefaultsIfEmpty(ui.data);
        await syncData({ silent: true });
        showToast('Стандартні платежі додано ✓');
      } catch (err) {
        showToast(err.message);
      }
    } else if (act === 'switch-local-user') {
      backend.enterLocalMode(Number(actEl.dataset.slot));
      await syncData({ silent: true });
      showToast('Активного учасника змінено');
    } else if (act === 'load-local-demo') {
      backend.loadSpecTestA();
      ui.selectedMonth = '2027-01';
      ui.activeTab = 'home';
      await syncData({ silent: true });
      window.scrollTo({ top: 0, behavior: 'auto' });
      showToast('Демо завантажено');
    } else if (act === 'reset-local-demo') {
      openConfirmDeleteModal(
        'Скинути всі локальні записи на цьому пристрої?',
        async () => { backend.resetLocalState(); }
      );
    } else if (act === 'enable-biometric') {
      await enableBiometricLock({ onErrorElId: 'settings-bio-error' });
    } else if (act === 'activate-biometric-setup') {
      await enableBiometricLock({
        onErrorElId: 'setup-bio-error',
        onSuccess: () => {
          hideBiometricSetupScreen();
          showAppShell();
          consumeLaunchAction();
        }
      });
    } else if (act === 'skip-biometric-setup') {
      unlockedThisLaunch = true;
      lastUnlockAt = Date.now();
      hideBiometricSetupScreen();
      showAppShell();
      consumeLaunchAction();
    } else if (act === 'disable-biometric') {
      disableBiometricLock();
    } else if (act === 'biometric-unlock') {
      await unlockWithBiometric({ silentCancel: false });
    } else if (act === 'biometric-fallback-login') {
      unlockedThisLaunch = false;
      hideBiometricSetupScreen();
      hideBiometricLockScreen();
      await backend.signOut();
      showAuthScreen();
    } else if (act === 'open-password-modal') {
      openPasswordModal();
    } else if (act === 'logout') {
      unlockedThisLaunch = false;
      hideBiometricSetupScreen();
      hideBiometricLockScreen();
      await backend.signOut();
      showAuthScreen();
    }
  });
}

// Експортуємо для перевірки у браузерних тестах без зайвих UI-написів
window.__hfApp = {
  getState: () => ui.data,
  setMonth: (m) => { ui.selectedMonth = m; renderAll(); },
  openVoiceModal,
  openIncomeModal,
  openExpenseModal,
  openPayBillModal,
  openReconcileModal
};

boot();
