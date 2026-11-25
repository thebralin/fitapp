<script setup lang="ts">
import { computed, nextTick, onMounted, ref, shallowRef } from 'vue'
import { useRouter } from 'vue-router'
import Icon from '../components/Icon.vue'
import IconBlob from '../components/IconBlob.vue'
import { haptic, toast } from '../composables/feedback'
import { activatePlan, getActivePlan, getProfile } from '../db'
import { enrichPlan } from '../domain/enrich-plan'
import { loadExerciseDb, type DbExercise } from '../domain/exercise-db'
import { parsePlan, type ParseResult } from '../domain/parse-plan'
import { buildInitialPrompt } from '../domain/prompt'
import type { Profile } from '../domain/profile'
import { addDays, isoDate, parseIsoDate, shortDate } from '../domain/schedule'

const router = useRouter()
// После мастера профиля возвращаться некуда — кнопку «назад» не показываем.
const canBack = !!(window.history.state as { back?: string } | null)?.back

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
    haptic(12)
    toast('Запрос скопирован — вставь его в чат с Claude', { icon: 'copy' })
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
  if (result.value.ok) {
    haptic([20, 50, 20])
    toast('План принят!', { icon: 'party', tone: 'success' })
  } else {
    haptic([40, 60, 40])
  }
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
  if (fixCopied.value) toast('Скопировано — отправь Claude', { icon: 'copy' })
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
  toast('Поехали! План активен', { icon: 'rocket', tone: 'success' })
  router.replace({ name: 'today' })
}

const kb = computed(() => Math.round(new Blob([prompt.value]).size / 1024))
</script>

