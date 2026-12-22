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
          <button type="button" class="btn-truck" @click="goBack">
            <span>🚚</span>
            Truck
          </button>
        </div>
      </div>

      <div class="content-section">
        <h1>Add Fuel Expense</h1>
        <h2 v-if="truck">Step 2: Select your fuel order for {{ truck.name || truck.registration_number }}</h2>
        <h2 v-else>Loading truck...</h2>

        <div class="orders-list">
          <div
            v-for="order in openOrders"
            :key="order.id"
            class="order-card"
            @click="selectOrder(order)"
          >
            <div class="order-main-row">
              <div class="order-info">
                <div class="info-row">
                  <span class="label">Truck:</span>
                  <span class="value">{{ truck?.name || truck?.registration_number || 'N/A' }}</span>
                </div>
                <div class="info-row">
                  <span class="label">Supplier order nr:</span>
                  <div class="value-with-badge">
                    <span class="value">{{ order.supplier_order_number || 'N/A' }}</span>
                    <span v-if="order.is_draft" class="badge-draft">Draft</span>
                    <span v-if="order.sync_state === 'orphaned'" class="badge-orphaned">Missing Remote</span>
                  </div>
                </div>
                <div class="info-row">
                  <span class="label">Refueling location:</span>
                  <span class="value">{{ getLocationName(order.location_id) }}</span>
                </div>
              </div>
              <div class="order-action">
                <button
                  v-if="order.supplier_order_doc_url"
                  type="button"
                  class="icon-btn action-icon"
                  title="View Document"
                  @click.stop="viewDocument(order)"
                >
                  📄
                </button>
                <button
                  type="button"
                  class="icon-btn action-icon"
                  title="View on Map"
                  @click.stop="openMap(order)"
                >
                  📍
                </button>
              </div>
            </div>
            <div class="order-footer">
              <button
                type="button"
                class="btn-update-order"
                @click.stop="selectOrder(order)"
              >
                Update Order
              </button>
            </div>
          </div>

          <div v-if="truck && openOrders.length === 0" class="empty-state">
            No open fuel orders found for this truck.
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watchEffect, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { liveQuery } from 'dexie'
import { db } from '@/db'
import { storageService } from '@/services/storageService'
import BrandLogo from '@/components/BrandLogo.vue'
import type { LocalExpenseRow, TruckRow, LocationRow } from '@/types/domain'

const route = useRoute()
const router = useRouter()

const truckId = computed(() => route.query.truckId as string)

const truck = ref<TruckRow | null>(null)
const openOrders = ref<LocalExpenseRow[]>([])
const locationsMap = ref<Map<string, LocationRow>>(new Map())

onMounted(() => {
  if (!truckId.value) {
    router.push('/fuel-expense/select-truck')
  }
})

watchEffect((onCleanup) => {
  const id = truckId.value
  if (!id) {
    truck.value = null
    openOrders.value = []
    return
  }

  const tSub = liveQuery(() => db.trucks.get(id)).subscribe({
    next: (val) => {
      truck.value = val || null
    },
    error: (err) => {
      console.error('Truck liveQuery error:', err)
    },
  })

  const oSub = liveQuery(() =>
    db.expenses
      .where('truck_id')
      .equals(id)
      .filter((e) => e.is_fuel_order && (e.status === 'Open Order' || e.sync_state === 'orphaned'))
      .toArray(),
  ).subscribe({
    next: (val) => {
      openOrders.value = val
    },
    error: (err) => {
      console.error('Open orders liveQuery error:', err)
    },
  })

  const locSub = liveQuery(() => db.locations.toArray()).subscribe({
    next: (locs) => {
      const map = new Map<string, LocationRow>()
      for (const loc of locs) {
        map.set(loc.id, loc)
      }
      locationsMap.value = map
    },
    error: (err) => {
      console.error('Locations liveQuery error:', err)
    },
  })

  onCleanup(() => {
    tSub.unsubscribe()
    oSub.unsubscribe()
    locSub.unsubscribe()
  })
})

function getLocationName(locationId: string | null) {
  if (!locationId) return 'N/A'
  return locationsMap.value.get(locationId)?.name || 'N/A'
}

