import test from 'node:test';
import assert from 'node:assert/strict';
import {
  extractAmountCents,
  extractPrimaryKeyword,
  matchEnvelopeKey,
  parseVoiceExpenses
} from '../parser.js';

test('TASK.md Voice Test 1: «кава 3 євро 50» -> 350 cents, remaining', () => {
  const items = parseVoiceExpenses('кава 3 євро 50', { lang: 'uk' });
  assert.equal(items.length, 1);
  assert.equal(items[0].amountCents, 350);
  assert.equal(items[0].envelopeKey, 'remaining');
  assert.equal(items[0].title, 'Кава');
});

test('TASK.md Voice Test 2: «навушники 25 євро», незаплановане', () => {
  const items = parseVoiceExpenses('навушники 25 євро, незаплановане', { lang: 'uk' });
  assert.equal(items.length, 1);
  assert.equal(items[0].amountCents, 2500);
  assert.equal(items[0].envelopeKey, 'remaining');
  assert.equal(items[0].isUnplanned, true);
  assert.equal(items[0].title, 'Навушники');
});

test('TASK.md Voice Test 3: «заправка 40 євро» -> 4000 cents, fuel', () => {
  const items = parseVoiceExpenses('заправка 40 євро', { lang: 'uk' });
  assert.equal(items.length, 1);
  assert.equal(items[0].amountCents, 4000);
  assert.equal(items[0].envelopeKey, 'fuel');
});

test('TASK.md Voice Test 4: «Mercadona 62,30» -> 6230 cents, food', () => {
  const items = parseVoiceExpenses('Mercadona 62,30', { lang: 'uk' });
  assert.equal(items.length, 1);
  assert.equal(items[0].amountCents, 6230);
  assert.equal(items[0].envelopeKey, 'food');
  assert.equal(items[0].title, 'Mercadona');
});

test('TASK.md Voice Test 5: «2 кави 5 євро» -> 500 cents (NOT 200)', () => {
  const items = parseVoiceExpenses('2 кави 5 євро', { lang: 'uk' });
  assert.equal(items.length, 1);
  assert.equal(items[0].amountCents, 500);
});

test('TASK.md Voice Test 6: «1.200 євро» -> 120000 cents (NOT 120)', () => {
  assert.equal(extractAmountCents('1.200 євро'), 120000);
  const items = parseVoiceExpenses('1.200 євро', { lang: 'uk' });
  assert.equal(items.length, 1);
  assert.equal(items[0].amountCents, 120000);
});

test('Spanish phrases & multi-expense splitting (UA + ES)', () => {
  const gas = parseVoiceExpenses('gasolina 40 euros', { lang: 'es' });
  assert.equal(gas.length, 1);
  assert.equal(gas[0].amountCents, 4000);
  assert.equal(gas[0].envelopeKey, 'fuel');

  const multiUa = parseVoiceExpenses('кава 3 євро 50 і навушники 25 євро', { lang: 'uk' });
  assert.equal(multiUa.length, 2);
  assert.equal(multiUa[0].amountCents, 350);
  assert.equal(multiUa[0].title, 'Кава');
  assert.equal(multiUa[1].amountCents, 2500);
  assert.equal(multiUa[1].title, 'Навушники');

  const multiEs = parseVoiceExpenses('café 3 euros 50 y auriculares 25 euros', { lang: 'es' });
  assert.equal(multiEs.length, 2);
  assert.equal(multiEs[0].amountCents, 350);
  assert.equal(multiEs[1].amountCents, 2500);

  const centsWord = parseVoiceExpenses('хліб 3 євро і 50 центів', { lang: 'uk' });
  assert.equal(centsWord.length, 1);
  assert.equal(centsWord[0].amountCents, 350);
});

test('Learned rules override built-in envelope matching', () => {
  assert.equal(matchEnvelopeKey('кава в центрі', { 'кава': 'self_vlad' }), 'self_vlad');
  assert.equal(matchEnvelopeKey('mercadona', { 'mercadona': 'remaining' }), 'remaining');
  assert.equal(extractPrimaryKeyword('Кава 3,50'), 'кава');
});
