import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import router from './router'
import { useAppStore } from './stores/app'
import { initPwaInstallListeners } from './composables/usePwaInstall'
import './assets/main.css'

const app = createApp(App)
const pinia = createPinia()

app.use(pinia)
initPwaInstallListeners(useAppStore(pinia))
app.use(router)

app.mount('#app')
