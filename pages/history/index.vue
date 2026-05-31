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
        <h1>Recent History</h1>
        
        <div v-if="loading" class="loading-state">
          Loading history...
        </div>

        <div v-else class="history-list">
          <div 
            v-for="item in combinedHistory" 
            :key="item.id"
            class="history-card"
          >
            <div class="card-header">
              <span :class="['type-tag', item.type === 'FUEL' ? 'tag-fuel' : 'tag-expense']">
                {{ item.type }}
              </span>
              <span class="date">{{ formatDate(item.date) }}</span>
            </div>

            <div class="card-body">
              <div class="info-row">
                <span class="label">Truck:</span>
                <span class="value">{{ item.truckName || 'N/A' }}</span>
              </div>
              
              <template v-if="item.type === 'FUEL'">
                <div class="info-row">
                  <span class="label">Location:</span>
                  <span class="value">{{ getRefuelingLocationName(item.refuelingLocationName) }}</span>
                </div>
                <div class="info-row">
                  <span class="label">Liters:</span>
                  <span class="value">{{ item.litersPumped || 'N/A' }}</span>
                </div>
              </template>
              
              <template v-else>
                <div class="info-row">
                  <span class="label">Expense:</span>
                  <span class="value">{{ item.expenseName || 'N/A' }}</span>
                </div>
                <div class="info-row">
                  <span class="label">Amount:</span>
                  <span class="value">R {{ item.amountRand || 'N/A' }}</span>
                </div>
              </template>

              <div class="status-row">
                <div class="status-indicator">
                  <span class="status-label">Sync:</span>
                  <span :class="['badge', getSyncStatusClass(item.status)]">
                    {{ getSyncStatusLabel(item.status) }}
                  </span>
                </div>
                <div class="actions">
                  <button class="btn-view" @click="viewDetail(item)">
                    View
                  </button>
                </div>
              </div>
            </div>
          </div>
          
          <div v-if="combinedHistory.length === 0" class="empty-state">
            No recent history found.
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, onUnmounted, computed } from 'vue'
import { useRouter } from 'vue-router'
import pkg from 'dexie'
const { liveQuery } = pkg
import { useDb, type OrderRow, type DriverExpenseRow } from '~/composables/useDb'

const router = useRouter()
const db = useDb()

const orders = ref<OrderRow[]>([])
const driverExpenses = ref<DriverExpenseRow[]>([])
const refuelingLocationsMap = ref<Record<string, string>>({})
const currentUserIdentifier = ref<string | null>(null)
const loading = ref(true)

let ordersSub: any = null
let expensesSub: any = null
let locationsSub: any = null

const combinedHistory = computed(() => {
  const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000
  
  const fuel = orders.value.filter(o => {
    if (!o.lastEditedBy || !currentUserIdentifier.value || o.lastEditedBy !== currentUserIdentifier.value) return false
    if (o.status !== 'synced') return true
    return o.updatedAt > sevenDaysAgo
  }).map(o => ({ 
    ...o, 
    type: 'FUEL' as const,
    // Ensure consistent fields for sorting/display if needed
  }))

  const adhoc = driverExpenses.value.filter(e => {
    if (!e.lastEditedBy || !currentUserIdentifier.value || e.lastEditedBy !== currentUserIdentifier.value) return false
    if (e.status !== 'synced') return true
    return e.updatedAt > sevenDaysAgo
  }).map(e => ({ 
    ...e, 
    type: 'EXPENSE' as const
  }))

  return [...fuel, ...adhoc].sort((a, b) => b.updatedAt - a.updatedAt)
})

onMounted(async () => {
  const profile = await db.profile.get('me')
  currentUserIdentifier.value = profile ? (profile.username || profile.airtableId || null) : null

  // Subscribe to fuel orders
  ordersSub = liveQuery(() => db.orders.orderBy('updatedAt').reverse().toArray()).subscribe({
    next: (val) => {
      orders.value = val as OrderRow[]
      checkLoading()
    }
  })

  // Subscribe to ad-hoc expenses
  expensesSub = liveQuery(() => db.driverExpenses.orderBy('updatedAt').reverse().toArray()).subscribe({
    next: (val) => {
      driverExpenses.value = val as DriverExpenseRow[]
      checkLoading()
    }
  })

  // Subscribe to refueling locations for mapping
  locationsSub = liveQuery(() => db.refuelingLocations.toArray()).subscribe({
    next: (locations) => {
      const map: Record<string, string> = {}
      locations.forEach(loc => {
        map[loc.id] = loc.shortName
      })
      refuelingLocationsMap.value = map
    }
  })
})

