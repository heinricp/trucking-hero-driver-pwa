<template>
  <div class="home-container">
    <header>
      <h1>Trucking Hero</h1>
      <button @click="logout" class="btn-logout">Logout</button>
    </header>

    <main>
      <div v-if="user" class="welcome-card">
        <h2>Welcome, {{ user.name }}!</h2>
        <p>You have been verified.</p>
        <div class="status-badge">
          <span class="dot"></span> {{ isOnline ? 'Online' : 'Offline Mode' }}
        </div>
      </div>
      <div v-else class="loading">
        Loading...
      </div>
    </main>
  </div>
</template>

<script setup lang="ts">
import { db } from '~/utils/db'

const user = ref<any>(null)
const isOnline = useOnline()
const router = useRouter()

onMounted(async () => {
  // Try to get user from cookie first
  const userCookie = useCookie('user')
  
  if (userCookie.value) {
    user.value = userCookie.value
  } else {
    // Fallback to Dexie (e.g. if offline and cookie expired/missing but data persisted)
    // For MVP, we'll just check if we have any user in DB
    const users = await db.users.toArray()
    if (users.length > 0) {
      user.value = users[0]
    } else {
      router.push('/login')
    }
  }
})

const logout = async () => {
  const userCookie = useCookie('user')
  userCookie.value = null
  await db.users.clear()
  router.push('/login')
}
</script>

<style scoped>
.home-container {
  min-height: 100vh;
  background-color: #f8f9fa;
}

header {
  background: white;
  padding: 1rem 2rem;
  display: flex;
  justify-content: space-between;
  align-items: center;
  box-shadow: 0 2px 4px rgba(0,0,0,0.05);
}

h1 {
  margin: 0;
  font-size: 1.5rem;
  color: #007bff;
}

main {
  padding: 2rem;
  display: flex;
  justify-content: center;
}

.welcome-card {
  background: white;
  padding: 3rem;
  border-radius: 16px;
  box-shadow: 0 4px 12px rgba(0,0,0,0.05);
  text-align: center;
  width: 100%;
  max-width: 600px;
}

h2 {
  margin: 0 0 1rem;
  color: #1a1a1a;
}

p {
  color: #666;
  font-size: 1.1rem;
}

.btn-logout {
  padding: 0.5rem 1rem;
  background: transparent;
  border: 1px solid #dc3545;
  color: #dc3545;
  border-radius: 6px;
  font-weight: 500;
  transition: all 0.2s;
}

.btn-logout:hover {
  background: #dc3545;
  color: white;
}

.status-badge {
  display: inline-flex;
  align-items: center;
  margin-top: 2rem;
  padding: 0.5rem 1rem;
  background: #e9ecef;
  border-radius: 20px;
  font-size: 0.9rem;
  color: #495057;
}

.dot {
  width: 8px;
  height: 8px;
  background-color: #28a745;
  border-radius: 50%;
  margin-right: 0.5rem;
}

.loading {
  color: #666;
  font-size: 1.2rem;
}
</style>
