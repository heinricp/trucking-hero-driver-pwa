<template>
  <div class="app-root min-h-screen bg-[var(--background-color)] text-[var(--text-color)]">
    <router-view />
    <div
      v-if="appStore.toast"
      class="toast-container fixed bottom-4 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-lg shadow-lg text-white font-medium transition-all"
      :class="{
        'bg-green-600': appStore.toast.type === 'success',
        'bg-red-600': appStore.toast.type === 'error',
        'bg-blue-600': appStore.toast.type === 'info',
        'bg-amber-600': appStore.toast.type === 'warn',
      }"
    >
      {{ appStore.toast.message }}
    </div>
  </div>
</template>

<script setup lang="ts">
import { onMounted, onUnmounted } from 'vue'
import { useAppStore } from './stores/app'
import { initDatabase, db } from './db'
import { syncService } from './services/syncService'

const appStore = useAppStore()
let periodicSyncTimer: ReturnType<typeof setInterval> | null = null

function formatScheduledTime(offsetMs: number): string {
  return new Date(Date.now() + offsetMs).toLocaleTimeString()
}

// Un-awaited non-blocking Service Worker boot (Guideline 6.1)
async function initServiceWorkerBackgroundSync() {
  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
    try {
      const reg = await navigator.serviceWorker.register('/sw.js', { scope: '/' })
      console.log('[DEBUG_LOG] Service worker registered:', reg.scope)
    } catch (err) {
      console.warn('[DEBUG_LOG] Service worker registration failed or dev SSL bypass:', err)
    }
  }
}

onMounted(async () => {
  // 1. Reset reactive in-memory sync status (Guideline 6.2)
  appStore.resetSyncStatus()

  // 2. Initialize database & clean legacy IndexedDB
  await initDatabase()

  // 3. Register Event Listeners & Timers BEFORE starting any initial sync (Guideline 6.1)
  const handleOnline = () => {
    appStore.setOnline(true)
    void syncService.runFullSync('online_event')
  }

  const handleOffline = () => {
    appStore.setOnline(false)
  }

  const handleVisibilityChange = () => {
    if (document.visibilityState === 'visible' && navigator.onLine) {
      void syncService.runFullSync('visibility_visible')
    }
  }

  window.addEventListener('online', handleOnline)
  window.addEventListener('offline', handleOffline)
  document.addEventListener('visibilitychange', handleVisibilityChange)

  // 10-minute periodic timer
  const TEN_MINUTES_MS = 10 * 60 * 1000
  const nextSyncTime = formatScheduledTime(TEN_MINUTES_MS)
  const startLog = `Periodic sync timer started. Next sync scheduled for approx. ${nextSyncTime}`
  console.log(`[DEBUG_LOG] ${startLog}`)
  void db.logEvent('info', 'sync', startLog)

  periodicSyncTimer = setInterval(() => {
    const nextTime = formatScheduledTime(TEN_MINUTES_MS)
    const periodicLog = `Starting periodic 10-minute sync. Next sync scheduled for approx. ${nextTime}`
    console.log(`[DEBUG_LOG] ${periodicLog}`)
    void db.logEvent('info', 'sync', periodicLog)
    void syncService.runFullSync('periodic_interval')
  }, TEN_MINUTES_MS)

  // 4. Non-blocking un-awaited SW registration (Guideline 6.1)
  void initServiceWorkerBackgroundSync()

  // 5. Initial sync on startup (Guideline 6.1)
  const startupLog = 'Running initial sync on startup'
  console.log(`[DEBUG_LOG] ${startupLog}`)
  void db.logEvent('info', 'sync', startupLog)
  void syncService.runFullSync('startup')
})

onUnmounted(() => {
  if (periodicSyncTimer) {
    clearInterval(periodicSyncTimer)
    periodicSyncTimer = null
  }
})
</script>
