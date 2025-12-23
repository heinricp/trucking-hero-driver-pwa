<template>
  <div class="home-container" :class="darkMode ? 'dark' : ''">
    <div class="home-card">
      <div class="home-header">
        <div class="brand">
          <h1>Trucking Hero</h1>
        </div>
        <div class="header-right">
          <span class="status">{{ statusText }}</span>
          <button type="button" class="btn-sync" :disabled="isSyncing" @click="syncLoads">
            <span v-if="isSyncing">🔄</span>
            <span v-else>🔄</span>
            Sync
          </button>
          <button type="button" class="btn-logout" @click="logout">Logout</button>
        </div>
      </div>

      <div class="welcome">
        <h2>Welcome{{ profile?.name ? `, ${profile.name}` : '' }}</h2>
        <p>Your current load and actions are listed below.</p>
      </div>

      <!-- Current Load Card (F3.1) -->
      <div class="section">
        <h3>Current Load</h3>
        <div v-if="currentLoad" class="load-card">
          <div class="load-info">
            <div class="load-label">Truck</div>
            <div class="load-value">{{ currentLoad.truckName }}</div>
          </div>
          <div class="load-info">
            <div class="load-label">Load Reference</div>
            <div class="load-value">{{ currentLoad.referenceNumber }}</div>
          </div>
          <div class="load-info">
            <div class="load-label">Client</div>
            <div class="load-value">{{ currentLoad.clientName || 'Not specified' }}</div>
          </div>
          <div class="load-info">
            <div class="load-label">Multiple Loads Driver Update</div>
            <div class="load-value">{{ currentLoad.multipleLoadsDriverUpdate || 'Not specified' }}</div>
          </div>
          <div class="load-info">
            <div class="load-label">Latest Driver Update</div>
            <div class="load-value text-sm italic">{{ currentLoad.latestNote || 'No notes' }}</div>
          </div>
          <div class="load-info grid grid-cols-2 gap-4">
            <div>
              <div class="load-label">Pickup Location 1</div>
              <div class="load-value">{{ currentLoad.pickupLocation1 || 'Not specified' }}</div>
            </div>
            <div>
              <div class="load-label">Drop off location 1</div>
              <div class="load-value">{{ currentLoad.dropOffLocation1 || 'Not specified' }}</div>
            </div>
          </div>
        </div>
        <div v-else class="muted">No active load assigned.</div>
      </div>

      <!-- Actions (F3.1) -->
      <div class="actions-grid">
        <button class="action-btn" @click="addFuelExpense">
          <span class="icon">⛽</span>
          <span class="label">Add Fuel Expense</span>
        </button>
        <button class="action-btn outline" @click="viewHistory">
          <span class="icon">📜</span>
          <span class="label">View Fuel History</span>
        </button>
      </div>

      <!-- Fuel Orders Preview (F3.5 / History stub) -->
      <div class="section">
        <div class="section-header">
          <h3>Recent Fuel Orders</h3>
          <button class="btn-link" @click="viewHistory">View All</button>
        </div>
        <div v-if="orders.length === 0" class="muted">No fuel orders yet.</div>
        <ul v-else class="orders">
          <li v-for="o in orders.slice(0, 3)" :key="o.id" class="order">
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
import { liveQuery } from 'dexie'
import { useObservable } from '@vueuse/rxjs'
import { useDb, type ProfileRow, type OrderRow, type LoadRow } from '~/composables/useDb'
import { bootstrapAfterLogin } from '~/composables/useBootstrap'
import { useSync } from '~/composables/useSync'

const db = useDb()
const { startBackgroundSync, isSyncing, syncLoads } = useSync()

// Local dark mode flag
const darkMode = ref(false)

// Use liveQuery for reactive data from Dexie
const profile = useObservable<ProfileRow>(
  liveQuery(() => db.profile.get('me')) as any
)

const orders = useObservable<OrderRow[]>(
  liveQuery(() => db.orders.orderBy('updatedAt').reverse().toArray()) as any,
  { initialValue: [] }
)

const loads = useObservable<LoadRow[]>(
  liveQuery(() => db.loads.toArray()) as any,
  { initialValue: [] }
)

const currentLoad = computed(() => loads.value[0])

const statusText = computed(() => {
  if (isSyncing.value) return 'Syncing...'
  
  if (profile.value?.lastSync) {
    const date = new Date(profile.value.lastSync)
    const y = date.getFullYear()
    const m = String(date.getMonth() + 1).padStart(2, '0')
    const d = String(date.getDate()).padStart(2, '0')
    const hh = String(date.getHours()).padStart(2, '0')
    const mm = String(date.getMinutes()).padStart(2, '0')
    return `Last Sync: ${y}-${m}-${d} ${hh}:${mm}`
  }
  
  return 'Ready (offline cache)'
})

