import {
  computeFinancialState,
  formatEuro,
  formatMonthTitle,
  formatShortMonthGenitive,
  generateCSV,
  getMonthKey,
  round2,
  shiftMonth
} from './accounting.js';
import { parseVoiceInput } from './parser.js';
import { backend } from './supabaseClient.js';

// --- Глобальний UI-стан ---
const ui = {
  activeTab: 'home',
  selectedMonth: new Date().toISOString().slice(0, 7),
  historyFilter: 'all', // 'all' | 'expense' | 'income' | 'goal'
  historyWho: 'all',
  historyQuery: '',
  theme: localStorage.getItem('hf_theme') || 'light',
  data: {
    settings: { id: 1, initial_balance: 0, voice_mode: 'keyboard' },
    members: [],
    categories: [],
    recurringPayments: [],
    debts: [],
    goals: [],
    goalAllocations: [],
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
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function shiftDays(iso, delta) {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, m - 1, d + delta);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

function formatHumanDate(iso) {
  const t = todayISO();
  const yest = shiftDays(t, -1);
  const [, m, d] = (iso || '').split('-').map(Number);
  const months = ['січ.', 'лют.', 'бер.', 'квіт.', 'трав.', 'черв.', 'лип.', 'серп.', 'вер.', 'жовт.', 'лист.', 'груд.'];
  const base = `${d} ${months[(m || 1) - 1]}`;
  if (iso === t) return `Сьогодні, ${base}`;
  if (iso === yest) return `Вчора, ${base}`;
  return base;
}

function parseAmountInput(raw) {
  const cleaned = String(raw ?? '').replace(/\s+/g, '').replace(',', '.');
  const num = Number(cleaned);
  return Number.isFinite(num) ? round2(num) : NaN;
}

function applyTheme(theme) {
  ui.theme = theme;
  localStorage.setItem('hf_theme', theme);
  document.documentElement.setAttribute('data-theme', theme === 'dark' ? 'dark' : 'light');
}

function showToast(msg) {
  const root = document.getElementById('toast-root');
  if (!root) return;
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = msg;
  root.appendChild(el);
  setTimeout(() => el.remove(), 2600);
}

function getEffectiveVoiceMode() {
  const localPref = localStorage.getItem('hf_voice_mode_pref');
  return localPref || ui.data.settings?.voice_mode || 'keyboard';
}

function getCurrentMember() {
  const user = backend.getCurrentUser();
  if (!user) return ui.data.members[0] || null;
  return ui.data.members.find((m) => m.user_id === user.id) || ui.data.members[0] || null;
}

// --- ІНІЦІАЛІЗАЦІЯ ТА ЗАВАНТАЖЕННЯ ---
async function boot() {
  applyTheme(ui.theme);

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }

  bindGlobalEvents();

  if (!backend.isAuthenticated()) {
    showAuthScreen();
    return;
  }

  showAppShell();
  const cached = backend.getCachedSnapshot();
  if (cached) {
    ui.data = cached;
    renderAll();
  }
  await syncData({ silent: Boolean(cached) });
}

function showAuthScreen() {
  document.getElementById('auth-screen').classList.remove('hidden');
  document.getElementById('app-shell').classList.add('hidden');
}

function showAppShell() {
  document.getElementById('auth-screen').classList.add('hidden');
  document.getElementById('app-shell').classList.remove('hidden');
}

async function syncData({ silent = false } = {}) {
  try {
    const fresh = await backend.fetchAllData();
    ui.data = fresh;
    renderAll();
    if (!silent) showToast('Дані синхронізовано');
  } catch (err) {
    if (!backend.isAuthenticated()) {
      showAuthScreen();
      return;
    }
    showToast(err.message || 'Помилка оновлення');
  }
}

// --- ГОЛОВНИЙ РЕНДЕР ---
function renderAll() {
  const fin = computeFinancialState(ui.data, ui.selectedMonth, todayISO());
  const me = getCurrentMember();

  document.getElementById('month-label').textContent = formatMonthTitle(ui.selectedMonth);
  document.getElementById('current-user-pill').textContent = me ? me.display_name : 'Сім\'я';
  document.getElementById('desktop-mode-label').textContent =
    backend.mode === 'local' ? 'Локальний тест-режим' : 'Спільні хмарні дані (2 входи)';

  document.querySelectorAll('[data-tab]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tab === ui.activeTab);
  });

  const main = document.getElementById('main-view');
  if (ui.activeTab === 'home') main.innerHTML = renderHomeTab(fin);
  else if (ui.activeTab === 'history') main.innerHTML = renderHistoryTab(fin);
  else if (ui.activeTab === 'obligations') main.innerHTML = renderObligationsTab(fin);
  else if (ui.activeTab === 'goals') main.innerHTML = renderGoalsTab(fin);
  else if (ui.activeTab === 'settings') main.innerHTML = renderSettingsTab(fin);
}

