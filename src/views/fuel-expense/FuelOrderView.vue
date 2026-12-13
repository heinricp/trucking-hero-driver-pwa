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
          <button type="button" class="btn-history" @click="goHistory">
            <span>📜</span>
            History
          </button>
        </div>
      </div>

      <div class="content-section">
        <h1>Fuel Order Details</h1>
        <h2 v-if="order" class="order-subtitle">
          Order: {{ order.supplier_order_number || 'N/A' }}
        </h2>
        <h2 v-else-if="loading">Loading order details...</h2>
        <h2 v-else>Order not found</h2>

        <div v-if="order" class="order-details">
          <!-- Status -->
          <div class="detail-group">
            <label>Status</label>
            <div class="status-display">
              <span :class="['badge', getStatusClass(order.status)]">
                {{ order.status }}
              </span>
            </div>
            <div v-if="order.sync_state === 'orphaned'" class="warning-message">
              This order has a sync issue or was deleted remotely.
            </div>
          </div>

          <!-- Location -->
          <div class="detail-group">
            <label>Refueling Location</label>
            <p>{{ locationName }}</p>
          </div>

          <!-- Supplier Document -->
          <div v-if="order.supplier_order_doc_url" class="detail-group">
            <label>Supplier Order Document</label>
            <button type="button" class="btn-doc" @click="openSupplierDoc">
              📄 View Supplier Order Doc
            </button>
          </div>

          <!-- If Open Order, button to Complete -->
          <div v-if="order.status === 'Open Order'" class="action-section">
            <button type="button" class="btn-complete-order" @click="goToComplete">
              Complete Fuel Order
            </button>
          </div>

          <!-- Odometer -->
          <div v-if="order.odometer_km" class="detail-group">
            <label>Odometer</label>
            <p>{{ order.odometer_km }} km</p>
          </div>

          <!-- Odometer Photo -->
          <div v-if="odometerPreview" class="detail-group">
            <label>Odometer Photo</label>
            <div class="photo-thumbnail" @click="showImage(odometerPreview)">
              <img :src="odometerPreview" alt="Odometer Photo" />
            </div>
          </div>

          <!-- Liters Pumped -->
          <div v-if="order.litres_pumped" class="detail-group">
            <label>Liters Pumped</label>
            <p>{{ order.litres_pumped }} L</p>
          </div>

          <!-- Pump Photos -->
          <div v-if="pump1Preview || pump2Preview" class="detail-group">
            <label>Pump Photos</label>
            <div class="photo-gallery">
              <div v-if="pump1Preview" class="photo-thumbnail" @click="showImage(pump1Preview)">
                <img :src="pump1Preview" alt="Pump Photo 1" />
              </div>
              <div v-if="pump2Preview" class="photo-thumbnail" @click="showImage(pump2Preview)">
                <img :src="pump2Preview" alt="Pump Photo 2" />
              </div>
            </div>
          </div>

          <!-- Amount -->
          <div v-if="order.amount_incl_vat" class="detail-group">
            <label>Amount (Rand)</label>
            <p>R {{ order.amount_incl_vat.toFixed(2) }}</p>
          </div>

          <!-- Slip Photo -->
          <div v-if="slipPreview" class="detail-group">
            <label>Slip Photo</label>
            <div class="photo-thumbnail" @click="showImage(slipPreview)">
              <img :src="slipPreview" alt="Slip Photo" />
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Fullscreen Image Viewer -->
    <div v-if="fullscreenImage" class="fullscreen-viewer" @click="closeImage">
      <img :src="fullscreenImage" alt="Fullscreen View" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { db } from '@/db'
import { storageService } from '@/services/storageService'
import BrandLogo from '@/components/BrandLogo.vue'
import type { LocalExpenseRow, LocationRow } from '@/types/domain'

const route = useRoute()
const router = useRouter()

const orderId = computed(() => (route.query.orderId as string) || (route.query.id as string))
const order = ref<LocalExpenseRow | null>(null)
const location = ref<LocationRow | null>(null)
const loading = ref(true)
const fullscreenImage = ref<string | null>(null)

const odometerPreview = ref('')
const pump1Preview = ref('')
const pump2Preview = ref('')
const slipPreview = ref('')

