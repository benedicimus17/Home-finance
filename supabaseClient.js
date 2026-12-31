/**
 * Легкий клієнт Supabase (Auth + PostgREST із пагінацією понад 1000 записів)
 * без зовнішніх бібліотек + локальний режим із ідентичною бізнес-логікою.
 */
import {
  DEFAULT_ANNUAL_PAYMENTS,
  DEFAULT_BUDGET_RULES,
  DEFAULT_FIXED_PAYMENTS,
  computeDepositLoans,
  createRequestId,
  formatEuroCents,
  fromCents,
  normalizeEnvelopeKey,
  previewIncomeDistribution,
  toCents
} from './accounting.js';

export const SUPABASE_URL = 'https://fasdlumkpacavdnirwxd.supabase.co';
export const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_qGcDMxdSlYEpyl3qbBGuqQ_IlT_YddW';

const SESSION_STORAGE_KEY = 'hf_supabase_session_v1';
const CACHE_STORAGE_KEY = 'hf_cloud_cache_v2';
const LOCAL_SANDBOX_KEY = 'hf_local_sandbox_v2';
const MODE_STORAGE_KEY = 'hf_app_mode_v1'; // 'cloud' | 'local'

const memStorage = new Map();
const safeStorage = {
  getItem(key) {
    try {
      if (typeof localStorage !== 'undefined') return localStorage.getItem(key);
    } catch { /* ignore */ }
    return memStorage.has(key) ? memStorage.get(key) : null;
  },
  setItem(key, val) {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(key, val);
        return;
      }
    } catch { /* ignore */ }
    memStorage.set(key, String(val));
  },
  removeItem(key) {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.removeItem(key);
        return;
      }
    } catch { /* ignore */ }
    memStorage.delete(key);
  }
};

/**
 * Чистий помічник пагінації: завантажує ВСІ рядки порціями по pageSize (без ліміту 1000).
 */
export async function fetchAllPages(fetchPage, pageSize = 1000) {
  const all = [];
  let offset = 0;
  while (true) {
    const batch = await fetchPage(offset, offset + pageSize - 1);
    const rows = Array.isArray(batch) ? batch : [];
    all.push(...rows);
    if (rows.length < pageSize) break;
    offset += pageSize;
  }
  return all;
}

const DEFAULT_CATEGORIES = [
  { id: 1, name: 'Продукти', icon: '🛒', kind: 'expense', sort_order: 1, is_active: true, keywords: ['продукти', 'їжа', 'лідл', 'lidl', 'mercadona', 'меркадона'] },
  { id: 2, name: 'Житло й комуналка', icon: '🏠', kind: 'expense', sort_order: 2, is_active: true, keywords: ['житло', 'іпотека', 'комуналка', 'світло', 'вода'] },
  { id: 3, name: 'Кафе', icon: '☕', kind: 'expense', sort_order: 3, is_active: true, keywords: ['кафе', 'кава', 'ресторан'] },
  { id: 4, name: 'Транспорт', icon: '🚗', kind: 'expense', sort_order: 4, is_active: true, keywords: ['заправка', 'бензин', 'gasolina', 'пальне'] },
  { id: 9, name: 'Борги й кредити', icon: '🏦', kind: 'expense', sort_order: 9, is_active: true, keywords: ['борг', 'кредит', 'позика', 'іпотека'] },
  { id: 10, name: 'Інше', icon: '📦', kind: 'expense', sort_order: 10, is_active: true, keywords: ['інше'] },
  { id: 11, name: 'Зарплата', icon: '💼', kind: 'income', sort_order: 1, is_active: true, keywords: ['зарплата', 'дохід'] }
];

function buildDefaultFixedAndDebts(startId = 100) {
  const debts = [];
  const recurringPayments = [];
  let nextId = startId;

  const defaultDebtBalances = {
    'Іпотека': 95000,
    'Позика за авто': 6400,
    'Зуби': 3120
  };

  for (const fp of DEFAULT_FIXED_PAYMENTS) {
    let debtId = null;
    if (fp.linkedDebt) {
      debtId = nextId++;
      debts.push({
        id: debtId,
        name: fp.name,
        remaining_amount: defaultDebtBalances[fp.name] ?? fromCents(fp.amountCents * 12),
        monthly_payment: fromCents(fp.amountCents),
        interest_rate: 0,
        due_day: fp.due_day,
        end_date: fp.duration_months ? '2028-12-31' : null,
        category_id: 9,
        is_active: true
      });
    }
    recurringPayments.push({
      id: nextId++,
      name: fp.name,
      amount: fromCents(fp.amountCents),
      due_day: fp.due_day,
      category_id: fp.linkedDebt ? 9 : 2,
      rollover_unused: Boolean(fp.rollover_unused),
      interval_months: fp.interval_months || 1,
      start_month: fp.start_month || '2027-01',
      duration_months: fp.duration_months ?? null,
      debt_id: debtId,
      is_active: true
    });
  }

  return { debts, recurringPayments, nextId };
}

