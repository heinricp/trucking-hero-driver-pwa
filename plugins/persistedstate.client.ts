import { defineNuxtPlugin } from '#app'
import piniaPluginPersistedstate from 'pinia-plugin-persistedstate'

export default defineNuxtPlugin((nuxtApp) => {
  // Ensure Pinia is available and register the persisted state plugin (client-only)
  const pinia = nuxtApp.$pinia
  if (pinia && typeof pinia.use === 'function') {
    pinia.use(piniaPluginPersistedstate)
  }
})
