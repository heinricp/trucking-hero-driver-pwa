import { defineStore } from 'pinia'

export const useAppStore = defineStore('app', {
  state: () => ({
    darkMode: false as boolean
  }),
  actions: {
    toggleDarkMode() {
      this.darkMode = !this.darkMode
    },
    setDarkMode(value: boolean) {
      this.darkMode = value
    }
  },
  // Persist store across reloads using pinia-plugin-persistedstate
  persist: true
})
