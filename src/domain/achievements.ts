import type { PlanRow, SessionRow, SetEntry } from '../db'
import type { IconName } from '../icons'
import type { Plan } from './plan-schema'
import { dateOf, positionKey, workoutPositions } from './schedule'

/**
 * Серия — сколько запланированных тренировок подряд сделано без пропусков, считая от сегодня назад.
 * Сегодняшняя ещё не сделанная тренировка серию не рвёт: день не закончился.
 */
export function planStreak(plan: Pick<Plan, 'weeks'>, startDate: string, today: string, done: Set<string>): number {
  const past = workoutPositions(plan).filter((p) => dateOf(startDate, p) <= today)
  let n = 0
  for (let i = past.length - 1; i >= 0; i--) {
    const p = past[i]
    const isDone = done.has(positionKey(p))
    if (!isDone && dateOf(startDate, p) === today) continue
    if (!isDone) break
    n++
  }
  return n
}

/** Самая длинная серия за всё время плана (до сегодняшнего дня включительно). */
export function bestPlanStreak(plan: Pick<Plan, 'weeks'>, startDate: string, today: string, done: Set<string>): number {
  let best = 0
  let cur = 0
  for (const p of workoutPositions(plan)) {
    if (dateOf(startDate, p) > today) break
    if (done.has(positionKey(p))) best = Math.max(best, ++cur)
    else if (dateOf(startDate, p) !== today) cur = 0
  }
  return best
}

/* ---------- Личные рекорды ---------- */

export interface PersonalRecord {
  exercise: string
  unit: 'reps' | 'seconds'
  value: number
  previous: number
}

/** Лучший результат в каждом упражнении основной части: повторения или секунды. */
function bestByExercise(entries: SetEntry[]): Map<string, { unit: 'reps' | 'seconds'; value: number }> {
  const m = new Map<string, { unit: 'reps' | 'seconds'; value: number }>()
  for (const e of entries) {
    if (e.skipped || e.blockKind !== 'main') continue
    const unit = e.reps !== undefined ? 'reps' : e.seconds !== undefined ? 'seconds' : undefined
    if (!unit) continue
    const value = unit === 'reps' ? e.reps! : e.seconds!
    const prev = m.get(e.exercise)
    if (!prev || (prev.unit === unit && value > prev.value)) m.set(e.exercise, { unit, value })
  }
  return m
}

/**
 * Рекорды тренировки: упражнения, где результат лучше всех прошлых тренировок.
 * Первое выполнение упражнения рекордом не считаем — сравнивать не с чем.
 */
export function personalRecords(current: SetEntry[], previous: Pick<SessionRow, 'entries'>[]): PersonalRecord[] {
  const before = bestByExercise(previous.flatMap((s) => s.entries))
  const now = bestByExercise(current)
  const out: PersonalRecord[] = []
  for (const [exercise, cur] of now) {
    const prev = before.get(exercise)
    if (prev && prev.unit === cur.unit && cur.value > prev.value) out.push({ exercise, unit: cur.unit, value: cur.value, previous: prev.value })
  }
  return out
}

/* ---------- Достижения ---------- */

export interface Badge {
  key: string
  icon: IconName
  /** Градиент медали. */
  colors: [string, string]
  title: string
  text: string
}

export const BADGES: Badge[] = [
  { key: 'first', icon: 'sprout', colors: ['#34d399', '#059669'], title: 'Первый шаг', text: 'Первая тренировка позади' },
  { key: 'five', icon: 'medal', colors: ['#60a5fa', '#2563eb'], title: 'Втягиваюсь', text: '5 тренировок' },
  { key: 'streak3', icon: 'flame', colors: ['#fb923c', '#ea580c'], title: 'Три подряд', text: '3 тренировки без пропусков' },
  { key: 'fullWeek', icon: 'calendarCheck', colors: ['#2dd4bf', '#0d9488'], title: 'Чистая неделя', text: 'Все тренировки недели сделаны' },
  { key: 'ten', icon: 'star', colors: ['#a78bfa', '#7c3aed'], title: 'Десятка', text: '10 тренировок' },
  { key: 'earlyBird', icon: 'sunrise', colors: ['#fbbf24', '#f97316'], title: 'Ранняя пташка', text: 'Тренировка до 8 утра' },
  { key: 'nightOwl', icon: 'moonStar', colors: ['#818cf8', '#4338ca'], title: 'Ночная смена', text: 'Тренировка после 21:00' },
  { key: 'streak7', icon: 'bolt', colors: ['#f59e0b', '#c2410c'], title: 'Неудержимость', text: '7 тренировок без пропусков' },
  { key: 'tenHours', icon: 'stopwatch', colors: ['#38bdf8', '#0369a1'], title: '10 часов в деле', text: 'Суммарно 10 часов тренировок' },
  { key: 'twentyfive', icon: 'crown', colors: ['#f472b6', '#be185d'], title: 'Четверть сотни', text: '25 тренировок' },
  { key: 'planDone', icon: 'target', colors: ['#f87171', '#b91c1c'], title: 'План пройден', text: 'Все тренировки плана сделаны' },
  { key: 'fifty', icon: 'trophy', colors: ['#fcd34d', '#d97706'], title: 'Полтинник', text: '50 тренировок' },
]

/** Какие достижения получены. sessions — только завершённые тренировки. */
export function earnedBadges(sessions: SessionRow[], plans: Pick<PlanRow, 'id' | 'plan' | 'startDate'>[], today: string): Set<string> {
  const got = new Set<string>()
  const n = sessions.length
  if (n >= 1) got.add('first')
  if (n >= 5) got.add('five')
  if (n >= 10) got.add('ten')
  if (n >= 25) got.add('twentyfive')
  if (n >= 50) got.add('fifty')

  for (const s of sessions) {
    const h = new Date(s.startedAt).getHours()
    if (h < 8 && h >= 4) got.add('earlyBird')
    if (h >= 21) got.add('nightOwl')
  }
  if (sessions.reduce((a, s) => a + s.durationSec, 0) >= 10 * 3600) got.add('tenHours')

  for (const p of plans) {
    const done = new Set(sessions.filter((s) => s.planId === p.id).map((s) => s.pos))
    if (!done.size) continue
    const best = bestPlanStreak(p.plan, p.startDate, today, done)
    if (best >= 3) got.add('streak3')
    if (best >= 7) got.add('streak7')
    const all = workoutPositions(p.plan)
    if (all.length && all.every((x) => done.has(positionKey(x)))) got.add('planDone')
    for (const w of p.plan.weeks) {
      const ws = all.filter((x) => x.week === w.week)
      if (ws.length && ws.every((x) => done.has(positionKey(x)))) got.add('fullWeek')
    }
  }
  return got
}