function createInitialLocalState() {
  const { debts, recurringPayments, nextId } = buildDefaultFixedAndDebts(100);
  const annualPayments = DEFAULT_ANNUAL_PAYMENTS.map((ap, i) => ({
    id: 300 + i,
    name: ap.name,
    amount_cents: ap.amount_cents,
    due_months: [...ap.due_months],
    is_active: true,
    created_at: new Date().toISOString()
  }));

  return {
    nextId: Math.max(nextId, 500),
    currentUserId: 'local-user-1',
    settings: {
      id: 1,
      initial_balance: 0,
      voice_mode: 'keyboard',
      voice_lang: 'uk',
      budget_rules: JSON.parse(JSON.stringify(DEFAULT_BUDGET_RULES)),
      reconciled_months: {}
    },
    members: [
      { user_id: 'local-user-1', slot: 1, display_name: 'Vlad', income_role: 'primary' },
      { user_id: 'local-user-2', slot: 2, display_name: 'Masha', income_role: 'partner' }
    ],
    categories: JSON.parse(JSON.stringify(DEFAULT_CATEGORIES)),
    recurringPayments,
    debts,
    annualPayments,
    incomeAllocations: [],
    envelopeTransfers: [],
    wordRules: [],
    transactions: []
  };
}

class DataBackend {
  constructor() {
    this.mode = safeStorage.getItem(MODE_STORAGE_KEY) || 'cloud';
    this.session = this._loadJSON(SESSION_STORAGE_KEY, null);
    this.localState = this._loadJSON(LOCAL_SANDBOX_KEY, null) || createInitialLocalState();
  }

  _loadJSON(key, fallback) {
    try {
      const raw = safeStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  _saveJSON(key, value) {
    try {
      safeStorage.setItem(key, JSON.stringify(value));
    } catch { /* ignore quota errors */ }
  }

  isAuthenticated() {
    if (this.mode === 'local') return true;
    return Boolean(this.session && this.session.access_token && this.session.user);
  }

  getCurrentUser() {
    if (this.mode === 'local') {
      const uid = this.localState.currentUserId || 'local-user-1';
      return { id: uid, email: uid === 'local-user-1' ? 'local1@device' : 'local2@device' };
    }
    return this.session?.user || null;
  }

  enterLocalMode(userSlot = 1) {
    this.mode = 'local';
    safeStorage.setItem(MODE_STORAGE_KEY, 'local');
    if (!this.localState || !this.localState.annualPayments) {
      this.localState = createInitialLocalState();
    }
    this.localState.currentUserId = userSlot === 2 ? 'local-user-2' : 'local-user-1';
    this._saveJSON(LOCAL_SANDBOX_KEY, this.localState);
  }

  resetLocalState() {
    this.enterLocalMode(1);
    this.localState = createInitialLocalState();
    this._saveJSON(LOCAL_SANDBOX_KEY, this.localState);
  }

  /**
   * Заповнює локальний режим чистим сценарієм із TASK.md (січень 2027, Влад 2 000 €).
   */
  loadSpecTestA() {
    this.enterLocalMode(1);
    const st = createInitialLocalState();
    const monthKey = '2027-01';
    const dist = previewIncomeDistribution({
      amountCents: 200000,
      role: 'primary',
      monthKey,
      alreadyAllocatedMonth: {},
      rules: st.settings.budget_rules
    });
    const txId = ++st.nextId;
    st.transactions.push({
      id: txId,
      kind: 'income',
      amount: 2000,
      category_id: 11,
      who_user_id: 'local-user-1',
      entry_date: '2027-01-05',
      billing_month: monthKey,
      envelope_key: null,
      is_unplanned: false,
      unplanned_urgent: false,
      annual_payment_id: null,
      recurring_payment_id: null,
      debt_id: null,
      note: 'Зарплата',
      created_at: new Date().toISOString()
    });
    for (const a of dist.allocations) {
      st.incomeAllocations.push({
        id: ++st.nextId,
        transaction_id: txId,
        billing_month: monthKey,
        envelope_key: a.envelopeKey,
        amount_cents: a.amountCents,
        created_at: new Date().toISOString()
      });
    }
    this.localState = st;
    this._saveJSON(LOCAL_SANDBOX_KEY, this.localState);
  }

  async signIn(email, password) {
    const res = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
      method: 'POST',
      headers: {
        apikey: SUPABASE_PUBLISHABLE_KEY,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ email: email.trim(), password })
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.msg || data.error_description || data.message || 'Невірний логін або пароль');
    }

