/**
 * Чисте математичне ядро сімейного бюджету.
 * Валюта: € (усі розрахунки з точністю до центу через Math.round(x * 100) / 100).
 */

export function round2(val) {
  const num = Number(val) || 0;
  return Math.round((num + Number.EPSILON) * 100) / 100;
}

export function formatEuro(val, { showPlus = false } = {}) {
  const num = round2(val);
  const abs = Math.abs(num);
  const isWhole = Math.abs(abs - Math.round(abs)) < 0.005;
  const formatted = abs.toLocaleString('uk-UA', {
    minimumFractionDigits: isWhole ? 0 : 2,
    maximumFractionDigits: 2
  });
  if (num < 0) return `−${formatted} €`;
  if (num > 0 && showPlus) return `+${formatted} €`;
  return `${formatted} €`;
}

export function getMonthKey(dateStr) {
  if (!dateStr) return '';
  return String(dateStr).slice(0, 7);
}

export function shiftMonth(monthKey, delta) {
  const [y, m] = monthKey.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  const ny = d.getFullYear();
  const nm = String(d.getMonth() + 1).padStart(2, '0');
  return `${ny}-${nm}`;
}

export function formatMonthTitle(monthKey) {
  const names = [
    'Січень', 'Лютий', 'Березень', 'Квітень', 'Травень', 'Червень',
    'Липень', 'Серпень', 'Вересень', 'Жовтень', 'Листопад', 'Грудень'
  ];
  const [y, m] = monthKey.split('-').map(Number);
  return `${names[(m || 1) - 1]} ${y}`;
}

export function formatShortMonthGenitive(monthKey) {
  const names = [
    'січ.', 'лют.', 'бер.', 'квіт.', 'трав.', 'черв.',
    'лип.', 'серп.', 'вер.', 'жовт.', 'лист.', 'груд.'
  ];
  const [, m] = monthKey.split('-').map(Number);
  return names[(m || 1) - 1];
}

/**
 * Кількість місяців для накопичення на ціль від поточної дати до targetDate (мінімум 1).
 */
export function monthsUntilDate(todayStr, targetDateStr) {
  if (!targetDateStr) return null;
  const [ty, tm] = todayStr.slice(0, 7).split('-').map(Number);
  const [gy, gm] = targetDateStr.slice(0, 7).split('-').map(Number);
  const diff = (gy - ty) * 12 + (gm - tm);
  return Math.max(1, diff);
}

/**
 * Головний розрахунок усіх фінансових показників.
 *
 * Правила:
 * 1. Гроші на рахунку = Початковий залишок + Усі доходи − Усі витрати (включно з платежами за боргами та витратами з цілей).
 *    Відкладені на цілі гроші НЕ є витратою (вони лишаються на рахунку).
 * 2. Залишок у кожній цілі = Сума відкладань у ціль − Сума витрат, покритих із цієї цілі (не менше 0).
 * 3. Ще не сплачені цього місяця = активні обов'язкові платежі без сплати у currentMonth
 *    + активні борги (з remaining_amount > 0) без сплати у currentMonth (у розмірі min(monthly_payment, remaining_amount)).
 * 4. Можна витратити = Гроші на рахунку − Усі гроші в цілях − Ще не сплачені цього місяця платежі та борги.
 */