// --- 1. ГОЛОВНИЙ ЕКРАН (ТОЧНО ЗА МАКЕТОМ) ---
function renderHomeTab(fin) {
  const prevShort = formatShortMonthGenitive(fin.prevMonth);
  const viewShort = formatShortMonthGenitive(fin.viewMonth);

  const incDiffText = fin.prevMonthIncome === 0 && fin.monthIncome === 0
    ? `0 € у ${prevShort}`
    : `${fin.incomeDiffPrev >= 0 ? '+' : ''}${formatEuro(fin.incomeDiffPrev)} до ${prevShort}`;

  let expSubParts = [];
  if (fin.prevMonthExpense > 0 || fin.monthExpense > 0) {
    expSubParts.push(`${fin.expenseDiffPrev >= 0 ? '+' : ''}${formatEuro(fin.expenseDiffPrev)} до ${prevShort}`);
  }
  if (fin.monthDebtExpense > 0) expSubParts.push(`борги ${formatEuro(fin.monthDebtExpense)}`);
  if (fin.monthGoalExpense > 0) expSubParts.push(`із цілей ${formatEuro(fin.monthGoalExpense)}`);

  const localBanner = backend.mode === 'local'
    ? `<div class="card" style="padding:12px 14px;background:var(--primary-soft);border-color:var(--primary);">
        <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;">
          <div style="font-size:13px;font-weight:600;">🧪 Локальний тестовий режим (дані лише на цьому пристрої)</div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            <button type="button" class="btn btn-sm" data-action="load-spec-step1">ТЕСТ Крок 1 (700 €)</button>
            <button type="button" class="btn btn-sm" data-action="load-spec-step2">ТЕСТ Крок 2 (Квиток −150 €)</button>
            <button type="button" class="btn btn-sm" data-action="logout">Вийти в Хмару</button>
          </div>
        </div>
      </div>`
    : '';

  const remindersHTML = fin.reminders.length > 0
    ? `<div class="list-stack">
        ${fin.reminders.map((r) => `
          <div class="reminder-card ${r.isUrgent ? 'urgent' : ''}">
            <div style="min-width:0;">
              <div style="font-weight:700;font-size:14px;" class="tabular">
                🔔 ${esc(r.name)} · ${formatEuro(r.amount)}
              </div>
              <div style="font-size:12px;color:var(--muted);">
                ${r.kind === 'debt' ? 'Платіж за боргом' : 'Обов\'язковий платіж'} · ${r.dueDay}-ге число місяця
              </div>
            </div>
            <button
              type="button"
              class="btn btn-primary btn-sm"
              data-action="mark-paid-modal"
              data-kind="${r.kind}"
              data-id="${r.id}"
            >Сплачено</button>
          </div>
        `).join('')}
      </div>`
    : '';

  const top5HTML = fin.top5Categories.length > 0
    ? `<div class="list-stack" style="gap:10px;">
        ${fin.top5Categories.map((c) => `
          <div>
            <div style="display:flex;justify-content:space-between;font-size:13px;margin-bottom:4px;" class="tabular">
              <span style="font-weight:600;">${esc(c.icon)} ${esc(c.name)}</span>
              <span style="font-weight:700;">${formatEuro(c.amount)}</span>
            </div>
            <div class="bar-track">
              <div class="bar-fill" style="width:${c.barPct}%;"></div>
            </div>
          </div>
        `).join('')}
      </div>`
    : `<div style="font-size:13px;color:var(--muted);">У цьому місяці ще немає витрат. Натисніть «+», щоб додати запис за 5 секунд.</div>`;

  const goalsHTML = fin.goalsComputed.length > 0
    ? `<div class="list-stack" style="gap:12px;">
        ${fin.goalsComputed.map((g) => `
          <div style="padding:10px 12px;border-radius:13px;background:var(--surface-2);">
            <div style="display:flex;justify-content:space-between;align-items:center;font-size:14px;margin-bottom:6px;" class="tabular">
              <span style="font-weight:700;">${esc(g.icon)} ${esc(g.name)}</span>
              <span style="font-weight:700;">${formatEuro(g.savedAmount)} / ${formatEuro(g.targetAmount)}</span>
            </div>
            <div class="bar-track" style="background:var(--surface);">
              <div class="bar-fill" style="width:${g.progressPct}%;"></div>
            </div>
            <div style="display:flex;justify-content:space-between;align-items:center;margin-top:6px;font-size:12px;color:var(--muted);">
              <span>
                ${g.remainingToSave <= 0
                  ? '✓ Ціль зібрано!'
                  : g.monthlyNeeded > 0
                    ? `Відкладати: <b style="color:var(--text);">${formatEuro(g.monthlyNeeded)}/міс</b>`
                    : `Залишилось: ${formatEuro(g.remainingToSave)}`}
              </span>
              <button type="button" class="mini-btn" style="height:28px;" data-action="quick-goal-alloc" data-goal-id="${g.id}">+ Відкласти</button>
            </div>
          </div>
        `).join('')}
      </div>`
    : `<div style="font-size:13px;color:var(--muted);">Цілей ще немає (подушка, подорож, покупка).</div>`;

  const debtsHTML = fin.debtsComputed.length > 0
    ? `<div class="list-stack" style="gap:10px;">
        ${fin.debtsComputed.map((d) => `
          <div style="padding:10px 12px;border-radius:13px;background:var(--surface-2);display:flex;justify-content:space-between;align-items:center;gap:8px;">
            <div style="min-width:0;">
              <div style="font-weight:700;font-size:14px;">🏦 ${esc(d.name)}</div>
              <div style="font-size:12px;color:var(--muted);" class="tabular">
                Залишок: <b style="color:var(--text);">${formatEuro(d.remaining_amount)}</b> · ${formatEuro(d.monthly_payment)}/міс${d.interest_rate ? ` · ${d.interest_rate}%` : ''}
              </div>
            </div>
            <div>
              ${d.paidCurrent
                ? `<span style="font-size:12px;font-weight:700;color:var(--green);">✓ Сплачено</span>`
                : d.remaining_amount > 0
                  ? `<button type="button" class="btn btn-sm btn-primary" data-action="mark-paid-modal" data-kind="debt" data-id="${d.id}">Сплачено</button>`
                  : `<span style="font-size:12px;color:var(--green);">Закрито</span>`}
            </div>
          </div>
        `).join('')}
      </div>`
    : `<div style="font-size:13px;color:var(--muted);">Активних боргів немає.</div>`;

  return `
    ${localBanner}

    <!-- ГОЛОВНА ЦИФРА: МОЖНА ВИТРАТИТИ -->
    <section class="card hero-card">
      <div class="hero-eyebrow">Можна витратити</div>
      <div class="hero-number tabular ${fin.availableToSpend < 0 ? 'negative' : ''}">
        ${formatEuro(fin.availableToSpend)}
      </div>
      <div class="hero-formula tabular">
        <div>
          <div class="formula-label">На рахунку</div>
          <div class="formula-val">${formatEuro(fin.accountBalance)}</div>
        </div>
        <div>
          <div class="formula-label">У цілях</div>
          <div class="formula-val">${fin.totalGoalsSaved > 0 ? '−' + formatEuro(fin.totalGoalsSaved) : '0 €'}</div>
        </div>
        <div>
          <div class="formula-label">Ще сплатити</div>
          <div class="formula-val">${fin.totalUnpaidThisMonth > 0 ? '−' + formatEuro(fin.totalUnpaidThisMonth) : '0 €'}</div>
        </div>
      </div>
    </section>

    ${remindersHTML}

    <!-- ПРИЙШЛО / ПІШЛО ЗА МІСЯЦЬ -->
    <section class="two-col">
      <div class="card" style="padding:14px;">
        <div class="stat-label">Прийшло за ${viewShort}</div>
        <div class="stat-val tabular" style="color:var(--green);">${formatEuro(fin.monthIncome, { showPlus: true })}</div>
        <div class="stat-sub tabular">${esc(incDiffText)}</div>
      </div>
      <div class="card" style="padding:14px;">
        <div class="stat-label">Пішло за ${viewShort}</div>
        <div class="stat-val tabular">${fin.monthExpense > 0 ? '−' + formatEuro(fin.monthExpense) : '0 €'}</div>
        <div class="stat-sub tabular">${esc(expSubParts.join(' · ') || `0 € у ${prevShort}`)}</div>
      </div>
    </section>

    <!-- ТОП-5 КАТЕГОРІЙ ВИТРАТ -->
    <section class="card">
      <div class="section-head">
        <h2 class="section-title">Топ-5 категорій витрат</h2>
        <button type="button" class="mini-btn" style="height:28px;" data-tab="history">Усі записи →</button>
      </div>
      ${top5HTML}
    </section>

    <!-- ПРОГРЕС ЦІЛЕЙ -->
    <section class="card">
      <div class="section-head">
        <h2 class="section-title">Цілі · відкладено ${formatEuro(fin.totalGoalsSaved)}</h2>
        <button type="button" class="mini-btn" style="height:28px;" data-tab="goals">Керувати →</button>
      </div>
      ${goalsHTML}
    </section>

    <!-- ЗАЛИШОК БОРГІВ -->
    <section class="card">
      <div class="section-head">
        <h2 class="section-title">Борги · залишок ${formatEuro(fin.totalDebtRemaining)}</h2>
        <button type="button" class="mini-btn" style="height:28px;" data-tab="obligations">Керувати →</button>
      </div>
      ${debtsHTML}
    </section>
  `;
}

// --- 2. ІСТОРІЯ ЗАПИСІВ (ЗМІНА ТА ВИДАЛЕННЯ В 1 ДОТИК) ---
function renderHistoryTab() {
  const catMap = new Map(ui.data.categories.map((c) => [c.id, c]));
  const memMap = new Map(ui.data.members.map((m) => [m.user_id, m.display_name]));
  const goalMap = new Map(ui.data.goals.map((g) => [g.id, g]));

  const combined = [];

  for (const tx of ui.data.transactions) {
    if (getMonthKey(tx.entry_date) !== ui.selectedMonth) continue;
    if (ui.historyFilter === 'expense' && tx.kind !== 'expense') continue;
    if (ui.historyFilter === 'income' && tx.kind !== 'income') continue;
    if (ui.historyFilter === 'goal') continue;
    if (ui.historyWho !== 'all' && tx.who_user_id !== ui.historyWho) continue;

    const cat = catMap.get(tx.category_id);
    const title = tx.note ? tx.note : (cat ? cat.name : (tx.kind === 'income' ? 'Дохід' : 'Витрата'));
    const subParts = [cat ? cat.name : 'Інше'];
    const whoName = memMap.get(tx.who_user_id);
    if (whoName) subParts.push(whoName);
    if (tx.paid_from_goal_id) {
      const g = goalMap.get(tx.paid_from_goal_id);
      subParts.push(`із цілі: ${g ? g.name : 'Ціль'}`);
    } else if (tx.debt_id) {
      subParts.push('платіж за боргом');
    } else if (tx.recurring_payment_id) {
      subParts.push('обов\'язковий платіж');
    }

    if (ui.historyQuery) {
      const q = ui.historyQuery.toLowerCase();
      if (!title.toLowerCase().includes(q) && !subParts.join(' ').toLowerCase().includes(q)) continue;
    }

    combined.push({
      itemType: 'tx',
      id: tx.id,
      date: tx.entry_date,
      created: tx.created_at || '',
      icon: cat ? cat.icon : (tx.kind === 'income' ? '💶' : '📦'),
      title,
      meta: subParts.join(' · '),
      amountText: tx.kind === 'income' ? `+${formatEuro(tx.amount)}` : `−${formatEuro(tx.amount)}`,
      amountColor: tx.kind === 'income' ? 'var(--green)' : 'var(--text)'
    });
  }

  for (const ga of ui.data.goalAllocations) {
    if (getMonthKey(ga.entry_date) !== ui.selectedMonth) continue;
    if (ui.historyFilter === 'expense' || ui.historyFilter === 'income') continue;
    if (ui.historyWho !== 'all' && ga.who_user_id !== ui.historyWho) continue;

    const g = goalMap.get(ga.goal_id);
    const amt = Number(ga.amount || 0);
    const title = ga.note || (amt >= 0 ? `Відкладено: ${g ? g.name : 'Ціль'}` : `Повернено з цілі: ${g ? g.name : 'Ціль'}`);
    const whoName = memMap.get(ga.who_user_id);
    const meta = [`Ціль: ${g ? g.name : ''}`, whoName, 'лишається на рахунку'].filter(Boolean).join(' · ');

    if (ui.historyQuery) {
      const q = ui.historyQuery.toLowerCase();
      if (!title.toLowerCase().includes(q) && !meta.toLowerCase().includes(q)) continue;
    }

    combined.push({
      itemType: 'goal_alloc',
      id: ga.id,
      date: ga.entry_date,
      created: ga.created_at || '',
      icon: g ? g.icon : '🎯',
      title,
      meta,
      amountText: `${amt >= 0 ? '→ ' : '← '}${formatEuro(Math.abs(amt))}`,
      amountColor: 'var(--primary)'
    });
  }

  combined.sort((a, b) => (b.date + b.created).localeCompare(a.date + a.created));

  // Групування за датою
  const groups = [];
  for (const item of combined) {
    let grp = groups[groups.length - 1];
    if (!grp || grp.date !== item.date) {
      grp = { date: item.date, items: [] };
      groups.push(grp);
    }
    grp.items.push(item);
  }

  return `
    <section class="card" style="padding:14px;">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
        <h2 class="section-title">Історія за ${esc(formatMonthTitle(ui.selectedMonth))}</h2>
        <button type="button" class="btn btn-sm btn-primary" data-action="open-entry">+ Додати</button>
      </div>

      <input
        id="history-search-input"
        class="input"
        type="search"
        placeholder="Пошук за назвою або категорією..."
        value="${esc(ui.historyQuery)}"
        style="margin-bottom:10px;"
      />

      <div class="pill-row" style="margin-bottom:8px;">
        <button type="button" class="pill ${ui.historyFilter === 'all' ? 'active' : ''}" data-action="filter-kind" data-val="all">Усі</button>
        <button type="button" class="pill ${ui.historyFilter === 'expense' ? 'active' : ''}" data-action="filter-kind" data-val="expense">Витрати</button>
        <button type="button" class="pill ${ui.historyFilter === 'income' ? 'active' : ''}" data-action="filter-kind" data-val="income">Доходи</button>
        <button type="button" class="pill ${ui.historyFilter === 'goal' ? 'active' : ''}" data-action="filter-kind" data-val="goal">Цілі</button>
      </div>

      <div class="pill-row">
        <button type="button" class="pill ${ui.historyWho === 'all' ? 'active' : ''}" data-action="filter-who" data-val="all">Обоє</button>
        ${ui.data.members.map((m) => `
          <button type="button" class="pill ${ui.historyWho === m.user_id ? 'active' : ''}" data-action="filter-who" data-val="${esc(m.user_id)}">
            ${esc(m.display_name)}
          </button>
        `).join('')}
      </div>
    </section>

    ${groups.length === 0
      ? `<div class="card" style="text-align:center;color:var(--muted);font-size:14px;">Записів за цим фільтром немає. Торкніться «+», щоб створити перший запис.</div>`
      : groups.map((g) => `
          <section class="card" style="padding:14px;">
            <div style="font-size:12px;font-weight:700;color:var(--muted);margin-bottom:8px;">${esc(formatHumanDate(g.date))}</div>
            <div class="list-stack">
              ${g.items.map((it) => `
                <div class="tx-row" data-action="${it.itemType === 'tx' ? 'edit-tx' : 'edit-goal-alloc'}" data-id="${it.id}">
                  <div class="tx-icon">${esc(it.icon)}</div>
                  <div class="tx-info">
                    <div class="tx-title">${esc(it.title)}</div>
                    <div class="tx-meta">${esc(it.meta)}</div>
                  </div>
                  <div class="tx-amount tabular" style="color:${it.amountColor};">${esc(it.amountText)}</div>
                </div>
              `).join('')}
            </div>
          </section>
        `).join('')}
  `;
}