    this.mode = 'cloud';
    safeStorage.setItem(MODE_STORAGE_KEY, 'cloud');
    this.session = {
      access_token: data.access_token,
      refresh_token: data.refresh_token,
      expires_at: data.expires_at || (Math.floor(Date.now() / 1000) + (data.expires_in || 3600)),
      user: data.user
    };
    this._saveJSON(SESSION_STORAGE_KEY, this.session);
    return this.session.user;
  }

  async refreshSession() {
    if (!this.session?.refresh_token) throw new Error('Сесія завершена');
    const res = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=refresh_token`, {
      method: 'POST',
      headers: {
        apikey: SUPABASE_PUBLISHABLE_KEY,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ refresh_token: this.session.refresh_token })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      this.signOutLocal();
      throw new Error('Сесія закінчилася, увійдіть знову');
    }
    this.session = {
      access_token: data.access_token,
      refresh_token: data.refresh_token,
      expires_at: data.expires_at || (Math.floor(Date.now() / 1000) + (data.expires_in || 3600)),
      user: data.user || this.session.user
    };
    this._saveJSON(SESSION_STORAGE_KEY, this.session);
  }

  async updatePassword(newPassword) {
    if (this.mode === 'local') {
      throw new Error('Зміна пароля доступна після входу в хмарний акаунт');
    }
    await this._ensureFreshToken();
    const res = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
      method: 'PUT',
      headers: this._headers(),
      body: JSON.stringify({ password: newPassword })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.msg || data.message || 'Не вдалося оновити пароль');
    }
    return data;
  }

  signOutLocal() {
    this.session = null;
    safeStorage.removeItem(SESSION_STORAGE_KEY);
    if (this.mode === 'local') {
      this.mode = 'cloud';
      safeStorage.setItem(MODE_STORAGE_KEY, 'cloud');
    }
  }

  async signOut() {
    if (this.mode === 'cloud' && this.session?.access_token) {
      fetch(`${SUPABASE_URL}/auth/v1/logout`, {
        method: 'POST',
        headers: this._headers()
      }).catch(() => {});
    }
    this.signOutLocal();
  }

  async _ensureFreshToken() {
    if (!this.session) throw new Error('Не авторизовано');
    const nowSec = Math.floor(Date.now() / 1000);
    if (this.session.expires_at && this.session.expires_at - nowSec < 60) {
      await this.refreshSession();
    }
  }

  _headers(extra = {}) {
    return {
      apikey: SUPABASE_PUBLISHABLE_KEY,
      Authorization: `Bearer ${this.session?.access_token || ''}`,
      'Content-Type': 'application/json',
      ...extra
    };
  }

  async _rest(path, { method = 'GET', body = null, prefer = 'return=representation', extraHeaders = {} } = {}, retried = false) {
    await this._ensureFreshToken();
    const headers = this._headers({
      ...(method !== 'GET' ? { Prefer: prefer } : {}),
      ...extraHeaders
    });
    const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
      method,
      headers,
      body: body != null ? JSON.stringify(body) : undefined
    });

    if (res.status === 401 && !retried && this.session?.refresh_token) {
      await this.refreshSession();
      return this._rest(path, { method, body, prefer, extraHeaders }, true);
    }

    if (res.status === 204) return null;
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      const msg = data?.message || data?.details || `Помилка сервера (${res.status})`;
      throw new Error(msg);
    }
    return data;
  }

  /**
   * Завантажує ВСІ рядки таблиці порціями по pageSize (усуває ліміт PostgREST 1000).
   */
  async _restAll(path, pageSize = 1000) {
    return fetchAllPages(
      (from, to) => this._rest(path, {
        extraHeaders: {
          'Range-Unit': 'items',
          Range: `${from}-${to}`
        }
      }),
      pageSize
    );
  }

  getCachedSnapshot() {
    if (this.mode === 'local') return this._cloneLocalSnapshot();
    return this._loadJSON(CACHE_STORAGE_KEY, null);
  }

  _cloneLocalSnapshot() {
    const s = this.localState;
    return JSON.parse(JSON.stringify({
      settings: s.settings,
      members: s.members,
      categories: s.categories,
      recurringPayments: s.recurringPayments,
      debts: s.debts,
      annualPayments: s.annualPayments || [],
      incomeAllocations: s.incomeAllocations || [],
      envelopeTransfers: s.envelopeTransfers || [],
      wordRules: s.wordRules || [],
      transactions: s.transactions || []
    }));
  }

  async fetchAllData() {
    if (this.mode === 'local') return this._cloneLocalSnapshot();

    const [
      settingsArr,
      members,
      categories,
      recurringPayments,
      debts,
      annualPayments,
      incomeAllocations,
      envelopeTransfers,
      wordRules,
      transactions
    ] = await Promise.all([
      this._rest('household_settings?select=*&limit=1'),
      this._restAll('household_members?select=*&order=slot.asc'),
      this._restAll('categories?select=*&order=kind.asc,sort_order.asc,id.asc'),
      this._restAll('recurring_payments?select=*&order=due_day.asc,id.asc'),
      this._restAll('debts?select=*&order=id.asc'),
      this._restAll('annual_payments?select=*&order=id.asc'),
      this._restAll('income_allocations?select=*&order=billing_month.desc,id.desc'),
      this._restAll('envelope_transfers?select=*&order=entry_date.desc,id.desc'),
      this._restAll('word_envelope_rules?select=*&order=keyword.asc'),
      this._restAll('transactions?select=*&order=entry_date.desc,id.desc')
    ]);

    const snapshot = {
      settings: settingsArr?.[0] || {
        id: 1,
        initial_balance: 0,
        voice_mode: 'keyboard',
        voice_lang: 'uk',
        budget_rules: DEFAULT_BUDGET_RULES,
        reconciled_months: {}
      },
      members: members || [],
      categories: categories || [],
      recurringPayments: recurringPayments || [],
      debts: debts || [],
      annualPayments: annualPayments || [],
      incomeAllocations: incomeAllocations || [],
      envelopeTransfers: envelopeTransfers || [],
      wordRules: wordRules || [],
      transactions: transactions || []
    };

    this._saveJSON(CACHE_STORAGE_KEY, snapshot);
    return snapshot;
  }

  // --- SETTINGS & MEMBERS ---
  async updateSettings(patch) {
    if (this.mode === 'local') {
      Object.assign(this.localState.settings, patch);
      this._saveJSON(LOCAL_SANDBOX_KEY, this.localState);
      return this.localState.settings;
    }
    const rows = await this._rest('household_settings?id=eq.1', {
      method: 'PATCH',
      body: { ...patch, updated_at: new Date().toISOString() }
    });
    return rows?.[0];
  }

  async updateMember(userId, patch) {
    const body = {};
    if (patch.display_name !== undefined) {
      const clean = String(patch.display_name).trim();
      if (!clean) throw new Error("Введіть ім'я");
      body.display_name = clean;
    }
    if (patch.income_role !== undefined) {
      body.income_role = patch.income_role;
    }
    if (this.mode === 'local') {
      const m = this.localState.members.find((x) => x.user_id === userId);
      if (m) Object.assign(m, body);
      this._saveJSON(LOCAL_SANDBOX_KEY, this.localState);
      return m;
    }
    const rows = await this._rest(`household_members?user_id=eq.${encodeURIComponent(userId)}`, {
      method: 'PATCH',
      body
    });
    return rows?.[0];
  }

  // --- ENVELOPE TRANSFERS (позики з Депозиту, повернення, перенос кінця місяця) ---
  async createEnvelopeTransfer(payload) {
    const amountCents = Math.round(Number(payload.amount_cents) || 0);
    if (!(amountCents > 0)) return null;
    const reqId = payload.client_request_id || null;
    const row = {
      from_envelope: normalizeEnvelopeKey(payload.from_envelope),
      to_envelope: normalizeEnvelopeKey(payload.to_envelope),
      amount_cents: amountCents,
      billing_month: payload.billing_month || String(payload.entry_date || '').slice(0, 7),
      entry_date: payload.entry_date || new Date().toISOString().slice(0, 10),
      reason: payload.reason || 'manual',
      linked_transaction_id: payload.linked_transaction_id || null,
      client_request_id: reqId,
      note: payload.note || ''
    };

    if (this.mode === 'local') {
      if (!this.localState.envelopeTransfers) this.localState.envelopeTransfers = [];
      if (reqId) {
        const dup = this.localState.envelopeTransfers.find((t) => t.client_request_id === reqId);
        if (dup) return dup;
      }
      const created = { id: ++this.localState.nextId, ...row, created_at: new Date().toISOString() };
      this.localState.envelopeTransfers.unshift(created);
      this._saveJSON(LOCAL_SANDBOX_KEY, this.localState);
      return created;
    }

    try {
      const rows = await this._rest('envelope_transfers', {
        method: 'POST',
        body: row
      });
      return rows?.[0] || null;
    } catch (err) {
      if (reqId && String(err?.message || '').toLowerCase().includes('duplicate')) {
        return null;
      }
      throw err;
    }
  }

  // --- TRANSACTIONS & INCOME ALLOCATIONS ---
  async createTransaction(payload) {
    const amountCents = payload.amount_cents != null
      ? Math.round(Number(payload.amount_cents))
      : toCents(payload.amount);
    const amount = fromCents(amountCents);
    const billingMonth = payload.billing_month || String(payload.entry_date || '').slice(0, 7) || null;
    const reqId = payload.client_request_id || null;
    const envKey = payload.kind === 'expense' ? normalizeEnvelopeKey(payload.envelope_key || 'remaining') : null;

    if (this.mode === 'local') {
      // Тест 12: захист від подвійного дотику (ідемпотентність за client_request_id)
      if (reqId) {
        const existing = (this.localState.transactions || []).find((t) => t.client_request_id === reqId);
        if (existing) return existing;
      }
      // Розділ 7: той самий рахунок за той самий місяць не можна оплатити двічі
      if (payload.kind === 'expense' && billingMonth) {
        const dupBill = (this.localState.transactions || []).some((t) => {
          if (t.kind !== 'expense') return false;
          const tm = t.billing_month || String(t.entry_date || '').slice(0, 7);
          if (tm !== billingMonth) return false;
          if (payload.recurring_payment_id && t.recurring_payment_id === payload.recurring_payment_id) return true;
          if (payload.annual_payment_id && t.annual_payment_id === payload.annual_payment_id) return true;
          if (!payload.recurring_payment_id && payload.debt_id && !t.recurring_payment_id && t.debt_id === payload.debt_id) return true;
          return false;
        });
        if (dupBill) throw new Error('Цей рахунок за цей місяць уже оплачено');
      }

      const tx = {
        id: ++this.localState.nextId,
        kind: payload.kind,
        amount,
        category_id: payload.category_id || null,
        who_user_id: payload.who_user_id || this.localState.currentUserId,
        entry_date: payload.entry_date,
        billing_month: billingMonth,
        note: payload.note || '',
        envelope_key: envKey,
        is_unplanned: Boolean(payload.is_unplanned),
        unplanned_urgent: Boolean(payload.unplanned_urgent),
        is_reconciliation: Boolean(payload.is_reconciliation),
        client_request_id: reqId,
        paid_from_goal_id: null,
        goal_covered_amount: 0,
        recurring_payment_id: payload.kind === 'expense' ? (payload.recurring_payment_id || null) : null,
        debt_id: payload.kind === 'expense' ? (payload.debt_id || null) : null,
        annual_payment_id: payload.kind === 'expense' ? (payload.annual_payment_id || null) : null,
        created_at: new Date().toISOString()
      };
      this.localState.transactions.unshift(tx);
      if (tx.kind === 'expense' && tx.debt_id) {
        const debt = this.localState.debts.find((d) => d.id === tx.debt_id);
        if (debt) {
          debt.remaining_amount = fromCents(Math.max(0, toCents(debt.remaining_amount) - amountCents));
        }
      }
      this._saveJSON(LOCAL_SANDBOX_KEY, this.localState);
      return tx;
    }

    try {
      const rows = await this._rest('transactions', {
        method: 'POST',
        body: {
          kind: payload.kind,
          amount,
          category_id: payload.category_id || null,
          who_user_id: payload.who_user_id || null,
          entry_date: payload.entry_date,
          billing_month: billingMonth,
          note: payload.note || '',
          envelope_key: envKey,
          is_unplanned: Boolean(payload.is_unplanned),
          unplanned_urgent: Boolean(payload.unplanned_urgent),
          is_reconciliation: Boolean(payload.is_reconciliation),
          client_request_id: reqId,
          recurring_payment_id: payload.kind === 'expense' ? (payload.recurring_payment_id || null) : null,
          debt_id: payload.kind === 'expense' ? (payload.debt_id || null) : null,
          annual_payment_id: payload.kind === 'expense' ? (payload.annual_payment_id || null) : null
        }
      });
      return rows?.[0];
    } catch (err) {
      const msg = String(err?.message || '').toLowerCase();
      if (reqId && (msg.includes('client_request_id') || msg.includes('duplicate'))) {
        const existing = await this._rest(`transactions?client_request_id=eq.${encodeURIComponent(reqId)}&limit=1`);
        if (existing?.[0]) return existing[0];
      }
      if (msg.includes('unique_recurring_bill') || msg.includes('unique_annual_bill') || msg.includes('unique_debt_bill')) {
        throw new Error('Цей рахунок за цей місяць уже оплачено');
      }
      throw err;
    }
  }

  async payBillWithOptionalLoan({
    amountCents,
    whoUserId,
    entryDate,
    billingMonth,
    note,
    envelopeKey,
    recurringPaymentId = null,
    debtId = null,
    annualPaymentId = null,
    borrowFromDepositCents = 0,
    clientRequestId = null
  }) {
    const reqId = clientRequestId || createRequestId();
    const tx = await this.createTransaction({
      kind: 'expense',
      amount_cents: amountCents,
      who_user_id: whoUserId,
      entry_date: entryDate,
      billing_month: billingMonth,
      note,
      envelope_key: envelopeKey,
      recurring_payment_id: recurringPaymentId,
      debt_id: debtId,
      annual_payment_id: annualPaymentId,
      client_request_id: reqId
    });

    const borrowCents = Math.max(0, Math.round(Number(borrowFromDepositCents) || 0));
    if (borrowCents > 0 && tx?.id) {
      await this.createEnvelopeTransfer({
        from_envelope: 'deposit',
        to_envelope: 'fixed',
        amount_cents: borrowCents,
        billing_month: billingMonth,
        entry_date: entryDate,
        reason: 'deposit_loan',
        linked_transaction_id: tx.id,
        client_request_id: `${reqId}-loan`,
        note: `Позичено з депозиту: ${formatEuroCents(borrowCents)}`
      });
    }
    return tx;
  }

  async createIncomeWithAllocations({
    amountCents,
    whoUserId,
    entryDate,
    billingMonth,
    note = '',
    allocations = [],
    existingTransfers = [],
    isReconciliation = false,
    clientRequestId = null
  }) {
    const reqId = clientRequestId || createRequestId();
    const bm = billingMonth || String(entryDate).slice(0, 7);

    const tx = await this.createTransaction({
      kind: 'income',
      amount_cents: amountCents,
      who_user_id: whoUserId,
      entry_date: entryDate,
      billing_month: bm,
      note: note || 'Дохід',
      envelope_key: null,
      is_reconciliation: Boolean(isReconciliation),
      client_request_id: reqId
    });

    // Перевіряємо, чи не повернувся дублікат за client_request_id
    const alreadyHasAllocs = this.mode === 'local'
      ? (this.localState.incomeAllocations || []).some((a) => a.transaction_id === tx.id)
      : false;

    const allocRows = allocations
      .filter((a) => Math.round(Number(a.amountCents) || 0) > 0)
      .map((a) => ({
        transaction_id: tx.id,
        billing_month: bm,
        envelope_key: normalizeEnvelopeKey(a.envelopeKey),
        amount_cents: Math.round(Number(a.amountCents))
      }));

    if (!alreadyHasAllocs && allocRows.length > 0) {
      if (this.mode === 'local') {
        for (const r of allocRows) {
          this.localState.incomeAllocations.push({
            id: ++this.localState.nextId,
            ...r,
            created_at: new Date().toISOString()
          });
        }
        this._saveJSON(LOCAL_SANDBOX_KEY, this.localState);
      } else {
        const existingRows = await this._rest(`income_allocations?transaction_id=eq.${tx.id}&limit=1`);
        if (!existingRows?.length) {
          await this._rest('income_allocations', {
            method: 'POST',
            body: allocRows
          });
        }
      }
    }

    // Розділ 5.1: автоповернення позики з Депозиту, щойно прийшла зарплата з «Фіксованими»!
    const fixedAlloc = allocRows.find((a) => a.envelope_key === 'fixed');
    if (fixedAlloc && fixedAlloc.amount_cents > 0) {
      const transfersList = this.mode === 'local'
        ? (this.localState.envelopeTransfers || [])
        : existingTransfers;
      const loans = computeDepositLoans(transfersList);
      const owed = loans.byMonth[bm] || loans.totalOutstandingCents;
      const repayCents = Math.min(fixedAlloc.amount_cents, owed);
      if (repayCents > 0) {
        await this.createEnvelopeTransfer({
          from_envelope: 'fixed',
          to_envelope: 'deposit',
          amount_cents: repayCents,
          billing_month: bm,
          entry_date: entryDate,
          reason: 'deposit_repay',
          linked_transaction_id: tx.id,
          client_request_id: `${reqId}-repay`,
          note: `Повернено в депозит: ${formatEuroCents(repayCents)}`
        });
      }
    }

    return tx;
  }

  async updateTransaction(id, payload) {
    const amountCents = payload.amount_cents != null
      ? Math.round(Number(payload.amount_cents))
      : toCents(payload.amount);
    const amount = fromCents(amountCents);

    if (this.mode === 'local') {
      const idx = this.localState.transactions.findIndex((t) => t.id === id);
      if (idx === -1) throw new Error('Запис не знайдено');
      const oldTx = this.localState.transactions[idx];
      if (oldTx.kind === 'expense' && oldTx.debt_id) {
        const oldDebt = this.localState.debts.find((d) => d.id === oldTx.debt_id);
        if (oldDebt) oldDebt.remaining_amount = fromCents(toCents(oldDebt.remaining_amount) + toCents(oldTx.amount));
      }
      const updated = {
        ...oldTx,
        amount,
        who_user_id: payload.who_user_id || oldTx.who_user_id,
        entry_date: payload.entry_date || oldTx.entry_date,
        billing_month: payload.billing_month || oldTx.billing_month,
        note: payload.note ?? oldTx.note,
        envelope_key: oldTx.kind === 'expense' ? (payload.envelope_key || oldTx.envelope_key) : null,
        is_unplanned: payload.is_unplanned ?? oldTx.is_unplanned,
        unplanned_urgent: payload.unplanned_urgent ?? oldTx.unplanned_urgent
      };
      this.localState.transactions[idx] = updated;
      if (updated.kind === 'expense' && updated.debt_id) {
        const newDebt = this.localState.debts.find((d) => d.id === updated.debt_id);
        if (newDebt) newDebt.remaining_amount = fromCents(Math.max(0, toCents(newDebt.remaining_amount) - amountCents));
      }
      this._saveJSON(LOCAL_SANDBOX_KEY, this.localState);
      return updated;
    }

    const rows = await this._rest(`transactions?id=eq.${id}`, {
      method: 'PATCH',
      body: {
        amount,
        who_user_id: payload.who_user_id || null,
        entry_date: payload.entry_date,
        billing_month: payload.billing_month || null,
        note: payload.note ?? '',
        envelope_key: payload.envelope_key || null,
        is_unplanned: Boolean(payload.is_unplanned),
        unplanned_urgent: Boolean(payload.unplanned_urgent)
      }
    });
    return rows?.[0];
  }

  async deleteTransaction(id) {
    if (this.mode === 'local') {
      const idx = this.localState.transactions.findIndex((t) => t.id === id);
      if (idx !== -1) {
        const oldTx = this.localState.transactions[idx];
        if (oldTx.kind === 'expense' && oldTx.debt_id) {
          const debt = this.localState.debts.find((d) => d.id === oldTx.debt_id);
          if (debt) debt.remaining_amount = fromCents(toCents(debt.remaining_amount) + toCents(oldTx.amount));
        }
        this.localState.transactions.splice(idx, 1);
        this.localState.incomeAllocations = (this.localState.incomeAllocations || [])
          .filter((a) => a.transaction_id !== id);
        this.localState.envelopeTransfers = (this.localState.envelopeTransfers || [])
          .filter((tr) => tr.linked_transaction_id !== id);
        this._saveJSON(LOCAL_SANDBOX_KEY, this.localState);
      }
      return;
    }
    await this._rest(`transactions?id=eq.${id}`, { method: 'DELETE' });
  }

  // --- RECURRING FIXED PAYMENTS ---
  async saveRecurringPayment(payload, id = null) {
    if (this.mode === 'local') {
      if (id) {
        const rp = this.localState.recurringPayments.find((x) => x.id === id);
        if (rp) Object.assign(rp, payload);
      } else {
        this.localState.recurringPayments.push({
          id: ++this.localState.nextId,
          is_active: true,
          ...payload
        });
      }
      this._saveJSON(LOCAL_SANDBOX_KEY, this.localState);
      return;
    }
    if (id) {
      await this._rest(`recurring_payments?id=eq.${id}`, { method: 'PATCH', body: payload });
    } else {
      await this._rest('recurring_payments', { method: 'POST', body: payload });
    }
  }

  async deleteRecurringPayment(id) {
    if (this.mode === 'local') {
      this.localState.recurringPayments = this.localState.recurringPayments.filter((x) => x.id !== id);
      this._saveJSON(LOCAL_SANDBOX_KEY, this.localState);
      return;
    }
    await this._rest(`recurring_payments?id=eq.${id}`, { method: 'DELETE' });
  }

  // --- DEBTS ---
  async saveDebt(payload, id = null) {
    if (this.mode === 'local') {
      if (id) {
        const d = this.localState.debts.find((x) => x.id === id);
        if (d) Object.assign(d, payload);
      } else {
        this.localState.debts.push({
          id: ++this.localState.nextId,
          is_active: true,
          ...payload
        });
      }
      this._saveJSON(LOCAL_SANDBOX_KEY, this.localState);
      return;
    }
    if (id) {
      await this._rest(`debts?id=eq.${id}`, { method: 'PATCH', body: payload });
    } else {
      await this._rest('debts', { method: 'POST', body: payload });
    }
  }

  async deleteDebt(id) {
    if (this.mode === 'local') {
      this.localState.debts = this.localState.debts.filter((x) => x.id !== id);
      this._saveJSON(LOCAL_SANDBOX_KEY, this.localState);
      return;
    }
    await this._rest(`debts?id=eq.${id}`, { method: 'DELETE' });
  }

  // --- ANNUAL PAYMENTS ---
  async saveAnnualPayment(payload, id = null) {
    if (this.mode === 'local') {
      if (!this.localState.annualPayments) this.localState.annualPayments = [];
      if (id) {
        const ap = this.localState.annualPayments.find((x) => x.id === id);
        if (ap) Object.assign(ap, payload);
      } else {
        this.localState.annualPayments.push({
          id: ++this.localState.nextId,
          is_active: true,
          ...payload
        });
      }
      this._saveJSON(LOCAL_SANDBOX_KEY, this.localState);
      return;
    }
    if (id) {
      await this._rest(`annual_payments?id=eq.${id}`, { method: 'PATCH', body: payload });
    } else {
      await this._rest('annual_payments', { method: 'POST', body: payload });
    }
  }

  async deleteAnnualPayment(id) {
    if (this.mode === 'local') {
      this.localState.annualPayments = (this.localState.annualPayments || []).filter((x) => x.id !== id);
      this._saveJSON(LOCAL_SANDBOX_KEY, this.localState);
      return;
    }
    await this._rest(`annual_payments?id=eq.${id}`, { method: 'DELETE' });
  }

  // --- LEARNED VOICE WORD RULES ---
  async upsertWordRule(keyword, envelopeKey) {
    const cleanKw = String(keyword || '').trim().toLowerCase();
    if (!cleanKw || !envelopeKey) return;

    if (this.mode === 'local') {
      if (!this.localState.wordRules) this.localState.wordRules = [];
      const existing = this.localState.wordRules.find((r) => r.keyword === cleanKw);
      if (existing) {
        existing.envelope_key = envelopeKey;
        existing.updated_at = new Date().toISOString();
      } else {
        this.localState.wordRules.push({
          id: ++this.localState.nextId,
          keyword: cleanKw,
          envelope_key: envelopeKey,
          updated_at: new Date().toISOString()
        });
      }
      this._saveJSON(LOCAL_SANDBOX_KEY, this.localState);
      return;
    }

    await this._rest('word_envelope_rules?on_conflict=keyword', {
      method: 'POST',
      prefer: 'resolution=merge-duplicates,return=representation',
      body: {
        keyword: cleanKw,
        envelope_key: envelopeKey,
        updated_at: new Date().toISOString()
      }
    });
  }

  async deleteWordRule(id) {
    if (this.mode === 'local') {
      this.localState.wordRules = (this.localState.wordRules || []).filter((x) => x.id !== id);
      this._saveJSON(LOCAL_SANDBOX_KEY, this.localState);
      return;
    }
    await this._rest(`word_envelope_rules?id=eq.${id}`, { method: 'DELETE' });
  }

  // --- SEED DEFAULTS (for initial setup on empty DB) ---
  async seedDefaultsIfEmpty(currentData) {
    if (this.mode === 'local') {
      const { debts, recurringPayments } = buildDefaultFixedAndDebts(this.localState.nextId);
      this.localState.nextId += 50;
      if (!currentData.recurringPayments?.length) {
        this.localState.debts = debts;
        this.localState.recurringPayments = recurringPayments;
      }
      if (!currentData.annualPayments?.length) {
        this.localState.annualPayments = DEFAULT_ANNUAL_PAYMENTS.map((ap, i) => ({
          id: this.localState.nextId + i,
          ...ap
        }));
        this.localState.nextId += 20;
      }
      this._saveJSON(LOCAL_SANDBOX_KEY, this.localState);
      return;
    }

    if (!currentData.annualPayments?.length) {
      await this._rest('annual_payments', {
        method: 'POST',
        body: DEFAULT_ANNUAL_PAYMENTS.map((ap) => ({
          name: ap.name,
          amount_cents: ap.amount_cents,
          due_months: ap.due_months,
          is_active: true
        }))
      });
    }

    if (!currentData.recurringPayments?.length) {
      for (const fp of DEFAULT_FIXED_PAYMENTS) {
        let debtId = null;
        if (fp.linkedDebt) {
          const rows = await this._rest('debts', {
            method: 'POST',
            body: {
              name: fp.name,
              remaining_amount: fromCents(fp.amountCents * 12),
              monthly_payment: fromCents(fp.amountCents),
              interest_rate: 0,
              due_day: fp.due_day,
              is_active: true
            }
          });
          debtId = rows?.[0]?.id || null;
        }
        await this._rest('recurring_payments', {
          method: 'POST',
          body: {
            name: fp.name,
            amount: fromCents(fp.amountCents),
            due_day: fp.due_day,
            rollover_unused: Boolean(fp.rollover_unused),
            interval_months: fp.interval_months || 1,
            start_month: fp.start_month || '2027-01',
            duration_months: fp.duration_months ?? null,
            debt_id: debtId,
            is_active: true
          }
        });
      }
    }
  }
}

export const backend = new DataBackend();
