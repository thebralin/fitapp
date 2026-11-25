import { z } from 'zod'
import { ru } from 'zod/v4/locales'

z.config(ru())

/**
 * Формат плана тренировок, который возвращает ИИ.
 * Версия формата меняется только при несовместимых изменениях.
 */
export const PLAN_FORMAT = 'fitplan'
export const PLAN_VERSION = 1

const Seconds = z.number().int().min(0).max(3600)

/** Цель подхода: повторения (число или диапазон) либо время. */
export const TargetSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('reps'),
    min: z.number().int().min(1).max(200),
    max: z.number().int().min(1).max(200),
  }).refine((t) => t.max >= t.min, { message: 'max должен быть ≥ min', path: ['max'] }),
  z.object({
    type: z.literal('time'),
    seconds: z.number().int().min(5).max(3600),
  }),
])

export const PlanItemSchema = z.object({
  /** Ключ упражнения из plan.exercises. */
  exercise: z.string().min(1),
  sets: z.number().int().min(1).max(20),
  target: TargetSchema,
  /** Выполнять на каждую сторону (выпады, планка на боку…). */
  perSide: z.boolean().default(false),
  /** Отдых между подходами этого упражнения. В круге — отдых после упражнения. */
  restSec: Seconds,
  /** Нагрузка словами: «без веса», «гантели 2×6 кг», «резинка средняя». */
  load: z.string().max(80).optional(),
  /** Темп, напр. «3-1-1-0». */
  tempo: z.string().max(20).optional(),
  /** Целевая тяжесть по шкале RPE 1–10. */
  rpe: z.number().min(1).max(10).optional(),
  /** Подсказка именно для этого дня: «колено не выводить за носок». */
  note: z.string().max(300).optional(),
})

export const BlockSchema = z.object({
  kind: z.enum(['warmup', 'main', 'cooldown']),
  /** straight — упражнения по очереди, все подходы подряд; circuit — круговая, по одному подходу каждого упражнения за круг. */
  mode: z.enum(['straight', 'circuit']).default('straight'),
  /** Для круговой: число кругов (sets у упражнений тогда игнорируется и должно быть 1). */
  rounds: z.number().int().min(1).max(20).optional(),
  /** Для круговой: отдых между кругами. */
  restBetweenRoundsSec: Seconds.optional(),
  /** Отдых перед следующим упражнением/блоком. */
  restAfterSec: Seconds.default(60),
  items: z.array(PlanItemSchema).min(1),
})

/** Ссылка на блок из plan.blockTemplates — чтобы не повторять одну и ту же разминку в каждом дне. */
export const BlockRefSchema = z.object({ ref: z.string().min(1) }).strict()

const dayFields = {
  /** День недели относительно старта плана: 1…7. */
  day: z.number().int().min(1).max(7),
  type: z.enum(['workout', 'rest', 'active_recovery']),
  title: z.string().min(1).max(80),
  /** Интенсивность для оценки калорий. */
  intensity: z.enum(['light', 'moderate', 'vigorous']).optional(),
  estimatedMinutes: z.number().int().min(0).max(240).optional(),
  notes: z.string().max(1000).optional(),
}

/** День, как его присылает ИИ: блоки или ссылки на шаблоны. */
export const DayInputSchema = z.object({
  ...dayFields,
  blocks: z.array(z.union([BlockRefSchema, BlockSchema])).default([]),
})

/** День после разворачивания ссылок — с ним работает приложение. */
export const DaySchema = z.object({ ...dayFields, blocks: z.array(BlockSchema).default([]) })

const weekFields = {
  week: z.number().int().min(1),
  focus: z.string().max(200),
  deload: z.boolean().default(false),
}
const SEVEN_DAYS = 'В каждой неделе должно быть ровно 7 дней (включая дни отдыха)'

export const WeekInputSchema = z.object({ ...weekFields, days: z.array(DayInputSchema).length(7, SEVEN_DAYS) })
export const WeekSchema = z.object({ ...weekFields, days: z.array(DaySchema).length(7, SEVEN_DAYS) })

export const ExerciseDefSchema = z.object({
  /** db — упражнение из встроенной базы (ключ = id в базе); custom — описано ИИ. */
  source: z.enum(['db', 'custom']),
  nameRu: z.string().min(1).max(100),
  /** Пошаговая техника на русском. */
  howTo: z.array(z.string().min(1)).min(1).max(12),
  /** Частые ошибки. */
  mistakes: z.array(z.string()).max(8).default([]),
  primaryMuscles: z.array(z.string()).default([]),
  equipment: z.string().optional(),
  /** Только для custom: простая схематичная SVG-иллюстрация. */
  svg: z.string().max(20000).optional(),
  /** Более лёгкий вариант (ключ из plan.exercises или id из базы). */
  easier: z.string().optional(),
  /** Более тяжёлый вариант. */
  harder: z.string().optional(),
})

const metaSchema = z.object({
  title: z.string().min(1).max(120),
  goalSummary: z.string().max(1000),
  /** Как план прогрессирует по неделям. */
  progression: z.string().max(1500),
  /** Общие правила: разогрев, что делать при боли, питьё… */
  guidelines: z.array(z.string()).max(15).default([]),
  /** Предупреждения с учётом ограничений пользователя. */
  safety: z.array(z.string()).max(15).default([]),
  /** Что ИИ хочет увидеть в статистике через месяц. */
  checkpoints: z.array(z.string()).max(10).default([]),
})

/** План в том виде, в каком его присылает ИИ. */
export const PlanInputSchema = z.object({
  format: z.literal(PLAN_FORMAT),
  version: z.literal(PLAN_VERSION),
  meta: metaSchema,
  exercises: z.record(z.string(), ExerciseDefSchema),
  /** Повторяющиеся блоки (разминка, заминка). В днях на них ссылаются через {"ref": "<ключ>"}. */
  blockTemplates: z.record(z.string(), BlockSchema).default({}),
  weeks: z.array(WeekInputSchema).min(1).max(8),
})

/** План после проверки и разворачивания шаблонов — так он хранится в приложении. */
export const PlanSchema = z.object({
  format: z.literal(PLAN_FORMAT),
  version: z.literal(PLAN_VERSION),
  meta: metaSchema,
  exercises: z.record(z.string(), ExerciseDefSchema),
  weeks: z.array(WeekSchema).min(1).max(8),
})

export type Target = z.infer<typeof TargetSchema>
export type PlanItem = z.infer<typeof PlanItemSchema>
export type Block = z.infer<typeof BlockSchema>
export type Day = z.infer<typeof DaySchema>
export type Week = z.infer<typeof WeekSchema>
export type ExerciseDef = z.infer<typeof ExerciseDefSchema>
export type Plan = z.infer<typeof PlanSchema>
export type PlanInput = z.input<typeof PlanInputSchema>
