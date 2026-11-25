<script setup lang="ts">
import { haptic } from '../composables/feedback'
import Icon from './Icon.vue'

const model = defineModel<number>({ required: true })
const props = withDefaults(defineProps<{ min?: number; max?: number; step?: number; label: string; unit?: string }>(), {
  min: 0,
  max: 999,
  step: 1,
})
const set = (v: number) => {
  haptic(6)
  model.value = Math.min(props.max, Math.max(props.min, v))
}
</script>

<template>
  <div class="stepper" role="group" :aria-label="label">
    <button type="button" class="sbtn" :aria-label="`Меньше: ${label}`" :disabled="model <= min" @click="set(model - step)">
      <Icon name="minus" :size="28" :stroke="2.4" />
    </button>
    <output class="val num" aria-live="polite">
      <Transition name="flip" mode="out-in">
        <span :key="model">{{ model }}</span>
      </Transition>
      <span v-if="unit" class="unit">{{ unit }}</span>
    </output>
    <button type="button" class="sbtn" :aria-label="`Больше: ${label}`" :disabled="model >= max" @click="set(model + step)">
      <Icon name="plus" :size="28" :stroke="2.4" />
    </button>
  </div>
</template>

<style scoped>
.stepper {
  display: grid;
  grid-template-columns: 68px 1fr 68px;
  align-items: center;
  gap: 8px;
  padding: 6px;
  border-radius: var(--r-xl);
  background: var(--surface);
  box-shadow: var(--shadow-sm);
}
.sbtn {
  height: 68px;
  border-radius: 22px;
  border: 0;
  background: var(--accent-soft);
  color: var(--accent-ink);
  display: grid;
  place-items: center;
  cursor: pointer;
  touch-action: manipulation;
  transition: transform 0.18s var(--ease-spring);
}
.sbtn:active {
  transform: scale(0.88);
}
.sbtn:disabled {
  opacity: 0.35;
}
.val {
  display: flex;
  align-items: baseline;
  justify-content: center;
  font-size: 60px;
  font-weight: 700;
  line-height: 1;
}
.unit {
  font-size: 22px;
  margin-left: 4px;
  color: var(--muted);
}
.flip-enter-active,
.flip-leave-active {
  transition:
    transform 0.16s var(--ease-out),
    opacity 0.16s;
}
.flip-enter-from {
  transform: translateY(12px);
  opacity: 0;
}
.flip-leave-to {
  transform: translateY(-12px);
  opacity: 0;
}
</style>
