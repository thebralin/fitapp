<script setup lang="ts">
import { ref } from 'vue'
import { exportBackup, importBackup } from '../db'
import { isoDate } from '../domain/schedule'

const status = ref('')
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
      status.value = 'Бэкап сохранён'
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
  status.value = 'Бэкап сохранён'
}

async function onFile(e: Event) {
  const file = (e.target as HTMLInputElement).files?.[0]
  if (!file) return
  error.value = ''
  status.value = ''
  try {
    const data = JSON.parse(await file.text())
    if (!confirm('Восстановить из бэкапа? Текущие данные на этом телефоне будут заменены.')) return
    await importBackup(data)
    status.value = 'Данные восстановлены'
  } catch (err) {
    error.value = err instanceof SyntaxError ? 'Файл повреждён или это не JSON' : (err as Error).message
  } finally {
    if (fileInput.value) fileInput.value.value = ''
  }
}
</script>

<template>
  <section class="stack">
    <h2>Данные</h2>
    <p class="small muted">Всё хранится только в этом браузере. Делай бэкап раз в неделю — если почистить данные Safari, история пропадёт.</p>
    <div class="grid-2">
      <button type="button" class="btn" @click="doExport">Сохранить бэкап</button>
      <button type="button" class="btn" @click="fileInput?.click()">Восстановить</button>
    </div>
    <input ref="fileInput" type="file" accept="application/json,.json" hidden @change="onFile" />
    <p v-if="status" class="small muted" role="status">{{ status }}</p>
    <p v-if="error" class="notice error" role="alert">{{ error }}</p>
  </section>
</template>
