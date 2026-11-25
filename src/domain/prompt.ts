import { buildCatalog, type DbExercise } from './exercise-db'
import { ageFromBirthYear, EQUIPMENT_OPTIONS, EXPERIENCE_OPTIONS, type Profile } from './profile'
import { PLAN_FORMAT, PLAN_VERSION, type PlanInput } from './plan-schema'

/** Маленький, но валидный пример — показывает ИИ точную форму ответа. Проверяется тестом. */
export const PLAN_EXAMPLE: PlanInput = {
  format: PLAN_FORMAT,
  version: PLAN_VERSION,
  meta: {
    title: 'Домашняя база: 4 недели',
    goalSummary: 'Кратко: что и зачем делаем в этом месяце.',
    progression: 'Как растёт нагрузка от недели к неделе.',
    guidelines: ['Общее правило'],
    safety: ['Предупреждение с учётом ограничений'],
    checkpoints: ['Что сравнить через месяц'],
  },
  exercises: {
    Bodyweight_Squat: {
      source: 'db',
      nameRu: 'Приседания с собственным весом',
      howTo: ['Шаг техники 1', 'Шаг техники 2'],
      mistakes: ['Частая ошибка'],
      primaryMuscles: ['quadriceps', 'glutes'],
      equipment: 'body only',
      easier: 'box_squat_chair',
    },
    box_squat_chair: {
      source: 'custom',
      nameRu: 'Присед на стул',
      howTo: ['Шаг техники'],
      mistakes: [],
      primaryMuscles: ['quadriceps', 'glutes'],
      equipment: 'bench',
      svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200">…</svg>',
    },
  },
  blockTemplates: {
    warmup_std: {
      kind: 'warmup',
      mode: 'straight',
      restAfterSec: 30,
      items: [{ exercise: 'Bodyweight_Squat', sets: 1, target: { type: 'reps', min: 10, max: 10 }, perSide: false, restSec: 0 }],
    },
  },
  weeks: [
    {
      week: 1,
      focus: 'Адаптация и тест исходного уровня',
      deload: false,
      days: [
        {
          day: 1,
          type: 'workout',
          title: 'Всё тело A',
          intensity: 'moderate',
          estimatedMinutes: 35,
          notes: 'Необязательная заметка',
          blocks: [
            { ref: 'warmup_std' },
            {
              kind: 'main',
              mode: 'straight',
              restAfterSec: 90,
              items: [
                {
                  exercise: 'Bodyweight_Squat',
                  sets: 3,
                  target: { type: 'reps', min: 12, max: 15 },
                  perSide: false,
                  restSec: 60,
                  load: 'без веса',
                  tempo: '3-1-1-0',
                  rpe: 7,
                  note: 'Подсказка на этот день',
                },
              ],
            },
            {
              kind: 'main',
              mode: 'circuit',
              rounds: 3,
              restBetweenRoundsSec: 90,
              restAfterSec: 60,
              items: [{ exercise: 'box_squat_chair', sets: 1, target: { type: 'time', seconds: 40 }, perSide: false, restSec: 20 }],
            },
          ],
        },
        { day: 2, type: 'rest', title: 'Отдых', blocks: [] },
        { day: 3, type: 'active_recovery', title: 'Прогулка 30 минут', intensity: 'light', blocks: [] },
        { day: 4, type: 'rest', title: 'Отдых', blocks: [] },
        { day: 5, type: 'rest', title: 'Отдых', blocks: [] },
        { day: 6, type: 'rest', title: 'Отдых', blocks: [] },
        { day: 7, type: 'rest', title: 'Отдых', blocks: [] },
      ],
    },
  ],
}

function fmt(n: number, digits = 0): string {
  return n.toFixed(digits).replace('.', ',')
}

/** Базовый обмен по Миффлину — Сан Жеору, ккал/сутки. */
export function bmrMifflin(p: Pick<Profile, 'sex' | 'weightKg' | 'heightCm' | 'birthYear'>, now = new Date()): number {
  const age = ageFromBirthYear(p.birthYear, now)
  return 10 * p.weightKg + 6.25 * p.heightCm - 5 * age + (p.sex === 'male' ? 5 : -161)
}

