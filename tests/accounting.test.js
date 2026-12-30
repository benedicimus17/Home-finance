import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_ANNUAL_PAYMENTS,
  DEFAULT_BUDGET_RULES,
  DEFAULT_FIXED_PAYMENTS,
  computeDialTicks,
  computeFinancialState,
  computePaceStatus,
  formatEnvelopeValueDisplay,
  formatEuroCents,
  generateCSV,
  isFixedPaymentActiveInMonth,
  previewIncomeDistribution,
  toCents
} from '../accounting.js';

function makeMembers() {
  return [
    { user_id: 'u-vlad', slot: 1, display_name: 'Влад', income_role: 'primary' },
    { user_id: 'u-partner', slot: 2, display_name: 'Партнерка', income_role: 'partner' }
  ];
}

function allocMap(result) {
  return Object.fromEntries(result.allocations.map((a) => [a.envelopeKey, a.amountCents]));
}

test('toCents parses European and decimal formats strictly in integer cents', () => {
  assert.equal(toCents(2000), 200000);
  assert.equal(toCents('1 022,78'), 102278);
  assert.equal(toCents('62,30'), 6230);
  assert.equal(toCents('1.200'), 120000);
  assert.equal(toCents('1.200,50'), 120050);
  assert.equal(toCents('3.5'), 350);
  assert.equal(formatEuroCents(102278), '1 022,78 €');
  assert.equal(formatEuroCents(30000), '300 €');
  assert.equal(formatEuroCents(-1850), '−18,50 €');
});

test('DEFAULT_FIXED_PAYMENTS sum strictly to 1022,78 € (102278 cents)', () => {
  const sum = DEFAULT_FIXED_PAYMENTS.reduce((s, p) => s + p.amountCents, 0);
  assert.equal(sum, 102278);
});

test('TEST A: Jan 2027, Vlad 2000 €', () => {
  const res = previewIncomeDistribution({
    amountCents: 200000,
    role: 'primary',
    monthKey: '2027-01',
    alreadyAllocatedMonth: {},
    rules: DEFAULT_BUDGET_RULES
  });
  const m = allocMap(res);
  assert.equal(m.self_vlad, 30000);
  assert.equal(m.fixed, 102278);
  assert.equal(m.annual, 20000);
  assert.equal(m.fuel, 20000);
  assert.equal(m.reserve, 0);
  assert.equal(m.remaining, 27722);
  assert.equal(res.shortfalls.length, 0);
  assert.equal(
    res.allocations.reduce((s, a) => s + a.amountCents, 0),
    200000
  );
});

test('TEST B: Apr 2027, Vlad 2000 €', () => {
  const res = previewIncomeDistribution({
    amountCents: 200000,
    role: 'primary',
    monthKey: '2027-04',
    alreadyAllocatedMonth: {},
    rules: DEFAULT_BUDGET_RULES
  });
  const m = allocMap(res);
  assert.equal(m.self_vlad, 30000);
  assert.equal(m.fixed, 102278);
  assert.equal(m.annual, 10000);
  assert.equal(m.fuel, 20000);
  assert.equal(m.reserve, 10000);
  assert.equal(m.remaining, 27722);
  assert.equal(res.shortfalls.length, 0);
});

test('TEST V: Partner 100 €', () => {
  const res = previewIncomeDistribution({
    amountCents: 10000,
    role: 'partner',
    monthKey: '2027-01',
    alreadyAllocatedMonth: {},
    rules: DEFAULT_BUDGET_RULES
  });
  const m = allocMap(res);
  assert.equal(m.self_partner, 1500);
  assert.equal(m.food, 8500);
  assert.equal(m.reserve, 0);
});

test('TEST G: After V, Partner +600 € same month', () => {
  const res = previewIncomeDistribution({
    amountCents: 60000,
    role: 'partner',
    monthKey: '2027-01',
    alreadyAllocatedMonth: { self_partner: 1500, food: 8500, reserve: 0 },
    rules: DEFAULT_BUDGET_RULES
  });
  const m = allocMap(res);
  assert.equal(m.self_partner, 9000);
  assert.equal(m.food, 31500);
  assert.equal(m.reserve, 19500);
});

test('Second income in same month + shortfall warning', () => {
  const first = previewIncomeDistribution({
    amountCents: 130000,
    role: 'primary',
    monthKey: '2027-01',
    alreadyAllocatedMonth: {},
    rules: DEFAULT_BUDGET_RULES
  });
  const m1 = allocMap(first);
  assert.equal(m1.self_vlad, 19500); // 15% of 1300
  assert.equal(m1.fixed, 102278);
  assert.equal(m1.annual, 8222);
  assert.equal(m1.fuel, 0);
  assert.equal(m1.remaining, 0);
  assert.deepEqual(
    first.shortfalls.map((s) => [s.envelopeKey, s.missingCents]),
    [['annual', 11778], ['fuel', 20000]]
  );

  const second = previewIncomeDistribution({
    amountCents: 70000,
    role: 'primary',
    monthKey: '2027-01',
    alreadyAllocatedMonth: m1,
    rules: DEFAULT_BUDGET_RULES
  });
  const m2 = allocMap(second);
  assert.equal(m2.self_vlad, 10500); // 15% of 700
  assert.equal(m2.fixed, 0);         // already full
  assert.equal(m2.annual, 11778);    // only shortfall
  assert.equal(m2.fuel, 20000);      // unfilled fuel
  assert.equal(m2.reserve, 0);
  assert.equal(m2.remaining, 27722); // rest
  assert.equal(second.shortfalls.length, 0);
});

