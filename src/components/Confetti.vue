<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'

// Праздничный салют на canvas. Без библиотек; при «уменьшить движение» не запускается.
const props = withDefaults(defineProps<{ count?: number; durationMs?: number }>(), { count: 140, durationMs: 3200 })
const canvas = ref<HTMLCanvasElement>()
let raf = 0

interface P {
  x: number
  y: number
  vx: number
  vy: number
  r: number
  w: number
  h: number
  rot: number
  vr: number
  color: string
  shape: 0 | 1
}

onMounted(() => {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const c = canvas.value
  const ctx = c?.getContext('2d')
  if (!c || !ctx) return
  const dpr = Math.min(2, window.devicePixelRatio || 1)
  const W = window.innerWidth
  const H = window.innerHeight
  c.width = W * dpr
  c.height = H * dpr
  ctx.scale(dpr, dpr)

  const css = getComputedStyle(document.documentElement)
  const colors = [css.getPropertyValue('--accent'), css.getPropertyValue('--accent-2'), '#f5c542', '#fb7185', '#60a5fa', '#a3e635'].map((s) => s.trim())

  const parts: P[] = Array.from({ length: props.count }, (_, i) => {
    const fromLeft = i % 2 === 0
    const angle = (fromLeft ? -60 : -120) * (Math.PI / 180) + (Math.random() - 0.5) * 0.9
    const speed = 9 + Math.random() * 9
    return {
      x: fromLeft ? -10 : W + 10,
      y: H * 0.7,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      r: 0,
      w: 6 + Math.random() * 6,
      h: 8 + Math.random() * 8,
      rot: Math.random() * Math.PI,
      vr: (Math.random() - 0.5) * 0.3,
      color: colors[i % colors.length],
      shape: Math.random() < 0.3 ? 1 : 0,
    }
  })

  const start = performance.now()
  const frame = (t: number) => {
    const elapsed = t - start
    ctx.clearRect(0, 0, W, H)
    const fade = Math.max(0, 1 - Math.max(0, elapsed - props.durationMs * 0.6) / (props.durationMs * 0.4))
    for (const p of parts) {
      p.vy += 0.28
      p.vx *= 0.985
      p.vy *= 0.985
      p.x += p.vx
      p.y += p.vy
      p.rot += p.vr
      ctx.save()
      ctx.globalAlpha = fade
      ctx.translate(p.x, p.y)
      ctx.rotate(p.rot)
      ctx.fillStyle = p.color
      if (p.shape) {
        ctx.beginPath()
        ctx.arc(0, 0, p.w / 2, 0, Math.PI * 2)
        ctx.fill()
      } else {
        // «Переворот» конфетти в воздухе — сжимаем по одной оси.
        ctx.fillRect(-p.w / 2, (-p.h / 2) * Math.cos(p.rot * 2), p.w, p.h * Math.cos(p.rot * 2))
      }
      ctx.restore()
    }
    if (elapsed < props.durationMs) raf = requestAnimationFrame(frame)
    else ctx.clearRect(0, 0, W, H)
  }
  raf = requestAnimationFrame(frame)
})
onBeforeUnmount(() => cancelAnimationFrame(raf))
</script>

<template>
  <canvas ref="canvas" class="confetti" aria-hidden="true" />
</template>

<style scoped>
.confetti {
  position: fixed;
  inset: 0;
  width: 100vw;
  height: 100dvh;
  pointer-events: none;
  z-index: 90;
}
</style>
