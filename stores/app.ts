import { defineStore } from 'pinia'

export const useAppStore = defineStore('app', {
  state: () => ({
    darkMode: false as boolean,
    isSyncing: false as boolean,
    syncProgress: 0 as number,
    syncStatusText: '' as string,
    backgroundSyncStarted: false as boolean,
    toast: {
      show: false as boolean,
      message: '' as string,
      type: 'info' as 'info' | 'success' | 'error' | 'warning'
    },
    deferredPrompt: null as any,
    canInstall: false as boolean,
    isInstalled: false as boolean
  }),
  actions: {
    showToast(message: string, type: 'info' | 'success' | 'error' | 'warning' = 'info') {
      this.toast.message = message
      this.toast.type = type
      this.toast.show = true
      
      // Auto-hide after 5 seconds
      setTimeout(() => {
        if (this.toast.message === message) {
          this.toast.show = false
        }
      }, 5000)
    },
    hideToast() {
      this.toast.show = false
    },
    toggleDarkMode() {
      this.darkMode = !this.darkMode
    },
    setDarkMode(value: boolean) {
      this.darkMode = value
    },
    setIsSyncing(value: boolean) {
      this.isSyncing = value
    },
    resetSyncStatus() {
      this.isSyncing = false
      this.syncProgress = 0
      this.syncStatusText = ''
    },
    setSyncProgress(value: number) {
      this.syncProgress = value
    },
    setSyncStatusText(value: string) {
      this.syncStatusText = value
    },
    setBackgroundSyncStarted(value: boolean) {
      this.backgroundSyncStarted = value
    },
    setDeferredPrompt(prompt: any) {
      this.deferredPrompt = prompt
      this.canInstall = !!prompt
    },
    setCanInstall(value: boolean) {
      this.canInstall = value
    },
    setIsInstalled(value: boolean) {
      this.isInstalled = value
    }
  },
  // Persist store across reloads using pinia-plugin-persistedstate
  persist: {
    pick: ['darkMode', 'backgroundSyncStarted']
  }
})