export function profileSection(p: Profile, now = new Date()): string {
  const age = ageFromBirthYear(p.birthYear, now)
  const bmi = p.weightKg / (p.heightCm / 100) ** 2
  const eq = p.equipment.map((k) => EQUIPMENT_OPTIONS[k as keyof typeof EQUIPMENT_OPTIONS] ?? k)
  const lines = [
    `- Имя: ${p.name}`,
    `- Пол: ${p.sex === 'male' ? 'мужской' : 'женский'}, возраст: ${age}`,
    `- Рост: ${p.heightCm} см, вес: ${fmt(p.weightKg, 1)} кг (ИМТ ≈ ${fmt(bmi, 1)})`,
    p.bodyFatPct !== undefined ? `- Процент жира (самостоятельная оценка): ≈ ${fmt(p.bodyFatPct, 1)}%` : '- Процент жира: не измерялся',
    `- Цель своими словами: «${p.goal}»`,
    p.targetWeightKg !== undefined ? `- Желаемый вес: ${fmt(p.targetWeightKg, 1)} кг` : null,
    `- Опыт: ${EXPERIENCE_OPTIONS[p.experience]}`,
    `- Готов тренироваться: ${p.daysPerWeek} раз(а) в неделю, до ${p.sessionMinutes} минут за тренировку`,
    `- Инвентарь: ${eq.join(', ')}`,
    `- Ограничения, травмы, пожелания: ${p.limitations.trim() || 'не указаны'}`,
    `- Базовый обмен (Миффлин — Сан Жеор): ≈ ${Math.round(bmrMifflin(p, now))} ккал/сутки`,
  ]
  return lines.filter(Boolean).join('\n')
}

export function buildInitialPrompt(profile: Profile, db: DbExercise[], now = new Date()): string {
  const catalog = buildCatalog(db, profile)
  const noBar = !profile.equipment.includes('pull-up bar')
  const noBench = !profile.equipment.includes('bench')

  return `Ты — опытный тренер по силовой и функциональной подготовке. Составь мне тренировочный план на 4 недели. Это первый, тестовый месяц: по моим результатам и дневнику ты потом будешь его корректировать.

## Обо мне
${profileSection(profile, now)}

## Требования к плану
1. Ровно 4 недели, в каждой ровно 7 дней (day 1–7), дни отдыха указывай явно (type "rest" или "active_recovery").
2. Тренировочных дней в неделе — не больше ${profile.daysPerWeek}; между тяжёлыми тренировками на одни и те же мышцы — минимум 48 часов.
3. Каждая тренировка укладывается примерно в ${profile.sessionMinutes} минут вместе с разминкой и заминкой. Указывай estimatedMinutes.
4. В каждой тренировке обязательны блоки warmup (5–10 мин), main и cooldown (растяжка/дыхание).
5. Первая тренировка первой недели включает короткий тест исходного уровня (например, максимум повторений или время удержания) — перечисли эти тесты в meta.checkpoints, чтобы повторить их в конце месяца.
6. Прогрессия по неделям (повторения, подходы, темп, время под нагрузкой или более сложный вариант). Если уместно — 4-я неделя облегчённая (deload: true). Опиши логику в meta.progression.
7. Строго учитывай мои ограничения. Если упражнение может быть рискованным при них — не ставь его или дай безопасную замену, и напиши об этом в meta.safety.
8. Используй только доступный инвентарь.${noBar ? ' Турника нет — никаких подтягиваний и висов.' : ''}${noBench ? ' Скамьи нет — упражнения с опорой делай на полу или у стены (стул можно, только если это безопасно, и напиши это в заметке).' : ''}
9. Повторяющиеся блоки (разминку, заминку) опиши один раз в blockTemplates и в днях ставь ссылку {"ref": "ключ"}. Блоки, которые меняются от недели к неделе, пиши прямо в дне.
10. Отдых указывай в секундах: restSec — между подходами, restAfterSec — перед следующим блоком, restBetweenRoundsSec — между кругами в круговой.
11. rpe — целевая тяжесть подхода (1–10), для новичков обычно 6–8.
12. Для каждого упражнения по возможности укажи easier и harder — варианты полегче/посложнее, чтобы я мог заменить на месте.

## Упражнения
- Бери упражнения из каталога ниже. Ключ в объекте exercises — это id из каталога символ в символ, source: "db". Фото для них уже есть в приложении.
- Название (nameRu), технику (howTo) и частые ошибки (mistakes) пиши по-русски, коротко и по делу.
- Если нужного упражнения в каталоге нет, опиши своё: ключ в snake_case латиницей, source: "custom". Для custom добавь простую схематичную SVG-иллюстрацию в поле svg: viewBox="0 0 200 200", человечек из линий и кругов (stroke="currentColor", fill="none"), стрелка направления движения. Без <script>, без внешних ссылок и картинок, без текста.
- В exercises описывай только те упражнения, что используешь в плане (или указываешь в easier/harder).

Каталог (id | инвентарь | категория | основные мышцы | уровень):
${catalog}

## Формат ответа
Ответь ОДНИМ блоком \`\`\`json без комментариев внутри и без текста до или после. Структура — строго как в примере (в примере одна неделя и сокращённые данные; в твоём ответе должно быть 4 полных недели):

\`\`\`json
${JSON.stringify(PLAN_EXAMPLE, null, 2)}
\`\`\`

Поля: target — либо {"type":"reps","min":N,"max":M} (для фиксированного числа min = max), либо {"type":"time","seconds":N}. perSide: true — если на каждую сторону. mode "circuit" — круговая: у упражнений sets = 1, число кругов в rounds. intensity — "light" | "moderate" | "vigorous" (нужна для расчёта калорий). format и version не меняй.`
}
