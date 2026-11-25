import type { z } from 'zod'
import { PlanInputSchema, type Block, type Plan } from './plan-schema'

export interface PlanIssue {
  path: string
  message: string
}

export type ParseResult =
  | { ok: true; plan: Plan; warnings: PlanIssue[] }
  | { ok: false; errors: PlanIssue[]; warnings: PlanIssue[] }

/**
 * Достаёт JSON из того, что вставил пользователь: чистый JSON,
 * блок ```json … ``` внутри ответа ИИ или текст вокруг объекта.
 */
export function extractJson(input: string): string {
  const text = input.trim().replace(/^﻿/, '')
  const fenced = [...text.matchAll(/```(?:json)?\s*\n([\s\S]*?)```/gi)]
  if (fenced.length > 0) {
    // Берём самый длинный блок — это и есть план, а не пример.
    return fenced.map((m) => m[1]).sort((a, b) => b.length - a.length)[0].trim()
  }
  const start = text.indexOf('{')
  const end = text.lastIndexOf('}')
  if (start !== -1 && end > start) return text.slice(start, end + 1)
  return text
}

function zodPath(path: PropertyKey[]): string {
  return path.map((p) => (typeof p === 'number' ? `[${p}]` : `.${String(p)}`)).join('').replace(/^\./, '')
}

function fromZod(err: z.ZodError): PlanIssue[] {
  return err.issues.map((i) => ({ path: zodPath(i.path), message: i.message }))
}