// --- 3. ОБОВ'ЯЗКОВІ ПЛАТЕЖІ ТА БОРГИ ---
function renderObligationsTab(fin) {
  return `
    <!-- ОБОВ'ЯЗКОВІ ПЛАТЕЖІ -->
    <section class="card">
      <div class="section-head">
        <div>
          <h2 class="section-title">Обов'язкові платежі</h2>
          <div style="font-size:12px;color:var(--muted);margin-top:2px;">
            Залишилось сплатити цього місяця: <b style="color:var(--text);">${formatEuro(fin.unpaidPaymentsCurrentMonth)}</b>
          </div>
        </div>
        <button type="button" class="btn btn-sm btn-primary" data-action="open-recurring-modal">+ Платіж</button>
      </div>

      ${fin.recurringComputed.length === 0
        ? `<div style="font-size:13px;color:var(--muted);">Додайте регулярні рахунки (оренда, комуналка, інтернет). Коли позначите «Сплачено» — витрата створиться автоматично.</div>`
        : `<div class="list-stack">
            ${fin.recurringComputed.map((rp) => `
              <div class="tx-row" style="cursor:default;">
                <div class="tx-info" style="cursor:pointer;" data-action="open-recurring-modal" data-id="${rp.id}">
                  <div class="tx-title">${esc(rp.name)}</div>
                  <div class="tx-meta tabular">${formatEuro(rp.amount)} · щомісяця ${rp.due_day}-го числа · змінити</div>
                </div>
                <div>
                  ${rp.paidCurrent
                    ? `<span style="font-size:12px;font-weight:700;color:var(--green);">✓ Сплачено</span>`
                    : `<button type="button" class="btn btn-sm btn-primary" data-action="mark-paid-modal" data-kind="recurring" data-id="${rp.id}">Сплачено</button>`}
                </div>
              </div>
            `).join('')}
          </div>`}
    </section>

    <!-- БОРГИ (ОКРЕМО ВІД ОБОВ'ЯЗКОВИХ ПЛАТЕЖІВ) -->
    <section class="card">
      <div class="section-head">
        <div>
          <h2 class="section-title">Борги · загальний залишок ${formatEuro(fin.totalDebtRemaining)}</h2>
          <div style="font-size:12px;color:var(--muted);margin-top:2px;">
            Не дублюйте платежі за боргами вище — вони вже враховані у «Можна витратити».
          </div>
        </div>
        <button type="button" class="btn btn-sm btn-primary" data-action="open-debt-modal">+ Борг</button>
      </div>

      ${fin.debtsComputed.length === 0
        ? `<div style="font-size:13px;color:var(--muted);">Боргів немає. Якщо додасте борг, кожен платіж буде створювати витрату і автоматично зменшувати залишок боргу.</div>`
        : `<div class="list-stack" style="gap:10px;">
            ${fin.debtsComputed.map((d) => `
              <div style="padding:12px;border-radius:14px;background:var(--surface-2);display:flex;flex-direction:column;gap:8px;">
                <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;">
                  <div>
                    <div style="font-weight:700;font-size:15px;">🏦 ${esc(d.name)}</div>
                    <div style="font-size:13px;color:var(--muted);" class="tabular">
                      Залишок: <b style="color:var(--text);">${formatEuro(d.remaining_amount)}</b> · Платіж: ${formatEuro(d.monthly_payment)}/міс
                    </div>
                    <div style="font-size:12px;color:var(--muted);">
                      Відсоток: ${d.interest_rate || 0}%${d.end_date ? ` · Завершення: ${d.end_date}` : ''} · ${d.due_day || 15}-те число
                    </div>
                  </div>
                  <div>
                    ${d.paidCurrent
                      ? `<span style="font-size:12px;font-weight:700;color:var(--green);">✓ Сплачено</span>`
                      : d.remaining_amount > 0
                        ? `<button type="button" class="btn btn-sm btn-primary" data-action="mark-paid-modal" data-kind="debt" data-id="${d.id}">Сплачено</button>`
                        : `<span style="font-size:12px;font-weight:700;color:var(--green);">Закрито</span>`}
                  </div>
                </div>
                <div style="display:flex;gap:8px;flex-wrap:wrap;">
                  <button type="button" class="mini-btn" data-action="fix-debt-balance" data-id="${d.id}">✏️ Виправити залишок (відсотки банку)</button>
                  <button type="button" class="mini-btn" data-action="open-debt-modal" data-id="${d.id}">Налаштувати</button>
                </div>
              </div>
            `).join('')}
          </div>`}
    </section>
  `;
}

// --- 4. ЦІЛІ (ПОДУШКА, ПОДОРОЖ, ПОКУПКА) ---
function renderGoalsTab(fin) {
  return `
    <section class="card">
      <div class="section-head">
        <div>
          <h2 class="section-title">Цілі · всього відкладено ${formatEuro(fin.totalGoalsSaved)}</h2>
          <div style="font-size:12px;color:var(--muted);margin-top:2px;">
            Відкладені гроші лишаються на рахунку, але зменшують «Можна витратити».
          </div>
        </div>
        <button type="button" class="btn btn-sm btn-primary" data-action="open-goal-modal">+ Ціль</button>
      </div>

      ${fin.goalsComputed.length === 0
        ? `<div style="font-size:13px;color:var(--muted);">Додайте першу ціль (наприклад: Подушка, Подорож або Покупка), вкажіть суму й дату — застосунок порахує, скільки відкладати на місяць.</div>`
        : `<div class="list-stack" style="gap:12px;">
            ${fin.goalsComputed.map((g) => `
              <div style="padding:14px;border-radius:15px;background:var(--surface-2);display:flex;flex-direction:column;gap:10px;">
                <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;">
                  <div>
                    <div style="font-weight:800;font-size:16px;">${esc(g.icon)} ${esc(g.name)}</div>
                    <div style="font-size:12px;color:var(--muted);">
                      ${g.target_date ? `Цільова дата: ${g.target_date} (${g.monthsLeft} міс.)` : 'Без кінцевої дати'}
                    </div>
                  </div>
                  <div style="text-align:right;" class="tabular">
                    <div style="font-weight:800;font-size:15px;">${formatEuro(g.savedAmount)}</div>
                    <div style="font-size:12px;color:var(--muted);">із ${formatEuro(g.targetAmount)} (${g.progressPct}%)</div>
                  </div>
                </div>

                <div class="bar-track" style="background:var(--surface);">
                  <div class="bar-fill" style="width:${g.progressPct}%;"></div>
                </div>

                <div style="font-size:13px;">
                  ${g.remainingToSave <= 0
                    ? `<span style="color:var(--green);font-weight:700;">✓ Потрібну суму зібрано!</span>`
                    : g.monthlyNeeded > 0
                      ? `Потрібно відкладати: <b class="tabular">${formatEuro(g.monthlyNeeded)} / місяць</b>`
                      : `Залишилось зібрати: <b class="tabular">${formatEuro(g.remainingToSave)}</b>`}
                </div>

                <div style="display:flex;gap:8px;flex-wrap:wrap;">
                  <button type="button" class="btn btn-sm btn-primary" data-action="quick-goal-alloc" data-goal-id="${g.id}">+ Відкласти</button>
                  ${g.savedAmount > 0
                    ? `<button type="button" class="btn btn-sm" data-action="spend-from-goal" data-goal-id="${g.id}">Оплатити витрату з цілі</button>
                       <button type="button" class="mini-btn" data-action="withdraw-goal-alloc" data-goal-id="${g.id}">Повернути у вільні</button>`
                    : ''}
                  <button type="button" class="mini-btn" data-action="open-goal-modal" data-id="${g.id}">Змінити</button>
                </div>
              </div>
            `).join('')}
          </div>`}
    </section>
  `;
}

