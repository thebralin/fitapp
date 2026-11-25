<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import AppOverlays from './components/AppOverlays.vue'
import TabBar from './components/TabBar.vue'

const route = useRoute()
const showTabs = computed(() => !route.meta.noTabs && route.query.first !== '1')
</script>

<template>
  <RouterView v-slot="{ Component, route: r }">
    <Transition name="page" mode="out-in">
      <component :is="Component" :key="r.path" />
    </Transition>
  </RouterView>
  <Transition name="tabbar">
    <TabBar v-if="showTabs" />
  </Transition>
  <AppOverlays />
</template>

<style>
.tabbar-enter-active,
.tabbar-leave-active {
  transition:
    transform 0.35s var(--ease-out),
    opacity 0.25s;
}
.tabbar-enter-from,
.tabbar-leave-to {
  opacity: 0;
  transform: translate(-50%, 30px) !important;
}
</style>
