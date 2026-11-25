<script setup lang="ts">
import { computed } from 'vue'
import { ICONS, type IconDef, type IconName } from '../icons'

// Двухтонная иконка: мягкая заливка + обводка + сплошные акценты, всё в currentColor.
const props = defineProps<{ name: IconName; size?: number; stroke?: number; flat?: boolean }>()
const def = computed<IconDef>(() => ICONS[props.name])
</script>

<template>
  <svg :width="size ?? 24" :height="size ?? 24" viewBox="0 0 24 24" fill="none" aria-hidden="true" class="icon">
    <path v-if="def.f && !flat" :d="def.f" fill="currentColor" fill-opacity="0.2" />
    <path
      v-if="def.s"
      :d="def.s"
      stroke="currentColor"
      :stroke-width="stroke ?? 1.9"
      stroke-linecap="round"
      stroke-linejoin="round"
    />
    <path v-if="def.d" :d="def.d" fill="currentColor" />
  </svg>
</template>

<style scoped>
.icon {
  flex: none;
}
</style>
