import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_BUDGET_RULES,
  DEFAULT_FIXED_PAYMENTS,
  computeDialTicks,
  computeFinancialState,
  computePaceStatus,
  formatEnvelopeValueDisplay,
  generateCSV,
  previewIncomeDistribution,
  suggestBillingMonthForExpense,
  suggestBillingMonthForIncome,
  toCents
} from '../accounting.js';
import { backend } from '../supabaseClient.js';

function allocMap(res) {
  const m = {};
  for (const a of res.allocations) m[a.envelopeKey] = a.amountCents;
  return m;
}

function makeBaseState(overrides = {}) {
  return {
    settings: {
      id: 1,
      initial_balance: 0,
      budget_rules: DEFAULT_BUDGET_RULES,
      reconciled_months: {}
    },
    members: [
      { user_id: 'u-vlad', slot: 1, display_name: 'Vlad', income_role: 'primary' },
      { user_id: 'u-masha', slot: 2, display_name: 'Masha', income_role: 'partner' }
    ],
    categories: [],
    recurringPayments: DEFAULT_FIXED_PAYMENTS.map((fp, i) => ({
      id: i + 1,
      name: fp.name,
      amount: fp.amountCents / 100,
      due_day: fp.due_day,
      rollover_unused: fp.rollover_unused,
      interval_months: fp.interval_months,
      start_month: fp.start_month,
      duration_months: fp.duration_months,
      debt_id: fp.linkedDebt ? i + 1 : null,
      is_active: true
    })),
    debts: DEFAULT_FIXED_PAYMENTS.filter((fp) => fp.linkedDebt).map((fp, i) => ({
      id: i + 1,
      name: fp.name,
      remaining_amount: fp.amountCents * 12 / 100,
      monthly_payment: fp.amountCents / 100,
      due_day: fp.due_day,
      is_active: true
    })),
    annualPayments: [
      { id: 1, name: 'Страховка авто', amount_cents: 20000, due_months: [1, 2, 3], is_active: true },
      { id: 2, name: 'IBI', amount_cents: 10000, due_months: [4, 9], is_active: true },
      { id: 3, name: 'Подарунки', amount_cents: 20000, due_months: [12], is_active: true }
    ],
    incomeAllocations: [],
    envelopeTransfers: [],
    wordRules: [],
    transactions: [],
    ...overrides
  };
}

function addIncome(state, { id, amountCents, entryDate, billingMonth, role = 'primary', who = 'u-vlad', note = 'Зарплата' }) {
  const fin = computeFinancialState(state, billingMonth, entryDate, who);
  const pv = previewIncomeDistribution({
    amountCents,
    role,
    monthKey: billingMonth,
    alreadyAllocatedMonth: fin.alreadyAllocatedViewMonth,
    currentFuelBalanceCents: fin.fuelCarriedBeforeViewCents,
    currentDepositBalanceCents: fin.depositBalanceCents,
    carryoverFoodDeficitCents: fin.foodBalanceCents < 0 ? Math.abs(fin.foodBalanceCents) : 0,
    rules: fin.rules,
    activeFixedTotalCents: fin.activeFixedTotalCents > 0 ? fin.activeFixedTotalCents : null
  });
  state.transactions.push({
    id,
    kind: 'income',
    amount: amountCents / 100,
    who_user_id: who,
    entry_date: entryDate,
    billing_month: billingMonth,
    note
  });
  let aid = id * 100;
  for (const a of pv.allocations) {
    if (a.amountCents > 0) {
      state.incomeAllocations.push({
        id: aid++,
        transaction_id: id,
        billing_month: billingMonth,
        envelope_key: a.envelopeKey,
        amount_cents: a.amountCents
      });
    }
  }
  return pv;
}

test('toCents parses European and decimal formats strictly in integer cents', () => {
  assert.equal(toCents('1 022,78'), 102278);
  assert.equal(toCents('1.200'), 120000);
  assert.equal(toCents('62,30 €'), 6230);
  assert.equal(toCents(277.22), 27722);
});

test('DEFAULT_FIXED_PAYMENTS sums to 1022,78 € with Mortgage due day = 4', () => {
  const total = DEFAULT_FIXED_PAYMENTS.reduce((s, p) => s + p.amountCents, 0);
  assert.equal(total, 102278);
  const mortgage = DEFAULT_FIXED_PAYMENTS.find((p) => p.name === 'Іпотека');
  assert.equal(mortgage.due_day, 4);
});

