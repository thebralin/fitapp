<script setup lang="ts">
import { nextTick, ref, watch } from 'vue'
import { confirmRequest, toasts } from '../composables/feedback'
import Icon from './Icon.vue'
import IconBlob from './IconBlob.vue'

// Тосты и диалог подтверждения — один экземпляр на всё приложение.
const dialog = ref<HTMLDialogElement>()

watch(confirmRequest, async (r) => {
  await nextTick()
  if (r && !dialog.value?.open) dialog.value?.showModal()
})

function answer(v: boolean) {
  const r = confirmRequest.value
  confirmRequest.value = undefined
  dialog.value?.close()
  r?.resolve(v)
}
</script>

<template>
  <div class="toasts" aria-live="polite">
    <TransitionGroup name="toast">
      <div v-for="t in toasts" :key="t.id" class="toast" :class="t.tone" role="status">
        <Icon v-if="t.icon" :name="t.icon" :size="20" />
        <span>{{ t.text }}</span>
      </div>
    </TransitionGroup>
  </div>

  <dialog ref="dialog" class="confirm" @cancel.prevent="answer(false)" @click.self="answer(false)">
    <div v-if="confirmRequest" class="confirm-body">
      <IconBlob v-if="confirmRequest.icon" :icon="confirmRequest.icon" :size="72" :tone="confirmRequest.danger ? 'danger' : 'accent'" :float="false" class="big-icon" />
      <h2>{{ confirmRequest.title }}</h2>
      <p v-if="confirmRequest.text" class="muted">{{ confirmRequest.text }}</p>
      <div class="actions">
        <button type="button" class="btn block" :class="confirmRequest.danger ? 'danger' : 'primary'" @click="answer(true)">
          {{ confirmRequest.ok }}
        </button>
        <button type="button" class="btn block" @click="answer(false)">{{ confirmRequest.cancel }}</button>
      </div>
    </div>
  </dialog>
</template>

<style scoped>
.toasts {
  position: fixed;
  top: calc(var(--safe-top) + 12px);
  left: 0;
  right: 0;
  z-index: 100;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  pointer-events: none;
  padding: 0 var(--gutter);
}
.toast {
  display: flex;
  align-items: center;
  gap: 10px;
  max-width: 420px;
  padding: 12px 18px;
  border-radius: 999px;
  background: var(--ink);
  color: var(--bg);
  font-size: 15px;
  font-weight: 600;
  box-shadow: var(--shadow-lg);
}
.toast.success {
  background: linear-gradient(135deg, var(--accent), var(--accent-2));
  color: var(--on-accent);
}
.toast.error {
  background: var(--danger);
  color: #fff;
}
.toast-enter-active {
  transition:
    transform 0.4s var(--ease-spring),
    opacity 0.3s;
}
.toast-leave-active {
  transition:
    transform 0.25s,
    opacity 0.25s;
}
.toast-enter-from {
  transform: translateY(-24px) scale(0.9);
  opacity: 0;
}
.toast-leave-to {
  transform: translateY(-12px);
  opacity: 0;
}

.confirm {
  width: min(calc(100% - 32px), 400px);
  padding: 0;
  border: 0;
  border-radius: var(--r-xl);
  background: var(--surface);
  color: var(--ink);
  box-shadow: var(--shadow-lg);
}
.confirm[open] {
  animation: pop 0.3s var(--ease-spring);
}
.confirm::backdrop {
  background: rgb(5 8 12 / 0.55);
  backdrop-filter: blur(3px);
}
.confirm-body {
  padding: 24px 20px 20px;
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 10px;
}
.big-icon {
  margin-bottom: 6px;
}
.actions {
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: 100%;
  margin-top: 10px;
}
</style>
