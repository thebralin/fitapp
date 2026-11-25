<script setup lang="ts">
import Icon from './Icon.vue'

const model = defineModel<number>({ required: true })
const props = withDefaults(defineProps<{ min?: number; max?: number; step?: number; label: string; unit?: string }>(), {
  min: 0,
  max: 999,
  step: 1,
})
const set = (v: number) => (model.value = Math.min(props.max, Math.max(props.min, v)))
</script>

<template>
  <div class="stepper" role="group" :aria-label="label">
    <button type="button" class="sbtn" :aria-label="`Меньше: ${label}`" :disabled="model <= min" @click="set(model - step)">
      <Icon name="minus" :size="28" />
    </button>
    <output class="val num" aria-live="polite">
      {{ model }}<span v-if="unit" class="unit">{{ unit }}</span>
    </output>
    <button type="button" class="sbtn" :aria-label="`Больше: ${label}`" :disabled="model >= max" @click="set(model + step)">
      <Icon name="plus" :size="28" />
    </button>
  </div>
</template>

<style scoped>
.stepper {
  display: grid;
  grid-template-columns: 64px 1fr 64px;
  align-items: center;
  gap: 8px;
}
.sbtn {
  height: 64px;
  border-radius: var(--r-lg);
  border: 0;
  background: var(--surface-2);
  color: var(--ink);
  display: grid;
  place-items: center;
  cursor: pointer;
  touch-action: manipulation;
}
.sbtn:active {
  transform: scale(0.96);
}
.sbtn:disabled {
  opacity: 0.35;
}
.val {
  text-align: center;
  font-size: 56px;
  font-weight: 700;
  line-height: 1;
}
.unit {
  font-size: 22px;
  margin-left: 4px;
  color: var(--muted);
}
</style>
