/**
 * Розумний парсер української фрази (з диктування клавіатури iPhone або Web Speech API)
 * у структурований запис для екрана підтвердження.
 */

const WORD_NUMBERS = {
  'нуль': 0,
  'один': 1, 'одна': 1, 'одне': 1, 'євро': null,
  'два': 2, 'дві': 2,
  'три': 3,
  'чотири': 4,
  'п\'ять': 5, 'пять': 5,
  'шість': 6,
  'сім': 7,
  'вісім': 8,
  'дев\'ять': 9, 'девять': 9,
  'десять': 10,
  'одинадцять': 11,
  'дванадцять': 12,
  'тринадцять': 13,
  'чотирнадцять': 14,
  'п\'ятнадцять': 15, 'пятнадцять': 15,
  'шістнадцять': 16,
  'сімнадцять': 17,
  'вісімнадцять': 18,
  'дев\'ятнадцять': 19, 'девятнадцять': 19,
  'двадцять': 20,
  'тридцять': 30,
  'сорок': 40,
  'п\'ятдесят': 50, 'пятдесят': 50,
  'шістдесят': 60,
  'сімдесят': 70,
  'вісімдесят': 80,
  'дев\'яносто': 90, 'девяносто': 90,
  'сто': 100,
  'двісті': 200,
  'триста': 300,
  'чотириста': 400,
  'п\'ятсот': 500, 'пятсот': 500,
  'шістсот': 600,
  'сімсот': 700,
  'вісімсот': 800,
  'дев\'ятсот': 900, 'девятсот': 900
};

const INCOME_STEMS = [
  'зарплат', 'аванс', 'дохід', 'доход', 'заробил', 'заробив', 'заробила',
  'отримал', 'отримав', 'отримала', 'прийшл', 'прийшов', 'премія', 'премію',
  'бонус', 'повернен', 'повернул', 'кешбек'
];

const GOAL_ALLOC_STEMS = [
  'відклал', 'відклав', 'відклала', 'відкласти', 'відкладаємо',
  'накопич', 'у ціль', 'в ціль', 'на ціль', 'на подушку', 'у скарбничку'
];

