import Dexie, { liveQuery, type EntityTable } from 'dexie'
import { onScopeDispose, shallowRef, type ShallowRef } from 'vue'
import type { Plan, Target } from './domain/plan-schema'
import type { Profile } from './domain/profile'
import type { Side } from './domain/workout-flow'

export interface ProfileRow extends Profile {
  id: 'me'
  createdAt: number
  updatedAt: number
}

export interface PlanRow {
  id?: number
  plan: Plan
  /** Фото упражнений из базы: ключ → пути внутри /exercise-db/img. */
  images: Record<string, string[]>
  /** Дата первого дня плана, YYYY-MM-DD. */
  startDate: string
  /** 1 — текущий план. Dexie не индексирует boolean, поэтому число. */
  active: 0 | 1
  createdAt: number
}

export interface SetEntry {
  stepId: string
  exercise: string
  blockKind: 'warmup' | 'main' | 'cooldown'
  set: number
  side?: Side
  target: Target
  /** Фактически сделано. */
  reps?: number
  seconds?: number
  /** Тяжесть 1–10, если отметил. */
  rpe?: number
  /** Было больно / неприятно. */
  pain?: boolean
  skipped?: boolean
  at: number
}

export interface SessionRow {
  id?: number
  planId: number
  week: number
  day: number
  /** `${week}-${day}` — для поиска выполненных дней. */
  pos: string
  /** Дата выполнения, YYYY-MM-DD. */
  date: string
  status: 'in_progress' | 'done' | 'abandoned'
  startedAt: number
  finishedAt?: number
  /** Индекс текущего шага — чтобы продолжить после перезагрузки. */
  stepIndex: number
  /** Когда закончится текущий отдых (ms). */
  restEndsAt?: number
  /** Замены упражнений в этой тренировке: исходный ключ → замена. */
  swaps: Record<string, string>
  entries: SetEntry[]
  durationSec: number
  kcal: number
  intensity?: 'light' | 'moderate' | 'vigorous'
  weightKg: number
  /** Самочувствие после тренировки 1–5. */
  feeling?: number
  note?: string
}

export const db = new Dexie('fitapp') as Dexie & {
  profile: EntityTable<ProfileRow, 'id'>
  plans: EntityTable<PlanRow, 'id'>
  sessions: EntityTable<SessionRow, 'id'>
}

db.version(1).stores({
  profile: 'id',
  plans: '++id, active, createdAt',
  sessions: '++id, planId, pos, date, status, [planId+pos]',
})

/** Реактивный запрос к IndexedDB: обновляется сам при изменении данных. */
export function useLive<T>(query: () => T | Promise<T>, initial: T): ShallowRef<T> & { loaded: ShallowRef<boolean> } {
  const value = shallowRef(initial) as unknown as ShallowRef<T> & { loaded: ShallowRef<boolean> }
  value.loaded = shallowRef(false)
  const sub = liveQuery(query).subscribe({
    next: (v) => {
      value.value = v
      value.loaded.value = true
    },
    error: (e) => console.error(e),
  })
  onScopeDispose(() => sub.unsubscribe())
  return value
}

export const getProfile = () => db.profile.get('me')
export const getActivePlan = () => db.plans.where('active').equals(1).first()

export async function saveProfile(p: Profile): Promise<void> {
  const now = Date.now()
  const prev = await getProfile()
  await db.profile.put({ ...p, id: 'me', createdAt: prev?.createdAt ?? now, updatedAt: now })
}

export async function activatePlan(plan: Plan, images: Record<string, string[]>, startDate: string): Promise<number> {
  return db.transaction('rw', db.plans, async () => {
    await db.plans.where('active').equals(1).modify({ active: 0 })
    return (await db.plans.add({ plan, images, startDate, active: 1, createdAt: Date.now() })) as number
  })
}

// ---------- Бэкап ----------

export const BACKUP_FORMAT = 'fitapp-backup'

export interface Backup {
  format: typeof BACKUP_FORMAT
  version: 1
  exportedAt: string
  profile: ProfileRow[]
  plans: PlanRow[]
  sessions: SessionRow[]
}

export async function exportBackup(): Promise<Backup> {
  const [profile, plans, sessions] = await Promise.all([db.profile.toArray(), db.plans.toArray(), db.sessions.toArray()])
  return { format: BACKUP_FORMAT, version: 1, exportedAt: new Date().toISOString(), profile, plans, sessions }
}

export async function importBackup(data: unknown): Promise<void> {
  const b = data as Partial<Backup>
  if (b?.format !== BACKUP_FORMAT || !Array.isArray(b.plans) || !Array.isArray(b.sessions) || !Array.isArray(b.profile)) {
    throw new Error('Это не файл бэкапа FitApp')
  }
  await db.transaction('rw', db.profile, db.plans, db.sessions, async () => {
    await Promise.all([db.profile.clear(), db.plans.clear(), db.sessions.clear()])
    await db.profile.bulkAdd(b.profile!)
    await db.plans.bulkAdd(b.plans!)
    await db.sessions.bulkAdd(b.sessions!)
  })
}
