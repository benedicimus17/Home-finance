/**
 * Чисте математичне ядро Home-finance.
 * Усі грошові операції виконуються ВИКЛЮЧНО у цілих центах (integer cents).
 * Без побічних ефектів і без зовнішніх залежностей.
 */

export const ENVELOPE_META = {
  self_vlad: { key: 'self_vlad', label: 'Собі', shortLabel: 'Собі (Влад)', color: '#56708A', icon: 'wallet', isPersonal: true },
  self_partner: { key: 'self_partner', label: 'Собі', shortLabel: 'Собі (Партнерка)', color: '#56708A', icon: 'wallet', isPersonal: true },
  fixed: { key: 'fixed', label: 'Фіксовані', shortLabel: 'Фіксовані', color: '#4F5A65', icon: 'home', isPersonal: false },
  food: { key: 'food', label: 'Їжа', shortLabel: 'Їжа', color: '#4B8B6B', icon: 'cart', isPersonal: false },
  fuel: { key: 'fuel', label: 'Пальне', shortLabel: 'Пальне', color: '#C78338', icon: 'fuel', isPersonal: false },
  annual: { key: 'annual', label: 'Річні', shortLabel: 'Річні', color: '#7F687E', icon: 'calendar', isPersonal: false },
  reserve: { key: 'reserve', label: 'Запас', shortLabel: 'Запас', color: '#2F7068', icon: 'shield', isPersonal: false },
  remaining: { key: 'remaining', label: 'Лишається на місяць', shortLabel: 'Лишається', color: '#1F6B48', icon: 'spark', isPersonal: false }
};

export const DEFAULT_BUDGET_RULES = {
  selfPercentMin: 15,
  partnerSelfPercent: 15,
  partnerFoodCapCents: 40000, // 400,00 €
  switchMonth: '2027-04',
  vladPlanBeforeSwitch: {
    fixedCents: 102278, // 1 022,78 €
    annualCents: 20000, // 200,00 €
    fuelCents: 20000,   // 200,00 €
    reserveCents: 0     // 0,00 €
  },
  vladPlanFromSwitch: {
    fixedCents: 102278, // 1 022,78 €
    annualCents: 10000, // 100,00 €
    fuelCents: 20000,   // 200,00 €
    reserveCents: 10000 // 100,00 €
  },
  useDynamicFixedTotal: true,
  reserveGoalCents: 100000,   // 1 000,00 €
  unplannedLimitCents: 5000,  // 50,00 €
  annualWarningMonths: 2
};

export const DEFAULT_FIXED_PAYMENTS = [
  { name: 'Іпотека', amountCents: 40617, due_day: 10, rollover_unused: false, interval_months: 1, start_month: '2027-01', duration_months: null, linkedDebt: true },
  { name: 'Позика за авто', amountCents: 16000, due_day: 15, rollover_unused: false, interval_months: 1, start_month: '2027-01', duration_months: null, linkedDebt: true },
  { name: 'Зуби', amountCents: 13000, due_day: 18, rollover_unused: false, interval_months: 1, start_month: '2027-01', duration_months: 24, linkedDebt: true },
  { name: 'Світло', amountCents: 10000, due_day: 20, rollover_unused: true, interval_months: 1, start_month: '2027-01', duration_months: null, linkedDebt: false },
  { name: 'Yoigo', amountCents: 6490, due_day: 5, rollover_unused: false, interval_months: 1, start_month: '2027-01', duration_months: null, linkedDebt: false },
  { name: 'Derrama', amountCents: 5102, due_day: 22, rollover_unused: false, interval_months: 1, start_month: '2027-01', duration_months: null, linkedDebt: false },
  { name: 'Comunidad', amountCents: 4730, due_day: 1, rollover_unused: false, interval_months: 1, start_month: '2027-01', duration_months: null, linkedDebt: false },
  { name: 'Страховки: дім і життя', amountCents: 4089, due_day: 25, rollover_unused: false, interval_months: 1, start_month: '2027-01', duration_months: null, linkedDebt: false },
  { name: 'Вода', amountCents: 2250, due_day: 28, rollover_unused: true, interval_months: 2, start_month: '2027-01', duration_months: null, linkedDebt: false }
];

export const DEFAULT_ANNUAL_PAYMENTS = [
  { name: 'Страховка авто', amount_cents: 20000, due_months: [1, 2, 3], is_active: true },
  { name: 'IBI', amount_cents: 10000, due_months: [4, 9], is_active: true },
  { name: 'Подарунки', amount_cents: 20000, due_months: [12], is_active: true },
  { name: 'Податок на авто', amount_cents: 15000, due_months: [], is_active: true },
  { name: 'ITV', amount_cents: 5000, due_months: [], is_active: true }
];

const MONTH_NAMES = [
  'Січень', 'Лютий', 'Березень', 'Квітень', 'Травень', 'Червень',
  'Липень', 'Серпень', 'Вересень', 'Жовтень', 'Листопад', 'Грудень'
];

const MONTH_NAMES_GENITIVE_SHORT = [
  'січ.', 'лют.', 'бер.', 'квіт.', 'трав.', 'черв.',
  'лип.', 'серп.', 'вер.', 'жовт.', 'лист.', 'груд.'
];

/**
 * Безпечно переводить євро (число або рядок типу "1 022,78" / "40.5") у цілі центи.
 */
