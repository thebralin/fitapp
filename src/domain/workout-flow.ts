import type { Block, Day, PlanItem, Target } from './plan-schema'

export type Side = 'left' | 'right'

export interface WorkStep {
  kind: 'work'
  /** Уникален в пределах дня: b{блок}-i{упражнение}-s{подход}[-L|R]. */
  id: string
  blockIndex: number
  blockKind: Block['kind']
  itemIndex: number
  item: PlanItem
  exercise: string
  target: Target
  /** Номер подхода (для круговой — номер круга), с 1. */
  set: number
  totalSets: number
  circuit: boolean
  side?: Side
}

export interface RestStep {
  kind: 'rest'
  id: string
  seconds: number
  reason: 'set' | 'exercise' | 'round' | 'block' | 'side'
}

export type Step = WorkStep | RestStep

/** Пауза на смену стороны в упражнениях на время. */
export const SIDE_SWITCH_SEC = 5

/**
 * Разворачивает день в плоскую последовательность «работа → отдых → работа…».
 * Отдых 0 секунд и отдых после последнего шага отбрасываются.
 */
export function flattenDay(day: Day): Step[] {
  const steps: Step[] = []
  let restN = 0
  const rest = (seconds: number, reason: RestStep['reason']) => {
    if (seconds > 0) steps.push({ kind: 'rest', id: `r${restN++}`, seconds, reason })
  }
  const work = (bi: number, block: Block, ii: number, set: number, totalSets: number) => {
    const item = block.items[ii]
    const base = {
      kind: 'work' as const,
      blockIndex: bi,
      blockKind: block.kind,
      itemIndex: ii,
      item,
      exercise: item.exercise,
      target: item.target,
      set,
      totalSets,
      circuit: block.mode === 'circuit',
    }
    const id = `b${bi}-i${ii}-s${set}`
    // На время + на каждую сторону — два отдельных таймера.
    if (item.perSide && item.target.type === 'time') {
      steps.push({ ...base, id: `${id}-L`, side: 'left' })
      rest(SIDE_SWITCH_SEC, 'side')
      steps.push({ ...base, id: `${id}-R`, side: 'right' })
    } else {
      steps.push({ ...base, id })
    }
  }

  day.blocks.forEach((block, bi) => {
    const lastBlock = bi === day.blocks.length - 1
    if (block.mode === 'circuit') {
      const rounds = block.rounds ?? 1
      for (let r = 1; r <= rounds; r++) {
        block.items.forEach((item, ii) => {
          work(bi, block, ii, r, rounds)
          if (ii < block.items.length - 1) rest(item.restSec, 'exercise')
        })
        if (r < rounds) rest(block.restBetweenRoundsSec ?? block.restAfterSec, 'round')
      }
    } else {
      block.items.forEach((item, ii) => {
        for (let s = 1; s <= item.sets; s++) {
          work(bi, block, ii, s, item.sets)
          if (s < item.sets) rest(item.restSec, 'set')
        }
        if (ii < block.items.length - 1) rest(block.restAfterSec, 'exercise')
      })
    }
    if (!lastBlock) rest(block.restAfterSec, 'block')
  })

  while (steps.length && steps[steps.length - 1].kind === 'rest') steps.pop()
  return steps
}

export function workSteps(steps: Step[]): WorkStep[] {
  return steps.filter((s): s is WorkStep => s.kind === 'work')
}

export function targetLabel(t: Target, perSide = false): string {
  const side = perSide ? ' на сторону' : ''
  if (t.type === 'time') return `${formatDuration(t.seconds)}${side}`
  const reps = t.min === t.max ? `${t.min}` : `${t.min}–${t.max}`
  return `${reps} повт.${side}`
}

/** 75 → «1:15», 30 → «30 с», 3600 → «60:00». */
export function formatDuration(sec: number): string {
  const s = Math.max(0, Math.round(sec))
  if (s < 60) return `${s} с`
  return clock(s)
}

export function clock(sec: number): string {
  const s = Math.max(0, Math.ceil(sec))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

/** Грубая оценка длительности дня в минутах, если ИИ её не указал. */
export function estimateMinutes(steps: Step[]): number {
  let sec = 0
  for (const s of steps) {
    if (s.kind === 'rest') sec += s.seconds
    else sec += s.target.type === 'time' ? s.target.seconds : ((s.target.min + s.target.max) / 2) * 3.5 * (s.item.perSide ? 2 : 1)
  }
  return Math.round(sec / 60)
}
