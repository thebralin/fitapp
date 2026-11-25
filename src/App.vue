<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import TabBar from './components/TabBar.vue'

const route = useRoute()
const showTabs = computed(() => !route.meta.noTabs && route.query.first !== '1')
</script>

<template>
  <RouterView />
  <TabBar v-if="showTabs" />
</template>
