import type { Day, Plan } from './plan-schema'

/** Локальная дата в формате YYYY-MM-DD (без сдвигов из-за UTC). */
export function isoDate(d: Date = new Date()): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function parseIsoDate(s: string): Date {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export function addDays(s: string, n: number): string {
  const d = parseIsoDate(s)
  d.setDate(d.getDate() + n)
  return isoDate(d)
}

export function daysBetween(from: string, to: string): number {
  return Math.round((parseIsoDate(to).getTime() - parseIsoDate(from).getTime()) / 86_400_000)
}

export interface PlanPosition {
  week: number
  day: number
}

export function positionKey(p: PlanPosition): string {
  return `${p.week}-${p.day}`
}

/** Где в плане находится дата. before — план ещё не начался, after — закончился. */
export function positionOn(
  plan: Pick<Plan, 'weeks'>,
  startDate: string,
  date: string,
): { status: 'before' } | { status: 'after' } | ({ status: 'active' } & PlanPosition) {
  const n = daysBetween(startDate, date)
  if (n < 0) return { status: 'before' }
  if (n >= plan.weeks.length * 7) return { status: 'after' }
  return { status: 'active', week: Math.floor(n / 7) + 1, day: (n % 7) + 1 }
}

export function dateOf(startDate: string, p: PlanPosition): string {
  return addDays(startDate, (p.week - 1) * 7 + (p.day - 1))
}

export function getDay(plan: Pick<Plan, 'weeks'>, p: PlanPosition): Day | undefined {
  return plan.weeks[p.week - 1]?.days.find((d) => d.day === p.day)
}

/** Все тренировочные дни плана по порядку. */
export function workoutPositions(plan: Pick<Plan, 'weeks'>): PlanPosition[] {
  return plan.weeks.flatMap((w) =>
    [...w.days].sort((a, b) => a.day - b.day).filter((d) => d.type === 'workout').map((d) => ({ week: w.week, day: d.day })),
  )
}

/**
 * Пропущенные тренировки: дата уже прошла, а выполненной сессии нет.
 * Возвращает самые свежие первыми.
 */
export function missedWorkouts(plan: Pick<Plan, 'weeks'>, startDate: string, today: string, done: Set<string>): PlanPosition[] {
  return workoutPositions(plan)
    .filter((p) => dateOf(startDate, p) < today && !done.has(positionKey(p)))
    .reverse()
}

const WEEKDAYS = ['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб']
const MONTHS = ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек']

/** «пн, 5 окт» */
export function shortDate(s: string): string {
  const d = parseIsoDate(s)
  return `${WEEKDAYS[d.getDay()]}, ${d.getDate()} ${MONTHS[d.getMonth()]}`
}

export function weekdayShort(s: string): string {
  return WEEKDAYS[parseIsoDate(s).getDay()]
}
