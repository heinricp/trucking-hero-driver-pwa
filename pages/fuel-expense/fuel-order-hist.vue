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
        <h1>Recent Fuel Order History</h1>
        
        <div v-if="loading" class="loading-state">
          Loading history...
        </div>

        <div v-else class="orders-list">
          <div 
            v-for="order in historyOrders" 
            :key="order.id"
            class="order-card"
          >
            <div class="order-info">
              <div class="info-row">
                <span class="label">Date and time:</span>
                <span class="value">{{ formatDate(order.date) }}</span>
              </div>
              <div class="info-row">
                <span class="label">Truck:</span>
                <span class="value">{{ order.truckName || 'N/A' }}</span>
              </div>
              <div class="info-row">
                <span class="label">Supplier order nr:</span>
                <span class="value">{{ order.supplierOrderNr || 'N/A' }}</span>
              </div>
              <div class="info-row">
                <span class="label">Refueling location:</span>
                <span class="value">{{ getRefuelingLocationName(order.refuelingLocationName) }}</span>
              </div>
              <div class="info-row">
                <span class="label">Liters pumped:</span>
                <span class="value">{{ order.litersPumped || 'N/A' }}</span>
              </div>
              <div v-if="order.lastEditedBy" class="info-row">
                <span class="label">Edited by:</span>
                <span class="value">{{ order.lastEditedBy }}</span>
              </div>
              
              <div class="status-row">
                <div class="status-indicator">
                  <span class="label">Order Status:</span>
                  <span :class="['badge', order.litersPumped ? 'badge-completed' : 'badge-open']">
                    {{ order.litersPumped ? 'Completed' : 'Open' }}
                  </span>
                </div>
                <div class="status-indicator">
                  <span class="label">Sync Status:</span>
                  <span :class="['badge', getSyncStatusClass(order.status)]">
                    {{ getSyncStatusLabel(order.status) }}
                  </span>
                </div>
                <div class="order-actions-inline">
                  <button class="btn-view" @click="viewOrder(order.id)">
                    View
                  </button>
                </div>
              </div>
            </div>
          </div>
          
          <div v-if="historyOrders.length === 0" class="empty-state">
            No recent fuel orders found.
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, onUnmounted } from 'vue'
import { useRouter } from 'vue-router'
import pkg from 'dexie'
const { liveQuery } = pkg
import { useDb, type OrderRow } from '~/composables/useDb'

const router = useRouter()
const db = useDb()

const historyOrders = ref<OrderRow[]>([])
const loading = ref(true)
const refuelingLocationsMap = ref<Record<string, { name: string }>>({})

let ordersSub: any = null
let locationsSub: any = null

onMounted(async () => {
  const profile = await db.profile.get('me')
  const currentUserIdentifier = profile ? (profile.username || profile.airtableId) : null

  // pending and recently (last 7 days) completed fuel orders
  ordersSub = liveQuery(() => 
    db.orders
      .orderBy('updatedAt')
      .reverse()
      .toArray()
  ).subscribe({
    next: (val) => {
      const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000
      historyOrders.value = (val as OrderRow[]).filter(o => {
        // Requirement: Only display those where the last edited by is not empty and where it matches the current user
        if (!o.lastEditedBy || !currentUserIdentifier || o.lastEditedBy !== currentUserIdentifier) {
          return false
        }
        
        if (o.status !== 'synced') return true 
        return o.updatedAt > sevenDaysAgo 
      })
      loading.value = false
    },
    error: (err) => {
      console.error('History orders liveQuery error:', err)
      loading.value = false
    }
  })

  locationsSub = liveQuery(() => db.refuelingLocations.toArray()).subscribe({
    next: (locations) => {
      const map: Record<string, { name: string }> = {}
      locations.forEach(loc => {
        map[loc.id] = { name: loc.shortName }
      })
      refuelingLocationsMap.value = map
    }
  })
})

onUnmounted(() => {
  if (ordersSub) ordersSub.unsubscribe()
  if (locationsSub) locationsSub.unsubscribe()
})

function getRefuelingLocationName(location: string | string[] | undefined) {
  if (!location) return 'N/A'
  const id = Array.isArray(location) ? location[0] : location
  return refuelingLocationsMap.value[id]?.name || id || 'N/A'
}

function goHome() {
  router.push('/')
}

function viewOrder(orderId: string) {
  router.push({ path: '/fuel-expense/fuel-order', query: { id: orderId } })
}

function formatDate(dateStr: string) {
  if (!dateStr) return 'N/A'
  try {
    const d = new Date(dateStr)
    return d.toLocaleString()
  } catch (e) {
    return dateStr
  }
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

.header-right button {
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
}

.header-right button:hover {
  opacity: 0.8;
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

.loading-state, .empty-state {
  padding: 2rem;
  text-align: center;
  color: var(--text-muted);
}

.orders-list {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  margin-top: 1rem;
}

.order-card {
  border: 1px solid var(--border-color);
  border-radius: 8px;
  padding: 1rem;
  background: var(--card-background);
}


.btn-view {
  background-color: #2563eb;
  color: white;
  border: none;
  padding: 0.5rem 1rem;
  border-radius: 0.375rem;
  font-weight: 600;
  cursor: pointer;
}

.info-row {
  display: flex;
  margin-bottom: 0.25rem;
}

.info-row .label {
  width: 140px;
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
  align-items: flex-end;
  gap: 1.5rem;
  margin-top: 0.75rem;
  padding-top: 0.75rem;
  border-top: 1px dashed var(--border-color);
}

.order-actions-inline {
  margin-left: auto;
}

.status-indicator {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.status-indicator .label {
  font-size: 0.75rem;
  font-weight: 600;
  color: var(--text-muted);
  text-transform: uppercase;
}

.badge {
  display: inline-flex;
  padding: 0.125rem 0.5rem;
  border-radius: 9999px;
  font-size: 0.75rem;
  font-weight: 600;
}

.badge-completed {
  background-color: #d1fae5;
  color: #065f46;
}

.badge-open {
  background-color: #fef3c7;
  color: #92400e;
}

.badge-uploaded {
  background-color: #dbeafe;
  color: #1e40af;
}

.badge-pending {
  background-color: #f3f4f6;
  color: #374151;
}

.badge-failed {
  background-color: #fee2e2;
  color: #991b1b;
}

.badge-orphaned {
  background-color: #e5e7eb;
  color: #374151;
  border: 1px dashed #9ca3af;
}

@media (max-width: 480px) {
  .info-row {
    flex-direction: column;
  }
  .info-row .label {
    width: 100%;
  }
}
</style>
