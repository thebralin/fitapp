<script setup lang="ts">
import Icon from './Icon.vue'

const tabs = [
  { to: '/', label: 'Сегодня', icon: 'today' },
  { to: '/plan', label: 'План', icon: 'plan' },
  { to: '/history', label: 'История', icon: 'history' },
  { to: '/profile', label: 'Профиль', icon: 'profile' },
] as const
</script>

<template>
  <nav class="tabbar" aria-label="Разделы">
    <RouterLink v-for="t in tabs" :key="t.to" :to="t.to" class="tab" :exact-active-class="t.to === '/' ? 'on' : ''" :active-class="t.to === '/' ? '' : 'on'">
      <Icon :name="t.icon" :size="22" />
      <span>{{ t.label }}</span>
    </RouterLink>
  </nav>
</template>

<style scoped>
.tabbar {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 10;
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  height: calc(var(--tabbar-h) + var(--safe-bottom));
  padding-bottom: var(--safe-bottom);
  background: color-mix(in srgb, var(--surface) 88%, transparent);
  backdrop-filter: blur(14px);
  -webkit-backdrop-filter: blur(14px);
  border-top: 1px solid var(--line);
}
.tab {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2px;
  font-size: 11px;
  font-weight: 500;
  color: var(--muted);
  text-decoration: none;
}
.tab.on {
  color: var(--accent);
}
</style>
