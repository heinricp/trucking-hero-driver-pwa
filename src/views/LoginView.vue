<template>
  <div class="login-container">
    <div class="login-card">
      <BrandLogo class="login-logo" />
      <h1>Trucking Hero</h1>

      <div v-if="linkSent" class="message success">
        {{ message }}
      </div>

      <template v-else>
        <p class="subtitle">Sign in with your email</p>

        <form class="login-form" @submit.prevent="handleLogin">
          <div class="input-group">
            <label for="email">Email Address</label>
            <input
              id="email"
              v-model="email"
              type="email"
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
import { ref } from 'vue'
import { defaultAuthDeliveryProvider } from '@/services/authDelivery'
import BrandLogo from '@/components/BrandLogo.vue'

const email = ref('')
const loading = ref(false)
const message = ref('')
const messageType = ref<'info' | 'success' | 'error'>('info')
const linkSent = ref(false)

async function handleLogin() {
  loading.value = true
  message.value = ''

  try {
    const redirectTo = `${window.location.origin}/auth/verify`
    await defaultAuthDeliveryProvider.sendLoginLink(email.value, redirectTo)

    linkSent.value = true
    message.value =
      'A magic link has been sent to your email. Please check your inbox and click the link to sign in.'
    messageType.value = 'success'
    email.value = ''
  } catch (error: unknown) {
    message.value =
      error instanceof Error ? error.message : 'Unable to send magic link. Please try again.'
    messageType.value = 'error'
  } finally {
    loading.value = false
  }
}
</script>

<style scoped>
.login-container {
  display: flex;
  justify-content: center;
  align-items: center;
  min-height: 100vh;
  background: var(--background-color);
  padding: 1rem;
}

.login-card {
  background: var(--card-background);
  padding: 2.5rem;
  border-radius: 16px;
  box-shadow: 0 10px 25px rgba(0, 0, 0, 0.1);
  width: 100%;
  max-width: 400px;
  text-align: center;
  border: 1px solid var(--border-color);
}

h1 {
  margin: 0 0 0.5rem;
  color: var(--text-color);
  font-size: 1.75rem;
}

.login-logo {
  justify-content: center;
  margin-bottom: 0.75rem;
}

:deep(.login-logo .logo-img) {
  width: 64px;
  height: 64px;
}

.subtitle {
  color: var(--text-muted);
  margin-bottom: 2rem;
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
  transition: border-color 0.2s;
  background: var(--input-bg);
  color: var(--text-color);
}

input:focus {
  outline: none;
  border-color: var(--primary-color);
  box-shadow: 0 0 0 3px rgba(0, 123, 255, 0.1);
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
  transition: opacity 0.2s;
}

.btn-primary:hover:not(:disabled) {
  opacity: 0.9;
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
