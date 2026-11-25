<script setup lang="ts">
import { computed, onMounted, ref, shallowRef, watch } from 'vue'
import { useRouter } from 'vue-router'
import DayDetails from '../components/DayDetails.vue'
import ExerciseImage from '../components/ExerciseImage.vue'
import ExerciseSheet from '../components/ExerciseSheet.vue'
import Icon from '../components/Icon.vue'
import Stepper from '../components/Stepper.vue'
import { done as doneSound, soundOn, tick, unlockAudio } from '../composables/sound'
import { useNow } from '../composables/useNow'
import { exerciseView } from '../composables/usePlan'
import { useWakeLock } from '../composables/useWakeLock'
import { db, getActivePlan, getProfile, type PlanRow, type SessionRow, type SetEntry } from '../db'
import { workoutKcal } from '../domain/calories'
import type { Day } from '../domain/plan-schema'
import { getDay, isoDate, positionKey, shortDate } from '../domain/schedule'
import { defaultReps, itemKey, sessionDuration, summarize } from '../domain/session'
import { clock, estimateMinutes, flattenDay, targetLabel, type WorkStep } from '../domain/workout-flow'

const props = defineProps<{ week: number; day: number }>()
const router = useRouter()
const now = useNow(200)
useWakeLock()

type Phase = 'loading' | 'missing' | 'conflict' | 'intro' | 'run' | 'finish'
const phase = ref<Phase>('loading')
const row = shallowRef<PlanRow>()
const day = shallowRef<Day>()
const weightKg = ref(70)
const session = ref<SessionRow>()
const conflict = shallowRef<SessionRow>()

const steps = computed(() => (day.value ? flattenDay(day.value) : []))
const pos = computed(() => positionKey({ week: props.week, day: props.day }))

onMounted(async () => {
  const [p, profile] = await Promise.all([getActivePlan(), getProfile()])
  row.value = p
  weightKg.value = profile?.weightKg ?? 70
  day.value = p ? getDay(p.plan, { week: props.week, day: props.day }) : undefined
  if (!p || !day.value || day.value.type !== 'workout') {
    phase.value = 'missing'
    return
  }
  const open = await db.sessions.where('status').equals('in_progress').toArray()
  const mine = open.find((s) => s.planId === p.id && s.pos === pos.value)
  const other = open.find((s) => s !== mine)
  if (mine) session.value = mine
  if (other && !mine) {
    conflict.value = other
    phase.value = 'conflict'
    return
  }
  phase.value = 'intro'
})

// ---------- Сохранение ----------

async function persist() {
  if (!session.value) return
  const plain: SessionRow = JSON.parse(JSON.stringify(session.value))
  const id = await db.sessions.put(plain)
  session.value.id = id as number
}

async function begin() {
  unlockAudio()
  if (!session.value) {
    session.value = {
      planId: row.value!.id!,
      week: props.week,
      day: props.day,
      pos: pos.value,
      date: isoDate(),
      status: 'in_progress',
      startedAt: Date.now(),
      stepIndex: 0,
      swaps: {},
      entries: [],
      durationSec: 0,
      kcal: 0,
      intensity: day.value?.intensity,
      weightKg: weightKg.value,
    }
    await persist()
  }
  phase.value = session.value.stepIndex >= steps.value.length ? 'finish' : 'run'
  enterStep()
}

async function abandonOther() {
  if (!conflict.value) return
  await db.sessions.update(conflict.value.id!, { status: 'abandoned' })
  conflict.value = undefined
  phase.value = 'intro'
}

// ---------- Текущий шаг ----------

const index = computed(() => session.value?.stepIndex ?? 0)
const step = computed(() => steps.value[index.value])
const work = computed(() => (step.value?.kind === 'work' ? step.value : undefined))

function exerciseKeyFor(s: WorkStep): string {
  return session.value?.swaps[itemKey(s)] ?? s.exercise
}
const currentEx = computed(() => (work.value && row.value ? exerciseView(row.value, exerciseKeyFor(work.value)) : undefined))

const nextWork = computed(() => {
  for (let i = index.value + 1; i < steps.value.length; i++) {
    const s = steps.value[i]
    if (s.kind === 'work') return s
  }
  return undefined
})
const nextEx = computed(() => (nextWork.value && row.value ? exerciseView(row.value, exerciseKeyFor(nextWork.value)) : undefined))

const workTotal = computed(() => steps.value.filter((s) => s.kind === 'work').length)
const workDone = computed(() => steps.value.slice(0, index.value).filter((s) => s.kind === 'work').length)

