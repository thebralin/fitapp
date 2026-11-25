// Перед сборкой приложения: фото упражнений вшиваются в exe, без них картинок не будет.
// Если папки нет — скачиваем (scripts/fetch-exercise-db.sh, нужен git).
import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'

if (!existsSync('public/exercise-db/img')) {
  console.log('Нет фото упражнений — скачиваю free-exercise-db...')
  const r = spawnSync('sh', ['scripts/fetch-exercise-db.sh'], { stdio: 'inherit' })
  if (r.status !== 0) {
    console.error('Не удалось скачать базу. Запусти вручную: npm run fetch-db')
    process.exit(1)
  }
}
