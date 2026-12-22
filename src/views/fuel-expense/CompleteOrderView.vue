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
            <div
              v-if="!isCommercialLocation && maxExpenseAmount && negotiatedPricePerLitre"
              class="rate-info"
            >
              Max amount: R {{ maxExpenseAmount.toLocaleString() }} (R
              {{ negotiatedPricePerLitre.toFixed(2) }}/L)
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
            <div v-if="maxExpenseAmount" class="rate-info">
              Max allowed: R {{ maxExpenseAmount.toLocaleString() }}
            </div>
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
                v-if="!isFormComplete"
                type="button"
                class="btn-primary"
                :disabled="saving"
                @click="saveProgress"
              >
                {{ saving ? 'Saving...' : 'Save Progress' }}
              </button>
              <button
                v-else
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
import { ref, reactive, computed, onMounted, onUnmounted, toRaw } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { db } from '@/db'
import { useSync } from '@/composables/useSync'
import { useAppStore } from '@/stores/app'
import { compressImage } from '@/utils/image'
import { storageService } from '@/services/storageService'
import BrandLogo from '@/components/BrandLogo.vue'
import type {
  LocalExpenseRow,
  TruckRow,
  LocationRow,
  ExpenseTypeRow,
  DocumentBlobRow,
} from '@/types/domain'

const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024

const route = useRoute()
const router = useRouter()
const appStore = useAppStore()
const { enqueueFuelOrderComplete } = useSync()

const orderId = computed(() => (route.query.orderId as string) || (route.query.id as string))
const order = ref<LocalExpenseRow | null>(null)
const truck = ref<TruckRow | null>(null)
const location = ref<LocationRow | null>(null)
const expenseType = ref<ExpenseTypeRow | null>(null)
const negotiatedPricePerLitre = ref<number | null>(null)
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

type PhotoField = 'odometerPhoto' | 'pumpPhoto' | 'pumpPhoto2' | 'slipPhoto'

function toNullableNumber(val: unknown): number | null {
  if (val === null || val === undefined || val === '') return null
  const num = Number(val)
  return Number.isNaN(num) ? null : num
}

function draftKeys(id: string) {
  return {
    odometerPhoto: `draft_odometer_${id}`,
    pumpPhoto: `draft_pump1_${id}`,
    pumpPhoto2: `draft_pump2_${id}`,
    slipPhoto: `draft_slip_${id}`,
  }
}

function setPreview(field: PhotoField, blob: Blob) {
  if (previews[field] && previews[field].startsWith('blob:')) {
    URL.revokeObjectURL(previews[field])
  }
  previews[field] = URL.createObjectURL(blob)
}

const isCommercialLocation = computed(() => {
  return location.value?.location_type_name === 'Fuel - Commercial'
})

const maxLiters = computed(() => {
  return truck.value?.fuel_tank_capacity_litre || null
})

const maxOdometer = computed(() => {
  if (truck.value?.prior_max_odometer_km && truck.value?.max_range_per_tank_km) {
    return truck.value.prior_max_odometer_km + truck.value.max_range_per_tank_km
  }
  return null
})

const maxExpenseAmount = computed(() => {
  const max = expenseType.value?.max_expense_amount
  return max && max > 0 ? max : null
})

const isFormComplete = computed(() => {
  if (!order.value) return false

  const odo = toNullableNumber(formData.odometer)
  const liters = toNullableNumber(formData.litersPumped)
  const amount = toNullableNumber(formData.amountRand)

  const hasOdometer = odo !== null && odo > 0
  const hasOdometerPhoto = Boolean(formData.odometerPhoto)
  const hasLiters = liters !== null && liters > 0
  const hasPumpPhoto = Boolean(formData.pumpPhoto)
  const hasSlipPhoto = Boolean(formData.slipPhoto)

  const basicFields = hasOdometer && hasOdometerPhoto && hasLiters && hasPumpPhoto && hasSlipPhoto

  if (isCommercialLocation.value) {
    return basicFields && amount !== null && amount > 0
  }
  return basicFields
})

