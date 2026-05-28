<template>
  <div class="verify-container">
    <div class="verify-card">
      <div v-if="loading" class="status">
        <div class="spinner"></div>
        <p>Verifying your magic link...</p>
      </div>
      
      <div v-else-if="error" class="status error">
        <div class="icon">❌</div>
        <p>{{ error }}</p>
        <NuxtLink to="/login" class="btn-link">Back to Login</NuxtLink>
      </div>

      <div v-else class="status success">
        <div class="icon">✅</div>
        <p>Verified! Redirecting...</p>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { upsertProfile, clearDatabase } from '~/composables/useDb'
import { log } from '~/utils/db'
import { bootstrapAfterLogin } from '~/composables/useBootstrap'
import { useSync } from '~/composables/useSync'
import { useAppStore } from '~/stores/app'

const route = useRoute()
const loading = ref(true)
const error = ref('')
const { startBackgroundSync } = useSync()

onMounted(async () => {
  const token = route.query.token as string
  
  if (!token) {
    error.value = 'Invalid link. No token provided.'
    loading.value = false
    return
  }

  try {
    const data: any = await $fetch('/api/auth/verify', {
      params: { token }
    })

    // Persist session token locally (offline-first)
    if (process.client) {
      localStorage.setItem('hero_token', data.token)
      localStorage.setItem('hero_token_ts', String(data.timestamp || Date.now()))
    }

    // If we are re-authenticating after session expiry, we DON'T want to clear the database
    const appStore = useAppStore()
    const wasSuspended = appStore.isSyncSuspended

    if (!wasSuspended) {
      // Clear any previous user's data ONLY if it's a fresh login
      await clearDatabase()
    }
    
    // Reset app store state for new session
    appStore.setBackgroundSyncStarted(false)
    appStore.setIsSyncSuspended(false) // Resume sync
    appStore.resetSyncStatus()

    // Store minimal profile in Dexie for offline access
    await upsertProfile({ 
      id: 'me', 
      airtableId: data.user.id,
      username: data.user.username,
      name: data.user.name, 
      email: data.user.email, 
      truckingHeroClientId: data.user.truckingHeroClientId,
      authToken: data.token // Sync token to Dexie for Service Worker access
    })

    // Bootstrap and Start background sync immediately after verification
    await log('debug', 'Initializing app from verify.vue')
    console.log('[DEBUG_LOG] Initializing app from verify.vue')
    await bootstrapAfterLogin()
    await startBackgroundSync()

    // Redirect to home immediately
    await navigateTo('/')
  } catch (err: any) {
    error.value = err.statusMessage || 'Verification failed. Link may be expired.'
  } finally {
    loading.value = false
  }
})
</script>

<style scoped>
.verify-container {
  display: flex;
  justify-content: center;
  align-items: center;
  min-height: 100vh;
  background: var(--background-color);
  padding: 1rem;
}

.verify-card {
  background: var(--card-background);
  padding: 3rem;
  border-radius: 16px;
  box-shadow: 0 10px 25px rgba(0,0,0,0.1);
  text-align: center;
  width: 100%;
  max-width: 400px;
  border: 1px solid var(--border-color);
}

.spinner {
  border: 4px solid var(--background-color);
  border-top: 4px solid var(--primary-color);
  border-radius: 50%;
  width: 40px;
  height: 40px;
  animation: spin 1s linear infinite;
  margin: 0 auto 1.5rem;
}

@keyframes spin {
  0% { transform: rotate(0deg); }
  100% { transform: rotate(360deg); }
}

.icon {
  font-size: 3rem;
  margin-bottom: 1rem;
}

.status p {
  font-size: 1.1rem;
  color: var(--text-color);
  margin-bottom: 1.5rem;
}

.btn-link {
  color: var(--primary-color);
  font-weight: 600;
  text-decoration: none;
}

.btn-link:hover {
  text-decoration: underline;
}
</style>
