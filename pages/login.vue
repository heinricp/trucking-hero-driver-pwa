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

        
        <form @submit.prevent="handleLogin" class="login-form">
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
const email = ref('')
const loading = ref(false)
const message = ref('')
const messageType = ref('info')
const linkSent = ref(false)

const handleLogin = async () => {
  loading.value = true
  message.value = ''
  
  try {
    await $fetch('/api/auth/login', {
      method: 'POST',
      body: { email: email.value }
    })
    
    // Show feedback; the real session is set by /auth/verify magic link
    linkSent.value = true
    message.value = 'You may now close this page and complete your login by opening the link that have been sent to the e-mail address provided'
    messageType.value = 'success'
    email.value = ''
  } catch (error: any) {
    // Check if it's a 403 error
    if (error.statusCode === 403) {
      message.value = error.statusMessage || 'Your account could not be validated. Please try again. If the issue remains, please contact your administrator for help.'
    } else {
      message.value = error.statusMessage || 'An error occurred. Please try again.'
    }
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
  box-shadow: 0 10px 25px rgba(0,0,0,0.1);
  width: 100%;
  max-width: 400px;
  text-align: center;
  border: 1px solid var(--border-color);
}

.app-logo {
  width: 84px;
  height: 84px;
  display: block;
  margin: 0 auto 0.75rem;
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
  box-shadow: 0 0 0 3px rgba(0,123,255,0.1);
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
