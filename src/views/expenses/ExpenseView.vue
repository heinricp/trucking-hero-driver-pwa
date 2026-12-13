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
              <span :class="['badge', expense.sync_state === 'synced' ? 'badge-uploaded' : 'badge-pending']">
                {{ expense.sync_state === 'synced' ? 'Synced' : 'Pending' }}
              </span>
            </div>
            <div v-if="expense.sync_state === 'orphaned'" class="warning-message">
              This expense has a sync issue. Please contact support if the problem persists.
            </div>
          </div>

          <!-- Date -->
          <div class="detail-group">
            <label>Date</label>
            <p>{{ formatDate(expense.expense_date) }}</p>
          </div>

          <!-- Truck -->
          <div class="detail-group">
            <label>Truck</label>
            <p>{{ truckName }}</p>
          </div>

          <!-- Expense Type -->
          <div class="detail-group">
            <label>Expense Type</label>
            <p>{{ expenseTypeName }}</p>
          </div>

          <!-- Amount -->
          <div class="detail-group">
            <label>Amount (Rand)</label>
            <p>R {{ expense.amount_incl_vat.toFixed(2) }}</p>
          </div>

          <!-- Payment Option -->
          <div class="detail-group">
            <label>Payment Option</label>
            <p>{{ expense.payment_method }}</p>
          </div>

          <!-- Slip Photo -->
          <div class="detail-group">
            <label>Slip Photo</label>
            <div v-if="previewUrl" class="photo-thumbnail" @click="showImage(previewUrl)">
              <img :src="previewUrl" alt="Slip Photo" />
            </div>
            <div v-else-if="expense.slip_doc_url" class="photo-thumbnail" @click="openRemoteDoc(expense.slip_doc_url)">
              <div class="doc-fallback">📄 View Doc</div>
            </div>
            <p v-else>No photo available</p>
          </div>
        </div>

        <div v-else-if="loading" class="loading-state">Loading expense details...</div>
        <div v-else class="empty-state">Expense not found.</div>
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
import type { LocalExpenseRow, TruckRow, ExpenseTypeRow } from '@/types/domain'

const route = useRoute()
const router = useRouter()

const expenseId = computed(() => route.query.id as string)
const expense = ref<LocalExpenseRow | null>(null)
const truck = ref<TruckRow | null>(null)
const expenseType = ref<ExpenseTypeRow | null>(null)
const loading = ref(true)
const fullscreenImage = ref<string | null>(null)
const previewUrl = ref('')

const truckName = computed(() => truck.value?.registration_number || truck.value?.name || 'N/A')
const expenseTypeName = computed(() => expenseType.value?.name || 'N/A')

onMounted(async () => {
  if (!expenseId.value) {
    loading.value = false
    return
  }

  expense.value = (await db.expenses.get(expenseId.value)) || null

  if (expense.value) {
    if (expense.value.truck_id) {
      truck.value = (await db.trucks.get(expense.value.truck_id)) || null
    }
    if (expense.value.expense_type_id) {
      expenseType.value = (await db.expense_types.get(expense.value.expense_type_id)) || null
    }

    const blobs = await db.document_blobs.where('entity_id').equals(expense.value.id).toArray()
    const slipBlob = blobs.find((b) => b.key.includes('slip'))
    if (slipBlob?.blob) {
      previewUrl.value = URL.createObjectURL(slipBlob.blob)
    }
  }

  loading.value = false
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

async function openRemoteDoc(storagePath: string) {
  const url = await storageService.getBlobUrl(storagePath, 'expense-documents', storagePath)
  if (url) {
    window.open(url, '_blank')
  }
}

function formatDate(dateStr?: string | null) {
  if (!dateStr) return 'N/A'
  const d = new Date(dateStr)
  return isNaN(d.getTime()) ? dateStr : d.toLocaleDateString()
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
  margin-bottom: 1.5rem;
}

.expense-details {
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

.photo-thumbnail {
  width: 140px;
  height: 140px;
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

.doc-fallback {
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--background-color);
  color: var(--primary-color);
  font-weight: 600;
}

.loading-state,
.empty-state {
  text-align: center;
  padding: 2rem;
  color: var(--text-muted);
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
