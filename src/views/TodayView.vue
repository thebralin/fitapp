<script setup lang="ts">
import { computed, ref, shallowRef, watch } from 'vue'
import DayDetails from '../components/DayDetails.vue'
import Icon from '../components/Icon.vue'
import IconBlob from '../components/IconBlob.vue'
import ProgressRing from '../components/ProgressRing.vue'
import WeekStrip from '../components/WeekStrip.vue'
import { useActivePlan } from '../composables/usePlan'
import { getProfile, type ProfileRow } from '../db'
import { planStreak } from '../domain/achievements'
import { workoutKcal } from '../domain/calories'
import { DONE_DAY_LINES, FEELINGS, greeting, pickBy, plural, REST_DAY_LINES, WORKOUT_DAY_LINES } from '../domain/motivation'
import { dateOf, missedWorkouts, positionKey, shortDate } from '../domain/schedule'
import { estimateMinutes, flattenDay } from '../domain/workout-flow'

const { row, done, inProgress, position, dayAt, today, loaded } = useActivePlan()
const profile = shallowRef<ProfileRow>()
getProfile().then((p) => (profile.value = p))

const hello = greeting()
// Иконка времени суток рядом с приветствием.
const hour = new Date().getHours()
const timeIcon = hour >= 5 && hour < 11 ? 'sunrise' : hour >= 11 && hour < 18 ? 'sun' : 'moonStar'
const longToday = new Date().toLocaleDateString('ru-RU', { weekday: 'long', day: 'numeric', month: 'long' })

const week = computed(() => {
  const p = position.value
  if (!p) return 1
  if (p.status === 'active') return p.week
  return p.status === 'before' ? 1 : (row.value?.plan.weeks.length ?? 1)
})
const selected = ref<number>()
watch(
  position,
  (p) => {
    if (selected.value === undefined && p) selected.value = p.status === 'active' ? p.day : 1
  },
  { immediate: true },
)

const sel = computed(() => (selected.value ? { week: week.value, day: selected.value } : undefined))
const day = computed(() => (sel.value ? dayAt(sel.value) : undefined))
const selDate = computed(() => (row.value && sel.value ? dateOf(row.value.startDate, sel.value) : ''))
const isToday = computed(() => selDate.value === today)
const selDone = computed(() => (sel.value ? done.value.get(positionKey(sel.value)) : undefined))
const minutes = computed(() => (day.value ? (day.value.estimatedMinutes ?? estimateMinutes(flattenDay(day.value))) : 0))
const exerciseCount = computed(() => day.value?.blocks.filter((b) => b.kind === 'main').reduce((a, b) => a + b.items.length, 0) ?? 0)
const kcalEstimate = computed(() => (day.value ? workoutKcal(day.value.intensity, profile.value?.weightKg ?? 70, minutes.value * 60) : 0))
const weekInfo = computed(() => row.value?.plan.weeks[week.value - 1])

const weekProgress = computed(() => {
  const w = weekInfo.value
  if (!w) return { done: 0, total: 0 }
  const workouts = w.days.filter((d) => d.type === 'workout')
  return { done: workouts.filter((d) => done.value.has(positionKey({ week: w.week, day: d.day }))).length, total: workouts.length }
})

const streak = computed(() => (row.value ? planStreak(row.value.plan, row.value.startDate, today, new Set(done.value.keys())) : 0))

const missed = computed(() => {
  if (!row.value) return []
  const keys = new Set(done.value.keys())
  return missedWorkouts(row.value.plan, row.value.startDate, today, keys)
    .filter((p) => p.week === week.value || p.week === week.value - 1)
    .slice(0, 2)
    .map((p) => ({ ...p, title: dayAt(p)?.title ?? '', date: dateOf(row.value!.startDate, p) }))
})

const INTENSITY = { light: 'Лёгкая', moderate: 'Средняя', vigorous: 'Высокая' } as const

const headline = computed(() => {
  if (!day.value) return ''
  if (isToday.value) return day.value.type === 'workout' ? 'Сегодня тренировка' : 'Сегодня'
  return shortDate(selDate.value)
})
const workoutLine = computed(() => pickBy(WORKOUT_DAY_LINES, today))
const restLine = computed(() => pickBy(REST_DAY_LINES, selDate.value))
const doneLine = computed(() => pickBy(DONE_DAY_LINES, selDate.value))
const ctaText = computed(() => (isToday.value ? 'Начать тренировку' : selDate.value < today ? 'Сделать сейчас' : 'Сделать сегодня'))
</script>

