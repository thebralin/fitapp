import { createApp } from 'vue'
import './style.css'
import App from './App.vue'
import { initTheme } from './composables/theme'
import { router } from './router'

// Просим браузер не вычищать IndexedDB при нехватке места.
navigator.storage?.persist?.().catch(() => {})

initTheme()
createApp(App).use(router).mount('#app')
