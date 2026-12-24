<template>
  <div class="session-expired-container">
    <div class="session-expired-card">
      <h1>Session Expired</h1>
      <p>Your session has expired. Please log in again to continue.</p>
      <button type="button" class="btn-login" @click="handleLogin">
        Log In
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useRouter } from 'vue-router'
import { useAppStore } from '@/stores/app'
import { authService } from '@/services/authService'

const router = useRouter()
const appStore = useAppStore()

async function handleLogin() {
  appStore.resetSyncStatus()
  await authService.clearLocalAuthSession()
  await router.replace({ path: '/login', query: { reauth: '1' } })
}
</script>

<style scoped>
.session-expired-container {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  min-height: 100vh;
  background-color: var(--background-color);
  padding: 1rem;
}

.session-expired-card {
  max-width: 400px;
  width: 100%;
  padding: 2rem;
  margin: 0 auto;
  text-align: center;
  background: var(--card-background);
  border-radius: 12px;
  box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1);
  border: 1px solid var(--border-color);
}

h1 {
  margin-bottom: 1rem;
  font-size: 1.5rem;
  font-weight: 700;
  color: var(--text-color);
}

p {
  margin-bottom: 1.5rem;
  color: var(--text-muted);
}

.btn-login {
  width: 100%;
  padding: 0.75rem 1rem;
  font-weight: 700;
  color: white;
  background-color: var(--primary-color);
  border: none;
  border-radius: 8px;
  cursor: pointer;
  transition: opacity 0.2s;
}

.btn-login:hover {
  opacity: 0.9;
}
</style>