onMounted(async () => {
  try {
    if (typeof window !== 'undefined') {
      darkMode.value = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches
    }
    await bootstrapAfterLogin()
    startBackgroundSync()
  } catch (e) {
    console.error('Mount error:', e)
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

function addFuelExpense() {
  // TODO: Implement F3.2 navigation
  console.log('Navigate to Add Fuel Expense')
}

function viewHistory() {
  // TODO: Implement F3.5 navigation
  console.log('Navigate to Fuel History')
}
</script>

<style scoped>
.home-container {
  min-height: 100vh;
  display: flex;
  align-items: flex-start;
  justify-content: center;
  padding: 1rem;
  background: #f3f4f6;
}

.home-card {
  background: white;
  width: 100%;
  max-width: 600px;
  border-radius: 12px;
  box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1);
  padding: 1.25rem;
}

.home-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 1.5rem;
}

.brand h1 {
  margin: 0;
  font-size: 1.25rem;
  font-weight: 700;
  color: #111827;
}

.header-right {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}

.status {
  font-size: 0.75rem;
  color: #6b7280;
}

.btn-sync {
  background: #f3f4f6;
  border: 1px solid #e5e7eb;
  padding: 0.25rem 0.5rem;
  border-radius: 6px;
  font-size: 0.75rem;
  color: #374151;
  cursor: pointer;
  display: flex;
  align-items: center;
  gap: 0.25rem;
}

.btn-sync:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.btn-logout {
  background: none;
  border: 1px solid #e5e7eb;
  padding: 0.25rem 0.5rem;
  border-radius: 6px;
  font-size: 0.75rem;
  color: #374151;
  cursor: pointer;
}

.welcome {
  margin-bottom: 1.5rem;
}

.welcome h2 {
  margin: 0;
  font-size: 1.5rem;
  color: #111827;
}

.welcome p {
  margin: 0.25rem 0 0;
  color: #6b7280;
}

.section {
  margin-bottom: 1.5rem;
}

.section h3 {
  font-size: 0.875rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.025em;
  color: #6b7280;
  margin-bottom: 0.75rem;
}

.load-card {
  background: #f9fafb;
  border: 1px solid #e5e7eb;
  border-radius: 8px;
  padding: 1rem;
}

.load-info {
  margin-bottom: 0.75rem;
}

.load-info:last-child {
  margin-bottom: 0;
}

.load-label {
  font-size: 0.75rem;
  color: #6b7280;
  margin-bottom: 0.125rem;
}

.load-value {
  font-weight: 600;
  color: #111827;
}

.actions-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 1rem;
  margin-bottom: 2rem;
}

.action-btn {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 1rem;
  background: #2563eb;
  color: white;
  border: none;
  border-radius: 12px;
  cursor: pointer;
  transition: background 0.2s;
}

.action-btn:hover {
  background: #1d4ed8;
}

.action-btn.outline {
  background: white;
  border: 1px solid #e5e7eb;
  color: #374151;
}

.action-btn.outline:hover {
  background: #f9fafb;
}

.action-btn .icon {
  font-size: 1.5rem;
  margin-bottom: 0.5rem;
}

.action-btn .label {
  font-weight: 600;
  font-size: 0.875rem;
}

.section-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 0.75rem;
}

.section-header h3 {
  margin-bottom: 0;
}

.btn-link {
  background: none;
  border: none;
  color: #2563eb;
  font-size: 0.875rem;
  font-weight: 500;
  cursor: pointer;
}

.orders {
  list-style: none;
  padding: 0;
  margin: 0;
}

.order {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0.75rem 0;
  border-bottom: 1px solid #f3f4f6;
}

.order:last-child {
  border-bottom: none;
}

.order-title {
  font-weight: 600;
  color: #111827;
}

.order-sub {
  font-size: 0.75rem;
  color: #6b7280;
}

.order-meta {
  font-size: 0.75rem;
  font-weight: 500;
  color: #374151;
  background: #f3f4f6;
  padding: 0.25rem 0.5rem;
  border-radius: 4px;
}

.muted {
  font-size: 0.875rem;
  color: #9ca3af;
  text-align: center;
  padding: 1rem 0;
}

/* Dark mode */
.dark .home-container { background: #111827; }
.dark .home-card { background: #1f2937; border: 1px solid #374151; }
.dark .brand h1, .dark .welcome h2, .dark .load-value, .dark .order-title { color: #f9fafb; }
.dark .load-card { background: #111827; border-color: #374151; }
.dark .action-btn.outline { background: #1f2937; border-color: #374151; color: #f9fafb; }
.dark .order-meta { background: #374151; color: #f9fafb; }
</style>
