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
    message.value = error.statusMessage || 'An error occurred. Please try again.'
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
  background: linear-gradient(135deg, #f5f7fa 0%, #c3cfe2 100%);
  padding: 1rem;
}

.login-card {
  background: white;
  padding: 2.5rem;
  border-radius: 16px;
  box-shadow: 0 10px 25px rgba(0,0,0,0.05);
  width: 100%;
  max-width: 400px;
  text-align: center;
}

.app-logo {
  width: 84px;
  height: 84px;
  display: block;
  margin: 0 auto 0.75rem;
}

h1 {
  margin: 0 0 0.5rem;
  color: #1a1a1a;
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
  color: #666;
  margin-bottom: 2rem;
}

.input-group {
  text-align: left;
  margin-bottom: 1.5rem;
}

label {
  display: block;
  margin-bottom: 0.5rem;
  color: #333;
  font-weight: 500;
  font-size: 0.9rem;
}

input {
  width: 100%;
  padding: 0.75rem;
  border: 1px solid #ddd;
  border-radius: 8px;
  font-size: 1rem;
  transition: border-color 0.2s;
}

input:focus {
  outline: none;
  border-color: #007bff;
  box-shadow: 0 0 0 3px rgba(0,123,255,0.1);
}

.btn-primary {
  width: 100%;
  padding: 0.875rem;
  background-color: #007bff;
  color: white;
  border: none;
  border-radius: 8px;
  font-size: 1rem;
  font-weight: 600;
  transition: background-color 0.2s;
}

.btn-primary:hover:not(:disabled) {
  background-color: #0056b3;
}

.btn-primary:disabled {
  background-color: #ccc;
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
