/**
 * Легкий клієнт Supabase (Auth + PostgREST) без зовнішніх бібліотек
 * + локальний офлайн/тестовий режим із ідентичною бізнес-логікою.
 */

export const SUPABASE_URL = 'https://fasdlumkpacavdnirwxd.supabase.co';
export const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_qGcDMxdSlYEpyl3qbBGuqQ_IlT_YddW';

const SESSION_STORAGE_KEY = 'hf_supabase_session_v1';
const CACHE_STORAGE_KEY = 'hf_cloud_cache_v1';
const LOCAL_SANDBOX_KEY = 'hf_local_sandbox_v1';
const MODE_STORAGE_KEY = 'hf_app_mode_v1'; // 'cloud' | 'local'

const DEFAULT_CATEGORIES = [
  { id: 1, name: 'Продукти', icon: '🛒', kind: 'expense', sort_order: 1, is_active: true, keywords: ['продукти', 'їжа', 'супермаркет', 'магазин', 'лідл', 'lidl', 'mercadona', 'меркадона', 'хліб', 'молоко'] },
  { id: 2, name: 'Житло й комуналка', icon: '🏠', kind: 'expense', sort_order: 2, is_active: true, keywords: ['житло', 'оренда', 'квартира', 'комуналка', 'світло', 'вода', 'газ', 'інтернет'] },
  { id: 3, name: 'Кафе та їжа поза домом', icon: '☕', kind: 'expense', sort_order: 3, is_active: true, keywords: ['кафе', 'ресторан', 'кава', 'обід', 'вечеря', 'піца', 'суші', 'доставка'] },
  { id: 4, name: 'Транспорт', icon: '🚗', kind: 'expense', sort_order: 4, is_active: true, keywords: ['транспорт', 'бензин', 'паливо', 'метро', 'автобус', 'таксі', 'uber', 'bolt', 'парковка'] },
  { id: 5, name: 'Дім і побут', icon: '🏡', kind: 'expense', sort_order: 5, is_active: true, keywords: ['дім', 'побут', 'хімія', 'ікеа', 'ikea', 'ремонт', 'меблі'] },
  { id: 6, name: 'Здоров\'я', icon: '💊', kind: 'expense', sort_order: 6, is_active: true, keywords: ['здоров\'я', 'аптека', 'ліки', 'лікар', 'стоматолог'] },
  { id: 7, name: 'Одяг і речі', icon: '👕', kind: 'expense', sort_order: 7, is_active: true, keywords: ['одяг', 'взуття', 'речі', 'zara', 'куртка'] },
  { id: 8, name: 'Подорожі', icon: '✈️', kind: 'expense', sort_order: 8, is_active: true, keywords: ['подорож', 'подорожі', 'квиток', 'квитки', 'готель', 'літак', 'відпустка'] },
  { id: 9, name: 'Борги й кредити', icon: '🏦', kind: 'expense', sort_order: 9, is_active: true, keywords: ['борг', 'кредит', 'позика', 'розстрочка'] },
  { id: 10, name: 'Інше', icon: '📦', kind: 'expense', sort_order: 10, is_active: true, keywords: ['інше', 'різне', 'подарунок', 'підписка'] },
  { id: 11, name: 'Зарплата', icon: '💼', kind: 'income', sort_order: 1, is_active: true, keywords: ['зарплата', 'зп', 'аванс', 'оклад'] },
  { id: 12, name: 'Додатковий дохід', icon: '💶', kind: 'income', sort_order: 2, is_active: true, keywords: ['дохід', 'підробіток', 'фріланс', 'бонус', 'премія'] },
  { id: 13, name: 'Повернення / Подарунок', icon: '🎁', kind: 'income', sort_order: 3, is_active: true, keywords: ['повернення', 'подарунок', 'кешбек'] }
];

function createInitialLocalState() {
  return {
    nextId: 500,
    currentUserId: 'local-user-1',
    settings: { id: 1, initial_balance: 0, voice_mode: 'keyboard' },
    members: [
      { user_id: 'local-user-1', slot: 1, display_name: 'Вхід 1' },
      { user_id: 'local-user-2', slot: 2, display_name: 'Вхід 2' }
    ],
    categories: JSON.parse(JSON.stringify(DEFAULT_CATEGORIES)),
    recurringPayments: [],
    debts: [],
    goals: [],
    goalAllocations: [],
    transactions: []
  };
}

class DataBackend {
  constructor() {
    this.mode = localStorage.getItem(MODE_STORAGE_KEY) || 'cloud';
    this.session = this._loadJSON(SESSION_STORAGE_KEY, null);
    this.localState = this._loadJSON(LOCAL_SANDBOX_KEY, null) || createInitialLocalState();
  }

