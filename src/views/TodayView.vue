<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import DayDetails from '../components/DayDetails.vue'
import WeekStrip from '../components/WeekStrip.vue'
import { useActivePlan } from '../composables/usePlan'
import { dateOf, missedWorkouts, positionKey, shortDate } from '../domain/schedule'
import { estimateMinutes, flattenDay } from '../domain/workout-flow'

const { row, done, inProgress, position, dayAt, today, loaded } = useActivePlan()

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
const weekInfo = computed(() => row.value?.plan.weeks[week.value - 1])

const missed = computed(() => {
  if (!row.value) return []
  const keys = new Set(done.value.keys())
  return missedWorkouts(row.value.plan, row.value.startDate, today, keys)
    .filter((p) => p.week === week.value || p.week === week.value - 1)
    .slice(0, 2)
    .map((p) => ({ ...p, title: dayAt(p)?.title ?? '', date: dateOf(row.value!.startDate, p) }))
})

const TYPE_TEXT = {
  rest: 'День отдыха. Мышцы растут, пока ты восстанавливаешься.',
  active_recovery: 'Лёгкая активность: прогулка или растяжка, без нагрузки.',
} as const

const headline = computed(() => {
  if (!day.value) return ''
  if (isToday.value) return day.value.type === 'workout' ? 'Сегодня тренировка' : 'Сегодня без тренировки'
  return shortDate(selDate.value)
})
</script>

<template>
  <main class="screen">
    <template v-if="loaded && !row">
      <header class="stack empty">
        <h1>Плана пока нет</h1>
        <p class="muted">Скопируй запрос для Claude, вставь его ответ — и здесь появится тренировка на сегодня.</p>
      </header>
      <RouterLink class="btn primary big block" :to="{ name: 'plan-new' }">Получить план</RouterLink>
    </template>

    <template v-else-if="row && position">
      <RouterLink
        v-if="inProgress"
        class="resume"
        :to="{ name: 'workout', params: { week: inProgress.week, day: inProgress.day } }"
      >
        <span>
          <b>Тренировка не закончена</b><br />
          <span class="small">{{ dayAt(inProgress)?.title }}</span>
        </span>
        <span class="btn primary">Продолжить</span>
      </RouterLink>

      <header class="stack head">
        <p class="small muted">
          <template v-if="position.status === 'before'">План начнётся {{ shortDate(row.startDate) }}</template>
          <template v-else-if="position.status === 'after'">План закончился</template>
          <template v-else>Неделя {{ week }} из {{ row.plan.weeks.length }}<template v-if="weekInfo?.deload">, разгрузочная</template></template>
        </p>
        <p v-if="weekInfo" class="focus">{{ weekInfo.focus }}</p>
      </header>

      <WeekStrip :row="row" :week="week" :done="done" :today="today" :selected="selected" @select="(d) => (selected = d)" />

      <section v-if="position.status === 'after'" class="panel stack">
        <h2>Месяц пройден</h2>
        <p class="muted small">Следующий шаг — отправить Claude статистику и дневник, чтобы он скорректировал план. Пока можно получить новый план по профилю.</p>
        <RouterLink class="btn primary" :to="{ name: 'plan-new' }">Получить новый план</RouterLink>
      </section>

      <section v-if="day" class="stack today">
        <p class="small muted">{{ headline }}</p>
        <h1>{{ day.title }}</h1>

        <template v-if="day.type === 'workout'">
          <p v-if="selDone" class="done-line">
            Сделано за <span class="num">{{ Math.round(selDone.durationSec / 60) }}</span> мин,
            ≈ <span class="num">{{ selDone.kcal }}</span> ккал
          </p>
          <p v-else class="muted">≈ {{ minutes }} мин</p>
          <RouterLink
            v-if="!selDone && !inProgress"
            class="btn primary big block"
            :to="{ name: 'workout', params: { week: sel!.week, day: sel!.day } }"
          >
            {{ isToday ? 'Начать тренировку' : selDate < today ? 'Сделать сейчас' : 'Сделать сегодня' }}
          </RouterLink>
          <DayDetails :row="row" :day="day" />
        </template>

        <template v-else>
          <p class="muted">{{ TYPE_TEXT[day.type] }}</p>
          <p v-if="day.notes" class="notice small">{{ day.notes }}</p>
        </template>
      </section>

      <section v-if="missed.length && isToday" class="stack">
        <h2>Пропущено</h2>
        <div class="list">
          <RouterLink
            v-for="m in missed"
            :key="`${m.week}-${m.day}`"
            class="list-item spread"
            :to="{ name: 'workout', params: { week: m.week, day: m.day } }"
          >
            <span>
              {{ m.title }}<br />
              <span class="small muted">{{ shortDate(m.date) }}</span>
            </span>
            <span class="small accent">Сделать</span>
          </RouterLink>
        </div>
      </section>
    </template>
  </main>
</template>

<style scoped>
.empty {
  padding-top: 30dvh;
}
.head {
  gap: 4px;
}
.focus {
  font-weight: 500;
}
.today {
  gap: 10px;
}
.today h1 {
  font-size: 40px;
}
.done-line {
  color: var(--accent);
  font-weight: 500;
}
.done-line .num {
  font-size: 20px;
}
.resume {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 12px 12px 16px;
  border-radius: var(--r-lg);
  background: var(--accent-soft);
  color: var(--ink);
  text-decoration: none;
}
.accent {
  color: var(--accent);
  font-weight: 600;
}
</style>
