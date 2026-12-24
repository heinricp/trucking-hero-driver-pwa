import { defineStore } from 'pinia'
import { ref } from 'vue'
import type { BeforeInstallPromptEvent } from '@/composables/usePwaInstall'

export interface ToastMessage {
  id: number
  message: string
  type: 'success' | 'error' | 'info' | 'warn'
}

export const useAppStore = defineStore('app', () => {
  // Ephemeral in-memory flags (NEVER persisted to localStorage per Guideline 6.2)
  const isSyncing = ref(false)
  const backgroundSyncStarted = ref(false)
  const isOnline = ref(typeof navigator !== 'undefined' ? navigator.onLine : true)
  const lastSyncAt = ref<string | null>(null)
  const toast = ref<ToastMessage | null>(null)
  const deferredInstallPrompt = ref<BeforeInstallPromptEvent | null>(null)
  const isInstalled = ref(false)

  let toastTimer: ReturnType<typeof setTimeout> | null = null

  function resetSyncStatus() {
    isSyncing.value = false
    backgroundSyncStarted.value = false
  }

  function formatSyncTime(date: Date = new Date()): string {
    const hours = String(date.getHours()).padStart(2, '0')
    const minutes = String(date.getMinutes()).padStart(2, '0')
    return `${hours}:${minutes}`
  }

  function setLastSyncAt(date: Date = new Date()) {
    lastSyncAt.value = formatSyncTime(date)
  }

  function setOnline(status: boolean) {
    isOnline.value = status
  }

  function showToast(message: string, type: ToastMessage['type'] = 'info', duration = 3000) {
    if (toastTimer) {
      clearTimeout(toastTimer)
      toastTimer = null
    }

    toast.value = {
      id: Date.now(),
      message,
      type,
    }

    toastTimer = setTimeout(() => {
      toast.value = null
      toastTimer = null
    }, duration)
  }

  function clearToast() {
    if (toastTimer) {
      clearTimeout(toastTimer)
      toastTimer = null
    }
    toast.value = null
  }

  function setDeferredInstallPrompt(prompt: BeforeInstallPromptEvent | null) {
    deferredInstallPrompt.value = prompt
  }

  function setIsInstalled(installed: boolean) {
    isInstalled.value = installed
  }

  return {
    isSyncing,
    backgroundSyncStarted,
    isOnline,
    lastSyncAt,
    toast,
    deferredInstallPrompt,
    isInstalled,
    resetSyncStatus,
    formatSyncTime,
    setLastSyncAt,
    setOnline,
    showToast,
    clearToast,
    setDeferredInstallPrompt,
    setIsInstalled,
  }
})