// --- 5. НАЛАШТУВАННЯ (ПОЧАТКОВИЙ ЗАЛИШОК, 2 ВХОДИ, ДО 10 КАТЕГОРІЙ, CSV, ГОЛОС) ---
function renderSettingsTab(fin) {
  const expCats = ui.data.categories.filter((c) => c.kind === 'expense' && c.is_active !== false);
  const incCats = ui.data.categories.filter((c) => c.kind === 'income' && c.is_active !== false);
  const voiceMode = getEffectiveVoiceMode();

  return `
    <!-- ПОЧАТКОВИЙ ЗАЛИШОК ТА ЕКСПОРТ -->
    <section class="card">
      <h2 class="section-title" style="margin-bottom:10px;">Рахунок та дані</h2>
      <form id="initial-balance-form" style="display:flex;gap:8px;align-items:flex-end;margin-bottom:12px;">
        <div class="field" style="flex:1;margin:0;">
          <label for="init-bal-input">Початковий залишок на рахунку (€)</label>
          <input id="init-bal-input" class="input tabular" type="text" inputmode="decimal" value="${esc(fin.initialBalance)}" />
        </div>
        <button type="submit" class="btn btn-primary">Зберегти</button>
      </form>
      <button type="button" class="btn btn-block" data-action="export-csv">⬇️ Експортувати всі записи у CSV</button>
    </section>

    <!-- 2 ВХОДИ ТА ІМЕНА -->
    <section class="card">
      <div class="section-head">
        <h2 class="section-title">2 учасники (спільні дані)</h2>
        ${backend.mode === 'local'
          ? `<span style="font-size:12px;color:var(--amber);font-weight:600;">Локальний режим</span>`
          : `<span style="font-size:12px;color:var(--green);font-weight:600;">● Хмара активна</span>`}
      </div>

      <div class="list-stack" style="margin-bottom:12px;">
        ${ui.data.members.map((m) => `
          <div style="display:flex;gap:8px;align-items:center;">
            <input
              class="input"
              type="text"
              id="member-name-${esc(m.user_id)}"
              value="${esc(m.display_name)}"
              aria-label="Ім'я учасника ${m.slot}"
            />
            <button type="button" class="btn btn-sm" data-action="save-member-name" data-uid="${esc(m.user_id)}">Зберегти</button>
          </div>
        `).join('')}
      </div>

      ${backend.mode === 'local'
        ? `<div class="two-col" style="margin-bottom:10px;">
            <button type="button" class="btn btn-sm" data-action="switch-local-user" data-slot="1">Активний: Учасник 1</button>
            <button type="button" class="btn btn-sm" data-action="switch-local-user" data-slot="2">Активний: Учасник 2</button>
          </div>`
        : `<button type="button" class="btn btn-sm btn-block" style="margin-bottom:10px;" data-action="open-password-modal">🔑 Змінити мій пароль входу</button>`}

      <button type="button" class="btn btn-danger btn-sm btn-block" data-action="logout">Вийти з облікового запису</button>
    </section>

    <!-- ГОЛОСОВИЙ ВВІД НА IPHONE -->
    <section class="card">
      <h2 class="section-title" style="margin-bottom:8px;">Голосовий ввід (iPhone / MacBook)</h2>
      <p style="margin:0 0 10px;font-size:13px;color:var(--muted);">
        На iPhone найстабільніше працює системне диктування клавіатури iOS (іконка 🎤 на клавіатурі).
      </p>
      <div class="two-col" style="margin-bottom:10px;">
        <button type="button" class="btn btn-sm ${voiceMode === 'keyboard' ? 'btn-primary' : ''}" data-action="set-voice-mode" data-val="keyboard">
          🎤 Клавіатура iOS
        </button>
        <button type="button" class="btn btn-sm ${voiceMode === 'webspeech' ? 'btn-primary' : ''}" data-action="set-voice-mode" data-val="webspeech">
          🎙️ + Кнопка Web Speech
        </button>
      </div>
      <a href="./voice-test.html" class="btn btn-sm btn-block" style="text-decoration:none;">Відкрити стенд перевірки голосу на iPhone →</a>
    </section>

    <!-- КАТЕГОРІЇ ВИТРАТ (ДО 10 КАТЕГОРІЙ) -->
    <section class="card">
      <div class="section-head">
        <h2 class="section-title">Категорії витрат (${expCats.length} / 10)</h2>
        ${expCats.length < 10
          ? `<button type="button" class="btn btn-sm btn-primary" data-action="open-cat-modal" data-kind="expense">+ Додати</button>`
          : `<span style="font-size:12px;color:var(--muted);">Ліміт 10/10</span>`}
      </div>
      <div class="list-stack">
        ${expCats.map((c) => `
          <div class="tx-row" data-action="open-cat-modal" data-id="${c.id}">
            <div class="tx-icon">${esc(c.icon)}</div>
            <div class="tx-info">
              <div class="tx-title">${esc(c.name)}</div>
              <div class="tx-meta">Голосові слова: ${esc((c.keywords || []).slice(0, 5).join(', '))}</div>
            </div>
            <span style="font-size:12px;color:var(--muted);">Змінити</span>
          </div>
        `).join('')}
      </div>
    </section>

    <!-- КАТЕГОРІЇ ДОХОДІВ ТА ТЕМА -->
    <section class="card">
      <div class="section-head">
        <h2 class="section-title">Категорії доходів</h2>
        <button type="button" class="btn btn-sm" data-action="open-cat-modal" data-kind="income">+ Додати</button>
      </div>
      <div class="list-stack" style="margin-bottom:14px;">
        ${incCats.map((c) => `
          <div class="tx-row" data-action="open-cat-modal" data-id="${c.id}">
            <div class="tx-icon">${esc(c.icon)}</div>
            <div class="tx-info"><div class="tx-title">${esc(c.name)}</div></div>
            <span style="font-size:12px;color:var(--muted);">Змінити</span>
          </div>
        `).join('')}
      </div>

      <button type="button" class="btn btn-sm btn-block" data-action="toggle-theme">
        ${ui.theme === 'dark' ? '☀️ Перемкнути на світлу тему' : '🌙 Перемкнути на темну тему'}
      </button>
    </section>
  `;
}

// =====================================================================
// МОДАЛЬНІ ВІКНА (ЗАПИС ЗА 5 СЕКУНД, ПІДТВЕРДЖЕННЯ ГОЛОСУ, ПЛАТЕЖІ, БОРГИ, ЦІЛІ)
// =====================================================================

function openModal(html) {
  const root = document.getElementById('modal-root');
  root.innerHTML = `<div class="modal-sheet">${html}</div>`;
  root.classList.remove('hidden');
}

function closeModal() {
  const root = document.getElementById('modal-root');
  root.innerHTML = '';
  root.classList.add('hidden');
}

/**
 * 1. ЗАПИС ДО 5 СЕКУНД (Голосом або дотиками + підтвердження після голосу)
 */
