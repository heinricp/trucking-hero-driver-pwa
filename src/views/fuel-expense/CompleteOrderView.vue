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
          <button type="button" class="btn-orders" @click="goOrders">
            <span>📄</span>
            Orders
          </button>
        </div>
      </div>

      <div class="content-section">
        <h1>Complete Order</h1>
        <h2 v-if="order" class="order-subtitle">
          Complete order: {{ order.supplier_order_number || 'N/A' }}
          <button
            v-if="order.supplier_order_doc_url"
            type="button"
            class="btn-view-doc"
            @click="openSupplierDoc"
          >
            📄 View Doc
          </button>
        </h2>
        <h2 v-else-if="loading">Loading order details...</h2>
        <h2 v-else>Order not found</h2>

        <form v-if="order" class="order-form" @submit.prevent="submitOrder">
          <!-- Odometer -->
          <div class="form-group">
            <label for="odometer">Odometer <span class="required">*</span></label>
            <input
              id="odometer"
              v-model.number="formData.odometer"
              type="number"
              inputmode="numeric"
              required
              placeholder="Enter current odometer"
            />
            <div v-if="maxOdometer" class="rate-info">
              Max allowed: {{ maxOdometer.toLocaleString() }}
            </div>
          </div>

          <!-- Odometer Photo -->
          <div class="form-group">
            <label>Odometer photo <span class="required">*</span></label>
            <div class="photo-upload">
              <input
                ref="odometerFile"
                type="file"
                accept="image/*"
                capture="environment"
                style="display: none"
                @change="onFileChange($event, 'odometerPhoto')"
              />
              <button type="button" class="btn-photo" @click="$refs.odometerFile.click()">
                {{ formData.odometerPhoto ? 'Change Photo' : 'Take Photo' }}
              </button>
              <div v-if="previews.odometerPhoto" class="photo-preview">
                <img :src="previews.odometerPhoto" alt="Odometer Preview" />
              </div>
            </div>
          </div>

          <!-- Liters pumped -->
          <div class="form-group">
            <label for="liters">Liters pumped <span class="required">*</span></label>
            <input
              id="liters"
              v-model.number="formData.litersPumped"
              type="number"
              step="0.01"
              inputmode="decimal"
              required
              placeholder="Enter liters pumped"
            />
            <div v-if="maxLiters" class="rate-info">
              Max allowed: {{ maxLiters.toLocaleString() }} L
            </div>
          </div>

          <!-- Pump Photo 1 -->
          <div class="form-group">
            <label class="label-with-action">
              <span>Pump photo 1 <span class="required">*</span></span>
            </label>
            <div class="photo-upload">
              <input
                ref="pumpFile"
                type="file"
                accept="image/*"
                capture="environment"
                style="display: none"
                @change="onFileChange($event, 'pumpPhoto')"
              />
              <button type="button" class="btn-photo" @click="$refs.pumpFile.click()">
                {{ formData.pumpPhoto ? 'Change Photo' : 'Take Photo' }}
              </button>
              <div v-if="previews.pumpPhoto" class="photo-preview">
                <img :src="previews.pumpPhoto" alt="Pump Preview" />
              </div>
            </div>
          </div>

          <!-- Pump Photo 2 -->
          <div class="form-group">
            <label class="label-with-action">
              <span>Pump photo 2 (optional)</span>
            </label>
            <div class="photo-upload">
              <input
                ref="pumpFile2"
                type="file"
                accept="image/*"
                capture="environment"
                style="display: none"
                @change="onFileChange($event, 'pumpPhoto2')"
              />
              <button type="button" class="btn-photo" @click="$refs.pumpFile2.click()">
                {{ formData.pumpPhoto2 ? 'Change Photo' : 'Take Photo' }}
              </button>
              <div v-if="previews.pumpPhoto2" class="photo-preview">
                <img :src="previews.pumpPhoto2" alt="Pump Preview 2" />
              </div>
            </div>
          </div>

          <!-- Amount (Rand) - Conditional for Commercial -->
          <div v-if="isCommercialLocation" class="form-group">
            <label for="amount">Amount (Rand) <span class="required">*</span></label>
            <input
              id="amount"
              v-model.number="formData.amountRand"
              type="number"
              step="0.01"
              inputmode="decimal"
              required
              placeholder="Enter total amount from slip"
            />
          </div>

          <!-- Slip Photo -->
          <div class="form-group">
            <label>Slip photo <span class="required">*</span></label>
            <div class="photo-upload">
              <input
                ref="slipFile"
                type="file"
                accept="image/*"
                capture="environment"
                style="display: none"
                @change="onFileChange($event, 'slipPhoto')"
              />
              <button type="button" class="btn-photo" @click="$refs.slipFile.click()">
                {{ formData.slipPhoto ? 'Change Photo' : 'Take Photo' }}
              </button>
              <div v-if="previews.slipPhoto" class="photo-preview">
                <img :src="previews.slipPhoto" alt="Slip Preview" />
              </div>
            </div>
          </div>

          <div class="form-actions">
            <div v-if="saveError" class="error-message">⚠️ {{ saveError }}</div>
            <div v-else-if="savedLocally" class="success-message">✅ Saved Offline!</div>

            <div v-if="!savedLocally || saveError" class="actions-container">
              <button
                type="submit"
                class="btn-primary"
                :disabled="saving"
              >
                {{ saving ? 'Submitting...' : 'Submit Order' }}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, computed, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { db } from '@/db'
