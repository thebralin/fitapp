<script setup lang="ts">
// Небольшой набор иконок линиями, 24×24.
defineProps<{ name: keyof typeof paths; size?: number }>()
</script>

<script lang="ts">
const paths = {
  today: 'M4 7h16M4 7v12h16V7M4 7l1-3h14l1 3M9 12h6',
  plan: 'M5 4h14v16H5zM9 9h6M9 13h6M9 17h3',
  history: 'M4 12a8 8 0 1 0 3-6.2M4 4v4h4M12 8v4l3 2',
  profile: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 20c1.5-4 4.5-6 8-6s6.5 2 8 6',
  back: 'M15 5l-7 7 7 7',
  close: 'M6 6l12 12M18 6L6 18',
  play: 'M8 5l11 7-11 7z',
  pause: 'M8 5v14M16 5v14',
  check: 'M5 12l5 5 9-10',
  skip: 'M6 5l8 7-8 7M18 5v14',
  swap: 'M7 7h11l-3-3M17 17H6l3 3',
  info: 'M12 11v6M12 7.5v.5M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z',
  copy: 'M9 9h10v11H9zM5 15V4h10',
  paste: 'M9 4h6v3H9zM7 5H5v16h14V5h-2',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  sound: 'M4 10v4h4l5 4V6L8 10zM16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11',
  mute: 'M4 10v4h4l5 4V6L8 10zM16 9l6 6M22 9l-6 6',
  flame: 'M12 21c4 0 7-3 7-7 0-5-5-7-6-11-2 3-3 5-3 7-1-1-2-2-2-4-2 2-3 5-3 8 0 4 3 7 7 7z',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2',
  download: 'M12 4v11M7 10l5 5 5-5M5 20h14',
  upload: 'M12 20V9M7 14l5-5 5 5M5 4h14',
} as const
</script>

<template>
  <svg
    :width="size ?? 24"
    :height="size ?? 24"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="1.8"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <path :d="paths[name]" />
  </svg>
</template>
