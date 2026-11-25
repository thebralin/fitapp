import type { SetEntry } from '../db'
import type { Step, WorkStep } from './workout-flow'

/** Тренировку дольше 3 часов считаем забытой открытой — ограничиваем, чтобы не завышать калории. */
export const MAX_SESSION_SEC = 3 * 3600

export function sessionDuration(startedAt: number, finishedAt: number): number {
  return Math.max(0, Math.min(MAX_SESSION_SEC, Math.round((finishedAt - startedAt) / 1000)))
}

export function itemKey(s: Pick<WorkStep, 'blockIndex' | 'itemIndex'>): string {
  return `b${s.blockIndex}-i${s.itemIndex}`
}

export interface SessionSummary {
  planned: number
  done: number
  skipped: number
  /** Подходы, где сделано меньше нижней границы цели. */
  short: number
  painExercises: string[]
}

export function summarize(steps: Step[], entries: SetEntry[]): SessionSummary {
  const planned = steps.filter((s) => s.kind === 'work').length
  const done = entries.filter((e) => !e.skipped)
  const short = done.filter((e) =>
    e.target.type === 'reps' ? (e.reps ?? 0) < e.target.min : (e.seconds ?? 0) < e.target.seconds * 0.9,
  ).length
  return {
    planned,
    done: done.length,
    skipped: entries.filter((e) => e.skipped).length,
    short,
    painExercises: [...new Set(entries.filter((e) => e.pain).map((e) => e.exercise))],
  }
}

/** Значение по умолчанию в поле «сколько сделал»: верх диапазона цели. */
export function defaultReps(step: WorkStep): number {
  return step.target.type === 'reps' ? step.target.max : 0
}