<template>
  <main class="screen">
    <header class="top rise">
      <div class="page-head">
        <p class="eyebrow">{{ longToday }}</p>
        <h1 class="hello">
          {{ hello }}<template v-if="profile?.name">,<br />{{ profile.name }}</template>
          <span class="time-ico" :class="timeIcon"><Icon :name="timeIcon" :size="30" /></span>
        </h1>
      </div>
      <RouterLink v-if="row && streak > 0" to="/history" class="streak" :aria-label="`Серия: ${streak} подряд`">
        <Icon name="flame" :size="24" class="flame" />
        <span class="num">{{ streak }}</span>
      </RouterLink>
    </header>

    <!-- Плана нет -->
    <section v-if="loaded && !row" class="card pad-lg empty rise">
      <IconBlob icon="rocket" :size="112" sparkles />
      <h2>Давай составим план</h2>
      <p class="muted">Скопируй запрос для Claude, вставь его ответ — и здесь появится тренировка на сегодня.</p>
      <RouterLink class="btn primary big block" :to="{ name: 'plan-new' }"><Icon name="sparkle" /> Получить план</RouterLink>
    </section>

    <template v-else-if="row && position">
      <RouterLink v-if="inProgress" class="resume rise" :to="{ name: 'workout', params: { week: inProgress.week, day: inProgress.day } }">
        <span class="live" aria-hidden="true" />
        <span class="resume-text">
          <b>Тренировка на паузе</b>
          <span class="small muted">{{ dayAt(inProgress)?.title }}</span>
        </span>
        <span class="btn primary sm">Продолжить</span>
      </RouterLink>

      <!-- Неделя -->
      <section class="card week-card rise">
        <div class="spread week-head">
          <div>
            <p class="eyebrow">
              <template v-if="position.status === 'before'">Старт {{ shortDate(row.startDate) }}</template>
              <template v-else-if="position.status === 'after'">План завершён</template>
              <template v-else>Неделя {{ week }} из {{ row.plan.weeks.length }}</template>
              <span v-if="weekInfo?.deload" class="pill gold deload">разгрузка</span>
            </p>
            <p v-if="weekInfo" class="focus">{{ weekInfo.focus }}</p>
          </div>
          <ProgressRing :value="weekProgress.total ? weekProgress.done / weekProgress.total : 0" :size="58" :width="6" class="week-ring">
            <span class="num ring-num">{{ weekProgress.done }}<small>/{{ weekProgress.total }}</small></span>
          </ProgressRing>
        </div>
        <WeekStrip :row="row" :week="week" :done="done" :today="today" :selected="selected" @select="(d) => (selected = d)" />
      </section>

      <section v-if="position.status === 'after'" class="card pad-lg empty rise">
        <IconBlob icon="trophy" tone="gold" :size="104" sparkles />
        <h2>Месяц пройден!</h2>
        <p class="muted small">Это серьёзно. Следующий шаг — новый план: он учтёт твой профиль и то, как прошёл этот месяц.</p>
        <RouterLink class="btn primary block" :to="{ name: 'plan-new' }"><Icon name="sparkle" /> Получить новый план</RouterLink>
      </section>

      <!-- Выбранный день -->
      <Transition name="swap" mode="out-in">
        <section v-if="day" :key="`${week}-${selected}`" class="stack day">
          <!-- Тренировка, ещё не сделана -->
          <article v-if="day.type === 'workout' && !selDone" class="hero">
            <svg class="hero-deco" viewBox="0 0 200 200" aria-hidden="true">
              <circle cx="170" cy="30" r="70" />
              <circle cx="190" cy="150" r="40" />
              <circle cx="20" cy="190" r="30" />
            </svg>
            <p class="hero-eyebrow">{{ headline }}</p>
            <h2 class="hero-title">{{ day.title }}</h2>
            <div class="hero-chips">
              <span class="hchip"><Icon name="clock" :size="16" /> {{ minutes }} мин</span>
              <span v-if="exerciseCount" class="hchip"><Icon name="dumbbell" :size="16" /> {{ exerciseCount }} {{ plural(exerciseCount, 'упражнение', 'упражнения', 'упражнений') }}</span>
              <span class="hchip"><Icon name="flame" :size="16" /> ≈{{ kcalEstimate }} ккал</span>
              <span v-if="day.intensity" class="hchip"><Icon name="bolt" :size="16" /> {{ INTENSITY[day.intensity] }}</span>
            </div>
            <p v-if="isToday" class="hero-line">{{ workoutLine }}</p>
            <RouterLink v-if="!inProgress" class="btn big block hero-cta" :to="{ name: 'workout', params: { week: sel!.week, day: sel!.day } }">
              <Icon name="play" /> {{ ctaText }}
            </RouterLink>
          </article>

          <!-- Тренировка сделана -->
          <article v-else-if="day.type === 'workout' && selDone" class="card pad-lg done-card">
            <div class="row">
              <span class="done-check"><Icon name="check" :size="30" :stroke="3" /></span>
              <div>
                <p class="eyebrow">{{ headline }}</p>
                <h2>{{ day.title }}</h2>
              </div>
            </div>
            <p class="muted">{{ doneLine }}</p>
            <div class="done-stats">
              <div>
                <span class="num v">{{ Math.max(1, Math.round(selDone.durationSec / 60)) }}</span><span class="u">мин</span>
              </div>
              <div>
                <span class="num v">{{ selDone.kcal }}</span><span class="u">ккал</span>
              </div>
              <div v-if="selDone.feeling">
                <Icon :name="FEELINGS[selDone.feeling - 1].icon" :size="32" class="v" :style="{ color: FEELINGS[selDone.feeling - 1].color }" /><span class="u">самочувствие</span>
              </div>
            </div>
          </article>

          <!-- Отдых -->
          <article v-else class="card pad-lg rest-card">
            <IconBlob :icon="day.type === 'rest' ? 'moon' : 'leaf'" tone="rest" :size="84" />
            <div class="stack rest-text">
              <p class="eyebrow">{{ headline }}</p>
              <h2>{{ day.type === 'rest' ? 'День отдыха' : 'Лёгкая активность' }}</h2>
              <p class="muted small">{{ day.type === 'rest' ? restLine : 'Прогулка, растяжка или велосипед в спокойном темпе — без нагрузки.' }}</p>
            </div>
            <p v-if="day.notes" class="notice warn small"><Icon name="bulb" :size="20" class="rest-text" /><span>{{ day.notes }}</span></p>
          </article>

          <!-- Пропущенные -->
          <section v-if="missed.length && isToday" class="stack">
            <div class="section-head">
              <h2>Можно наверстать</h2>
            </div>
            <div class="list">
              <RouterLink v-for="m in missed" :key="`${m.week}-${m.day}`" class="list-item" :to="{ name: 'workout', params: { week: m.week, day: m.day } }">
                <span class="miss-ico" aria-hidden="true"><Icon name="hourglass" :size="22" /></span>
                <span class="grow">
                  <span class="t">{{ m.title }}</span><br />
                  <span class="small muted">{{ shortDate(m.date) }}</span>
                </span>
                <span class="pill accent">Сделать</span>
              </RouterLink>
            </div>
          </section>

          <template v-if="day.type === 'workout'">
            <div class="section-head">
              <h2>Что делаем</h2>
              <span class="small muted">нажми — покажу технику</span>
            </div>
            <DayDetails :row="row" :day="day" />
          </template>
        </section>
      </Transition>
    </template>
  </main>
