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
        <h2 v-if="truck">Step 2: Select your fuel order for {{ truck.registration_number || truck.name }}</h2>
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
                  <span class="value">{{ truck?.registration_number || truck?.name || 'N/A' }}</span>
                </div>
                <div class="info-row">
                  <span class="label">Supplier order nr:</span>
                  <div class="value-with-badge">
                    <span class="value">{{ order.supplier_order_number || 'N/A' }}</span>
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
import { computed, ref, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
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

onMounted(async () => {
  const id = truckId.value
  if (!id) {
    router.push('/fuel-expense/select-truck')
    return
  }

  truck.value = (await db.trucks.get(id)) || null

  const orders = await db.expenses
    .where('truck_id')
    .equals(id)
    .filter((e) => e.is_fuel_order && e.status === 'Open Order')
    .toArray()

  openOrders.value = orders

  const locs = await db.locations.toArray()
  const map = new Map<string, LocationRow>()
  for (const loc of locs) {
    map.set(loc.id, loc)
  }
  locationsMap.value = map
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
    path: '/fuel-expense/fuel-order',
    query: { orderId: order.id },
  })
}

async function viewDocument(order: LocalExpenseRow) {
  if (!order.supplier_order_doc_url) return

  const cached = await db.document_blobs.get(order.supplier_order_doc_url)
  if (cached?.blob) {
    const url = URL.createObjectURL(cached.blob)
    window.open(url, '_blank')
    return
  }

  const signedUrl = await storageService.getBlobUrl(
    order.supplier_order_doc_url,
    'expense-documents',
    order.supplier_order_doc_url,
  )
  if (signedUrl) {
    window.open(signedUrl, '_blank')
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
  gap: 1rem;
}

.order-card {
  background: var(--background-color);
  border: 1px solid var(--border-color);
  border-radius: 12px;
  padding: 1rem;
  cursor: pointer;
  transition: all 0.2s;
}

.order-card:hover {
  border-color: var(--primary-color);
}

.order-main-row {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  margin-bottom: 1rem;
}

.order-info {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  flex: 1;
}

.info-row {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  font-size: 0.875rem;
}

.info-row .label {
  color: var(--text-muted);
  min-width: 140px;
}

.info-row .value {
  font-weight: 600;
  color: var(--text-color);
}

.order-action {
  display: flex;
  gap: 0.5rem;
}

.icon-btn {
  background: var(--card-background);
  border: 1px solid var(--border-color);
  border-radius: 8px;
  padding: 0.5rem;
  font-size: 1.25rem;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 40px;
  height: 40px;
}

.order-footer {
  border-top: 1px solid var(--border-color);
  padding-top: 0.75rem;
}

.btn-update-order {
  width: 100%;
  padding: 0.75rem;
  background: var(--primary-color);
  color: white;
  border: none;
  border-radius: 8px;
  font-weight: 600;
  font-size: 0.875rem;
  cursor: pointer;
}

.empty-state {
  text-align: center;
  padding: 2rem;
  color: var(--text-muted);
}
</style>
