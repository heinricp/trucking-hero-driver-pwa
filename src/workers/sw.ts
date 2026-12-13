/// <reference lib="webworker" />
import { precacheAndRoute, cleanupOutdatedCaches } from 'workbox-precaching'
import { syncService } from '../services/syncService'

declare let self: ServiceWorkerGlobalScope

cleanupOutdatedCaches()

// Workbox injectManifest injection point
precacheAndRoute(self.__WB_MANIFEST || [])

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    void self.skipWaiting()
  }
  if (event.data && event.data.type === 'TRIGGER_SYNC') {
    event.waitUntil(syncService.runFullSync('sw_message'))
  }
})

self.addEventListener('periodicsync', (event: unknown) => {
  const syncEvent = event as { tag?: string; waitUntil: (p: Promise<unknown>) => void }
  if (syncEvent.tag === 'trucking-hero-sync') {
    syncEvent.waitUntil(syncService.runFullSync('sw_periodicsync'))
  }
})