function openEntryModal(initial = {}) {
  const fin = computeFinancialState(ui.data, ui.selectedMonth, todayISO());
  const me = getCurrentMember();

  const draft = {
    editTxId: initial.editTxId || null,
    editGoalAllocId: initial.editGoalAllocId || null,
    mode: initial.mode || 'expense', // 'expense' | 'income' | 'goal'
    amount: initial.amount != null ? String(initial.amount) : '',
    categoryId: initial.categoryId || null,
    goalId: initial.goalId || (fin.goalsComputed[0]?.id ?? null),
    paidFromGoalId: initial.paidFromGoalId || null,
    whoUserId: initial.whoUserId || (me?.user_id ?? ui.data.members[0]?.user_id ?? null),
    entryDate: initial.entryDate || todayISO(),
    note: initial.note || '',
    voiceConfirmedText: initial.voiceConfirmedText || ''
  };

  const ensureValidCategory = () => {
    if (draft.mode === 'goal') return;
    const kind = draft.mode === 'income' ? 'income' : 'expense';
    const avail = ui.data.categories.filter((c) => c.kind === kind && c.is_active !== false);
    if (!avail.some((c) => c.id === draft.categoryId)) {
      draft.categoryId = avail[0]?.id ?? null;
    }
  };
  ensureValidCategory();

  const voiceMode = getEffectiveVoiceMode();
  const hasSpeechAPI = Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);

  const renderDraftSheet = () => {
    ensureValidCategory();
    const kind = draft.mode === 'income' ? 'income' : 'expense';
    const cats = ui.data.categories.filter((c) => c.kind === kind && c.is_active !== false);
    const goalsWithMoney = fin.goalsComputed.filter((g) => g.savedAmount > 0 || g.id === draft.paidFromGoalId);
    const isEditing = Boolean(draft.editTxId || draft.editGoalAllocId);
    const today = todayISO();
    const yesterday = shiftDays(today, -1);

    openModal(`
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
        <div style="font-weight:800;font-size:18px;">
          ${isEditing ? 'Змінити запис' : (draft.voiceConfirmedText ? 'Підтвердження після голосу' : 'Новий запис')}
        </div>
        <button type="button" class="mini-btn" data-action="close-modal">Закрити</button>
      </div>

      ${!isEditing ? `
        <div class="voice-box">
          <div style="font-size:12px;font-weight:700;color:var(--primary);margin-bottom:6px;">
            🎤 Голосом (диктування клавіатури iPhone) або фразою:
          </div>
          <div style="display:flex;gap:6px;">
            <input
              id="voice-phrase-input"
              class="input"
              type="text"
              style="background:var(--surface);"
              placeholder="Напр.: 50 продукти або квиток 150 з подорожі"
              value="${esc(draft.voiceConfirmedText)}"
              autocomplete="off"
            />
            ${voiceMode === 'webspeech' && hasSpeechAPI
              ? `<button type="button" id="btn-live-mic" class="btn btn-sm" title="Браузерний мікрофон">🎙️</button>`
              : ''}
            <button type="button" id="btn-parse-phrase" class="btn btn-primary btn-sm">Далі</button>
          </div>
        </div>
      ` : ''}

      ${draft.voiceConfirmedText ? `
        <div class="confirm-banner">
          <b>Розпізнано:</b> «${esc(draft.voiceConfirmedText)}». Перевірте поля нижче та натисніть <b>Підтвердити</b> (або змініть будь-що дотиком).
        </div>
      ` : ''}

      ${!draft.editGoalAllocId ? `
        <div class="segmented" style="margin-bottom:12px;">
          <button type="button" class="seg-btn ${draft.mode === 'expense' ? 'active' : ''}" data-draft-mode="expense">Витрата</button>
          <button type="button" class="seg-btn ${draft.mode === 'income' ? 'active' : ''}" data-draft-mode="income">Дохід</button>
          ${!draft.editTxId ? `<button type="button" class="seg-btn ${draft.mode === 'goal' ? 'active' : ''}" data-draft-mode="goal">На ціль</button>` : ''}
        </div>
      ` : ''}

      <div class="field">
        <label for="entry-amount-input">Сума (€)</label>
        <input
          id="entry-amount-input"
          class="input amount-input-big tabular"
          type="text"
          inputmode="decimal"
          placeholder="0"
          value="${esc(draft.amount)}"
        />
      </div>

      ${draft.mode === 'goal' ? `
        <div class="field">
          <label>У яку ціль відкладаємо (залишається на рахунку, зменшує вільні)</label>
          ${fin.goalsComputed.length === 0
            ? `<div style="font-size:13px;color:var(--red);">Спершу створіть ціль у вкладці «Цілі».</div>`
            : `<div class="cat-grid">
                ${fin.goalsComputed.map((g) => `
                  <button type="button" class="cat-tile ${draft.goalId === g.id ? 'selected' : ''}" data-draft-goal="${g.id}">
                    <span>${esc(g.icon)}</span>
                    <span>${esc(g.name)} (${formatEuro(g.savedAmount)})</span>
                  </button>
                `).join('')}
              </div>`}
        </div>
      ` : `
        <div class="field">
          <label>Категорія (${cats.length}${kind === 'expense' ? '/10' : ''})</label>
          <div class="cat-grid">
            ${cats.map((c) => `
              <button type="button" class="cat-tile ${draft.categoryId === c.id ? 'selected' : ''}" data-draft-cat="${c.id}">
                <span>${esc(c.icon)}</span>
                <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${esc(c.name)}</span>
              </button>
            `).join('')}
          </div>
        </div>
      `}

      ${draft.mode === 'expense' && goalsWithMoney.length > 0 ? `
        <div class="field">
          <label for="entry-paid-from-goal">Звідки оплачується витрата</label>
          <select id="entry-paid-from-goal" class="select">
            <option value="">Вільні гроші («Можна витратити»)</option>
            ${goalsWithMoney.map((g) => `
              <option value="${g.id}" ${Number(draft.paidFromGoalId) === g.id ? 'selected' : ''}>
                Із цілі: ${esc(g.icon)} ${esc(g.name)} (доступно ${formatEuro(g.savedAmount)})
              </option>
            `).join('')}
          </select>
        </div>
      ` : ''}

      <div class="two-col" style="margin-bottom:12px;">
        <div>
          <div style="font-size:12px;font-weight:600;color:var(--muted);margin-bottom:5px;">Хто</div>
          <div class="pill-row">
            ${ui.data.members.map((m) => `
              <button type="button" class="pill ${draft.whoUserId === m.user_id ? 'active' : ''}" data-draft-who="${esc(m.user_id)}">
                ${esc(m.display_name)}
              </button>
            `).join('')}
          </div>
        </div>
        <div>
          <div style="font-size:12px;font-weight:600;color:var(--muted);margin-bottom:5px;">Дата</div>
          <div class="pill-row" style="margin-bottom:6px;">
            <button type="button" class="pill ${draft.entryDate === today ? 'active' : ''}" data-draft-date="${today}">Сьогодні</button>
            <button type="button" class="pill ${draft.entryDate === yesterday ? 'active' : ''}" data-draft-date="${yesterday}">Вчора</button>
          </div>
          <input id="entry-date-input" class="input" type="date" value="${esc(draft.entryDate)}" style="min-height:38px;padding:6px 10px;" />
        </div>
      </div>

      <div class="field">
        <label for="entry-note-input">Коментар (необов'язково)</label>
        <input id="entry-note-input" class="input" type="text" placeholder="Напр.: Лідл, квиток..." value="${esc(draft.note)}" />
      </div>

      <div style="display:flex;gap:8px;margin-top:6px;">
        ${isEditing
          ? `<button type="button" id="btn-delete-entry" class="btn btn-danger">Видалити</button>`
          : ''}
        <button type="button" id="btn-save-entry" class="btn btn-primary btn-block">
          ${draft.voiceConfirmedText ? '✓ Підтвердити запис' : (isEditing ? 'Зберегти зміни' : 'Зберегти')}
        </button>
      </div>
    `);

    bindEntryModalHandlers(draft, renderDraftSheet);
  };

  renderDraftSheet();
}

function bindEntryModalHandlers(draft, rerender) {
  const root = document.getElementById('modal-root');
  const syncInputsToDraft = () => {
    const amtEl = document.getElementById('entry-amount-input');
    if (amtEl) draft.amount = amtEl.value;
    const noteEl = document.getElementById('entry-note-input');
    if (noteEl) draft.note = noteEl.value;
    const dtEl = document.getElementById('entry-date-input');
    if (dtEl && dtEl.value) draft.entryDate = dtEl.value;
    const goalSrcEl = document.getElementById('entry-paid-from-goal');
    if (goalSrcEl) draft.paidFromGoalId = goalSrcEl.value ? Number(goalSrcEl.value) : null;
  };

  const applyPhrase = (phrase) => {
    const text = String(phrase || '').trim();
    if (!text) {
      showToast('Продиктуйте або введіть фразу');
      return;
    }
    const parsed = parseVoiceInput(text, {
      today: todayISO(),
      categories: ui.data.categories,
      goals: ui.data.goals,
      members: ui.data.members,
      currentUserId: draft.whoUserId
    });
    draft.mode = parsed.mode;
    if (parsed.amount != null) draft.amount = String(parsed.amount);
    if (parsed.categoryId) draft.categoryId = parsed.categoryId;
    if (parsed.goalId) draft.goalId = parsed.goalId;
    draft.paidFromGoalId = parsed.paidFromGoalId || null;
    if (parsed.whoUserId) draft.whoUserId = parsed.whoUserId;
    if (parsed.entryDate) draft.entryDate = parsed.entryDate;
    draft.note = parsed.note || '';
    draft.voiceConfirmedText = text;
    rerender();
  };

  const phraseInput = document.getElementById('voice-phrase-input');
  const parseBtn = document.getElementById('btn-parse-phrase');
  if (parseBtn && phraseInput) {
    parseBtn.addEventListener('click', () => applyPhrase(phraseInput.value));
    phraseInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        applyPhrase(phraseInput.value);
      }
    });
  }

  const micBtn = document.getElementById('btn-live-mic');
  if (micBtn) {
    micBtn.addEventListener('click', () => {
      const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!SR) {
        showToast('Використайте мікрофон на клавіатурі iPhone');
        phraseInput?.focus();
        return;
      }
      try {
        const rec = new SR();
        rec.lang = 'uk-UA';
        rec.interimResults = false;
        micBtn.textContent = '🔴';
        rec.onresult = (ev) => {
          const t = Array.from(ev.results).map((r) => r[0].transcript).join(' ');
          applyPhrase(t);
        };
        rec.onerror = () => {
          micBtn.textContent = '🎙️';
          showToast('Web Speech нестабільний — натисніть 🎤 на клавіатурі iPhone');
          phraseInput?.focus();
        };
        rec.onend = () => { micBtn.textContent = '🎙️'; };
        rec.start();
      } catch {
        phraseInput?.focus();
      }
    });
  }

  root.querySelectorAll('[data-draft-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      syncInputsToDraft();
      draft.mode = btn.dataset.draftMode;
      if (draft.mode !== 'expense') draft.paidFromGoalId = null;
      rerender();
    });
  });

  root.querySelectorAll('[data-draft-cat]').forEach((btn) => {
    btn.addEventListener('click', () => {
      syncInputsToDraft();
      draft.categoryId = Number(btn.dataset.draftCat);
      rerender();
    });
  });

  root.querySelectorAll('[data-draft-goal]').forEach((btn) => {
    btn.addEventListener('click', () => {
      syncInputsToDraft();
      draft.goalId = Number(btn.dataset.draftGoal);
      rerender();
    });
  });

  root.querySelectorAll('[data-draft-who]').forEach((btn) => {
    btn.addEventListener('click', () => {
      syncInputsToDraft();
      draft.whoUserId = btn.dataset.draftWho;
      rerender();
    });
  });

  root.querySelectorAll('[data-draft-date]').forEach((btn) => {
    btn.addEventListener('click', () => {
      syncInputsToDraft();
      draft.entryDate = btn.dataset.draftDate;
      rerender();
    });
  });

  document.getElementById('btn-save-entry')?.addEventListener('click', async () => {
    syncInputsToDraft();
    const amt = parseAmountInput(draft.amount);
    if (!(amt > 0)) {
      showToast('Введіть коректну суму більше 0 €');
      document.getElementById('entry-amount-input')?.focus();
      return;
    }

    try {
      if (draft.editGoalAllocId) {
        await backend.updateGoalAllocation(draft.editGoalAllocId, {
          goal_id: draft.goalId,
          amount: amt,
          who_user_id: draft.whoUserId,
          entry_date: draft.entryDate,
          note: draft.note.trim()
        });
      } else if (draft.mode === 'goal') {
        if (!draft.goalId) {
          showToast('Оберіть або створіть ціль');
          return;
        }
        await backend.createGoalAllocation({
          goal_id: draft.goalId,
          amount: amt,
          who_user_id: draft.whoUserId,
          entry_date: draft.entryDate,
          note: draft.note.trim()
        });
      } else if (draft.editTxId) {
        await backend.updateTransaction(draft.editTxId, {
          kind: draft.mode,
          amount: amt,
          category_id: draft.categoryId,
          who_user_id: draft.whoUserId,
          entry_date: draft.entryDate,
          note: draft.note.trim(),
          paid_from_goal_id: draft.mode === 'expense' ? draft.paidFromGoalId : null
        });
      } else {
        await backend.createTransaction({
          kind: draft.mode,
          amount: amt,
          category_id: draft.categoryId,
          who_user_id: draft.whoUserId,
          entry_date: draft.entryDate,
          note: draft.note.trim(),
          paid_from_goal_id: draft.mode === 'expense' ? draft.paidFromGoalId : null
        });
      }

      closeModal();
      await syncData({ silent: true });
      showToast('Збережено ✓');
    } catch (err) {
      showToast(err.message || 'Помилка збереження');
    }
  });

  document.getElementById('btn-delete-entry')?.addEventListener('click', async () => {
    try {
      if (draft.editTxId) await backend.deleteTransaction(draft.editTxId);
      else if (draft.editGoalAllocId) await backend.deleteGoalAllocation(draft.editGoalAllocId);
      closeModal();
      await syncData({ silent: true });
      showToast('Запис видалено');
    } catch (err) {
      showToast(err.message || 'Помилка видалення');
    }
  });
}

