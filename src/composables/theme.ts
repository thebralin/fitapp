import { isTauri } from '@tauri-apps/api/core'
import { getCurrentWindow } from '@tauri-apps/api/window'
import { ref, watch } from 'vue'

/**
 * Тема оформления: режим (система / светлая / тёмная) и акцентный цвет.
 * Настройка относится к устройству, поэтому живёт в localStorage, а не в IndexedDB с профилем.
 * Тот же ключ читает инлайн-скрипт в index.html, чтобы тема применилась до первой отрисовки.
 */

export type ThemeMode = 'system' | 'light' | 'dark'
export type Accent = 'mint' | 'ocean' | 'violet' | 'lime' | 'fuchsia'

export const ACCENTS: { key: Accent; name: string; light: [string, string]; dark: [string, string] }[] = [
  { key: 'mint', name: 'Мята', light: ['#0b7a6b', '#0369a1'], dark: ['#34c3a8', '#22d3ee'] },
  { key: 'ocean', name: 'Океан', light: ['#2563eb', '#7c3aed'], dark: ['#60a5fa', '#818cf8'] },
  { key: 'violet', name: 'Лаванда', light: ['#7c3aed', '#c026d3'], dark: ['#a78bfa', '#f0abfc'] },
  { key: 'lime', name: 'Лайм', light: ['#4d7c0f', '#0f766e'], dark: ['#a3e635', '#4ade80'] },
  { key: 'fuchsia', name: 'Фуксия', light: ['#a21caf', '#e11d48'], dark: ['#e879f9', '#fb7185'] },
]

export const THEME_KEY = 'fitapp:theme'
const BG = { light: '#f2f4f7', dark: '#0b0f14' }

interface Stored {
  mode: ThemeMode
  accent: Accent
}

function read(): Stored {
  try {
    const raw = JSON.parse(localStorage.getItem(THEME_KEY) ?? '{}') as Partial<Stored>
    return {
      mode: raw.mode === 'light' || raw.mode === 'dark' ? raw.mode : 'system',
      accent: ACCENTS.some((a) => a.key === raw.accent) ? raw.accent! : 'mint',
    }
  } catch {
    return { mode: 'system', accent: 'mint' }
  }
}

const initial = read()
export const themeMode = ref<ThemeMode>(initial.mode)
export const accent = ref<Accent>(initial.accent)
/** Итоговая тема с учётом системной настройки. */
export const resolvedTheme = ref<'light' | 'dark'>('light')

const media = typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)') : undefined

function apply() {
  const dark = themeMode.value === 'dark' || (themeMode.value === 'system' && !!media?.matches)
  resolvedTheme.value = dark ? 'dark' : 'light'
  const root = document.documentElement
  root.dataset.theme = resolvedTheme.value
  root.dataset.accent = accent.value
  // Заголовок окна Windows и фон окна (виден при растягивании) — под тему приложения.
  if (isTauri()) {
    const win = getCurrentWindow()
    win.setTheme(themeMode.value === 'system' ? null : resolvedTheme.value).catch(() => {})
    win.setBackgroundColor(BG[resolvedTheme.value]).catch(() => {})
  }
}

export function initTheme() {
  apply()
  media?.addEventListener('change', apply)
  watch([themeMode, accent], () => {
    // Плавная смена темы: на мгновение включаем переходы цвета для всего документа.
    const root = document.documentElement
    root.classList.add('theme-anim')
    apply()
    window.setTimeout(() => root.classList.remove('theme-anim'), 400)
    try {
      localStorage.setItem(THEME_KEY, JSON.stringify({ mode: themeMode.value, accent: accent.value }))
    } catch {
      /* приватный режим — просто не запоминаем */
    }
  })
}
