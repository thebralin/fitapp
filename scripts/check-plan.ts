// Проверка ответа ИИ без интерфейса: npm run check-plan -- ответ.txt
import { readFileSync } from 'node:fs'
import { parsePlan } from '../src/domain/parse-plan'

const file = process.argv[2]
if (!file) {
  console.error('Использование: npm run check-plan -- <файл с ответом ИИ>')
  process.exit(2)
}
const db: { id: string }[] = JSON.parse(readFileSync('public/exercise-db/exercises.json', 'utf8'))
const r = parsePlan(readFileSync(file, 'utf8'), { dbIds: new Set(db.map((x) => x.id)) })
for (const w of r.warnings) console.log(`⚠️  ${w.path}: ${w.message}`)
if (!r.ok) {
  for (const e of r.errors) console.log(`❌ ${e.path}: ${e.message}`)
  process.exit(1)
}
const p = r.plan
const workouts = p.weeks.flatMap((w) => w.days).filter((d) => d.type === 'workout').length
console.log(`✅ «${p.meta.title}»: ${p.weeks.length} нед., ${workouts} тренировок, ${Object.keys(p.exercises).length} упражнений`)
for (const w of p.weeks) {
  console.log(`\nНеделя ${w.week}${w.deload ? ' (разгрузка)' : ''}: ${w.focus}`)
  for (const d of w.days) console.log(`  ${d.day}. ${d.title}${d.estimatedMinutes ? ` — ${d.estimatedMinutes} мин` : ''}`)
}
