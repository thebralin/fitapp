<script setup lang="ts">
import { computed } from 'vue'

// Кольцо прогресса 0..1, градиентом акцента. Содержимое — в слоте по центру.
const props = withDefaults(defineProps<{ value: number; size?: number; width?: number; color?: 'accent' | 'rest' | 'ink' }>(), {
  size: 64,
  width: 7,
  color: 'accent',
})
const id = `ring-${Math.random().toString(36).slice(2, 8)}`
const r = computed(() => 50 - (props.width / props.size) * 50)
const c = computed(() => 2 * Math.PI * r.value)
const clamped = computed(() => Math.min(1, Math.max(0, props.value)))
</script>

<template>
  <div class="ring" :style="{ width: `${size}px`, height: `${size}px` }">
    <svg viewBox="0 0 100 100" aria-hidden="true">
      <defs>
        <linearGradient :id="id" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" :stop-color="color === 'rest' ? 'var(--rest)' : 'var(--accent)'" />
          <stop offset="1" :stop-color="color === 'rest' ? 'var(--rest-2)' : 'var(--accent-2)'" />
        </linearGradient>
      </defs>
      <circle cx="50" cy="50" :r="r" class="track" :stroke-width="(width / size) * 100" />
      <circle
        cx="50"
        cy="50"
        :r="r"
        class="fill"
        :stroke="color === 'ink' ? 'currentColor' : `url(#${id})`"
        :stroke-width="(width / size) * 100"
        :stroke-dasharray="c"
        :stroke-dashoffset="c * (1 - clamped)"
      />
    </svg>
    <div class="center"><slot /></div>
  </div>
</template>

<style scoped>
.ring {
  position: relative;
  display: grid;
  place-items: center;
  flex: none;
}
svg {
  position: absolute;
  inset: 0;
  transform: rotate(-90deg);
}
circle {
  fill: none;
}
.track {
  stroke: color-mix(in srgb, currentColor 12%, transparent);
}
.fill {
  stroke-linecap: round;
  transition: stroke-dashoffset 0.8s var(--ease-out);
}
.center {
  position: relative;
  display: grid;
  place-items: center;
  text-align: center;
  line-height: 1;
}
</style>
