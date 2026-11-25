import { computed } from 'vue'
import { db, getActivePlan, useLive, type PlanRow, type SessionRow } from '../db'
import type { ExerciseDef } from '../domain/plan-schema'
import { getDay, isoDate, positionOn, type PlanPosition } from '../domain/schedule'

/** Активный план и его тренировки — живые, обновляются при изменении базы. */
export function useActivePlan() {
  const row = useLive<PlanRow | undefined>(getActivePlan, undefined)
  const sessions = useLive<SessionRow[]>(async () => {
    const p = await getActivePlan()
    return p ? db.sessions.where('planId').equals(p.id!).toArray() : []
  }, [])

  /** Выполненные дни: «неделя-день» → сессия. */
  const done = computed(() => {
    const m = new Map<string, SessionRow>()
    for (const s of sessions.value) if (s.status === 'done') m.set(s.pos, s)
    return m
  })
  const inProgress = computed(() => sessions.value.find((s) => s.status === 'in_progress'))

  const today = isoDate()
  const position = computed(() => (row.value ? positionOn(row.value.plan, row.value.startDate, today) : undefined))

  const dayAt = (p: PlanPosition) => (row.value ? getDay(row.value.plan, p) : undefined)

  return { row, sessions, done, inProgress, position, dayAt, today, loaded: row.loaded }
}

export interface ExerciseView {
  key: string
  def: ExerciseDef
  images: string[]
}

export function exerciseView(row: PlanRow, key: string): ExerciseView {
  const def = row.plan.exercises[key] ?? {
    source: 'custom' as const,
    nameRu: key,
    howTo: ['Описания нет'],
    mistakes: [],
    primaryMuscles: [],
  }
  return { key, def, images: row.images[key] ?? [] }
}

const MUSCLES: Record<string, string> = {
  abdominals: 'пресс',
  abductors: 'отводящие бедра',
  adductors: 'приводящие бедра',
  biceps: 'бицепс',
  calves: 'икры',
  chest: 'грудь',
  forearms: 'предплечья',
  glutes: 'ягодицы',
  hamstrings: 'задняя поверхность бедра',
  lats: 'широчайшие',
  'lower back': 'поясница',
  'middle back': 'середина спины',
  neck: 'шея',
  quadriceps: 'квадрицепс',
  shoulders: 'плечи',
  traps: 'трапеции',
  triceps: 'трицепс',
}

export function musclesRu(list: string[]): string {
  return list.map((m) => MUSCLES[m] ?? m).join(', ')
}
