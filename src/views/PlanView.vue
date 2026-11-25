<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import DayDetails from '../components/DayDetails.vue'
import Icon from '../components/Icon.vue'
import IconBlob from '../components/IconBlob.vue'
import ProgressRing from '../components/ProgressRing.vue'
import WeekStrip from '../components/WeekStrip.vue'
import { useActivePlan } from '../composables/usePlan'
import { plural } from '../domain/motivation'
import { daysBetween, dateOf, positionKey, shortDate, workoutPositions } from '../domain/schedule'
import { estimateMinutes, flattenDay } from '../domain/workout-flow'

const { row, done, position, today, loaded } = useActivePlan()

const week = ref(1)
const day = ref(1)
watch(
  position,
  (p) => {
    if (p?.status === 'active') {
      week.value = p.week
      day.value = p.day
    }
  },
  { immediate: true },
)

const w = computed(() => row.value?.plan.weeks[week.value - 1])
const d = computed(() => w.value?.days.find((x) => x.day === day.value))
const minutes = computed(() => (d.value ? (d.value.estimatedMinutes ?? estimateMinutes(flattenDay(d.value))) : 0))
const meta = computed(() => row.value?.plan.meta)

const overall = computed(() => {
  if (!row.value) return { done: 0, total: 0, daysLeft: 0 }
  const all = workoutPositions(row.value.plan)
  const end = dateOf(row.value.startDate, { week: row.value.plan.weeks.length, day: 7 })
  return {
    done: all.filter((p) => done.value.has(positionKey(p))).length,
    total: all.length,
    daysLeft: Math.max(0, daysBetween(today, end) + 1),
  }
})

function weekDone(n: number) {
  const wk = row.value?.plan.weeks[n - 1]
  if (!wk) return 0
  const ws = wk.days.filter((x) => x.type === 'workout')
  return ws.length ? ws.filter((x) => done.value.has(positionKey({ week: n, day: x.day }))).length / ws.length : 0
}

const ABOUT = computed(() =>
  meta.value
    ? [
        { key: 'progression', icon: 'trendUp' as const, title: 'Прогрессия', items: [meta.value.progression] },
        { key: 'guidelines', icon: 'ruler' as const, title: 'Правила', items: meta.value.guidelines },
        { key: 'safety', icon: 'shield' as const, title: 'Безопасность', items: meta.value.safety },
        { key: 'checkpoints', icon: 'flask' as const, title: 'Контрольные тесты', items: meta.value.checkpoints, hint: 'Сделай их в первую и последнюю неделю — так будет виден прогресс.' },
      ].filter((s) => s.items.length && s.items.some(Boolean))
    : [],
)
</script>

<template>
  <main class="screen">
    <template v-if="loaded && !row">
      <header class="page-head rise">
        <p class="eyebrow">План</p>
        <h1>Пока пусто</h1>
      </header>
      <section class="card pad-lg empty rise">
        <IconBlob icon="map" :size="104" />
        <p class="muted">Здесь будет план на месяц: недели, дни и все упражнения с техникой.</p>
        <RouterLink class="btn primary big block" :to="{ name: 'plan-new' }"><Icon name="sparkle" /> Получить план</RouterLink>
      </section>
    </template>

    <template v-else-if="row && meta">
      <header class="page-head rise">
        <p class="eyebrow">Твой план</p>
        <h1>{{ meta.title }}</h1>
        <p class="muted">{{ meta.goalSummary }}</p>
      </header>

      <section class="card overall rise">
        <ProgressRing :value="overall.total ? overall.done / overall.total : 0" :size="84" :width="8" class="ov-ring">
          <span class="num pct">{{ overall.total ? Math.round((overall.done / overall.total) * 100) : 0 }}%</span>
        </ProgressRing>
        <div class="ov-text">
          <p>
            <b class="num big">{{ overall.done }}</b> из {{ overall.total }}
            {{ plural(overall.total, 'тренировки', 'тренировок', 'тренировок') }}
          </p>
          <p class="small muted">
            Старт {{ shortDate(row.startDate) }}<template v-if="position?.status === 'active'"> · осталось {{ overall.daysLeft }} {{ plural(overall.daysLeft, 'день', 'дня', 'дней') }}</template>
          </p>
        </div>
      </section>

      <div class="weeks rise" role="tablist" aria-label="Недели">
        <button
          v-for="wk in row.plan.weeks"
          :key="wk.week"
          type="button"
          role="tab"
          class="wk"
          :aria-selected="week === wk.week"
          @click="week = wk.week"
        >
          <span class="num wn">{{ wk.week }}</span>
          <span class="tiny">{{ wk.deload ? 'разгрузка' : 'неделя' }}</span>
          <span class="wbar"><span :style="{ width: `${weekDone(wk.week) * 100}%` }" /></span>
        </button>
      </div>

      <section class="card week-card rise">
        <p v-if="w" class="focus row"><Icon name="target" :size="20" class="accent-text" /> {{ w.focus }}</p>
        <WeekStrip :row="row" :week="week" :done="done" :today="today" :selected="day" @select="(x) => (day = x)" />
      </section>

      <Transition name="fade" mode="out-in">
        <section v-if="d" :key="`${week}-${day}`" class="stack">
          <div class="day-head">
            <p class="eyebrow">{{ shortDate(dateOf(row.startDate, { week, day })) }}</p>
            <h2 class="day-title">{{ d.title }}</h2>
            <div v-if="d.type === 'workout'" class="row chips-row">
              <span class="pill"><Icon name="clock" :size="14" /> {{ minutes }} мин</span>
              <span v-if="done.has(positionKey({ week, day }))" class="pill accent"><Icon name="check" :size="14" /> сделано</span>
            </div>
          </div>
          <DayDetails v-if="d.type === 'workout'" :row="row" :day="d" />
          <div v-else class="card rest-day">
            <IconBlob :icon="d.type === 'rest' ? 'moon' : 'leaf'" tone="rest" :size="48" :float="false" />
            <p class="small">{{ d.notes || (d.type === 'rest' ? 'Отдых и восстановление.' : 'Лёгкая активность без нагрузки.') }}</p>
          </div>
        </section>
      </Transition>

      <section class="stack">
        <div class="section-head"><h2>Как устроен план</h2></div>
        <div class="list about">
          <details v-for="s in ABOUT" :key="s.key">
            <summary class="list-item">
              <span class="ab-ico"><Icon :name="s.icon" :size="20" /></span>
              <span class="grow">{{ s.title }}</span>
              <Icon name="chevron" :size="18" class="chev rot" />
            </summary>
            <div class="ab-body small">
              <p v-if="s.hint" class="muted">{{ s.hint }}</p>
              <p v-if="s.items.length === 1">{{ s.items[0] }}</p>
              <ul v-else>
                <li v-for="(g, i) in s.items" :key="i">{{ g }}</li>
              </ul>
            </div>
          </details>
        </div>
        <RouterLink class="btn surface block" :to="{ name: 'plan-new' }"><Icon name="refresh" :size="20" /> Получить новый план</RouterLink>
      </section>
    </template>
  </main>