// Поля ввода для подхода
const reps = ref(0)
const rpe = ref<number>()
const pain = ref(false)

// Таймер упражнения на время
const timerEndsAt = ref<number>()
const timerLeftMs = ref<number>() // на паузе
const timeResult = ref<number>() // секунды, когда таймер закончен/остановлен

function enterStep() {
  const s = step.value
  rpe.value = undefined
  pain.value = false
  timerEndsAt.value = undefined
  timerLeftMs.value = undefined
  timeResult.value = undefined
  if (!s || !session.value) return
  if (s.kind === 'rest') {
    if (!session.value.restEndsAt) {
      session.value.restEndsAt = Date.now() + s.seconds * 1000
      persist()
    }
  } else {
    // Если этот подход уже делал в этой тренировке — предложим то же число.
    const prev = [...session.value.entries].reverse().find((e) => e.exercise === exerciseKeyFor(s) && e.reps !== undefined)
    reps.value = prev?.reps ?? defaultReps(s)
  }
}

async function advance() {
  if (!session.value) return
  session.value.stepIndex++
  session.value.restEndsAt = undefined
  if (session.value.stepIndex >= steps.value.length) {
    phase.value = 'finish'
    await persist()
    return
  }
  enterStep()
  await persist()
}

function record(extra: Partial<SetEntry>) {
  const s = work.value!
  session.value!.entries.push({
    stepId: s.id,
    exercise: exerciseKeyFor(s),
    blockKind: s.blockKind,
    set: s.set,
    side: s.side,
    target: s.target,
    rpe: rpe.value,
    pain: pain.value || undefined,
    at: Date.now(),
    ...extra,
  })
}

function completeReps() {
  record({ reps: reps.value })
  advance()
}

function completeTime() {
  record({ seconds: timeResult.value ?? (work.value?.target.type === 'time' ? work.value.target.seconds : 0) })
  advance()
}

function skip() {
  if (step.value?.kind === 'rest') return advance()
  record({ skipped: true })
  advance()
}

// ---------- Отдых ----------

const restLeft = computed(() => (step.value?.kind === 'rest' && session.value?.restEndsAt ? Math.max(0, (session.value.restEndsAt - now.value) / 1000) : 0))
const restProgress = computed(() => (step.value?.kind === 'rest' ? 1 - restLeft.value / step.value.seconds : 0))

function addRest(sec: number) {
  if (!session.value?.restEndsAt) return
  session.value.restEndsAt = Math.max(Date.now(), session.value.restEndsAt + sec * 1000)
  persist()
}

// ---------- Таймер работы ----------

const timeLeft = computed(() => {
  if (work.value?.target.type !== 'time') return 0
  if (timerEndsAt.value) return Math.max(0, (timerEndsAt.value - now.value) / 1000)
  if (timerLeftMs.value !== undefined) return timerLeftMs.value / 1000
  return work.value.target.seconds
})
const timerRunning = computed(() => !!timerEndsAt.value)

function startTimer() {
  unlockAudio()
  const left = timerLeftMs.value ?? (work.value!.target.type === 'time' ? work.value!.target.seconds * 1000 : 0)
  timerEndsAt.value = Date.now() + left
  timerLeftMs.value = undefined
}
function pauseTimer() {
  if (!timerEndsAt.value) return
  timerLeftMs.value = Math.max(0, timerEndsAt.value - Date.now())
  timerEndsAt.value = undefined
}
function stopTimer() {
  const t = work.value?.target
  if (t?.type !== 'time') return
  pauseTimer()
  timeResult.value = Math.round(t.seconds - (timerLeftMs.value ?? 0) / 1000)
}

// Звуки и автопереходы по таймерам
let lastWhole = -1
watch([restLeft, timeLeft, step, now], ([rl, tl], [, , prevStep]) => {
  if (phase.value !== 'run') return
  if (step.value !== prevStep) {
    lastWhole = -1
    return
  }
  const active = step.value?.kind === 'rest' ? rl : timerRunning.value ? tl : -1
  if (active < 0) return
  const whole = Math.ceil(active)
  if (whole !== lastWhole) {
    if (whole > 0 && whole <= 3 && lastWhole !== -1) tick()
    lastWhole = whole
  }
  if (active <= 0) {
    lastWhole = -1
    doneSound()
    if (step.value?.kind === 'rest') {
      advance()
    } else if (work.value?.target.type === 'time') {
      timerEndsAt.value = undefined
      timeResult.value = work.value.target.seconds
      // Разминку и заминку не останавливаем на ввод — сразу дальше.
      if (work.value.blockKind !== 'main') completeTime()
    }
  }
})