export function toCents(val) {
  if (val === null || val === undefined || val === '') return 0;
  if (typeof val === 'number') {
    if (!Number.isFinite(val)) return 0;
    return Math.round((val + Number.EPSILON * Math.sign(val || 1)) * 100);
  }
  let s = String(val).replace(/[\s\u00a0€]/g, '');
  if (!s) return 0;

  const hasComma = s.includes(',');
  const hasDot = s.includes('.');

  if (hasComma && hasDot) {
    // Визначаємо, який символ є десятковим роздільником (той, що останній)
    if (s.lastIndexOf(',') > s.lastIndexOf('.')) {
      s = s.replace(/\./g, '').replace(',', '.');
    } else {
      s = s.replace(/,/g, '');
    }
  } else if (hasComma) {
    const parts = s.split(',');
    if (parts.length === 2 && parts[1].length <= 2) {
      s = `${parts[0]}.${parts[1]}`;
    } else {
      s = parts.join('');
    }
  } else if (hasDot) {
    const parts = s.split('.');
    // Європейський роздільник тисяч, наприклад "1.200"
    if (parts.length > 2 || (parts.length === 2 && parts[1].length === 3 && /^\d+$/.test(parts[0]))) {
      s = parts.join('');
    }
  }

  const num = Number(s);
  if (!Number.isFinite(num)) return 0;
  return Math.round((num + Number.EPSILON * Math.sign(num || 1)) * 100);
}

export function fromCents(cents) {
  const c = Math.round(Number(cents) || 0);
  return c / 100;
}

export function normalizeBudgetRules(raw = {}) {
  const src = raw && typeof raw === 'object' ? raw : {};
  return {
    ...DEFAULT_BUDGET_RULES,
    ...src,
    vladPlanBeforeSwitch: {
      ...DEFAULT_BUDGET_RULES.vladPlanBeforeSwitch,
      ...(src.vladPlanBeforeSwitch || {})
    },
    vladPlanFromSwitch: {
      ...DEFAULT_BUDGET_RULES.vladPlanFromSwitch,
      ...(src.vladPlanFromSwitch || {})
    }
  };
}

function addSpacesThousands(intStr) {
  return intStr.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}

/**
 * Розбиває суму в центах на знак, цілі євро та центи для виразної типографіки.
 */
export function splitEuroCentsParts(cents, { forceDecimals = true } = {}) {
  const c = Math.round(Number(cents) || 0);
  const sign = c < 0 ? '−' : '';
  const abs = Math.abs(c);
  const whole = Math.floor(abs / 100);
  const frac = abs % 100;
  const wholeStr = addSpacesThousands(String(whole));
  const decStr = (!forceDecimals && frac === 0) ? ' €' : `,${String(frac).padStart(2, '0')} €`;
  return { sign, wholeStr, decStr, whole, frac, isNegative: c < 0 };
}

export function formatEuroCents(cents, { showPlus = false, forceDecimals = false } = {}) {
  const c = Math.round(Number(cents) || 0);
  const abs = Math.abs(c);
  const whole = Math.floor(abs / 100);
  const frac = abs % 100;
  const wholeStr = addSpacesThousands(String(whole));
  const numStr = (forceDecimals || frac !== 0)
    ? `${wholeStr},${String(frac).padStart(2, '0')}`
    : wholeStr;
  if (c < 0) return `−${numStr} €`;
  if (c > 0 && showPlus) return `+${numStr} €`;
  return `${numStr} €`;
}

export function getMonthKey(dateStr) {
  if (!dateStr) return '';
  return String(dateStr).slice(0, 7);
}