import { useSync } from '@/composables/useSync'
import { useAppStore } from '@/stores/app'
import { compressImage } from '@/utils/image'
import { storageService } from '@/services/storageService'
import BrandLogo from '@/components/BrandLogo.vue'
import type { LocalExpenseRow, TruckRow, LocationRow } from '@/types/domain'

const route = useRoute()
const router = useRouter()
const appStore = useAppStore()
const { enqueueFuelOrderComplete } = useSync()

const orderId = computed(() => (route.query.orderId as string) || (route.query.id as string))
const order = ref<LocalExpenseRow | null>(null)
const truck = ref<TruckRow | null>(null)
const location = ref<LocationRow | null>(null)
const loading = ref(true)
const saving = ref(false)
const savedLocally = ref(false)
const saveError = ref('')

const formData = reactive({
  odometer: null as number | null,
  odometerPhoto: null as Blob | null,
  litersPumped: null as number | null,
  pumpPhoto: null as Blob | null,
  pumpPhoto2: null as Blob | null,
  amountRand: null as number | null,
  slipPhoto: null as Blob | null,
})

const previews = reactive({
  odometerPhoto: '',
  pumpPhoto: '',
  pumpPhoto2: '',
  slipPhoto: '',
})

const isCommercialLocation = computed(() => {
  return location.value?.location_type_name === 'Fuel - Commercial'
})

const maxLiters = computed(() => {
  return truck.value?.fuel_tank_capacity_litre || null
})

const maxOdometer = computed(() => {
  return null
})

onMounted(async () => {
  if (!orderId.value) {
    loading.value = false
    return
  }

  order.value = (await db.expenses.get(orderId.value)) || null

  if (order.value) {
    if (order.value.truck_id) {
      truck.value = (await db.trucks.get(order.value.truck_id)) || null
    }
    if (order.value.location_id) {
      location.value = (await db.locations.get(order.value.location_id)) || null
    }
  }

  loading.value = false
})

function goHome() {
  router.push('/')
}

