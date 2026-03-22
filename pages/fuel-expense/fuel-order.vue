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
        <h1>Order History View</h1>
        <h2 v-if="order" class="order-subtitle">
          Order: {{ order.supplierOrderNr || 'N/A' }}
        </h2>
        <h2 v-else-if="loading">Loading order details...</h2>
        <h2 v-else>Order not found</h2>

        <div v-if="order" class="order-details">
          <!-- Status -->
          <div class="detail-group">
            <label>Sync Status</label>
            <div class="status-display">
              <span :class="['badge', getSyncStatusClass(order.status)]">
                {{ getSyncStatusLabel(order.status) }}
              </span>
            </div>
            <div v-if="order.status === 'failed' || order.status === 'orphaned'" class="warning-message">
              This order has a sync issue. Please contact support if the problem persists.
            </div>
          </div>

          <!-- Odometer -->
          <div class="detail-group">
            <label>Odometer</label>
            <p>{{ order.odometer || 'N/A' }}</p>
          </div>

          <!-- Odometer Photo -->
          <div class="detail-group">
            <label>Odometer Photo</label>
            <div v-if="previews.odometerPhoto" class="photo-thumbnail" @click="showImage(previews.odometerPhoto)">
              <img :src="previews.odometerPhoto" alt="Odometer Photo" />
              <div class="source-badge source-local">📱 Local</div>
            </div>
            <div v-else-if="order.odometerPhotoUrls?.length" class="photo-gallery">
              <div v-for="(url, index) in order.odometerPhotoUrls" :key="index" class="photo-thumbnail" @click="showImage(url)">
                <img :src="url" :alt="'Odometer Photo ' + (index + 1)" />
                <div class="source-badge source-central">☁️ Central</div>
              </div>
            </div>
            <p v-else>No photo available</p>
          </div>

          <!-- Liters Pumped -->
          <div class="detail-group">
            <label>Liters Pumped</label>
            <p>{{ order.litersPumped || 'N/A' }}</p>
          </div>

          <!-- Pump Photos -->
          <div class="detail-group">
            <label>Pump Photos</label>
            <div v-if="previews.pumpPhoto1 || previews.pumpPhoto2" class="photo-gallery">
              <div v-if="previews.pumpPhoto1" class="photo-thumbnail" @click="showImage(previews.pumpPhoto1)">
                <img :src="previews.pumpPhoto1" alt="Pump Photo 1" />
                <div class="source-badge source-local">📱 Local</div>
              </div>
              <div v-if="previews.pumpPhoto2" class="photo-thumbnail" @click="showImage(previews.pumpPhoto2)">
                <img :src="previews.pumpPhoto2" alt="Pump Photo 2" />
                <div class="source-badge source-local">📱 Local</div>
              </div>
            </div>
            <div v-else-if="order.pumpPhotoUrls?.length" class="photo-gallery">
              <div v-for="(url, index) in order.pumpPhotoUrls" :key="index" class="photo-thumbnail" @click="showImage(url)">
                <img :src="url" :alt="'Pump Photo ' + (index + 1)" />
                <div class="source-badge source-central">☁️ Central</div>
              </div>
            </div>
            <p v-else>No photo available</p>
          </div>

          <!-- Amount (Rand) -->
          <div v-if="order.amountRand" class="detail-group">
            <label>Amount (Rand)</label>
            <p>{{ order.amountRand }}</p>
          </div>

          <!-- Slip Photo -->
          <div class="detail-group">
            <label>Slip Photo</label>
            <div v-if="previews.slipPhoto" class="photo-thumbnail" @click="showImage(previews.slipPhoto)">
              <img :src="previews.slipPhoto" alt="Slip Photo" />
              <div class="source-badge source-local">📱 Local</div>
            </div>
            <div v-else-if="order.slipPhotoUrls?.length" class="photo-gallery">
              <div v-for="(url, index) in order.slipPhotoUrls" :key="index" class="photo-thumbnail" @click="showImage(url)">
                <img :src="url" :alt="'Slip Photo ' + (index + 1)" />
                <div class="source-badge source-central">☁️ Central</div>
              </div>
            </div>
            <p v-else>No photo available</p>
          </div>
        </div>
      </div>
    </div>

    <!-- Fullscreen Image Viewer -->
    <div v-if="fullscreenImage" class="fullscreen-viewer" @click="closeImage">
      <img :src="fullscreenImage" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, onMounted, onUnmounted, computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useDb, type OrderRow } from '~/composables/useDb'

const route = useRoute()
const router = useRouter()
const db = useDb()

