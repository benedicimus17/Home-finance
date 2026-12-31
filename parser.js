/**
 * Двомовний парсер голосового/текстового вводу витрат (українська + іспанська).
 * Повертає суми ВИКЛЮЧНО у цілих центах і ніколи нічого не зберігає без підтвердження.
 */

const CURRENCY_RE = '(?:євро|евро|euros?|eur|€)';
const CENTS_WORD_RE = '(?:цент[а-яіїєґ]*|céntimos?|centimos?|ctm?)';

const UK_WORDS = {
  'нуль': 0,
  'один': 1, 'одна': 1, 'одне': 1,
  'два': 2, 'дві': 2,
  'три': 3,
  'чотири': 4,
  "п'ять": 5, 'пять': 5,
  'шість': 6,
  'сім': 7,
  'вісім': 8,
  "дев'ять": 9, 'девять': 9,
  'десять': 10,
  'одинадцять': 11, 'дванадцять': 12, 'тринадцять': 13, 'чотирнадцять': 14,
  "п'ятнадцять": 15, 'пятнадцять': 15, 'шістнадцять': 16, 'сімнадцять': 17,
  'вісімнадцять': 18, "дев'ятнадцять": 19, 'девятнадцять': 19,
  'двадцять': 20, 'тридцять': 30, 'сорок': 40,
  "п'ятдесят": 50, 'пятдесят': 50, 'шістдесят': 60, 'сімдесят': 70,
  'вісімдесят': 80, "дев'яносто": 90, 'девяносто': 90,
  'сто': 100, 'двісті': 200, 'триста': 300, 'чотириста': 400,
  "п'ятсот": 500, 'пятсот': 500, 'шістсот': 600, 'сімсот': 700,
  'вісімсот': 800, "дев'ятсот": 900, 'девятсот': 900
};

const ES_WORDS = {
  'cero': 0, 'un': 1, 'uno': 1, 'una': 1, 'dos': 2, 'tres': 3, 'cuatro': 4,
  'cinco': 5, 'seis': 6, 'siete': 7, 'ocho': 8, 'nueve': 9, 'diez': 10,
  'once': 11, 'doce': 12, 'trece': 13, 'catorce': 14, 'quince': 15,
  'dieciséis': 16, 'dieciseis': 16, 'diecisiete': 17, 'dieciocho': 18, 'diecinueve': 19,
  'veinte': 20, 'veinticinco': 25, 'treinta': 30, 'cuarenta': 40, 'cincuenta': 50,
  'sesenta': 60, 'setenta': 70, 'ochenta': 80, 'noventa': 90,
  'cien': 100, 'ciento': 100, 'doscientos': 200, 'trescientos': 300,
  'cuatrocientos': 400, 'quinientos': 500
};

const BUILTIN_ENVELOPE_KEYWORDS = [
  {
    envelopeKey: 'food',
    keywords: [
      'mercadona', 'меркадона', 'lidl', 'лідл', 'продукти', 'продукты', 'їжа', 'їжу',
      'супермаркет', 'supermercado', 'comida', 'carrefour', 'consum', 'aldi', 'dia', 'alcampo'
    ]
  },
  {
    envelopeKey: 'fuel',
    keywords: [
      'заправка', 'заправку', 'бензин', 'пальне', 'паливо', 'дизель',
      'gasolina', 'gasolinera', 'diesel', 'diésel', 'repsol', 'cepsa', 'combustible', 'bp'
    ]
  },
  {
    envelopeKey: 'travel',
    keywords: ['подорож', 'відпустка', 'квиток', 'літак', 'viaje', 'vuelo', 'hotel']
  }
];

const UNPLANNED_KEYWORDS = [
  'незаплановане', 'незаплановано', 'незапланована', 'незаплановані',
  'no planificado', 'imprevisto', 'extra'
];

