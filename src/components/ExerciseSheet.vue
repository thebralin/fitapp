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
</script>

<template>
  <dialog ref="dialog" class="sheet" @close="emit('close')" @click.self="dialog?.close()">
    <div class="sheet-body stack">
      <div class="spread">
        <h2>{{ ex.def.nameRu }}</h2>
        <button type="button" class="btn ghost" aria-label="Закрыть" @click="dialog?.close()"><Icon name="close" /></button>
      </div>
      <ExerciseImage :ex="ex" animate />
      <p v-if="ex.def.primaryMuscles.length" class="small muted">Работают: {{ musclesRu(ex.def.primaryMuscles) }}</p>

      <section class="stack">
        <h3>Как делать</h3>
        <ol class="steps">
          <li v-for="(s, i) in ex.def.howTo" :key="i">{{ s }}</li>
        </ol>
      </section>

      <section v-if="ex.def.mistakes.length" class="stack">
        <h3>Частые ошибки</h3>
        <ul class="steps">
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
  border-radius: var(--r-lg) var(--r-lg) 0 0;
  background: var(--surface);
  color: var(--ink);
  overflow-y: auto;
  overscroll-behavior: contain;
}
.sheet::backdrop {
  background: rgb(10 15 22 / 0.5);
}
.sheet[open] {
  animation: up 0.22s ease-out;
}
@keyframes up {
  from {
    transform: translateY(40px);
    opacity: 0;
  }
}
.sheet-body {
  padding: 16px var(--gutter) calc(var(--safe-bottom) + 24px);
}
.steps {
  margin: 0;
  padding-left: 20px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
</style>