  _loadJSON(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  _saveJSON(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // ignore quota errors
    }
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
    localStorage.setItem(MODE_STORAGE_KEY, 'local');
    if (!this.localState) this.localState = createInitialLocalState();
    this.localState.currentUserId = userSlot === 2 ? 'local-user-2' : 'local-user-1';
    this._saveJSON(LOCAL_SANDBOX_KEY, this.localState);
  }

  /**
   * Завантажує точний тестовий сценарій із ТЗ у локальний пісочниці-режим для миттєвої перевірки.
   */
  loadSpecTestScenario(includeTicketStep = false) {
    this.enterLocalMode(1);
    const today = new Date().toISOString().slice(0, 10);
    const currentMonth = today.slice(0, 7);
    const targetGoalDate = `${Number(today.slice(0, 4)) + 1}-${today.slice(5, 7)}-01`;

    const st = createInitialLocalState();
    st.settings.initial_balance = 0;

    // Доходи 1500 + 1000
    st.transactions.push(
      {
        id: 101,
        kind: 'income',
        amount: 1500,
        category_id: 11,
        who_user_id: 'local-user-1',
        entry_date: today,
        note: 'Дохід 1',
        paid_from_goal_id: null,
        goal_covered_amount: 0,
        recurring_payment_id: null,
        debt_id: null,
        billing_month: null,
        created_at: new Date().toISOString()
      },
      {
        id: 102,
        kind: 'income',
        amount: 1000,
        category_id: 11,
        who_user_id: 'local-user-2',
        entry_date: today,
        note: 'Дохід 2',
        paid_from_goal_id: null,
        goal_covered_amount: 0,
        recurring_payment_id: null,
        debt_id: null,
        billing_month: null,
        created_at: new Date().toISOString()
      }
    );

    // Витрати 1200 (розбиті на 3 категорії для Топ-5: 600 + 400 + 200 = 1200)
    st.transactions.push(
      {
        id: 103,
        kind: 'expense',
        amount: 600,
        category_id: 1,
        who_user_id: 'local-user-1',
        entry_date: today,
        note: 'Продукти за місяць',
        paid_from_goal_id: null,
        goal_covered_amount: 0,
        recurring_payment_id: null,
        debt_id: null,
        billing_month: null,
        created_at: new Date().toISOString()
      },
      {
        id: 104,
        kind: 'expense',
        amount: 400,
        category_id: 2,
        who_user_id: 'local-user-1',
        entry_date: today,
        note: 'Оренда',
        paid_from_goal_id: null,
        goal_covered_amount: 0,
        recurring_payment_id: null,
        debt_id: null,
        billing_month: null,
        created_at: new Date().toISOString()
      },
      {
        id: 105,
        kind: 'expense',
        amount: 200,
        category_id: 4,
        who_user_id: 'local-user-2',
        entry_date: today,
        note: 'Транспорт',
        paid_from_goal_id: null,
        goal_covered_amount: 0,
        recurring_payment_id: null,
        debt_id: null,
        billing_month: null,
        created_at: new Date().toISOString()
      }
    );

    // Борг 2000, сплачено 200 -> залишок 1800
    st.debts.push({
      id: 201,
      name: 'Кредит',
      remaining_amount: 1800,
      monthly_payment: 200,
      interest_rate: 8,
      due_day: 15,
      end_date: targetGoalDate,
      category_id: 9,
      is_active: true
    });
    st.transactions.push({
      id: 106,
      kind: 'expense',
      amount: 200,
      category_id: 9,
      who_user_id: 'local-user-1',
      entry_date: today,
      note: 'Платіж за боргом: Кредит',
      paid_from_goal_id: null,
      goal_covered_amount: 0,
      recurring_payment_id: null,
      debt_id: 201,
      billing_month: currentMonth,
      created_at: new Date().toISOString()
    });

    // На подорож відкладено 300
    st.goals.push({
      id: 301,
      name: 'Подорож',
      icon: '✈️',
      target_amount: 1500,
      target_date: targetGoalDate,
      is_archived: false
    });
    st.goalAllocations.push({
      id: 401,
      goal_id: 301,
      amount: 300,
      who_user_id: 'local-user-1',
      entry_date: today,
      note: 'Відкладено на подорож',
      created_at: new Date().toISOString()
    });

    // Ще не сплачено цього місяця: 100
    st.recurringPayments.push({
      id: 501,
      name: 'Комуналка',
      amount: 100,
      due_day: 28,
      category_id: 2,
      is_active: true
    });

    // Опціонально Крок 2: квиток 150 із цілі «Подорож»
    if (includeTicketStep) {
      st.transactions.push({
        id: 107,
        kind: 'expense',
        amount: 150,
        category_id: 8,
        who_user_id: 'local-user-2',
        entry_date: today,
        note: 'Квиток',
        paid_from_goal_id: 301,
        goal_covered_amount: 150,
        recurring_payment_id: null,
        debt_id: null,
        billing_month: null,
        created_at: new Date().toISOString()
      });
    }

    st.nextId = 700;
    this.localState = st;
    this._saveJSON(LOCAL_SANDBOX_KEY, this.localState);
  }

