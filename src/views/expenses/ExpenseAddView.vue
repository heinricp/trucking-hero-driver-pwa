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
        </div>
      </div>

      <div class="content-section">
        <h1>Add Other Expense</h1>

        <form class="expense-form" @submit.prevent="submitExpense">
          <!-- Truck Selection -->
          <div class="form-group">
            <label for="truck">Truck <span class="required">*</span></label>
            <div v-if="isTruckLocked" class="readonly-value">
              {{ currentTruckName }}
            </div>
            <select v-else id="truck" v-model="formData.truckId" required>
              <option value="" disabled>Select a truck</option>
              <option v-for="truck in trucks" :key="truck.id" :value="truck.id">
                {{ truck.registration_number || truck.name }}
              </option>
            </select>
          </div>

          <!-- Expense Type Selection -->
          <div class="form-group">
            <label for="expense">Expense <span class="required">*</span></label>
            <select id="expense" v-model="formData.expenseId" required @change="onExpenseChange">
              <option value="" disabled>Select an expense type</option>
              <option v-for="exp in availableExpenseTypes" :key="exp.id" :value="exp.id">
                {{ exp.name }}
              </option>
            </select>
            <div v-if="selectedExpense?.max_expense_amount" class="rate-info">
              Max allowed: R {{ selectedExpense.max_expense_amount }}
            </div>
          </div>

          <!-- Amount -->
          <div class="form-group">
            <label for="amount">Amount (Rand) <span class="required">*</span></label>
            <input
              id="amount"
              v-model.number="formData.amountRand"
              type="number"
              step="0.01"
              inputmode="decimal"
              required
              placeholder="Enter amount"
            />
          </div>

          <!-- Payment Option -->
          <div class="form-group">
            <label for="payment">Payment Option <span class="required">*</span></label>
            <select id="payment" v-model="formData.paymentOption" required>
              <option value="" disabled>Select payment option</option>
              <option v-for="opt in PAYMENT_METHOD_OPTIONS" :key="opt.value" :value="opt.value">
                {{ opt.label }}
              </option>
            </select>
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
                @change="onFileChange"
              />
              <button type="button" class="btn-photo" @click="$refs.slipFile.click()">
                {{ formData.slipPhoto ? 'Change Photo' : 'Take Photo' }}
              </button>
              <div v-if="previewUrl" class="photo-preview">
                <img :src="previewUrl" alt="Slip Preview" />
              </div>
            </div>
          </div>

          <div class="form-actions">
            <div v-if="saveError" class="error-message">⚠️ {{ saveError }}</div>
            <div v-if="savedLocally" class="success-message">✅ Saved Offline!</div>

            <div v-if="!savedLocally || saveError" class="actions-container">
              <button
                type="submit"
                class="btn-primary"
                :disabled="saving"
              >
                {{ saving ? 'Submitting...' : 'Submit Expense' }}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, computed, onMounted, watch } from 'vue'
import { useRouter } from 'vue-router'
import { db } from '@/db'
import { useTripProgression } from '@/composables/useTripProgression'
import { useSync } from '@/composables/useSync'
import { useAppStore } from '@/stores/app'
import { compressImage } from '@/utils/image'
import { PAYMENT_METHOD_OPTIONS } from '@/utils/paymentMethod'
import BrandLogo from '@/components/BrandLogo.vue'
import type { TruckRow, ExpenseTypeRow, PaymentMethod } from '@/types/domain'

const router = useRouter()
const appStore = useAppStore()
const { currentLoad } = useTripProgression()
const { enqueueDriverExpenseCreate } = useSync()

const trucks = ref<TruckRow[]>([])
const expenseTypes = ref<ExpenseTypeRow[]>([])
const truckLinksByExpenseType = ref<Map<string, Set<string>>>(new Map())

const formData = reactive({
  truckId: '',
  expenseId: '',
  amountRand: null as number | null,
  paymentOption: 'Account' as PaymentMethod,
  slipPhoto: null as Blob | null,
})

const previewUrl = ref('')
const saving = ref(false)
const savedLocally = ref(false)
const saveError = ref('')

const isTruckLocked = computed(() => !!currentLoad.value?.truck_id)
const currentTruckName = computed(() => {
  if (!currentLoad.value?.truck_id) return ''
  const t = trucks.value.find((truck) => truck.id === currentLoad.value?.truck_id)
  return t ? t.registration_number || t.name : 'Assigned Truck'
})

const availableExpenseTypes = computed(() => {
  return expenseTypes.value.filter((et) => {
    if (et.status !== 'active' || !et.is_driver_expense || et.system_code === 'FUEL') {
      return false
    }
    const allowedTrucks = truckLinksByExpenseType.value.get(et.id)
    return !allowedTrucks || allowedTrucks.size === 0 || allowedTrucks.has(formData.truckId)
  })
})