test('Refinement #3: Radial dial ticks formula (248,72 / 277,22 = 90% = 43/48; 0 or negative = 0)', () => {
  assert.deepEqual(computeDialTicks(24872, 27722, 48), { pct: 90, litTicks: 43, totalTicks: 48 });
  assert.deepEqual(computeDialTicks(0, 27722, 48), { pct: 0, litTicks: 0, totalTicks: 48 });
  assert.deepEqual(computeDialTicks(-1240, 27722, 48), { pct: 0, litTicks: 0, totalTicks: 48 });
  assert.deepEqual(computeDialTicks(1000, 0, 48), { pct: 0, litTicks: 0, totalTicks: 48 });
});

test('Pace status green / yellow / red', () => {
  const green = computePaceStatus({
    remainingCents: 24872,
    startOfMonthRemainingCents: 27722,
    viewMonth: '2027-01',
    todayStr: '2027-01-11'
  });
  assert.equal(green.status, 'green');
  assert.equal(green.perDayCents, 1184); // floor(24872 / 21)

  const yellow = computePaceStatus({
    remainingCents: 5000,
    startOfMonthRemainingCents: 27722,
    viewMonth: '2027-01',
    todayStr: '2027-01-11'
  });
  assert.equal(yellow.status, 'yellow');

  const red = computePaceStatus({
    remainingCents: -100,
    startOfMonthRemainingCents: 27722,
    viewMonth: '2027-01',
    todayStr: '2027-01-11'
  });
  assert.equal(red.status, 'red');
});

test('Refinement #5: Food overspend formats as «Перевитрата X €»', () => {
  const display = formatEnvelopeValueDisplay({
    key: 'food',
    balanceCents: -1850,
    capCents: 40000
  });
  assert.equal(display.text, 'Перевитрата 18,50 €');
  assert.equal(display.isOverspend, true);
});

test('Full sequential scenario after Test A + future income exclusion + unplanned count', () => {
  const incomeDist = previewIncomeDistribution({
    amountCents: 200000,
    role: 'primary',
    monthKey: '2027-01',
    rules: DEFAULT_BUDGET_RULES
  });

  const state = {
    settings: { initial_balance: 0, budget_rules: DEFAULT_BUDGET_RULES },
    members: makeMembers(),
    categories: [],
    recurringPayments: DEFAULT_FIXED_PAYMENTS.map((p, i) => ({
      id: i + 1,
      name: p.name,
      amount: p.amountCents / 100,
      due_day: p.due_day,
      rollover_unused: p.rollover_unused,
      interval_months: p.interval_months,
      start_month: p.start_month,
      duration_months: p.duration_months,
      debt_id: p.linkedDebt ? i + 1 : null,
      is_active: true
    })),
    debts: [],
    annualPayments: DEFAULT_ANNUAL_PAYMENTS.map((a, i) => ({ id: i + 1, ...a })),
    incomeAllocations: [
      ...incomeDist.allocations.map((a, idx) => ({
        id: idx + 1,
        transaction_id: 1,
        billing_month: '2027-01',
        envelope_key: a.envelopeKey,
        amount_cents: a.amountCents
      })),
      // Future income allocation (must NOT be counted before entry_date)
      { id: 99, transaction_id: 2, billing_month: '2027-01', envelope_key: 'remaining', amount_cents: 50000 }
    ],
    transactions: [
      { id: 1, kind: 'income', amount: 2000, who_user_id: 'u-vlad', entry_date: '2027-01-05', billing_month: '2027-01' },
      { id: 2, kind: 'income', amount: 500, who_user_id: 'u-vlad', entry_date: '2027-01-25', billing_month: '2027-01' },
      { id: 3, kind: 'expense', amount: 3.5, who_user_id: 'u-vlad', entry_date: '2027-01-10', billing_month: '2027-01', envelope_key: 'remaining', is_unplanned: false, note: 'Кава' },
      { id: 4, kind: 'expense', amount: 25, who_user_id: 'u-vlad', entry_date: '2027-01-10', billing_month: '2027-01', envelope_key: 'remaining', is_unplanned: true, note: 'Навушники' },
      { id: 5, kind: 'expense', amount: 40, who_user_id: 'u-vlad', entry_date: '2027-01-10', billing_month: '2027-01', envelope_key: 'fuel', is_unplanned: false, note: 'Заправка' },
      { id: 6, kind: 'expense', amount: 62.3, who_user_id: 'u-vlad', entry_date: '2027-01-10', billing_month: '2027-01', envelope_key: 'food', is_unplanned: false, note: 'Mercadona' }
    ]
  };

  const fin = computeFinancialState(state, '2027-01', '2027-01-11', 'u-vlad');
  assert.equal(fin.futureIncomeCents, 50000);
  assert.equal(fin.remainingCents, 24872); // 277.22 - 3.50 - 25.00
  assert.equal(fin.fuelBalanceCents, 16000); // 200 - 40
  assert.equal(fin.foodBalanceCents, -6230); // overspend
  assert.equal(fin.homeEnvelopes.find((e) => e.key === 'food').displayText, 'Перевитрата 62,30 €');
  assert.deepEqual(fin.unplannedThisMonth, { count: 1, totalCents: 2500 });
  assert.deepEqual(fin.dial, { pct: 90, litTicks: 43, totalTicks: 48 });
});