function getLocationMapUrl(locationId: string | null) {
  if (!locationId) return 'https://www.google.com/maps'
  return locationsMap.value.get(locationId)?.google_maps_url || 'https://www.google.com/maps'
}

function goHome() {
  router.push('/')
}

function goBack() {
  router.push('/fuel-expense/select-truck')
}

function selectOrder(order: LocalExpenseRow) {
  router.push({
    path: '/fuel-expense/complete-order',
    query: { orderId: order.id },
  })
}

async function viewDocument(order: LocalExpenseRow) {
  if (!order.supplier_order_doc_url) return

  const url = await storageService.getBlobUrl(
    `${order.id}:supplier_doc`,
    'expense-documents',
    order.supplier_order_doc_url,
  )
  if (url) {
    window.open(url, '_blank')
  }
}

function openMap(order: LocalExpenseRow) {
  const mapUrl = getLocationMapUrl(order.location_id)
  window.open(mapUrl, '_blank')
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

.btn-home,
.btn-truck {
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

.btn-home:hover,
.btn-truck:hover {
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

.content-section h2 {
  font-size: 1.25rem;
  font-weight: 600;
  margin-bottom: 1.5rem;
  color: var(--text-muted);
}

.orders-list {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.order-card {
  display: flex;
  flex-direction: column;
  padding: 1rem;
  border: 1px solid var(--border-color);
  border-radius: 0.5rem;
  background: var(--card-background);
  text-align: left;
  transition: background-color 0.2s;
  cursor: pointer;
  gap: 1rem;
}

.order-card:hover {
  background-color: var(--background-color);
}

.order-main-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
}

.order-info {
  flex: 1;
}

.info-row {
  display: flex;
  flex-direction: column;
  margin-bottom: 0.25rem;
}

.info-row:last-child {
  margin-bottom: 0;
}

.info-row .label {
  font-size: 0.75rem;
  font-weight: 600;
  color: var(--text-muted);
  text-transform: uppercase;
  letter-spacing: 0.025em;
}

.info-row .value {
  font-size: 1rem;
  font-weight: 500;
  color: var(--text-color);
}

.value-with-badge {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.badge-draft {
  background-color: #fef3c7;
  color: #d97706;
  font-size: 0.7rem;
  font-weight: 700;
  padding: 0.1rem 0.4rem;
  border-radius: 4px;
  text-transform: uppercase;
  border: 1px solid #fcd34d;
}

.badge-orphaned {
  background-color: #fee2e2;
  color: #991b1b;
  font-size: 0.7rem;
  font-weight: 700;
  padding: 0.1rem 0.4rem;
  border-radius: 4px;
  text-transform: uppercase;
  border: 1px solid #fecaca;
}

.icon-btn {
  background: none;
  border: none;
  padding: 0.25rem;
  font-size: 1.25rem;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 8px;
  transition: all 0.2s;
  color: inherit;
}

.order-action {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  align-items: center;
  justify-content: center;
  margin-left: 1rem;
  min-width: 3rem;
}

.order-footer {
  display: flex;
  justify-content: center;
  width: 100%;
  border-top: 1px solid var(--border-color);
  padding-top: 0.75rem;
}

.btn-update-order {
  background-color: var(--primary-color);
  color: white;
  padding: 0.5rem 1.5rem;
  border-radius: 0.375rem;
  font-size: 0.875rem;
  font-weight: 600;
  border: none;
  cursor: pointer;
  white-space: nowrap;
}

.btn-update-order:hover {
  opacity: 0.9;
}

.action-icon {
  width: 2.5rem;
  height: 2.5rem;
  background-color: var(--card-background);
  border: 1px solid var(--border-color);
  box-shadow: 0 1px 2px 0 rgba(0, 0, 0, 0.05);
  color: var(--text-color);
}

.action-icon:hover {
  background-color: var(--background-color);
  border-color: var(--border-color);
  transform: translateY(-1px);
}

.action-icon:active {
  transform: translateY(0);
}

.empty-state {
  text-align: center;
  padding: 2rem;
  color: var(--text-muted);
}
</style>