const locationName = computed(() => location.value?.name || 'N/A')

onMounted(async () => {
  if (!orderId.value) {
    loading.value = false
    return
  }

  order.value = (await db.expenses.get(orderId.value)) || null

  if (order.value) {
    if (order.value.location_id) {
      location.value = (await db.locations.get(order.value.location_id)) || null
    }

    const blobs = await db.document_blobs.where('entity_id').equals(order.value.id).toArray()
    for (const b of blobs) {
      if (b.key.includes('odometer') && b.blob) {
        odometerPreview.value = URL.createObjectURL(b.blob)
      }
      if (b.key.includes('pump1') && b.blob) {
        pump1Preview.value = URL.createObjectURL(b.blob)
      }
      if (b.key.includes('pump2') && b.blob) {
        pump2Preview.value = URL.createObjectURL(b.blob)
      }
      if (b.key.includes('slip') && b.blob) {
        slipPreview.value = URL.createObjectURL(b.blob)
      }
    }
  }

  loading.value = false
})

function goHome() {
  router.push('/')
}

function goHistory() {
  router.push('/fuel-expense/fuel-order-hist')
}

function goToComplete() {
  if (order.value) {
    router.push({
      path: '/fuel-expense/complete-order',
      query: { orderId: order.value.id },
    })
  }
}

async function openSupplierDoc() {
  if (!order.value?.supplier_order_doc_url) return
  const url = await storageService.getBlobUrl(
    order.value.supplier_order_doc_url,
    'expense-documents',
    order.value.supplier_order_doc_url,
  )
  if (url) {
    window.open(url, '_blank')
  }
}

function showImage(src: string) {
  fullscreenImage.value = src
}

function closeImage() {
  fullscreenImage.value = null
}

function getStatusClass(status: string) {
  switch (status) {
    case 'Complete':
      return 'badge-uploaded'
    case 'Incomplete':
      return 'badge-pending'
    case 'Open Order':
      return 'badge-open'
    default:
      return 'badge-pending'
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

.btn-home,
.btn-history {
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
  margin-bottom: 0.5rem;
}

.order-subtitle {
  font-size: 1.125rem;
  font-weight: 600;
  margin-bottom: 1.5rem;
  color: var(--text-muted);
}

.order-details {
  display: flex;
  flex-direction: column;
  gap: 1.25rem;
}

.detail-group {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.detail-group label {
  font-size: 0.875rem;
  font-weight: 600;
  color: var(--text-muted);
}

.detail-group p {
  margin: 0;
  font-size: 1rem;
  color: var(--text-color);
}

.badge {
  display: inline-block;
  padding: 0.25rem 0.75rem;
  border-radius: 9999px;
  font-size: 0.75rem;
  font-weight: 600;
}

.badge-open {
  background: #3b82f6;
  color: white;
}

.badge-pending {
  background: #f59e0b;
  color: white;
}

.badge-uploaded {
  background: #10b981;
  color: white;
}

.warning-message {
  color: #ef4444;
  font-size: 0.875rem;
  margin-top: 0.5rem;
}

.btn-doc {
  align-self: flex-start;
  padding: 0.5rem 1rem;
  background: var(--background-color);
  border: 1px solid var(--border-color);
  border-radius: 8px;
  color: var(--text-color);
  font-weight: 600;
  cursor: pointer;
}

.action-section {
  margin-top: 0.5rem;
}

.btn-complete-order {
  width: 100%;
  padding: 1rem;
  background: var(--primary-color);
  color: white;
  border: none;
  border-radius: 8px;
  font-weight: 600;
  font-size: 1rem;
  cursor: pointer;
}

.photo-gallery {
  display: flex;
  gap: 0.75rem;
}

.photo-thumbnail {
  width: 120px;
  height: 120px;
  border-radius: 8px;
  overflow: hidden;
  border: 1px solid var(--border-color);
  cursor: pointer;
}

.photo-thumbnail img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.fullscreen-viewer {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(0, 0, 0, 0.9);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 10000;
  padding: 1rem;
}

.fullscreen-viewer img {
  max-width: 100%;
  max-height: 100%;
  object-fit: contain;
}
</style>
