<script setup lang="ts">
import { computed, nextTick, onMounted, ref, shallowRef } from 'vue'
import { useRouter } from 'vue-router'
import Icon from '../components/Icon.vue'
import { activatePlan, getActivePlan, getProfile } from '../db'
import { enrichPlan } from '../domain/enrich-plan'
import { loadExerciseDb, type DbExercise } from '../domain/exercise-db'
import { parsePlan, type ParseResult } from '../domain/parse-plan'
import { buildInitialPrompt } from '../domain/prompt'
import type { Profile } from '../domain/profile'
import { addDays, isoDate, parseIsoDate, shortDate } from '../domain/schedule'

const router = useRouter()

const db = shallowRef<DbExercise[]>([])
const profile = shallowRef<Profile>()
const prompt = ref('')
const loadError = ref('')
const hasPlan = ref(false)
const copied = ref(false)
const showPrompt = ref(false)

const answer = ref('')
const result = shallowRef<ParseResult>()
const fixCopied = ref(false)

const today = isoDate()
const nextMonday = (() => {
  const d = parseIsoDate(today).getDay() // 0 — вс
  return addDays(today, d === 1 ? 7 : (8 - d) % 7)
})()
const startChoice = ref<'today' | 'monday' | 'custom'>('today')
const customDate = ref(addDays(today, 1))
const startDate = computed(() => (startChoice.value === 'today' ? today : startChoice.value === 'monday' ? nextMonday : customDate.value))

onMounted(async () => {
  try {
    const [p, data, active] = await Promise.all([getProfile(), loadExerciseDb(), getActivePlan()])
    if (!p) return router.replace({ name: 'welcome' })
    profile.value = p
    db.value = data
    hasPlan.value = !!active
    // Собираем заранее: Safari разрешает запись в буфер только сразу после нажатия.
    prompt.value = buildInitialPrompt(p, data)
  } catch (e) {
    loadError.value = (e as Error).message
  }
})

async function copy(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}

async function copyPrompt() {
  if (await copy(prompt.value)) {
    copied.value = true
  } else {
    // Нет доступа к буферу — показываем текст, чтобы выделить вручную.
    showPrompt.value = true
  }
}

async function pasteAnswer() {
  try {
    answer.value = await navigator.clipboard.readText()
    check()
  } catch {
    document.getElementById('answer')?.focus()
  }
}