function checkLoading() {
  if (ordersSub && expensesSub) {
    loading.value = false
  }
}

onUnmounted(() => {
  if (ordersSub) ordersSub.unsubscribe()
  if (expensesSub) expensesSub.unsubscribe()
  if (locationsSub) locationsSub.unsubscribe()
})

function goHome() {
  router.push('/')
}

function viewDetail(item: any) {
  if (item.type === 'FUEL') {
    router.push({ path: '/fuel-expense/fuel-order', query: { id: item.id } })
  } else {
    router.push({ path: '/expenses/expense-view', query: { id: item.id } })
  }
}

function formatDate(dateStr: string) {
  if (!dateStr) return 'N/A'
  try {
    return new Date(dateStr).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })
  } catch (e) {
    return dateStr
  }
}

function getRefuelingLocationName(location: string | string[] | undefined) {
  if (!location) return 'N/A'
  const id = Array.isArray(location) ? location[0] : location
  return refuelingLocationsMap.value[id] || id || 'N/A'
}

function getSyncStatusLabel(status: string) {
  switch (status) {
    case 'synced': return 'Uploaded'
    case 'failed': return 'Failed'
    case 'orphaned': return 'Orphaned'
    default: return 'Pending'
  }
}

function getSyncStatusClass(status: string) {
  switch (status) {
    case 'synced': return 'badge-uploaded'
    case 'failed': return 'badge-failed'
    case 'orphaned': return 'badge-orphaned'
    default: return 'badge-pending'
  }
}
</script>

<style scoped>
.page-container {
  min-height: 100vh;
  background-color: var(--background-color);
  padding: 1rem;
}

.page-card {
  max-width: 600px;
  margin: 0 auto;
  background-color: var(--card-background);
  border-radius: 0.75rem;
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

.header-right button {
  display: flex;
  align-items: center;
  gap: 0.25rem;
  padding: 0.4rem 0.75rem;
  border-radius: 6px;
  font-size: 0.875rem;
  font-weight: 500;
  background: var(--background-color);
  border: 1px solid var(--border-color);
  color: var(--text-color);
  cursor: pointer;
}

.content-section {
  padding: 1.25rem;
}

.content-section h1 {
  font-size: 1.5rem;
  font-weight: 700;
  color: var(--text-color);
  margin-bottom: 1.5rem;
}

.history-list {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.history-card {
  border: 1px solid var(--border-color);
  border-radius: 12px;
  overflow: hidden;
  background: var(--card-background);
}

.card-header {
  padding: 0.75rem 1rem;
  background: var(--background-color);
  display: flex;
  justify-content: space-between;
  align-items: center;
  border-bottom: 1px solid var(--border-color);
}

.type-tag {
  font-size: 0.7rem;
  font-weight: 800;
  padding: 0.2rem 0.5rem;
  border-radius: 4px;
}

.tag-fuel {
  background-color: #fef3c7;
  color: #92400e;
}

.tag-expense {
  background-color: #d1fae5;
  color: #065f46;
}

.date {
  font-size: 0.75rem;
  color: var(--text-muted);
}

.card-body {
  padding: 1rem;
}

.info-row {
  display: flex;
  margin-bottom: 0.25rem;
}

.info-row .label {
  width: 100px;
  font-weight: 600;
  color: var(--text-muted);
  font-size: 0.875rem;
}

.info-row .value {
  color: var(--text-color);
  font-size: 0.875rem;
}

.status-row {
  display: flex;
  justify-content: space-between;
  align-items: flex-end;
  margin-top: 1rem;
  padding-top: 0.75rem;
  border-top: 1px dashed var(--border-color);
}

.status-indicator {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.status-label {
  font-size: 0.75rem;
  font-weight: 600;
  color: var(--text-muted);
  text-transform: uppercase;
}

.badge {
  padding: 0.125rem 0.5rem;
  border-radius: 9999px;
  font-size: 0.7rem;
  font-weight: 600;
}

.badge-uploaded { background-color: #dbeafe; color: #1e40af; }
.badge-pending { background-color: #f3f4f6; color: #374151; }
.badge-failed { background-color: #fee2e2; color: #991b1b; }
.badge-orphaned { background-color: #e5e7eb; color: #374151; border: 1px dashed #9ca3af; }

.btn-view {
  background-color: #2563eb;
  color: white;
  border: none;
  padding: 0.4rem 1rem;
  border-radius: 0.5rem;
  font-weight: 600;
  font-size: 0.875rem;
  cursor: pointer;
}

.loading-state, .empty-state {
  text-align: center;
  padding: 3rem;
  color: var(--text-muted);
}
</style>
