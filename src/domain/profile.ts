import { z } from 'zod'

/** Инвентарь, который пользователь может отметить. Ключи совпадают с полем equipment в базе упражнений там, где это возможно. */
export const EQUIPMENT_OPTIONS = {
  'body only': 'Только собственный вес',
  'pull-up bar': 'Турник',
  bench: 'Скамья / устойчивый стул',
  dumbbell: 'Гантели',
  kettlebells: 'Гиря',
  bands: 'Резинки / эспандеры',
  'exercise ball': 'Фитбол',
  'medicine ball': 'Медбол',
  'foam roll': 'Ролик для МФР',
  barbell: 'Штанга',
  'e-z curl bar': 'EZ-гриф',
  cable: 'Блочные тренажёры',
  machine: 'Тренажёры',
} as const

export type EquipmentKey = keyof typeof EQUIPMENT_OPTIONS

export const EXPERIENCE_OPTIONS = {
  none: 'Не тренировался / большой перерыв',
  beginner: 'Новичок (до 6 месяцев)',
  intermediate: 'Средний (6 мес – 2 года)',
  advanced: 'Опытный (2+ года)',
} as const

export const ProfileSchema = z.object({
  name: z.string().trim().min(1, 'Укажи имя'),
  sex: z.enum(['male', 'female']),
  birthYear: z.number().int().min(1930).max(new Date().getFullYear() - 10),
  heightCm: z.number().min(120).max(230),
  weightKg: z.number().min(30).max(300),
  /** Цель своими словами: «набор массы», «похудеть к лету», «сушка»… */
  goal: z.string().trim().min(2, 'Опиши цель'),
  targetWeightKg: z.number().min(30).max(300).optional(),
  bodyFatPct: z.number().min(3).max(60).optional(),
  experience: z.enum(['none', 'beginner', 'intermediate', 'advanced']),
  daysPerWeek: z.number().int().min(1).max(7),
  sessionMinutes: z.number().int().min(10).max(180),
  equipment: z.array(z.string()).min(1),
  /** Травмы, ограничения, пожелания своими словами. */
  limitations: z.string().trim().default(''),
})

export type Profile = z.infer<typeof ProfileSchema>

export function ageFromBirthYear(birthYear: number, now = new Date()): number {
  return now.getFullYear() - birthYear
}
