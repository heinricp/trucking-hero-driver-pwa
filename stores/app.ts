import { defineStore } from 'pinia'

export const useAppStore = defineStore('app', {
  state: () => ({
    darkMode: false as boolean,
    isSyncing: false as boolean,
    syncProgress: 0 as number,
    syncStatusText: '' as string,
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
    setSyncProgress(value: number) {
      this.syncProgress = value
    },
    setSyncStatusText(value: string) {
      this.syncStatusText = value
    },
    setBackgroundSyncStarted(value: boolean) {
      this.backgroundSyncStarted = value
    }
  },
  // Persist store across reloads using pinia-plugin-persistedstate
  persist: true
})