const orderId = computed(() => route.query.id as string)
const order = ref<OrderRow | undefined>()
const loading = ref(true)
const fullscreenImage = ref<string | null>(null)

const previews = reactive({
  odometerPhoto: '',
  pumpPhoto1: '',
  pumpPhoto2: '',
  slipPhoto: ''
})

onMounted(async () => {
  if (!orderId.value) {
    loading.value = false
    return
  }

  const foundOrder = await db.orders.get(orderId.value)
  if (foundOrder) {
    order.value = foundOrder

    // Create object URLs for blobs
    if (foundOrder.odometerPhotoBlob) {
      previews.odometerPhoto = URL.createObjectURL(foundOrder.odometerPhotoBlob)
    }
    if (foundOrder.pumpPhoto1Blob) {
      previews.pumpPhoto1 = URL.createObjectURL(foundOrder.pumpPhoto1Blob)
    }
    if (foundOrder.pumpPhoto2Blob) {
      previews.pumpPhoto2 = URL.createObjectURL(foundOrder.pumpPhoto2Blob)
    }
    if (foundOrder.slipPhotoBlob) {
      previews.slipPhoto = URL.createObjectURL(foundOrder.slipPhotoBlob)
    }
  }
  loading.value = false
})

onUnmounted(() => {
  // Revoke object URLs to prevent memory leaks
  Object.values(previews).forEach(url => {
    if (url) URL.revokeObjectURL(url)
  })
})

function goHome() {
  router.push('/')
}

function goHistory() {
  router.push('/fuel-expense/fuel-order-hist')
}

function showImage(src: string) {
  fullscreenImage.value = src
}

function closeImage() {
  fullscreenImage.value = null
}

function getSyncStatusLabel(status: OrderRow['status']) {
  switch (status) {
    case 'synced': return 'Synced'
    case 'failed': return 'Failed'
    case 'orphaned': return 'Orphaned'
    case 'completed': return 'Pending Sync'
    default: return 'Unknown'
  }
}

function getSyncStatusClass(status: OrderRow['status']) {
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
  background-color: var(--card-background);
  padding: 1.25rem;
  border-bottom: 1px solid var(--border-color);
  display: flex;
  justify-content: space-between;
  align-items: center;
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
  cursor: pointer;
}

.header-right button:hover {
  opacity: 0.8;
}

.header-right button span {
  font-size: 1.125rem;
}

.content-section {
  padding: 1.5rem;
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
  color: var(--text-muted);
  margin-bottom: 1.5rem;
}

.order-details {
  display: flex;
  flex-direction: column;
  gap: 1.5rem;
}

.detail-group {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.detail-group label {
  font-weight: 600;
  color: var(--text-muted);
  font-size: 0.875rem;
}

.detail-group p {
  font-size: 1rem;
  color: var(--text-color);
  margin: 0;
}

.photo-thumbnail {
  width: 150px;
  height: 150px;
  border-radius: 0.5rem;
  overflow: hidden;
  border: 1px solid var(--border-color);
  cursor: pointer;
  position: relative;
}

.source-badge {
  position: absolute;
  bottom: 0;
  left: 0;
  right: 0;
  padding: 2px 4px;
  font-size: 0.7rem;
  font-weight: bold;
  text-align: center;
  color: white;
  text-transform: uppercase;
}

.source-local {
  background-color: rgba(34, 197, 94, 0.85); /* Green */
}

.source-central {
  background-color: rgba(59, 130, 246, 0.85); /* Blue */
}

.photo-thumbnail img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.photo-gallery {
  display: flex;
  gap: 12px;
  overflow-x: auto;
  padding-bottom: 8px;
}

.photo-gallery .photo-thumbnail {
  flex: 0 0 100px;
}

.status-display {
  margin-top: 0.25rem;
}

.badge {
  display: inline-flex;
  padding: 0.25rem 0.75rem;
  border-radius: 9999px;
  font-size: 0.875rem;
  font-weight: 600;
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

.warning-message {
  background-color: #fffbeb;
  color: #b45309;
  padding: 0.75rem;
  border-radius: 0.5rem;
  margin-top: 0.5rem;
  font-size: 0.875rem;
  border: 1px solid #fcd34d;
}

.fullscreen-viewer {
  position: fixed;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  background: rgba(0, 0, 0, 0.8);
  display: flex;
  justify-content: center;
  align-items: center;
  z-index: 1000;
}

.fullscreen-viewer img {
  max-width: 90%;
  max-height: 90%;
}
</style>
