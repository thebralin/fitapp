<script setup lang="ts">
import { invoke, isTauri } from '@tauri-apps/api/core'
import { ref } from 'vue'
import { confirmDialog, toast } from '../composables/feedback'
import { exportBackup, importBackup } from '../db'
import { isoDate } from '../domain/schedule'
import Icon from './Icon.vue'

const error = ref('')
const fileInput = ref<HTMLInputElement>()

async function doExport() {
  error.value = ''
  const data = await exportBackup()
  const name = `fitapp-backup-${isoDate()}.json`
  const contents = JSON.stringify(data)
  // В приложении — системный диалог «Сохранить как» (src-tauri/src/lib.rs).
  if (isTauri()) {
    try {
      const saved = await invoke<boolean>('save_text_file', { name, contents })
      if (saved) toast('Бэкап сохранён', { icon: 'save', tone: 'success' })
    } catch (e) {
      error.value = String(e)
    }
    return
  }
  // В браузере (npm run dev) — обычное скачивание.
  const url = URL.createObjectURL(new Blob([contents], { type: 'application/json' }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
  toast('Бэкап сохранён', { icon: 'save', tone: 'success' })
}

async function onFile(e: Event) {
  const file = (e.target as HTMLInputElement).files?.[0]
  if (!file) return
  error.value = ''
  try {
    const data = JSON.parse(await file.text())
    const ok = await confirmDialog({
      icon: 'refresh',
      title: 'Восстановить из бэкапа?',
      text: 'Текущие данные на этом компьютере будут заменены данными из файла.',
      ok: 'Восстановить',
      danger: true,
    })
    if (!ok) return
    await importBackup(data)
    toast('Данные восстановлены', { icon: 'check', tone: 'success' })
  } catch (err) {
    error.value = err instanceof SyntaxError ? 'Файл повреждён или это не JSON' : (err as Error).message
  } finally {
    if (fileInput.value) fileInput.value.value = ''
  }
}
</script>

<template>
  <div class="stack">
    <p class="small muted">Всё хранится только на этом компьютере. Делай бэкап раз в неделю — им же можно перенести данные на другой компьютер.</p>
    <div class="grid-2">
      <button type="button" class="btn" @click="doExport"><Icon name="download" :size="20" /> Бэкап</button>
      <button type="button" class="btn" @click="fileInput?.click()"><Icon name="upload" :size="20" /> Восстановить</button>
    </div>
    <input ref="fileInput" type="file" accept="application/json,.json" hidden @change="onFile" />
    <p v-if="error" class="notice error" role="alert">{{ error }}</p>
  </div>
</template>