test('SPEC TEST 1: 24.12.2026 Vlad 1000 € advance for Jan 2027 leaves Dec unchanged', () => {
  assert.equal(suggestBillingMonthForIncome('2026-12-24'), '2027-01');
  assert.equal(suggestBillingMonthForIncome('2027-01-02'), '2027-01');

  const st = makeBaseState();
  const pv = addIncome(st, { id: 1, amountCents: 100000, entryDate: '2026-12-24', billingMonth: '2027-01' });
  const m = allocMap(pv);
  assert.equal(m.self_vlad, 15000);
  assert.equal(m.fixed, 85000);
  assert.equal(m.annual, 0);
  assert.equal(m.fuel, 0);
  assert.equal(m.remaining, 0);

  // December sees NO balance changes, only «Уже на січень: 1000 €»
  const dec = computeFinancialState(st, '2026-12', '2026-12-24', 'u-vlad');
  assert.equal(dec.remainingCents, 0);
  assert.equal(dec.selfVladBalanceCents, 0);
  assert.equal(dec.upcomingAdvance?.amountCents, 100000);
  assert.equal(dec.invariant.ok, true);
  assert.equal(dec.invariant.diffCents, 0);

  // Jan before salary shows «Чекаємо зарплату», NOT red «Стоп»
  const janWait = computeFinancialState(st, '2027-01', '2027-01-01', 'u-vlad');
  assert.equal(janWait.hasPrimarySalaryForViewMonth, false);
  assert.equal(janWait.pace.status, 'waiting');
  assert.equal(janWait.pace.label, 'Чекаємо зарплату');
  assert.equal(janWait.invariant.ok, true);
});

test('SPEC TEST 2 & 3: 1000 advance + 1000 salary === 2000 at once', () => {
  const stSplit = makeBaseState();
  addIncome(stSplit, { id: 1, amountCents: 100000, entryDate: '2026-12-24', billingMonth: '2027-01' });
  const pv2 = addIncome(stSplit, { id: 2, amountCents: 100000, entryDate: '2027-01-02', billingMonth: '2027-01' });
  const m2 = allocMap(pv2);
  assert.equal(m2.self_vlad, 15000);
  assert.equal(m2.fixed, 17278);
  assert.equal(m2.annual, 20000);
  assert.equal(m2.fuel, 20000);
  assert.equal(m2.remaining, 27722);
  const finSplit = computeFinancialState(stSplit, '2027-01', '2027-01-02', 'u-vlad');
  assert.equal(finSplit.invariant.ok, true);

  const stOne = makeBaseState();
  addIncome(stOne, { id: 1, amountCents: 200000, entryDate: '2027-01-02', billingMonth: '2027-01' });
  const finOne = computeFinancialState(stOne, '2027-01', '2027-01-02', 'u-vlad');
  assert.equal(finOne.selfVladBalanceCents, finSplit.selfVladBalanceCents);
  assert.equal(finOne.fixedBalanceCents, finSplit.fixedBalanceCents);
  assert.equal(finOne.annualBalanceCents, finSplit.annualBalanceCents);
  assert.equal(finOne.fuelBalanceCents, finSplit.fuelBalanceCents);
  assert.equal(finOne.remainingCents, finSplit.remainingCents);
  assert.equal(finOne.depositBalanceCents, finSplit.depositBalanceCents);
  assert.equal(finOne.travelBalanceCents, finSplit.travelBalanceCents);
  assert.equal(finOne.invariant.ok, true);
});

test('SPEC TEST 4: Jan Vlad 3000 € -> Remaining capped at 300, excess 827,22 to Deposit', () => {
  const st = makeBaseState();
  const pv = addIncome(st, { id: 1, amountCents: 300000, entryDate: '2027-01-03', billingMonth: '2027-01' });
  const m = allocMap(pv);
  assert.equal(m.self_vlad, 45000);
  assert.equal(m.fixed, 102278);
  assert.equal(m.annual, 20000);
  assert.equal(m.fuel, 20000);
  assert.equal(m.remaining, 30000);
  assert.equal(m.deposit, 82722);
  const fin = computeFinancialState(st, '2027-01', '2027-01-03', 'u-vlad');
  assert.equal(fin.invariant.ok, true);
});

