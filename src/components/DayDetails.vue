<script setup lang="ts">
import { ref } from 'vue'
import { exerciseView, type ExerciseView } from '../composables/usePlan'
import type { PlanRow } from '../db'
import type { Block, Day } from '../domain/plan-schema'
import { formatDuration, targetLabel } from '../domain/workout-flow'
import ExerciseSheet from './ExerciseSheet.vue'
import ExerciseImage from './ExerciseImage.vue'

const props = defineProps<{ row: PlanRow; day: Day }>()
const open = ref<ExerciseView>()

const BLOCK_NAMES: Record<Block['kind'], string> = { warmup: 'Разминка', main: 'Основная часть', cooldown: 'Заминка' }

function blockTitle(b: Block, i: number): string {
  const mains = props.day.blocks.filter((x) => x.kind === 'main').length
  let t = BLOCK_NAMES[b.kind]
  if (b.kind === 'main' && mains > 1) t += ` ${props.day.blocks.slice(0, i + 1).filter((x) => x.kind === 'main').length}`
  if (b.mode === 'circuit') t += `: круговая, ${b.rounds} ${plural(b.rounds ?? 1, 'круг', 'круга', 'кругов')}`
  return t
}

function plural(n: number, one: string, few: string, many: string) {
  const m10 = n % 10
  const m100 = n % 100
  if (m10 === 1 && m100 !== 11) return one
  if (m10 >= 2 && m10 <= 4 && (m100 < 10 || m100 >= 20)) return few
  return many
}
</script>

<template>
  <div class="day-details stack">
    <p v-if="day.notes" class="notice small">{{ day.notes }}</p>
    <section v-for="(b, bi) in day.blocks" :key="bi" class="stack block">
      <div class="spread">
        <h3>{{ blockTitle(b, bi) }}</h3>
        <span v-if="b.mode === 'circuit' && b.restBetweenRoundsSec" class="small muted">отдых {{ formatDuration(b.restBetweenRoundsSec) }}</span>
      </div>
      <div class="list">
        <button v-for="(it, ii) in b.items" :key="ii" type="button" class="list-item ex" @click="open = exerciseView(row, it.exercise)">
          <ExerciseImage class="thumb" :ex="exerciseView(row, it.exercise)" />
          <span class="ex-text">
            <span class="ex-name">{{ row.plan.exercises[it.exercise]?.nameRu ?? it.exercise }}</span>
            <span class="small muted">
              <template v-if="b.mode !== 'circuit'">{{ it.sets }} × </template>{{ targetLabel(it.target, it.perSide) }}<template v-if="it.load">, {{ it.load }}</template
              ><template v-if="it.restSec && b.mode !== 'circuit' && it.sets > 1">, отдых {{ formatDuration(it.restSec) }}</template>
            </span>
            <span v-if="it.note" class="small note">{{ it.note }}</span>
          </span>
        </button>
      </div>
    </section>
    <ExerciseSheet v-if="open" :ex="open" @close="open = undefined" />
  </div>
</template>

<style scoped>
.block {
  gap: 8px;
}
.ex {
  align-items: flex-start;
}
.thumb {
  width: 64px;
  flex: none;
  border-radius: var(--r-sm);
}
.ex-text {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}
.ex-name {
  font-weight: 500;
}
.note {
  color: var(--rest);
}
</style>
