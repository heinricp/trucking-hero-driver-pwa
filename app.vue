<template>
  <div>
    <NuxtPwaManifest />
    <NuxtPage />
  </div>
</template>

<script setup lang="ts">
import { onMounted } from 'vue'
import { Dexie } from 'dexie'
import { useSync } from '~/composables/useSync'
import { bootstrapAfterLogin } from '~/composables/useBootstrap'

const { startBackgroundSync } = useSync()

onMounted(async () => {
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

    // 2. Bootstrap and Start background sync if logged in
    if (localStorage.getItem('hero_token')) {
      console.log('[DEBUG_LOG] Initializing app from app.vue')
      await bootstrapAfterLogin()
      await startBackgroundSync()
    }
  }
})
</script>