test('SPEC TEST 5 & 6: Mortgage 406,17 borrowed from Deposit on 04.02, auto-repaid on 05.02 salary', () => {
  const st = makeBaseState();
  st.settings.initial_balance = 1000; // Deposit = 1 000 €
  // 04.02 mortgage before salary
  st.envelopeTransfers.push({
    id: 1, from_envelope: 'deposit', to_envelope: 'fixed', amount_cents: 40617,
    billing_month: '2027-02', entry_date: '2027-02-04', reason: 'deposit_loan',
    linked_transaction_id: 10, note: 'Позичено з депозиту: 406,17 €'
  });
  st.transactions.push({
    id: 10, kind: 'expense', amount: 406.17, who_user_id: 'u-vlad',
    entry_date: '2027-02-04', billing_month: '2027-02', envelope_key: 'fixed',
    recurring_payment_id: 1, debt_id: 1, note: 'Іпотека'
  });

  const beforeSal = computeFinancialState(st, '2027-02', '2027-02-04', 'u-vlad');
  assert.equal(beforeSal.depositBalanceCents, 59383);
  assert.equal(beforeSal.depositLoans.totalOutstandingCents, 40617);
  assert.equal(beforeSal.invariant.ok, true);

  // 05.02 salary 2000 € (Fuel was 0) + auto-repayment
  const pv = addIncome(st, { id: 11, amountCents: 200000, entryDate: '2027-02-05', billingMonth: '2027-02' });
  const fixedAlloc = pv.allocations.find((a) => a.envelopeKey === 'fixed').amountCents;
  const repay = Math.min(fixedAlloc, beforeSal.depositLoans.byMonth['2027-02']);
  st.envelopeTransfers.push({
    id: 2, from_envelope: 'fixed', to_envelope: 'deposit', amount_cents: repay,
    billing_month: '2027-02', entry_date: '2027-02-05', reason: 'deposit_repay',
    linked_transaction_id: 11, note: 'Повернено в депозит: 406,17 €'
  });

  const afterSal = computeFinancialState(st, '2027-02', '2027-02-05', 'u-vlad');
  assert.equal(afterSal.depositBalanceCents, 100000);
  assert.equal(afterSal.remainingCents, 27722);
  assert.equal(afterSal.depositLoans.totalOutstandingCents, 0);
  assert.equal(afterSal.monthBills.find((b) => b.name === 'Іпотека')?.paid, true);
  assert.equal(afterSal.invariant.ok, true);
});

test('SPEC TEST 7: Deposit 1000, urgent repair 300 in April -> 700; May salary refills +100 -> 800', () => {
  const st = makeBaseState();
  st.settings.initial_balance = 1000;
  st.transactions.push({
    id: 1, kind: 'expense', amount: 300, who_user_id: 'u-vlad',
    entry_date: '2027-04-10', billing_month: '2027-04', envelope_key: 'deposit',
    is_unplanned: true, unplanned_urgent: true, note: 'Терміновий ремонт'
  });
  const apr = computeFinancialState(st, '2027-04', '2027-04-10', 'u-vlad');
  assert.equal(apr.depositBalanceCents, 70000);
  assert.equal(apr.invariant.ok, true);

  addIncome(st, { id: 2, amountCents: 200000, entryDate: '2027-05-03', billingMonth: '2027-05' });
  const may = computeFinancialState(st, '2027-05', '2027-05-03', 'u-vlad');
  assert.equal(may.depositBalanceCents, 80000);
  assert.equal(may.travelBalanceCents, 0);
  assert.equal(may.invariant.ok, true);
});

test('SPEC TEST 8: Jan ends −22,78 -> Feb Vlad 2000 leaves 254,44 (deficit never disappears)', () => {
  const st = makeBaseState();
  addIncome(st, { id: 1, amountCents: 200000, entryDate: '2027-01-03', billingMonth: '2027-01' });
  st.transactions.push({
    id: 2, kind: 'expense', amount: 300, who_user_id: 'u-vlad',
    entry_date: '2027-01-20', billing_month: '2027-01', envelope_key: 'remaining', note: 'Покупки'
  });
  const jan = computeFinancialState(st, '2027-01', '2027-01-25', 'u-vlad');
  assert.equal(jan.remainingCents, -2278);

  // Spend fuel completely so Feb needs full 200 € fuel
  st.transactions.push({
    id: 3, kind: 'expense', amount: 200, who_user_id: 'u-vlad',
    entry_date: '2027-01-26', billing_month: '2027-01', envelope_key: 'fuel', note: 'Пальне'
  });
  addIncome(st, { id: 4, amountCents: 200000, entryDate: '2027-02-03', billingMonth: '2027-02' });
  const feb = computeFinancialState(st, '2027-02', '2027-02-03', 'u-vlad');
  assert.equal(feb.remainingCents, 25444);
  assert.equal(feb.invariant.ok, true);
});

