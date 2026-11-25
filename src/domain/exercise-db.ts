import type { Profile } from './profile'

/** Запись из free-exercise-db (public domain, github.com/yuhonas/free-exercise-db). */
export interface DbExercise {
  id: string
  name: string
  force: string | null
  level: 'beginner' | 'intermediate' | 'expert'
  mechanic: string | null
  equipment: string | null
  primaryMuscles: string[]
  secondaryMuscles: string[]
  instructions: string[]
  category: string
  images: string[]
}

export const DB_BASE = '/exercise-db'

export function imageUrl(path: string): string {
  return `${DB_BASE}/img/${path}`
}

export async function loadExerciseDb(): Promise<DbExercise[]> {
  const res = await fetch(`${DB_BASE}/exercises.json`)
  if (!res.ok) throw new Error('Не удалось загрузить базу упражнений')
  return res.json()
}

/** Категории, которые не имеют смысла без зала и тренера. */
const GYM_ONLY_CATEGORIES = new Set(['powerlifting', 'olympic weightlifting', 'strongman'])

/**
 * Упражнения, доступные с инвентарём пользователя.
 * В базе нет отдельного «турника» и «скамьи» — такие упражнения помечены как body only,
 * поэтому промпт отдельно просит ИИ проверять их по списку инвентаря.
 */
export function filterByEquipment(db: DbExercise[], equipment: string[]): DbExercise[] {
  const eq = new Set(equipment)
  eq.add('body only')
  const hasGymGear = eq.has('barbell') || eq.has('machine') || eq.has('cable')
  return db.filter((x) => {
    const e = x.equipment ?? 'body only'
    if (!eq.has(e)) return false
    if (!hasGymGear && GYM_ONLY_CATEGORIES.has(x.category)) return false
    return true
  })
}

/** Компактная строка каталога для промпта: id | категория | мышцы | уровень. */
export function catalogLine(x: DbExercise): string {
  const eq = x.equipment ?? 'body only'
  return `${x.id} | ${eq} | ${x.category} | ${x.primaryMuscles.join(',')} | ${x.level}`
}

export function buildCatalog(db: DbExercise[], profile: Pick<Profile, 'equipment'>): string {
  return filterByEquipment(db, profile.equipment)
    .map(catalogLine)
    .sort()
    .join('\n')
}
