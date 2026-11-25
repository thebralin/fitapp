import type { DbExercise } from './exercise-db'
import type { Plan } from './plan-schema'

/**
 * Готовит план к хранению:
 * - добавляет в exercises варианты easier/harder, которые есть только в базе (с английским описанием из базы);
 * - собирает пути к фото, чтобы экраны не загружали всю базу.
 */
export function enrichPlan(plan: Plan, db: DbExercise[]): { plan: Plan; images: Record<string, string[]> } {
  const byId = new Map(db.map((x) => [x.id, x]))
  const out: Plan = structuredClone(plan)

  for (const ex of Object.values(plan.exercises)) {
    for (const ref of [ex.easier, ex.harder]) {
      if (!ref || ref in out.exercises) continue
      const d = byId.get(ref)
      if (!d) continue
      out.exercises[ref] = {
        source: 'db',
        nameRu: d.name,
        howTo: d.instructions.length ? d.instructions : ['Описания нет'],
        mistakes: [],
        primaryMuscles: d.primaryMuscles,
        equipment: d.equipment ?? 'body only',
      }
    }
  }

  const images: Record<string, string[]> = {}
  for (const [key, ex] of Object.entries(out.exercises)) {
    if (ex.source === 'db') images[key] = byId.get(key)?.images ?? []
  }
  return { plan: out, images }
}