test('SPEC TEST 9: Remaining 40, Deposit 200, user accepts month-close sweep -> Deposit 240', () => {
  const st = makeBaseState();
  st.settings.initial_balance = 200; // Deposit = 200 €
  addIncome(st, { id: 1, amountCents: 200000, entryDate: '2027-01-03', billingMonth: '2027-01' });
  st.transactions.push({
    id: 2, kind: 'expense', amount: 237.22, who_user_id: 'u-vlad',
    entry_date: '2027-01-20', billing_month: '2027-01', envelope_key: 'remaining', note: 'Витрати'
  });
  const jan = computeFinancialState(st, '2027-01', '2027-01-31', 'u-vlad');
  assert.equal(jan.remainingCents, 4000);
  assert.equal(jan.depositBalanceCents, 20000);

  st.envelopeTransfers.push({
    id: 1, from_envelope: 'remaining', to_envelope: 'deposit', amount_cents: 4000,
    billing_month: '2027-01', entry_date: '2027-02-03', reason: 'month_close', note: 'Залишок січня'
  });
  const after = computeFinancialState(st, '2027-01', '2027-02-03', 'u-vlad');
  assert.equal(after.remainingCents, 0);
  assert.equal(after.depositBalanceCents, 24000);
  assert.equal(after.invariant.ok, true);
});

test('SPEC TEST 10: Fuel leftover 50, Jan-Mar, Vlad 2000 -> Fuel +150, Remaining 300, Deposit +27,22', () => {
  const st = makeBaseState();
  // Prior fuel leftover = 50 € via initial income alloc in Dec
  st.transactions.push({
    id: 1, kind: 'income', amount: 50, who_user_id: 'u-vlad',
    entry_date: '2026-12-10', billing_month: '2026-12', note: 'Залишок пального'
  });
  st.incomeAllocations.push({
    id: 1, transaction_id: 1, billing_month: '2026-12', envelope_key: 'fuel', amount_cents: 5000
  });

  const pv = addIncome(st, { id: 2, amountCents: 200000, entryDate: '2027-01-03', billingMonth: '2027-01' });
  const m = allocMap(pv);
  assert.equal(m.fuel, 15000);
  assert.equal(m.remaining, 30000);
  assert.equal(m.deposit, 2722);
  const fin = computeFinancialState(st, '2027-01', '2027-01-03', 'u-vlad');
  assert.equal(fin.fuelBalanceCents, 20000);
  assert.equal(fin.invariant.ok, true);
});

test('SPEC TEST 11: Deposit 950, Partner 600, Food 0 -> Her 90, Food 400, Deposit +50, Travel +60', () => {
  const st = makeBaseState();
  st.settings.initial_balance = 950;
  const pv = addIncome(st, {
    id: 1, amountCents: 60000, entryDate: '2027-02-10', billingMonth: '2027-02',
    role: 'partner', who: 'u-masha'
  });
  const m = allocMap(pv);
  assert.equal(m.self_partner, 9000);
  assert.equal(m.food, 40000);
  assert.equal(m.deposit, 5000);
  assert.equal(m.travel, 6000);
  const fin = computeFinancialState(st, '2027-02', '2027-02-10', 'u-masha');
  assert.equal(fin.depositBalanceCents, 100000);
  assert.equal(fin.travelBalanceCents, 6000);
  assert.equal(fin.invariant.ok, true);
});

