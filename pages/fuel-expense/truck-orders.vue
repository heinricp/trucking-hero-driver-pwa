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
        <h2 v-if="truck">Step 2: Select your fuel order for {{ truck.name }}</h2>
        <h2 v-else>Loading truck...</h2>

        <div class="orders-list">
          <div 
            v-for="order in (openOrders || [])" 
            :key="order.id"
            class="order-card"
            @click="selectOrder(order)"
          >
            <div class="order-main-row">
              <div class="order-info">
                <div class="info-row">
                  <span class="label">Truck:</span>
                  <span class="value">{{ order.truckName || truck?.name || 'N/A' }}</span>
                </div>
                <div class="info-row">
                  <span class="label">Supplier order nr:</span>
                  <div class="value-with-badge">
                    <span class="value">{{ order.supplierOrderNr || 'N/A' }}</span>
                    <span v-if="order.status === 'busy'" class="badge-draft">Draft</span>
                    <span v-if="order.status === 'orphaned'" class="badge-orphaned">Missing Remote</span>
                  </div>
                </div>
                <div class="info-row">
                  <span class="label">Refueling location:</span>
                  <span class="value">{{ getRefuelingLocationName(order.refuelingLocationName) }}</span>
                </div>
              </div>
              <div class="order-action">
                <button 
                  v-if="order.supplierOrderDocUrl" 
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
          
          <div v-if="truck && (openOrders || []).length === 0" class="empty-state">
            No open fuel orders found for this truck.
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watchEffect } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import pkg from 'dexie'
const { liveQuery } = pkg
import { useDb, type OrderRow, type TruckRow } from '~/composables/useDb'
import { log } from '~/utils/db'

const route = useRoute()
const router = useRouter()
const db = useDb()

const truckId = computed(() => route.query.truckId as string)

// Robust reactivity using watchEffect instead of complex RxJS streams
const truck = ref<TruckRow | undefined>()
const openOrders = ref<OrderRow[]>([])
const loading = ref(true)
const refuelingLocationsMap = ref<Record<string, { name: string, gisLink?: string }>>({})

watchEffect((onCleanup) => {
  const id = truckId.value
  log('debug', `truckId updated: ${id}`)
  console.log('[DEBUG_LOG] truckId updated:', id)
  
  if (!id) {
    truck.value = undefined
    openOrders.value = []
    loading.value = false
    return
  }

  loading.value = true

  // Subscribe to Truck details
  const tSub = liveQuery(() => db.trucks.get(id)).subscribe({
    next: (val) => {
      log('debug', `Truck data received from IndexedDB: ${val?.name}`)
      console.log('[DEBUG_LOG] Truck data received from IndexedDB:', val?.name)
      truck.value = val as TruckRow
      loading.value = false
    },
    error: (err) => {
      console.error('[DEBUG_LOG] Truck liveQuery error:', err)
      loading.value = false
    }
  })

  // Subscribe to Open Orders
  const oSub = liveQuery(() => 
    db.orders
      .where('truckId')
      .equals(id)
      .filter(order => 
        (order.status === 'pending' || order.status === 'busy' || order.status === 'orphaned') && 
        order.fuelExpense === 'Fuel'
      )
      .toArray()
  ).subscribe({
    next: (val) => {
      log('debug', `Open orders received from IndexedDB. Count: ${val?.length}`)
      console.log('[DEBUG_LOG] Open orders received from IndexedDB. Count:', val?.length)
      openOrders.value = val as OrderRow[]
    },
    error: (err) => {
      console.error('[DEBUG_LOG] Orders liveQuery error:', err)
    }
  })

  // Subscribe to Refueling Locations for name resolution
  const rlSub = liveQuery(() => db.refuelingLocations.toArray()).subscribe({
    next: (locations) => {
      const map: Record<string, { name: string, gisLink?: string }> = {}
      locations.forEach(loc => {
        map[loc.id] = { name: loc.shortName, gisLink: loc.gisLink }
      })
      refuelingLocationsMap.value = map
    },
    error: (err) => {
      console.error('[DEBUG_LOG] RefuelingLocations liveQuery error:', err)
    }
  })

  onCleanup(() => {
    log('debug', `Cleaning up subscriptions for truckId: ${id}`)
    console.log('[DEBUG_LOG] Cleaning up subscriptions for truckId:', id)
    tSub.unsubscribe()
    oSub.unsubscribe()
    rlSub.unsubscribe()
  })
})

function getRefuelingLocationName(location: string | string[] | undefined) {
  if (!location) return 'N/A'
  const id = Array.isArray(location) ? location[0] : location
  return refuelingLocationsMap.value[id]?.name || id || 'N/A'
}

function getGisLink(location: string | string[] | undefined) {
  if (!location) return 'https://www.google.co.za/maps'
  const id = Array.isArray(location) ? location[0] : location
  return refuelingLocationsMap.value[id]?.gisLink || 'https://www.google.co.za/maps'
}

function viewDocument(order: OrderRow) {
  if (order.supplierOrderDocBlob) {
    try {
      const url = URL.createObjectURL(order.supplierOrderDocBlob)
      const viewableTypes = ['application/pdf', 'image/jpeg', 'image/png', 'image/gif', 'text/plain']
      const isViewable = viewableTypes.includes(order.supplierOrderDocBlob.type)
      
      if (isViewable) {
        window.open(url, '_blank')
      } else {
        const link = document.createElement('a')
        link.href = url
        link.download = order.supplierOrderDocFilename || 'supplier-order-doc'
        document.body.appendChild(link)
        link.click()
        document.body.removeChild(link)
        setTimeout(() => URL.revokeObjectURL(url), 100)
      }
    } catch (e) {
      console.error('Failed to open local document:', e)
      if (order.supplierOrderDocUrl) openUrl(order.supplierOrderDocUrl)
    }
  } else if (order.supplierOrderDocUrl) {
    openUrl(order.supplierOrderDocUrl)
  }
}

function openUrl(url: string | undefined) {
  if (!url) return
  // Ensure the URL is absolute for external links
  let targetUrl = url.trim()
  if (targetUrl && !/^https?:\/\//i.test(targetUrl)) {
    targetUrl = `https://${targetUrl}`
  }
  window.open(targetUrl, '_blank')
}

function openMap(order: OrderRow) {
  const url = getGisLink(order.refuelingLocationName)
  openUrl(url)
}

function goHome() {
  router.push('/')
}

function goBack() {
  router.push('/fuel-expense/select-truck')
}


function selectOrder(order: OrderRow) {
  router.push({
    path: '/fuel-expense/complete-order',
    query: { orderId: order.id }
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
  align-items: flex-start;
  gap: 0.75rem;
}

.btn-home, .btn-truck {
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

.btn-home:hover, .btn-truck:hover {
  opacity: 0.8;
}

.btn-home span, .btn-truck span {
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
  color: #d97706; /* Darker amber for readability */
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
  padding: 2rem;
  text-align: center;
  color: var(--text-muted);
}
</style>