// ---------- Замена упражнения ----------

const sheetOpen = ref(false)
const swapOpen = ref(false)
const swapOptions = computed(() => {
  if (!work.value || !row.value) return []
  const original = work.value.exercise
  const cur = row.value.plan.exercises[exerciseKeyFor(work.value)]
  const keys = new Set<string>()
  if (cur?.easier) keys.add(cur.easier)
  if (cur?.harder) keys.add(cur.harder)
  if (exerciseKeyFor(work.value) !== original) keys.add(original)
  return [...keys]
    .filter((k) => row.value!.plan.exercises[k])
    .map((k) => ({
      key: k,
      name: row.value!.plan.exercises[k].nameRu,
      tag: k === original ? 'как в плане' : k === cur?.easier ? 'полегче' : 'посложнее',
    }))
})
function swapTo(key: string) {
  const s = work.value!
  const k = itemKey(s)
  if (key === s.exercise) delete session.value!.swaps[k]
  else session.value!.swaps[k] = key
  swapOpen.value = false
  enterStep()
  persist()
}

// ---------- Завершение ----------

const finishedAt = ref<number>()
const feeling = ref<number>()
const note = ref('')
const summary = computed(() => (session.value ? summarize(steps.value, session.value.entries) : undefined))
const duration = computed(() => (session.value ? sessionDuration(session.value.startedAt, finishedAt.value ?? now.value) : 0))
const kcal = computed(() => workoutKcal(day.value?.intensity, weightKg.value, duration.value))

watch(phase, (p) => {
  if (p === 'finish' && !finishedAt.value) finishedAt.value = Date.now()
})

function finishEarly() {
  if (!confirm('Закончить тренировку сейчас? Сделанные подходы сохранятся.')) return
  phase.value = 'finish'
}

async function save() {
  const s = session.value!
  s.status = 'done'
  s.finishedAt = finishedAt.value ?? Date.now()
  s.durationSec = duration.value
  s.kcal = kcal.value
  s.feeling = feeling.value
  s.note = note.value.trim() || undefined
  s.restEndsAt = undefined
  await persist()
  router.replace({ name: 'today' })
}

async function discard() {
  if (!confirm('Удалить эту тренировку? Записанные подходы пропадут.')) return
  if (session.value?.id) await db.sessions.delete(session.value.id)
  router.replace({ name: 'today' })
}

function exit() {
  router.push({ name: 'today' })
}

const FEELINGS = [
  { v: 1, label: 'Очень тяжело' },
  { v: 2, label: 'Тяжело' },
  { v: 3, label: 'Нормально' },
  { v: 4, label: 'Хорошо' },
  { v: 5, label: 'Отлично' },
]

const blockLabel = (s: WorkStep) => (s.blockKind === 'warmup' ? 'Разминка' : s.blockKind === 'cooldown' ? 'Заминка' : s.circuit ? 'Круг' : 'Подход')
const sideLabel = (s: WorkStep) => (s.side === 'left' ? 'левая сторона' : s.side === 'right' ? 'правая сторона' : '')
const itemMeta = computed(() => {
  const it = work.value?.item
  if (!it) return ''
  return [it.load, it.tempo && `темп ${it.tempo}`, it.rpe && `тяжесть около ${it.rpe} из 10`].filter(Boolean).join(', ')
})
const minutes = computed(() => (day.value ? (day.value.estimatedMinutes ?? estimateMinutes(steps.value)) : 0))
</script>

