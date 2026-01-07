<template>
  <div class="app-layout">
    <NuxtPwaManifest />
    <Sidebar />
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
}

.main-content {
  flex: 1;
}

.main-content:not(.no-padding) {
  padding-top: 4rem;
}
</style>

<script setup lang="ts">
import { onMounted } from 'vue'
import { Dexie } from 'dexie'
import { useSync } from '~/composables/useSync'
import { bootstrapAfterLogin } from '~/composables/useBootstrap'

const { startBackgroundSync } = useSync()
const route = useRoute()

const isAuthPage = computed(() => {
  const excludedPaths = ['/login', '/auth/verify']
  return excludedPaths.includes(route.path)
})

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
