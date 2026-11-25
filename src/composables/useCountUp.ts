import { onBeforeUnmount, ref, watch, type Ref } from 'vue'

/** Число, которое «набегает» от 0 до значения — для итогов тренировки и статистики. */
export function useCountUp(target: Ref<number>, durationMs = 900, delayMs = 0) {
  const value = ref(0)
  let raf = 0
  const reduce = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

  function run(to: number) {
    cancelAnimationFrame(raf)
    if (reduce || to === 0) {
      value.value = to
      return
    }
    const from = value.value
    const start = performance.now() + delayMs
    const step = (t: number) => {
      const p = Math.min(1, Math.max(0, (t - start) / durationMs))
      const eased = 1 - Math.pow(1 - p, 3)
      value.value = Math.round(from + (to - from) * eased)
      if (p < 1) raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
  }

  watch(target, run, { immediate: true })
  onBeforeUnmount(() => cancelAnimationFrame(raf))
  return value
}