/** Отсеивает SVG, который может выполнить код или грузить внешние ресурсы. */
export function isSafeSvg(svg: string): boolean {
  const s = svg.trim()
  if (!/^<svg[\s>]/i.test(s) || !/<\/svg>\s*$/i.test(s)) return false
  if (/<script|<foreignObject|<iframe|<object|<embed/i.test(s)) return false
  if (/\son[a-z]+\s*=/i.test(s)) return false
  if (/(?:href|src)\s*=\s*["']\s*(?!#)/i.test(s)) return false
  if (/javascript:|url\(\s*["']?\s*(?:https?:|data:|\/\/)/i.test(s)) return false
  return true
}

export interface ParseOptions {
  /** id всех упражнений встроенной базы — для проверки ссылок source: "db". */
  dbIds?: Set<string>
  /** Сколько тренировок в неделю заявил пользователь — для мягкого предупреждения. */
  daysPerWeek?: number
}

export function parsePlan(input: string, opts: ParseOptions = {}): ParseResult {
  const warnings: PlanIssue[] = []
  const errors: PlanIssue[] = []

  let raw: unknown
  try {
    raw = JSON.parse(extractJson(input))
  } catch (e) {
    return {
      ok: false,
      errors: [{ path: '', message: `Это не JSON: ${(e as Error).message}. Скопируй ответ ИИ целиком.` }],
      warnings,
    }
  }

  const parsed = PlanInputSchema.safeParse(raw)
  if (!parsed.success) return { ok: false, errors: fromZod(parsed.error), warnings }
  const data = parsed.data

  // Разворачиваем ссылки на шаблоны блоков.
  const usedTemplates = new Set<string>()
  const plan: Plan = {
    format: data.format,
    version: data.version,
    meta: data.meta,
    exercises: data.exercises,
    weeks: data.weeks.map((week, wi) => ({
      ...week,
      days: week.days.map((day, di) => ({
        ...day,
        blocks: day.blocks.flatMap((b, bi): Block[] => {
          if (!('ref' in b)) return [b]
          const tpl = data.blockTemplates[b.ref]
          if (!tpl) {
            errors.push({
              path: `weeks[${wi}].days[${di}].blocks[${bi}].ref`,
              message: `Шаблон блока «${b.ref}» не найден в blockTemplates.`,
            })
            return []
          }
          usedTemplates.add(b.ref)
          return [structuredClone(tpl)]
        }),
      })),
    })),
  }
  for (const key of Object.keys(data.blockTemplates)) {
    if (!usedTemplates.has(key)) warnings.push({ path: `blockTemplates.${key}`, message: `Шаблон «${key}» нигде не используется.` })
  }

  // Упражнения
  for (const [key, ex] of Object.entries(plan.exercises)) {
    const p = `exercises.${key}`
    if (ex.source === 'db' && opts.dbIds && !opts.dbIds.has(key)) {
      errors.push({ path: p, message: `Упражнения «${key}» нет в базе. Для своих упражнений нужен source: "custom".` })
    }
    if (ex.svg !== undefined) {
      if (ex.source !== 'custom') {
        warnings.push({ path: `${p}.svg`, message: 'SVG нужен только для custom-упражнений, для базы есть фото — убрал.' })
        ex.svg = undefined
      } else if (!isSafeSvg(ex.svg)) {
        warnings.push({ path: `${p}.svg`, message: 'Иллюстрация содержит небезопасные элементы — не показываю её.' })
        ex.svg = undefined
      }
    }
    for (const rel of ['easier', 'harder'] as const) {
      const ref = ex[rel]
      if (ref && !(ref in plan.exercises) && !opts.dbIds?.has(ref)) {
        warnings.push({ path: `${p}.${rel}`, message: `Вариант «${ref}» не найден — ссылка убрана.` })
        ex[rel] = undefined
      }
    }
  }

  // Недели и дни
  plan.weeks.forEach((week, wi) => {
    const wp = `weeks[${wi}]`
    if (week.week !== wi + 1) {
      errors.push({ path: `${wp}.week`, message: `Недели должны идти по порядку: ожидалась ${wi + 1}, пришла ${week.week}.` })
    }
    const seen = new Set<number>()
    let workouts = 0
    week.days.forEach((day, di) => {
      const dp = `${wp}.days[${di}]`
      if (seen.has(day.day)) errors.push({ path: `${dp}.day`, message: `День ${day.day} повторяется в неделе ${week.week}.` })
      seen.add(day.day)

      if (day.type === 'workout') {
        workouts++
        if (!day.blocks.some((b) => b.kind === 'main')) {
          errors.push({ path: dp, message: `Тренировочный день «${day.title}» без основного блока.` })
        }
        if (!day.intensity) warnings.push({ path: `${dp}.intensity`, message: 'Нет интенсивности — калории посчитаю как для умеренной.' })
      }
      if (day.type === 'rest' && day.blocks.length > 0) {
        warnings.push({ path: dp, message: `День отдыха «${day.title}» содержит упражнения — покажу их как необязательные.` })
      }

      day.blocks.forEach((block, bi) => {
        const bp = `${dp}.blocks[${bi}]`
        if (block.mode === 'circuit' && !block.rounds) {
          errors.push({ path: `${bp}.rounds`, message: 'Для круговой тренировки нужно указать число кругов (rounds).' })
        }
        block.items.forEach((item, ii) => {
          if (!(item.exercise in plan.exercises)) {
            errors.push({
              path: `${bp}.items[${ii}].exercise`,
              message: `Упражнение «${item.exercise}» используется, но не описано в exercises.`,
            })
          }
        })
      })
    })
    if (opts.daysPerWeek && workouts > opts.daysPerWeek) {
      warnings.push({
        path: wp,
        message: `В неделе ${week.week} тренировок: ${workouts}, а ты указывал ${opts.daysPerWeek}.`,
      })
    }
  })

  // Неиспользуемые упражнения — не ошибка, просто лишний вес.
  const used = new Set(plan.weeks.flatMap((w) => w.days.flatMap((d) => d.blocks.flatMap((b) => b.items.map((i) => i.exercise)))))
  for (const key of Object.keys(plan.exercises)) {
    if (!used.has(key)) {
      const refd = Object.values(plan.exercises).some((e) => e.easier === key || e.harder === key)
      if (!refd) warnings.push({ path: `exercises.${key}`, message: `Упражнение «${key}» описано, но нигде не используется.` })
    }
  }

  return errors.length > 0 ? { ok: false, errors, warnings } : { ok: true, plan, warnings }
}