<template>
  <div class="workout" :class="{ resting: phase === 'run' && step?.kind === 'rest' }">
    <!-- Загрузка / ошибки -->
    <main v-if="phase === 'missing'" class="screen no-tabbar">
      <h1>Тренировка не найдена</h1>
      <p class="muted">В текущем плане нет тренировки на этот день.</p>
      <RouterLink class="btn primary" to="/">На главную</RouterLink>
    </main>

    <main v-else-if="phase === 'conflict' && conflict && row" class="screen no-tabbar">
      <h1>Есть незаконченная тренировка</h1>
      <p class="muted">«{{ getDay(row.plan, conflict)?.title }}» от {{ shortDate(conflict.date) }}. Одновременно можно вести только одну.</p>
      <RouterLink class="btn primary big block" :to="{ name: 'workout', params: { week: conflict.week, day: conflict.day } }" replace>
        Продолжить её
      </RouterLink>
      <button type="button" class="btn danger block" @click="abandonOther">Бросить её и начать эту</button>
    </main>

    <!-- Перед стартом -->
    <main v-else-if="phase === 'intro' && day && row" class="screen no-tabbar">
      <div class="spread">
        <button type="button" class="btn ghost" aria-label="Назад" @click="exit"><Icon name="back" /></button>
      </div>
      <header class="stack">
        <h1 class="intro-title">{{ day.title }}</h1>
        <p class="muted">
          ≈ {{ minutes }} мин, {{ workTotal }} подходов.
          <template v-if="session">Сделано {{ workDone }} — продолжим с того же места.</template>
        </p>
      </header>
      <div class="sticky-cta">
        <button type="button" class="btn primary big block" @click="begin">{{ session ? 'Продолжить' : 'Начать' }}</button>
      </div>
      <DayDetails :row="row" :day="day" />
    </main>

    <!-- Тренировка -->
    <main v-else-if="phase === 'run' && step" class="run">
      <header class="topbar">
        <button type="button" class="icon-btn" aria-label="Выйти, прогресс сохранится" @click="exit"><Icon name="close" /></button>
        <div class="progress" role="progressbar" :aria-valuenow="workDone" :aria-valuemax="workTotal" aria-label="Пройдено подходов">
          <div class="bar" :style="{ width: `${(workDone / Math.max(1, workTotal)) * 100}%` }" />
        </div>
        <button type="button" class="icon-btn" :aria-label="soundOn ? 'Выключить звук' : 'Включить звук'" @click="soundOn = !soundOn">
          <Icon :name="soundOn ? 'sound' : 'mute'" />
        </button>
      </header>

      <!-- Отдых -->
      <section v-if="step.kind === 'rest'" class="pane rest-pane">
        <p class="label">Отдых</p>
        <div class="ring-wrap">
          <svg class="ring" viewBox="0 0 100 100" aria-hidden="true">
            <circle cx="50" cy="50" r="46" class="track" />
            <circle cx="50" cy="50" r="46" class="fill" :style="{ strokeDashoffset: `${289 * restProgress}` }" />
          </svg>
          <output class="big-clock num" aria-live="off">{{ clock(restLeft) }}</output>
        </div>
        <div class="grid-2">
          <button type="button" class="btn" @click="addRest(-15)">−15 с</button>
          <button type="button" class="btn" @click="addRest(15)">+15 с</button>
        </div>

        <div v-if="nextWork && nextEx" class="next">
          <ExerciseImage class="next-img" :ex="nextEx" />
          <div>
            <p class="small muted">Дальше</p>
            <p class="next-name">{{ nextEx.def.nameRu }}</p>
            <p class="small">
              {{ blockLabel(nextWork) }} {{ nextWork.set }} из {{ nextWork.totalSets }}, {{ targetLabel(nextWork.target, nextWork.item.perSide && !nextWork.side) }}
            </p>
          </div>
        </div>

        <div class="controls">
          <button type="button" class="btn primary big block" @click="skip">Пропустить отдых</button>
        </div>
      </section>

      <!-- Работа -->
      <section v-else-if="work && currentEx" class="pane">
        <button type="button" class="img-btn" aria-label="Техника выполнения" @click="sheetOpen = true">
          <ExerciseImage :ex="currentEx" animate />
          <span class="img-hint"><Icon name="info" :size="18" /> Техника</span>
        </button>

        <div class="ex-head">
          <p class="small muted">
            {{ blockLabel(work) }} {{ work.set }} из {{ work.totalSets }}<template v-if="work.side">, {{ sideLabel(work) }}</template>
          </p>
          <h1 class="ex-name">{{ currentEx.def.nameRu }}</h1>
          <p v-if="itemMeta" class="small muted">{{ itemMeta }}</p>
          <p v-if="work.item.note" class="small note">{{ work.item.note }}</p>
        </div>

        <!-- Повторения -->
        <template v-if="work.target.type === 'reps'">
          <p class="target">
            Цель: <b class="num">{{ targetLabel(work.target, work.item.perSide) }}</b>
          </p>
          <Stepper v-model="reps" :max="300" label="Сделано повторений" />
        </template>

        <!-- Время -->
        <template v-else>
          <output class="big-clock num work-clock" :class="{ running: timerRunning }">{{ clock(timeResult ?? timeLeft) }}</output>
          <Stepper v-if="timeResult !== undefined" v-model="timeResult" :max="3600" :step="5" label="Сделано секунд" unit="с" />
        </template>

        <div v-if="work.blockKind === 'main' && (work.target.type === 'reps' || timeResult !== undefined)" class="extras">
          <div class="rpe" role="group" aria-label="Насколько тяжело">
            <span class="small muted">Тяжесть</span>
            <button
              v-for="n in [6, 7, 8, 9, 10]"
              :key="n"
              type="button"
              class="chip rpe-chip"
              :aria-pressed="rpe === n"
              @click="rpe = rpe === n ? undefined : n"
            >
              {{ n }}
            </button>
          </div>
          <button type="button" class="chip pain" :aria-pressed="pain" @click="pain = !pain">Было больно</button>
        </div>

        <div class="controls">
          <template v-if="work.target.type === 'reps'">
            <button type="button" class="btn primary big block" @click="completeReps"><Icon name="check" /> Готово</button>
          </template>
          <template v-else-if="timeResult !== undefined">
            <button type="button" class="btn primary big block" @click="completeTime"><Icon name="check" /> Готово</button>
          </template>
          <template v-else-if="timerRunning">
            <div class="grid-2">
              <button type="button" class="btn big" @click="pauseTimer"><Icon name="pause" /> Пауза</button>
              <button type="button" class="btn big" @click="stopTimer">Закончил</button>
            </div>
          </template>
          <template v-else>
            <button type="button" class="btn primary big block" @click="startTimer"><Icon name="play" /> {{ timerLeftMs !== undefined ? 'Продолжить' : 'Старт' }}</button>
          </template>

          <div class="secondary">
            <button type="button" class="btn ghost" @click="skip"><Icon name="skip" :size="20" /> Пропустить</button>
            <button v-if="swapOptions.length" type="button" class="btn ghost" @click="swapOpen = !swapOpen">
              <Icon name="swap" :size="20" /> Заменить
            </button>
            <button type="button" class="btn ghost" @click="finishEarly">Закончить</button>
          </div>

          <div v-if="swapOpen" class="list swap-list">
            <button v-for="o in swapOptions" :key="o.key" type="button" class="list-item spread" @click="swapTo(o.key)">
              <span>{{ o.name }}</span><span class="small muted">{{ o.tag }}</span>
            </button>
          </div>
        </div>

        <ExerciseSheet v-if="sheetOpen" :ex="currentEx" @close="sheetOpen = false" />
      </section>
    </main>

    <!-- Итог -->
    <main v-else-if="phase === 'finish' && summary" class="screen no-tabbar">
      <header class="stack">
        <p class="small muted">{{ day?.title }}</p>
        <h1>{{ summary.done >= summary.planned ? 'Тренировка сделана' : 'Тренировка закончена' }}</h1>
      </header>

      <dl class="stats">
        <div>
          <dt>Время</dt>
          <dd class="num">{{ duration < 60 ? '<1' : Math.round(duration / 60) }}<small> мин</small></dd>
        </div>
        <div>
          <dt>Калории</dt>
          <dd class="num">≈{{ kcal }}<small> ккал</small></dd>
        </div>
        <div>
          <dt>Подходы</dt>
          <dd class="num">{{ summary.done }}<small>/{{ summary.planned }}</small></dd>
        </div>
      </dl>
      <p v-if="summary.short" class="small muted">Не добрал до цели в {{ summary.short }} подх. — это нормально, Claude учтёт при корректировке.</p>
      <p v-if="summary.painExercises.length && row" class="notice error small">
        Отмечена боль: {{ summary.painExercises.map((k) => row!.plan.exercises[k]?.nameRu ?? k).join(', ') }}. Если не пройдёт за пару дней — покажись врачу.
      </p>

      <section class="stack">
        <h2>Как ощущения?</h2>
        <div class="chips">
          <button v-for="f in FEELINGS" :key="f.v" type="button" class="chip" :aria-pressed="feeling === f.v" @click="feeling = f.v">{{ f.label }}</button>
        </div>
        <div class="field">
          <label for="w-note">Заметка</label>
          <textarea id="w-note" v-model="note" class="input" rows="3" placeholder="Например: колено не беспокоило, на планке тряслись руки" />
        </div>
      </section>

      <button type="button" class="btn primary big block" @click="save">Сохранить</button>
      <button v-if="summary.done === 0" type="button" class="btn danger block" @click="discard">Удалить тренировку</button>
    </main>
  </div>
