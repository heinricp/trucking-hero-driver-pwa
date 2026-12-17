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
        <RouterLink to="/login" class="btn-link">Back to Login</RouterLink>
      </div>

      <div v-else class="status success">
        <div class="icon">✅</div>
        <p>Verified! Redirecting...</p>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { useRoute, useRouter, RouterLink } from 'vue-router'
import { supabase } from '@/lib/supabase'
import { authService } from '@/services/authService'
import { syncService } from '@/services/syncService'
import { useAppStore } from '@/stores/app'

const route = useRoute()
const router = useRouter()
const appStore = useAppStore()

const loading = ref(true)
const error = ref('')

onMounted(async () => {
  try {
    const code = route.query.code as string | undefined
    const tokenHash = (route.query.token_hash as string) || (route.query.token as string) | undefined
    const type = (route.query.type as string) || 'magiclink'

    let session = null

    if (code) {
      // Supabase PKCE Flow
      const { data, error: exchangeError } = await supabase.auth.exchangeCodeForSession(code)
      if (exchangeError) throw exchangeError
      session = data.session
    } else if (tokenHash) {
      // Supabase OTP / Magiclink token hash
      const { data, error: otpError } = await supabase.auth.verifyOtp({
        token_hash: tokenHash,
        type: type as 'magiclink' | 'recovery' | 'invite' | 'signup' | 'email_change',
      })
      if (otpError) throw otpError
      session = data.session
    } else {
      // Check if session is already established
      session = await authService.getSession()
    }

    if (!session) {
      throw new Error('Authentication session could not be established. Please request a new magic link.')
    }

    // Hydrate driver profile into Dexie
    await authService.hydrateProfile(session)

    // Reset app store state and trigger initial sync
    appStore.resetSyncStatus()
    void syncService.runFullSync('startup').then((res) => {
      if (res.success) appStore.setLastSyncAt()
    })

    // Navigate to Home
    setTimeout(() => {
      router.push('/')
    }, 500)
  } catch (err: unknown) {
    console.error('Auth verification failed:', err)
    error.value =
      err instanceof Error ? err.message : 'Verification failed. The link may have expired or is invalid.'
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
  box-shadow: 0 10px 25px rgba(0, 0, 0, 0.1);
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
  0% {
    transform: rotate(0deg);
  }
  100% {
    transform: rotate(360deg);
  }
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
