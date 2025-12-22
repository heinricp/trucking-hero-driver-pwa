<template>
  <div>
    <NuxtPwaManifest />
    <NuxtPage />
  </div>
</template>

<script setup lang="ts">
import { onMounted } from 'vue'
import { Dexie } from 'dexie'

onMounted(async () => {
  // Clean up legacy IndexedDB if it exists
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
  }
})
</script>