</template>

<style scoped>
.workout {
  min-height: 100dvh;
  transition: background-color 0.4s;
}
.workout.resting {
  background: var(--rest-soft);
  --accent: var(--rest);
}
.intro-title {
  font-size: 40px;
}
.sticky-cta {
  position: sticky;
  top: calc(var(--safe-top) + 8px);
  z-index: 2;
}

.run {
  max-width: 560px;
  margin: 0 auto;
  min-height: 100dvh;
  display: flex;
  flex-direction: column;
  padding: calc(var(--safe-top) + 8px) var(--gutter) calc(var(--safe-bottom) + 16px);
}
.topbar {
  display: grid;
  grid-template-columns: 44px 1fr 44px;
  align-items: center;
  gap: 8px;
  margin-bottom: 12px;
}
.icon-btn {
  width: 44px;
  height: 44px;
  display: grid;
  place-items: center;
  border: 0;
  background: transparent;
  color: var(--ink);
  cursor: pointer;
}
.progress {
  height: 6px;
  border-radius: 3px;
  background: var(--line);
  overflow: hidden;
}
.bar {
  height: 100%;
  background: var(--accent);
  transition: width 0.3s;
}

.pane {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.img-btn {
  position: relative;
  padding: 0;
  border: 0;
  background: none;
  cursor: pointer;
  border-radius: var(--r);
}
.img-btn :deep(.ex-img) {
  aspect-ratio: 16 / 10;
}
.img-hint {
  position: absolute;
  right: 8px;
  bottom: 8px;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 4px 10px;
  border-radius: 999px;
  background: rgb(10 15 22 / 0.7);
  color: #fff;
  font-size: 13px;
}
.ex-head {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.ex-name {
  font-size: 32px;
}
.note {
  color: var(--rest);
}
.target {
  font-size: 18px;
}
.target .num {
  font-size: 24px;
}

.big-clock {
  display: block;
  text-align: center;
  font-weight: 700;
  line-height: 1;
  font-size: 96px;
  letter-spacing: -0.01em;
}
.work-clock {
  font-size: 112px;
  color: var(--muted);
}
.work-clock.running {
  color: var(--accent);
}

.extras {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}
.rpe {
  display: flex;
  align-items: center;
  gap: 6px;
}
.rpe-chip {
  min-width: 40px;
  padding: 0;
  font-family: var(--font-num);
  font-size: 17px;
  font-weight: 600;
}
.pain[aria-pressed='true'] {
  background: var(--danger);
  border-color: var(--danger);
  color: #fff;
}

.controls {
  margin-top: auto;
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding-top: 8px;
}
.secondary {
  display: flex;
  justify-content: space-between;
}
.secondary .btn {
  font-weight: 500;
  font-size: 15px;
}
.swap-list .list-item {
  min-height: 52px;
}

/* Отдых */
.rest-pane {
  align-items: stretch;
}
.label {
  font-family: var(--font-num);
  font-weight: 700;
  font-size: 28px;
  color: var(--rest);
}
.ring-wrap {
  position: relative;
  width: min(72vw, 300px);
  aspect-ratio: 1;
  margin: 0 auto;
  display: grid;
  place-items: center;
}
.ring {
  position: absolute;
  inset: 0;
  transform: rotate(-90deg);
}
.ring circle {
  fill: none;
  stroke-width: 5;
}
.ring .track {
  stroke: color-mix(in srgb, var(--rest) 22%, transparent);
}
.ring .fill {
  stroke: var(--rest);
  stroke-linecap: round;
  stroke-dasharray: 289;
  transition: stroke-dashoffset 0.25s linear;
}
.rest-pane .btn:not(.primary) {
  background: var(--surface);
}
.rest-pane .big-clock {
  color: var(--ink);
}
.next {
  display: grid;
  grid-template-columns: 88px 1fr;
  gap: 12px;
  align-items: center;
  padding: 10px;
  border-radius: var(--r-lg);
  background: var(--surface);
}
.next-img {
  border-radius: var(--r-sm);
}
.next-name {
  font-weight: 600;
}

/* Итог */
.stats {
  margin: 0;
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 8px;
}
.stats div {
  background: var(--surface);
  border-radius: var(--r-lg);
  padding: 12px;
}
.stats dt {
  font-size: 13px;
  color: var(--muted);
}
.stats dd {
  margin: 0;
  font-size: 34px;
  font-weight: 700;
  line-height: 1.1;
}
.stats small {
  font-size: 16px;
  color: var(--muted);
  font-weight: 600;
}
</style>