onMounted(async () => {
  if (!orderId.value) {
    loading.value = false
    return
  }

  order.value = (await db.expenses.get(orderId.value)) || null

  if (order.value) {
    formData.odometer = order.value.odometer_km
    formData.litersPumped = order.value.litres_pumped
    formData.amountRand = order.value.amount_incl_vat > 0 ? order.value.amount_incl_vat : null

    const keys = draftKeys(order.value.id)
    const [odoDraft, pump1Draft, pump2Draft, slipDraft] = await Promise.all([
      db.document_blobs.get(keys.odometerPhoto),
      db.document_blobs.get(keys.pumpPhoto),
      db.document_blobs.get(keys.pumpPhoto2),
      db.document_blobs.get(keys.slipPhoto),
    ])

    if (odoDraft?.blob) {
      formData.odometerPhoto = odoDraft.blob
      setPreview('odometerPhoto', odoDraft.blob)
    }
    if (pump1Draft?.blob) {
      formData.pumpPhoto = pump1Draft.blob
      setPreview('pumpPhoto', pump1Draft.blob)
    }
    if (pump2Draft?.blob) {
      formData.pumpPhoto2 = pump2Draft.blob
      setPreview('pumpPhoto2', pump2Draft.blob)
    }
    if (slipDraft?.blob) {
      formData.slipPhoto = slipDraft.blob
      setPreview('slipPhoto', slipDraft.blob)
    }

    if (order.value.truck_id) {
      truck.value = (await db.trucks.get(order.value.truck_id)) || null
    }
    if (order.value.location_id) {
      location.value = (await db.locations.get(order.value.location_id)) || null

      const todayYMD = new Date().toISOString().slice(0, 10)
      const prices = await db.location_fuel_prices
        .where('location_id')
        .equals(order.value.location_id)
        .toArray()
      const activePrice = prices.find(
        (p) => p.effective_start_date <= todayYMD && p.effective_end_date >= todayYMD,
      )
      negotiatedPricePerLitre.value = activePrice?.price_rand_litre ?? null
    }
    if (order.value.expense_type_id) {
      expenseType.value = (await db.expense_types.get(order.value.expense_type_id)) || null
    }
    if (!expenseType.value) {
      expenseType.value = (await db.expense_types.where('system_code').equals('FUEL').first()) || null
    }
  }

  loading.value = false
})

onUnmounted(() => {
  const fields: PhotoField[] = ['odometerPhoto', 'pumpPhoto', 'pumpPhoto2', 'slipPhoto']
  for (const field of fields) {
    if (previews[field] && previews[field].startsWith('blob:')) {
      URL.revokeObjectURL(previews[field])
    }
  }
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
    `${order.value.id}:supplier_doc`,
    'expense-documents',
    order.value.supplier_order_doc_url,
  )
  if (url) {
    window.open(url, '_blank')
  }
}

async function onFileChange(event: Event, field: PhotoField) {
  const input = event.target as HTMLInputElement
  if (input.files && input.files[0]) {
    const file = input.files[0]
    saveError.value = ''
    try {
      const compressed = await compressImage(file, 1024, 1024)
      if (compressed.size > MAX_IMAGE_SIZE_BYTES) {
        saveError.value = 'The compressed image is too large (over 5MB). Please try a different photo.'
        return
      }
      formData[field] = compressed
      setPreview(field, compressed)
    } catch {
      if (file.size > MAX_IMAGE_SIZE_BYTES) {
        saveError.value = 'The compressed image is too large (over 5MB). Please try a different photo.'
        return
      }
      formData[field] = file
      setPreview(field, file)
    }
  }
}

