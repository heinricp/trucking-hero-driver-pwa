<template>
  <div class="session-expired-container">
    <div class="session-expired-card">
      <div class="icon">⌛</div>
      <h1>Session Expired</h1>
      
      <div v-if="linkSent" class="message success">
        {{ message }}
      </div>

      <template v-else>
        <p class="subtitle">
          Your session has expired, but don't worry! Your unsynced data is still safe on this device. 
          Please enter your email to receive a link and resume synchronization.
        </p>

        <form @submit.prevent="handleRequestLink" class="login-form">
          <div class="input-group">
            <label for="email">Email Address</label>
            <input 
              type="email" 
              id="email" 
              v-model="email" 
              placeholder="you@example.com" 
              required
              :disabled="loading"
            />
          </div>
          
          <button type="submit" :disabled="loading" class="btn-primary">
            {{ loading ? 'Sending...' : 'Send Magic Link' }}
          </button>
        </form>

        <div v-if="message" :class="['message', messageType]">
          {{ message }}
        </div>
        
        <div class="actions">
          <button @click="handleFullLogout" class="btn-text">
            Log out completely (clears local data)
          </button>
        </div>
      </template>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { useAppStore } from '~/stores/app'
import { db } from '~/utils/db'
import { clearDatabase } from '~/composables/useDb'

const email = ref('')
const loading = ref(false)
const message = ref('')
const messageType = ref('info')
const linkSent = ref(false)
const router = useRouter()
const appStore = useAppStore()

onMounted(async () => {
  // Pre-fill email if we have it in the profile
  try {
    const profile = await db.profile.get('me')
    if (profile?.email) {
      email.value = profile.email
    }
  } catch (e) {
    console.error('Failed to load profile email:', e)
  }
})

const handleRequestLink = async () => {
  loading.value = true
  message.value = ''
  
  try {
    await $fetch('/api/auth/login', {
      method: 'POST',
      body: { email: email.value }
    })
    
    linkSent.value = true
    message.value = 'A new magic link has been sent to your email. Please open it to continue.'
    messageType.value = 'success'
  } catch (error: any) {
    message.value = error.statusMessage || 'An error occurred. Please try again.'
    messageType.value = 'error'
  } finally {
    loading.value = false
  }
}

const handleFullLogout = async () => {
  if (confirm('Are you sure? This will delete all local data that hasn\'t been synced yet.')) {
    localStorage.removeItem('hero_token')
    localStorage.removeItem('hero_token_ts')
    appStore.setIsSyncSuspended(false)
    appStore.setBackgroundSyncStarted(false)
    appStore.resetSyncStatus()
    await clearDatabase()
    router.push('/login')
  }
}
</script>

<style scoped>
.session-expired-container {
  display: flex;
  justify-content: center;
  align-items: center;
  min-height: 100vh;
  background: var(--background-color);
  padding: 1rem;
}

.session-expired-card {
  background: var(--card-background);
  padding: 2.5rem;
  border-radius: 16px;
  box-shadow: 0 10px 25px rgba(0,0,0,0.1);
  width: 100%;
  max-width: 450px;
  text-align: center;
  border: 1px solid var(--border-color);
}

.icon {
  font-size: 3.5rem;
  margin-bottom: 1rem;
}

h1 {
  margin: 0 0 1rem;
  color: var(--text-color);
  font-size: 1.75rem;
}

.subtitle {
  color: var(--text-muted);
  margin-bottom: 2rem;
  line-height: 1.5;
}

.input-group {
  text-align: left;
  margin-bottom: 1.5rem;
}

label {
  display: block;
  margin-bottom: 0.5rem;
  color: var(--text-color);
  font-weight: 500;
  font-size: 0.9rem;
}

input {
  width: 100%;
  padding: 0.75rem;
  border: 1px solid var(--border-color);
  border-radius: 8px;
  font-size: 1rem;
  background: var(--input-bg);
  color: var(--text-color);
}

.btn-primary {
  width: 100%;
  padding: 0.875rem;
  background-color: var(--primary-color);
  color: white;
  border: none;
  border-radius: 8px;
  font-size: 1rem;
  font-weight: 600;
  cursor: pointer;
}

.btn-primary:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.actions {
  margin-top: 2rem;
  padding-top: 1.5rem;
  border-top: 1px solid var(--border-color);
}

.btn-text {
  background: none;
  border: none;
  color: var(--text-muted);
  font-size: 0.9rem;
  cursor: pointer;
  text-decoration: underline;
}

.btn-text:hover {
  color: var(--error-color, #dc3545);
}

.message {
  margin-top: 1.5rem;
  padding: 0.75rem;
  border-radius: 8px;
  font-size: 0.9rem;
}

.success {
  background-color: #d4edda;
  color: #155724;
}

.error {
  background-color: #f8d7da;
  color: #721c24;
}
</style>