/**
 * 2. МОДАЛЬНЕ ПІДТВЕРДЖЕННЯ «СПЛАЧЕНО» ДЛЯ ОБОВ'ЯЗКОВОГО ПЛАТЕЖУ АБО БОРГУ
 */
function openMarkPaidModal(kind, id) {
  const fin = computeFinancialState(ui.data, ui.selectedMonth, todayISO());
  const me = getCurrentMember();
  const item = kind === 'debt'
    ? fin.debtsComputed.find((d) => d.id === id)
    : fin.recurringComputed.find((r) => r.id === id);

  if (!item) return;

  const defaultAmt = kind === 'debt' ? item.expectedThisMonth : item.amount;
  const fallbackCatId = item.category_id ||
    ui.data.categories.find((c) => c.kind === 'expense' && (kind === 'debt' ? c.name.includes('Борг') : true))?.id ||
    null;

  openModal(`
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
      <div style="font-weight:800;font-size:18px;">Позначити «Сплачено»</div>
      <button type="button" class="mini-btn" data-action="close-modal">Закрити</button>
    </div>

    <p style="margin:0 0 12px;font-size:13px;color:var(--muted);">
      <b>${esc(item.name)}</b>: автоматично створиться витрата${kind === 'debt' ? ' і залишок боргу зменшиться на сплачену суму' : ''}.
    </p>

    <form id="mark-paid-form">
      <div class="field">
        <label for="paid-amt">Фактична сума платежу (€)</label>
        <input id="paid-amt" class="input amount-input-big tabular" type="text" inputmode="decimal" value="${esc(defaultAmt)}" required />
      </div>
      <div class="field">
        <label for="paid-who">Хто сплатив</label>
        <select id="paid-who" class="select">
          ${ui.data.members.map((m) => `
            <option value="${esc(m.user_id)}" ${m.user_id === me?.user_id ? 'selected' : ''}>${esc(m.display_name)}</option>
          `).join('')}
        </select>
      </div>
      <div class="field">
        <label for="paid-date">Дата сплати</label>
        <input id="paid-date" class="input" type="date" value="${todayISO()}" required />
      </div>
      <button type="submit" class="btn btn-primary btn-block">✓ Підтвердити оплату</button>
    </form>
  `);

  document.getElementById('mark-paid-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const amt = parseAmountInput(document.getElementById('paid-amt').value);
    if (!(amt > 0)) {
      showToast('Введіть суму більше 0 €');
      return;
    }
    const dt = document.getElementById('paid-date').value || todayISO();
    const who = document.getElementById('paid-who').value;

    try {
      await backend.createTransaction({
        kind: 'expense',
        amount: amt,
        category_id: fallbackCatId,
        who_user_id: who,
        entry_date: dt,
        note: `${kind === 'debt' ? 'Платіж за боргом' : 'Обов\'язковий платіж'}: ${item.name}`,
        recurring_payment_id: kind === 'recurring' ? item.id : null,
        debt_id: kind === 'debt' ? item.id : null,
        billing_month: fin.currentMonth
      });
      closeModal();
      await syncData({ silent: true });
      showToast('Позначено «Сплачено» ✓');
    } catch (err) {
      showToast(err.message || 'Помилка збереження');
    }
  });
}

/**
 * 3. МОДАЛЬНЕ ВІКНО ОБОВ'ЯЗКОВОГО ПЛАТЕЖУ
 */
function openRecurringModal(id = null) {
  const existing = id ? ui.data.recurringPayments.find((r) => r.id === id) : null;
  const expCats = ui.data.categories.filter((c) => c.kind === 'expense' && c.is_active !== false);

  openModal(`
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
      <div style="font-weight:800;font-size:18px;">${existing ? 'Змінити платіж' : 'Новий обов\'язковий платіж'}</div>
      <button type="button" class="mini-btn" data-action="close-modal">Закрити</button>
    </div>

    <form id="rp-form">
      <div class="field">
        <label>Назва (напр.: Оренда, Комуналка, Інтернет)</label>
        <input id="rp-name" class="input" type="text" required value="${esc(existing?.name || '')}" />
      </div>
      <div class="two-col">
        <div class="field">
          <label>Сума на місяць (€)</label>
          <input id="rp-amount" class="input tabular" type="text" inputmode="decimal" required value="${esc(existing?.amount ?? '')}" />
        </div>
        <div class="field">
          <label>День місяця (1–31)</label>
          <input id="rp-day" class="input tabular" type="number" min="1" max="31" required value="${esc(existing?.due_day ?? 10)}" />
        </div>
      </div>
      <div class="field">
        <label>Категорія витрати</label>
        <select id="rp-cat" class="select">
          ${expCats.map((c) => `
            <option value="${c.id}" ${existing?.category_id === c.id ? 'selected' : ''}>${esc(c.icon)} ${esc(c.name)}</option>
          `).join('')}
        </select>
      </div>
      <div style="display:flex;gap:8px;">
        ${existing ? `<button type="button" id="rp-del" class="btn btn-danger">Видалити</button>` : ''}
        <button type="submit" class="btn btn-primary btn-block">Зберегти</button>
      </div>
    </form>
  `);

  document.getElementById('rp-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = document.getElementById('rp-name').value.trim();
    const amount = parseAmountInput(document.getElementById('rp-amount').value);
    const due_day = Math.min(31, Math.max(1, Number(document.getElementById('rp-day').value) || 1));
    const category_id = Number(document.getElementById('rp-cat').value) || null;
    if (!name || !(amount >= 0)) {
      showToast('Перевірте назву та суму');
      return;
    }
    try {
      await backend.saveRecurringPayment({ name, amount, due_day, category_id }, existing?.id || null);
      closeModal();
      await syncData({ silent: true });
      showToast('Платіж збережено');
    } catch (err) {
      showToast(err.message);
    }
  });

  document.getElementById('rp-del')?.addEventListener('click', async () => {
    await backend.deleteRecurringPayment(existing.id);
    closeModal();
    await syncData({ silent: true });
    showToast('Платіж видалено');
  });
}

/**
 * 4. МОДАЛЬНЕ ВІКНО БОРГУ + РУЧНЕ ВИПРАВЛЕННЯ ЗАЛИШКУ
 */
