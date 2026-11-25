/** Тексты, которые делают приложение живым: приветствия, похвала, советы на отдыхе. */

export function greeting(d: Date = new Date()): string {
  const h = d.getHours()
  if (h >= 5 && h < 12) return 'Доброе утро'
  if (h >= 12 && h < 18) return 'Добрый день'
  if (h >= 18 && h < 23) return 'Добрый вечер'
  return 'Доброй ночи'
}

/** Стабильный выбор по строке-ключу (например, дате): фраза не меняется при каждой перерисовке. */
export function pickBy<T>(list: readonly T[], seed: string): T {
  let h = 2166136261
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619)
  return list[(h >>> 0) % list.length]
}

export function pickRandom<T>(list: readonly T[]): T {
  return list[Math.floor(Math.random() * list.length)]
}

export function plural(n: number, one: string, few: string, many: string): string {
  const m10 = n % 10
  const m100 = n % 100
  if (m10 === 1 && m100 !== 11) return one
  if (m10 >= 2 && m10 <= 4 && (m100 < 10 || m100 >= 20)) return few
  return many
}

export const WORKOUT_DAY_LINES = [
  'Каждая тренировка — кирпичик. Сегодня кладём ещё один.',
  'Лучшее время начать — сейчас.',
  'Не нужно быть идеальным. Нужно просто прийти.',
  'Тело запоминает всё хорошее, что ты для него делаешь.',
  'Маленькие шаги каждый день — большие перемены через месяц.',
  'Сегодня ты станешь чуть сильнее, чем вчера.',
  'Минуты, которые точно не будут потрачены зря.',
] as const

export const REST_DAY_LINES = [
  'Мышцы растут именно сейчас, пока ты отдыхаешь.',
  'Восстановление — тоже часть плана. Выспись и пей воду.',
  'Прогулка на свежем воздухе — отличная идея на сегодня.',
  'Отдых — это не пропуск, это подготовка к следующему рывку.',
] as const

export const DONE_DAY_LINES = [
  'Сегодня всё сделано. Можно гордиться собой.',
  'Галочка стоит. Отдыхай с чистой совестью.',
  'Тренировка в копилке — день прожит не зря.',
] as const

/** Короткая похвала после подхода. */
export const SET_PRAISE = ['Есть!', 'Мощно!', 'Так держать!', 'Отлично!', 'Красота!', 'Ещё один!', 'Чисто!', 'Огонь!'] as const

export const REST_TIPS = [
  'Глубокий вдох носом, медленный выдох ртом',
  'Сделай пару глотков воды',
  'Встряхни руки, расслабь плечи',
  'Следующий подход будет не хуже',
  'Пульс успокаивается — ты молодец',
  'Подумай о технике в следующем подходе',
] as const

export function finishTitle(done: number, planned: number): string {
  if (planned > 0 && done >= planned) return 'Тренировка сделана!'
  if (done === 0) return 'Ничего страшного'
  return 'Хорошая работа!'
}

export function finishLine(done: number, planned: number, seed: string): string {
  if (done === 0) return 'Бывают дни, когда не идёт. Завтра будет новый шанс.'
  if (done >= planned) return pickBy(['Ещё одна тренировка в копилке.', 'Всё, что было в плане, — сделано.', 'Тело скажет спасибо уже завтра.'], seed)
  return pickBy(['Частично — гораздо лучше, чем ничего.', 'Каждый подход засчитан.', 'Главное — тренировка состоялась.'], seed)
}

/** Самочувствие после тренировки: своё лицо и цвет для каждой оценки. */
export const FEELINGS = [
  { v: 1, icon: 'face1', color: '#ef4444', label: 'Очень тяжело' },
  { v: 2, icon: 'face2', color: '#f97316', label: 'Тяжело' },
  { v: 3, icon: 'face3', color: '#eab308', label: 'Нормально' },
  { v: 4, icon: 'face4', color: '#22c55e', label: 'Хорошо' },
  { v: 5, icon: 'face5', color: '#06b6d4', label: 'Отлично' },
] as const