</template>

<style scoped>
.empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 14px;
}
.overall {
  display: flex;
  align-items: center;
  gap: 16px;
}
.ov-ring {
  color: var(--accent);
}
.pct {
  font-size: 22px;
  font-weight: 700;
  color: var(--ink);
}
.ov-text .big {
  font-size: 30px;
  line-height: 1;
}
.weeks {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(0, 1fr));
  gap: 8px;
}
.wk {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  padding: 10px 6px 10px;
  border: 0;
  border-radius: var(--r);
  background: var(--surface);
  box-shadow: var(--shadow-sm);
  color: var(--muted);
  font: inherit;
  cursor: pointer;
  transition:
    transform 0.2s var(--ease-spring),
    background-color 0.25s,
    color 0.25s;
}
.wk:active {
  transform: scale(0.94);
}
.wn {
  font-size: 26px;
  font-weight: 700;
  line-height: 1;
  color: var(--ink);
}
.wbar {
  width: 70%;
  height: 4px;
  margin-top: 4px;
  border-radius: 2px;
  background: var(--surface-3);
  overflow: hidden;
}
.wbar span {
  display: block;
  height: 100%;
  background: var(--accent);
  border-radius: 2px;
  transition: width 0.6s var(--ease-out);
}
.wk[aria-selected='true'] {
  background: linear-gradient(140deg, var(--accent), var(--accent-2));
  color: var(--on-accent);
  box-shadow: var(--shadow-accent);
}
.wk[aria-selected='true'] .wn {
  color: var(--on-accent);
}
.wk[aria-selected='true'] .wbar {
  background: color-mix(in srgb, var(--on-accent) 25%, transparent);
}
.wk[aria-selected='true'] .wbar span {
  background: var(--on-accent);
}
.week-card {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 14px 10px 10px;
}
.focus {
  font-weight: 600;
  padding: 0 6px;
}
.day-head {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.day-title {
  font-family: var(--font-num);
  font-size: 30px;
  font-weight: 700;
}
.chips-row {
  gap: 6px;
  margin-top: 4px;
}
.rest-day {
  display: flex;
  align-items: center;
  gap: 12px;
}
.about details summary {
  list-style: none;
  cursor: pointer;
}
.about summary::-webkit-details-marker {
  display: none;
}
.ab-ico {
  display: grid;
  place-items: center;
  width: 34px;
  height: 34px;
  border-radius: 10px;
  background: var(--accent-soft);
  color: var(--accent);
}
.focus {
  gap: 8px;
  align-items: flex-start;
}
.grow {
  flex: 1;
  font-weight: 600;
}
.rot {
  transition: transform 0.25s var(--ease-out);
}
.about details[open] .rot {
  transform: rotate(90deg);
}
.ab-body {
  padding: 0 16px 16px 50px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  animation: rise 0.3s var(--ease-out);
}
.ab-body ul {
  margin: 0;
  padding-left: 18px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.fade-enter-active {
  transition:
    opacity 0.25s,
    transform 0.25s var(--ease-out);
}
.fade-leave-active {
  transition: opacity 0.1s;
}
.fade-enter-from {
  opacity: 0;
  transform: translateY(6px);
}
.fade-leave-to {
  opacity: 0;
}
</style>
