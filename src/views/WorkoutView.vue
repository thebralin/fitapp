<script setup lang="ts">
import { computed, onMounted, ref, shallowRef, watch } from 'vue'
import { useRouter } from 'vue-router'
import Confetti from '../components/Confetti.vue'
import DayDetails from '../components/DayDetails.vue'
import BadgeMedal from '../components/BadgeMedal.vue'
import ExerciseImage from '../components/ExerciseImage.vue'
import ExerciseSheet from '../components/ExerciseSheet.vue'
import Icon from '../components/Icon.vue'
import IconBlob from '../components/IconBlob.vue'
import ProgressRing from '../components/ProgressRing.vue'
import Stepper from '../components/Stepper.vue'
import { confirmDialog, haptic, toast } from '../composables/feedback'
import { done as doneSound, soundOn, tick, unlockAudio } from '../composables/sound'
import { useCountUp } from '../composables/useCountUp'
import { useNow } from '../composables/useNow'
import { exerciseView } from '../composables/usePlan'
import { useWakeLock } from '../composables/useWakeLock'
import { db, getActivePlan, getProfile, type PlanRow, type SessionRow, type SetEntry } from '../db'
import { BADGES, earnedBadges, personalRecords, type Badge, type PersonalRecord } from '../domain/achievements'
import { workoutKcal } from '../domain/calories'
import { FEELINGS, finishLine, finishTitle, pickBy, pickRandom, plural, REST_TIPS, SET_PRAISE } from '../domain/motivation'
import type { Day } from '../domain/plan-schema'
import { getDay, isoDate, positionKey, shortDate } from '../domain/schedule'
import { defaultReps, itemKey, sessionDuration, summarize } from '../domain/session'
import { clock, estimateMinutes, flattenDay, formatDuration, targetLabel, type WorkStep } from '../domain/workout-flow'

const props = defineProps<{ week: number; day: number }>()
const router = useRouter()
const now = useNow(200)
useWakeLock()

type Phase = 'loading' | 'missing' | 'conflict' | 'intro' | 'run' | 'finish'
const phase = ref<Phase>('loading')
const row = shallowRef<PlanRow>()
const day = shallowRef<Day>()
const weightKg = ref(70)
const female = ref(false)
/** Обращение по полу из профиля: g('готов', 'готова'). */
const g = (m: string, f: string) => (female.value ? f : m)
const session = ref<SessionRow>()
const conflict = shallowRef<SessionRow>()

const steps = computed(() => (day.value ? flattenDay(day.value) : []))
const pos = computed(() => positionKey({ week: props.week, day: props.day }))

