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
          Order: {{ order.supplier_order_number || 'N/A' }}
        </h2>
        <h2 v-else-if="loading">Loading order details...</h2>
        <h2 v-else>Order not found</h2>

        <div v-if="order" class="order-details">
          <!-- Sync Status -->
          <div class="detail-group">
            <label>Sync Status</label>
            <div class="status-display">
              <span :class="['badge', getSyncStatusClass(derivedSyncStatus)]">
                {{ getSyncStatusLabel(derivedSyncStatus) }}
              </span>
            </div>
            <div
              v-if="derivedSyncStatus === 'failed' || derivedSyncStatus === 'orphaned'"
              class="warning-message"
            >
              <div>This order has a sync issue. Please contact support if the problem persists.</div>
              <div v-if="failedSyncError" class="warning-detail">{{ failedSyncError }}</div>
            </div>
          </div>

          <!-- Odometer -->
          <div class="detail-group">
            <label>Odometer</label>
            <p>{{ order.odometer_km || 'N/A' }}</p>
          </div>

          <!-- Odometer Photo -->
          <div class="detail-group">
            <label>Odometer Photo</label>
            <div
              v-if="localPreviews.odometerPhoto"
              class="photo-thumbnail"
              @click="showImage(localPreviews.odometerPhoto)"
            >
              <img :src="localPreviews.odometerPhoto" alt="Odometer Photo" />
              <div class="source-badge source-local">📱 Local</div>
            </div>
            <div
              v-else-if="centralUrls.odometerPhoto"
              class="photo-thumbnail"
              @click="showImage(centralUrls.odometerPhoto)"
            >
              <img :src="centralUrls.odometerPhoto" alt="Odometer Photo" />
              <div class="source-badge source-central">☁️ Central</div>
            </div>
            <p v-else>No photo available</p>
          </div>

          <!-- Liters Pumped -->
          <div class="detail-group">
            <label>Liters Pumped</label>
            <p>{{ order.litres_pumped || 'N/A' }}</p>
          </div>

          <!-- Pump Photos -->
          <div class="detail-group">
            <label>Pump Photos</label>
            <div v-if="localPreviews.pumpPhoto1 || localPreviews.pumpPhoto2" class="photo-gallery">
              <div
                v-if="localPreviews.pumpPhoto1"
                class="photo-thumbnail"
                @click="showImage(localPreviews.pumpPhoto1)"
              >
                <img :src="localPreviews.pumpPhoto1" alt="Pump Photo 1" />
                <div class="source-badge source-local">📱 Local</div>
              </div>
              <div
                v-if="localPreviews.pumpPhoto2"
                class="photo-thumbnail"
                @click="showImage(localPreviews.pumpPhoto2)"
              >
                <img :src="localPreviews.pumpPhoto2" alt="Pump Photo 2" />
                <div class="source-badge source-local">📱 Local</div>
              </div>
            </div>
            <div
              v-else-if="centralUrls.pumpPhoto1 || centralUrls.pumpPhoto2"
              class="photo-gallery"
            >
              <div
                v-if="centralUrls.pumpPhoto1"
                class="photo-thumbnail"
                @click="showImage(centralUrls.pumpPhoto1)"
              >
                <img :src="centralUrls.pumpPhoto1" alt="Pump Photo 1" />
                <div class="source-badge source-central">☁️ Central</div>
              </div>
              <div
                v-if="centralUrls.pumpPhoto2"
                class="photo-thumbnail"
                @click="showImage(centralUrls.pumpPhoto2)"
              >
                <img :src="centralUrls.pumpPhoto2" alt="Pump Photo 2" />
                <div class="source-badge source-central">☁️ Central</div>
              </div>
            </div>
            <p v-else>No photo available</p>
          </div>

          <!-- Amount (Rand) -->
          <div v-if="order.amount_incl_vat" class="detail-group">
            <label>Amount (Rand)</label>
            <p>{{ order.amount_incl_vat }}</p>
          </div>

          <!-- Slip Photo -->
          <div class="detail-group">
            <label>Slip Photo</label>
            <div
              v-if="localPreviews.slipPhoto"
              class="photo-thumbnail"
              @click="showImage(localPreviews.slipPhoto)"
            >
              <img :src="localPreviews.slipPhoto" alt="Slip Photo" />
              <div class="source-badge source-local">📱 Local</div>
            </div>
            <div
              v-else-if="centralUrls.slipPhoto"
              class="photo-thumbnail"
              @click="showImage(centralUrls.slipPhoto)"
            >
              <img :src="centralUrls.slipPhoto" alt="Slip Photo" />
              <div class="source-badge source-central">☁️ Central</div>
            </div>
            <p v-else>No photo available</p>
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
import { ref, reactive, computed, onMounted, onUnmounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { db } from '@/db'
import { storageService } from '@/services/storageService'
import BrandLogo from '@/components/BrandLogo.vue'
import type { LocalExpenseRow } from '@/types/domain'

type DerivedSyncStatus = 'synced' | 'pending' | 'failed' | 'orphaned'

const route = useRoute()
const router = useRouter()

const orderId = computed(() => (route.query.orderId as string) || (route.query.id as string))
const order = ref<LocalExpenseRow | null>(null)
const hasFailedSync = ref(false)
const failedSyncError = ref('')
const loading = ref(true)
const fullscreenImage = ref<string | null>(null)

const localPreviews = reactive({
  odometerPhoto: '',
  pumpPhoto1: '',
  pumpPhoto2: '',
  slipPhoto: '',
})

const centralUrls = reactive({
  odometerPhoto: '',
  pumpPhoto1: '',
  pumpPhoto2: '',
  slipPhoto: '',
})

const derivedSyncStatus = computed<DerivedSyncStatus>(() => {
  if (!order.value) return 'pending'
  if (order.value.sync_state === 'orphaned') return 'orphaned'
  if (hasFailedSync.value) return 'failed'
  if (order.value.sync_state === 'synced') return 'synced'
  return 'pending'
})

onMounted(async () => {
  if (!orderId.value) {
    loading.value = false
    return
  }

  order.value = (await db.expenses.get(orderId.value)) || null

  if (order.value) {
    const id = order.value.id

    const queueItems = await db.sync_queue.where('entity_id').equals(id).toArray()
    hasFailedSync.value = queueItems.some((item) => item.status === 'failed')
    const issueItem = queueItems.find((item) => item.status === 'failed' || item.status === 'orphaned')
    failedSyncError.value = issueItem?.last_error || ''

    const blobs = await db.document_blobs.where('entity_id').equals(id).toArray()
    for (const b of blobs) {
      if (b.key.startsWith('draft_') || !b.blob) continue
      if (b.key.includes('odometer') && !localPreviews.odometerPhoto) {
        localPreviews.odometerPhoto = URL.createObjectURL(b.blob)
      } else if (b.key.includes('pump1') && !localPreviews.pumpPhoto1) {
        localPreviews.pumpPhoto1 = URL.createObjectURL(b.blob)
      } else if (b.key.includes('pump2') && !localPreviews.pumpPhoto2) {
        localPreviews.pumpPhoto2 = URL.createObjectURL(b.blob)
      } else if (b.key.includes('slip') && !localPreviews.slipPhoto) {
        localPreviews.slipPhoto = URL.createObjectURL(b.blob)
      }
    }

    const remoteResolvers: Promise<void>[] = []

    if (!localPreviews.odometerPhoto && order.value.odometer_photo_url) {
      remoteResolvers.push(
        storageService
          .getBlobUrl(`${id}:odometer_remote`, 'expense-documents', order.value.odometer_photo_url)
          .then((url) => {
            if (url) centralUrls.odometerPhoto = url
          }),
      )
    }
    if (!localPreviews.pumpPhoto1 && order.value.pump_photo_1_url) {
      remoteResolvers.push(
        storageService
          .getBlobUrl(`${id}:pump1_remote`, 'expense-documents', order.value.pump_photo_1_url)
          .then((url) => {
            if (url) centralUrls.pumpPhoto1 = url
          }),
      )
    }
    if (!localPreviews.pumpPhoto2 && order.value.pump_photo_2_url) {
      remoteResolvers.push(
        storageService
          .getBlobUrl(`${id}:pump2_remote`, 'expense-documents', order.value.pump_photo_2_url)
          .then((url) => {
            if (url) centralUrls.pumpPhoto2 = url
          }),
      )
    }
    if (!localPreviews.slipPhoto && order.value.slip_doc_url) {
      remoteResolvers.push(
        storageService
          .getBlobUrl(`${id}:slip_remote`, 'expense-documents', order.value.slip_doc_url)
          .then((url) => {
            if (url) centralUrls.slipPhoto = url
          }),
      )
    }

    await Promise.all(remoteResolvers)
  }

  loading.value = false
})

onUnmounted(() => {
  for (const url of Object.values(localPreviews)) {
    if (url && url.startsWith('blob:')) URL.revokeObjectURL(url)
  }
  for (const url of Object.values(centralUrls)) {
    if (url && url.startsWith('blob:')) URL.revokeObjectURL(url)
  }
})

function goHome() {
  router.push('/')
}

function goHistory() {
  router.push('/history/history-view')
}

function showImage(src: string) {
  fullscreenImage.value = src
}

function closeImage() {
  fullscreenImage.value = null
}

function getSyncStatusLabel(status: DerivedSyncStatus) {
  switch (status) {
    case 'synced':
      return 'Synced'
    case 'failed':
      return 'Failed'
    case 'orphaned':
      return 'Orphaned'
    case 'pending':
      return 'Pending Sync'
    default:
      return 'Unknown'
  }
}

function getSyncStatusClass(status: DerivedSyncStatus) {
  switch (status) {
    case 'synced':
      return 'badge-uploaded'
    case 'failed':
      return 'badge-failed'
    case 'orphaned':
      return 'badge-orphaned'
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

.btn-home:hover,
.btn-history:hover {
  opacity: 0.8;
}

.btn-home span,
.btn-history span {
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
  margin-bottom: 1.5rem;
  color: var(--text-muted);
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
  font-size: 0.875rem;
  font-weight: 600;
  color: var(--text-muted);
}

.detail-group p {
  margin: 0;
  font-size: 1rem;
  color: var(--text-color);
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

.warning-detail {
  margin-top: 0.375rem;
  font-weight: 600;
  color: #991b1b;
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

.photo-thumbnail img {
  width: 100%;
  height: 100%;
  object-fit: cover;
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
  background-color: rgba(34, 197, 94, 0.85);
}

.source-central {
  background-color: rgba(59, 130, 246, 0.85);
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

.fullscreen-viewer {
  position: fixed;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  background: rgba(0, 0, 0, 0.8);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
}

.fullscreen-viewer img {
  max-width: 90%;
  max-height: 90%;
}
</style>
