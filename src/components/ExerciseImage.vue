<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { imageUrl } from '../domain/exercise-db'
import type { ExerciseView } from '../composables/usePlan'
import Icon from './Icon.vue'

const props = defineProps<{ ex: ExerciseView; animate?: boolean }>()

// Два кадра из базы (начало и конец движения) чередуем — получается подсказка, как двигаться.
const frame = ref(0)
let timer: number | undefined
onMounted(() => {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
  if (props.animate && !reduce && props.ex.images.length > 1) {
    timer = window.setInterval(() => (frame.value = (frame.value + 1) % props.ex.images.length), 1100)
  }
})
onBeforeUnmount(() => clearInterval(timer))

// SVG из плана уже проверен при импорте; через <img> он не может выполнить код.
// Фото не загрузилось (офлайн и ещё не в кэше, или база не скачана) — показываем заглушку вместо битой картинки.
const broken = ref(false)

const svgUrl = computed(() => (props.ex.def.svg ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(props.ex.def.svg)}` : ''))
</script>

<template>
  <div class="ex-img" :class="{ svg: !!svgUrl && (!ex.images.length || broken) }">
    <template v-if="ex.images.length && !broken">
      <img
        v-for="(src, i) in ex.images"
        :key="src"
        :src="imageUrl(src)"
        :alt="i === 0 ? ex.def.nameRu : ''"
        :class="{ on: i === frame }"
        loading="lazy"
        decoding="async"
        @error="broken = true"
      />
    </template>
    <img v-else-if="svgUrl" :src="svgUrl" :alt="ex.def.nameRu" class="on" />
    <span v-else class="placeholder" aria-hidden="true"><Icon name="dumbbell" class="ph-icon" /></span>
  </div>
</template>

<style scoped>
.ex-img {
  position: relative;
  aspect-ratio: 4 / 3;
  border-radius: var(--r);
  overflow: hidden;
  /* Фото из базы на белом фоне — в тёмной теме чуть приглушаем, чтобы не слепило. */
  background: #fff;
  isolation: isolate;
  container-type: inline-size;
}
.ex-img img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: contain;
  opacity: 0;
  transition: opacity 0.25s;
}
.ex-img img.on {
  opacity: 1;
}
:root[data-theme='dark'] .ex-img:not(.svg) img {
  filter: brightness(0.92);
}
/* Схемы рисуются currentColor: на тёмной теме инвертируем фон и линии. */
.ex-img.svg {
  background: var(--surface-2);
}
:root[data-theme='dark'] .ex-img.svg img {
  filter: invert(1);
}
.placeholder {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  align-content: center;
  gap: 2px;
  font-weight: 700;
  color: var(--muted);
  background: linear-gradient(135deg, var(--accent-soft), var(--surface-2));
}
.ph-icon {
  width: clamp(20px, 30cqi, 64px);
  height: auto;
  color: var(--accent);
  opacity: 0.7;
}
</style>