function openDebtModal(id = null) {
  const existing = id ? ui.data.debts.find((d) => d.id === id) : null;
  const expCats = ui.data.categories.filter((c) => c.kind === 'expense' && c.is_active !== false);
  const defaultDebtCat = expCats.find((c) => c.name.includes('Борг'))?.id || expCats[0]?.id;

  openModal(`
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
      <div style="font-weight:800;font-size:18px;">${existing ? 'Налаштування боргу' : 'Новий борг'}</div>
      <button type="button" class="mini-btn" data-action="close-modal">Закрити</button>
    </div>

    <form id="debt-form">
      <div class="field">
        <label>Назва боргу / кредиту</label>
        <input id="d-name" class="input" type="text" required value="${esc(existing?.name || '')}" />
      </div>
      <div class="two-col">
        <div class="field">
          <label>Поточний залишок (€)</label>
          <input id="d-rem" class="input tabular" type="text" inputmode="decimal" required value="${esc(existing?.remaining_amount ?? '')}" />
        </div>
        <div class="field">
          <label>Платіж на місяць (€)</label>
          <input id="d-mon" class="input tabular" type="text" inputmode="decimal" required value="${esc(existing?.monthly_payment ?? '')}" />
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
      <div class="field">
        <label>Дата завершення</label>
        <input id="d-end" class="input" type="date" value="${esc(existing?.end_date || '')}" />
      </div>
      <div style="display:flex;gap:8px;">
        ${existing ? `<button type="button" id="d-del" class="btn btn-danger">Видалити</button>` : ''}
        <button type="submit" class="btn btn-primary btn-block">Зберегти борг</button>
      </div>
    </form>
  `);

  document.getElementById('debt-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = document.getElementById('d-name').value.trim();
    const remaining_amount = parseAmountInput(document.getElementById('d-rem').value);
    const monthly_payment = parseAmountInput(document.getElementById('d-mon').value);
    const interest_rate = parseAmountInput(document.getElementById('d-rate').value) || 0;
    const due_day = Math.min(31, Math.max(1, Number(document.getElementById('d-day').value) || 15));
    const end_date = document.getElementById('d-end').value || null;

    if (!name || !(remaining_amount >= 0) || !(monthly_payment >= 0)) {
      showToast('Перевірте суми боргу');
      return;
    }

    try {
      await backend.saveDebt({
        name,
        remaining_amount,
        monthly_payment,
        interest_rate,
        due_day,
        end_date,
        category_id: existing?.category_id || defaultDebtCat
      }, existing?.id || null);
      closeModal();
      await syncData({ silent: true });
      showToast('Борг збережено');
    } catch (err) {
      showToast(err.message);
    }
  });

  document.getElementById('d-del')?.addEventListener('click', async () => {
    await backend.deleteDebt(existing.id);
    closeModal();
    await syncData({ silent: true });
    showToast('Борг видалено');
  });
}

function openFixDebtBalanceModal(id) {
  const debt = ui.data.debts.find((d) => d.id === id);
  if (!debt) return;

  openModal(`
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
      <div style="font-weight:800;font-size:18px;">Виправити залишок боргу</div>
      <button type="button" class="mini-btn" data-action="close-modal">Закрити</button>
    </div>
    <p style="margin:0 0 12px;font-size:13px;color:var(--muted);">
      <b>${esc(debt.name)}</b>: оновлює лише актуальний залишок боргу (наприклад, після нарахування відсотків банком) без створення витрати.
    </p>
    <form id="fix-debt-form">
      <div class="field">
        <label>Новий фактичний залишок боргу (€)</label>
        <input id="fix-debt-val" class="input amount-input-big tabular" type="text" inputmode="decimal" value="${esc(debt.remaining_amount)}" required />
      </div>
      <button type="submit" class="btn btn-primary btn-block">Оновити залишок</button>
    </form>
  `);

  document.getElementById('fix-debt-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const val = parseAmountInput(document.getElementById('fix-debt-val').value);
    if (!(val >= 0)) {
      showToast('Введіть коректний залишок');
      return;
    }
    try {
      await backend.saveDebt({ remaining_amount: val }, debt.id);
      closeModal();
      await syncData({ silent: true });
      showToast('Залишок боргу оновлено');
    } catch (err) {
      showToast(err.message);
    }
  });
}

/**
 * 5. МОДАЛЬНІ ВІКНА ЦІЛЕЙ ТА ПОВЕРНЕННЯ З ЦІЛІ
 */
function openGoalModal(id = null) {
  const existing = id ? ui.data.goals.find((g) => g.id === id) : null;

  openModal(`
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
      <div style="font-weight:800;font-size:18px;">${existing ? 'Змінити ціль' : 'Нова ціль'}</div>
      <button type="button" class="mini-btn" data-action="close-modal">Закрити</button>
    </div>

    <form id="goal-form">
      <div class="two-col">
        <div class="field">
          <label>Іконка</label>
          <input id="g-icon" class="input" type="text" value="${esc(existing?.icon || '✈️')}" maxlength="4" />
        </div>
        <div class="field">
          <label>Назва (Подорож, Подушка...)</label>
          <input id="g-name" class="input" type="text" required value="${esc(existing?.name || '')}" />
        </div>
      </div>
      <div class="two-col">
        <div class="field">
          <label>Потрібна сума (€)</label>
          <input id="g-target" class="input tabular" type="text" inputmode="decimal" required value="${esc(existing?.target_amount ?? '')}" />
        </div>
        <div class="field">
          <label>Кінцева дата</label>
          <input id="g-date" class="input" type="date" value="${esc(existing?.target_date || '')}" />
        </div>
      </div>
      <div style="display:flex;gap:8px;">
        ${existing ? `<button type="button" id="g-del" class="btn btn-danger">Видалити</button>` : ''}
        <button type="submit" class="btn btn-primary btn-block">Зберегти ціль</button>
      </div>
    </form>
  `);

  document.getElementById('goal-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const icon = document.getElementById('g-icon').value.trim() || '🎯';
    const name = document.getElementById('g-name').value.trim();
    const target_amount = parseAmountInput(document.getElementById('g-target').value);
    const target_date = document.getElementById('g-date').value || null;
    if (!name || !(target_amount > 0)) {
      showToast('Вкажіть назву та потрібну суму');
      return;
    }
    try {
      await backend.saveGoal({ icon, name, target_amount, target_date }, existing?.id || null);
      closeModal();
      await syncData({ silent: true });
      showToast('Ціль збережено');
    } catch (err) {
      showToast(err.message);
    }
  });

  document.getElementById('g-del')?.addEventListener('click', async () => {
    await backend.deleteGoal(existing.id);
    closeModal();
    await syncData({ silent: true });
    showToast('Ціль видалено');
  });
}

function openWithdrawGoalModal(goalId) {
  const fin = computeFinancialState(ui.data, ui.selectedMonth, todayISO());
  const goal = fin.goalsComputed.find((g) => g.id === goalId);
  const me = getCurrentMember();
  if (!goal) return;

  openModal(`
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
      <div style="font-weight:800;font-size:18px;">Повернути у вільні гроші</div>
      <button type="button" class="mini-btn" data-action="close-modal">Закрити</button>
    </div>
    <p style="margin:0 0 12px;font-size:13px;color:var(--muted);">
      У цілі <b>${esc(goal.name)}</b> зараз відкладено <b>${formatEuro(goal.savedAmount)}</b>. Повернення збільшить «Можна витратити».
    </p>
    <form id="withdraw-goal-form">
      <div class="field">
        <label>Сума повернення (€)</label>
        <input id="wg-amt" class="input amount-input-big tabular" type="text" inputmode="decimal" required placeholder="0" />
      </div>
      <button type="submit" class="btn btn-primary btn-block">Повернути у вільні</button>
    </form>
  `);

  document.getElementById('withdraw-goal-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const amt = parseAmountInput(document.getElementById('wg-amt').value);
    if (!(amt > 0) || amt > goal.savedAmount) {
      showToast(`Введіть суму до ${formatEuro(goal.savedAmount)}`);
      return;
    }
    try {
      await backend.createGoalAllocation({
        goal_id: goal.id,
        amount: -amt,
        who_user_id: me?.user_id || null,
        entry_date: todayISO(),
        note: 'Повернено у вільні гроші'
      });
      closeModal();
      await syncData({ silent: true });
      showToast('Гроші повернено у вільні');
    } catch (err) {
      showToast(err.message);
    }
  });
}

/**
 * 6. КАТЕГОРІЇ (ДО 10 КАТЕГОРІЙ ВИТРАТ) ТА ПАРОЛЬ
 */
function openCategoryModal(id = null, defaultKind = 'expense') {
  const existing = id ? ui.data.categories.find((c) => c.id === id) : null;
  const kind = existing ? existing.kind : defaultKind;

  openModal(`
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
      <div style="font-weight:800;font-size:18px;">${existing ? 'Змінити категорію' : 'Нова категорія'}</div>
      <button type="button" class="mini-btn" data-action="close-modal">Закрити</button>
    </div>
    <form id="cat-form">
      <div class="two-col">
        <div class="field">
          <label>Іконка</label>
          <input id="c-icon" class="input" type="text" value="${esc(existing?.icon || '🛒')}" maxlength="4" />
        </div>
        <div class="field">
          <label>Назва категорії</label>
          <input id="c-name" class="input" type="text" required value="${esc(existing?.name || '')}" />
        </div>
      </div>
      <div class="field">
        <label>Ключові слова для голосу (через кому)</label>
        <input id="c-kw" class="input" type="text" placeholder="продукти, лідл, хліб" value="${esc((existing?.keywords || []).join(', '))}" />
      </div>
      <div style="display:flex;gap:8px;">
        ${existing ? `<button type="button" id="c-del" class="btn btn-danger">Видалити</button>` : ''}
        <button type="submit" class="btn btn-primary btn-block">Зберегти</button>
      </div>
    </form>
  `);

  document.getElementById('cat-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const icon = document.getElementById('c-icon').value.trim() || '📦';
    const name = document.getElementById('c-name').value.trim();
    const keywords = document.getElementById('c-kw').value
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    if (!name) return;
    try {
      await backend.saveCategory({ icon, name, kind, keywords }, existing?.id || null);
      closeModal();
      await syncData({ silent: true });
      showToast('Категорію збережено');
    } catch (err) {
      showToast(err.message);
    }
  });

  document.getElementById('c-del')?.addEventListener('click', async () => {
    await backend.deleteCategory(existing.id);
    closeModal();
    await syncData({ silent: true });
    showToast('Категорію видалено');
  });
}