function goOrders() {
  if (order.value?.truck_id) {
    router.push({
      path: '/fuel-expense/truck-orders',
      query: { truckId: order.value.truck_id },
    })
  } else {
    router.push('/fuel-expense/select-truck')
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

async function onFileChange(
  event: Event,
  field: 'odometerPhoto' | 'pumpPhoto' | 'pumpPhoto2' | 'slipPhoto',
) {
  const input = event.target as HTMLInputElement
  if (input.files && input.files[0]) {
    const file = input.files[0]
    try {
      const compressed = await compressImage(file, 1024, 1024)
      formData[field] = compressed
      previews[field] = URL.createObjectURL(compressed)
    } catch {
      formData[field] = file
      previews[field] = URL.createObjectURL(file)
    }
  }
}

async function submitOrder() {
  if (!order.value) return
  saveError.value = ''

  if (!formData.odometer || !formData.odometerPhoto) {
    saveError.value = 'Odometer reading and photo are required.'
    return
  }

  if (!formData.litersPumped || !formData.pumpPhoto) {
    saveError.value = 'Liters pumped and pump photo 1 are required.'
    return
  }

  if (isCommercialLocation.value && (!formData.amountRand || formData.amountRand <= 0)) {
    saveError.value = 'Amount (Rand) is required for Commercial fuel orders.'
    return
  }

  if (!formData.slipPhoto) {
    saveError.value = 'Slip photo is required.'
    return
  }

  saving.value = true

  try {
    const profile = await db.user_profile.get('current')
    const tenantId = profile?.trucking_hero_client_id || 'default'
    const timestamp = Date.now()
    const now = new Date().toISOString()
    const dateYMD = now.slice(0, 10)

    const odoKey = `odometer_${order.value.id}_${timestamp}`
    const odoPath = `${tenantId}/odometers/${timestamp}_odometer.jpg`

    const pump1Key = `pump1_${order.value.id}_${timestamp}`
    const pump1Path = `${tenantId}/pumps/${timestamp}_pump1.jpg`

    const slipKey = `slip_${order.value.id}_${timestamp}`
    const slipPath = `${tenantId}/slips/${timestamp}_slip.jpg`

    const blobRows = [
      {
        key: odoKey,
        entity_id: order.value.id,
        bucket: 'expense-documents' as const,
        storage_path: odoPath,
        blob: formData.odometerPhoto,
        mime_type: 'image/jpeg',
        sync_state: 'pending_upload' as const,
        created_at: now,
      },
      {
        key: pump1Key,
        entity_id: order.value.id,
        bucket: 'expense-documents' as const,
        storage_path: pump1Path,
        blob: formData.pumpPhoto,
        mime_type: 'image/jpeg',
        sync_state: 'pending_upload' as const,
        created_at: now,
      },
      {
        key: slipKey,
        entity_id: order.value.id,
        bucket: 'expense-documents' as const,
        storage_path: slipPath,
        blob: formData.slipPhoto,
        mime_type: 'image/jpeg',
        sync_state: 'pending_upload' as const,
        created_at: now,
      },
    ]

    let pump2Key: string | undefined
    if (formData.pumpPhoto2) {
      pump2Key = `pump2_${order.value.id}_${timestamp}`
      const pump2Path = `${tenantId}/pumps/${timestamp}_pump2.jpg`
      blobRows.push({
        key: pump2Key,
        entity_id: order.value.id,
        bucket: 'expense-documents' as const,
        storage_path: pump2Path,
        blob: formData.pumpPhoto2,
        mime_type: 'image/jpeg',
        sync_state: 'pending_upload' as const,
        created_at: now,
      })
    }

    await db.document_blobs.bulkPut(blobRows)

    const amount = isCommercialLocation.value ? Number(formData.amountRand) : 0

    let expenseTypeId = order.value.expense_type_id
    if (!expenseTypeId) {
      const fuelType = await db.expense_types.where('system_code').equals('FUEL').first()
      expenseTypeId = fuelType?.id || ''
    }

    await enqueueFuelOrderComplete({
      expenseId: order.value.id,
      detailId: order.value.detail_id,
      expenseTypeId,
      truckId: order.value.truck_id,
      driverId: profile?.user_id || order.value.driver_id || '',
      locationId: order.value.location_id || '',
      expenseDate: dateYMD,
      paymentMethod: order.value.payment_method || 'Account',
      litresPumped: Number(formData.litersPumped),
      odometerKm: Number(formData.odometer),
      amountInclVat: amount,
      vatRatePerc: order.value.vat_rate_perc || 15,
      supplierOrderNumber: order.value.supplier_order_number,
      supplierOrderDocUrl: order.value.supplier_order_doc_url,
      blobKeys: {
        odometer: odoKey,
        pump1: pump1Key,
        pump2: pump2Key,
        slip: slipKey,
      },
    })

    savedLocally.value = true
    appStore.showToast('Fuel order completed successfully', 'success')
    setTimeout(() => {
      router.push('/')
    }, 1000)
  } catch (err: unknown) {
    console.error('Failed to submit fuel order:', err)
    saveError.value = err instanceof Error ? err.message : 'Failed to submit fuel order'
  } finally {
    saving.value = false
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
.btn-orders {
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
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.btn-view-doc {
  background: var(--background-color);
  border: 1px solid var(--border-color);
  padding: 0.25rem 0.5rem;
  border-radius: 6px;
  font-size: 0.875rem;
  color: var(--text-color);
  cursor: pointer;
}

.order-form {
  display: flex;
  flex-direction: column;
  gap: 1.25rem;
}

.form-group {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.form-group label {
  font-size: 0.875rem;
  font-weight: 600;
  color: var(--text-color);
}

.required {
  color: #ef4444;
}

.form-group input {
  padding: 0.75rem;
  border-radius: 8px;
  border: 1px solid var(--border-color);
  background: var(--background-color);
  color: var(--text-color);
  font-size: 1rem;
}

.rate-info {
  font-size: 0.75rem;
  color: var(--text-muted);
}

.photo-upload {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.btn-photo {
  background-color: var(--background-color);
  color: var(--text-color);
  border: 1px solid var(--border-color);
  padding: 0.75rem;
  border-radius: 8px;
  font-weight: 600;
  cursor: pointer;
}

.photo-preview {
  width: 100%;
  max-height: 200px;
  overflow: hidden;
  border-radius: 8px;
  border: 1px solid var(--border-color);
}

.photo-preview img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.form-actions {
  margin-top: 1rem;
}

.actions-container {
  display: flex;
  justify-content: center;
  margin-top: 1rem;
}

.btn-primary {
  width: 100%;
  background-color: var(--primary-color);
  color: white;
  border: none;
  padding: 1rem;
  border-radius: 8px;
  font-weight: 700;
  font-size: 1.125rem;
  cursor: pointer;
  text-align: center;
}

.btn-primary:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.success-message {
  background-color: #d1fae5;
  color: #065f46;
  padding: 1rem;
  border-radius: 8px;
  margin-bottom: 1rem;
  text-align: center;
  font-weight: 600;
  border: 1px solid #10b981;
}

.error-message {
  background-color: #fff7ed;
  color: #c2410c;
  padding: 1rem;
  border-radius: 8px;
  margin-bottom: 1rem;
  text-align: center;
  font-weight: 600;
  border: 1px solid #f97316;
}
</style>
