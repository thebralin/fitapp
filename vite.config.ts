import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vite'

// Фронтенд для Tauri: `tauri dev` ждёт dev-сервер на этом порту (src-tauri/tauri.conf.json → devUrl).
export default defineConfig({
  plugins: [vue()],
  clearScreen: false,
  server: {
    port: 5173,
    strictPort: true,
    watch: { ignored: ['**/src-tauri/**'] },
  },
  build: {
    // WebView2 — свежий Chromium, можно не транспилировать под старые браузеры.
    target: 'chrome120',
  },
})
