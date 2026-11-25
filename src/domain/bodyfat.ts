import type { Profile } from './profile'

export interface Girths {
  neckCm: number
  waistCm: number
  /** Только для женщин. */
  hipCm?: number
}

/**
 * Процент жира по методу ВМС США (сантиметры).
 * Точность около ±3–4 %, для отслеживания динамики достаточно.
 * Возвращает null, если замеры не имеют смысла.
 */
export function navyBodyFat(sex: Profile['sex'], heightCm: number, g: Girths): number | null {
  const log = Math.log10
  let pct: number
  if (sex === 'male') {
    const d = g.waistCm - g.neckCm
    if (d <= 0) return null
    pct = 495 / (1.0324 - 0.19077 * log(d) + 0.15456 * log(heightCm)) - 450
  } else {
    if (g.hipCm === undefined) return null
    const d = g.waistCm + g.hipCm - g.neckCm
    if (d <= 0) return null
    pct = 495 / (1.29579 - 0.35004 * log(d) + 0.221 * log(heightCm)) - 450
  }
  if (!Number.isFinite(pct) || pct < 2 || pct > 70) return null
  return Math.round(pct * 10) / 10
}
