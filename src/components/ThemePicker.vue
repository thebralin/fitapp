<script setup lang="ts">
import { haptic } from '../composables/feedback'
import { ACCENTS, accent, resolvedTheme, themeMode, type Accent, type ThemeMode } from '../composables/theme'
import Icon from './Icon.vue'

const MODES: { key: ThemeMode; label: string; icon: 'auto' | 'sun' | 'moon' }[] = [
  { key: 'system', label: 'Авто', icon: 'auto' },
  { key: 'light', label: 'Светлая', icon: 'sun' },
  { key: 'dark', label: 'Тёмная', icon: 'moon' },
]

function setMode(m: ThemeMode) {
  themeMode.value = m
  haptic(8)
}
function setAccent(a: Accent) {
  accent.value = a
  haptic(8)
}
</script>

<template>
  <div class="theme stack">
    <div class="segmented" role="group" aria-label="Тема">
      <button v-for="m in MODES" :key="m.key" type="button" :aria-pressed="themeMode === m.key" @click="setMode(m.key)">
        <Icon :name="m.icon" :size="18" /> {{ m.label }}
      </button>
    </div>
    <div class="swatches" role="group" aria-label="Цвет акцента">
      <button
        v-for="a in ACCENTS"
        :key="a.key"
        type="button"
        class="swatch"
        :aria-pressed="accent === a.key"
        :aria-label="a.name"
        @click="setAccent(a.key)"
      >
        <span
          class="dot"
          :style="{ background: `linear-gradient(135deg, ${a[resolvedTheme][0]}, ${a[resolvedTheme][1]})` }"
        >
          <Icon v-if="accent === a.key" name="check" :size="20" :stroke="2.6" />
        </span>
        <span class="tiny">{{ a.name }}</span>
      </button>
    </div>
  </div>
</template>

<style scoped>
.swatches {
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  gap: 6px;
}
.swatch {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  padding: 6px 0;
  border: 0;
  background: none;
  color: var(--muted);
  font: inherit;
  cursor: pointer;
}
.swatch[aria-pressed='true'] {
  color: var(--ink);
  font-weight: 600;
}
.dot {
  width: 44px;
  height: 44px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  color: #fff;
  box-shadow: inset 0 0 0 1px rgb(0 0 0 / 0.06);
  transition: transform 0.3s var(--ease-spring);
}
:root[data-theme='dark'] .dot {
  color: #0b0f14;
}
.swatch:active .dot {
  transform: scale(0.88);
}
.swatch[aria-pressed='true'] .dot {
  transform: scale(1.06);
  box-shadow:
    0 0 0 3px var(--surface),
    0 0 0 5px var(--accent);
}
</style>