const selectedExpense = computed(() => {
  return expenseTypes.value.find((e) => e.id === formData.expenseId) || null
})

watch(
  currentLoad,
  (newLoad) => {
    if (newLoad?.truck_id) {
      formData.truckId = newLoad.truck_id
    }
  },
  { immediate: true },
)

onMounted(async () => {
  const [trucksList, expensesList, truckLinks] = await Promise.all([
    db.trucks.where('status').equals('active').toArray(),
    db.expense_types.where('status').equals('active').toArray(),
    db.expense_type_trucks.toArray(),
  ])

  trucks.value = trucksList
  expenseTypes.value = expensesList

  const linkMap = new Map<string, Set<string>>()
  for (const link of truckLinks) {
    if (!linkMap.has(link.expense_type_id)) {
      linkMap.set(link.expense_type_id, new Set())
    }
    linkMap.get(link.expense_type_id)!.add(link.truck_id)
  }
  truckLinksByExpenseType.value = linkMap

  if (currentLoad.value?.truck_id) {
    formData.truckId = currentLoad.value.truck_id
  }
})

function onExpenseChange() {
  saveError.value = ''
}

function goHome() {
  router.push('/')
}

async function onFileChange(event: Event) {
  const input = event.target as HTMLInputElement
  if (input.files && input.files[0]) {
    const file = input.files[0]
    try {
      const compressedBlob = await compressImage(file, 1024, 1024)
      formData.slipPhoto = compressedBlob
      previewUrl.value = URL.createObjectURL(compressedBlob)
    } catch {
      formData.slipPhoto = file
      previewUrl.value = URL.createObjectURL(file)
    }
  }
}

async function submitExpense() {
  saveError.value = ''

  if (!formData.truckId) {
    saveError.value = 'Truck is required.'
    return
  }
  if (!formData.expenseId) {
    saveError.value = 'Expense type is required.'
    return
  }
  if (!formData.amountRand || formData.amountRand <= 0) {
    saveError.value = 'Amount must be greater than 0.'
    return
  }
  if (selectedExpense.value?.max_expense_amount && formData.amountRand > selectedExpense.value.max_expense_amount) {
    saveError.value = `Amount exceeds maximum allowed (R ${selectedExpense.value.max_expense_amount}).`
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
    const expenseId = crypto.randomUUID()
    const detailId = crypto.randomUUID()
    const timestamp = Date.now()
    const now = new Date().toISOString()
    const dateYMD = now.slice(0, 10)

    const slipPath = `${tenantId}/slips/${timestamp}_slip.jpg`
    const slipKey = `slip_${expenseId}_${timestamp}`

    await db.document_blobs.put({
      key: slipKey,
      entity_id: expenseId,
      bucket: 'expense-documents',
      storage_path: slipPath,
      blob: formData.slipPhoto,
      mime_type: 'image/jpeg',
      sync_state: 'pending_upload',
      created_at: now,
    })

    await enqueueDriverExpenseCreate({
      expenseId,
      detailId,
      expenseTypeId: formData.expenseId,
      truckId: formData.truckId,
      driverId: profile?.user_id || '',
      expenseDate: dateYMD,
      paymentMethod: formData.paymentOption,
      amountInclVat: Number(formData.amountRand),
      vatRatePerc: 15,
      blobKeys: {
        slip: slipKey,
      },
    })

    savedLocally.value = true
    appStore.showToast('Expense saved offline!', 'success')
    setTimeout(() => {
      router.push('/')
    }, 1000)
  } catch (err: unknown) {
    console.error('Failed to submit expense:', err)
    saveError.value = err instanceof Error ? err.message : 'Could not save expense offline.'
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
  background-color: var(--card-background);
  width: 100%;
  max-width: 600px;
  border-radius: 12px;
  box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1);
  overflow: hidden;
  border: 1px solid var(--border-color);
}

.header-section {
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

.btn-home {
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

.btn-home:hover {
  opacity: 0.8;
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

.expense-form {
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
  font-weight: 600;
  color: var(--text-color);
  font-size: 0.875rem;
}

.form-group select,
.form-group input {
  padding: 0.75rem;
  border: 1px solid var(--border-color);
  border-radius: 8px;
  font-size: 1rem;
  background: var(--input-bg);
  color: var(--text-color);
}

.required {
  color: #ef4444;
}

.rate-info {
  font-size: 0.875rem;
  color: var(--primary-color);
  font-weight: 500;
}

.readonly-value {
  padding: 0.5rem 0;
  font-weight: 600;
  color: var(--text-color);
  font-size: 1.125rem;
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

.form-actions {
  margin-top: 1rem;
}

.actions-container {
  display: flex;
  justify-content: center;
  margin-top: 1rem;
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
