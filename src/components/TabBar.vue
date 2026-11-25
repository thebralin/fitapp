<script setup lang="ts">
import { haptic } from '../composables/feedback'
import Icon from './Icon.vue'

const tabs = [
  { to: '/', label: 'Сегодня', icon: 'today' },
  { to: '/plan', label: 'План', icon: 'plan' },
  { to: '/history', label: 'Прогресс', icon: 'history' },
  { to: '/profile', label: 'Профиль', icon: 'profile' },
] as const
</script>

<template>
  <nav class="tabbar" aria-label="Разделы">
    <RouterLink
      v-for="t in tabs"
      :key="t.to"
      :to="t.to"
      class="tab"
      :exact-active-class="t.to === '/' ? 'on' : ''"
      :active-class="t.to === '/' ? '' : 'on'"
      @click="haptic(8)"
    >
      <span class="ico"><Icon :name="t.icon" :size="22" /></span>
      <span class="lbl">{{ t.label }}</span>
    </RouterLink>
  </nav>
</template>

<style scoped>
.tabbar {
  position: fixed;
  left: 50%;
  bottom: calc(var(--safe-bottom) + 10px);
  transform: translateX(-50%);
  width: min(calc(100% - 24px), 440px);
  z-index: 20;
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  height: var(--tabbar-h);
  padding: 6px;
  border-radius: 24px;
  background: color-mix(in srgb, var(--surface) 82%, transparent);
  backdrop-filter: blur(20px) saturate(1.6);
  -webkit-backdrop-filter: blur(20px) saturate(1.6);
  box-shadow: var(--shadow-lg);
  border: 1px solid color-mix(in srgb, var(--line) 70%, transparent);
}
.tab {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 1px;
  border-radius: 18px;
  font-size: 11px;
  font-weight: 600;
  color: var(--muted);
  text-decoration: none;
  transition: color 0.2s;
}
.ico {
  display: grid;
  place-items: center;
  width: 52px;
  height: 30px;
  border-radius: 999px;
  transition:
    background-color 0.25s,
    transform 0.3s var(--ease-spring);
}
.tab:active .ico {
  transform: scale(0.88);
}
.tab.on {
  color: var(--accent);
}
.tab.on .ico {
  background: var(--accent-soft);
  animation: tab-pop 0.35s var(--ease-spring);
}
@keyframes tab-pop {
  from {
    transform: scale(0.7);
  }
}
</style>
