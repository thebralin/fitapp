import { onBeforeUnmount, onMounted } from 'vue'

/** Не даём экрану погаснуть, пока открыт экран тренировки. */
export function useWakeLock() {
  let lock: WakeLockSentinel | undefined

  async function request() {
    if (document.visibilityState !== 'visible' || !('wakeLock' in navigator)) return
    try {
      lock = await navigator.wakeLock.request('screen')
    } catch {
      /* отказ (например, режим энергосбережения) — не критично */
    }
  }
  const onVisible = () => {
    if (document.visibilityState === 'visible') request()
  }

  onMounted(() => {
    request()
    document.addEventListener('visibilitychange', onVisible)
  })
  onBeforeUnmount(() => {
    document.removeEventListener('visibilitychange', onVisible)
    lock?.release().catch(() => {})
  })
}