onMounted(async () => {
  const [p, profile] = await Promise.all([getActivePlan(), getProfile()])
  row.value = p
  weightKg.value = profile?.weightKg ?? 70
  female.value = profile?.sex === 'female'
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
  haptic(20)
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
  swapOpen.value = false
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

// Короткая похвала после подхода
const praise = ref<{ text: string; id: number }>()
let praiseTimer: number | undefined
function cheer() {
  haptic([18, 40, 18])
  praise.value = { text: pickRandom(SET_PRAISE), id: Date.now() }
  clearTimeout(praiseTimer)
  praiseTimer = window.setTimeout(() => (praise.value = undefined), 1100)
}

function completeReps() {
  record({ reps: reps.value })
  cheer()
  advance()
}

function completeTime() {
  record({ seconds: timeResult.value ?? (work.value?.target.type === 'time' ? work.value.target.seconds : 0) })
  cheer()
  advance()
}

function skip() {
  haptic(10)
  if (step.value?.kind === 'rest') return advance()
  record({ skipped: true })
  advance()
}

// ---------- Отдых ----------

const restLeft = computed(() => (step.value?.kind === 'rest' && session.value?.restEndsAt ? Math.max(0, (session.value.restEndsAt - now.value) / 1000) : 0))
const restProgress = computed(() => (step.value?.kind === 'rest' ? 1 - restLeft.value / step.value.seconds : 0))
const restTip = computed(() => (step.value?.kind === 'rest' ? pickBy(REST_TIPS, step.value.id + (session.value?.startedAt ?? '')) : ''))
const finalCountdown = computed(() => restLeft.value > 0 && restLeft.value <= 3)

// Дыхательный круг: 4 с вдох, 4 с выдох.
const breath = computed(() => {
  const t = (now.value % 8000) / 8000
  return { scale: 0.78 + 0.22 * (0.5 - 0.5 * Math.cos(2 * Math.PI * t)), label: t < 0.5 ? 'Вдох' : 'Выдох' }
})

function addRest(sec: number) {
  if (!session.value?.restEndsAt) return
  haptic(8)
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
const timeProgress = computed(() => (work.value?.target.type === 'time' ? 1 - timeLeft.value / work.value.target.seconds : 0))

function startTimer() {
  unlockAudio()
  haptic(15)
  const left = timerLeftMs.value ?? (work.value!.target.type === 'time' ? work.value!.target.seconds * 1000 : 0)
  timerEndsAt.value = Date.now() + left
  timerLeftMs.value = undefined
}
function pauseTimer() {
  if (!timerEndsAt.value) return
  haptic(10)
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
    if (whole > 0 && whole <= 3 && lastWhole !== -1) {
      tick()
      haptic(10)
    }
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
      icon: (k === original ? 'undo' : k === cur?.easier ? 'feather' : 'flame') as 'undo' | 'feather' | 'flame',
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
  toast('Упражнение заменено', { icon: 'swap' })
}

// ---------- Завершение ----------

const finishedAt = ref<number>()
const feeling = ref<number>()
const note = ref('')
const summary = computed(() => (session.value ? summarize(steps.value, session.value.entries) : undefined))
const duration = computed(() => (session.value ? sessionDuration(session.value.startedAt, finishedAt.value ?? now.value) : 0))
const kcal = computed(() => workoutKcal(day.value?.intensity, weightKg.value, duration.value))

const records = shallowRef<PersonalRecord[]>([])
const newBadges = shallowRef<Badge[]>([])

watch(phase, async (p) => {
  if (p !== 'finish') return
  if (!finishedAt.value) finishedAt.value = Date.now()
  if (summary.value?.done) haptic([30, 60, 30, 60, 60])
  // Рекорды и новые достижения — сравниваем с прошлыми тренировками.
  const s = session.value
  if (!s) return
  const [prev, plans] = await Promise.all([db.sessions.where('status').equals('done').toArray(), db.plans.toArray()])
  const others = prev.filter((x) => x.id !== s.id)
  records.value = personalRecords(s.entries, others)
  if (!summary.value?.done) return
  const today = isoDate()
  const before = earnedBadges(others, plans, today)
  const after = earnedBadges([...others, { ...s, status: 'done', durationSec: duration.value }], plans, today)
  newBadges.value = BADGES.filter((b) => after.has(b.key) && !before.has(b.key))
})

const minutesShown = useCountUp(computed(() => (phase.value === 'finish' ? Math.max(1, Math.round(duration.value / 60)) : 0)), 900, 250)
const kcalShown = useCountUp(computed(() => (phase.value === 'finish' ? kcal.value : 0)), 1100, 350)
const setsShown = useCountUp(computed(() => (phase.value === 'finish' ? (summary.value?.done ?? 0) : 0)), 800, 450)

async function finishEarly() {
  const ok = await confirmDialog({
    icon: 'flag',
    title: 'Закончить тренировку?',
    text: 'Сделанные подходы сохранятся.',
    ok: 'Закончить',
    cancel: 'Продолжить тренировку',
  })
  if (ok) phase.value = 'finish'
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
  toast('Тренировка сохранена', { icon: 'check', tone: 'success' })
  router.replace({ name: 'today' })
}

async function discard() {
  const ok = await confirmDialog({
    icon: 'trash',
    title: 'Удалить тренировку?',
    text: 'Записанные подходы пропадут.',
    ok: 'Удалить',
    danger: true,
  })
  if (!ok) return
  if (session.value?.id) await db.sessions.delete(session.value.id)
  router.replace({ name: 'today' })
}

function exit() {
  router.push({ name: 'today' })
}

function pickFeeling(v: number) {
  feeling.value = v
  haptic(10)
}

const RPE_HINT: Record<number, string> = {
  6: 'легко — ещё 4 в запасе',
  7: 'комфортно — 3 в запасе',
  8: 'тяжело — 2 в запасе',
  9: 'очень тяжело — 1 в запасе',
  10: 'на пределе',
}

const blockLabel = (s: WorkStep) => (s.blockKind === 'warmup' ? 'Разминка' : s.blockKind === 'cooldown' ? 'Заминка' : s.circuit ? 'Круг' : 'Подход')
const sideLabel = (s: WorkStep) => (s.side === 'left' ? 'левая сторона' : s.side === 'right' ? 'правая сторона' : '')
const itemMeta = computed(() => {
  const it = work.value?.item
  if (!it) return ''
  return [it.load, it.tempo && `темп ${it.tempo}`, it.rpe && `тяжесть около ${it.rpe} из 10`].filter(Boolean).join(' · ')
})
const minutes = computed(() => (day.value ? (day.value.estimatedMinutes ?? estimateMinutes(steps.value)) : 0))
const exName = (k: string) => row.value?.plan.exercises[k]?.nameRu ?? k
const recordText = (r: PersonalRecord) => (r.unit === 'reps' ? `${r.value} повт.` : formatDuration(r.value))
</script>

<template>
  <div class="workout" :class="{ resting: phase === 'run' && step?.kind === 'rest' }">
    <!-- Загрузка / ошибки -->
    <main v-if="phase === 'missing'" class="screen no-tabbar center-screen">
      <IconBlob icon="question" tone="muted" :size="104" />
      <h1>Тренировка не найдена</h1>
      <p class="muted">В текущем плане нет тренировки на этот день.</p>
      <RouterLink class="btn primary block" to="/">На главную</RouterLink>
    </main>

    <main v-else-if="phase === 'conflict' && conflict && row" class="screen no-tabbar center-screen">
      <IconBlob icon="pauseCircle" :size="104" />
      <h1>Есть незаконченная тренировка</h1>
      <p class="muted">«{{ getDay(row.plan, conflict)?.title }}» от {{ shortDate(conflict.date) }}. Одновременно можно вести только одну.</p>
      <RouterLink class="btn primary big block" :to="{ name: 'workout', params: { week: conflict.week, day: conflict.day } }" replace>
        Продолжить её
      </RouterLink>
      <button type="button" class="btn danger block" @click="abandonOther">Бросить её и начать эту</button>
    </main>

    <!-- Перед стартом -->
    <main v-else-if="phase === 'intro' && day && row" class="screen no-tabbar intro">
      <header class="intro-hero">
        <button type="button" class="icon-btn hero-back" aria-label="Назад" @click="exit"><Icon name="back" /></button>
        <p class="hero-eyebrow">{{ session ? 'Продолжаем' : g('Готов?', 'Готова?') }}</p>
        <h1 class="intro-title">{{ day.title }}</h1>
        <div class="hero-chips">
          <span class="hchip"><Icon name="clock" :size="16" /> {{ minutes }} мин</span>
          <span class="hchip"><Icon name="dumbbell" :size="16" /> {{ workTotal }} {{ plural(workTotal, 'подход', 'подхода', 'подходов') }}</span>
        </div>
        <div v-if="session" class="intro-progress">
          <div class="bar-track"><div class="bar-fill" :style="{ width: `${(workDone / Math.max(1, workTotal)) * 100}%` }" /></div>
          <span class="small">Сделано {{ workDone }} из {{ workTotal }} — продолжим с того же места</span>
        </div>
      </header>
      <DayDetails :row="row" :day="day" />
      <div class="bottom-cta">
        <button type="button" class="btn primary big block" @click="begin"><Icon name="play" /> {{ session ? 'Продолжить' : 'Поехали!' }}</button>
      </div>
    </main>

    <!-- Тренировка -->
    <main v-else-if="phase === 'run' && step" class="run">
      <header class="topbar">
        <button type="button" class="icon-btn" aria-label="Выйти, прогресс сохранится" @click="exit"><Icon name="close" /></button>
        <div class="progress-wrap">
          <div class="progress" role="progressbar" :aria-valuenow="workDone" :aria-valuemax="workTotal" aria-label="Пройдено подходов">
            <div class="bar" :style="{ width: `${(workDone / Math.max(1, workTotal)) * 100}%` }" />
          </div>
          <span class="num count">{{ workDone }}/{{ workTotal }}</span>
        </div>
        <button type="button" class="icon-btn" :aria-label="soundOn ? 'Выключить звук' : 'Включить звук'" @click="soundOn = !soundOn">
          <Icon :name="soundOn ? 'sound' : 'mute'" />
        </button>
      </header>

      <Transition name="praise">
        <div v-if="praise" :key="praise.id" class="praise" aria-live="polite"><Icon name="sparkle" :size="22" /> {{ praise.text }}</div>
      </Transition>

      <Transition name="pane" mode="out-in">
        <!-- Отдых -->
        <section v-if="step.kind === 'rest'" :key="step.id" class="pane rest-pane">
          <p class="rest-label">Отдых</p>
          <div class="breath-wrap">
            <div class="breath" :style="{ transform: `scale(${breath.scale})` }" aria-hidden="true" />
            <ProgressRing :value="restProgress" :size="260" :width="10" color="rest" class="rest-ring">
              <div class="rest-center">
                <output :key="Math.ceil(restLeft)" class="big-clock num" :class="{ final: finalCountdown }" aria-live="off">{{ clock(restLeft) }}</output>
                <span class="breath-label">{{ breath.label }}</span>
              </div>
            </ProgressRing>
          </div>
          <p class="tip"><Icon name="drop" :size="18" class="tip-ico" /> {{ restTip }}</p>
          <div class="grid-2">
            <button type="button" class="btn surface" @click="addRest(-15)">−15 с</button>
            <button type="button" class="btn surface" @click="addRest(15)">+15 с</button>
          </div>

          <div v-if="nextWork && nextEx" class="next">
            <ExerciseImage class="next-img" :ex="nextEx" />
            <div>
              <p class="eyebrow">Дальше</p>
              <p class="next-name">{{ nextEx.def.nameRu }}</p>
              <p class="small muted">
                {{ blockLabel(nextWork) }} {{ nextWork.set }} из {{ nextWork.totalSets }} · {{ targetLabel(nextWork.target, nextWork.item.perSide && !nextWork.side) }}
              </p>
            </div>
          </div>

          <div class="controls">
            <button type="button" class="btn primary big block rest-skip" @click="skip"><Icon name="skip" /> {{ g('Я готов', 'Я готова') }}</button>
          </div>
        </section>

        <!-- Работа -->
        <section v-else-if="work && currentEx" :key="step.id" class="pane">
          <button type="button" class="img-btn" aria-label="Техника выполнения" @click="sheetOpen = true">
            <ExerciseImage :ex="currentEx" animate />
            <span class="img-hint"><Icon name="info" :size="16" /> Техника</span>
          </button>

          <div class="ex-head">
            <div class="row tags">
              <span class="pill accent">{{ blockLabel(work) }} {{ work.set }} из {{ work.totalSets }}</span>
              <span v-if="work.side" class="pill">{{ sideLabel(work) }}</span>
            </div>
            <h1 class="ex-name">{{ currentEx.def.nameRu }}</h1>
            <p v-if="itemMeta" class="small muted">{{ itemMeta }}</p>
            <p v-if="work.item.note" class="small note row"><Icon name="bulb" :size="18" /> {{ work.item.note }}</p>
          </div>

          <!-- Повторения -->
          <template v-if="work.target.type === 'reps'">
            <p class="target">
              Цель <b class="num">{{ targetLabel(work.target, work.item.perSide) }}</b>
            </p>
            <Stepper v-model="reps" :max="300" label="Сделано повторений" />
          </template>

          <!-- Время -->
          <template v-else>
            <div v-if="timeResult === undefined" class="timer-wrap">
              <ProgressRing :value="timeProgress" :size="220" :width="10" class="work-ring" :class="{ running: timerRunning }">
                <output class="big-clock num work-clock" :class="{ running: timerRunning }">{{ clock(timeLeft) }}</output>
              </ProgressRing>
            </div>
            <Stepper v-else v-model="timeResult" :max="3600" :step="5" label="Сделано секунд" unit="с" />
          </template>

          <div v-if="work.blockKind === 'main' && (work.target.type === 'reps' || timeResult !== undefined)" class="extras card">
            <div class="spread">
              <span class="small"><b>Насколько тяжело?</b></span>
              <span class="small muted">{{ rpe ? RPE_HINT[rpe] : 'по желанию' }}</span>
            </div>
            <div class="rpe" role="group" aria-label="Насколько тяжело">
              <button
                v-for="n in [6, 7, 8, 9, 10]"
                :key="n"
                type="button"
                class="rpe-btn num"
                :class="`r${n}`"
                :aria-pressed="rpe === n"
                @click="rpe = rpe === n ? undefined : n"
              >
                {{ n }}
              </button>
            </div>
            <button type="button" class="pain-toggle" :aria-pressed="pain" @click="pain = !pain">
              <Icon name="alert" :size="18" />
              <span>Было больно или неприятно</span>
              <Icon v-if="pain" name="check" :size="18" :stroke="2.6" class="pain-check" />
            </button>
          </div>

          <div class="controls">
            <template v-if="work.target.type === 'reps'">
              <button type="button" class="btn primary big block" @click="completeReps"><Icon name="check" :stroke="2.6" /> Готово</button>
            </template>
            <template v-else-if="timeResult !== undefined">
              <button type="button" class="btn primary big block" @click="completeTime"><Icon name="check" :stroke="2.6" /> Готово</button>
            </template>
            <template v-else-if="timerRunning">
              <div class="grid-2">
                <button type="button" class="btn big surface" @click="pauseTimer"><Icon name="pause" /> Пауза</button>
                <button type="button" class="btn big soft" @click="stopTimer"><Icon name="check" /> {{ g('Закончил', 'Закончила') }}</button>
              </div>
            </template>
            <template v-else>
              <button type="button" class="btn primary big block" @click="startTimer"><Icon name="play" /> {{ timerLeftMs !== undefined ? 'Продолжить' : 'Старт' }}</button>
            </template>

            <div class="secondary">
              <button type="button" class="sec-btn" @click="skip"><Icon name="skip" :size="20" /><span>Пропустить</span></button>
              <button v-if="swapOptions.length" type="button" class="sec-btn" :aria-expanded="swapOpen" @click="swapOpen = !swapOpen">
                <Icon name="swap" :size="20" /><span>Заменить</span>
              </button>
              <button type="button" class="sec-btn" @click="finishEarly"><Icon name="close" :size="20" /><span>Закончить</span></button>
            </div>

            <Transition name="drop">
              <div v-if="swapOpen" class="list swap-list">
                <button v-for="o in swapOptions" :key="o.key" type="button" class="list-item" @click="swapTo(o.key)">
                  <Icon :name="o.icon" :size="20" class="accent-text" />
                  <span class="grow">{{ o.name }}</span>
                  <span class="pill">{{ o.tag }}</span>
                </button>
              </div>
            </Transition>
          </div>

          <ExerciseSheet v-if="sheetOpen" :ex="currentEx" @close="sheetOpen = false" />
        </section>
      </Transition>
    </main>

    <!-- Итог -->
    <main v-else-if="phase === 'finish' && summary" class="screen no-tabbar finish">
      <Confetti v-if="summary.done > 0" />
      <header class="finish-head">
        <IconBlob :icon="summary.done === 0 ? 'cloud' : summary.done >= summary.planned ? 'trophy' : 'bolt'" :sparkles="summary.done > 0" :tone="summary.done >= summary.planned ? 'gold' : 'accent'" :size="120" class="trophy" />
        <p class="eyebrow">{{ day?.title }}</p>
        <h1>{{ finishTitle(summary.done, summary.planned) }}</h1>
        <p class="muted">{{ finishLine(summary.done, summary.planned, String(session?.startedAt ?? '')) }}</p>
      </header>

      <dl class="stats">
        <div class="rise">
          <dt><Icon name="clock" :size="16" /> Время</dt>
          <dd class="num">{{ duration < 60 ? '<1' : minutesShown }}<small> мин</small></dd>
        </div>
        <div class="rise">
          <dt><Icon name="flame" :size="16" /> Калории</dt>
          <dd class="num">{{ kcalShown }}<small> ккал</small></dd>
        </div>
        <div class="rise">
          <dt><Icon name="dumbbell" :size="16" /> Подходы</dt>
          <dd class="num">{{ setsShown }}<small>/{{ summary.planned }}</small></dd>
        </div>
      </dl>

      <section v-if="records.length" class="card records rise">
        <h2><Icon name="trendUp" :size="24" class="accent-text" /> Новые рекорды</h2>
        <ul>
          <li v-for="r in records" :key="r.exercise" class="spread">
            <span>{{ exName(r.exercise) }}</span>
            <span class="num rec">
              {{ recordText(r) }}
              <small class="muted">было {{ r.unit === 'reps' ? r.previous : formatDuration(r.previous) }}</small>
            </span>
          </li>
        </ul>
      </section>

      <section v-if="newBadges.length" class="badges rise">
        <div v-for="b in newBadges" :key="b.key" class="badge-new">
          <BadgeMedal :icon="b.icon" :colors="b.colors" got :size="52" class="b-medal" />
          <span>
            <span class="eyebrow gold-text">Новое достижение</span><br />
            <b>{{ b.title }}</b> <span class="small muted">— {{ b.text }}</span>
          </span>
        </div>
      </section>

      <p v-if="summary.short" class="small muted">{{ g('Не дотянул', 'Не дотянула') }} до цели в {{ summary.short }} {{ plural(summary.short, 'подходе', 'подходах', 'подходах') }} — это нормально, Claude учтёт при корректировке.</p>
      <p v-if="summary.painExercises.length && row" class="notice error small">
        <Icon name="alert" :size="20" />
        <span>Отмечена боль: {{ summary.painExercises.map((k) => exName(k)).join(', ') }}. Если не пройдёт за пару дней — покажись врачу.</span>
      </p>

      <section class="card stack">
        <h2>Как ощущения?</h2>
        <div class="feelings" role="group" aria-label="Самочувствие">
          <button v-for="f in FEELINGS" :key="f.v" type="button" class="feel" :style="{ '--fc': f.color }" :aria-pressed="feeling === f.v" :aria-label="f.label" @click="pickFeeling(f.v)">
            <Icon :name="f.icon" :size="36" :stroke="1.8" />
          </button>
        </div>
        <p class="small muted center feel-label">{{ feeling ? FEELINGS[feeling - 1].label : 'Выбери смайлик' }}</p>
        <div class="field">
          <label for="w-note">Заметка для себя и для Claude</label>
          <textarea id="w-note" v-model="note" class="input" rows="3" placeholder="Например: колено не беспокоило, на планке тряслись руки" />
        </div>
      </section>

      <button type="button" class="btn primary big block" @click="save"><Icon name="check" :stroke="2.6" /> Сохранить</button>
      <button v-if="summary.done === 0" type="button" class="btn danger block" @click="discard"><Icon name="trash" :size="20" /> Удалить тренировку</button>
    </main>
  </div>
</template>

<style scoped>
.workout {
  min-height: 100dvh;
  transition: background 0.5s;
}
.workout.resting {
  background:
    radial-gradient(100% 60% at 50% 20%, color-mix(in srgb, var(--rest) 22%, transparent), transparent 70%),
    var(--rest-soft);
}
.center-screen {
  min-height: 100dvh;
  justify-content: center;
  align-items: center;
  text-align: center;
}

/* ---------- Интро ---------- */
.intro {
  padding-bottom: calc(var(--safe-bottom) + 110px);
}
.intro-hero {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin: calc(-1 * var(--safe-top) - 20px) calc(-1 * var(--gutter)) 0;
  padding: calc(var(--safe-top) + 64px) 20px 24px;
  border-radius: 0 0 var(--r-xl) var(--r-xl);
  background: linear-gradient(150deg, var(--accent), var(--accent-2));
  color: var(--on-accent);
  box-shadow: var(--shadow-accent);
}
.hero-back {
  position: absolute;
  top: calc(var(--safe-top) + 12px);
  left: 12px;
  background: color-mix(in srgb, var(--on-accent) 18%, transparent);
  color: var(--on-accent);
  box-shadow: none;
}
.hero-eyebrow {
  font-size: 13px;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  opacity: 0.85;
}
.intro-title {
  font-size: 44px;
  line-height: 1;
}
.hero-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.hchip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 5px 10px;
  border-radius: 999px;
  background: color-mix(in srgb, currentColor 14%, transparent);
  font-size: 13px;
  font-weight: 600;
}
.intro-progress {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-top: 4px;
}
.bar-track {
  height: 8px;
  border-radius: 4px;
  background: color-mix(in srgb, currentColor 20%, transparent);
  overflow: hidden;
}
.bar-fill {
  height: 100%;
  border-radius: 4px;
  background: currentColor;
}
.bottom-cta {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 5;
  padding: 16px var(--gutter) calc(var(--safe-bottom) + 16px);
  background: linear-gradient(to top, var(--bg) 60%, transparent);
}
.bottom-cta .btn {
  max-width: 528px;
  margin: 0 auto;
  display: flex;
}

/* ---------- Ход тренировки ---------- */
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
  gap: 10px;
  margin-bottom: 14px;
}
.progress-wrap {
  display: flex;
  align-items: center;
  gap: 8px;
}
.progress {
  flex: 1;
  height: 10px;
  border-radius: 5px;
  background: color-mix(in srgb, var(--ink) 10%, transparent);
  overflow: hidden;
}
.bar {
  height: 100%;
  border-radius: 5px;
  background: linear-gradient(90deg, var(--accent), var(--accent-2));
  transition: width 0.5s var(--ease-out);
}
.resting .bar {
  background: linear-gradient(90deg, var(--rest), var(--rest-2));
}
.count {
  font-size: 16px;
  font-weight: 600;
  color: var(--muted);
  min-width: 38px;
  text-align: right;
}

.praise {
  position: fixed;
  top: calc(var(--safe-top) + 64px);
  left: 50%;
  z-index: 30;
  transform: translateX(-50%);
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 22px 10px 16px;
  border-radius: 999px;
  background: linear-gradient(135deg, var(--accent), var(--accent-2));
  color: var(--on-accent);
  font-size: 20px;
  font-weight: 700;
  white-space: nowrap;
  box-shadow: var(--shadow-accent);
  pointer-events: none;
}
.praise-enter-active {
  transition:
    transform 0.45s var(--ease-spring),
    opacity 0.2s;
}
.praise-leave-active {
  transition:
    transform 0.3s,
    opacity 0.3s;
}
.praise-enter-from {
  transform: translate(-50%, 16px) scale(0.6);
  opacity: 0;
}
.praise-leave-to {
  transform: translate(-50%, -20px);
  opacity: 0;
}

.pane {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.pane-enter-active {
  transition:
    opacity 0.3s var(--ease-out),
    transform 0.3s var(--ease-out);
}
.pane-leave-active {
  transition:
    opacity 0.15s,
    transform 0.15s;
}
.pane-enter-from {
  opacity: 0;
  transform: translateX(24px);
}
.pane-leave-to {
  opacity: 0;
  transform: translateX(-24px);
}

.img-btn {
  position: relative;
  padding: 0;
  border: 0;
  background: none;
  cursor: pointer;
  border-radius: var(--r-lg);
  overflow: hidden;
  box-shadow: var(--shadow);
}
.img-btn :deep(.ex-img) {
  aspect-ratio: 16 / 10;
  border-radius: var(--r-lg);
}
.img-hint {
  position: absolute;
  right: 10px;
  bottom: 10px;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 6px 12px;
  border-radius: 999px;
  background: rgb(10 15 22 / 0.65);
  backdrop-filter: blur(8px);
  color: #fff;
  font-size: 13px;
  font-weight: 600;
}
.ex-head {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.tags {
  gap: 6px;
}
.ex-name {
  font-size: 32px;
}
.note {
  color: var(--rest);
  gap: 6px;
  align-items: flex-start;
}
.target {
  font-size: 16px;
  color: var(--muted);
  text-align: center;
}
.target .num {
  font-size: 22px;
  color: var(--ink);
  margin-left: 4px;
}

.big-clock {
  display: block;
  text-align: center;
  font-weight: 700;
  line-height: 1;
  font-size: 72px;
  letter-spacing: -0.01em;
}
.timer-wrap {
  display: grid;
  place-items: center;
  padding: 8px 0;
}
.work-ring {
  color: var(--muted);
}
.work-clock {
  font-size: 64px;
  color: var(--muted);
  transition: color 0.3s;
}
.work-clock.running {
  color: var(--ink);
}

.extras {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 12px;
}
.rpe {
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  gap: 6px;
}
.rpe-btn {
  min-height: 44px;
  border-radius: 12px;
  border: 0;
  background: var(--surface-2);
  color: var(--ink);
  font-size: 19px;
  font-weight: 600;
  cursor: pointer;
  transition:
    transform 0.2s var(--ease-spring),
    background-color 0.2s,
    color 0.2s;
}
.rpe-btn:active {
  transform: scale(0.9);
}
/* Шкала тяжести от спокойного к горячему */
.rpe-btn.r6[aria-pressed='true'] {
  background: #22c55e;
  color: #fff;
}
.rpe-btn.r7[aria-pressed='true'] {
  background: #84cc16;
  color: #fff;
}
.rpe-btn.r8[aria-pressed='true'] {
  background: #eab308;
  color: #fff;
}
.rpe-btn.r9[aria-pressed='true'] {
  background: #f97316;
  color: #fff;
}
.rpe-btn.r10[aria-pressed='true'] {
  background: #ef4444;
  color: #fff;
}
.rpe-btn[aria-pressed='true'] {
  animation: pop 0.35s var(--ease-spring);
}
.pain-toggle {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 40px;
  padding: 0 12px;
  border: 1.5px dashed color-mix(in srgb, var(--danger) 45%, transparent);
  border-radius: 12px;
  background: transparent;
  color: var(--danger);
  font: inherit;
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
  transition:
    background-color 0.2s,
    border-color 0.2s;
}
.pain-toggle[aria-pressed='true'] {
  border-style: solid;
  border-color: var(--danger);
  background: var(--danger-soft);
}
.pain-check {
  margin-left: auto;
  animation: pop 0.35s var(--ease-spring);
}

.controls {
  margin-top: auto;
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding-top: 8px;
}
.secondary {
  display: grid;
  grid-auto-columns: 1fr;
  grid-auto-flow: column;
  gap: 8px;
}
.sec-btn {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  padding: 8px 4px;
  border: 0;
  border-radius: var(--r);
  background: transparent;
  color: var(--muted);
  font: inherit;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  transition:
    background-color 0.2s,
    color 0.2s;
}
.sec-btn:active,
.sec-btn[aria-expanded='true'] {
  background: var(--surface);
  color: var(--ink);
}
.swap-list .list-item {
  min-height: 52px;
}
.grow {
  flex: 1;
  min-width: 0;
}
.drop-enter-active,
.drop-leave-active {
  transition:
    opacity 0.2s,
    transform 0.25s var(--ease-out);
}
.drop-enter-from,
.drop-leave-to {
  opacity: 0;
  transform: translateY(-8px);
}

/* ---------- Отдых ---------- */
.rest-pane {
  align-items: stretch;
}
.rest-label {
  font-family: var(--font-num);
  font-weight: 700;
  font-size: 32px;
  color: var(--rest);
  text-align: center;
}
.breath-wrap {
  position: relative;
  display: grid;
  place-items: center;
  margin: 4px auto;
}
.breath {
  position: absolute;
  width: 230px;
  height: 230px;
  border-radius: 50%;
  background: radial-gradient(circle, color-mix(in srgb, var(--rest) 28%, transparent), color-mix(in srgb, var(--rest) 6%, transparent) 70%);
  transition: transform 0.25s linear;
}
.rest-ring {
  color: var(--rest);
}
.rest-center {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
}
.rest-pane .big-clock {
  color: var(--ink);
}
.big-clock.final {
  color: var(--rest);
  animation: beat 0.6s var(--ease-spring);
}
@keyframes beat {
  0% {
    transform: scale(1.25);
  }
  100% {
    transform: scale(1);
  }
}
.breath-label {
  font-size: 14px;
  font-weight: 600;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--rest);
}
.tip-ico {
  color: #38bdf8;
  vertical-align: -3px;
}
.tip {
  text-align: center;
  font-size: 15px;
  color: var(--muted);
}
.rest-skip {
  background: linear-gradient(135deg, var(--rest), var(--rest-2));
  color: var(--on-rest);
  box-shadow: 0 12px 28px -10px color-mix(in srgb, var(--rest) 70%, transparent);
}
.next {
  display: grid;
  grid-template-columns: 84px 1fr;
  gap: 12px;
  align-items: center;
  padding: 10px;
  border-radius: var(--r-lg);
  background: var(--surface);
  box-shadow: var(--shadow-sm);
}
.next-img {
  border-radius: 12px;
}
.next-name {
  font-weight: 700;
}

/* ---------- Итог ---------- */
.finish-head {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 6px;
  padding-top: 16px;
}
.trophy {
  margin-bottom: 10px;
  animation: pop 0.7s var(--ease-spring) both;
}
.finish-head h1 {
  font-size: 40px;
}
.stats {
  margin: 0;
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 8px;
}
.stats div {
  background: var(--surface);
  border-radius: var(--r-lg);
  padding: 14px 12px;
  box-shadow: var(--shadow-sm);
}
.stats dt {
  display: flex;
  align-items: center;
  gap: 4px;
  font-size: 13px;
  color: var(--muted);
}
.stats dd {
  margin: 0;
  font-size: 36px;
  font-weight: 700;
  line-height: 1.1;
}
.stats small {
  font-size: 15px;
  color: var(--muted);
  font-weight: 600;
}
.records {
  display: flex;
  flex-direction: column;
  gap: 10px;
  background:
    radial-gradient(120% 120% at 100% 0%, color-mix(in srgb, var(--accent) 16%, transparent), transparent 60%),
    var(--surface);
}
.records h2 {
  display: flex;
  align-items: center;
  gap: 8px;
}
.records ul {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.rec {
  font-size: 20px;
  font-weight: 700;
  color: var(--accent);
  text-align: right;
}
.rec small {
  display: block;
  font-size: 12px;
  font-weight: 500;
}
.badges {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.badge-new {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 14px 16px;
  border-radius: var(--r-lg);
  background: linear-gradient(135deg, var(--gold-soft), var(--surface));
  box-shadow: var(--shadow-sm);
}
.b-medal {
  animation: pop 0.6s var(--ease-spring) 0.4s both;
}
.gold-text {
  color: var(--gold);
}
.feelings {
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  gap: 6px;
}
.feel {
  display: grid;
  place-items: center;
  aspect-ratio: 1;
  max-height: 64px;
  border: 0;
  border-radius: 18px;
  background: var(--surface-2);
  color: var(--faint);
  cursor: pointer;
  transition:
    transform 0.25s var(--ease-spring),
    color 0.2s,
    background-color 0.2s,
    box-shadow 0.2s;
}
.feel:active {
  transform: scale(0.88);
}
.feelings:not(:has([aria-pressed='true'])) .feel {
  color: var(--fc);
}
.feel[aria-pressed='true'] {
  color: var(--fc);
  transform: scale(1.1);
  background: color-mix(in srgb, var(--fc) 16%, var(--surface));
  box-shadow: 0 0 0 2px var(--fc);
}
.feel[aria-pressed='true'] :deep(svg) {
  animation: pop 0.4s var(--ease-spring);
}
.feel-label {
  margin-top: -4px;
}
</style>