export function shiftMonth(monthKey, delta) {
  const [y, m] = String(monthKey).split('-').map(Number);
  const d = new Date(Date.UTC(y, (m || 1) - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

export function monthDiff(fromMonthKey, toMonthKey) {
  const [y1, m1] = String(fromMonthKey).split('-').map(Number);
  const [y2, m2] = String(toMonthKey).split('-').map(Number);
  return (y2 - y1) * 12 + (m2 - m1);
}

export function daysInMonth(monthKey) {
  const [y, m] = String(monthKey).split('-').map(Number);
  return new Date(Date.UTC(y, m || 1, 0)).getUTCDate();
}

export function formatMonthTitle(monthKey) {
  const [y, m] = String(monthKey).split('-').map(Number);
  return `${MONTH_NAMES[(m || 1) - 1]} ${y}`;
}

export function formatShortMonthGenitive(monthKey) {
  const [, m] = String(monthKey).split('-').map(Number);
  return MONTH_NAMES_GENITIVE_SHORT[(m || 1) - 1];
}

export function getMonthNumber(monthKey) {
  const [, m] = String(monthKey).split('-').map(Number);
  return m || 1;
}

/**
 * Перевіряє, чи активний фіксований платіж у заданому місяці
 * (враховує start_month і duration_months, напр. «Зуби» на 24 місяці).
 */
export function isFixedPaymentActiveInMonth(rp, monthKey) {
  if (!rp || rp.is_active === false) return false;
  if (rp.start_month) {
    const diff = monthDiff(rp.start_month, monthKey);
    if (diff < 0) return false;
    if (rp.duration_months != null && diff >= Number(rp.duration_months)) {
      return false;
    }
  }
  return true;
}

export function getRecurringAmountCents(rp) {
  if (rp.amount_cents != null) return Math.round(Number(rp.amount_cents) || 0);
  return toCents(rp.amount);
}

export function getPlanForMonth(monthKey, rules = DEFAULT_BUDGET_RULES) {
  const r = normalizeBudgetRules(rules);
  const isFromSwitch = String(monthKey) >= String(r.switchMonth);
  return isFromSwitch ? r.vladPlanFromSwitch : r.vladPlanBeforeSwitch;
}

/**
 * Розрахунок розподілу доходу при надходженні (у цілих центах).
 * Підтримує:
 * - первинного отримувача ('primary' = Влад): 15% (не нижче) собі → Фіксовані → Річні → Пальне → Запас → Лишається
 * - другого отримувача ('partner' = Партнерка): 15% їй → Їжа до 400 €/міс → решта в Запас
 * - повторний дохід за той самий місяць (дозаповнює лише те, що ще не заповнено)
 * - звіт про нестачу (shortfalls), якщо суми забракло
 */
export function previewIncomeDistribution({
  amountCents,
  role = 'primary',
  monthKey,
  alreadyAllocatedMonth = {},
  rules = DEFAULT_BUDGET_RULES,
  activeFixedTotalCents = null
}) {
  const totalCents = Math.max(0, Math.round(Number(amountCents) || 0));
  const r = normalizeBudgetRules(rules);
  const already = alreadyAllocatedMonth || {};
  const allocations = [];
  const shortfalls = [];

  if (totalCents === 0) {
    return { allocations, shortfalls, totalCents: 0, role, monthKey };
  }

  let left = totalCents;

  if (role === 'partner') {
    const pct = Math.max(0, Number(r.partnerSelfPercent) || 0);
    const selfCents = Math.min(left, Math.round((totalCents * pct) / 100));
    left -= selfCents;
    allocations.push({
      envelopeKey: 'self_partner',
      label: `Собі (Партнерка, ${pct}%)`,
      amountCents: selfCents,
      targetCents: selfCents,
      alreadyFilledCents: Math.max(0, Math.round(Number(already.self_partner) || 0))
    });

    const foodCap = Math.max(0, Math.round(Number(r.partnerFoodCapCents) || 0));
    const foodAlready = Math.max(0, Math.round(Number(already.food) || 0));
    const foodNeed = Math.max(0, foodCap - foodAlready);
    const foodAlloc = Math.min(left, foodNeed);
    left -= foodAlloc;
    allocations.push({
      envelopeKey: 'food',
      label: 'Їжа',
      amountCents: foodAlloc,
      targetCents: foodCap,
      alreadyFilledCents: foodAlready
    });
    if (foodAlloc < foodNeed) {
      shortfalls.push({
        envelopeKey: 'food',
        label: 'Їжа',
        missingCents: foodNeed - foodAlloc
      });
    }

    const reserveAlloc = left;
    allocations.push({
      envelopeKey: 'reserve',
      label: 'Запас',
      amountCents: reserveAlloc,
      targetCents: null,
      alreadyFilledCents: Math.max(0, Math.round(Number(already.reserve) || 0))
    });

    return { allocations, shortfalls, totalCents, role, monthKey };
  }

  // Primary (Влад): мінімум 15% собі
  const minSelfPct = Math.max(15, Number(r.selfPercentMin) || 15);
  const selfCents = Math.min(left, Math.round((totalCents * minSelfPct) / 100));
  left -= selfCents;
  allocations.push({
    envelopeKey: 'self_vlad',
    label: `Собі (${minSelfPct}%)`,
    amountCents: selfCents,
    targetCents: selfCents,
    alreadyFilledCents: Math.max(0, Math.round(Number(already.self_vlad) || 0))
  });

  const plan = getPlanForMonth(monthKey, r);
  const fixedTarget = (r.useDynamicFixedTotal && activeFixedTotalCents != null)
    ? Math.max(0, Math.round(Number(activeFixedTotalCents) || 0))
    : Math.max(0, Math.round(Number(plan.fixedCents) || 0));

  const queue = [
    { key: 'fixed', label: 'Фіксовані', target: fixedTarget },
    { key: 'annual', label: 'Річні', target: Math.max(0, Math.round(Number(plan.annualCents) || 0)) },
    { key: 'fuel', label: 'Пальне', target: Math.max(0, Math.round(Number(plan.fuelCents) || 0)) },
    { key: 'reserve', label: 'Запас', target: Math.max(0, Math.round(Number(plan.reserveCents) || 0)) }
  ];

  for (const step of queue) {
    const alreadyFilled = Math.max(0, Math.round(Number(already[step.key]) || 0));
    const need = Math.max(0, step.target - alreadyFilled);
    const put = Math.min(left, need);
    left -= put;
    allocations.push({
      envelopeKey: step.key,
      label: step.label,
      amountCents: put,
      targetCents: step.target,
      alreadyFilledCents: alreadyFilled
    });
    if (put < need) {
      shortfalls.push({
        envelopeKey: step.key,
        label: step.label,
        missingCents: need - put
      });
    }
  }

  allocations.push({
    envelopeKey: 'remaining',
    label: 'Лишається на місяць',
    amountCents: left,
    targetCents: null,
    alreadyFilledCents: Math.max(0, Math.round(Number(already.remaining) || 0))
  });

  return { allocations, shortfalls, totalCents, role, monthKey };
}

/**
 * Радіальний циферблат (правка #3):
 * циферблат = лишилось / сума на початку місяця.
 * 248,72 / 277,22 = 90% = 43 поділки з 48. Нуль або мінус = 0.
 */
export function computeDialTicks(remainingCents, startOfMonthRemainingCents, totalTicks = 48) {
  const rem = Math.round(Number(remainingCents) || 0);
  const start = Math.round(Number(startOfMonthRemainingCents) || 0);
  if (rem <= 0 || start <= 0) {
    return { pct: 0, litTicks: 0, totalTicks };
  }
  const ratio = Math.min(1, rem / start);
  return {
    pct: Math.round(ratio * 100),
    litTicks: Math.round(totalTicks * ratio),
    totalTicks
  };
}

/**
 * Статус-світлофор темпу витрат і денний/тижневий ліміт у цілих центах.
 */
export function computePaceStatus({ remainingCents, startOfMonthRemainingCents, viewMonth, todayStr }) {
  const rem = Math.round(Number(remainingCents) || 0);
  const start = Math.round(Number(startOfMonthRemainingCents) || 0);
  const currentMonth = getMonthKey(todayStr);
  const totalDays = daysInMonth(viewMonth);
  const currentDay = Number(String(todayStr).slice(8, 10)) || 1;

  let daysLeft = totalDays;
  if (viewMonth === currentMonth) {
    daysLeft = Math.max(1, totalDays - currentDay + 1);
  } else if (viewMonth < currentMonth) {
    daysLeft = 1;
  }

  const perDayCents = rem > 0 ? Math.floor(rem / daysLeft) : 0;
  const weeksLeft = Math.max(1, Math.ceil(daysLeft / 7));
  const perWeekCents = rem > 0 ? Math.floor(rem / weeksLeft) : 0;
  const plannedDailyCents = start > 0 ? Math.floor(start / totalDays) : 0;

  let status = 'green';
  let label = 'У нормі';

  if (rem <= 0) {
    status = 'red';
    label = 'Стоп';
  } else if (start > 0 && rem * 10 < start && daysLeft >= 5) {
    status = 'red';
    label = 'Стоп';
  } else if (
    start > 0 &&
    ((plannedDailyCents > 0 && perDayCents * 100 < plannedDailyCents * 80) ||
      rem * 100 < start * 20)
  ) {
    status = 'yellow';
    label = 'Зашвидко';
  }

  return {
    status,
    label,
    daysInMonth: totalDays,
    daysLeft,
    weeksLeft,
    perDayCents,
    perWeekCents,
    plannedDailyCents
  };
}

/**
 * Форматування підпису конверта (правка #5):
 * для «Їжі» при перевитраті — «Перевитрата X €» без «−X / 400».
 */
export function formatEnvelopeValueDisplay(env) {
  if (!env) return { text: '0 €', isOverspend: false };
  if (env.key === 'food' && env.balanceCents < 0) {
    return {
      text: `Перевитрата ${formatEuroCents(Math.abs(env.balanceCents))}`,
      isOverspend: true
    };
  }
  if (env.capCents && env.capCents > 0) {
    return {
      text: `${formatEuroCents(env.balanceCents)} / ${formatEuroCents(env.capCents)}`,
      isOverspend: env.balanceCents < 0
    };
  }
  return {
    text: formatEuroCents(env.balanceCents),
    isOverspend: env.balanceCents < 0
  };
}

function getTxEnvelopeKey(tx) {
  if (tx.envelope_key) return tx.envelope_key;
  if (tx.recurring_payment_id || tx.debt_id) return 'fixed';
  if (tx.annual_payment_id) return 'annual';
  return 'remaining';
}

function getMemberRole(member) {
  if (!member) return 'primary';
  if (member.income_role === 'partner') return 'partner';
  if (member.income_role === 'primary') return 'primary';
  return Number(member.slot) === 2 ? 'partner' : 'primary';
}

/**
 * Головний розрахунок стану бюджету на вибраний місяць (у цілих центах).
 */
export function computeFinancialState(state, selectedMonth, todayStr, activeUserId = null) {
  const today = todayStr || new Date().toISOString().slice(0, 10);
  const currentMonth = getMonthKey(today);
  const viewMonth = selectedMonth || currentMonth;
  const prevMonth = shiftMonth(viewMonth, -1);
  const rules = normalizeBudgetRules(state.settings?.budget_rules);

  const members = state.members || [];
  const activeMember = members.find((m) => m.user_id === activeUserId) || members[0] || null;
  const activeRole = getMemberRole(activeMember);
  const activePersonalKey = activeRole === 'partner' ? 'self_partner' : 'self_vlad';

  const recurringPayments = (state.recurringPayments || []).filter((rp) => rp.is_active !== false);
  const debts = (state.debts || []).filter((d) => d.is_active !== false);
  const annualPayments = (state.annualPayments || []).filter((ap) => ap.is_active !== false);
  const transactions = state.transactions || [];
  const incomeAllocations = state.incomeAllocations || [];

  // Індексуємо транзакції, відсікаючи майбутні доходи (TASK.md п. 6)
  const txById = new Map();
  const futureIncomes = [];
  let futureIncomeCents = 0;

  for (const tx of transactions) {
    txById.set(tx.id, tx);
    if (tx.kind === 'income' && String(tx.entry_date) > today) {
      futureIncomes.push(tx);
      futureIncomeCents += toCents(tx.amount);
    }
  }

  const isEffectiveIncomeTx = (tx) => tx && tx.kind === 'income' && String(tx.entry_date) <= today;

  // Розподіли доходів по місяцях (лише чинні доходи, entry_date <= today)
  const allocatedByMonth = new Map();
  const cumulativeAllocated = {
    self_vlad: 0,
    self_partner: 0,
    fixed: 0,
    food: 0,
    fuel: 0,
    annual: 0,
    reserve: 0,
    remaining: 0
  };

  for (const alloc of incomeAllocations) {
    const parentTx = txById.get(alloc.transaction_id);
    if (parentTx && !isEffectiveIncomeTx(parentTx)) continue;
    const mKey = alloc.billing_month || (parentTx ? getMonthKey(parentTx.entry_date) : '');
    const cents = Math.round(Number(alloc.amount_cents) || 0);
    const env = alloc.envelope_key;

    if (mKey) {
      if (!allocatedByMonth.has(mKey)) {
        allocatedByMonth.set(mKey, {});
      }
      const mObj = allocatedByMonth.get(mKey);
      mObj[env] = (mObj[env] || 0) + cents;
    }

    if (mKey <= viewMonth && Object.prototype.hasOwnProperty.call(cumulativeAllocated, env)) {
      cumulativeAllocated[env] += cents;
    }
  }

  // Витрати по місяцях і накопичувально до viewMonth
  const spentMonth = {};
  const spentCumulative = {
    self_vlad: 0,
    self_partner: 0,
    fixed: 0,
    food: 0,
    fuel: 0,
    annual: 0,
    reserve: 0,
    remaining: 0
  };

  let monthIncomeCents = 0;
  let monthExpenseCents = 0;
  const unplannedThisMonth = { count: 0, totalCents: 0 };
  const unplannedPrevMonth = { count: 0, totalCents: 0 };

  // Найперший активний місяць для чесного визначення «Прострочено»
  let earliestActiveMonth = null;
  const registerMonth = (mk) => {
    if (!mk) return;
    if (!earliestActiveMonth || mk < earliestActiveMonth) earliestActiveMonth = mk;
  };

  for (const tx of transactions) {
    const mKey = tx.billing_month || getMonthKey(tx.entry_date);
    const cents = toCents(tx.amount);

    if (tx.kind === 'income') {
      if (!isEffectiveIncomeTx(tx)) continue;
      registerMonth(mKey);
      if (mKey === viewMonth) monthIncomeCents += cents;
      continue;
    }

    if (tx.kind === 'expense') {
      registerMonth(mKey);
      const env = getTxEnvelopeKey(tx);

      if (mKey === viewMonth) {
        monthExpenseCents += cents;
        spentMonth[env] = (spentMonth[env] || 0) + cents;
        if (tx.is_unplanned) {
          unplannedThisMonth.count += 1;
          unplannedThisMonth.totalCents += cents;
        }
      } else if (mKey === prevMonth && tx.is_unplanned) {
        unplannedPrevMonth.count += 1;
        unplannedPrevMonth.totalCents += cents;
      }

      if (mKey <= viewMonth && Object.prototype.hasOwnProperty.call(spentCumulative, env)) {
        spentCumulative[env] += cents;
      }
    }
  }

  const alreadyAllocatedViewMonth = allocatedByMonth.get(viewMonth) || {};
  const planView = getPlanForMonth(viewMonth, rules);

  // Баланси конвертів
  const startOfMonthRemainingCents = Math.max(0, alreadyAllocatedViewMonth.remaining || 0);
  const remainingCents = (alreadyAllocatedViewMonth.remaining || 0) - (spentMonth.remaining || 0);

  const foodAllocatedView = alreadyAllocatedViewMonth.food || 0;
  const foodCapCents = Math.max(0, rules.partnerFoodCapCents || 40000);
  const foodBalanceCents = foodAllocatedView - (spentMonth.food || 0);

  const fuelAllocatedView = alreadyAllocatedViewMonth.fuel || 0;
  const fuelCapCents = Math.max(0, planView.fuelCents || 20000);
  const fuelBalanceCents = fuelAllocatedView - (spentMonth.fuel || 0);

  const selfVladBalanceCents = cumulativeAllocated.self_vlad - spentCumulative.self_vlad;
  const selfPartnerBalanceCents = cumulativeAllocated.self_partner - spentCumulative.self_partner;
  const activeSelfBalanceCents = activePersonalKey === 'self_partner'
    ? selfPartnerBalanceCents
    : selfVladBalanceCents;

  const fixedBalanceCents = (alreadyAllocatedViewMonth.fixed || 0) - (spentMonth.fixed || 0);
  const annualBalanceCents = cumulativeAllocated.annual - spentCumulative.annual;
  const reserveBalanceCents = cumulativeAllocated.reserve - spentCumulative.reserve;
  const reserveGoalCents = Math.max(0, rules.reserveGoalCents || 100000);
  const travelExcessCents = Math.max(0, reserveBalanceCents - reserveGoalCents);

  // Список 5 конвертів для Головного екрана
  const homeEnvelopes = [
    {
      key: activePersonalKey,
      displayKey: 'self',
      label: 'Собі',
      color: '#56708A',
      icon: 'wallet',
      balanceCents: activeSelfBalanceCents,
      capCents: null,
      progressPct: activeSelfBalanceCents > 0 ? 100 : 0,
      isOverspend: activeSelfBalanceCents < 0
    },
    {
      key: 'food',
      displayKey: 'food',
      label: 'Їжа',
      color: '#4B8B6B',
      icon: 'cart',
      balanceCents: foodBalanceCents,
      capCents: foodCapCents,
      progressPct: foodBalanceCents > 0 ? Math.min(100, Math.round((foodBalanceCents / foodCapCents) * 100)) : 0,
      isOverspend: foodBalanceCents < 0
    },
    {
      key: 'fuel',
      displayKey: 'fuel',
      label: 'Пальне',
      color: '#C78338',
      icon: 'fuel',
      balanceCents: fuelBalanceCents,
      capCents: fuelCapCents,
      progressPct: fuelBalanceCents > 0 ? Math.min(100, Math.round((fuelBalanceCents / fuelCapCents) * 100)) : 0,
      isOverspend: fuelBalanceCents < 0
    },
    {
      key: 'annual',
      displayKey: 'annual',
      label: 'Річні',
      color: '#7F687E',
      icon: 'calendar',
      balanceCents: annualBalanceCents,
      capCents: null,
      progressPct: annualBalanceCents > 0 ? 100 : 0,
      isOverspend: annualBalanceCents < 0
    },
    {
      key: 'reserve',
      displayKey: 'reserve',
      label: 'Запас',
      color: '#2F7068',
      icon: 'shield',
      balanceCents: reserveBalanceCents,
      capCents: reserveGoalCents,
      progressPct: reserveBalanceCents > 0 ? Math.min(100, Math.round((reserveBalanceCents / reserveGoalCents) * 100)) : 0,
      isOverspend: reserveBalanceCents < 0,
      travelExcessCents
    }
  ].map((env) => ({
    ...env,
    displayText: formatEnvelopeValueDisplay(env).text
  }));

  // Перевірка оплати фіксованого / боргового / річного платежу за конкретний місяць
  const isRecurringPaidIn = (rpId, mKey) =>
    transactions.some(
      (tx) =>
        tx.kind === 'expense' &&
        tx.recurring_payment_id === rpId &&
        (tx.billing_month || getMonthKey(tx.entry_date)) === mKey
    );

  const isDebtPaidIn = (debtId, mKey) =>
    transactions.some(
      (tx) =>
        tx.kind === 'expense' &&
        tx.debt_id === debtId &&
        (tx.billing_month || getMonthKey(tx.entry_date)) === mKey
    );

  const isAnnualPaidIn = (apId, mKey) =>
    transactions.some(
      (tx) =>
        tx.kind === 'expense' &&
        tx.annual_payment_id === apId &&
        (tx.billing_month || getMonthKey(tx.entry_date)) === mKey
    );

  // Борги, які вже прив'язані до Фіксованих (щоб не було подвійного списання!)
  const linkedDebtIds = new Set(
    recurringPayments.filter((rp) => rp.debt_id != null).map((rp) => rp.debt_id)
  );

  // Активні фіксовані платежі за viewMonth + перенос залишку Світла й Води
  const activeFixedView = [];
  let activeFixedTotalCents = 0;
  const rolloverBalances = [];

  for (const rp of recurringPayments) {
    const activeInView = isFixedPaymentActiveInMonth(rp, viewMonth);
    const amountCents = getRecurringAmountCents(rp);
    const paidView = isRecurringPaidIn(rp.id, viewMonth);
    const paidCurrent = isRecurringPaidIn(rp.id, currentMonth);

    if (activeInView) {
      activeFixedTotalCents += amountCents;
    }

    let rolloverBalanceCents = 0;
    if (rp.rollover_unused && activeInView) {
      const startM = rp.start_month || earliestActiveMonth || viewMonth;
      const startCap = startM <= viewMonth ? startM : viewMonth;
      const elapsedMonths = Math.max(1, monthDiff(startCap, viewMonth) + 1);
      const accruedTotal = elapsedMonths * amountCents;
      const paidTotal = transactions
        .filter(
          (tx) =>
            tx.kind === 'expense' &&
            tx.recurring_payment_id === rp.id &&
            (tx.billing_month || getMonthKey(tx.entry_date)) >= startCap &&
            (tx.billing_month || getMonthKey(tx.entry_date)) <= viewMonth
        )
        .reduce((s, tx) => s + toCents(tx.amount), 0);
      rolloverBalanceCents = accruedTotal - paidTotal;
      rolloverBalances.push({
        id: rp.id,
        name: rp.name,
        monthlyCents: amountCents,
        intervalMonths: Number(rp.interval_months) || 1,
        balanceCents: rolloverBalanceCents
      });
    }

    const monthsRemaining = (rp.start_month && rp.duration_months != null)
      ? Math.max(0, Number(rp.duration_months) - Math.max(0, monthDiff(rp.start_month, viewMonth)))
      : null;

    activeFixedView.push({
      ...rp,
      amountCents,
      activeInView,
      paidView,
      paidCurrent,
      rolloverBalanceCents,
      monthsRemaining
    });
  }

  // Борги (загальний залишок; окремо позначаємо ті, що вже всередині «Фіксованих»)
  let totalDebtRemainingCents = 0;
  const debtsComputed = debts.map((d) => {
    const remainingCents = toCents(d.remaining_amount);
    const monthlyCents = toCents(d.monthly_payment);
    totalDebtRemainingCents += remainingCents;
    const isLinkedToFixed = linkedDebtIds.has(d.id);
    const paidView = isDebtPaidIn(d.id, viewMonth);
    const paidCurrent = isDebtPaidIn(d.id, currentMonth);
    const expectedThisMonthCents = remainingCents > 0 ? Math.min(monthlyCents, remainingCents) : 0;

    return {
      ...d,
      remainingCents,
      monthlyCents,
      expectedThisMonthCents,
      isLinkedToFixed,
      paidView,
      paidCurrent
    };
  });

  // Прострочені з попереднього місяця (завжди першими!)
  const overduePayments = [];
  const viewPrevMonth = shiftMonth(viewMonth, -1);
  if (earliestActiveMonth && viewPrevMonth >= earliestActiveMonth) {
    for (const rp of recurringPayments) {
      if (!isFixedPaymentActiveInMonth(rp, viewPrevMonth)) continue;
      const isBimonthlySkip = (Number(rp.interval_months) || 1) === 2 &&
        rp.start_month && monthDiff(rp.start_month, viewPrevMonth) % 2 === 0;
      if (isBimonthlySkip) continue;
      if (!isRecurringPaidIn(rp.id, viewPrevMonth)) {
        const amtCents = getRecurringAmountCents(rp) * (Number(rp.interval_months) || 1);
        overduePayments.push({
          kind: 'recurring',
          id: rp.id,
          debtId: rp.debt_id || null,
          name: rp.name,
          amountCents: amtCents,
          dueDay: rp.due_day || 1,
          billingMonth: viewPrevMonth,
          dateLabel: `${formatShortMonthGenitive(viewPrevMonth)}`,
          isOverdue: true,
          envelopeKey: 'fixed'
        });
      }
    }

    for (const d of debtsComputed) {
      if (d.isLinkedToFixed || d.expectedThisMonthCents <= 0) continue;
      if (!isDebtPaidIn(d.id, viewPrevMonth)) {
        overduePayments.push({
          kind: 'debt',
          id: d.id,
          debtId: d.id,
          name: d.name,
          amountCents: d.expectedThisMonthCents,
          dueDay: d.due_day || 15,
          billingMonth: viewPrevMonth,
          dateLabel: `${formatShortMonthGenitive(viewPrevMonth)}`,
          isOverdue: true,
          envelopeKey: 'fixed'
        });
      }
    }

    const prevMonthNum = getMonthNumber(viewPrevMonth);
    for (const ap of annualPayments) {
      if (!(ap.due_months || []).includes(prevMonthNum)) continue;
      if (!isAnnualPaidIn(ap.id, viewPrevMonth)) {
        overduePayments.push({
          kind: 'annual',
          id: ap.id,
          name: ap.name,
          amountCents: Math.round(Number(ap.amount_cents) || 0),
          dueDay: 1,
          billingMonth: viewPrevMonth,
          dateLabel: `${formatShortMonthGenitive(viewPrevMonth)}`,
          isOverdue: true,
          envelopeKey: 'annual'
        });
      }
    }
  }
  overduePayments.sort((a, b) => a.dueDay - b.dueDay);

  // Платежі вибраного місяця (несплачені + сплачені)
  const monthBills = [];
  const viewMonthNum = getMonthNumber(viewMonth);
  const viewShort = formatShortMonthGenitive(viewMonth);

  for (const rp of activeFixedView) {
    if (!rp.activeInView) continue;
    monthBills.push({
      kind: 'recurring',
      id: rp.id,
      debtId: rp.debt_id || null,
      name: rp.name,
      amountCents: rp.amountCents,
      dueDay: rp.due_day || 1,
      billingMonth: viewMonth,
      dateLabel: `${rp.due_day || 1} ${viewShort}`,
      paid: rp.paidView,
      isOverdue: false,
      envelopeKey: 'fixed'
    });
  }

  for (const d of debtsComputed) {
    if (d.isLinkedToFixed || d.expectedThisMonthCents <= 0) continue;
    monthBills.push({
      kind: 'debt',
      id: d.id,
      debtId: d.id,
      name: d.name,
      amountCents: d.expectedThisMonthCents,
      dueDay: d.due_day || 15,
      billingMonth: viewMonth,
      dateLabel: `${d.due_day || 15} ${viewShort}`,
      paid: d.paidView,
      isOverdue: false,
      envelopeKey: 'fixed'
    });
  }

  for (const ap of annualPayments) {
    if (!(ap.due_months || []).includes(viewMonthNum)) continue;
    monthBills.push({
      kind: 'annual',
      id: ap.id,
      name: ap.name,
      amountCents: Math.round(Number(ap.amount_cents) || 0),
      dueDay: 1,
      billingMonth: viewMonth,
      dateLabel: viewShort,
      paid: isAnnualPaidIn(ap.id, viewMonth),
      isOverdue: false,
      envelopeKey: 'annual'
    });
  }

  monthBills.sort((a, b) => a.dueDay - b.dueDay);

  const unpaidCurrentBills = monthBills.filter((b) => !b.paid);
  const actionablePayments = [...overduePayments, ...unpaidCurrentBills];
  const nearestPayment = actionablePayments[0] || monthBills[0] || null;

  // Попередження за 2 місяці по річних платежах
  const annualWarnings = [];
  const warnMonths = Math.max(0, Number(rules.annualWarningMonths) || 2);
  let runningAnnualProjected = annualBalanceCents;
  const allocatedAnnualView = alreadyAllocatedViewMonth.annual || 0;

  for (let offset = 0; offset <= warnMonths; offset += 1) {
    const checkMonthKey = shiftMonth(viewMonth, offset);
    const checkMonthNum = getMonthNumber(checkMonthKey);
    if (offset > 0) {
      const checkPlan = getPlanForMonth(checkMonthKey, rules);
      runningAnnualProjected += Math.max(0, Math.round(Number(checkPlan.annualCents) || 0));
    } else if (allocatedAnnualView === 0 && (planView.annualCents || 0) > 0 && cumulativeAllocated.annual === 0) {
      // Якщо в цьому місяці ще не прийшов дохід — враховуємо очікуваний план? Ні: рахуємо чесно за реальною касою!
    }

    const dueItems = annualPayments.filter((ap) => (ap.due_months || []).includes(checkMonthNum));
    for (const ap of dueItems) {
      if (isAnnualPaidIn(ap.id, checkMonthKey)) continue;
      const amt = Math.round(Number(ap.amount_cents) || 0);
      if (runningAnnualProjected < amt) {
        annualWarnings.push({
          id: ap.id,
          name: ap.name,
          dueMonth: checkMonthKey,
          dueLabel: formatShortMonthGenitive(checkMonthKey),
          monthsAhead: offset,
          amountCents: amt,
          availableCents: Math.max(0, runningAnnualProjected),
          shortfallCents: amt - Math.max(0, runningAnnualProjected)
        });
      }
      runningAnnualProjected -= amt;
    }
  }

  // Циферблат (правка #3) і світлофор темпу (правка #4)
  const dial = computeDialTicks(remainingCents, startOfMonthRemainingCents, 48);
  const pace = computePaceStatus({
    remainingCents,
    startOfMonthRemainingCents,
    viewMonth,
    todayStr: today
  });

  // Загальні суми для історії / звірки
  const allTimeIncomeCents = transactions
    .filter(isEffectiveIncomeTx)
    .reduce((s, tx) => s + toCents(tx.amount), 0);
  const allTimeExpenseCents = transactions
    .filter((tx) => tx.kind === 'expense')
    .reduce((s, tx) => s + toCents(tx.amount), 0);
  const accountBalanceCents = toCents(state.settings?.initial_balance) + allTimeIncomeCents - allTimeExpenseCents;

  return {
    today,
    currentMonth,
    viewMonth,
    prevMonth,
    rules,
    activeMember,
    activeRole,
    activePersonalKey,
    accountBalanceCents,
    monthIncomeCents,
    monthExpenseCents,
    futureIncomeCents,
    futureIncomes,
    alreadyAllocatedViewMonth,
    startOfMonthRemainingCents,
    remainingCents,
    fixedBalanceCents,
    activeFixedTotalCents,
    selfVladBalanceCents,
    selfPartnerBalanceCents,
    foodBalanceCents,
    fuelBalanceCents,
    annualBalanceCents,
    reserveBalanceCents,
    reserveGoalCents,
    travelExcessCents,
    homeEnvelopes,
    dial,
    pace,
    activeFixedView,
    rolloverBalances,
    debtsComputed,
    totalDebtRemainingCents,
    annualPayments,
    annualWarnings,
    overduePayments,
    monthBills,
    actionablePayments,
    nearestPayment,
    unplannedThisMonth,
    unplannedPrevMonth,
    unplannedDiffCents: unplannedThisMonth.totalCents - unplannedPrevMonth.totalCents
  };
}

/**
 * Експорт усіх операцій у CSV із UTF-8 BOM для Excel / Numbers.
 * Додано колонки «Конверт» і «Незаплановане».
 */
export function generateCSV(state) {
  const categories = new Map((state.categories || []).map((c) => [c.id, c.name]));
  const members = new Map((state.members || []).map((m) => [m.user_id, m.display_name]));
  const debts = new Map((state.debts || []).map((d) => [d.id, d.name]));
  const recurring = new Map((state.recurringPayments || []).map((r) => [r.id, r.name]));
  const annual = new Map((state.annualPayments || []).map((a) => [a.id, a.name]));

  const rows = [
    ['Дата', 'Тип', 'Сума (€)', 'Конверт', 'Незаплановане', 'Категорія', 'Хто', 'Прив\'язка', 'Нотатка']
  ];

  const items = [];
  for (const tx of state.transactions || []) {
    const cents = toCents(tx.amount);
    const signed = tx.kind === 'income' ? cents : -cents;
    const envKey = getTxEnvelopeKey(tx);
    const envLabel = tx.kind === 'income' ? 'Розподілено' : (ENVELOPE_META[envKey]?.shortLabel || envKey);

    let linkInfo = '';
    if (tx.debt_id) linkInfo = `Борг: ${debts.get(tx.debt_id) || ''}`;
    else if (tx.recurring_payment_id) linkInfo = `Фіксований: ${recurring.get(tx.recurring_payment_id) || ''}`;
    else if (tx.annual_payment_id) linkInfo = `Річний: ${annual.get(tx.annual_payment_id) || ''}`;

    const unplannedLabel = tx.is_unplanned
      ? (tx.unplanned_urgent ? 'Так (терміново)' : 'Так')
      : 'Ні';

    items.push({
      date: tx.entry_date || '',
      created: tx.created_at || '',
      row: [
        tx.entry_date || '',
        tx.kind === 'income' ? 'Дохід' : 'Витрата',
        (signed / 100).toFixed(2).replace('.', ','),
        envLabel,
        unplannedLabel,
        categories.get(tx.category_id) || '',
        members.get(tx.who_user_id) || '',
        linkInfo,
        tx.note || ''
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
