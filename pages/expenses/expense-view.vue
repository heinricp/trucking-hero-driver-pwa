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
        <h1>Expense Details</h1>
        
        <div v-if="expense" class="expense-details">
          <!-- Status -->
          <div class="detail-group">
            <label>Sync Status</label>
            <div class="status-display">
              <span :class="['badge', getSyncStatusClass(expense.status)]">
                {{ getSyncStatusLabel(expense.status) }}
              </span>
            </div>
            <div v-if="expense.status === 'failed' || expense.status === 'orphaned'" class="warning-message">
              This expense has a sync issue. Please contact support if the problem persists.
            </div>
          </div>

          <!-- Date -->
          <div class="detail-group">
            <label>Date and Time</label>
            <p>{{ formatDate(expense.date) }}</p>
          </div>

          <!-- Truck -->
          <div class="detail-group">
            <label>Truck</label>
            <p>{{ expense.truckName || 'N/A' }}</p>
          </div>

          <!-- Expense Type -->
          <div class="detail-group">
            <label>Expense Type</label>
            <p>{{ expense.expenseName || 'N/A' }}</p>
          </div>

          <!-- Amount -->
          <div class="detail-group">
            <label>Amount (Rand)</label>
            <p>R {{ expense.amountRand }}</p>
          </div>

          <!-- Payment Option -->
          <div class="detail-group">
            <label>Payment Option</label>
            <p>{{ expense.paymentOption }}</p>
          </div>

          <!-- Slip Photo -->
          <div class="detail-group">
            <label>Slip Photo</label>
            <div v-if="previewUrl" class="photo-thumbnail" @click="showImage(previewUrl)">
              <img :src="previewUrl" alt="Slip Photo" />
              <div class="source-badge source-local">📱 Local</div>
            </div>
            <div v-else-if="expense.slipPhotoUrl" class="photo-thumbnail" @click="showImage(expense.slipPhotoUrl)">
              <img :src="expense.slipPhotoUrl" alt="Slip Photo" />
              <div class="source-badge source-central">☁️ Central</div>
            </div>
            <p v-else>No photo available</p>
          </div>
        </div>
        <div v-else-if="loading" class="loading-state">
          Loading expense details...
        </div>
        <div v-else class="empty-state">
          Expense not found.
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
import { ref, onMounted, onUnmounted, computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useDb, type DriverExpenseRow } from '~/composables/useDb'

const route = useRoute()
const router = useRouter()
const db = useDb()

const expenseId = computed(() => route.query.id as string)
const expense = ref<DriverExpenseRow | undefined>()
const loading = ref(true)
const fullscreenImage = ref<string | null>(null)
const previewUrl = ref('')

onMounted(async () => {
  if (!expenseId.value) {
    loading.value = false
    return
  }

  const found = await db.driverExpenses.get(expenseId.value)
  if (found) {
    expense.value = found
    if (found.slipPhotoBlob) {
      previewUrl.value = URL.createObjectURL(found.slipPhotoBlob)
    }
  }
  loading.value = false
})

onUnmounted(() => {
  if (previewUrl.value) URL.revokeObjectURL(previewUrl.value)
})

function goHome() {
  router.push('/')
}

function goHistory() {
  router.push('/history/history-view')
}

function formatDate(dateStr: string) {
  if (!dateStr) return 'N/A'
  try {
    return new Date(dateStr).toLocaleString()
  } catch (e) {
    return dateStr
  }
}

function showImage(src: string) {
  fullscreenImage.value = src
}

function closeImage() {
  fullscreenImage.value = null
}

function getSyncStatusLabel(status: DriverExpenseRow['status']) {
  switch (status) {
    case 'synced': return 'Synced'
    case 'failed': return 'Failed'
    case 'orphaned': return 'Orphaned'
    default: return 'Pending'
  }
}

function getSyncStatusClass(status: DriverExpenseRow['status']) {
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
  background: var(--background-color);
  border: 1px solid var(--border-color);
  color: var(--text-color);
  cursor: pointer;
}

.content-section {
  padding: 1.5rem;
}

.content-section h1 {
  font-size: 1.5rem;
  font-weight: 700;
  color: var(--text-color);
  margin-bottom: 1.5rem;
}

.expense-details {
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

.loading-state, .empty-state {
  text-align: center;
  padding: 2rem;
  color: var(--text-muted);
}
</style>
