<template>
  <div class="page-container">
    <div class="page-card">
      <div class="header-section">
        <div class="brand">
          <BrandLogo />
        </div>
        <div class="header-right">
          <button type="button" class="btn-home" @click="goHome">
            <span>🏠</span>
            Home
          </button>
        </div>
      </div>

      <div class="content-section">
        <h1>Add Fuel Expense</h1>
        <h2>Step 1: Select your truck</h2>
      
        <div class="search-container">
          <span class="search-icon">🔍</span>
          <input 
            v-model="searchQuery" 
            type="text" 
            placeholder="Search" 
            class="search-input"
          >
        </div>

        <!-- Assigned Truck Section -->
        <div v-if="assignedTruck" class="truck-section">
          <h3 class="section-label">Your Current Load’s Truck</h3>
          <div v-if="assignedTruckMatchesSearch">
            <button 
              class="truck-card assigned" 
              @click="selectTruck(assignedTruck)"
            >
              <div class="truck-name">{{ assignedTruck.name }}</div>
              <div class="truck-reg">{{ assignedTruck.reg }}</div>
            </button>
          </div>
          <div v-else class="empty-state">
            No trucks found.
          </div>
        </div>

        <!-- All Trucks Section -->
        <div v-else class="truck-section">
          <h3 class="section-label">All Trucks</h3>
          <div class="truck-list">
            <button 
              v-for="truck in filteredTrucks" 
              :key="truck.id"
              class="truck-card"
              @click="selectTruck(truck)"
            >
              <div class="truck-name">{{ truck.name }}</div>
              <div class="truck-reg">{{ truck.reg }}</div>
            </button>
          </div>
          <div v-if="filteredTrucks.length === 0" class="empty-state">
            No trucks found.
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'
import { useRouter } from 'vue-router'
import pkg from 'dexie'
const { liveQuery } = pkg
import { useObservable } from '@vueuse/rxjs'
import { useDb, type TruckRow, type ProfileRow, type LoadRow } from '~/composables/useDb'

const db = useDb()
const router = useRouter()
const searchQuery = ref('')

// Reactive data from Dexie
const profile = useObservable<ProfileRow>(
  liveQuery(() => db.profile.get('me')) as any
)

const loads = useObservable<LoadRow[]>(
  liveQuery(() => db.loads.toArray()) as any,
  { initialValue: [] }
)

const allTrucks = useObservable<TruckRow[]>(
  liveQuery(() => db.trucks.toArray()) as any,
  { initialValue: [] }
)

// Computed logic for truck selection
const currentLoad = computed(() => {
  if (!profile.value || loads.value.length === 0) return null
  return loads.value.find(l => 
    l.driverId === profile.value.airtableId && 
    l.currentLoad !== 'Not current'
  ) || null
})

const assignedTruck = computed(() => {
  if (!currentLoad.value?.truckId || !allTrucks.value) return null
  return allTrucks.value.find(t => t.id === currentLoad.value.truckId) || null
})

const assignedTruckMatchesSearch = computed(() => {
  if (!assignedTruck.value) return false
  if (!searchQuery.value) return true
  const q = searchQuery.value.toLowerCase()
  return assignedTruck.value.name.toLowerCase().includes(q) || 
         assignedTruck.value.reg.toLowerCase().includes(q)
})

const filteredTrucks = computed(() => {
  const q = searchQuery.value.toLowerCase()
  return allTrucks.value.filter(t => 
    t.name.toLowerCase().includes(q) || 
    t.reg.toLowerCase().includes(q)
  )
})

function goHome() {
  router.push('/')
}

function selectTruck(truck: TruckRow) {
  router.push({
    path: '/fuel-expense/truck-orders',
    query: { truckId: truck.id }
  })
}
</script>

<style scoped>
.page-container {
  min-height: 100vh;
  background-color: var(--background-color);
  padding: 1rem;
  display: flex;
  justify-content: center;
  align-items: flex-start;
}

.page-card {
  background: var(--card-background);
  width: 100%;
  max-width: 600px;
  border-radius: 12px;
  box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1);
  overflow: hidden;
  border: 1px solid var(--border-color);
}

.header-section {
  padding: 1.25rem;
  display: flex;
  align-items: center;
  justify-content: space-between;
  border-bottom: 1px solid var(--border-color);
}

.brand {
  display: flex;
  align-items: center;
}

.header-right {
  display: flex;
  gap: 0.5rem;
}

.btn-home {
  display: flex;
  align-items: center;
  gap: 0.25rem;
  padding: 0.4rem 0.75rem;
  border-radius: 6px;
  font-size: 0.875rem;
  font-weight: 500;
  transition: all 0.2s;
  background: var(--background-color);
  border: 1px solid var(--border-color);
  color: var(--text-color);
  cursor: pointer;
}

.btn-home:hover {
  opacity: 0.8;
}

.btn-home span {
  font-size: 1.125rem;
}

.content-section {
  padding: 1.25rem;
}

.content-section h1 {
  font-size: 1.5rem;
  font-weight: 700;
  color: var(--text-color);
  margin-bottom: 0.5rem;
}

.content-section h2 {
  font-size: 1.25rem;
  font-weight: 600;
  margin-bottom: 1.5rem;
  color: var(--text-muted);
}

.search-container {
  position: relative;
  margin-bottom: 1.5rem;
}

.search-icon {
  position: absolute;
  left: 0.75rem;
  top: 50%;
  transform: translateY(-50%);
  color: var(--text-muted);
}

.search-input {
  width: 100%;
  padding: 0.75rem 0.75rem 0.75rem 2.5rem;
  border: 1px solid var(--border-color);
  border-radius: 0.5rem;
  background: var(--input-bg);
  color: var(--text-color);
  font-size: 1rem;
}

.section-label {
  font-size: 0.875rem;
  font-weight: 600;
  color: var(--text-muted);
  margin-bottom: 0.5rem;
  text-transform: uppercase;
  letter-spacing: 0.025em;
}

.truck-section {
  margin-bottom: 1.5rem;
}

.truck-list {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.truck-card {
  width: 100%;
  text-align: left;
  padding: 1rem;
  background-color: #dbeafe; /* Keep this blue or use a variable? */
  border-radius: 1rem;
  border: none;
  cursor: pointer;
  transition: opacity 0.2s;
}

.dark .truck-card {
  background-color: #1e3a8a;
}

.truck-card:active {
  opacity: 0.8;
}

.truck-card.assigned {
  border: 2px solid var(--primary-color);
}

.truck-name {
  font-weight: 600;
  color: #1e3a8a;
  font-size: 1.125rem;
}

.dark .truck-name {
  color: #dbeafe;
}

.truck-reg {
  color: #1e40af;
  font-size: 1rem;
}

.dark .truck-reg {
  color: #93c5fd;
}

.empty-state {
  text-align: center;
  color: var(--text-muted);
  margin-top: 2rem;
}
</style>
