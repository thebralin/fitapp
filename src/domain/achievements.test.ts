import { describe, expect, it } from 'vitest'
import type { SessionRow, SetEntry } from '../db'
import { bestPlanStreak, earnedBadges, personalRecords, planStreak } from './achievements'
import { greeting, pickBy, plural } from './motivation'
import type { Day, Plan } from './plan-schema'

// Неделя: тренировки в дни 1, 3, 5, остальное отдых. Старт плана — понедельник 2026-01-05.
const wd = (day: number): Day =>
  [1, 3, 5].includes(day) ? { day, type: 'workout', title: `T${day}`, blocks: [] } : { day, type: 'rest', title: 'Отдых', blocks: [] }
const week = (n: number) => ({ week: n, focus: '', deload: false, days: [1, 2, 3, 4, 5, 6, 7].map(wd) })
const plan = { weeks: [week(1), week(2)] } as unknown as Pick<Plan, 'weeks'>
const START = '2026-01-05'

describe('planStreak', () => {
  it('считает сделанные подряд с конца', () => {
    // Сегодня ср 2-й недели (2026-01-14): прошли 1-1, 1-3, 1-5, 2-1, сегодня 2-3.
    expect(planStreak(plan, START, '2026-01-14', new Set(['1-1', '1-3', '1-5', '2-1']))).toBe(4)
  })

  it('сегодняшняя несделанная тренировка не рвёт серию', () => {
    expect(planStreak(plan, START, '2026-01-14', new Set(['1-5', '2-1']))).toBe(2)
  })

  it('пропуск в прошлом рвёт серию', () => {
    expect(planStreak(plan, START, '2026-01-14', new Set(['1-1', '1-3', '2-1']))).toBe(1)
    expect(planStreak(plan, START, '2026-01-13', new Set(['1-1', '1-3']))).toBe(0)
  })

  it('сделанная сегодня тоже считается', () => {
    expect(planStreak(plan, START, '2026-01-14', new Set(['2-1', '2-3']))).toBe(2)
  })

  it('до старта плана — ноль', () => {
    expect(planStreak(plan, START, '2026-01-01', new Set())).toBe(0)
  })
})

describe('bestPlanStreak', () => {
  it('находит самую длинную серию', () => {
    expect(bestPlanStreak(plan, START, '2026-01-18', new Set(['1-1', '1-3', '1-5', '2-3', '2-5']))).toBe(3)
  })
  it('не заглядывает в будущее', () => {
    expect(bestPlanStreak(plan, START, '2026-01-07', new Set(['1-1', '1-3', '1-5']))).toBe(2)
  })
})

const entry = (exercise: string, v: Partial<SetEntry>): SetEntry => ({
  stepId: 's',
  exercise,
  blockKind: 'main',
  set: 1,
  target: { type: 'reps', min: 8, max: 12 },
  at: 0,
  ...v,
})

describe('personalRecords', () => {
  const prev = [{ entries: [entry('pushup', { reps: 10 }), entry('pushup', { reps: 12 }), entry('plank', { seconds: 40 })] }]

  it('находит улучшение по повторениям и по времени', () => {
    const r = personalRecords([entry('pushup', { reps: 13 }), entry('plank', { seconds: 45 })], prev)
    expect(r).toEqual([
      { exercise: 'pushup', unit: 'reps', value: 13, previous: 12 },
      { exercise: 'plank', unit: 'seconds', value: 45, previous: 40 },
    ])
  })

  it('повтор прошлого результата — не рекорд', () => {
    expect(personalRecords([entry('pushup', { reps: 12 })], prev)).toEqual([])
  })

  it('первое выполнение упражнения — не рекорд', () => {
    expect(personalRecords([entry('squat', { reps: 20 })], prev)).toEqual([])
  })

  it('разминка и пропущенные подходы не учитываются', () => {
    expect(personalRecords([entry('pushup', { reps: 30, blockKind: 'warmup' }), entry('pushup', { reps: 30, skipped: true })], prev)).toEqual([])
  })
})

const session = (over: Partial<SessionRow>): SessionRow => ({
  planId: 1,
  week: 1,
  day: 1,
  pos: '1-1',
  date: '2026-01-05',
  status: 'done',
  startedAt: new Date(2026, 0, 5, 12, 0).getTime(),
  stepIndex: 0,
  swaps: {},
  entries: [],
  durationSec: 1800,
  kcal: 100,
  weightKg: 70,
  ...over,
})

describe('earnedBadges', () => {
  const plans = [{ id: 1, plan: plan as Plan, startDate: START }]

  it('ничего, пока нет тренировок', () => {
    expect(earnedBadges([], plans, '2026-01-10').size).toBe(0)
  })

  it('первая тренировка, время суток', () => {
    const got = earnedBadges([session({ startedAt: new Date(2026, 0, 5, 6, 30).getTime() })], plans, '2026-01-05')
    expect([...got].sort()).toEqual(['earlyBird', 'first'])
    expect(earnedBadges([session({ startedAt: new Date(2026, 0, 5, 22, 0).getTime() })], plans, '2026-01-05').has('nightOwl')).toBe(true)
  })

  it('чистая неделя и серия из трёх', () => {
    const s = ['1-1', '1-3', '1-5'].map((pos) => session({ pos }))
    const got = earnedBadges(s, plans, '2026-01-11')
    expect(got.has('fullWeek')).toBe(true)
    expect(got.has('streak3')).toBe(true)
    expect(got.has('planDone')).toBe(false)
  })

  it('план пройден целиком', () => {
    const s = ['1-1', '1-3', '1-5', '2-1', '2-3', '2-5'].map((pos) => session({ pos }))
    expect(earnedBadges(s, plans, '2026-01-20').has('planDone')).toBe(true)
  })
})

describe('тексты', () => {
  it('приветствие по времени суток', () => {
    expect(greeting(new Date(2026, 0, 1, 7))).toBe('Доброе утро')
    expect(greeting(new Date(2026, 0, 1, 13))).toBe('Добрый день')
    expect(greeting(new Date(2026, 0, 1, 20))).toBe('Добрый вечер')
    expect(greeting(new Date(2026, 0, 1, 2))).toBe('Доброй ночи')
  })
  it('pickBy стабилен', () => {
    const list = ['a', 'b', 'c', 'd']
    expect(pickBy(list, '2026-01-05')).toBe(pickBy(list, '2026-01-05'))
  })
  it('склонение', () => {
    expect([1, 2, 5, 11, 21, 22, 25].map((n) => plural(n, 'день', 'дня', 'дней'))).toEqual(['день', 'дня', 'дней', 'дней', 'день', 'дня', 'дней'])
  })
})