</template>

<style scoped>
.top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}
.hello {
  font-size: 34px;
}
.time-ico {
  display: inline-grid;
  vertical-align: -4px;
  margin-left: 4px;
  color: #f59e0b;
  animation: pop 0.6s var(--ease-spring) 0.2s both;
}
.time-ico.sun :deep(svg) {
  animation: spin-slow 24s linear infinite;
}
.time-ico.moonStar {
  color: #818cf8;
}
.time-ico.moonStar :deep(svg) {
  animation: sway 5s ease-in-out infinite;
  transform-origin: 50% 60%;
}
@keyframes spin-slow {
  to {
    transform: rotate(360deg);
  }
}
@keyframes sway {
  0%,
  100% {
    transform: rotate(-8deg);
  }
  50% {
    transform: rotate(8deg);
  }
}
.rest-text {
  color: var(--rest);
}
.streak {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 8px 14px 8px 10px;
  border-radius: 999px;
  background: var(--surface);
  box-shadow: var(--shadow);
  color: var(--ink);
  text-decoration: none;
  font-size: 22px;
  font-weight: 700;
  flex: none;
}
.flame {
  color: #f97316;
  animation: flicker 1.6s ease-in-out infinite;
  transform-origin: 50% 90%;
}
@keyframes flicker {
  0%,
  100% {
    transform: scale(1) rotate(-2deg);
  }
  50% {
    transform: scale(1.12) rotate(3deg);
  }
}

.empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 12px;
  padding-top: 28px;
}
.empty .btn {
  margin-top: 8px;
}

.resume {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 12px 12px 16px;
  border-radius: var(--r-lg);
  background: var(--surface);
  box-shadow: var(--shadow);
  color: var(--ink);
  text-decoration: none;
}
.live {
  width: 10px;
  height: 10px;
  flex: none;
  border-radius: 50%;
  background: var(--accent);
  animation: pulse-dot 1.6s infinite;
}
.resume-text {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-width: 0;
}

.week-card {
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 16px 10px 10px;
}
.week-head {
  padding: 0 6px;
  align-items: flex-start;
}
.deload {
  margin-left: 6px;
  text-transform: none;
  letter-spacing: 0;
  vertical-align: 1px;
}
.focus {
  font-weight: 600;
  margin-top: 2px;
}
.week-ring {
  color: var(--accent);
}
.ring-num {
  font-size: 20px;
  font-weight: 700;
  color: var(--ink);
}
.ring-num small {
  font-size: 13px;
  color: var(--muted);
}

.day {
  gap: 20px;
}

/* Герой-карточка тренировки */
.hero {
  position: relative;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 22px 20px 20px;
  border-radius: var(--r-xl);
  background: linear-gradient(140deg, var(--accent), var(--accent-2));
  color: var(--on-accent);
  box-shadow: var(--shadow-accent);
}
.hero-deco {
  position: absolute;
  top: -10px;
  right: -10px;
  width: 220px;
  height: 220px;
  fill: currentColor;
  opacity: 0.09;
  pointer-events: none;
}
.hero-eyebrow {
  font-size: 13px;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  opacity: 0.85;
}
.hero-title {
  font-family: var(--font-num);
  font-size: 40px;
  font-weight: 700;
  line-height: 1.02;
  max-width: 92%;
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
.hero-line {
  font-size: 15px;
  opacity: 0.92;
}
.hero-cta {
  margin-top: 6px;
  background: var(--on-accent);
  color: var(--accent);
  box-shadow: 0 10px 24px -10px rgb(0 0 0 / 0.35);
}

/* Сделано */
.done-card {
  display: flex;
  flex-direction: column;
  gap: 14px;
  background:
    radial-gradient(120% 120% at 100% 0%, color-mix(in srgb, var(--accent) 16%, transparent), transparent 60%),
    var(--surface);
}
.done-check {
  display: grid;
  place-items: center;
  width: 56px;
  height: 56px;
  flex: none;
  border-radius: 50%;
  background: linear-gradient(135deg, var(--accent), var(--accent-2));
  color: var(--on-accent);
  animation: pop 0.6s var(--ease-spring);
}
.done-stats {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 8px;
}
.done-stats div {
  display: flex;
  flex-direction: column;
  padding: 10px 12px;
  border-radius: var(--r);
  background: var(--surface-2);
}
.done-stats .v {
  font-size: 28px;
  font-weight: 700;
  line-height: 1.1;
}
.done-stats .u {
  font-size: 12px;
  color: var(--muted);
}

/* Отдых */
.rest-card {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 16px;
  background:
    radial-gradient(120% 120% at 100% 0%, color-mix(in srgb, var(--rest) 14%, transparent), transparent 60%),
    var(--surface);
}
.rest-text {
  flex: 1;
  min-width: 180px;
  gap: 4px;
}
.rest-card .notice {
  width: 100%;
}

.miss-ico {
  display: grid;
  place-items: center;
  width: 40px;
  height: 40px;
  flex: none;
  border-radius: 12px;
  background: var(--rest-soft);
  color: var(--rest);
}
.grow {
  flex: 1;
  min-width: 0;
}
.t {
  font-weight: 600;
}

.swap-enter-active {
  transition:
    opacity 0.25s var(--ease-out),
    transform 0.25s var(--ease-out);
}
.swap-leave-active {
  transition: opacity 0.1s;
}
.swap-enter-from {
  opacity: 0;
  transform: translateY(8px);
}
.swap-leave-to {
  opacity: 0;
}
</style>
