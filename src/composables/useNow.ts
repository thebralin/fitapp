import { onBeforeUnmount, onMounted, ref } from 'vue'

/** Текущее время, обновляется несколько раз в секунду. Таймеры считают от меток времени, поэтому переживают сворачивание. */
export function useNow(intervalMs = 200) {
  const now = ref(Date.now())
  let id: number | undefined
  const update = () => (now.value = Date.now())
  onMounted(() => {
    id = window.setInterval(update, intervalMs)
    document.addEventListener('visibilitychange', update)
  })
  onBeforeUnmount(() => {
    clearInterval(id)
    document.removeEventListener('visibilitychange', update)
  })
  return now
}