<template>
  <main class="screen">
    <header class="page-head rise">
      <button v-if="canBack" type="button" class="icon-btn back" aria-label="Назад" @click="router.back()"><Icon name="back" /></button>
      <p class="eyebrow">Новый план</p>
      <h1>План от Claude <Icon name="sparkle" :size="30" class="h-ico" /></h1>
      <p class="muted">Claude составит план на 4 недели по твоему профилю. Приложение проверит ответ, прежде чем его принять.</p>
    </header>

    <p v-if="hasPlan" class="notice warn small rise"><Icon name="map" :size="20" class="rest-ico" /><span>Текущий план останется в истории, а новый станет активным.</span></p>
    <p v-if="loadError" class="notice error rise" role="alert">{{ loadError }}. Проверь интернет и обнови страницу.</p>

    <ol class="flow">
      <li class="card step rise" :class="{ done: copied }">
        <div class="step-head">
          <span class="badge num"><Icon v-if="copied" name="check" :size="18" :stroke="3" /><template v-else>1</template></span>
          <h2>Скопируй запрос</h2>
        </div>
        <p class="small muted">
          В нём твой профиль, правила составления плана и список упражнений с фото
          <template v-if="prompt">(≈ {{ kb }} КБ текста)</template>.
        </p>
        <div class="grid-2">
          <button type="button" class="btn" :class="copied ? 'soft' : 'primary'" :disabled="!prompt" @click="copyPrompt">
            <Icon :name="copied ? 'check' : 'copy'" :size="20" />
            {{ copied ? 'Скопировано' : 'Скопировать' }}
          </button>
          <a class="btn" :class="copied ? 'primary' : ''" href="https://claude.ai/new" target="_blank" rel="noopener"><Icon name="chat" :size="20" /> Открыть чат</a>
        </div>
        <button type="button" class="btn ghost self-start" @click="showPrompt = !showPrompt">
          {{ showPrompt ? 'Скрыть текст запроса' : 'Показать текст запроса' }}
        </button>
        <textarea v-if="showPrompt" class="input prompt" readonly :value="prompt" @focus="($event.target as HTMLTextAreaElement).select()" />
      </li>

      <li class="card step rise" :class="{ done: result?.ok }">
        <div class="step-head">
          <span class="badge num"><Icon v-if="result?.ok" name="check" :size="18" :stroke="3" /><template v-else>2</template></span>
          <h2>Вставь ответ</h2>
        </div>
        <p class="small muted">Скопируй ответ Claude целиком — можно вместе с текстом вокруг, приложение найдёт план само.</p>
        <button type="button" class="btn soft" @click="pasteAnswer"><Icon name="paste" :size="20" /> Вставить из буфера</button>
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
          <p class="small muted">Ничего страшного — отправь Claude сообщение с ошибками, он исправит план.</p>
          <button type="button" class="btn" @click="copyFix">
            <Icon :name="fixCopied ? 'check' : 'copy'" :size="20" />
            {{ fixCopied ? 'Скопировано' : 'Скопировать сообщение для Claude' }}
          </button>
        </template>
      </li>

      <li v-if="summary && result?.ok" id="check-result" class="card step final rise">
        <div class="ready">
          <IconBlob icon="party" tone="gold" :size="72" sparkles />
          <div>
            <p class="eyebrow">План готов</p>
            <h2>{{ summary.title }}</h2>
          </div>
        </div>
        <div class="facts">
          <div><span class="num">{{ summary.weeks }}</span><span class="tiny muted">недели</span></div>
          <div><span class="num">{{ summary.workouts }}</span><span class="tiny muted">тренировок</span></div>
          <div><span class="num">{{ summary.exercises }}</span><span class="tiny muted">упражнений</span></div>
        </div>
        <ul v-if="result.warnings.length" class="issues small muted">
          <li v-for="(w, i) in result.warnings" :key="i">{{ w.message }}</li>
        </ul>
        <h3>Когда начинаем?</h3>
        <div class="chips">
          <button type="button" class="chip" :aria-pressed="startChoice === 'today'" @click="startChoice = 'today'">Сегодня</button>
          <button v-if="nextMonday !== today" type="button" class="chip" :aria-pressed="startChoice === 'monday'" @click="startChoice = 'monday'">
            С понедельника, {{ shortDate(nextMonday).split(', ')[1] }}
          </button>
          <button type="button" class="chip" :aria-pressed="startChoice === 'custom'" @click="startChoice = 'custom'">Другая дата</button>
        </div>
        <input v-if="startChoice === 'custom'" v-model="customDate" type="date" class="input" :min="today" />
        <p class="small muted">День 1 плана — {{ shortDate(startDate) }}.</p>
        <button type="button" class="btn primary big block" :disabled="saving" @click="start"><Icon name="play" /> Начать план</button>
      </li>
    </ol>
  </main>
</template>

<style scoped>
.h-ico {
  color: var(--accent);
  vertical-align: -3px;
}
.rest-ico {
  color: var(--rest);
}
.back {
  margin-bottom: 8px;
}
.flow {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.step {
  display: flex;
  flex-direction: column;
  gap: 12px;
  transition: box-shadow 0.3s;
}
.step-head {
  display: flex;
  align-items: center;
  gap: 12px;
}
.badge {
  display: grid;
  place-items: center;
  width: 34px;
  height: 34px;
  flex: none;
  border-radius: 50%;
  background: var(--accent-soft);
  color: var(--accent-ink);
  font-size: 19px;
  font-weight: 700;
  transition:
    background-color 0.3s,
    color 0.3s;
}
.step.done .badge {
  background: linear-gradient(135deg, var(--accent), var(--accent-2));
  color: var(--on-accent);
  animation: pop 0.45s var(--ease-spring);
}
.final {
  background:
    radial-gradient(120% 100% at 100% 0%, color-mix(in srgb, var(--accent) 16%, transparent), transparent 60%),
    var(--surface);
  box-shadow: var(--shadow);
}
.ready {
  display: flex;
  align-items: center;
  gap: 14px;
}
.facts {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 8px;
}
.facts div {
  display: flex;
  flex-direction: column;
  padding: 10px 12px;
  border-radius: var(--r);
  background: var(--surface-2);
}
.facts .num {
  font-size: 28px;
  font-weight: 700;
  line-height: 1.1;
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
