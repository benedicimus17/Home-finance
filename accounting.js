/**
 * Чисте математичне ядро Home-finance (за головним документом «Логіка грошей Home-finance»).
 * Усі грошові операції виконуються ВИКЛЮЧНО у цілих центах (integer cents).
 * Головний інваріант: Сума всіх 9 конвертів = початковий залишок + доходи − витрати (до цента).
 */

export const ENVELOPE_ORDER = [
  'self_vlad',
  'self_partner',
  'fixed',
  'annual',
  'fuel',
  'food',
  'deposit',
  'travel',
  'remaining'
];

export const ENVELOPE_META = {
  self_vlad: { key: 'self_vlad', label: 'Собі', shortLabel: 'Собі (Vlad)', color: '#56708A', icon: 'wallet', isPersonal: true },
  self_partner: { key: 'self_partner', label: 'Собі', shortLabel: 'Собі (Masha)', color: '#56708A', icon: 'wallet', isPersonal: true },
  fixed: { key: 'fixed', label: 'Фіксовані', shortLabel: 'Фіксовані', color: '#4F5A65', icon: 'home', isPersonal: false },
  annual: { key: 'annual', label: 'Річні', shortLabel: 'Річні', color: '#7F687E', icon: 'calendar', isPersonal: false },
  fuel: { key: 'fuel', label: 'Пальне', shortLabel: 'Пальне', color: '#C78338', icon: 'fuel', isPersonal: false },
  food: { key: 'food', label: 'Їжа', shortLabel: 'Їжа', color: '#4B8B6B', icon: 'cart', isPersonal: false },
  deposit: { key: 'deposit', label: 'Депозит', shortLabel: 'Депозит', color: '#2F7068', icon: 'shield', isPersonal: false },
  travel: { key: 'travel', label: 'Подорож', shortLabel: 'Подорож', color: '#4E6E91', icon: 'plane', isPersonal: false },
  remaining: { key: 'remaining', label: 'Лишається', shortLabel: 'Лишається', color: '#1F6B48', icon: 'spark', isPersonal: false }
};

export function normalizeEnvelopeKey(key, fallback = 'remaining') {
  if (!key) return fallback;
  const k = String(key).trim();
  if (k === 'reserve') return 'deposit';
  if (Object.prototype.hasOwnProperty.call(ENVELOPE_META, k)) return k;
  return fallback;
}

export const DEFAULT_BUDGET_RULES = {
  selfPercentMin: 15,
  partnerSelfPercent: 15,
  partnerFoodCapCents: 40000, // 400,00 €
  switchMonth: '2027-04',
  vladPlanBeforeSwitch: {
    fixedCents: 102278, // 1 022,78 €
    annualCents: 20000, // 200,00 €
    fuelCents: 20000,   // 200,00 €
    depositCents: 0     // 0,00 € (плановий внесок; надлишок > 300 € усе одно йде в Депозит)
  },
  vladPlanFromSwitch: {
    fixedCents: 102278, // 1 022,78 €
    annualCents: 10000, // 100,00 €
    fuelCents: 20000,   // 200,00 €
    depositCents: 10000 // 100,00 € до 1 000 €, далі в Подорож
  },
  useDynamicFixedTotal: true,
  depositGoalCents: 100000,   // 1 000,00 €
  remainingCapCents: 30000,   // 300,00 € (понад 300 € → Депозит до 1 000 €, далі Подорож)
  unplannedLimitCents: 5000,  // 50,00 €
  annualWarningMonths: 2,
  advanceFromDay: 20,         // дохід від 20 числа пропонуємо на наступний місяць
  salaryDueByDay: 6,          // якщо до 6 числа зарплати немає — запитати
  dailyCountUntilDay: 5       // «на день» рахувати до 5 числа наступного місяця
};

