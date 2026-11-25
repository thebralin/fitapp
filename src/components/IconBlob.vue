<script setup lang="ts">
import type { IconName } from '../icons'
import Icon from './Icon.vue'

// Крупная иконка на градиентной «плитке» — для пустых состояний, шагов, отдыха и праздников.
withDefaults(
  defineProps<{ icon: IconName; size?: number; tone?: 'accent' | 'rest' | 'gold' | 'muted' | 'danger'; float?: boolean; sparkles?: boolean }>(),
  { size: 96, tone: 'accent', float: true, sparkles: false },
)
</script>

<template>
  <div class="blob" :class="[tone, { float }]" :style="{ width: `${size}px`, height: `${size}px` }" aria-hidden="true">
    <span class="tile">
      <Icon :name="icon" :size="Math.round(size * 0.5)" :stroke="2" class="glyph" />
    </span>
    <template v-if="sparkles">
      <svg v-for="n in 3" :key="n" class="spark" :class="`s${n}`" viewBox="0 0 24 24">
        <path d="M12 2l2.4 7.6L22 12l-7.6 2.4L12 22l-2.4-7.6L2 12l7.6-2.4z" />
      </svg>
    </template>
  </div>
</template>

<style scoped>
.blob {
  position: relative;
  flex: none;
  display: grid;
  place-items: center;
  --c1: var(--accent);
  --c2: var(--accent-2);
  --on: var(--on-accent);
}
.blob.rest {
  --c1: var(--rest);
  --c2: var(--rest-2);
  --on: var(--on-rest);
}
.blob.gold {
  --c1: #f2b01e;
  --c2: #f2701d;
  --on: #ffffff;
}
.blob.danger {
  --c1: var(--danger);
  --c2: #e8590c;
  --on: #ffffff;
}
.blob.muted {
  --c1: var(--surface-3);
  --c2: var(--surface-2);
  --on: var(--muted);
}
.tile {
  position: absolute;
  inset: 6%;
  display: grid;
  place-items: center;
  border-radius: 32%;
  background:
    radial-gradient(90% 70% at 25% 15%, rgb(255 255 255 / 0.35), transparent 60%),
    linear-gradient(145deg, var(--c1), var(--c2));
  color: var(--on);
  transform: rotate(-6deg);
  box-shadow:
    inset 0 -6px 14px -6px rgb(0 0 0 / 0.25),
    0 18px 36px -16px color-mix(in srgb, var(--c1) 75%, transparent);
}
.muted .tile {
  box-shadow: inset 0 -6px 14px -6px rgb(0 0 0 / 0.08);
}
.glyph {
  transform: rotate(6deg);
}
.float .tile {
  animation: float 4s ease-in-out infinite;
}
@keyframes float {
  0%,
  100% {
    transform: translateY(0) rotate(-6deg);
  }
  50% {
    transform: translateY(-5px) rotate(-2deg);
  }
}
.spark {
  position: absolute;
  width: 18%;
  fill: var(--c1);
  animation: twinkle 2.2s ease-in-out infinite;
}
.s1 {
  top: -6%;
  right: -4%;
}
.s2 {
  bottom: 4%;
  left: -12%;
  width: 13%;
  fill: var(--c2);
  animation-delay: -0.7s;
}
.s3 {
  top: 30%;
  right: -16%;
  width: 10%;
  animation-delay: -1.4s;
}
@keyframes twinkle {
  0%,
  100% {
    transform: scale(0.6) rotate(0);
    opacity: 0.5;
  }
  50% {
    transform: scale(1.1) rotate(45deg);
    opacity: 1;
  }
}
</style>
