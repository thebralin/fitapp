<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { musclesRu, type ExerciseView } from '../composables/usePlan'
import ExerciseImage from './ExerciseImage.vue'
import Icon from './Icon.vue'

defineProps<{ ex: ExerciseView }>()
const emit = defineEmits<{ close: [] }>()

const dialog = ref<HTMLDialogElement>()
onMounted(() => {
  dialog.value?.showModal()
  document.documentElement.style.overflow = 'hidden'
})
onBeforeUnmount(() => (document.documentElement.style.overflow = ''))

// Закрытие свайпом вниз за «ручку» или заголовок.
const dragY = ref(0)
let startY: number | undefined
function onStart(e: TouchEvent) {
  startY = e.touches[0].clientY
}
function onMove(e: TouchEvent) {
  if (startY === undefined) return
  dragY.value = Math.max(0, e.touches[0].clientY - startY)
}
function onEnd() {
  if (dragY.value > 90) dialog.value?.close()
  dragY.value = 0
  startY = undefined
}
</script>

<template>
  <dialog
    ref="dialog"
    class="sheet"
    :style="dragY ? { transform: `translateY(${dragY}px)`, transition: 'none' } : undefined"
    @close="emit('close')"
    @click.self="dialog?.close()"
  >
    <div class="grab" @touchstart.passive="onStart" @touchmove.passive="onMove" @touchend="onEnd">
      <span class="handle" aria-hidden="true" />
      <div class="spread head">
        <h2>{{ ex.def.nameRu }}</h2>
        <button type="button" class="icon-btn flat" aria-label="Закрыть" @click="dialog?.close()"><Icon name="close" /></button>
      </div>
    </div>
    <div class="sheet-body stack">
      <ExerciseImage :ex="ex" animate class="hero-img" />
      <div v-if="ex.def.primaryMuscles.length" class="chips muscles">
        <span class="pill accent"><Icon name="target" :size="16" /> {{ musclesRu(ex.def.primaryMuscles) }}</span>
      </div>

      <section class="stack">
        <h3>Как делать</h3>
        <ol class="steps">
          <li v-for="(s, i) in ex.def.howTo" :key="i"><span class="n num">{{ i + 1 }}</span><span>{{ s }}</span></li>
        </ol>
      </section>

      <section v-if="ex.def.mistakes.length" class="stack mistakes">
        <h3 class="row warn-h"><Icon name="alert" :size="20" /> Частые ошибки</h3>
        <ul>
          <li v-for="(s, i) in ex.def.mistakes" :key="i">{{ s }}</li>
        </ul>
      </section>
    </div>
  </dialog>
</template>

<style scoped>
.sheet {
  width: 100%;
  max-width: 560px;
  max-height: 92dvh;
  margin: auto auto 0;
  padding: 0;
  border: 0;
  border-radius: var(--r-xl) var(--r-xl) 0 0;
  background: var(--surface);
  color: var(--ink);
  overflow-y: auto;
  overscroll-behavior: contain;
  transition: transform 0.25s var(--ease-out);
}
.sheet::backdrop {
  background: rgb(5 8 12 / 0.55);
  backdrop-filter: blur(3px);
}
.sheet[open] {
  animation: up 0.35s var(--ease-out);
}
@keyframes up {
  from {
    transform: translateY(100%);
  }
}
.grab {
  position: sticky;
  top: 0;
  z-index: 1;
  padding: 8px var(--gutter) 4px;
  background: var(--surface);
}
.handle {
  display: block;
  width: 40px;
  height: 5px;
  margin: 0 auto 6px;
  border-radius: 3px;
  background: var(--surface-3);
}
.head h2 {
  font-size: 22px;
}
.sheet-body {
  padding: 4px var(--gutter) calc(var(--safe-bottom) + 28px);
  gap: 18px;
}
.hero-img {
  border-radius: var(--r-lg);
}
.steps {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.steps li {
  display: grid;
  grid-template-columns: 28px 1fr;
  gap: 10px;
  align-items: start;
}
.steps .n {
  display: grid;
  place-items: center;
  width: 28px;
  height: 28px;
  border-radius: 50%;
  background: var(--accent-soft);
  color: var(--accent-ink);
  font-weight: 700;
  font-size: 16px;
}
.mistakes {
  padding: 14px 16px;
  border-radius: var(--r-lg);
  background: var(--rest-soft);
}
.warn-h {
  gap: 8px;
  color: var(--rest);
}
.mistakes ul {
  margin: 0;
  padding-left: 18px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
</style>
