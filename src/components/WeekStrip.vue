<script setup lang="ts">
import { computed } from 'vue'
import { haptic } from '../composables/feedback'
import type { PlanRow, SessionRow } from '../db'
import { dateOf, parseIsoDate, positionKey, weekdayShort } from '../domain/schedule'
import Icon from './Icon.vue'

const props = defineProps<{ row: PlanRow; week: number; done: Map<string, SessionRow>; today: string; selected?: number }>()
const emit = defineEmits<{ select: [day: number] }>()

const cells = computed(() => {
  const w = props.row.plan.weeks[props.week - 1]
  return [...w.days]
    .sort((a, b) => a.day - b.day)
    .map((d) => {
      const date = dateOf(props.row.startDate, { week: props.week, day: d.day })
      const isDone = props.done.has(positionKey({ week: props.week, day: d.day }))
      const state = d.type !== 'workout' ? 'rest' : isDone ? 'done' : date < props.today ? 'missed' : 'planned'
      return { day: d.day, date, type: d.type, state, isToday: date === props.today, n: parseIsoDate(date).getDate() }
    })
})

const STATE_LABEL: Record<string, string> = { rest: 'отдых', done: 'сделано', missed: 'пропущено', planned: 'тренировка' }

function pick(day: number) {
  haptic(6)
  emit('select', day)
}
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
      :aria-current="selected === c.day ? 'date' : undefined"
      @click="pick(c.day)"
    >
      <span class="wd">{{ c.isToday ? 'сегодня' : weekdayShort(c.date) }}</span>
      <span class="n num">
        <Icon v-if="c.state === 'done'" name="check" :size="18" :stroke="2.8" />
        <template v-else>{{ c.n }}</template>
      </span>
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
  gap: 6px;
  padding: 10px 0 8px;
  border: 0;
  border-radius: 18px;
  background: transparent;
  color: var(--ink);
  font: inherit;
  cursor: pointer;
  transition:
    background-color 0.25s,
    box-shadow 0.25s,
    transform 0.2s var(--ease-spring);
}
.cell:active {
  transform: scale(0.92);
}
.cell.sel {
  background: var(--surface);
  box-shadow: var(--shadow);
}
.wd {
  font-size: 11px;
  font-weight: 600;
  color: var(--muted);
  text-transform: uppercase;
  letter-spacing: 0.03em;
  white-space: nowrap;
}
.today .wd {
  color: var(--accent);
  text-transform: none;
  letter-spacing: 0;
}
.n {
  display: grid;
  place-items: center;
  width: 36px;
  height: 36px;
  border-radius: 50%;
  font-size: 19px;
  font-weight: 600;
  line-height: 1;
  border: 2px solid transparent;
  transition:
    background-color 0.3s,
    border-color 0.3s;
}
.planned .n {
  border-color: var(--surface-3);
}
.today.planned .n,
.today.rest .n {
  border-color: var(--accent);
}
.done .n {
  background: linear-gradient(135deg, var(--accent), var(--accent-2));
  color: var(--on-accent);
  animation: pop 0.45s var(--ease-spring);
}
.missed .n {
  border: 2px dashed color-mix(in srgb, var(--danger) 60%, transparent);
  color: var(--danger);
}
.rest .n {
  color: var(--faint);
}
/* Маленькая метка под днём: точка — тренировка, чёрточка — отдых */
.mark {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: transparent;
}
.planned .mark,
.missed .mark {
  background: var(--surface-3);
}
.today .mark {
  background: var(--accent);
}
.rest .mark {
  width: 10px;
  height: 3px;
  border-radius: 2px;
  background: var(--surface-3);
}
</style>
