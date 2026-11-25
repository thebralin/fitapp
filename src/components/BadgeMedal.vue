<script setup lang="ts">
import type { IconName } from '../icons'
import Icon from './Icon.vue'

// Медаль достижения: шестигранник со своим цветом. Закрытые — серые, с замком.
withDefaults(defineProps<{ icon: IconName; colors: [string, string]; got: boolean; size?: number }>(), { size: 56 })
const gid = `bm-${Math.random().toString(36).slice(2, 8)}`
// Шестигранник «на ребре», скругление — толстой обводкой того же цвета.
const HEX = 'M50 8 L86 29 L86 71 L50 92 L14 71 L14 29 Z'
</script>

<template>
  <span class="medal" :class="{ got }" :style="{ width: `${size}px`, height: `${size}px` }" aria-hidden="true">
    <svg viewBox="0 0 100 100" class="shape">
      <defs>
        <linearGradient :id="gid" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" :stop-color="colors[0]" />
          <stop offset="1" :stop-color="colors[1]" />
        </linearGradient>
      </defs>
      <template v-if="got">
        <path :d="HEX" :fill="`url(#${gid})`" :stroke="`url(#${gid})`" stroke-width="14" stroke-linejoin="round" />
        <path :d="HEX" fill="none" stroke="#fff" stroke-opacity="0.35" stroke-width="2.5" stroke-linejoin="round" transform="translate(50 50) scale(0.8) translate(-50 -50)" />
        <path d="M14 29 L50 8 L86 29 L86 45 Q50 30 14 45 Z" fill="#fff" fill-opacity="0.16" />
      </template>
      <path v-else :d="HEX" class="locked" stroke-width="3" stroke-dasharray="7 6" stroke-linejoin="round" />
    </svg>
    <Icon :name="icon" :size="Math.round(size * 0.44)" :stroke="2.1" class="glyph" />
    <span v-if="!got" class="lock"><Icon name="lock" :size="Math.round(size * 0.24)" :stroke="2.2" flat /></span>
  </span>
</template>

<style scoped>
.medal {
  position: relative;
  display: grid;
  place-items: center;
  flex: none;
}
.shape {
  position: absolute;
  inset: 0;
  overflow: visible;
}
.got .shape {
  filter: drop-shadow(0 6px 10px rgb(0 0 0 / 0.18));
}
.locked {
  fill: var(--surface-2);
  stroke: var(--surface-3);
}
.glyph {
  position: relative;
  color: var(--faint);
}
.got .glyph {
  color: #fff;
  filter: drop-shadow(0 1px 1px rgb(0 0 0 / 0.2));
}
.lock {
  position: absolute;
  right: -2px;
  bottom: 0;
  display: grid;
  place-items: center;
  padding: 3px;
  border-radius: 50%;
  background: var(--surface);
  color: var(--muted);
  box-shadow: var(--shadow-sm);
}
</style>
