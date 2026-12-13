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

        <div v-if="loading" class="loading-state">Loading history...</div>

        <div v-else class="orders-list">
          <div
            v-for="order in historyOrders"
            :key="order.id"
            class="order-card"
          >
            <div class="order-info">
              <div class="info-row">
                <span class="label">Date:</span>
                <span class="value">{{ formatDate(order.expense_date) }}</span>
              </div>
              <div class="info-row">
                <span class="label">Truck:</span>
                <span class="value">{{ getTruckName(order.truck_id) }}</span>
              </div>
              <div class="info-row">
                <span class="label">Supplier order nr:</span>
                <span class="value">{{ order.supplier_order_number || 'N/A' }}</span>
              </div>
              <div class="info-row">
                <span class="label">Refueling location:</span>
                <span class="value">{{ getLocationName(order.location_id) }}</span>
              </div>
              <div class="info-row">
                <span class="label">Liters pumped:</span>
                <span class="value">{{ order.litres_pumped || 'N/A' }} L</span>
              </div>

              <div class="status-row">
                <div class="status-indicator">
                  <span class="label">Status:</span>
                  <span :class="['badge', order.status === 'Complete' ? 'badge-completed' : 'badge-pending']">
                    {{ order.status }}
                  </span>
                </div>
                <div class="status-indicator">
                  <span class="label">Sync:</span>
                  <span :class="['badge', order.sync_state === 'synced' ? 'badge-completed' : 'badge-pending']">
                    {{ order.sync_state === 'synced' ? 'Synced' : 'Pending' }}
                  </span>
                </div>
                <div class="order-actions-inline">
                  <button type="button" class="btn-view" @click="viewOrder(order.id)">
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
import { ref, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { db } from '@/db'
import BrandLogo from '@/components/BrandLogo.vue'
import type { LocalExpenseRow, TruckRow, LocationRow } from '@/types/domain'

const router = useRouter()

const historyOrders = ref<LocalExpenseRow[]>([])
const trucksMap = ref<Map<string, TruckRow>>(new Map())
const locationsMap = ref<Map<string, LocationRow>>(new Map())
const loading = ref(true)

onMounted(async () => {
  const [orders, trucks, locations] = await Promise.all([
    db.expenses
      .where('is_fuel_order')
      .equals(1 as unknown as boolean)
      .filter((e) => e.status !== 'Open Order')
      .toArray(),
    db.trucks.toArray(),
    db.locations.toArray(),
  ])

  historyOrders.value = orders.sort((a, b) => b.updated_on.localeCompare(a.updated_on))

  const tMap = new Map<string, TruckRow>()
  for (const t of trucks) tMap.set(t.id, t)
  trucksMap.value = tMap

  const lMap = new Map<string, LocationRow>()
  for (const l of locations) lMap.set(l.id, l)
  locationsMap.value = lMap

  loading.value = false
})

function getTruckName(truckId: string | null) {
  if (!truckId) return 'N/A'
  const t = trucksMap.value.get(truckId)
  return t ? t.registration_number || t.name : 'N/A'
}

function getLocationName(locationId: string | null) {
  if (!locationId) return 'N/A'
  return locationsMap.value.get(locationId)?.name || 'N/A'
}

function formatDate(dateStr?: string | null) {
  if (!dateStr) return 'N/A'
  const d = new Date(dateStr)
  return isNaN(d.getTime()) ? dateStr : d.toLocaleDateString()
}

function goHome() {
  router.push('/')
}

function viewOrder(orderId: string) {
  router.push({
    path: '/fuel-expense/fuel-order',
    query: { orderId },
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

.content-section {
  padding: 1.25rem;
}

.content-section h1 {
  font-size: 1.5rem;
  font-weight: 700;
  color: var(--text-color);
  margin-bottom: 1.5rem;
}

.loading-state,
.empty-state {
  text-align: center;
  padding: 2rem;
  color: var(--text-muted);
}

.orders-list {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.order-card {
  background: var(--background-color);
  border: 1px solid var(--border-color);
  border-radius: 12px;
  padding: 1rem;
}

.order-info {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.info-row {
  display: flex;
  justify-content: space-between;
  font-size: 0.875rem;
}

.info-row .label {
  color: var(--text-muted);
}

.info-row .value {
  font-weight: 600;
  color: var(--text-color);
}

.status-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 0.5rem;
  padding-top: 0.5rem;
  border-top: 1px solid var(--border-color);
}

.status-indicator {
  display: flex;
  align-items: center;
  gap: 0.25rem;
  font-size: 0.75rem;
}

.status-indicator .label {
  color: var(--text-muted);
}

.badge {
  display: inline-block;
  padding: 0.2rem 0.5rem;
  border-radius: 9999px;
  font-size: 0.75rem;
  font-weight: 600;
}

.badge-completed {
  background: #10b981;
  color: white;
}

.badge-pending {
  background: #f59e0b;
  color: white;
}

.btn-view {
  padding: 0.25rem 0.75rem;
  background: var(--primary-color);
  color: white;
  border: none;
  border-radius: 6px;
  font-size: 0.75rem;
  font-weight: 600;
  cursor: pointer;
}
</style>
