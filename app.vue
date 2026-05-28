<template>
  <div class="app-layout">
    <NuxtPwaManifest />
    <Toast />
    
    <!-- Global Sync Progress Bar -->
    <div v-if="appStore.isSyncing && appStore.syncProgress > 0" class="sync-progress-container">
      <div class="sync-progress-bar" :style="{ width: appStore.syncProgress + '%' }"></div>
      <div class="sync-status-text">{{ appStore.syncStatusText }} {{ appStore.syncProgress }}%</div>
    </div>

    <div :class="['main-content', { 'no-padding': isAuthPage }]">
      <NuxtPage />
    </div>
  </div>
</template>

<style>
.app-layout {
  min-height: 100vh;
  display: flex;
  flex-direction: column;
  background-color: var(--background-color);
  color: var(--text-color);
  transition: background-color 0.3s, color 0.3s;
}

.main-content {
  flex: 1;
}

.main-content:not(.no-padding) {
  padding-top: 0;
}

.sync-progress-container {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  height: 4px;
  background: #e5e7eb;
  z-index: 9999;
}

.sync-progress-bar {
  height: 100%;
  background: #3b82f6;
  transition: width 0.3s ease;
}

.sync-status-text {
  position: absolute;
  top: 4px;
  right: 8px;
  font-size: 10px;
  background: var(--card-background);
  opacity: 0.9;
  padding: 2px 4px;
  border-radius: 4px;
  color: var(--primary-color);
  pointer-events: none;
  border: 1px solid var(--border-color);
}
</style>

<script setup lang="ts">
import { onMounted } from 'vue'
import pkg from 'dexie'
const { Dexie } = pkg
import { useWakeLock } from '@vueuse/core'
import { useAppStore } from '~/stores/app'
import { bootstrapAfterLogin } from '~/composables/useBootstrap'
import { useDarkMode } from '~/composables/useDarkMode'

const appStore = useAppStore()
const { request: requestWakeLock } = useWakeLock()
const { loadPreference } = useDarkMode()
const route = useRoute()

const isAuthPage = computed(() => {
  const excludedPaths = ['/login', '/auth/verify']
  return excludedPaths.includes(route.path)
})

onMounted(async () => {
  // 0. Reset stuck sync state on boot
  appStore.resetSyncStatus()
  
  // Load dark mode preference
  await loadPreference()

  // Capture PWA install prompt
  if (process.client) {
    window.addEventListener('beforeinstallprompt', (e: any) => {
      // Prevent the mini-infobar from appearing on mobile
      e.preventDefault()
      // Stash the event so it can be triggered later.
      appStore.setDeferredPrompt(e)
    })

    window.addEventListener('appinstalled', () => {
      // Clear the deferredPrompt so it can be garbage collected
      appStore.setDeferredPrompt(null)
      appStore.setIsInstalled(true)
      console.log('PWA was installed')
    })

    // Check if already installed in standalone mode
    if (window.matchMedia('(display-mode: standalone)').matches || (window.navigator as any).standalone === true) {
      appStore.setIsInstalled(true)
    }

    // Connectivity listeners
    window.addEventListener('online', async () => {
      await log('info', 'Device is back online.')
    })
    window.addEventListener('offline', async () => {
      await log('info', 'Device has gone offline.')
    })
  }

  // 1. Clean up legacy IndexedDB if it exists
  if (process.client) {
    try {
      const dbName = 'TruckingHeroDB'
      const exists = await Dexie.exists(dbName)
      if (exists) {
        console.log(`Deleting legacy database: ${dbName}`)
        await Dexie.delete(dbName)
      }
    } catch (e) {
      console.error('Failed to cleanup legacy DB:', e)
    }

    // 2. Bootstrap if logged in
    if (localStorage.getItem('hero_token')) {
      await log('debug', 'Initializing app from app.vue')
      console.log('[DEBUG_LOG] Initializing app from app.vue')
      await bootstrapAfterLogin()

      // Request Wake Lock to prevent screen from locking while app is active
      requestWakeLock()
    }
  }
})
</script>