test('SPEC TEST 12: Double-tap with same client_request_id creates strictly ONE record + duplicate bill blocked', async () => {
  backend.resetLocalState();
  const reqId = 'double-tap-key-1';
  const tx1 = await backend.createTransaction({
    kind: 'expense', amount_cents: 1250, envelope_key: 'remaining',
    entry_date: '2027-01-10', billing_month: '2027-01', note: 'Кава', client_request_id: reqId
  });
  const tx2 = await backend.createTransaction({
    kind: 'expense', amount_cents: 1250, envelope_key: 'remaining',
    entry_date: '2027-01-10', billing_month: '2027-01', note: 'Кава', client_request_id: reqId
  });
  assert.equal(tx1.id, tx2.id);
  const snap = await backend.fetchAllData();
  assert.equal(snap.transactions.length, 1);

  // Duplicate bill for same month must throw
  await backend.payBillWithOptionalLoan({
    amountCents: 40617, whoUserId: 'local-user-1', entryDate: '2027-01-04',
    billingMonth: '2027-01', note: 'Іпотека', envelopeKey: 'fixed',
    recurringPaymentId: snap.recurringPayments[0].id
  });
  await assert.rejects(
    () => backend.payBillWithOptionalLoan({
      amountCents: 40617, whoUserId: 'local-user-1', entryDate: '2027-01-04',
      billingMonth: '2027-01', note: 'Іпотека', envelopeKey: 'fixed',
      recurringPaymentId: snap.recurringPayments[0].id
    }),
    /уже оплачено/
  );
  backend.resetLocalState();
});

test('Color thresholds (80/40%) + Waiting state + daily count until 5th of next month', () => {
  const waiting = computePaceStatus({ remainingCents: 0, startOfMonthRemainingCents: 0, viewMonth: '2027-01', todayStr: '2027-01-02', hasSalary: false });
  assert.equal(waiting.status, 'waiting');
  assert.equal(waiting.label, 'Чекаємо зарплату');

  // Jan 11 -> until Feb 5 inclusive = (31 - 11 + 1) + 5 = 26 days
  const green = computePaceStatus({ remainingCents: 27722, startOfMonthRemainingCents: 27722, viewMonth: '2027-01', todayStr: '2027-01-11', hasSalary: true });
  assert.equal(green.daysLeft, 26);
  assert.equal(green.status, 'green');
  assert.equal(green.label, 'У нормі');

  // 50% of planned daily -> yellow
  const yellow = computePaceStatus({ remainingCents: 10000, startOfMonthRemainingCents: 30000, viewMonth: '2027-01', todayStr: '2027-01-15', hasSalary: true });
  assert.equal(yellow.status, 'yellow');
  assert.equal(yellow.label, 'Зашвидко');

  // <40% of planned daily -> red
  const red = computePaceStatus({ remainingCents: 2000, startOfMonthRemainingCents: 30000, viewMonth: '2027-01', todayStr: '2027-01-05', hasSalary: true });
  assert.equal(red.status, 'red');
  assert.equal(red.label, 'Стоп');
});

test('Dial ticks, Food overspend, Water bimonthly, multi-month overdue, and CSV columns', () => {
  assert.equal(computeDialTicks(24872, 27722, 48).litTicks, 43);
  assert.equal(computeDialTicks(0, 27722, 48).litTicks, 0);
  assert.equal(formatEnvelopeValueDisplay({ key: 'food', balanceCents: -1850 }).text, 'Перевитрата 18,50 €');

  // Expense billing month before salary belongs to previous budget period
  assert.equal(suggestBillingMonthForExpense('2027-02-03', [], DEFAULT_BUDGET_RULES), '2027-01');
  assert.equal(
    suggestBillingMonthForExpense('2027-02-03', [{ kind: 'income', entry_date: '2027-02-02', billing_month: '2027-02' }], DEFAULT_BUDGET_RULES),
    '2027-02'
  );

  // Water (interval 2, start 2027-01): bill 45 € appears in Feb, not Jan
  const st = makeBaseState();
  addIncome(st, { id: 1, amountCents: 200000, entryDate: '2027-01-03', billingMonth: '2027-01' });
  const jan = computeFinancialState(st, '2027-01', '2027-01-10', 'u-vlad');
  assert.equal(jan.monthBills.some((b) => b.name === 'Вода'), false);
  const feb = computeFinancialState(st, '2027-02', '2027-02-10', 'u-vlad');
  assert.equal(feb.monthBills.find((b) => b.name === 'Вода')?.amountCents, 4500);

  // Overdue from 2 months ago stays visible
  const mar = computeFinancialState(st, '2027-03', '2027-03-10', 'u-vlad');
  assert.equal(mar.overduePayments.some((p) => p.billingMonth === '2027-01' && p.name === 'Іпотека'), true);

  const csv = generateCSV(st);
  assert.ok(csv.startsWith('\uFEFF'));
  assert.ok(csv.includes('Бюджетний місяць'));
  assert.ok(csv.includes('Конверт'));
  assert.ok(csv.includes('Незаплановане'));
});
