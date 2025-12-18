<template>
  <div class="home-container" :class="darkMode ? 'dark' : ''">
    <div class="home-card">
      <div class="home-header">
        <div class="brand">
          <img src="/pwa-192x192.png" alt="Trucking Hero" />
          <h1>Trucking Hero</h1>
        </div>
        <div class="header-right">
          <span class="status">{{ statusText }}</span>
          <button type="button" class="btn-primary btn-sm" @click="logout">Logout</button>
        </div>
      </div>

      <div class="welcome">
        <h2>Welcome{{ profile?.name ? `, ${profile.name}` : '' }}</h2>
        <p>Your assigned fuel orders are listed below. This data is loaded from your device (offline-first).</p>
      </div>

      <div class="section">
        <h3>My Fuel Orders</h3>
        <div v-if="orders.length === 0" class="muted">No orders yet.</div>
        <ul v-else class="orders">
          <li v-for="o in orders" :key="o.id" class="order">
            <div class="order-main">
              <div class="order-title">{{ o.station }}</div>
              <div class="order-sub">{{ o.date }} • {{ o.status }}</div>
            </div>
            <div class="order-meta">Truck: {{ o.truckId }}</div>
          </li>
        </ul>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { getOrders, getProfile } from '~/composables/useDb'
import { bootstrapAfterLogin } from '~/composables/useBootstrap'

// Local dark mode flag (avoid Pinia dependency on this branch)
const darkMode = ref(false)

const profile = ref<{ id: string; name: string; email: string } | undefined>()
const orders = ref<Array<{ id: string; status: string; date: string; station: string; truckId: string }>>([])
const statusText = ref('Loading…')

onMounted(async () => {
  try {
    if (typeof window !== 'undefined') {
      darkMode.value = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches
    }
    await bootstrapAfterLogin()
    profile.value = await getProfile()
    orders.value = await getOrders()
    statusText.value = 'Ready (offline cache)'
  } catch (e) {
    statusText.value = 'Ready (cache unavailable)'
  }
})

function logout() {
  if (process.client) {
    try {
      localStorage.removeItem('hero_token')
      localStorage.removeItem('hero_token_ts')
    } catch (e) { /* noop */ }
  }
  navigateTo('/login')
}
</script>

<style scoped>
/* Match login page look & feel */
.home-container {
  min-height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 1rem;
  background: linear-gradient(135deg, #f5f7fa 0%, #c3cfe2 100%);
}

.home-card {
  background: white;
  width: 100%;
  max-width: 720px;
  border-radius: 16px;
  box-shadow: 0 10px 25px rgba(0,0,0,0.05);
  padding: 1.5rem;
}

.home-header {
  display: flex;
  align-items: center;
  gap: 1rem;
  margin-bottom: 1rem;
}

.brand {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}

.brand img {
  width: 32px;
  height: 32px;
  border-radius: 6px;
}

.brand h1 {
  margin: 0;
  color: #1a1a1a;
  font-size: 1.25rem;
  font-weight: 600;
}

.header-right {
  margin-left: auto;
  display: flex;
  align-items: center;
  gap: 0.75rem;
}

.status {
  font-size: 0.75rem;
  opacity: 0.7;
}

.welcome h2 {
  margin: 0.25rem 0 0.25rem;
  font-size: 1.1rem;
  color: #1a1a1a;
}

.welcome p {
  margin: 0 0 1rem;
  color: #666;
  font-size: 0.9rem;
}

.section h3 {
  margin: 0 0 0.5rem;
  font-size: 1rem;
  color: #1a1a1a;
}

.muted { color: #6b7280; font-size: 0.9rem; }

.orders { list-style: none; padding: 0; margin: 0; display: grid; gap: 0.75rem; }

.order {
  background: #fff;
  border: 1px solid #e5e7eb;
  border-radius: 12px;
  padding: 0.875rem 1rem;
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.order-title { font-weight: 600; color: #111827; }
.order-sub { font-size: 0.8rem; color: #6b7280; }
.order-meta { font-size: 0.8rem; color: #6b7280; }

.btn-primary {
  width: auto;
  padding: 0.6rem 0.9rem;
  background-color: #007bff;
  color: white;
  border: none;
  border-radius: 8px;
  font-size: 0.95rem;
  font-weight: 600;
  transition: background-color 0.2s;
}
.btn-primary:hover { background-color: #0056b3; }
.btn-primary:disabled { background-color: #ccc; cursor: not-allowed; }
.btn-sm { padding: 0.5rem 0.75rem; font-size: 0.85rem; }

/* Dark mode tweaks (if container gets .dark class) */
.dark .home-card { background: #111827; color: #e5e7eb; }
.dark .brand h1, .dark .welcome h2, .dark .section h3 { color: #e5e7eb; }
.dark .welcome p, .dark .status, .dark .order-sub, .dark .order-meta, .dark .muted { color: #9ca3af; }
.dark .order { background: #1f2937; border-color: #374151; }

</style>