  async signIn(email, password) {
    const res = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
      method: 'POST',
      headers: {
        'apikey': SUPABASE_PUBLISHABLE_KEY,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ email: email.trim(), password })
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.msg || data.error_description || data.message || 'Невірний логін або пароль');
    }

    this.mode = 'cloud';
    localStorage.setItem(MODE_STORAGE_KEY, 'cloud');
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
        'apikey': SUPABASE_PUBLISHABLE_KEY,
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
    localStorage.removeItem(SESSION_STORAGE_KEY);
    if (this.mode === 'local') {
      this.mode = 'cloud';
      localStorage.setItem(MODE_STORAGE_KEY, 'cloud');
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
      'apikey': SUPABASE_PUBLISHABLE_KEY,
      'Authorization': `Bearer ${this.session?.access_token || ''}`,
      'Content-Type': 'application/json',
      ...extra
    };
  }

  async _rest(path, { method = 'GET', body = null, prefer = 'return=representation' } = {}, retried = false) {
    await this._ensureFreshToken();
    const headers = this._headers(method !== 'GET' ? { 'Prefer': prefer } : {});
    const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
      method,
      headers,
      body: body != null ? JSON.stringify(body) : undefined
    });

    if (res.status === 401 && !retried && this.session?.refresh_token) {
      await this.refreshSession();
      return this._rest(path, { method, body, prefer }, true);
    }

    if (res.status === 204) return null;
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      const msg = data?.message || data?.details || `Помилка сервера (${res.status})`;
      throw new Error(msg);
    }
    return data;
  }

  getCachedSnapshot() {
    if (this.mode === 'local') {
      return this._cloneLocalSnapshot();
    }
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
      goals: s.goals,
      goalAllocations: s.goalAllocations,
      transactions: s.transactions
    }));
  }

  async fetchAllData() {
    if (this.mode === 'local') {
      return this._cloneLocalSnapshot();
    }

    const [
      settingsArr,
      members,
      categories,
      recurringPayments,
      debts,
      goals,
      goalAllocations,
      transactions
    ] = await Promise.all([
      this._rest('household_settings?select=*&limit=1'),
      this._rest('household_members?select=*&order=slot.asc'),
      this._rest('categories?select=*&order=kind.asc,sort_order.asc,id.asc'),
      this._rest('recurring_payments?select=*&order=due_day.asc,id.asc'),
      this._rest('debts?select=*&order=id.asc'),
      this._rest('goals?select=*&order=id.asc'),
      this._rest('goal_allocations?select=*&order=entry_date.desc,id.desc'),
      this._rest('transactions?select=*&order=entry_date.desc,id.desc')
    ]);

    const snapshot = {
      settings: settingsArr?.[0] || { id: 1, initial_balance: 0, voice_mode: 'keyboard' },
      members: members || [],
      categories: categories || [],
      recurringPayments: recurringPayments || [],
      debts: debts || [],
      goals: goals || [],
      goalAllocations: goalAllocations || [],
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

  async updateMemberName(userId, displayName) {
    const clean = displayName.trim();
    if (!clean) throw new Error('Введіть ім\'я');
    if (this.mode === 'local') {
      const m = this.localState.members.find((x) => x.user_id === userId);
      if (m) m.display_name = clean;
      this._saveJSON(LOCAL_SANDBOX_KEY, this.localState);
      return m;
    }
    const rows = await this._rest(`household_members?user_id=eq.${encodeURIComponent(userId)}`, {
      method: 'PATCH',
      body: { display_name: clean }
    });
    return rows?.[0];
  }

  // --- TRANSACTIONS ---
  _computeLocalGoalAvailable(goalId, excludeTxId = null) {
    const alloc = this.localState.goalAllocations
      .filter((g) => g.goal_id === goalId)
      .reduce((s, g) => s + Number(g.amount || 0), 0);
    const spent = this.localState.transactions
      .filter((t) => t.kind === 'expense' && t.paid_from_goal_id === goalId && t.id !== excludeTxId)
      .reduce((s, t) => s + Number(t.goal_covered_amount ?? t.amount ?? 0), 0);
    return Math.max(0, Math.round((alloc - spent) * 100) / 100);
  }

  async createTransaction(payload) {
    if (this.mode === 'local') {
      const id = ++this.localState.nextId;
      const amt = Math.round(Number(payload.amount) * 100) / 100;
      let paidFromGoalId = payload.kind === 'expense' ? (payload.paid_from_goal_id || null) : null;
      let goalCovered = 0;
      if (paidFromGoalId) {
        const avail = this._computeLocalGoalAvailable(paidFromGoalId);
        goalCovered = Math.min(amt, avail);
      }
      const tx = {
        id,
        kind: payload.kind,
        amount: amt,
        category_id: payload.category_id || null,
        who_user_id: payload.who_user_id || this.localState.currentUserId,
        entry_date: payload.entry_date,
        note: payload.note || '',
        paid_from_goal_id: paidFromGoalId,
        goal_covered_amount: goalCovered,
        recurring_payment_id: payload.recurring_payment_id || null,
        debt_id: payload.debt_id || null,
        billing_month: payload.billing_month || null,
        created_at: new Date().toISOString()
      };
      this.localState.transactions.unshift(tx);
      if (tx.kind === 'expense' && tx.debt_id) {
        const debt = this.localState.debts.find((d) => d.id === tx.debt_id);
        if (debt) debt.remaining_amount = Math.max(0, Math.round((debt.remaining_amount - amt) * 100) / 100);
      }
      this._saveJSON(LOCAL_SANDBOX_KEY, this.localState);
      return tx;
    }

    const rows = await this._rest('transactions', {
      method: 'POST',
      body: {
        kind: payload.kind,
        amount: payload.amount,
        category_id: payload.category_id || null,
        who_user_id: payload.who_user_id || null,
        entry_date: payload.entry_date,
        note: payload.note || '',
        paid_from_goal_id: payload.kind === 'expense' ? (payload.paid_from_goal_id || null) : null,
        recurring_payment_id: payload.recurring_payment_id || null,
        debt_id: payload.debt_id || null,
        billing_month: payload.billing_month || null
      }
    });
    return rows?.[0];
  }

  async updateTransaction(id, payload) {
    if (this.mode === 'local') {
      const idx = this.localState.transactions.findIndex((t) => t.id === id);
      if (idx === -1) throw new Error('Запис не знайдено');
      const oldTx = this.localState.transactions[idx];

      if (oldTx.kind === 'expense' && oldTx.debt_id) {
        const oldDebt = this.localState.debts.find((d) => d.id === oldTx.debt_id);
        if (oldDebt) oldDebt.remaining_amount = Math.round((oldDebt.remaining_amount + Number(oldTx.amount)) * 100) / 100;
      }

      const amt = Math.round(Number(payload.amount) * 100) / 100;
      const paidFromGoalId = payload.kind === 'expense' ? (payload.paid_from_goal_id || null) : null;
      let goalCovered = 0;
      if (paidFromGoalId) {
        const avail = this._computeLocalGoalAvailable(paidFromGoalId, id);
        goalCovered = Math.min(amt, avail);
      }

      const updated = {
        ...oldTx,
        kind: payload.kind,
        amount: amt,
        category_id: payload.category_id || null,
        who_user_id: payload.who_user_id || oldTx.who_user_id,
        entry_date: payload.entry_date,
        note: payload.note ?? oldTx.note,
        paid_from_goal_id: paidFromGoalId,
        goal_covered_amount: goalCovered,
        debt_id: payload.kind === 'expense' ? (payload.debt_id !== undefined ? payload.debt_id : oldTx.debt_id) : null,
        recurring_payment_id: payload.kind === 'expense' ? (payload.recurring_payment_id !== undefined ? payload.recurring_payment_id : oldTx.recurring_payment_id) : null
      };

      this.localState.transactions[idx] = updated;
      if (updated.kind === 'expense' && updated.debt_id) {
        const newDebt = this.localState.debts.find((d) => d.id === updated.debt_id);
        if (newDebt) newDebt.remaining_amount = Math.max(0, Math.round((newDebt.remaining_amount - amt) * 100) / 100);
      }
      this._saveJSON(LOCAL_SANDBOX_KEY, this.localState);
      return updated;
    }

    const rows = await this._rest(`transactions?id=eq.${id}`, {
      method: 'PATCH',
      body: {
        kind: payload.kind,
        amount: payload.amount,
        category_id: payload.category_id || null,
        who_user_id: payload.who_user_id || null,
        entry_date: payload.entry_date,
        note: payload.note || '',
        paid_from_goal_id: payload.kind === 'expense' ? (payload.paid_from_goal_id || null) : null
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
          if (debt) debt.remaining_amount = Math.round((debt.remaining_amount + Number(oldTx.amount)) * 100) / 100;
        }
        this.localState.transactions.splice(idx, 1);
        this._saveJSON(LOCAL_SANDBOX_KEY, this.localState);
      }
      return;
    }
    await this._rest(`transactions?id=eq.${id}`, { method: 'DELETE' });
  }

  // --- RECURRING PAYMENTS ---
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

  // --- GOALS & ALLOCATIONS ---
  async saveGoal(payload, id = null) {
    if (this.mode === 'local') {
      if (id) {
        const g = this.localState.goals.find((x) => x.id === id);
        if (g) Object.assign(g, payload);
      } else {
        this.localState.goals.push({
          id: ++this.localState.nextId,
          is_archived: false,
          ...payload
        });
      }
      this._saveJSON(LOCAL_SANDBOX_KEY, this.localState);
      return;
    }
    if (id) {
      await this._rest(`goals?id=eq.${id}`, { method: 'PATCH', body: payload });
    } else {
      await this._rest('goals', { method: 'POST', body: payload });
    }
  }

  async deleteGoal(id) {
    if (this.mode === 'local') {
      this.localState.goals = this.localState.goals.filter((x) => x.id !== id);
      this.localState.goalAllocations = this.localState.goalAllocations.filter((x) => x.goal_id !== id);
      this._saveJSON(LOCAL_SANDBOX_KEY, this.localState);
      return;
    }
    await this._rest(`goals?id=eq.${id}`, { method: 'DELETE' });
  }

  async createGoalAllocation(payload) {
    if (this.mode === 'local') {
      this.localState.goalAllocations.unshift({
        id: ++this.localState.nextId,
        goal_id: payload.goal_id,
        amount: Number(payload.amount),
        who_user_id: payload.who_user_id || this.localState.currentUserId,
        entry_date: payload.entry_date,
        note: payload.note || '',
        created_at: new Date().toISOString()
      });
      this._saveJSON(LOCAL_SANDBOX_KEY, this.localState);
      return;
    }
    await this._rest('goal_allocations', { method: 'POST', body: payload });
  }

  async updateGoalAllocation(id, payload) {
    if (this.mode === 'local') {
      const ga = this.localState.goalAllocations.find((x) => x.id === id);
      if (ga) Object.assign(ga, payload);
      this._saveJSON(LOCAL_SANDBOX_KEY, this.localState);
      return;
    }
    await this._rest(`goal_allocations?id=eq.${id}`, { method: 'PATCH', body: payload });
  }

  async deleteGoalAllocation(id) {
    if (this.mode === 'local') {
      this.localState.goalAllocations = this.localState.goalAllocations.filter((x) => x.id !== id);
      this._saveJSON(LOCAL_SANDBOX_KEY, this.localState);
      return;
    }
    await this._rest(`goal_allocations?id=eq.${id}`, { method: 'DELETE' });
  }

  // --- CATEGORIES (MAX 10 EXPENSE) ---
  async saveCategory(payload, id = null) {
    if (this.mode === 'local') {
      if (!id && payload.kind === 'expense') {
        const count = this.localState.categories.filter((c) => c.kind === 'expense' && c.is_active !== false).length;
        if (count >= 10) throw new Error('Максимум 10 активних категорій витрат');
      }
      if (id) {
        const c = this.localState.categories.find((x) => x.id === id);
        if (c) Object.assign(c, payload);
      } else {
        this.localState.categories.push({
          id: ++this.localState.nextId,
          is_active: true,
          sort_order: 10,
          ...payload
        });
      }
      this._saveJSON(LOCAL_SANDBOX_KEY, this.localState);
      return;
    }
    if (id) {
      await this._rest(`categories?id=eq.${id}`, { method: 'PATCH', body: payload });
    } else {
      await this._rest('categories', { method: 'POST', body: payload });
    }
  }

  async deleteCategory(id) {
    if (this.mode === 'local') {
      this.localState.categories = this.localState.categories.filter((x) => x.id !== id);
      this._saveJSON(LOCAL_SANDBOX_KEY, this.localState);
      return;
    }
    await this._rest(`categories?id=eq.${id}`, { method: 'DELETE' });
  }
}

export const backend = new DataBackend();
