<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import DayDetails from '../components/DayDetails.vue'
import WeekStrip from '../components/WeekStrip.vue'
import { useActivePlan } from '../composables/usePlan'
import { dateOf, shortDate } from '../domain/schedule'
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
</script>

<template>
  <main class="screen">
    <template v-if="loaded && !row">
      <h1>План</h1>
      <p class="muted">Здесь будет план на месяц: недели, дни и все упражнения с техникой.</p>
      <RouterLink class="btn primary big block" :to="{ name: 'plan-new' }">Получить план</RouterLink>
    </template>

    <template v-else-if="row && meta">
      <header class="stack">
        <h1>{{ meta.title }}</h1>
        <p class="muted">{{ meta.goalSummary }}</p>
      </header>

      <div class="weeks" role="tablist" aria-label="Недели">
        <button
          v-for="wk in row.plan.weeks"
          :key="wk.week"
          type="button"
          role="tab"
          class="wk"
          :aria-selected="week === wk.week"
          @click="week = wk.week"
        >
          <span class="num">{{ wk.week }}</span>
          <span class="small">{{ wk.deload ? 'разгрузка' : 'неделя' }}</span>
        </button>
      </div>

      <p v-if="w" class="focus">{{ w.focus }}</p>
      <WeekStrip :row="row" :week="week" :done="done" :today="today" :selected="day" @select="(x) => (day = x)" />

      <section v-if="d" class="stack">
        <div>
          <p class="small muted">{{ shortDate(dateOf(row.startDate, { week, day })) }}</p>
          <h2 class="day-title">{{ d.title }}</h2>
          <p v-if="d.type === 'workout'" class="small muted">≈ {{ minutes }} мин</p>
        </div>
        <DayDetails v-if="d.type === 'workout'" :row="row" :day="d" />
        <p v-else-if="d.notes" class="notice small">{{ d.notes }}</p>
        <p v-else class="muted small">{{ d.type === 'rest' ? 'Отдых.' : 'Лёгкая активность.' }}</p>
      </section>

      <details class="about panel">
        <summary><h2>Как устроен план</h2></summary>
        <div class="stack">
          <section class="stack">
            <h3>Прогрессия</h3>
            <p class="small">{{ meta.progression }}</p>
          </section>
          <section v-if="meta.guidelines.length" class="stack">
            <h3>Правила</h3>
            <ul class="small"><li v-for="(g, i) in meta.guidelines" :key="i">{{ g }}</li></ul>
          </section>
          <section v-if="meta.safety.length" class="stack">
            <h3>Безопасность</h3>
            <ul class="small"><li v-for="(g, i) in meta.safety" :key="i">{{ g }}</li></ul>
          </section>
          <section v-if="meta.checkpoints.length" class="stack">
            <h3>Контрольные тесты</h3>
            <p class="small muted">Сделай их в первую и последнюю неделю — так будет виден прогресс.</p>
            <ul class="small"><li v-for="(g, i) in meta.checkpoints" :key="i">{{ g }}</li></ul>
          </section>
          <p class="small muted">Начат {{ shortDate(row.startDate) }}.</p>
        </div>
      </details>
    </template>
  </main>
</template>

<style scoped>
.weeks {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(0, 1fr));
  gap: 6px;
}
.wk {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 8px 0;
  border: 1px solid var(--line);
  border-radius: var(--r);
  background: transparent;
  color: var(--muted);
  font: inherit;
  cursor: pointer;
}
.wk .num {
  font-size: 26px;
  font-weight: 700;
  line-height: 1;
  color: var(--ink);
}
.wk[aria-selected='true'] {
  background: var(--ink);
  border-color: var(--ink);
  color: var(--bg);
}
.wk[aria-selected='true'] .num {
  color: var(--bg);
}
.focus {
  font-weight: 500;
}
.day-title {
  font-family: var(--font-num);
  font-size: 28px;
  font-weight: 700;
}
.about summary {
  cursor: pointer;
  list-style: none;
}
.about summary::-webkit-details-marker {
  display: none;
}
.about summary h2::after {
  content: ' +';
  color: var(--accent);
}
.about[open] summary h2::after {
  content: ' −';
}
.about[open] summary {
  margin-bottom: 12px;
}
.about ul {
  margin: 0;
  padding-left: 18px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
</style>
