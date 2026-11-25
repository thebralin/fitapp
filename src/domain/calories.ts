import type { Day } from './plan-schema'

/**
 * MET для тренировки целиком, включая отдых между подходами
 * (ориентиры из Compendium of Physical Activities: силовая/круговая с собственным весом).
 */
export const MET_BY_INTENSITY: Record<NonNullable<Day['intensity']>, number> = {
  light: 3.5,
  moderate: 5.0,
  vigorous: 8.0,
}

/** ккал = MET × вес (кг) × время (ч). */
export function workoutKcal(intensity: Day['intensity'], weightKg: number, durationSec: number): number {
  const met = MET_BY_INTENSITY[intensity ?? 'moderate']
  return Math.round(met * weightKg * (durationSec / 3600))
}

/** Длина шага по росту: ≈ 0,415 × рост для мужчин, 0,413 × рост для женщин. */
export function strideM(heightCm: number, sex: 'male' | 'female'): number {
  return (heightCm * (sex === 'male' ? 0.415 : 0.413)) / 100
}

/**
 * Ходьба: ≈ 0,5 ккал на кг веса на километр (обычный темп, сверх базового обмена ~ 0,4–0,5).
 */
export function walkingKcal(steps: number, heightCm: number, sex: 'male' | 'female', weightKg: number): { km: number; kcal: number } {
  const km = (steps * strideM(heightCm, sex)) / 1000
  return { km: Math.round(km * 100) / 100, kcal: Math.round(0.5 * weightKg * km) }
}
