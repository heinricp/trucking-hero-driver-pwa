/// <reference lib="WebWorker" />
import { precacheAndRoute, cleanupOutdatedCaches } from 'workbox-precaching'
import { syncLoads } from '../utils/sync-logic'

declare let self: ServiceWorkerGlobalScope

// Precaching
cleanupOutdatedCaches()
precacheAndRoute(self.__WB_MANIFEST)

// Background Sync
self.addEventListener('periodicsync', (event: any) => {
  if (event.tag === 'sync-loads') {
    console.log('[SW_LOG] Periodic sync triggered for "sync-loads"')
    event.waitUntil(syncLoads(fetch))
  }
})

// Allow manual trigger via message
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'TRIGGER_SYNC') {
    console.log('[SW_LOG] Manual sync triggered via message')
    event.waitUntil(syncLoads(fetch))
  }
})

self.addEventListener('install', () => {
  self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim())
})
