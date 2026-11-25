import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { DbExercise } from './exercise-db'
import { buildCatalog, filterByEquipment } from './exercise-db'
import { extractJson, isSafeSvg, parsePlan } from './parse-plan'
import { PLAN_EXAMPLE, buildInitialPrompt, bmrMifflin } from './prompt'
import type { Profile } from './profile'

const db: DbExercise[] = JSON.parse(readFileSync('public/exercise-db/exercises.json', 'utf8'))
const dbIds = new Set(db.map((x) => x.id))

const profile: Profile = {
  name: 'Тест',
  sex: 'male',
  birthYear: 1996,
  heightCm: 180,
  weightKg: 82,
  goal: 'сушка',
  experience: 'beginner',
  daysPerWeek: 3,
  sessionMinutes: 45,
  equipment: ['body only'],
  limitations: 'травма колена, без прыжков',
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const clone = (x: unknown): any => JSON.parse(JSON.stringify(x))

describe('пример плана', () => {
  it('проходит валидацию', () => {
    const r = parsePlan(JSON.stringify(PLAN_EXAMPLE), { dbIds })
    expect(r.ok, JSON.stringify(r)).toBe(true)
  })
})

describe('extractJson', () => {
  it('достаёт JSON из ответа с текстом и блоком кода', () => {
    const s = 'Вот план:\n```json\n{"a":1}\n```\nУдачи!'
    expect(extractJson(s)).toBe('{"a":1}')
  })
  it('берёт самый длинный блок', () => {
    const s = '```json\n{"a":1}\n```\n```json\n{"a":1,"b":2}\n```'
    expect(extractJson(s)).toBe('{"a":1,"b":2}')
  })
  it('работает без блока кода', () => {
    expect(extractJson('ответ: {"x": {"y": 1}} конец')).toBe('{"x": {"y": 1}}')
  })
})

describe('parsePlan — ошибки', () => {
  it('не JSON', () => {
    const r = parsePlan('привет')
    expect(r.ok).toBe(false)
  })
  it('неизвестное упражнение из базы', () => {
    const p = clone(PLAN_EXAMPLE)
    p.exercises['Not_Real'] = { ...p.exercises.Bodyweight_Squat }
    p.weeks[0].days[0].blocks[1].items[0].exercise = 'Not_Real'
    const r = parsePlan(JSON.stringify(p), { dbIds })
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.errors.some((e) => e.path === 'exercises.Not_Real')).toBe(true)
  })
  it('упражнение не описано в exercises', () => {
    const p = clone(PLAN_EXAMPLE)
    p.weeks[0].days[0].blocks[1].items[0].exercise = 'ghost'
    const r = parsePlan(JSON.stringify(p), { dbIds })
    expect(r.ok).toBe(false)
  })
  it('не 7 дней в неделе', () => {
    const p = clone(PLAN_EXAMPLE)
    p.weeks[0].days.pop()
    const r = parsePlan(JSON.stringify(p), { dbIds })
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.errors[0].path).toBe('weeks[0].days')
  })
  it('круговая без кругов', () => {
    const p = clone(PLAN_EXAMPLE)
    delete p.weeks[0].days[0].blocks[2].rounds
    expect(parsePlan(JSON.stringify(p), { dbIds }).ok).toBe(false)
  })
  it('повтор дня', () => {
    const p = clone(PLAN_EXAMPLE)
    p.weeks[0].days[1].day = 1
    expect(parsePlan(JSON.stringify(p), { dbIds }).ok).toBe(false)
  })
  it('min > max в повторениях', () => {
    const p = clone(PLAN_EXAMPLE)
    p.weeks[0].days[0].blocks[1].items[0].target = { type: 'reps', min: 15, max: 10 }
    expect(parsePlan(JSON.stringify(p), { dbIds }).ok).toBe(false)
  })
})

describe('SVG', () => {
  it('пропускает простой SVG', () => {
    expect(isSafeSvg('<svg viewBox="0 0 200 200"><circle cx="1" cy="1" r="2"/><use href="#a"/></svg>')).toBe(true)
  })
  it.each([
    '<svg><script>alert(1)</script></svg>',
    '<svg onload="alert(1)"></svg>',
    '<svg><image href="https://evil.example/x.png"/></svg>',
    '<svg><a href="javascript:alert(1)">x</a></svg>',
    '<svg><rect style="fill:url(https://x.y/z)"/></svg>',
    '<div></div>',
  ])('отклоняет %s', (s) => expect(isSafeSvg(s)).toBe(false))
  it('опасный SVG убирается с предупреждением, план при этом валиден', () => {
    const p = clone(PLAN_EXAMPLE)
    p.exercises.box_squat_chair.svg = '<svg onload="x()"></svg>'
    const r = parsePlan(JSON.stringify(p), { dbIds })
    expect(r.ok).toBe(true)
    if (r.ok) {
      expect(r.plan.exercises.box_squat_chair.svg).toBeUndefined()
      expect(r.warnings.length).toBeGreaterThan(0)
    }
  })
})

describe('каталог и промпт', () => {
  it('дома без инвентаря — только упражнения без оборудования', () => {
    const list = filterByEquipment(db, ['body only'])
    expect(list.length).toBeGreaterThan(100)
    expect(list.every((x) => (x.equipment ?? 'body only') === 'body only')).toBe(true)
  })
  it('гантели добавляют упражнения', () => {
    expect(filterByEquipment(db, ['body only', 'dumbbell']).length).toBeGreaterThan(filterByEquipment(db, ['body only']).length)
  })
  it('BMR по Миффлину', () => {
    // 10*82 + 6.25*180 - 5*30 + 5 = 1800
    expect(bmrMifflin(profile, new Date('2026-10-01'))).toBe(1800)
  })
  it('промпт содержит профиль, ограничения и каталог', () => {
    const prompt = buildInitialPrompt(profile, db, new Date('2026-10-01'))
    expect(prompt).toContain('травма колена')
    expect(prompt).toContain('Турника нет')
    expect(prompt).toContain('Bodyweight_Squat | body only')
    expect(buildCatalog(db, profile).split('\n').length).toBeLessThan(250)
  })
})

describe('шаблоны блоков и реальный план', () => {
  const sample = readFileSync('samples/plan-home-knee.json', 'utf8')

  it('пример на 4 недели проходит и разворачивает шаблоны', () => {
    const r = parsePlan('Вот твой план:\n```json\n' + sample + '\n```', { dbIds, daysPerWeek: 3 })
    expect(r.ok, JSON.stringify(r).slice(0, 2000)).toBe(true)
    if (!r.ok) return
    expect(r.warnings).toEqual([])
    expect(r.plan.weeks).toHaveLength(4)
    const day1 = r.plan.weeks[0].days[0]
    expect(day1.blocks[0].kind).toBe('warmup')
    expect(day1.blocks.at(-1)!.kind).toBe('cooldown')
    expect('blockTemplates' in r.plan).toBe(false)
  })

  it('развёрнутые блоки — независимые копии', () => {
    const r = parsePlan(sample, { dbIds })
    if (!r.ok) throw new Error('план невалиден')
    r.plan.weeks[0].days[0].blocks[0].items[0].sets = 99
    expect(r.plan.weeks[1].days[0].blocks[0].items[0].sets).toBe(1)
  })

  it('неизвестный шаблон — ошибка', () => {
    const p = JSON.parse(sample)
    p.weeks[0].days[0].blocks[0] = { ref: 'nope' }
    const r = parsePlan(JSON.stringify(p), { dbIds })
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.errors[0].message).toContain('nope')
  })
})