function openPasswordModal() {
  openModal(`
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
      <div style="font-weight:800;font-size:18px;">Змінити мій пароль</div>
      <button type="button" class="mini-btn" data-action="close-modal">Закрити</button>
    </div>
    <form id="pw-form">
      <div class="field">
        <label>Новий пароль (мінімум 8 символів)</label>
        <input id="new-pw" class="input" type="password" minlength="8" required />
      </div>
      <button type="submit" class="btn btn-primary btn-block">Оновити пароль</button>
    </form>
  `);

  document.getElementById('pw-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const pw = document.getElementById('new-pw').value;
    try {
      await backend.updatePassword(pw);
      closeModal();
      showToast('Пароль успішно оновлено ✓');
    } catch (err) {
      showToast(err.message);
    }
  });
}

// =====================================================================
// ЕКСПОРТ CSV ТА ГЛОБАЛЬНІ ПОДІЇ
// =====================================================================

function downloadCSV() {
  const csv = generateCSV(ui.data);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `simeyni-finansy-${todayISO()}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  showToast('CSV-файл завантажено');
}

function bindGlobalEvents() {
  // Форма входу
  document.getElementById('login-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = document.getElementById('login-email').value;
    const password = document.getElementById('login-password').value;
    const errBox = document.getElementById('login-error');
    const btn = document.getElementById('login-submit-btn');
    errBox.classList.add('hidden');
    btn.disabled = true;
    btn.textContent = 'Вхід...';

    try {
      await backend.signIn(email, password);
      showAppShell();
      await syncData({ silent: true });
      showToast('Ласкаво просимо!');
    } catch (err) {
      errBox.textContent = err.message || 'Помилка входу';
      errBox.classList.remove('hidden');
    } finally {
      btn.disabled = false;
      btn.textContent = 'Увійти в спільний бюджет';
    }
  });

  // Автооновлення при поверненні на вкладку iPhone / MacBook
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && backend.isAuthenticated() && backend.mode === 'cloud') {
      syncData({ silent: true });
    }
  });

  // Пошук в Історії та форма Початкового залишку
  document.addEventListener('input', (e) => {
    if (e.target.id === 'history-search-input') {
      ui.historyQuery = e.target.value;
      const pos = e.target.selectionStart;
      renderAll();
      const input = document.getElementById('history-search-input');
      if (input) {
        input.focus();
        input.setSelectionRange(pos, pos);
      }
    }
  });

  document.addEventListener('submit', async (e) => {
    if (e.target.id === 'initial-balance-form') {
      e.preventDefault();
      const val = parseAmountInput(document.getElementById('init-bal-input').value);
      if (Number.isNaN(val)) {
        showToast('Введіть число');
        return;
      }
      try {
        await backend.updateSettings({ initial_balance: val });
        await syncData({ silent: true });
        showToast('Початковий залишок збережено ✓');
      } catch (err) {
        showToast(err.message);
      }
    }
  });

  // Закриття модалки по кліку на фон
  document.getElementById('modal-root')?.addEventListener('click', (e) => {
    if (e.target.id === 'modal-root') closeModal();
  });

  // Делегування кліків
  document.addEventListener('click', async (e) => {
    const tabBtn = e.target.closest('[data-tab]');
    if (tabBtn) {
      ui.activeTab = tabBtn.dataset.tab;
      renderAll();
      return;
    }

    const actEl = e.target.closest('[data-action]');
    if (!actEl) return;
    const act = actEl.dataset.action;

    if (act === 'fill-login') {
      const slot = actEl.dataset.slot;
      document.getElementById('login-email').value = slot === '2' ? 'partner2@home.budget' : 'partner1@home.budget';
      document.getElementById('login-password').focus();
    } else if (act === 'enter-test-sandbox') {
      backend.loadSpecTestScenario(false);
      ui.selectedMonth = todayISO().slice(0, 7);
      showAppShell();
      await syncData({ silent: true });
      showToast('Завантажено ТЕСТ із ТЗ (Крок 1: 700 €)');
    } else if (act === 'load-spec-step1') {
      backend.loadSpecTestScenario(false);
      await syncData({ silent: true });
      showToast('ТЕСТ Крок 1: На рахунку 1100 €, Борг 1800 €, Вільно 700 €');
    } else if (act === 'load-spec-step2') {
      backend.loadSpecTestScenario(true);
      await syncData({ silent: true });
      showToast('ТЕСТ Крок 2: Квиток 150 € з Подорожі → Рахунок 950 €, Ціль 150 €, Вільно 700 €');
    } else if (act === 'prev-month') {
      ui.selectedMonth = shiftMonth(ui.selectedMonth, -1);
      renderAll();
    } else if (act === 'next-month') {
      ui.selectedMonth = shiftMonth(ui.selectedMonth, 1);
      renderAll();
    } else if (act === 'open-entry') {
      openEntryModal();
    } else if (act === 'close-modal') {
      closeModal();
    } else if (act === 'export-csv') {
      downloadCSV();
    } else if (act === 'sync-now') {
      await syncData({ silent: false });
    } else if (act === 'mark-paid-modal') {
      openMarkPaidModal(actEl.dataset.kind, Number(actEl.dataset.id));
    } else if (act === 'quick-goal-alloc') {
      openEntryModal({ mode: 'goal', goalId: Number(actEl.dataset.goalId) });
    } else if (act === 'spend-from-goal') {
      const gid = Number(actEl.dataset.goalId);
      const goal = ui.data.goals.find((g) => g.id === gid);
      const travelCat = ui.data.categories.find((c) => c.kind === 'expense' && goal && c.name.toLowerCase().includes(goal.name.toLowerCase().slice(0, 4)));
      openEntryModal({
        mode: 'expense',
        paidFromGoalId: gid,
        categoryId: travelCat?.id || null
      });
    } else if (act === 'withdraw-goal-alloc') {
      openWithdrawGoalModal(Number(actEl.dataset.goalId));
    } else if (act === 'edit-tx') {
      const tx = ui.data.transactions.find((t) => t.id === Number(actEl.dataset.id));
      if (tx) {
        openEntryModal({
          editTxId: tx.id,
          mode: tx.kind,
          amount: tx.amount,
          categoryId: tx.category_id,
          paidFromGoalId: tx.paid_from_goal_id,
          whoUserId: tx.who_user_id,
          entryDate: tx.entry_date,
          note: tx.note
        });
      }
    } else if (act === 'edit-goal-alloc') {
      const ga = ui.data.goalAllocations.find((g) => g.id === Number(actEl.dataset.id));
      if (ga) {
        openEntryModal({
          editGoalAllocId: ga.id,
          mode: 'goal',
          amount: ga.amount,
          goalId: ga.goal_id,
          whoUserId: ga.who_user_id,
          entryDate: ga.entry_date,
          note: ga.note
        });
      }
    } else if (act === 'filter-kind') {
      ui.historyFilter = actEl.dataset.val;
      renderAll();
    } else if (act === 'filter-who') {
      ui.historyWho = actEl.dataset.val;
      renderAll();
    } else if (act === 'open-recurring-modal') {
      openRecurringModal(actEl.dataset.id ? Number(actEl.dataset.id) : null);
    } else if (act === 'open-debt-modal') {
      openDebtModal(actEl.dataset.id ? Number(actEl.dataset.id) : null);
    } else if (act === 'fix-debt-balance') {
      openFixDebtBalanceModal(Number(actEl.dataset.id));
    } else if (act === 'open-goal-modal') {
      openGoalModal(actEl.dataset.id ? Number(actEl.dataset.id) : null);
    } else if (act === 'open-cat-modal') {
      openCategoryModal(actEl.dataset.id ? Number(actEl.dataset.id) : null, actEl.dataset.kind || 'expense');
    } else if (act === 'save-member-name') {
      const uid = actEl.dataset.uid;
      const input = document.getElementById(`member-name-${uid}`);
      if (!input) return;
      try {
        await backend.updateMemberName(uid, input.value);
        await syncData({ silent: true });
        showToast('Ім\'я оновлено ✓');
      } catch (err) {
        showToast(err.message);
      }
    } else if (act === 'switch-local-user') {
      backend.enterLocalMode(Number(actEl.dataset.slot));
      await syncData({ silent: true });
      showToast('Активного учасника перемкнено');
    } else if (act === 'open-password-modal') {
      openPasswordModal();
    } else if (act === 'set-voice-mode') {
      const val = actEl.dataset.val;
      localStorage.setItem('hf_voice_mode_pref', val);
      try {
        await backend.updateSettings({ voice_mode: val });
        await syncData({ silent: true });
      } catch {
        renderAll();
      }
      showToast('Режим голосу збережено');
    } else if (act === 'toggle-theme') {
      applyTheme(ui.theme === 'dark' ? 'light' : 'dark');
      renderAll();
    } else if (act === 'logout') {
      await backend.signOut();
      showAuthScreen();
    }
  });
}

boot();