test('Teeth payment active in month 24 (2028-12), disappears in month 25 (2029-01)', () => {
  const teeth = { start_month: '2027-01', duration_months: 24, is_active: true };
  assert.equal(isFixedPaymentActiveInMonth(teeth, '2027-01'), true);
  assert.equal(isFixedPaymentActiveInMonth(teeth, '2028-12'), true);
  assert.equal(isFixedPaymentActiveInMonth(teeth, '2029-01'), false);
});

test('Overdue from previous month, utility rollover, and annual 2-month warning', () => {
  const state = {
    settings: { initial_balance: 0, budget_rules: DEFAULT_BUDGET_RULES },
    members: makeMembers(),
    categories: [],
    recurringPayments: [
      { id: 1, name: 'Світло', amount: 100, due_day: 20, rollover_unused: true, interval_months: 1, start_month: '2027-01', is_active: true },
      { id: 2, name: 'Вода', amount: 22.5, due_day: 28, rollover_unused: true, interval_months: 2, start_month: '2027-01', is_active: true }
    ],
    debts: [],
    annualPayments: [
      { id: 1, name: 'IBI', amount_cents: 10000, due_months: [4, 9], is_active: true }
    ],
    incomeAllocations: [],
    transactions: [
      // Jan: Light billed only 70 € instead of 100 € -> +30 € carries into Feb
      { id: 1, kind: 'expense', amount: 70, who_user_id: 'u-vlad', entry_date: '2027-01-20', billing_month: '2027-01', recurring_payment_id: 1, envelope_key: 'fixed' },
      // Jan: Water NOT billed (bi-monthly 45 € due every 2 months) -> 22.50 carries into Feb (+ 22.50 = 45 €)
      { id: 2, kind: 'income', amount: 2000, who_user_id: 'u-vlad', entry_date: '2027-01-05', billing_month: '2027-01' }
    ]
  };

  // In Feb 2027, checking rollover and 2-month warning for Apr IBI (100 €)
  const finFeb = computeFinancialState(state, '2027-02', '2027-02-05', 'u-vlad');
  const light = finFeb.rolloverBalances.find((r) => r.name === 'Світло');
  const water = finFeb.rolloverBalances.find((r) => r.name === 'Вода');
  assert.equal(light.balanceCents, 13000); // 100 + 100 - 70
  assert.equal(water.balanceCents, 4500);  // 22.50 + 22.50

  // Add an unpaid recurring payment active in Jan -> must show overdue in Feb
  state.recurringPayments.push({
    id: 3, name: 'Yoigo', amount: 64.9, due_day: 5, rollover_unused: false, interval_months: 1, start_month: '2027-01', is_active: true
  });
  const finFeb2 = computeFinancialState(state, '2027-02', '2027-02-05', 'u-vlad');
  assert.equal(finFeb2.overduePayments.length, 1);
  assert.equal(finFeb2.overduePayments[0].name, 'Yoigo');
  assert.equal(finFeb2.nearestPayment.isOverdue, true);

  // Annual warning: IBI 100 € in Apr (2 months ahead of Feb). Annual envelope has 0, projected +100 (Mar) +100 (Apr) = 200?
  // With 0 balance in Feb and 200 €/mo before switch -> warning only triggers when projected < due. Test shortfall explicitly:
  state.annualPayments.push({ id: 2, name: 'Страховка авто', amount_cents: 60000, due_months: [3], is_active: true });
  const finWarn = computeFinancialState(state, '2027-02', '2027-02-05', 'u-vlad');
  assert.ok(finWarn.annualWarnings.some((w) => w.name === 'Страховка авто' && w.shortfallCents === 40000));
});

test('generateCSV includes Конверт and Незаплановане columns with BOM', () => {
  const csv = generateCSV({
    members: makeMembers(),
    categories: [],
    debts: [],
    recurringPayments: [],
    annualPayments: [],
    transactions: [
      { id: 1, kind: 'expense', amount: 25, who_user_id: 'u-vlad', entry_date: '2027-01-10', envelope_key: 'remaining', is_unplanned: true, note: 'Навушники' }
    ]
  });
  assert.ok(csv.startsWith('\uFEFFДата;Тип;Сума (€);Конверт;Незаплановане'));
  assert.ok(csv.includes('−25,00') || csv.includes('-25,00'));
  assert.ok(csv.includes('Лишається;Так'));
});
