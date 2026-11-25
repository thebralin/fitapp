import { ref, watch } from 'vue'

const KEY = 'fitapp:sound'
export const soundOn = ref(readSetting())
watch(soundOn, (v) => {
  try {
    localStorage.setItem(KEY, v ? '1' : '0')
  } catch {
    /* приватный режим — просто не запоминаем */
  }
})

function readSetting(): boolean {
  try {
    return localStorage.getItem(KEY) !== '0'
  } catch {
    return true
  }
}

let ctx: AudioContext | undefined

/**
 * Вызывать из обработчика нажатия: iOS разрешает звук только после жеста.
 * audioSession.type = 'playback' — чтобы сигнал был слышен и при беззвучном режиме (Safari 16.4+).
 */
export function unlockAudio() {
  const nav = navigator as Navigator & { audioSession?: { type: string } }
  if (nav.audioSession) {
    try {
      nav.audioSession.type = 'playback'
    } catch {
      /* не поддерживается */
    }
  }
  if (!ctx) {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    if (!AC) return
    ctx = new AC()
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {})
  // Тихий короткий звук «прогревает» контекст на iOS.
  tone(1, 0.01, 0.0001)
}

function tone(freq: number, durationSec: number, volume = 0.25, delaySec = 0) {
  if (!ctx) return
  const t = ctx.currentTime + delaySec
  const osc = ctx.createOscillator()
  const gain = ctx.createGain()
  osc.type = 'sine'
  osc.frequency.value = freq
  gain.gain.setValueAtTime(0, t)
  gain.gain.linearRampToValueAtTime(volume, t + 0.01)
  gain.gain.exponentialRampToValueAtTime(0.0001, t + durationSec)
  osc.connect(gain).connect(ctx.destination)
  osc.start(t)
  osc.stop(t + durationSec + 0.02)
}

function vibrate(pattern: number | number[]) {
  try {
    navigator.vibrate?.(pattern)
  } catch {
    /* iOS не поддерживает */
  }
}

/** Короткий сигнал обратного отсчёта (3, 2, 1). */
export function tick() {
  if (soundOn.value) tone(880, 0.12)
}

/** Конец таймера. */
export function done() {
  if (soundOn.value) {
    tone(1320, 0.18)
    tone(1320, 0.35, 0.25, 0.22)
  }
  vibrate([200, 100, 200])
}