async function saveProgress() {
  if (!order.value) return
  saveError.value = ''

  const odo = toNullableNumber(formData.odometer)
  const liters = toNullableNumber(formData.litersPumped)
  const amount = toNullableNumber(formData.amountRand)

  if (odo !== null) {
    if (odo <= 0) {
      saveError.value = 'Odometer reading must be greater than 0.'
      return
    }
    if (maxOdometer.value && odo > maxOdometer.value) {
      saveError.value = `Odometer reading cannot exceed ${maxOdometer.value.toLocaleString()}.`
      return
    }
  }

  if (liters !== null) {
    if (liters <= 0) {
      saveError.value = 'Liters pumped must be greater than 0.'
      return
    }
    if (maxLiters.value && liters > maxLiters.value) {
      saveError.value = `Liters pumped cannot exceed ${maxLiters.value.toLocaleString()} L.`
      return
    }
  }

  if (isCommercialLocation.value && amount !== null) {
    if (amount <= 0) {
      saveError.value = 'Amount (Rand) must be greater than 0.'
      return
    }
    if (maxExpenseAmount.value && amount > maxExpenseAmount.value) {
      saveError.value = `Expense amount (R${amount.toFixed(2)}) exceeds maximum allowed amount (R${maxExpenseAmount.value.toFixed(2)}).`
      return
    }
  }

  if (
    !isCommercialLocation.value &&
    liters !== null &&
    liters > 0 &&
    negotiatedPricePerLitre.value &&
    maxExpenseAmount.value
  ) {
    const calculatedAmount = Math.round(liters * negotiatedPricePerLitre.value * 100) / 100
    if (calculatedAmount > maxExpenseAmount.value) {
      saveError.value = `Expense amount (R${calculatedAmount.toFixed(2)}) exceeds maximum allowed amount (R${maxExpenseAmount.value.toFixed(2)}).`
      return
    }
  }

  saving.value = true
  try {
    const now = new Date().toISOString()
    const id = order.value.id

    await db.expenses.update(id, {
      is_draft: true,
      odometer_km: odo,
      litres_pumped: liters,
      amount_incl_vat: isCommercialLocation.value && amount !== null ? amount : 0,
      updated_on: now,
    })

    const keys = draftKeys(id)
    const draftBlobRows: DocumentBlobRow[] = []
    const photoEntries: Array<[PhotoField, string]> = [
      ['odometerPhoto', 'odometer_draft.jpg'],
      ['pumpPhoto', 'pump1_draft.jpg'],
      ['pumpPhoto2', 'pump2_draft.jpg'],
      ['slipPhoto', 'slip_draft.jpg'],
    ]

    for (const [field, fileName] of photoEntries) {
      const blob = formData[field] ? toRaw(formData[field]) : null
      if (blob) {
        draftBlobRows.push({
          key: keys[field],
          entity_id: id,
          bucket: 'expense-documents',
          storage_path: '',
          mime_type: blob.type || 'image/jpeg',
          file_name: fileName,
          blob,
          sync_state: 'cached',
          created_at: now,
        })
      }
    }

    if (draftBlobRows.length > 0) {
      await db.document_blobs.bulkPut(draftBlobRows)
    }

    await db.logEvent('debug', 'expense', 'User saved partial fuel expense progress locally.', {
      orderId: id,
    })
    appStore.showToast('Progress saved locally', 'success')
  } catch (err: unknown) {
    console.error('Save progress failed:', err)
    saveError.value = 'Failed to save progress locally.'
  } finally {
    saving.value = false
  }
}

