assistance<template>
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
          Please enter your email to receive a link and resume synchronization. <br>
          If the problem persists and you are unable to access your account, please contact your administrator for assistance.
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
      </template>
    </div>
  </div>
</template>

<script setup lang="ts">
/**
 * Session Expired Page
 * 
 * Part of the "Offline-First" strategy. When a user's session expires, we don't
 * force them out immediately if they are offline. This page allows them to
 * request a new magic link to resume synchronization without losing any
 * unsynced data stored in IndexedDB (Dexie).
 */
import { ref, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { useAppStore } from '~/stores/app'
import { db } from '~/utils/db'

const email = ref('')
const loading = ref(false)
const message = ref('')
const messageType = ref('info')
const linkSent = ref(false)
const router = useRouter()
const appStore = useAppStore()

onMounted(async () => {
  /**
   * Pre-fill email from the local profile table in Dexie.
   * This ensures a smoother experience for the user even if they are offline
   * when the session expires.
   */
  try {
    const profile = await db.profile.get('me')
    if (profile?.email) {
      email.value = profile.email
    }
  } catch (e) {
    console.error('Failed to load profile email:', e)
  }
})

/**
 * Requests a new magic link via the BFF (Backend-for-Frontend).
 * Calls the server-side proxy which interacts with Airtable.
 */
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