export function computeFinancialState(state, selectedMonth, todayStr) {
  const today = todayStr || new Date().toISOString().slice(0, 10);
  const currentMonth = getMonthKey(today);
  const viewMonth = selectedMonth || currentMonth;
  const prevMonth = shiftMonth(viewMonth, -1);

  const initialBalance = round2(state.settings?.initial_balance ?? 0);
  const transactions = state.transactions || [];
  const categories = state.categories || [];
  const goals = (state.goals || []).filter((g) => !g.is_archived);
  const goalAllocations = state.goalAllocations || [];
  const recurringPayments = (state.recurringPayments || []).filter((rp) => rp.is_active !== false);
  const debts = (state.debts || []).filter((d) => d.is_active !== false);

  // 1. Гроші на рахунку (наскрізний баланс)
  let totalAllIncome = 0;
  let totalAllExpense = 0;
  for (const tx of transactions) {
    const amt = round2(tx.amount);
    if (tx.kind === 'income') totalAllIncome += amt;
    else if (tx.kind === 'expense') totalAllExpense += amt;
  }
  const accountBalance = round2(initialBalance + totalAllIncome - totalAllExpense);

  // 2. Цілі та відкладені гроші
  const allocatedByGoal = new Map();
  for (const ga of goalAllocations) {
    const prev = allocatedByGoal.get(ga.goal_id) || 0;
    allocatedByGoal.set(ga.goal_id, round2(prev + Number(ga.amount || 0)));
  }

  const spentFromGoal = new Map();
  for (const tx of transactions) {
    if (tx.kind === 'expense' && tx.paid_from_goal_id) {
      const covered = tx.goal_covered_amount != null
        ? Number(tx.goal_covered_amount)
        : Number(tx.amount || 0);
      const prev = spentFromGoal.get(tx.paid_from_goal_id) || 0;
      spentFromGoal.set(tx.paid_from_goal_id, round2(prev + covered));
    }
  }

  let totalGoalsSaved = 0;
  const goalsComputed = goals.map((g) => {
    const allocated = allocatedByGoal.get(g.id) || 0;
    const spent = spentFromGoal.get(g.id) || 0;
    const savedAmount = round2(Math.max(0, allocated - spent));
    const targetAmount = round2(g.target_amount);
    const remainingToSave = round2(Math.max(0, targetAmount - savedAmount));
    const monthsLeft = monthsUntilDate(today, g.target_date);
    const monthlyNeeded = monthsLeft && remainingToSave > 0
      ? round2(Math.ceil((remainingToSave / monthsLeft) * 100) / 100)
      : 0;
    const progressPct = targetAmount > 0
      ? Math.min(100, Math.round((savedAmount / targetAmount) * 100))
      : 0;

    totalGoalsSaved = round2(totalGoalsSaved + savedAmount);
    return {
      ...g,
      savedAmount,
      targetAmount,
      remainingToSave,
      monthsLeft,
      monthlyNeeded,
      progressPct
    };
  });

  // 3. Обов'язкові платежі та борги (статус сплати за currentMonth і за viewMonth)
  const isRecurringPaidIn = (rpId, monthKey) =>
    transactions.some(
      (tx) =>
        tx.kind === 'expense' &&
        tx.recurring_payment_id === rpId &&
        (tx.billing_month || getMonthKey(tx.entry_date)) === monthKey
    );

  const isDebtPaidIn = (debtId, monthKey) =>
    transactions.some(
      (tx) =>
        tx.kind === 'expense' &&
        tx.debt_id === debtId &&
        (tx.billing_month || getMonthKey(tx.entry_date)) === monthKey
    );

  let unpaidPaymentsCurrentMonth = 0;
  const currentDay = Number(today.slice(8, 10)) || 1;
  const reminders = [];

  const recurringComputed = recurringPayments.map((rp) => {
    const paidCurrent = isRecurringPaidIn(rp.id, currentMonth);
    const paidView = isRecurringPaidIn(rp.id, viewMonth);
    const amt = round2(rp.amount);
    if (!paidCurrent) {
      unpaidPaymentsCurrentMonth = round2(unpaidPaymentsCurrentMonth + amt);
      const daysUntil = rp.due_day - currentDay;
      reminders.push({
        kind: 'recurring',
        id: rp.id,
        name: rp.name,
        amount: amt,
        dueDay: rp.due_day,
        daysUntil,
        isUrgent: daysUntil <= 5,
        categoryId: rp.category_id
      });
    }
    return {
      ...rp,
      amount: amt,
      paidCurrent,
      paidView
    };
  });

  let unpaidDebtsCurrentMonth = 0;
  let totalDebtRemaining = 0;

  const debtsComputed = debts.map((d) => {
    const remaining = round2(d.remaining_amount);
    const monthly = round2(d.monthly_payment);
    totalDebtRemaining = round2(totalDebtRemaining + remaining);

    const paidCurrent = isDebtPaidIn(d.id, currentMonth);
    const paidView = isDebtPaidIn(d.id, viewMonth);
    const expectedThisMonth = remaining > 0 ? Math.min(monthly, remaining) : 0;

    if (!paidCurrent && expectedThisMonth > 0) {
      unpaidDebtsCurrentMonth = round2(unpaidDebtsCurrentMonth + expectedThisMonth);
      const dueDay = d.due_day || 15;
      const daysUntil = dueDay - currentDay;
      reminders.push({
        kind: 'debt',
        id: d.id,
        name: d.name,
        amount: expectedThisMonth,
        dueDay,
        daysUntil,
        isUrgent: daysUntil <= 5,
        categoryId: d.category_id
      });
    }

    return {
      ...d,
      remaining_amount: remaining,
      monthly_payment: monthly,
      expectedThisMonth,
      paidCurrent,
      paidView
    };
  });

  reminders.sort((a, b) => a.dueDay - b.dueDay);

  const totalUnpaidThisMonth = round2(unpaidPaymentsCurrentMonth + unpaidDebtsCurrentMonth);

  // 4. ГОЛОВНА ЦИФРА: МОЖНА ВИТРАТИТИ
  const availableToSpend = round2(accountBalance - totalGoalsSaved - totalUnpaidThisMonth);

  // 5. Прийшло / пішло за вибраний місяць + порівняння з попереднім місяцем
  let monthIncome = 0;
  let monthExpense = 0;
  let monthDebtExpense = 0;
  let monthGoalExpense = 0;
  let prevMonthIncome = 0;
  let prevMonthExpense = 0;

  const catTotals = new Map();

  for (const tx of transactions) {
    const mKey = getMonthKey(tx.entry_date);
    const amt = round2(tx.amount);
    if (mKey === viewMonth) {
      if (tx.kind === 'income') {
        monthIncome = round2(monthIncome + amt);
      } else if (tx.kind === 'expense') {
        monthExpense = round2(monthExpense + amt);
        if (tx.debt_id) monthDebtExpense = round2(monthDebtExpense + amt);
        if (tx.paid_from_goal_id) {
          const cov = tx.goal_covered_amount != null ? round2(tx.goal_covered_amount) : amt;
          monthGoalExpense = round2(monthGoalExpense + cov);
        }
        const cid = tx.category_id || 0;
        catTotals.set(cid, round2((catTotals.get(cid) || 0) + amt));
      }
    } else if (mKey === prevMonth) {
      if (tx.kind === 'income') prevMonthIncome = round2(prevMonthIncome + amt);
      else if (tx.kind === 'expense') prevMonthExpense = round2(prevMonthExpense + amt);
    }
  }

  // 6. Топ-5 категорій витрат за вибраний місяць
  const catLookup = new Map(categories.map((c) => [c.id, c]));
  const sortedCats = Array.from(catTotals.entries())
    .map(([cid, amount]) => {
      const cat = catLookup.get(cid);
      return {
        categoryId: cid,
        name: cat ? cat.name : 'Інше',
        icon: cat ? cat.icon : '📦',
        amount
      };
    })
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 5);

  const maxCatAmount = sortedCats.length > 0 ? sortedCats[0].amount : 0;
  const top5Categories = sortedCats.map((item) => ({
    ...item,
    barPct: maxCatAmount > 0 ? Math.max(6, Math.round((item.amount / maxCatAmount) * 100)) : 0,
    sharePct: monthExpense > 0 ? Math.round((item.amount / monthExpense) * 100) : 0
  }));

  return {
    today,
    currentMonth,
    viewMonth,
    prevMonth,
    initialBalance,
    accountBalance,
    totalGoalsSaved,
    unpaidPaymentsCurrentMonth,
    unpaidDebtsCurrentMonth,
    totalUnpaidThisMonth,
    availableToSpend,
    monthIncome,
    monthExpense,
    monthDebtExpense,
    monthGoalExpense,
    prevMonthIncome,
    prevMonthExpense,
    incomeDiffPrev: round2(monthIncome - prevMonthIncome),
    expenseDiffPrev: round2(monthExpense - prevMonthExpense),
    top5Categories,
    goalsComputed,
    debtsComputed,
    recurringComputed,
    totalDebtRemaining,
    reminders
  };
}

