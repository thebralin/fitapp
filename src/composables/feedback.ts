import { reactive, ref } from 'vue'
import type { IconName } from '../icons'

/* ---------- Тосты ---------- */

export interface Toast {
  id: number
  text: string
  icon?: IconName
  tone: 'default' | 'success' | 'error'
}

export const toasts = reactive<Toast[]>([])
let toastId = 0

export function toast(text: string, opts: { icon?: IconName; tone?: Toast['tone']; ms?: number } = {}) {
  const t: Toast = { id: ++toastId, text, icon: opts.icon, tone: opts.tone ?? 'default' }
  toasts.push(t)
  window.setTimeout(() => {
    const i = toasts.findIndex((x) => x.id === t.id)
    if (i !== -1) toasts.splice(i, 1)
  }, opts.ms ?? 2600)
}

/* ---------- Диалог подтверждения ---------- */

export interface ConfirmRequest {
  title: string
  text?: string
  ok: string
  cancel: string
  danger: boolean
  icon?: IconName
  resolve: (v: boolean) => void
}

export const confirmRequest = ref<ConfirmRequest>()

/** Замена window.confirm: свой диалог в стиле приложения. */
export function confirmDialog(opts: { title: string; text?: string; ok?: string; cancel?: string; danger?: boolean; icon?: IconName }): Promise<boolean> {
  confirmRequest.value?.resolve(false)
  return new Promise((resolve) => {
    confirmRequest.value = {
      title: opts.title,
      text: opts.text,
      ok: opts.ok ?? 'Да',
      cancel: opts.cancel ?? 'Отмена',
      danger: opts.danger ?? false,
      icon: opts.icon,
      resolve,
    }
  })
}

/* ---------- Тактильный отклик ---------- */

/** Короткая вибрация там, где она есть (Android). Safari на iPhone её не поддерживает — тогда просто ничего. */
export function haptic(pattern: number | number[] = 12) {
  try {
    navigator.vibrate?.(pattern)
  } catch {
    /* не поддерживается */
  }
}
