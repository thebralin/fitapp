import { readFileSync } from 'node:fs'
import { buildInitialPrompt } from '../src/domain/prompt'
import type { Profile } from '../src/domain/profile'
const db = JSON.parse(readFileSync('public/exercise-db/exercises.json', 'utf8'))
const profile: Profile = {
  name: 'Болат', sex: 'male', birthYear: 1996, heightCm: 178, weightKg: 84, goal: 'сбросить жир, чтобы проступил пресс, сохранить мышцы',
  targetWeightKg: 76, experience: 'beginner', daysPerWeek: 3, sessionMinutes: 45, equipment: ['body only', 'bench'],
  limitations: 'тренируюсь дома, соседи снизу — без прыжков; иногда ноет правое колено',
}
process.stdout.write(buildInitialPrompt(profile, db))
