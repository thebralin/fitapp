import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { navyBodyFat } from './bodyfat'
import { walkingKcal, workoutKcal } from './calories'
import { parsePlan } from './parse-plan'
import type { Day } from './plan-schema'
import { addDays, dateOf, isoDate, missedWorkouts, positionOn, workoutPositions } from './schedule'
import { clock, flattenDay, formatDuration, targetLabel, workSteps } from './workout-flow'

const r = parsePlan(readFileSync('samples/plan-home-knee.json', 'utf8'))
if (!r.ok) throw new Error('пример плана невалиден')
const plan = r.plan

const day = (blocks: Day['blocks']): Day => ({ day: 1, type: 'workout', title: 't', blocks })
const reps = (n: number) => ({ type: 'reps' as const, min: n, max: n })

describe('flattenDay', () => {
  it('обычный блок: подходы, отдых между ними и между упражнениями', () => {
    const steps = flattenDay(
      day([
        {
          kind: 'main',
          mode: 'straight',
          restAfterSec: 90,
          items: [
            { exercise: 'a', sets: 2, target: reps(10), perSide: false, restSec: 60 },
            { exercise: 'b', sets: 1, target: reps(5), perSide: false, restSec: 30 },
          ],
        },
      ]),
    )
    expect(steps.map((s) => (s.kind === 'work' ? `${s.exercise}${s.set}` : `r${s.seconds}`))).toEqual(['a1', 'r60', 'a2', 'r90', 'b1'])
  })

  it('круговая: круги, отдых между кругами', () => {
    const steps = flattenDay(
      day([
        {
          kind: 'main',
          mode: 'circuit',
          rounds: 2,
          restBetweenRoundsSec: 120,
          restAfterSec: 60,
          items: [
            { exercise: 'a', sets: 1, target: reps(10), perSide: false, restSec: 15 },
            { exercise: 'b', sets: 1, target: reps(10), perSide: false, restSec: 15 },
          ],
        },
      ]),
    )
    expect(steps.map((s) => (s.kind === 'work' ? `${s.exercise}${s.set}` : `r${s.seconds}`))).toEqual(['a1', 'r15', 'b1', 'r120', 'a2', 'r15', 'b2'])
  })

  it('время на каждую сторону — два таймера с паузой', () => {
    const steps = flattenDay(
      day([{ kind: 'main', mode: 'straight', restAfterSec: 0, items: [{ exercise: 'p', sets: 1, target: { type: 'time', seconds: 20 }, perSide: true, restSec: 0 }] }]),
    )
    expect(steps.map((s) => (s.kind === 'work' ? s.side : 'rest'))).toEqual(['left', 'rest', 'right'])
    expect(new Set(steps.map((s) => s.id)).size).toBe(steps.length)
  })

  it('реальный день: уникальные id, нет отдыха в конце', () => {
    for (const w of plan.weeks)
      for (const d of w.days) {
        const steps = flattenDay(d)
        expect(new Set(steps.map((s) => s.id)).size).toBe(steps.length)
        if (steps.length) expect(steps.at(-1)!.kind).toBe('work')
      }
    const s = workSteps(flattenDay(plan.weeks[0].days[0]))
    expect(s[0].blockKind).toBe('warmup')
    expect(s.at(-1)!.blockKind).toBe('cooldown')
  })
})

describe('форматирование', () => {
  it('время', () => {
    expect(formatDuration(30)).toBe('30 с')
    expect(formatDuration(75)).toBe('1:15')
    expect(clock(59.2)).toBe('1:00')
  })
  it('цель', () => {
    expect(targetLabel({ type: 'reps', min: 8, max: 12 })).toBe('8–12 повт.')
    expect(targetLabel(reps(10), true)).toBe('10 повт. на сторону')
  })
})

describe('расписание', () => {
  it('позиция по дате', () => {
    expect(positionOn(plan, '2026-10-05', '2026-10-04')).toEqual({ status: 'before' })
    expect(positionOn(plan, '2026-10-05', '2026-10-05')).toEqual({ status: 'active', week: 1, day: 1 })
    expect(positionOn(plan, '2026-10-05', '2026-10-13')).toEqual({ status: 'active', week: 2, day: 2 })
    expect(positionOn(plan, '2026-10-05', addDays('2026-10-05', 28))).toEqual({ status: 'after' })
  })
  it('дата по позиции и переход через месяц', () => {
    expect(dateOf('2026-10-26', { week: 2, day: 3 })).toBe('2026-11-04')
    expect(isoDate(new Date(2026, 0, 5))).toBe('2026-01-05')
  })
  it('пропущенные тренировки', () => {
    expect(workoutPositions(plan)).toHaveLength(12)
    const missed = missedWorkouts(plan, '2026-10-05', '2026-10-10', new Set(['1-1']))
    expect(missed).toEqual([{ week: 1, day: 5 }, { week: 1, day: 3 }])
  })
})

describe('калории и жир', () => {
  it('тренировка по MET', () => {
    // 5 × 80 × 0,75 = 300
    expect(workoutKcal('moderate', 80, 45 * 60)).toBe(300)
    expect(workoutKcal(undefined, 80, 45 * 60)).toBe(300)
  })
  it('шаги', () => {
    const w = walkingKcal(10000, 178, 'male', 84)
    expect(w.km).toBeCloseTo(7.39, 1)
    expect(w.kcal).toBeGreaterThan(250)
    expect(w.kcal).toBeLessThan(350)
  })
  it('метод ВМС США', () => {
    // Мужчина 178 см, шея 38, талия 90 → около 19 %
    const m = navyBodyFat('male', 178, { neckCm: 38, waistCm: 90 })!
    expect(m).toBeGreaterThan(17)
    expect(m).toBeLessThan(22)
    const f = navyBodyFat('female', 165, { neckCm: 32, waistCm: 75, hipCm: 98 })!
    expect(f).toBeGreaterThan(25)
    expect(f).toBeLessThan(32)
    expect(navyBodyFat('male', 178, { neckCm: 40, waistCm: 38 })).toBeNull()
    expect(navyBodyFat('female', 165, { neckCm: 32, waistCm: 75 })).toBeNull()
  })
})

describe('enrichPlan', async () => {
  const { enrichPlan } = await import('./enrich-plan')
  const db = JSON.parse(readFileSync('public/exercise-db/exercises.json', 'utf8'))
  it('собирает фото и добавляет варианты из базы', () => {
    const p = structuredClone(plan)
    p.exercises.Plank.harder = 'Push_Up_to_Side_Plank'
    const { plan: out, images } = enrichPlan(p, db)
    expect(images.Pushups[0]).toBe('Pushups/0.jpg')
    expect(images.box_squat_chair).toBeUndefined()
    expect(out.exercises.Push_Up_to_Side_Plank.source).toBe('db')
    expect(images.Push_Up_to_Side_Plank.length).toBeGreaterThan(0)
    expect(p.exercises.Push_Up_to_Side_Plank).toBeUndefined()
  })
})
