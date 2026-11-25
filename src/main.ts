import { createApp } from 'vue'
import './style.css'
import App from './App.vue'
import { router } from './router'

// Просим браузер не вычищать IndexedDB при нехватке места.
navigator.storage?.persist?.().catch(() => {})

createApp(App).use(router).mount('#app')