function normalizeText(str) {
  return String(str || '')
    .toLowerCase()
    .replace(/\u00a0/g, ' ')
    .replace(/[’`]/g, "'")
    .trim();
}

function parseNumberTokenToCents(numStr) {
  let s = String(numStr || '').replace(/[\s\u00a0]/g, '');
  if (!s) return null;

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
    // Європейський роздільник тисяч, наприклад "1.200" → 1200
    if (parts.length > 2 || (parts.length === 2 && parts[1].length === 3 && /^\d+$/.test(parts[0]))) {
      s = parts.join('');
    }
  }

  const num = Number(s);
  if (!Number.isFinite(num) || num <= 0) return null;
  return Math.round((num + Number.EPSILON) * 100);
}

function extractWordNumberCents(text) {
  const lower = normalizeText(text);
  if (lower.includes('півтори тисячі') || lower.includes('півтора тисячі')) return 150000;
  if (lower.includes('півсотні')) return 5000;

  const tokens = lower.replace(/[.,!?€;]/g, ' ').split(/\s+/).filter(Boolean);
  let total = 0;
  let current = 0;
  let found = false;

  for (const tok of tokens) {
    if (tok === 'тисяча' || tok === 'тисячі' || tok === 'тисяч' || tok === 'mil') {
      current = (current || 1) * 1000;
      total += current;
      current = 0;
      found = true;
    } else if (Object.prototype.hasOwnProperty.call(UK_WORDS, tok)) {
      current += UK_WORDS[tok];
      found = true;
    } else if (Object.prototype.hasOwnProperty.call(ES_WORDS, tok)) {
      current += ES_WORDS[tok];
      found = true;
    }
  }

  total += current;
  if (!found || total <= 0) return null;
  if (lower.includes('з половиною') || lower.includes('y medio')) {
    return total * 100 + 50;
  }
  return total * 100;
}

/**
 * Повертає суму у цілих центах і збіг для очищення назви.
 * Пріоритет:
 * 1. «3 євро 50» / «3 euros 50» / «3 євро і 50 центів» → 350 ¢
 * 2. Сума біля валюти («2 кави 5 євро» → 500 ¢, «1.200 євро» → 120000 ¢, «€25,50» → 2550 ¢)
 * 3. Останнє числове значення в реченні («Mercadona 62,30» → 6230 ¢)
 * 4. Числа словами (українська + іспанська)
 */
export function extractAmountDetails(segment) {
  const text = normalizeText(segment);
  if (!text) return { amountCents: null, matchedRaw: '' };

  // 1. "<цілі> євро/euros <центи>" в кінці фрагмента або з словом "центів/céntimos"
  const eurosAndCentsRe = new RegExp(
    `((?:\\d{1,3}(?:[.\\s]\\d{3})+)|\\d+)\\s*${CURRENCY_RE}\\s*(?:і|та|й|y|con|,)?\\s*(\\d{1,2})(?:\\s*${CENTS_WORD_RE})?(?=[\\s.,!?]*$)`,
    'i'
  );
  const m1 = text.match(eurosAndCentsRe);
  if (m1) {
    const whole = Number(m1[1].replace(/[.\s]/g, ''));
    const cents = Number(m1[2]);
    if (Number.isFinite(whole) && Number.isFinite(cents) && cents < 100) {
      return { amountCents: whole * 100 + cents, matchedRaw: m1[0] };
    }
  }

  // 2a. "<сума> євро/euros/€" (ігнорує початкову кількість "2 кави")
  const currencyAfterRe = new RegExp(
    `((?:\\d{1,3}(?:[.\\s]\\d{3})+)|\\d+)(?:[.,](\\d{1,2}))?\\s*${CURRENCY_RE}`,
    'gi'
  );
  const afterMatches = [...text.matchAll(currencyAfterRe)];
  if (afterMatches.length > 0) {
    const last = afterMatches[afterMatches.length - 1];
    const token = last[2] ? `${last[1]},${last[2]}` : last[1];
    const cents = parseNumberTokenToCents(token);
    if (cents != null) {
      return { amountCents: cents, matchedRaw: last[0] };
    }
  }

  // 2b. "€ <сума>"
  const currencyBeforeRe = new RegExp(
    `${CURRENCY_RE}\\s*((?:\\d{1,3}(?:[.\\s]\\d{3})+)|\\d+)(?:[.,](\\d{1,2}))?`,
    'gi'
  );
  const beforeMatches = [...text.matchAll(currencyBeforeRe)];
  if (beforeMatches.length > 0) {
    const last = beforeMatches[beforeMatches.length - 1];
    const token = last[2] ? `${last[1]},${last[2]}` : last[1];
    const cents = parseNumberTokenToCents(token);
    if (cents != null) {
      return { amountCents: cents, matchedRaw: last[0] };
    }
  }

  // 3. Останнє число у фрагменті (підтримує 1.200 і 62,30)
  const genericNumRe = /((?:\d{1,3}(?:[.\s]\d{3})+)|\d+)(?:[.,](\d{1,2}))?/g;
  const numMatches = [...text.matchAll(genericNumRe)];
  if (numMatches.length > 0) {
    const last = numMatches[numMatches.length - 1];
    const token = last[2] ? `${last[1]},${last[2]}` : last[1];
    const cents = parseNumberTokenToCents(token);
    if (cents != null) {
      return { amountCents: cents, matchedRaw: last[0] };
    }
  }

  // 4. Числа словами
  const wordCents = extractWordNumberCents(text);
  if (wordCents != null) {
    return { amountCents: wordCents, matchedRaw: '' };
  }

  return { amountCents: null, matchedRaw: '' };
}

export function extractAmountCents(segment) {
  return extractAmountDetails(segment).amountCents;
}

function normalizeRulesMap(learnedRules) {
  const entries = [];
  if (!learnedRules) return entries;
  if (Array.isArray(learnedRules)) {
    for (const r of learnedRules) {
      const kw = normalizeText(r?.keyword);
      const env = r?.envelope_key || r?.envelopeKey;
      if (kw && env) entries.push([kw, env]);
    }
  } else if (typeof learnedRules === 'object') {
    for (const [k, v] of Object.entries(learnedRules)) {
      const kw = normalizeText(k);
      if (kw && v) entries.push([kw, v]);
    }
  }
  // Довші ключові слова мають вищий пріоритет
  entries.sort((a, b) => b[0].length - a[0].length);
  return entries;
}

export function matchEnvelopeKey(text, learnedRules = {}, defaultEnvelope = 'remaining') {
  const lower = normalizeText(text);
  if (!lower) return defaultEnvelope;

  // 1. Вивчені правила користувача (мають найвищий пріоритет)
  for (const [kw, env] of normalizeRulesMap(learnedRules)) {
    if (lower.includes(kw)) return env;
  }

  // 2. Вбудовані правила з TASK.md
  for (const group of BUILTIN_ENVELOPE_KEYWORDS) {
    for (const kw of group.keywords) {
      if (lower.includes(kw)) return group.envelopeKey;
    }
  }

  return defaultEnvelope;
}

function cleanSegmentTitle(rawSegment, matchedRaw) {
  let s = String(rawSegment || '').trim();
  if (matchedRaw) {
    const idx = normalizeText(s).lastIndexOf(normalizeText(matchedRaw));
    if (idx !== -1) {
      s = s.slice(0, idx) + ' ' + s.slice(idx + matchedRaw.length);
    }
  }

  // Прибираємо згадки валюти, центів і позначки незапланованого (з підтримкою кирилиці)
  const NOISE_WORDS = [
    CURRENCY_RE,
    CENTS_WORD_RE,
    'незаплановане', 'незаплановано', 'незапланована', 'незаплановані',
    'no\\s+planificado', 'imprevisto',
    'витратив', 'витратила', 'витратили',
    'купив', 'купила', 'купили',
    'оплатив', 'оплатила', 'заплатив', 'заплатила',
    'gasté', 'gaste', 'compre', 'compré', 'pagué', 'pague'
  ];
  const noiseRe = new RegExp(`(?<!\\p{L})(?:${NOISE_WORDS.join('|')})(?!\\p{L})`, 'giu');

  s = s
    .replace(noiseRe, ' ')
    .replace(/€/g, ' ')
    .replace(/^[\s,.;:–—-]+|[\s,.;:–—-]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!s) return 'Витрата';
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/**
 * Повертає основне слово витрати для запам'ятовування виправленого конверта.
 */
export function extractPrimaryKeyword(title) {
  const cleaned = normalizeText(title)
    .replace(/[0-9€.,;:!?()[\]"]/g, ' ')
    .split(/\s+/)
    .find((w) => w.length >= 2);
  return cleaned || '';
}

function segmentHasAmount(seg) {
  return extractAmountCents(seg) != null;
}

/**
 * Розділяє фразу з кількома витратами на окремі сегменти,
 * не ламаючи десяткові числа («62,30») і центи («3 євро 50»).
 */
function splitMultiExpenseText(rawText) {
  const text = String(rawText || '').trim();
  if (!text) return [];

  // 1. Явні роздільники: перенос рядка або крапка з комою
  const hardParts = text
    .split(/[\n;]+/)
    .map((p) => p.trim())
    .filter(Boolean);

  const result = [];
  for (const part of hardParts) {
    // 2. Сполучники та коми (не між цифрами): " і ", " та ", " y ", " más ", " потім ", ", "
    const tokens = part.split(/(?:\s+(?:і|та|й|плюс|а\s+ще|потім|y|e|más|mas|luego|también|tambien)\s+|(?<!\d),\s+(?!\d))/i);
    if (tokens.length <= 1) {
      result.push(part);
      continue;
    }

    // Об'єднуємо назад фрагменти, якщо один із них не містить суми (напр. "3 євро і 50 центів")
    const merged = [];
    for (const rawTok of tokens) {
      const tok = rawTok.trim();
      if (!tok) continue;

      const looksLikeCentsTail = new RegExp(`^\\d{1,2}(?:\\s*${CENTS_WORD_RE})?$`, 'i').test(tok);
      if (merged.length > 0 && looksLikeCentsTail && new RegExp(`${CURRENCY_RE}\\s*$`, 'i').test(merged[merged.length - 1])) {
        merged[merged.length - 1] = `${merged[merged.length - 1]} ${tok}`;
      } else if (merged.length > 0 && (!segmentHasAmount(tok) || !segmentHasAmount(merged[merged.length - 1]))) {
        merged[merged.length - 1] = `${merged[merged.length - 1]} ${tok}`;
      } else {
        merged.push(tok);
      }
    }

    result.push(...merged);
  }

  return result;
}

/**
 * Головна функція розбору голосової фрази (UA / ES).
 * Повертає масив чернеток витрат — НІЧОГО не зберігається автоматично.
 */
export function parseVoiceExpenses(rawText, { lang = 'uk', learnedRules = {}, defaultEnvelope = 'remaining' } = {}) {
  const segments = splitMultiExpenseText(rawText);
  const items = [];

  for (const seg of segments) {
    const { amountCents, matchedRaw } = extractAmountDetails(seg);
    const lower = normalizeText(seg);
    const isUnplanned = UNPLANNED_KEYWORDS.some((kw) => lower.includes(kw));
    const title = cleanSegmentTitle(seg, matchedRaw);
    const suggestedEnvelope = matchEnvelopeKey(seg, learnedRules, defaultEnvelope);
    const keyword = extractPrimaryKeyword(title);

    items.push({
      id: `draft-${items.length + 1}`,
      raw: seg,
      title,
      keyword,
      amountCents,
      envelopeKey: suggestedEnvelope,
      suggestedEnvelope,
      isUnplanned,
      lang
    });
  }

  return items;
}
