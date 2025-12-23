import { defineStore } from 'pinia'

export const useAppStore = defineStore('app', {
  state: () => ({
    darkMode: false as boolean,
    isSyncing: false as boolean,
    backgroundSyncStarted: false as boolean
  }),
  actions: {
    toggleDarkMode() {
      this.darkMode = !this.darkMode
    },
    setDarkMode(value: boolean) {
      this.darkMode = value
    },
    setIsSyncing(value: boolean) {
      this.isSyncing = value
    },
    setBackgroundSyncStarted(value: boolean) {
      this.backgroundSyncStarted = value
    }
  },
  // Persist store across reloads using pinia-plugin-persistedstate
  persist: true
})