// Порядок строго за розділом 3.2: борги → дім → споживання
export const DEFAULT_FIXED_PAYMENTS = [
  { name: 'Іпотека', amountCents: 40617, due_day: 4, rollover_unused: false, interval_months: 1, start_month: '2027-01', duration_months: null, linkedDebt: true, group: 'debt' },
  { name: 'Позика за авто', amountCents: 16000, due_day: 15, rollover_unused: false, interval_months: 1, start_month: '2027-01', duration_months: null, linkedDebt: true, group: 'debt' },
  { name: 'Зуби', amountCents: 13000, due_day: 18, rollover_unused: false, interval_months: 1, start_month: '2027-01', duration_months: 24, linkedDebt: true, group: 'debt' },
  { name: 'Comunidad', amountCents: 4730, due_day: 1, rollover_unused: false, interval_months: 1, start_month: '2027-01', duration_months: null, linkedDebt: false, group: 'home' },
  { name: 'Derrama', amountCents: 5102, due_day: 22, rollover_unused: false, interval_months: 1, start_month: '2027-01', duration_months: null, linkedDebt: false, group: 'home' },
  { name: 'Страховки: дім і життя', amountCents: 4089, due_day: 25, rollover_unused: false, interval_months: 1, start_month: '2027-01', duration_months: null, linkedDebt: false, group: 'home' },
  { name: 'Yoigo', amountCents: 6490, due_day: 5, rollover_unused: false, interval_months: 1, start_month: '2027-01', duration_months: null, linkedDebt: false, group: 'home' },
  { name: 'Світло', amountCents: 10000, due_day: 20, rollover_unused: true, interval_months: 1, start_month: '2027-01', duration_months: null, linkedDebt: false, group: 'utility' },
  { name: 'Вода', amountCents: 2250, due_day: 28, rollover_unused: true, interval_months: 2, start_month: '2027-01', duration_months: null, linkedDebt: false, group: 'utility' }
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

const MONTH_NAMES_ACCUSATIVE = [
  'січень', 'лютий', 'березень', 'квітень', 'травень', 'червень',
  'липень', 'серпень', 'вересень', 'жовтень', 'листопад', 'грудень'
];

export function createRequestId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `req-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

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
  const beforeSrc = src.vladPlanBeforeSwitch || {};
  const fromSrc = src.vladPlanFromSwitch || {};
  const depositGoal = src.depositGoalCents != null
    ? Number(src.depositGoalCents)
    : (src.reserveGoalCents != null ? Number(src.reserveGoalCents) : DEFAULT_BUDGET_RULES.depositGoalCents);

  return {
    ...DEFAULT_BUDGET_RULES,
    ...src,
    depositGoalCents: Math.max(0, Math.round(depositGoal || 0)),
    reserveGoalCents: Math.max(0, Math.round(depositGoal || 0)),
    remainingCapCents: src.remainingCapCents != null
      ? Math.max(0, Math.round(Number(src.remainingCapCents) || 0))
      : DEFAULT_BUDGET_RULES.remainingCapCents,
    vladPlanBeforeSwitch: {
      ...DEFAULT_BUDGET_RULES.vladPlanBeforeSwitch,
      ...beforeSrc,
      depositCents: beforeSrc.depositCents != null
        ? Math.max(0, Math.round(Number(beforeSrc.depositCents) || 0))
        : (beforeSrc.reserveCents != null ? Math.max(0, Math.round(Number(beforeSrc.reserveCents) || 0)) : DEFAULT_BUDGET_RULES.vladPlanBeforeSwitch.depositCents)
    },
    vladPlanFromSwitch: {
      ...DEFAULT_BUDGET_RULES.vladPlanFromSwitch,
      ...fromSrc,
      depositCents: fromSrc.depositCents != null
        ? Math.max(0, Math.round(Number(fromSrc.depositCents) || 0))
        : (fromSrc.reserveCents != null ? Math.max(0, Math.round(Number(fromSrc.reserveCents) || 0)) : DEFAULT_BUDGET_RULES.vladPlanFromSwitch.depositCents)
    }
  };
}

function addSpacesThousands(intStr) {
  return intStr.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}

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

export function formatMonthAccusative(monthKey) {
  const [, m] = String(monthKey).split('-').map(Number);
  return MONTH_NAMES_ACCUSATIVE[(m || 1) - 1];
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
 * Розділ 2: дохід від 20 числа → пропонуємо наступний місяць; 1–19 → поточний.
 */
export function suggestBillingMonthForIncome(entryDate, rules = DEFAULT_BUDGET_RULES) {
  const r = normalizeBudgetRules(rules);
  const ym = getMonthKey(entryDate);
  if (!ym) return '';
  const day = Number(String(entryDate).slice(8, 10)) || 1;
  const threshold = Math.min(28, Math.max(1, Number(r.advanceFromDay) || 20));
  return day >= threshold ? shiftMonth(ym, 1) : ym;
}

export function isAdvanceIncomeTx(tx) {
  if (!tx || tx.kind !== 'income') return false;
  const entryMonth = getMonthKey(tx.entry_date);
  const billMonth = tx.billing_month || entryMonth;
  return Boolean(entryMonth && billMonth && entryMonth < billMonth);
}

/**
 * Розділ 2: місяць витрати визначає її дата й бюджетний період (до зарплати — попередній період).
 */
export function suggestBillingMonthForExpense(entryDate, transactions = [], rules = DEFAULT_BUDGET_RULES) {
  const r = normalizeBudgetRules(rules);
  const ym = getMonthKey(entryDate);
  if (!ym) return '';
  const day = Number(String(entryDate).slice(8, 10)) || 1;
  const cutoff = Math.max(1, Number(r.dailyCountUntilDay) || 5);
  const hasSalaryBeforeDate = (transactions || []).some(
    (tx) =>
      tx.kind === 'income' &&
      !isAdvanceIncomeTx(tx) &&
      (tx.billing_month || getMonthKey(tx.entry_date)) === ym &&
      String(tx.entry_date) <= String(entryDate)
  );
  if (!hasSalaryBeforeDate && day <= cutoff) {
    return shiftMonth(ym, -1);
  }
  return ym;
}

function dateDiffDaysInclusive(fromDateStr, toDateStr) {
  const [y1, m1, d1] = String(fromDateStr).split('-').map(Number);
  const [y2, m2, d2] = String(toDateStr).split('-').map(Number);
  const t1 = Date.UTC(y1, (m1 || 1) - 1, d1 || 1);
  const t2 = Date.UTC(y2, (m2 || 1) - 1, d2 || 1);
  return Math.floor((t2 - t1) / 86400000) + 1;
}

export function getBudgetPeriodEndDate(viewMonth, rules = DEFAULT_BUDGET_RULES) {
  const r = normalizeBudgetRules(rules);
  const nextMonth = shiftMonth(viewMonth, 1);
  const maxDay = daysInMonth(nextMonth);
  const day = Math.min(maxDay, Math.max(1, Number(r.dailyCountUntilDay) || 5));
  return `${nextMonth}-${String(day).padStart(2, '0')}`;
}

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
 * Повна формула розподілу доходу (розділи 3 і 4, точна до цента).
 * Підтримує:
 * - аванс + основну зарплату (тести 1–3 дають однаковий результат!)
 * - доповнення Пального до 200 € (тест 10)
 * - кап Лишається = 300 € і перелив понад 300 € у Депозит до 1 000 € → Подорож (тести 4, 10)
 * - партнерку: 15% → Їжа (до 400 € + непокритий мінус) → Депозит до 1 000 € → Подорож (тест 11)
 * - ручне коригування розподілу надлишку Депозит / Подорож перед підтвердженням
 */
export function previewIncomeDistribution({
  amountCents,
  role = 'primary',
  monthKey,
  alreadyAllocatedMonth = {},
  currentFuelBalanceCents = 0,
  currentDepositBalanceCents = 0,
  carryoverFoodDeficitCents = 0,
  depositOverrideCents = null,
  rules = DEFAULT_BUDGET_RULES,
  activeFixedTotalCents = null
}) {
  const totalCents = Math.max(0, Math.round(Number(amountCents) || 0));
  const r = normalizeBudgetRules(rules);
  const already = {};
  for (const [k, v] of Object.entries(alreadyAllocatedMonth || {})) {
    const nk = normalizeEnvelopeKey(k);
    already[nk] = (already[nk] || 0) + Math.round(Number(v) || 0);
  }

  const allocations = [];
  const shortfalls = [];
  const depositGoalCents = Math.max(0, Math.round(Number(r.depositGoalCents) || 100000));
  const depositNow = Math.max(0, Math.round(Number(currentDepositBalanceCents) || 0));

  if (totalCents === 0) {
    return {
      allocations,
      shortfalls,
      totalCents: 0,
      role,
      monthKey,
      hasExcessOverRemainingCap: false,
      excessCents: 0,
      excessDepositCents: 0,
      excessTravelCents: 0,
      autoDepositRoomCents: Math.max(0, depositGoalCents - depositNow)
    };
  }

  let left = totalCents;

  if (role === 'partner') {
    const pct = Math.max(0, Number(r.partnerSelfPercent) || 0);
    const selfCents = Math.min(left, Math.round((totalCents * pct) / 100));
    left -= selfCents;
    allocations.push({
      envelopeKey: 'self_partner',
      label: `Собі (Masha, ${pct}%)`,
      amountCents: selfCents,
      targetCents: selfCents,
      alreadyFilledCents: Math.max(0, already.self_partner || 0)
    });

    const foodDeficit = Math.max(0, Math.round(Number(carryoverFoodDeficitCents) || 0));
    const foodCap = Math.max(0, Math.round(Number(r.partnerFoodCapCents) || 0)) + foodDeficit;
    const foodAlready = Math.max(0, already.food || 0);
    const foodNeed = Math.max(0, foodCap - foodAlready);
    const foodAlloc = Math.min(left, foodNeed);
    left -= foodAlloc;
    allocations.push({
      envelopeKey: 'food',
      label: foodDeficit > 0 ? 'Їжа (з перекриттям мінусу)' : 'Їжа',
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

    const depRoom = Math.max(0, depositGoalCents - depositNow);
    const depAlloc = Math.min(left, depRoom);
    left -= depAlloc;
    const travelAlloc = left;

    allocations.push({
      envelopeKey: 'deposit',
      label: 'Депозит',
      amountCents: depAlloc,
      targetCents: depositGoalCents,
      alreadyFilledCents: depositNow
    });

    if (travelAlloc > 0 || depRoom === 0) {
      allocations.push({
        envelopeKey: 'travel',
        label: 'Подорож',
        amountCents: travelAlloc,
        targetCents: null,
        alreadyFilledCents: 0
      });
    }

    return {
      allocations,
      shortfalls,
      totalCents,
      role,
      monthKey,
      hasExcessOverRemainingCap: false,
      excessCents: 0,
      excessDepositCents: 0,
      excessTravelCents: 0,
      autoDepositRoomCents: depRoom
    };
  }

  // Primary (Vlad):
  // 1. Собі: мінімум 15% від кожної суми
  const minSelfPct = Math.max(15, Number(r.selfPercentMin) || 15);
  const selfCents = Math.min(left, Math.round((totalCents * minSelfPct) / 100));
  left -= selfCents;
  allocations.push({
    envelopeKey: 'self_vlad',
    label: `Собі (${minSelfPct}%)`,
    amountCents: selfCents,
    targetCents: selfCents,
    alreadyFilledCents: Math.max(0, already.self_vlad || 0)
  });

  const plan = getPlanForMonth(monthKey, r);
  const fixedTarget = (r.useDynamicFixedTotal && activeFixedTotalCents != null)
    ? Math.max(0, Math.round(Number(activeFixedTotalCents) || 0))
    : Math.max(0, Math.round(Number(plan.fixedCents) || 0));

  // 2. Фіксовані
  const fixedAlready = Math.max(0, already.fixed || 0);
  const fixedNeed = Math.max(0, fixedTarget - fixedAlready);
  const fixedPut = Math.min(left, fixedNeed);
  left -= fixedPut;
  allocations.push({
    envelopeKey: 'fixed',
    label: 'Фіксовані',
    amountCents: fixedPut,
    targetCents: fixedTarget,
    alreadyFilledCents: fixedAlready
  });
  if (fixedPut < fixedNeed) {
    shortfalls.push({ envelopeKey: 'fixed', label: 'Фіксовані', missingCents: fixedNeed - fixedPut });
  }

  // 3. Річні
  const annualTarget = Math.max(0, Math.round(Number(plan.annualCents) || 0));
  const annualAlready = Math.max(0, already.annual || 0);
  const annualNeed = Math.max(0, annualTarget - annualAlready);
  const annualPut = Math.min(left, annualNeed);
  left -= annualPut;
  allocations.push({
    envelopeKey: 'annual',
    label: 'Річні',
    amountCents: annualPut,
    targetCents: annualTarget,
    alreadyFilledCents: annualAlready
  });
  if (annualPut < annualNeed) {
    shortfalls.push({ envelopeKey: 'annual', label: 'Річні', missingCents: annualNeed - annualPut });
  }

  // 4. Пальне: доповнити до 200 € (враховуючи залишок з попередніх місяців + уже внесене за цей)
  const fuelTarget = Math.max(0, Math.round(Number(plan.fuelCents) || 0));
  const fuelPrior = Math.max(0, Math.round(Number(currentFuelBalanceCents) || 0)) + Math.max(0, already.fuel || 0);
  const fuelNeed = Math.max(0, fuelTarget - fuelPrior);
  const fuelPut = Math.min(left, fuelNeed);
  left -= fuelPut;
  allocations.push({
    envelopeKey: 'fuel',
    label: 'Пальне',
    amountCents: fuelPut,
    targetCents: fuelTarget,
    alreadyFilledCents: fuelPrior
  });
  if (fuelPut < fuelNeed) {
    shortfalls.push({ envelopeKey: 'fuel', label: 'Пальне', missingCents: fuelNeed - fuelPut });
  }

  // 5. Плановий Депозит (0 € січ–бер 2027, 100 € з квітня; коли Депозит = 1 000 €, ці 100 € ідуть у Подорож)
  const plannedDepositTarget = Math.max(0, Math.round(Number(plan.depositCents) || 0));
  const depAlreadyPlanned = Math.max(0, already.deposit || 0);
  const plannedDepositRemaining = Math.max(0, plannedDepositTarget - depAlreadyPlanned);
  let depRoom = Math.max(0, depositGoalCents - depositNow);

  const plannedDepositToDeposit = Math.min(left, plannedDepositRemaining, depRoom);
  left -= plannedDepositToDeposit;
  depRoom -= plannedDepositToDeposit;

  const leftoverPlannedStep = Math.max(0, plannedDepositRemaining - plannedDepositToDeposit);
  const plannedDepositToTravel = Math.min(left, leftoverPlannedStep);
  left -= plannedDepositToTravel;

  // 6. Лишається: до 300 €
  const remainingCap = Math.max(0, Math.round(Number(r.remainingCapCents) || 30000));
  const remainingAlready = Math.max(0, already.remaining || 0);
  const remainingNeed = Math.max(0, remainingCap - remainingAlready);
  const remainingPut = Math.min(left, remainingNeed);
  left -= remainingPut;

  // 7. Понад 300 € (премія, paga extra, другий дохід, залишок Пального): Депозит до 1 000 €, далі Подорож
  const excessCents = left;
  let excessDepositCents = 0;
  let excessTravelCents = 0;
  if (excessCents > 0) {
    if (depositOverrideCents != null) {
      excessDepositCents = Math.min(excessCents, Math.max(0, Math.round(Number(depositOverrideCents) || 0)));
    } else {
      excessDepositCents = Math.min(excessCents, depRoom);
    }
    excessTravelCents = excessCents - excessDepositCents;
  }

  const totalDepositPut = plannedDepositToDeposit + excessDepositCents;
  const totalTravelPut = plannedDepositToTravel + excessTravelCents;

  if (totalDepositPut > 0 || plannedDepositTarget > 0) {
    allocations.push({
      envelopeKey: 'deposit',
      label: 'Депозит',
      amountCents: totalDepositPut,
      targetCents: depositGoalCents,
      alreadyFilledCents: depositNow
    });
  }

  allocations.push({
    envelopeKey: 'remaining',
    label: 'Лишається',
    amountCents: remainingPut,
    targetCents: remainingCap,
    alreadyFilledCents: remainingAlready
  });

  if (totalTravelPut > 0) {
    allocations.push({
      envelopeKey: 'travel',
      label: 'Подорож',
      amountCents: totalTravelPut,
      targetCents: null,
      alreadyFilledCents: 0
    });
  }

  return {
    allocations,
    shortfalls,
    totalCents,
    role,
    monthKey,
    hasExcessOverRemainingCap: excessCents > 0,
    excessCents,
    excessDepositCents,
    excessTravelCents,
    autoDepositRoomCents: depRoom
  };
}

/**
 * Радіальний циферблат: лишилось / сума на початку місяця (48 поділок).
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
 * Розділ 2 і 9:
 * - До зарплати: «Чекаємо зарплату» (не червоне «Стоп»!).
 * - «На день» рахувати до 5 числа наступного місяця.
 * - Колір = лишилось на день / план на день: ≥80% зелений, 40–80% жовтий, <40% червоний. Завжди зі словом.
 */
export function computePaceStatus({
  remainingCents,
  startOfMonthRemainingCents,
  viewMonth,
  todayStr,
  hasSalary = true,
  rules = DEFAULT_BUDGET_RULES
}) {
  const r = normalizeBudgetRules(rules);
  const rem = Math.round(Number(remainingCents) || 0);
  const start = Math.round(Number(startOfMonthRemainingCents) || 0);
  const currentMonth = getMonthKey(todayStr);
  const periodEndDate = getBudgetPeriodEndDate(viewMonth, r);
  const periodStartDate = `${viewMonth}-01`;
  const totalDays = Math.max(1, dateDiffDaysInclusive(periodStartDate, periodEndDate));

  let daysLeft = totalDays;
  if (viewMonth === currentMonth) {
    daysLeft = Math.max(1, dateDiffDaysInclusive(todayStr, periodEndDate));
  } else if (viewMonth < currentMonth) {
    daysLeft = String(todayStr) <= periodEndDate
      ? Math.max(1, dateDiffDaysInclusive(todayStr, periodEndDate))
      : 1;
  }

  const perDayCents = rem > 0 ? Math.floor(rem / daysLeft) : 0;
  const weeksLeft = Math.max(1, Math.ceil(daysLeft / 7));
  const perWeekCents = rem > 0 ? Math.floor(rem / weeksLeft) : 0;
  const plannedDailyCents = start > 0 ? Math.floor(start / totalDays) : 0;
  const pctOfPlan = plannedDailyCents > 0
    ? Math.round((perDayCents / plannedDailyCents) * 100)
    : (rem > 0 ? 100 : 0);

  if (!hasSalary) {
    return {
      status: 'waiting',
      label: 'Чекаємо зарплату',
      daysInMonth: totalDays,
      daysLeft,
      weeksLeft,
      perDayCents,
      perWeekCents,
      plannedDailyCents,
      pctOfPlan,
      periodEndDate
    };
  }

  let status = 'green';
  let label = 'У нормі';

  if (rem <= 0 || pctOfPlan < 40) {
    status = 'red';
    label = 'Стоп';
  } else if (pctOfPlan < 80) {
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
    plannedDailyCents,
    pctOfPlan,
    periodEndDate
  };
}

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
  if (tx.envelope_key) return normalizeEnvelopeKey(tx.envelope_key);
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

function makeZeroEnvelopes() {
  const obj = {};
  for (const k of ENVELOPE_ORDER) obj[k] = 0;
  return obj;
}

/**
 * Рахує непогашені позики з Депозиту (розділ 5.1) по місяцях і загалом.
 */
export function computeDepositLoans(transfers = []) {
  const byMonth = {};
  let totalOutstandingCents = 0;
  for (const tr of transfers || []) {
    const mKey = tr.billing_month || getMonthKey(tr.entry_date);
    const amt = Math.max(0, Math.round(Number(tr.amount_cents) || 0));
    if (tr.reason === 'deposit_loan') {
      byMonth[mKey] = (byMonth[mKey] || 0) + amt;
      totalOutstandingCents += amt;
    } else if (tr.reason === 'deposit_repay') {
      byMonth[mKey] = (byMonth[mKey] || 0) - amt;
      totalOutstandingCents -= amt;
    }
  }
  for (const k of Object.keys(byMonth)) {
    if (byMonth[k] < 0) byMonth[k] = 0;
  }
  return {
    byMonth,
    totalOutstandingCents: Math.max(0, totalOutstandingCents)
  };
}

/**
 * Головний розрахунок стану бюджету на вибраний місяць (у цілих центах).
 * Перевіряє інваріант розділу 1: сума всіх 9 конвертів = початковий залишок + доходи − витрати.
 */
export function computeFinancialState(state, selectedMonth, todayStr, activeUserId = null) {
  const today = todayStr || new Date().toISOString().slice(0, 10);
  const currentMonth = getMonthKey(today);
  const viewMonth = selectedMonth || currentMonth;
  const prevMonth = shiftMonth(viewMonth, -1);
  const nextMonth = shiftMonth(viewMonth, 1);
  const rules = normalizeBudgetRules(state.settings?.budget_rules);

  const members = state.members || [];
  const activeMember = members.find((m) => m.user_id === activeUserId) || members[0] || null;
  const activeRole = getMemberRole(activeMember);
  const activePersonalKey = activeRole === 'partner' ? 'self_partner' : 'self_vlad';
  const primaryUserIds = new Set(
    members.filter((m) => getMemberRole(m) === 'primary').map((m) => m.user_id)
  );

  const recurringPayments = (state.recurringPayments || []).filter((rp) => rp.is_active !== false);
  const debts = (state.debts || []).filter((d) => d.is_active !== false);
  const annualPayments = (state.annualPayments || []).filter((ap) => ap.is_active !== false);
  const transactions = state.transactions || [];
  const incomeAllocations = state.incomeAllocations || [];
  const envelopeTransfers = state.envelopeTransfers || [];

  const initialBalanceCents = toCents(state.settings?.initial_balance);

  // Індексуємо транзакції й відсікаємо майбутні доходи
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
  const isPrimaryIncomeTx = (tx) => {
    if (!tx || tx.kind !== 'income') return false;
    if (!tx.who_user_id) return true;
    if (primaryUserIds.size === 0) return true;
    return primaryUserIds.has(tx.who_user_id);
  };

  // Алокації доходів
  const allocatedByMonth = new Map();
  const allocatedByTxId = new Map();
  const cumulativeAllocated = makeZeroEnvelopes();
  const allocatedBeforeView = makeZeroEnvelopes();
  const allTimeAllocated = makeZeroEnvelopes();

  // Якщо задано початковий залишок — кладемо в Депозит (щоб сума 9 конвертів завжди сходилась!)
  if (initialBalanceCents !== 0) {
    allTimeAllocated.deposit += initialBalanceCents;
    cumulativeAllocated.deposit += initialBalanceCents;
    allocatedBeforeView.deposit += initialBalanceCents;
  }

  for (const alloc of incomeAllocations) {
    const parentTx = txById.get(alloc.transaction_id);
    if (parentTx && !isEffectiveIncomeTx(parentTx)) continue;
    const mKey = alloc.billing_month || (parentTx ? getMonthKey(parentTx.entry_date) : '');
    const cents = Math.round(Number(alloc.amount_cents) || 0);
    const env = normalizeEnvelopeKey(alloc.envelope_key);

    allocatedByTxId.set(alloc.transaction_id, (allocatedByTxId.get(alloc.transaction_id) || 0) + cents);
    allTimeAllocated[env] += cents;

    if (mKey) {
      if (!allocatedByMonth.has(mKey)) allocatedByMonth.set(mKey, makeZeroEnvelopes());
      allocatedByMonth.get(mKey)[env] += cents;
    }

    if (mKey < viewMonth) allocatedBeforeView[env] += cents;
    if (mKey <= viewMonth) cumulativeAllocated[env] += cents;
  }

  // Перекази між конвертами (сума завжди 0 → інваріант зберігається!)
  const transfersMonthNet = new Map();
  const transfersBeforeViewNet = makeZeroEnvelopes();
  const transfersCumulativeNet = makeZeroEnvelopes();
  const transfersAllTimeNet = makeZeroEnvelopes();

  for (const tr of envelopeTransfers) {
    const fromEnv = normalizeEnvelopeKey(tr.from_envelope);
    const toEnv = normalizeEnvelopeKey(tr.to_envelope);
    const amt = Math.max(0, Math.round(Number(tr.amount_cents) || 0));
    const mKey = tr.billing_month || getMonthKey(tr.entry_date);

    transfersAllTimeNet[fromEnv] -= amt;
    transfersAllTimeNet[toEnv] += amt;

    if (mKey) {
      if (!transfersMonthNet.has(mKey)) transfersMonthNet.set(mKey, makeZeroEnvelopes());
      transfersMonthNet.get(mKey)[fromEnv] -= amt;
      transfersMonthNet.get(mKey)[toEnv] += amt;
    }

    if (mKey < viewMonth) {
      transfersBeforeViewNet[fromEnv] -= amt;
      transfersBeforeViewNet[toEnv] += amt;
    }
    if (mKey <= viewMonth) {
      transfersCumulativeNet[fromEnv] -= amt;
      transfersCumulativeNet[toEnv] += amt;
    }
  }

  // Транзакції (витрати, доходи, аванси, нерозподілений дохід)
  const spentMonth = makeZeroEnvelopes();
  const spentBeforeView = makeZeroEnvelopes();
  const spentCumulative = makeZeroEnvelopes();
  const spentAllTime = makeZeroEnvelopes();

  let monthIncomeCents = 0;
  let monthExpenseCents = 0;
  let allTimeIncomeCents = 0;
  let allTimeExpenseCents = 0;
  let unallocatedIncomeCents = 0;
  let hasPrimarySalaryForViewMonth = false;
  let advanceForNextMonthCents = 0;
  let advanceForViewMonthCents = 0;
  const unplannedThisMonth = { count: 0, totalCents: 0 };
  const unplannedPrevMonth = { count: 0, totalCents: 0 };
  const advanceByTargetMonth = new Map();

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
      allTimeIncomeCents += cents;
      const allocSum = allocatedByTxId.get(tx.id) || 0;
      if (allocSum !== cents) {
        unallocatedIncomeCents += (cents - allocSum);
      }

      if (isAdvanceIncomeTx(tx)) {
        advanceByTargetMonth.set(mKey, (advanceByTargetMonth.get(mKey) || 0) + cents);
        if (getMonthKey(tx.entry_date) === viewMonth) advanceForNextMonthCents += cents;
        if (mKey === viewMonth) advanceForViewMonthCents += cents;
      } else if (mKey === viewMonth && isPrimaryIncomeTx(tx)) {
        hasPrimarySalaryForViewMonth = true;
      }

      if (mKey === viewMonth) monthIncomeCents += cents;
      continue;
    }

    if (tx.kind === 'expense') {
      registerMonth(mKey);
      const env = getTxEnvelopeKey(tx);
      allTimeExpenseCents += cents;
      spentAllTime[env] += cents;

      if (mKey === viewMonth) {
        monthExpenseCents += cents;
        spentMonth[env] += cents;
        if (tx.is_unplanned) {
          unplannedThisMonth.count += 1;
          unplannedThisMonth.totalCents += cents;
        }
      } else if (mKey === prevMonth && tx.is_unplanned) {
        unplannedPrevMonth.count += 1;
        unplannedPrevMonth.totalCents += cents;
      }

      if (mKey < viewMonth) spentBeforeView[env] += cents;
      if (mKey <= viewMonth) spentCumulative[env] += cents;
    }
  }

  // Перевірка головного інваріанта (розділ 1) — по всьому часу до цента
  const envelopeBalancesAllTime = makeZeroEnvelopes();
  let sumAllEnvelopesCents = 0;
  for (const k of ENVELOPE_ORDER) {
    envelopeBalancesAllTime[k] = allTimeAllocated[k] + transfersAllTimeNet[k] - spentAllTime[k];
    sumAllEnvelopesCents += envelopeBalancesAllTime[k];
  }
  const expectedAccountBalanceCents = initialBalanceCents + allTimeIncomeCents - allTimeExpenseCents;
  const invariantDiffCents = (sumAllEnvelopesCents + unallocatedIncomeCents) - expectedAccountBalanceCents;
  const invariant = {
    ok: invariantDiffCents === 0,
    diffCents: invariantDiffCents,
    sumEnvelopesCents: sumAllEnvelopesCents,
    expectedTotalCents: expectedAccountBalanceCents,
    unallocatedIncomeCents,
    hasUnallocated: unallocatedIncomeCents !== 0
  };

  // Баланси на кінець попереднього місяця (для тестів 8, 9, 10 і перекриття Їжі)
  const balancesBeforeView = makeZeroEnvelopes();
  const balancesViewCumulative = makeZeroEnvelopes();
  for (const k of ENVELOPE_ORDER) {
    balancesBeforeView[k] = allocatedBeforeView[k] + transfersBeforeViewNet[k] - spentBeforeView[k];
    balancesViewCumulative[k] = cumulativeAllocated[k] + transfersCumulativeNet[k] - spentCumulative[k];
  }

  const alreadyAllocatedViewMonth = allocatedByMonth.get(viewMonth) || makeZeroEnvelopes();
  const transfersViewMonth = transfersMonthNet.get(viewMonth) || makeZeroEnvelopes();
  const planView = getPlanForMonth(viewMonth, rules);

  // Поточні баланси 9 конвертів
  const selfVladBalanceCents = balancesViewCumulative.self_vlad;
  const selfPartnerBalanceCents = balancesViewCumulative.self_partner;
  const activeSelfBalanceCents = activePersonalKey === 'self_partner'
    ? selfPartnerBalanceCents
    : selfVladBalanceCents;

  const fixedBalanceCents = alreadyAllocatedViewMonth.fixed + transfersViewMonth.fixed - spentMonth.fixed;
  const annualBalanceCents = balancesViewCumulative.annual;
  const fuelBalanceCents = balancesViewCumulative.fuel;
  const fuelCarriedBeforeViewCents = balancesBeforeView.fuel;
  const foodBalanceCents = balancesViewCumulative.food;
  const foodCapCents = Math.max(0, rules.partnerFoodCapCents || 40000);
  const fuelCapCents = Math.max(0, planView.fuelCents || 20000);
  const depositBalanceCents = balancesViewCumulative.deposit;
  const depositGoalCents = Math.max(0, rules.depositGoalCents || 100000);
  const travelBalanceCents = balancesViewCumulative.travel;

  // Лишається: мінус з минулого місяця НЕ зникає (тест 8), плюс пропонується перенести (тест 9)
  const prevRemainingBalanceCents = balancesBeforeView.remaining;
  const startOfMonthRemainingCents = Math.max(0, alreadyAllocatedViewMonth.remaining);
  const remainingCents = balancesViewCumulative.remaining;

  const depositLoans = computeDepositLoans(envelopeTransfers);

  // Наступне автопопередження про аванс (напр. у грудні: «Уже на січ.: 1 000 €»)
  const upcomingAdvanceEntry = [...advanceByTargetMonth.entries()]
    .filter(([targetM, amt]) => targetM > viewMonth && amt > 0)
    .sort((a, b) => a[0].localeCompare(b[0]))[0] || null;
  const upcomingAdvance = upcomingAdvanceEntry
    ? { monthKey: upcomingAdvanceEntry[0], label: formatMonthAccusative(upcomingAdvanceEntry[0]), amountCents: upcomingAdvanceEntry[1] }
    : null;

  // Нагадування про відсутність зарплати після 6 числа
  const todayDay = Number(String(today).slice(8, 10)) || 1;
  const salaryMissingAlert = viewMonth === currentMonth &&
    !hasPrimarySalaryForViewMonth &&
    todayDay >= (Number(rules.salaryDueByDay) || 6);

  // Пропозиції кінця місяця (розділ 6)
  const monthClosePrompt = (hasPrimarySalaryForViewMonth && prevRemainingBalanceCents > 0)
    ? {
        fromMonth: prevMonth,
        fromLabel: formatShortMonthGenitive(prevMonth),
        amountCents: prevRemainingBalanceCents,
        toDepositCents: Math.min(prevRemainingBalanceCents, Math.max(0, depositGoalCents - depositBalanceCents)),
        toTravelCents: Math.max(0, prevRemainingBalanceCents - Math.max(0, depositGoalCents - depositBalanceCents))
      }
    : null;

  const foodCoverPrompt = (foodBalanceCents < 0 && remainingCents > 0)
    ? { deficitCents: Math.abs(foodBalanceCents), canCoverCents: Math.min(Math.abs(foodBalanceCents), remainingCents) }
    : null;

  // Конверти на Головному екрані (включно з Депозит і Подорож!)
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
      key: 'deposit',
      displayKey: 'deposit',
      label: 'Депозит',
      color: '#2F7068',
      icon: 'shield',
      balanceCents: depositBalanceCents,
      capCents: depositGoalCents,
      progressPct: depositBalanceCents > 0 ? Math.min(100, Math.round((depositBalanceCents / depositGoalCents) * 100)) : 0,
      isOverspend: depositBalanceCents < 0,
      loanCents: depositLoans.totalOutstandingCents
    },
    {
      key: 'travel',
      displayKey: 'travel',
      label: 'Подорож',
      color: '#4E6E91',
      icon: 'plane',
      balanceCents: travelBalanceCents,
      capCents: null,
      progressPct: travelBalanceCents > 0 ? 100 : 0,
      isOverspend: travelBalanceCents < 0
    }
  ].map((env) => ({
    ...env,
    displayText: formatEnvelopeValueDisplay(env).text
  }));

  // Перевірка оплати рахунку за конкретний місяць (розділ 7)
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
        !tx.recurring_payment_id &&
        (tx.billing_month || getMonthKey(tx.entry_date)) === mKey
    );

  const isAnnualPaidIn = (apId, mKey) =>
    transactions.some(
      (tx) =>
        tx.kind === 'expense' &&
        tx.annual_payment_id === apId &&
        (tx.billing_month || getMonthKey(tx.entry_date)) === mKey
    );

  const linkedDebtIds = new Set(
    recurringPayments.filter((rp) => rp.debt_id != null).map((rp) => rp.debt_id)
  );

  // Активні фіксовані платежі за viewMonth + перенос залишку Світла й Води
  const activeFixedView = [];
  let activeFixedTotalCents = 0;
  const rolloverBalances = [];
  const finishedDebtsPrompts = [];

  for (const rp of recurringPayments) {
    const activeInView = isFixedPaymentActiveInMonth(rp, viewMonth);
    const amountCents = getRecurringAmountCents(rp);
    const paidView = isRecurringPaidIn(rp.id, viewMonth);

    if (activeInView) activeFixedTotalCents += amountCents;

    if (rp.start_month && rp.duration_months != null) {
      const diff = monthDiff(rp.start_month, viewMonth);
      if (diff === Number(rp.duration_months)) {
        finishedDebtsPrompts.push({ name: rp.name, freedCents: amountCents });
      }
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
      rolloverBalanceCents,
      monthsRemaining
    });
  }

  let totalDebtRemainingCents = 0;
  const debtsComputed = debts.map((d) => {
    const remainingCents = toCents(d.remaining_amount);
    const monthlyCents = toCents(d.monthly_payment);
    totalDebtRemainingCents += remainingCents;
    const isLinkedToFixed = linkedDebtIds.has(d.id);
    const paidView = isDebtPaidIn(d.id, viewMonth);
    const expectedThisMonthCents = remainingCents > 0 ? Math.min(monthlyCents, remainingCents) : 0;

    if (remainingCents === 0 && monthlyCents > 0 && !finishedDebtsPrompts.some((x) => x.name === d.name)) {
      finishedDebtsPrompts.push({ name: d.name, freedCents: monthlyCents });
    }

    return {
      ...d,
      remainingCents,
      monthlyCents,
      expectedThisMonthCents,
      isLinkedToFixed,
      paidView
    };
  });

  // Прострочені по ВСІХ попередніх місяцях (розділ 6: скільки б місяців не минуло!)
  const overduePayments = [];
  if (earliestActiveMonth && earliestActiveMonth < viewMonth) {
    let cursor = earliestActiveMonth;
    while (cursor < viewMonth) {
      const cShort = formatShortMonthGenitive(cursor);
      const cNum = getMonthNumber(cursor);

      for (const rp of recurringPayments) {
        if (!isFixedPaymentActiveInMonth(rp, cursor)) continue;
        const interval = Number(rp.interval_months) || 1;
        if (interval === 2 && rp.start_month && Math.abs(monthDiff(rp.start_month, cursor)) % 2 === 0) continue;
        if (!isRecurringPaidIn(rp.id, cursor)) {
          overduePayments.push({
            kind: 'recurring',
            id: rp.id,
            debtId: rp.debt_id || null,
            name: rp.name,
            amountCents: getRecurringAmountCents(rp) * interval,
            dueDay: rp.due_day || 1,
            billingMonth: cursor,
            dateLabel: cShort,
            isOverdue: true,
            envelopeKey: 'fixed'
          });
        }
      }

      for (const d of debtsComputed) {
        if (d.isLinkedToFixed || d.expectedThisMonthCents <= 0) continue;
        if (!isDebtPaidIn(d.id, cursor)) {
          overduePayments.push({
            kind: 'debt',
            id: d.id,
            debtId: d.id,
            name: d.name,
            amountCents: d.expectedThisMonthCents,
            dueDay: d.due_day || 15,
            billingMonth: cursor,
            dateLabel: cShort,
            isOverdue: true,
            envelopeKey: 'fixed'
          });
        }
      }

      for (const ap of annualPayments) {
        if (!(ap.due_months || []).includes(cNum)) continue;
        if (!isAnnualPaidIn(ap.id, cursor)) {
          overduePayments.push({
            kind: 'annual',
            id: ap.id,
            name: ap.name,
            amountCents: Math.round(Number(ap.amount_cents) || 0),
            dueDay: 1,
            billingMonth: cursor,
            dateLabel: cShort,
            isOverdue: true,
            envelopeKey: 'annual'
          });
        }
      }

      cursor = shiftMonth(cursor, 1);
    }
  }
  overduePayments.sort((a, b) => a.billingMonth.localeCompare(b.billingMonth) || a.dueDay - b.dueDay);

  // Платежі вибраного місяця (Вода 45 € — раз на 2 місяці!)
  const monthBills = [];
  const viewMonthNum = getMonthNumber(viewMonth);
  const viewShort = formatShortMonthGenitive(viewMonth);

  for (const rp of activeFixedView) {
    if (!rp.activeInView) continue;
    const interval = Number(rp.interval_months) || 1;
    const isBimonthlyBillMonth = interval !== 2 || !rp.start_month || Math.abs(monthDiff(rp.start_month, viewMonth)) % 2 === 1;
    if (interval === 2 && !isBimonthlyBillMonth && !rp.paidView) continue;
    const dueDay = rp.due_day || 1;
    const isOverdueNow = !rp.paidView && (viewMonth < currentMonth || (viewMonth === currentMonth && todayDay > dueDay));
    monthBills.push({
      kind: 'recurring',
      id: rp.id,
      debtId: rp.debt_id || null,
      name: rp.name,
      amountCents: rp.amountCents * (interval === 2 ? 2 : 1),
      dueDay,
      billingMonth: viewMonth,
      dateLabel: `${dueDay} ${viewShort}`,
      paid: rp.paidView,
      isOverdue: isOverdueNow,
      envelopeKey: 'fixed'
    });
  }

  for (const d of debtsComputed) {
    if (d.isLinkedToFixed || d.expectedThisMonthCents <= 0) continue;
    const dueDay = d.due_day || 15;
    const isOverdueNow = !d.paidView && (viewMonth < currentMonth || (viewMonth === currentMonth && todayDay > dueDay));
    monthBills.push({
      kind: 'debt',
      id: d.id,
      debtId: d.id,
      name: d.name,
      amountCents: d.expectedThisMonthCents,
      dueDay,
      billingMonth: viewMonth,
      dateLabel: `${dueDay} ${viewShort}`,
      paid: d.paidView,
      isOverdue: isOverdueNow,
      envelopeKey: 'fixed'
    });
  }

  for (const ap of annualPayments) {
    if (!(ap.due_months || []).includes(viewMonthNum)) continue;
    const paid = isAnnualPaidIn(ap.id, viewMonth);
    monthBills.push({
      kind: 'annual',
      id: ap.id,
      name: ap.name,
      amountCents: Math.round(Number(ap.amount_cents) || 0),
      dueDay: 1,
      billingMonth: viewMonth,
      dateLabel: viewShort,
      paid,
      isOverdue: !paid && viewMonth < currentMonth,
      envelopeKey: 'annual'
    });
  }

  monthBills.sort((a, b) => a.dueDay - b.dueDay);

  const unpaidCurrentBills = monthBills.filter((b) => !b.paid);
  const currentOverdue = unpaidCurrentBills.filter((b) => b.isOverdue);
  const currentUpcoming = unpaidCurrentBills.filter((b) => !b.isOverdue);
  const actionablePayments = [...overduePayments, ...currentOverdue, ...currentUpcoming];
  const nearestPayment = actionablePayments[0] || monthBills[0] || null;

  // Попередження 5.4: якщо рахунок до зарплати (напр. 4 лютого Іпотека) і в Депозиті не вистачає
  const depositWarnings = [];
  if (!hasPrimarySalaryForViewMonth) {
    for (const bill of unpaidCurrentBills) {
      if (bill.envelopeKey !== 'fixed') continue;
      if (bill.dueDay > (Number(rules.dailyCountUntilDay) || 5)) continue;
      const missingFromFixed = Math.max(0, bill.amountCents - Math.max(0, fixedBalanceCents));
      if (missingFromFixed > depositBalanceCents) {
        const missingCents = missingFromFixed - Math.max(0, depositBalanceCents);
        depositWarnings.push({
          name: bill.name,
          dateLabel: bill.dateLabel,
          amountCents: bill.amountCents,
          missingCents,
          message: `${bill.dateLabel} ${bill.name} ${formatEuroCents(bill.amountCents)}, бракує ${formatEuroCents(missingCents)}`,
          advice: `Притримай ${formatEuroCents(missingCents)} до зарплати`
        });
      }
    }
  }

  // Попередження за 2 місяці по річних платежах
  const annualWarnings = [];
  const warnMonths = Math.max(0, Number(rules.annualWarningMonths) || 2);
  let runningAnnualProjected = annualBalanceCents;
  for (let offset = 0; offset <= warnMonths; offset += 1) {
    const checkMonthKey = shiftMonth(viewMonth, offset);
    const checkMonthNum = getMonthNumber(checkMonthKey);
    if (offset > 0) {
      const checkPlan = getPlanForMonth(checkMonthKey, rules);
      runningAnnualProjected += Math.max(0, Math.round(Number(checkPlan.annualCents) || 0));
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

  // Світлофор і циферблат
  const hasSalaryDisplay = hasPrimarySalaryForViewMonth || (viewMonth < currentMonth && monthIncomeCents > 0);
  const dial = computeDialTicks(remainingCents, startOfMonthRemainingCents || Math.max(0, prevRemainingBalanceCents), 48);
  const pace = computePaceStatus({
    remainingCents,
    startOfMonthRemainingCents: startOfMonthRemainingCents || Math.max(0, prevRemainingBalanceCents),
    viewMonth,
    todayStr: today,
    hasSalary: hasSalaryDisplay,
    rules
  });

  // Звірка з банком (розділ 8)
  const reconciledMap = state.settings?.reconciled_months || {};
  const needsReconciliation = hasPrimarySalaryForViewMonth && !reconciledMap[viewMonth];

  return {
    today,
    currentMonth,
    viewMonth,
    prevMonth,
    nextMonth,
    rules,
    activeMember,
    activeRole,
    activePersonalKey,
    initialBalanceCents,
    accountBalanceCents: expectedAccountBalanceCents,
    invariant,
    envelopeBalancesAllTime,
    monthIncomeCents,
    monthExpenseCents,
    futureIncomeCents,
    futureIncomes,
    hasPrimarySalaryForViewMonth,
    salaryMissingAlert,
    advanceForNextMonthCents,
    advanceForViewMonthCents,
    upcomingAdvance,
    alreadyAllocatedViewMonth,
    prevRemainingBalanceCents,
    startOfMonthRemainingCents,
    remainingCents,
    fixedBalanceCents,
    activeFixedTotalCents,
    selfVladBalanceCents,
    selfPartnerBalanceCents,
    foodBalanceCents,
    fuelBalanceCents,
    fuelCarriedBeforeViewCents,
    annualBalanceCents,
    depositBalanceCents,
    depositGoalCents,
    reserveBalanceCents: depositBalanceCents, // alias for legacy checks
    reserveGoalCents: depositGoalCents,
    travelBalanceCents,
    depositLoans,
    depositWarnings,
    monthClosePrompt,
    foodCoverPrompt,
    finishedDebtsPrompts,
    needsReconciliation,
    reconciledRecord: reconciledMap[viewMonth] || null,
    homeEnvelopes,
    dial,
    pace,
    activeFixedView,
    rolloverBalances,
    debtsComputed,
    totalDebtRemainingCents,
    annualPayments,
    annualWarnings,
    overduePayments: [...overduePayments, ...currentOverdue],
    monthBills,
    actionablePayments,
    nearestPayment,
    unplannedThisMonth,
    unplannedPrevMonth,
    unplannedDiffCents: unplannedThisMonth.totalCents - unplannedPrevMonth.totalCents
  };
}

/**
 * Експорт усіх операцій у CSV із UTF-8 BOM.
 */
export function generateCSV(state) {
  const categories = new Map((state.categories || []).map((c) => [c.id, c.name]));
  const members = new Map((state.members || []).map((m) => [m.user_id, m.display_name]));
  const debts = new Map((state.debts || []).map((d) => [d.id, d.name]));
  const recurring = new Map((state.recurringPayments || []).map((r) => [r.id, r.name]));
  const annual = new Map((state.annualPayments || []).map((a) => [a.id, a.name]));

  const rows = [
    ['Дата', 'Бюджетний місяць', 'Тип', 'Сума (€)', 'Конверт', 'Незаплановане', 'Категорія', 'Хто', "Прив'язка", 'Нотатка']
  ];

  const items = [];
  for (const tx of state.transactions || []) {
    const cents = toCents(tx.amount);
    const signed = tx.kind === 'income' ? cents : -cents;
    const envKey = getTxEnvelopeKey(tx);
    const envLabel = tx.kind === 'income'
      ? (isAdvanceIncomeTx(tx) ? 'Аванс (розподілено)' : 'Розподілено')
      : (ENVELOPE_META[envKey]?.shortLabel || envKey);

    let linkInfo = '';
    if (tx.debt_id) linkInfo = `Борг: ${debts.get(tx.debt_id) || ''}`;
    else if (tx.recurring_payment_id) linkInfo = `Фіксований: ${recurring.get(tx.recurring_payment_id) || ''}`;
    else if (tx.annual_payment_id) linkInfo = `Річний: ${annual.get(tx.annual_payment_id) || ''}`;
    if (tx.is_reconciliation) linkInfo = 'Звірка з банком';

    const unplannedLabel = tx.is_unplanned
      ? (tx.unplanned_urgent ? 'Так (терміново)' : 'Так')
      : 'Ні';

    items.push({
      date: tx.entry_date || '',
      created: tx.created_at || '',
      row: [
        tx.entry_date || '',
        tx.billing_month || getMonthKey(tx.entry_date),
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
