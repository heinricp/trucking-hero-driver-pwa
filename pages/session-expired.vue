<template>
  <div class="flex flex-col items-center justify-center min-h-screen bg-gray-100">
    <div class="max-w-md p-8 mx-auto text-center bg-white rounded-lg shadow-md">
      <h1 class="mb-4 text-2xl font-bold text-gray-800">Session Expired</h1>
      <p class="mb-6 text-gray-600">Your session has expired. Please log in again to continue.</p>
      <button @click="handleLogin" class="w-full px-4 py-2 font-bold text-white bg-blue-500 rounded-md hover:bg-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-opacity-50">
        Log In
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useAppStore } from '~/stores/app'
import { db, log } from '~/utils/db'

const router = useRouter()
const appStore = useAppStore()

const handleLogin = async () => {
  await log('debug', 'Clearing session and redirecting to login.')
  console.log('[DEBUG_LOG] Clearing session and redirecting to login.')
  localStorage.removeItem('hero_token')
  localStorage.removeItem('hero_token_ts')
  
  // Requirement: Preserve pending data (syncQueue). Only clear the token.
  const profile = await db.profile.get('me')
  if (profile) {
    profile.authToken = undefined
    await db.profile.put(profile)
  }

  appStore.resetSyncStatus()
  appStore.setBackgroundSyncStarted(false)
  appStore.setIsSyncSuspended(false)

  router.push('/login')
}

definePageMeta({
  layout: 'empty'
})
</script>