function check() {
  if (!answer.value.trim()) return
  result.value = parsePlan(answer.value, {
    dbIds: new Set(db.value.map((x) => x.id)),
    daysPerWeek: profile.value?.daysPerWeek,
  })
  nextTick(() => document.getElementById('check-result')?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
}

const fixMessage = computed(() => {
  const r = result.value
  if (!r || r.ok) return ''
  const list = r.errors
    .slice(0, 30)
    .map((e) => `- ${e.path || 'весь ответ'}: ${e.message}`)
    .join('\n')
  return `Приложение не приняло план. Исправь эти ошибки и пришли план целиком заново, одним блоком json:\n${list}`
})

async function copyFix() {
  fixCopied.value = await copy(fixMessage.value)
}

const summary = computed(() => {
  const r = result.value
  if (!r?.ok) return null
  const days = r.plan.weeks.flatMap((w) => w.days)
  return {
    title: r.plan.meta.title,
    weeks: r.plan.weeks.length,
    workouts: days.filter((d) => d.type === 'workout').length,
    exercises: Object.keys(r.plan.exercises).length,
  }
})

const saving = ref(false)
async function start() {
  const r = result.value
  if (!r?.ok) return
  saving.value = true
  const { plan, images } = enrichPlan(r.plan, db.value)
  await activatePlan(plan, images, startDate.value)
  router.replace({ name: 'today' })
}

const kb = computed(() => Math.round(new Blob([prompt.value]).size / 1024))
</script>

<template>
  <main class="screen">
    <header class="stack">
      <h1>Новый план</h1>
      <p class="muted">Claude составит план на 4 недели по твоему профилю. Приложение проверит ответ, прежде чем его принять.</p>
      <p v-if="hasPlan" class="notice warn small">Текущий план останется в истории, а новый станет активным.</p>
    </header>

    <p v-if="loadError" class="notice error" role="alert">{{ loadError }}. Проверь интернет и обнови страницу.</p>

    <ol class="flow">
      <li class="stack">
        <h2>Скопируй запрос</h2>
        <p class="small muted">
          В нём твой профиль, правила составления плана и список упражнений, для которых в приложении есть фото
          <template v-if="prompt">(≈ {{ kb }} КБ текста)</template>.
        </p>
        <div class="grid-2">
          <button type="button" class="btn primary" :disabled="!prompt" @click="copyPrompt">
            <Icon :name="copied ? 'check' : 'copy'" :size="20" />
            {{ copied ? 'Скопировано' : 'Скопировать' }}
          </button>
          <a class="btn" href="https://claude.ai/new" target="_blank" rel="noopener">Открыть чат</a>
        </div>
        <button type="button" class="btn ghost self-start" @click="showPrompt = !showPrompt">
          {{ showPrompt ? 'Скрыть текст запроса' : 'Показать текст запроса' }}
        </button>
        <textarea v-if="showPrompt" class="input prompt" readonly :value="prompt" @focus="($event.target as HTMLTextAreaElement).select()" />
      </li>

      <li class="stack">
        <h2>Вставь ответ</h2>
        <p class="small muted">Скопируй ответ Claude целиком — можно вместе с текстом вокруг, приложение найдёт план само.</p>
        <button type="button" class="btn" @click="pasteAnswer"><Icon name="paste" :size="20" /> Вставить из буфера</button>
        <textarea id="answer" v-model="answer" class="input answer" placeholder="…или вставь сюда вручную" @blur="check" />
        <button type="button" class="btn primary" :disabled="!answer.trim()" @click="check">Проверить</button>

        <template v-if="result && !result.ok">
          <div id="check-result" class="notice error stack" role="alert">
            <p><b>План не принят.</b> Найдено ошибок: {{ result.errors.length }}.</p>
            <ul class="issues">
              <li v-for="(e, i) in result.errors.slice(0, 8)" :key="i">
                <code v-if="e.path">{{ e.path }}</code> {{ e.message }}
              </li>
            </ul>
            <p v-if="result.errors.length > 8">…и ещё {{ result.errors.length - 8 }}.</p>
          </div>
          <p class="small muted">Отправь Claude сообщение с ошибками — он исправит план.</p>
          <button type="button" class="btn" @click="copyFix">
            <Icon :name="fixCopied ? 'check' : 'copy'" :size="20" />
            {{ fixCopied ? 'Скопировано' : 'Скопировать сообщение для Claude' }}
          </button>
        </template>
      </li>

      <li v-if="summary && result?.ok" id="check-result" class="stack">
        <h2>Выбери день старта</h2>
        <div class="panel stack">
          <h3>{{ summary.title }}</h3>
          <p class="small muted">
            {{ summary.weeks }} нед., {{ summary.workouts }} тренировок, {{ summary.exercises }} упражнений
          </p>
          <ul v-if="result.warnings.length" class="issues small">
            <li v-for="(w, i) in result.warnings" :key="i">{{ w.message }}</li>
          </ul>
        </div>
        <div class="chips">
          <button type="button" class="chip" :aria-pressed="startChoice === 'today'" @click="startChoice = 'today'">Сегодня</button>
          <button v-if="nextMonday !== today" type="button" class="chip" :aria-pressed="startChoice === 'monday'" @click="startChoice = 'monday'">
            С понедельника, {{ shortDate(nextMonday).split(', ')[1] }}
          </button>
          <button type="button" class="chip" :aria-pressed="startChoice === 'custom'" @click="startChoice = 'custom'">Другая дата</button>
        </div>
        <input v-if="startChoice === 'custom'" v-model="customDate" type="date" class="input" :min="today" />
        <p class="small muted">День 1 плана — {{ shortDate(startDate) }}.</p>
        <button type="button" class="btn primary big block" :disabled="saving" @click="start">Начать план</button>
      </li>
    </ol>
  </main>
</template>

<style scoped>
.flow {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 32px;
  counter-reset: f;
}
.flow > li {
  counter-increment: f;
  position: relative;
  padding-left: 40px;
}
.flow > li::before {
  content: counter(f);
  position: absolute;
  left: 0;
  top: -4px;
  font-family: var(--font-num);
  font-weight: 700;
  font-size: 30px;
  color: var(--accent);
}
.self-start {
  align-self: flex-start;
}
.prompt {
  min-height: 220px;
  font-size: 12px;
  font-family: ui-monospace, monospace;
}
.answer {
  min-height: 140px;
  font-size: 13px;
}
.issues {
  margin: 0;
  padding-left: 18px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.issues code {
  font-size: 12px;
  word-break: break-all;
}
</style>
