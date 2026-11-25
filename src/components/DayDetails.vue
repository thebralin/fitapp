<script setup lang="ts">
import { ref } from 'vue'
import { exerciseView, type ExerciseView } from '../composables/usePlan'
import type { PlanRow } from '../db'
import { plural } from '../domain/motivation'
import type { Block, Day } from '../domain/plan-schema'
import { formatDuration, targetLabel } from '../domain/workout-flow'
import ExerciseImage from './ExerciseImage.vue'
import ExerciseSheet from './ExerciseSheet.vue'
import type { IconName } from '../icons'
import Icon from './Icon.vue'

const props = defineProps<{ row: PlanRow; day: Day }>()
const open = ref<ExerciseView>()

const BLOCK_NAMES: Record<Block['kind'], string> = { warmup: 'Разминка', main: 'Основная часть', cooldown: 'Заминка' }
const BLOCK_ICON: Record<Block['kind'], IconName> = { warmup: 'flame', main: 'dumbbell', cooldown: 'breeze' }

function blockTitle(b: Block, i: number): string {
  const mains = props.day.blocks.filter((x) => x.kind === 'main').length
  let t = BLOCK_NAMES[b.kind]
  if (b.kind === 'main' && mains > 1) t += ` ${props.day.blocks.slice(0, i + 1).filter((x) => x.kind === 'main').length}`
  return t
}
</script>

<template>
  <div class="day-details stack">
    <p v-if="day.notes" class="notice accent small"><Icon name="bulb" :size="20" class="accent-text" /><span>{{ day.notes }}</span></p>
    <section v-for="(b, bi) in day.blocks" :key="bi" class="stack block">
      <div class="spread bh">
        <h3><span class="bico" :class="b.kind"><Icon :name="BLOCK_ICON[b.kind]" :size="18" /></span> {{ blockTitle(b, bi) }}</h3>
        <span v-if="b.mode === 'circuit'" class="pill accent">
          {{ b.rounds }} {{ plural(b.rounds ?? 1, 'круг', 'круга', 'кругов') }}<template v-if="b.restBetweenRoundsSec"> · отдых {{ formatDuration(b.restBetweenRoundsSec) }}</template>
        </span>
      </div>
      <div class="list">
        <button v-for="(it, ii) in b.items" :key="ii" type="button" class="list-item ex" @click="open = exerciseView(row, it.exercise)">
          <ExerciseImage class="thumb" :ex="exerciseView(row, it.exercise)" />
          <span class="ex-text">
            <span class="ex-name">{{ row.plan.exercises[it.exercise]?.nameRu ?? it.exercise }}</span>
            <span class="small muted">
              <template v-if="b.mode !== 'circuit'"><b class="num sets">{{ it.sets }} ×</b> </template>{{ targetLabel(it.target, it.perSide) }}<template v-if="it.load">, {{ it.load }}</template
              ><template v-if="it.restSec && b.mode !== 'circuit' && it.sets > 1"> · отдых {{ formatDuration(it.restSec) }}</template>
            </span>
            <span v-if="it.note" class="small note">{{ it.note }}</span>
          </span>
          <Icon name="chevron" :size="18" class="chev" />
        </button>
      </div>
    </section>
    <ExerciseSheet v-if="open" :ex="open" @close="open = undefined" />
  </div>
</template>

<style scoped>
.day-details {
  gap: 18px;
}
.block {
  gap: 10px;
}
.bh h3 {
  display: flex;
  align-items: center;
  gap: 8px;
}
.bico {
  display: grid;
  place-items: center;
  width: 30px;
  height: 30px;
  border-radius: 10px;
  background: var(--accent-soft);
  color: var(--accent);
}
.bico.warmup {
  background: var(--rest-soft);
  color: var(--rest);
}
.bico.cooldown {
  background: color-mix(in srgb, #38bdf8 16%, var(--surface));
  color: #0284c7;
}
:root[data-theme='dark'] .bico.cooldown {
  color: #7dd3fc;
}
.ex {
  align-items: center;
  padding: 10px 14px 10px 10px;
}
.thumb {
  width: 64px;
  flex: none;
  border-radius: 12px;
}
.ex-text {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
  flex: 1;
}
.ex-name {
  font-weight: 600;
}
.sets {
  color: var(--ink);
  font-size: 16px;
}
.note {
  color: var(--rest);
}
</style>