const PAID_FROM_GOAL_PATTERNS = [
  /(?:із|з)\s+цілі\s+([а-яіїєґa-z0-9'’-]+)/i,
  /оплат[а-яіїєґ]*\s+(?:із|з)\s+([а-яіїєґa-z0-9'’-]+)/i
];

function shiftDateISO(baseISO, deltaDays) {
  const [y, m, d] = baseISO.split('-').map(Number);
  const dt = new Date(y, m - 1, d + deltaDays);
  const ny = dt.getFullYear();
  const nm = String(dt.getMonth() + 1).padStart(2, '0');
  const nd = String(dt.getDate()).padStart(2, '0');
  return `${ny}-${nm}-${nd}`;
}

export function extractAmount(rawText) {
  const text = rawText.toLowerCase().replace(/\u00a0/g, ' ');

  // 1. Спершу шукаємо цифри (напр. "1 500", "50", "14,50", "14.5", "12 з половиною")
  const halfAfterDigit = text.match(/(\d+(?:[\s]\d{3})*)\s+(?:з\s+половиною|і\s+п'ять|і\s+пол)/i);
  if (halfAfterDigit) {
    const base = Number(halfAfterDigit[1].replace(/\s+/g, ''));
    if (!Number.isNaN(base)) return base + 0.5;
  }

  // Прибираємо дати типу "27.12" щоб не сплутати з сумою, якщо є інше число
  const digitMatches = [...text.matchAll(/(\d{1,3}(?:\s\d{3})+|\d+)(?:[.,](\d{1,2}))?/g)];
  if (digitMatches.length > 0) {
    const m = digitMatches[0];
    const whole = Number(m[1].replace(/\s+/g, ''));
    const frac = m[2] ? Number(m[2].padEnd(2, '0')) / 100 : 0;
    return Math.round((whole + frac) * 100) / 100;
  }

  // 2. Якщо числа продиктовані словами ("півтори тисячі", "дві тисячі чотириста", "п'ятдесят")
  if (text.includes('півтори тисячі') || text.includes('півтора тисячі')) {
    return 1500;
  }
  if (text.includes('півсотні')) {
    return 50;
  }

  const tokens = text
    .replace(/[.,!?€]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);

  let total = 0;
  let current = 0;
  let foundWordNumber = false;

  for (const tok of tokens) {
    const clean = tok.replace(/[’`]/g, '\'');
    if (clean === 'тисяча' || clean === 'тисячі' || clean === 'тисяч') {
      current = (current || 1) * 1000;
      total += current;
      current = 0;
      foundWordNumber = true;
    } else if (Object.prototype.hasOwnProperty.call(WORD_NUMBERS, clean) && WORD_NUMBERS[clean] !== null) {
      current += WORD_NUMBERS[clean];
      foundWordNumber = true;
    }
  }
  total += current;

  if (foundWordNumber && total > 0) {
    if (text.includes('з половиною')) total += 0.5;
    return total;
  }

  return null;
}

function normalizeStem(str) {
  return String(str || '')
    .toLowerCase()
    .replace(/[’`]/g, '\'')
    .trim();
}

function matchGoalByText(lowerText, goals) {
  for (const g of goals || []) {
    const gName = normalizeStem(g.name);
    if (!gName) continue;
    // Перевіряємо як повну назву, так і основу слова (напр. "подорож" -> "з подорожі")
    const stem = gName.length > 4 ? gName.slice(0, -1) : gName;
    if (lowerText.includes(gName) || (stem.length >= 3 && lowerText.includes(stem))) {
      return g;
    }
  }
  return null;
}

/**
 * Головна функція розбору голосової/текстової фрази.
 * Повертає об'єкт для форми підтвердження:
 * { mode: 'expense' | 'income' | 'goal', amount, categoryId, goalId, paidFromGoalId, whoUserId, entryDate, note, rawText }
 */
export function parseVoiceInput(rawText, context = {}) {
  const today = context.today || new Date().toISOString().slice(0, 10);
  const categories = context.categories || [];
  const goals = (context.goals || []).filter((g) => !g.is_archived);
  const members = context.members || [];
  const defaultUserId = context.currentUserId || (members[0]?.user_id ?? null);

  const cleanRaw = String(rawText || '').trim();
  const lower = normalizeStem(cleanRaw);

  // 1. Сума
  const amount = extractAmount(cleanRaw);

  // 2. Дата ("вчора", "позавчора", інакше сьогодні)
  let entryDate = today;
  if (lower.includes('позавчора')) {
    entryDate = shiftDateISO(today, -2);
  } else if (lower.includes('вчора')) {
    entryDate = shiftDateISO(today, -1);
  }

  // 3. Хто (якщо названо ім'я партнера у фразі)
  let whoUserId = defaultUserId;
  for (const m of members) {
    const mName = normalizeStem(m.display_name);
    if (mName && mName.length >= 2 && lower.includes(mName)) {
      whoUserId = m.user_id;
      break;
    }
  }

  // 4. Визначаємо режим: відкладання на ціль / дохід / витрата (зокрема витрата із цілі)
  let mode = 'expense';
  let goalId = null;
  let paidFromGoalId = null;

  const isGoalAllocation = GOAL_ALLOC_STEMS.some((s) => lower.includes(s));
  const isIncome = !isGoalAllocation && INCOME_STEMS.some((s) => lower.includes(s));

  if (isGoalAllocation) {
    mode = 'goal';
    const matchedGoal = matchGoalByText(lower, goals) || goals[0] || null;
    goalId = matchedGoal ? matchedGoal.id : null;
  } else if (isIncome) {
    mode = 'income';
  } else {
    mode = 'expense';
    // Перевіряємо, чи це оплата витрати із цілі ("квиток 150 із цілі подорож" або "квиток 150 з подорожі")
    const hasFromPrep = PAID_FROM_GOAL_PATTERNS.some((rx) => rx.test(lower)) ||
      ((lower.includes(' з ') || lower.includes(' із ')) && matchGoalByText(lower, goals));
    if (hasFromPrep) {
      const matchedGoal = matchGoalByText(lower, goals);
      if (matchedGoal) {
        paidFromGoalId = matchedGoal.id;
      }
    }
  }

  // 5. Підбір категорії (серед активних категорій відповідного типу)
  const targetKind = mode === 'income' ? 'income' : 'expense';
  const candidateCats = categories.filter((c) => c.kind === targetKind && c.is_active !== false);
  let matchedCategory = null;
  let bestScore = 0;

  for (const cat of candidateCats) {
    let score = 0;
    const catName = normalizeStem(cat.name);
    if (catName && lower.includes(catName)) score += 10;

    for (const kw of cat.keywords || []) {
      const kwNorm = normalizeStem(kw);
      if (!kwNorm) continue;
      if (lower.includes(kwNorm)) {
        score += kwNorm.length >= 4 ? 6 : 4;
      } else if (kwNorm.length >= 5 && lower.includes(kwNorm.slice(0, -1))) {
        score += 4;
      }
    }

    if (score > bestScore) {
      bestScore = score;
      matchedCategory = cat;
    }
  }

  if (!matchedCategory && candidateCats.length > 0) {
    // Якщо це витрата з цілі "Подорож" — шукаємо категорію Подорожі, інакше першу/Інше
    if (paidFromGoalId) {
      const goalObj = goals.find((g) => g.id === paidFromGoalId);
      if (goalObj) {
        const gStem = normalizeStem(goalObj.name).slice(0, 5);
        matchedCategory = candidateCats.find((c) => normalizeStem(c.name).includes(gStem)) || null;
      }
    }
    if (!matchedCategory) {
      matchedCategory = candidateCats[0];
    }
  }

  // 6. Чиста нотатка (прибираємо службові слова типу "витратили", "євро", число)
  let note = cleanRaw
    .replace(/(\d{1,3}(?:\s\d{3})+|\d+)(?:[.,]\d{1,2})?/g, ' ')
    .replace(/\b(євро|евро|eur|потратили|витратили|витратив|витратила|купили|купив|купила|заплатили|оплатили|отримали|отримав|отримала|відклали|відклав|відклала|сьогодні|вчора|позавчора|на|у|в|за|із\s+цілі|з\s+цілі)\b/gi, ' ')
    .replace(/[€]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (note.length > 0) {
    note = note.charAt(0).toUpperCase() + note.slice(1);
  }

  return {
    mode,
    amount,
    categoryId: mode === 'goal' ? null : (matchedCategory?.id ?? null),
    goalId,
    paidFromGoalId,
    whoUserId,
    entryDate,
    note,
    rawText: cleanRaw
  };
}
