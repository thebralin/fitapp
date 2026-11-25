<script setup lang="ts">
import { computed } from 'vue'
import type { PlanRow, SessionRow } from '../db'
import { dateOf, parseIsoDate, positionKey, weekdayShort } from '../domain/schedule'

const props = defineProps<{ row: PlanRow; week: number; done: Map<string, SessionRow>; today: string; selected?: number }>()
const emit = defineEmits<{ select: [day: number] }>()

const cells = computed(() => {
  const w = props.row.plan.weeks[props.week - 1]
  return [...w.days]
    .sort((a, b) => a.day - b.day)
    .map((d) => {
      const date = dateOf(props.row.startDate, { week: props.week, day: d.day })
      const isDone = props.done.has(positionKey({ week: props.week, day: d.day }))
      const state =
        d.type !== 'workout' ? 'rest' : isDone ? 'done' : date < props.today ? 'missed' : 'planned'
      return { day: d.day, date, type: d.type, state, isToday: date === props.today, n: parseIsoDate(date).getDate() }
    })
})

const STATE_LABEL: Record<string, string> = { rest: 'отдых', done: 'сделано', missed: 'пропущено', planned: 'тренировка' }
</script>

<template>
  <div class="strip" role="list">
    <button
      v-for="c in cells"
      :key="c.day"
      type="button"
      role="listitem"
      class="cell"
      :class="[c.state, { today: c.isToday, sel: selected === c.day }]"
      :aria-label="`${weekdayShort(c.date)} ${c.n}: ${STATE_LABEL[c.state]}${c.isToday ? ', сегодня' : ''}`"
      @click="emit('select', c.day)"
    >
      <span class="wd">{{ weekdayShort(c.date) }}</span>
      <span class="n num">{{ c.n }}</span>
      <span class="mark" aria-hidden="true" />
    </button>
  </div>
</template>

<style scoped>
.strip {
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  gap: 4px;
}
.cell {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  padding: 8px 0 10px;
  border: 0;
  border-radius: var(--r);
  background: transparent;
  color: var(--ink);
  font: inherit;
  cursor: pointer;
}
.cell.sel {
  background: var(--surface);
}
.wd {
  font-size: 12px;
  color: var(--muted);
}
.n {
  font-size: 22px;
  font-weight: 600;
  line-height: 1.1;
}
.today .n {
  color: var(--accent);
}
.today .wd {
  color: var(--accent);
  font-weight: 600;
}
/* Метка состояния: полоска как разметка на полу зала */
.mark {
  width: 18px;
  height: 4px;
  border-radius: 2px;
  background: transparent;
}
.planned .mark {
  background: var(--line);
}
.done .mark {
  background: var(--accent);
}
.missed .mark {
  background: var(--danger);
  opacity: 0.6;
}
.rest .mark {
  width: 4px;
  background: var(--line);
}
</style>
