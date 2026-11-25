<script setup lang="ts">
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
  const file = new File([JSON.stringify(data)], name, { type: 'application/json' })
  // На iPhone удобнее отдать файл в меню «Поделиться» (Файлы, Telegram, почта).
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: name })
      toast('Бэкап сохранён', { icon: 'save', tone: 'success' })
      return
    } catch (e) {
      if ((e as Error).name === 'AbortError') return
    }
  }
  const url = URL.createObjectURL(file)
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
      text: 'Текущие данные на этом телефоне будут заменены данными из файла.',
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
    <p class="small muted">Всё хранится только в этом браузере. Делай бэкап раз в неделю — если почистить данные Safari, история пропадёт.</p>
    <div class="grid-2">
      <button type="button" class="btn" @click="doExport"><Icon name="download" :size="20" /> Бэкап</button>
      <button type="button" class="btn" @click="fileInput?.click()"><Icon name="upload" :size="20" /> Восстановить</button>
    </div>
    <input ref="fileInput" type="file" accept="application/json,.json" hidden @change="onFile" />
    <p v-if="error" class="notice error" role="alert">{{ error }}</p>
  </div>
</template>