/**
 * Експорт усіх операцій (доходи, витрати та відкладання у цілі) у CSV з BOM для Excel / Numbers.
 */
export function generateCSV(state) {
  const categories = new Map((state.categories || []).map((c) => [c.id, c.name]));
  const members = new Map((state.members || []).map((m) => [m.user_id, m.display_name]));
  const goals = new Map((state.goals || []).map((g) => [g.id, g.name]));
  const debts = new Map((state.debts || []).map((d) => [d.id, d.name]));
  const recurring = new Map((state.recurringPayments || []).map((r) => [r.id, r.name]));

  const rows = [
    ['Дата', 'Тип', 'Сума (€)', 'Категорія / Ціль', 'Хто', 'Джерело / Прив\'язка', 'Нотатка']
  ];

  const items = [];

  for (const tx of state.transactions || []) {
    let linkInfo = '';
    if (tx.paid_from_goal_id) {
      linkInfo = `Оплачено з цілі: ${goals.get(tx.paid_from_goal_id) || ''} (${tx.goal_covered_amount ?? tx.amount} €)`;
    } else if (tx.debt_id) {
      linkInfo = `Борг: ${debts.get(tx.debt_id) || ''}`;
    } else if (tx.recurring_payment_id) {
      linkInfo = `Обов'язковий платіж: ${recurring.get(tx.recurring_payment_id) || ''}`;
    }

    items.push({
      date: tx.entry_date,
      created: tx.created_at || '',
      row: [
        tx.entry_date,
        tx.kind === 'income' ? 'Дохід' : 'Витрата',
        (tx.kind === 'income' ? Number(tx.amount) : -Number(tx.amount)).toFixed(2).replace('.', ','),
        categories.get(tx.category_id) || 'Інше',
        members.get(tx.who_user_id) || '',
        linkInfo,
        tx.note || ''
      ]
    });
  }

  for (const ga of state.goalAllocations || []) {
    const amt = Number(ga.amount || 0);
    items.push({
      date: ga.entry_date,
      created: ga.created_at || '',
      row: [
        ga.entry_date,
        amt >= 0 ? 'Відкладено на ціль' : 'Повернено з цілі',
        amt.toFixed(2).replace('.', ','),
        goals.get(ga.goal_id) || 'Ціль',
        members.get(ga.who_user_id) || '',
        'Залишається на рахунку',
        ga.note || ''
      ]
    });
  }

  items.sort((a, b) => (b.date + b.created).localeCompare(a.date + a.created));
  for (const it of items) rows.push(it.row);

  const escapeCell = (val) => {
    const s = String(val ?? '');
    if (s.includes(';') || s.includes('"') || s.includes('\n')) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };

  return '\uFEFF' + rows.map((r) => r.map(escapeCell).join(';')).join('\r\n');
}