async function submitOrder() {
  if (!order.value) return
  saveError.value = ''

  const odo = toNullableNumber(formData.odometer)
  const liters = toNullableNumber(formData.litersPumped)
  const amountVal = toNullableNumber(formData.amountRand)

  if (odo === null || odo <= 0) {
    saveError.value = 'Odometer reading is required and must be greater than 0.'
    return
  }
  if (maxOdometer.value && odo > maxOdometer.value) {
    saveError.value = `Odometer reading cannot exceed ${maxOdometer.value.toLocaleString()}.`
    return
  }
  if (!formData.odometerPhoto) {
    saveError.value = 'Odometer photo is required.'
    return
  }

  if (liters === null || liters <= 0) {
    saveError.value = 'Liters pumped is required and must be greater than 0.'
    return
  }
  if (maxLiters.value && liters > maxLiters.value) {
    saveError.value = `Liters pumped cannot exceed ${maxLiters.value.toLocaleString()} L.`
    return
  }
  if (!formData.pumpPhoto) {
    saveError.value = 'Pump photo 1 is required.'
    return
  }

  if (isCommercialLocation.value) {
    if (amountVal === null || amountVal <= 0) {
      saveError.value = 'Amount (Rand) is required and must be greater than 0.'
      return
    }
    if (maxExpenseAmount.value && amountVal > maxExpenseAmount.value) {
      saveError.value = `Expense amount (R${amountVal.toFixed(2)}) exceeds maximum allowed amount (R${maxExpenseAmount.value.toFixed(2)}).`
      return
    }
  } else if (negotiatedPricePerLitre.value && maxExpenseAmount.value) {
    const calculatedAmount = Math.round(liters * negotiatedPricePerLitre.value * 100) / 100
    if (calculatedAmount > maxExpenseAmount.value) {
      saveError.value = `Expense amount (R${calculatedAmount.toFixed(2)}) exceeds maximum allowed amount (R${maxExpenseAmount.value.toFixed(2)}).`
      return
    }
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
    const id = order.value.id

    const odoKey = `odometer_${id}_${timestamp}`
    const odoPath = `${tenantId}/odometers/${timestamp}_odometer.jpg`

    const pump1Key = `pump1_${id}_${timestamp}`
    const pump1Path = `${tenantId}/pumps/${timestamp}_pump1.jpg`

    const slipKey = `slip_${id}_${timestamp}`
    const slipPath = `${tenantId}/slips/${timestamp}_slip.jpg`

    const blobRows: DocumentBlobRow[] = [
      {
        key: odoKey,
        entity_id: id,
        bucket: 'expense-documents',
        storage_path: odoPath,
        file_name: `${timestamp}_odometer.jpg`,
        blob: toRaw(formData.odometerPhoto),
        mime_type: 'image/jpeg',
        sync_state: 'pending_upload',
        created_at: now,
      },
      {
        key: pump1Key,
        entity_id: id,
        bucket: 'expense-documents',
        storage_path: pump1Path,
        file_name: `${timestamp}_pump1.jpg`,
        blob: toRaw(formData.pumpPhoto),
        mime_type: 'image/jpeg',
        sync_state: 'pending_upload',
        created_at: now,
      },
      {
        key: slipKey,
        entity_id: id,
        bucket: 'expense-documents',
        storage_path: slipPath,
        file_name: `${timestamp}_slip.jpg`,
        blob: toRaw(formData.slipPhoto),
        mime_type: 'image/jpeg',
        sync_state: 'pending_upload',
        created_at: now,
      },
    ]

    let pump2Key: string | undefined
    if (formData.pumpPhoto2) {
      pump2Key = `pump2_${id}_${timestamp}`
      const pump2Path = `${tenantId}/pumps/${timestamp}_pump2.jpg`
      blobRows.push({
        key: pump2Key,
        entity_id: id,
        bucket: 'expense-documents',
        storage_path: pump2Path,
        file_name: `${timestamp}_pump2.jpg`,
        blob: toRaw(formData.pumpPhoto2),
        mime_type: 'image/jpeg',
        sync_state: 'pending_upload',
        created_at: now,
      })
    }

    await db.document_blobs.bulkPut(blobRows)

    const amount = isCommercialLocation.value && amountVal !== null ? amountVal : 0

    let expenseTypeId = order.value.expense_type_id
    if (!expenseTypeId) {
      const fuelType = await db.expense_types.where('system_code').equals('FUEL').first()
      expenseTypeId = fuelType?.id || ''
    }

    await enqueueFuelOrderComplete({
      expenseId: id,
      detailId: order.value.detail_id,
      expenseTypeId,
      truckId: order.value.truck_id,
      driverId: profile?.user_id || order.value.driver_id || '',
      locationId: order.value.location_id || '',
      expenseDate: dateYMD,
      paymentMethod: order.value.payment_method || 'Account',
      litresPumped: liters,
      odometerKm: odo,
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

    const keys = draftKeys(id)
    await db.document_blobs.bulkDelete([
      keys.odometerPhoto,
      keys.pumpPhoto,
      keys.pumpPhoto2,
      keys.slipPhoto,
    ])

    savedLocally.value = true
    appStore.showToast('Saved Offline!', 'success')
    router.push('/')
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
  font-size: 1.25rem;
  font-weight: 600;
  margin-bottom: 1.5rem;
  color: var(--text-color);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
}

.btn-view-doc {
  background: var(--background-color);
  border: 1px solid var(--border-color);
  padding: 0.25rem 0.5rem;
  border-radius: 6px;
  font-size: 0.875rem;
  font-weight: 500;
  color: var(--text-color);
  cursor: pointer;
  display: flex;
  align-items: center;
  gap: 0.25rem;
}

.btn-view-doc:hover {
  opacity: 0.8;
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
  margin-left: 0.125rem;
}

.form-group input {
  padding: 0.75rem;
  border-radius: 0.5rem;
  border: 1px solid var(--border-color);
  background: var(--input-bg, var(--background-color));
  color: var(--text-color);
  font-size: 1rem;
}

.rate-info {
  font-size: 0.875rem;
  color: var(--primary-color);
  font-weight: 500;
  margin-top: -0.25rem;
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
  border-radius: 0.5rem;
  font-weight: 600;
  cursor: pointer;
}

.photo-preview {
  width: 100%;
  max-height: 200px;
  overflow: hidden;
  border-radius: 0.5rem;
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
  max-width: 400px;
  background-color: #2563eb;
  color: white;
  border: none;
  padding: 1rem;
  border-radius: 0.5rem;
  font-weight: 700;
  font-size: 1.125rem;
  cursor: pointer;
  transition: background-color 0.2s;
  text-align: center;
}

.btn-primary:hover:not(:disabled) {
  background-color: #1d4ed8;
}

.btn-primary:disabled {
  background-color: #93c5fd;
  cursor: not-allowed;
}

.success-message {
  background-color: #d1fae5;
  color: #065f46;
  padding: 1rem;
  border-radius: 0.5rem;
  margin-bottom: 1rem;
  text-align: center;
  font-weight: 600;
  border: 1px solid #10b981;
}

.error-message {
  background-color: #fff7ed;
  color: #c2410c;
  padding: 1rem;
  border-radius: 0.5rem;
  margin-bottom: 1rem;
  text-align: center;
  font-weight: 600;
  border: 1px solid #f97316;
}

@media (max-width: 640px) {
  .page-card {
    border-radius: 0;
  }
}
</style>
