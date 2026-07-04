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
        
        <form @submit.prevent="submitExpense" class="expense-form">
          <!-- Truck Selection -->
          <div class="form-group">
            <label for="truck">Truck <span class="required">*</span></label>
            <div v-if="isTruckLocked" class="readonly-value">
              {{ currentLoad?.truckName }}
            </div>
            <select v-else id="truck" v-model="formData.truckId" required>
              <option value="" disabled>Select a truck</option>
              <option v-for="truck in trucks" :key="truck.id" :value="truck.id">
                {{ truck.name }}
              </option>
            </select>
          </div>

          <!-- Expense Type Selection -->
          <div class="form-group">
            <label for="expense">Expense <span class="required">*</span></label>
            <select id="expense" v-model="formData.expenseId" required @change="onExpenseChange">
              <option value="" disabled>Select an expense type</option>
              <option v-for="exp in truckExpenses" :key="exp.id" :value="exp.id">
                {{ exp.name }}
              </option>
            </select>
            <div v-if="selectedExpense?.maxAmount" class="rate-info">
              Max allowed: R {{ selectedExpense.maxAmount }}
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
              <option v-for="opt in paymentOptions" :key="opt" :value="opt">
                {{ opt }}
              </option>
            </select>
          </div>

          <!-- Slip Photo -->
          <div class="form-group">
            <label>Slip photo <span class="required">*</span></label>
            <div class="photo-upload">
              <input 
                type="file" 
                accept="image/*" 
                capture="environment" 
                @change="onFileChange"
                ref="slipFile"
                style="display: none"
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
            <div v-if="saveError" class="error-message">
              ⚠️ {{ saveError }}
            </div>
            <div v-if="savedLocally" class="success-message">
              ✅ Saved Offline!
            </div>
            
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
import { ref, reactive, onMounted, computed, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useDb, type TruckRow, type TruckExpenseRow, type DriverExpenseRow, type LoadRow, type ProfileRow } from '~/composables/useDb'
import { log } from '~/utils/db'
import { useSync } from '~/composables/useSync'
import { useAppStore } from '~/stores/app'
import pkg from 'dexie'
const { liveQuery } = pkg
import { useObservable } from '@vueuse/rxjs'

const router = useRouter()
const db = useDb()
const { processSyncQueue } = useSync()
const appStore = useAppStore()

const trucks = ref<TruckRow[]>([])
const truckExpenses = ref<TruckExpenseRow[]>([])

const profile = useObservable<ProfileRow>(
  liveQuery(() => db.profile.get('me')) as any
)

const loads = useObservable<LoadRow[]>(
  liveQuery(() => db.loads.toArray()) as any,
  { initialValue: [] }
)

const paymentOptions = ['Fleet card', 'Account', 'Credit/Debit card', 'EFT', 'Cash']

const formData = reactive({
  truckId: '',
  expenseId: '',
  amountRand: undefined as number | undefined,
  paymentOption: 'Account',
  slipPhoto: null as Blob | null
})

const previewUrl = ref('')
const saving = ref(false)
const savedLocally = ref(false)
const saveError = ref('')

const selectedExpense = computed(() => 
  truckExpenses.value.find(e => e.id === formData.expenseId)
)

const currentLoad = computed(() => {
  if (!profile.value || loads.value.length === 0) return null
  return loads.value.find(l => 
    l.driverId === profile.value.airtableId && 
    l.currentLoad !== 'Not current'
  ) || null
})
const isTruckLocked = computed(() => !!currentLoad.value)

// Sync formData.truckId with currentLoad
watch(currentLoad, (newLoad) => {
  if (newLoad?.truckId) {
    formData.truckId = newLoad.truckId
  }
}, { immediate: true })

onMounted(async () => {
  // Load trucks and expenses from Dexie
  const [trucksList, expensesList] = await Promise.all([
    db.trucks.toArray(),
    db.truckExpenses.toArray()
  ])
  
  trucks.value = trucksList
  truckExpenses.value = expensesList
})

function onExpenseChange() {
  saveError.value = ''
}

async function onFileChange(event: Event) {
  const input = event.target as HTMLInputElement
  if (input.files && input.files[0]) {
    const file = input.files[0]
    try {
      const compressedBlob = await compressImage(file, 1024, 1024)
      if (compressedBlob.size > 5 * 1024 * 1024) {
        alert('The compressed image is too large (over 5MB). Please try a different photo.')
        return
      }
      formData.slipPhoto = compressedBlob
      previewUrl.value = URL.createObjectURL(compressedBlob)
    } catch (e) {
      console.error('Image compression failed:', e)
      await log('warn', 'Image compression failed, using original file', { context: { error: e instanceof Error ? e.message : String(e) } })
      formData.slipPhoto = file
      previewUrl.value = URL.createObjectURL(file)
    }
  }
}

async function compressImage(file: File, maxWidth: number, maxHeight: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = (e) => {
      const img = new Image()
      img.onload = () => {
        const canvas = document.createElement('canvas')
        let width = img.width
        let height = img.height
        if (width > height) {
          if (width > maxWidth) {
            height *= maxWidth / width
            width = maxWidth
          }
        } else {
          if (height > maxHeight) {
            width *= maxHeight / height
            height = maxHeight
          }
        }
        canvas.width = width
        canvas.height = height
        const ctx = canvas.getContext('2d')
        ctx?.drawImage(img, 0, 0, width, height)
        canvas.toBlob((blob) => {
          if (blob) resolve(blob)
          else reject(new Error('Canvas to Blob failed'))
        }, 'image/jpeg', 0.8)
      }
      img.onerror = reject
      img.src = e.target?.result as string
    }
    reader.onerror = reject
    reader.readAsDataURL(file)
  })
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
  if (formData.amountRand === undefined || formData.amountRand <= 0) {
    saveError.value = 'Amount must be greater than 0.'
    return
  }
  if (selectedExpense.value?.maxAmount && formData.amountRand > selectedExpense.value.maxAmount) {
    saveError.value = `Amount exceeds maximum allowed (R ${selectedExpense.value.maxAmount}).`
    return
  }
  if (!formData.slipPhoto) {
    saveError.value = 'Slip photo is required.'
    return
  }

  saving.value = true
  try {
    const profile = await db.profile.get('me')
    if (!profile) throw new Error('User profile not found')

    const truck = trucks.value.find(t => t.id === formData.truckId)
    const expense = truckExpenses.value.find(e => e.id === formData.expenseId)
    
    const localId = crypto.randomUUID()
    const now = new Date().toISOString()

    const newExpense: DriverExpenseRow = {
      id: localId,
      status: 'pending',
      date: now,
      truckId: formData.truckId,
      truckName: truck?.name || '',
      truckingHeroClientId: profile.truckingHeroClientId,
      expenseId: formData.expenseId,
      expenseName: expense?.name || '',
      amountRand: formData.amountRand,
      paymentOption: formData.paymentOption,
      slipPhotoBlob: formData.slipPhoto,
      addedBy: profile.username || profile.airtableId || '',
      lastEditedBy: profile.username || profile.airtableId || '',
      updatedAt: Date.now()
    }

    // 1. Save to Dexie
    await db.driverExpenses.put(newExpense)

    // 2. Add to Sync Queue
    const syncFields: any = {
      'Truck': [formData.truckId],
      'Expense': [formData.expenseId],
      'Amount (Rand)': Number(formData.amountRand),
      'Payment option': formData.paymentOption,
      'Date and time': now.split('T')[0],
      'Trucking hero clients': [profile.truckingHeroClientId],
      'Added by': profile.username || profile.airtableId || '',
      'Last edited by': profile.username || profile.airtableId || ''
    }

    if (profile.airtableId) {
      syncFields['Driver'] = [profile.airtableId]
    }

    // Create record task
    await db.syncQueue.add({
      table: 'driverExpenses',
      recordId: localId,
      action: 'create',
      payload: syncFields,
      status: 'pending',
      retries: 0,
      ts: Date.now()
    })

    // Upload photo task
    const timestamp = now.slice(0, 10).replace(/-/g, '') + now.slice(11, 16).replace(/:/g, '')
    const cleanTruckName = (truck?.name || 'Truck').replace(/\s+/g, '_')
    
    await db.syncQueue.add({
      table: 'driverExpenses',
      recordId: localId, // This will be updated to Airtable ID after 'create' succeeds
      action: 'update',
      payload: {
        _isImage: true,
        fieldId: 'fldUOTLe6dqv9ovHf', // Slip photo
        fileName: `${timestamp}_${cleanTruckName}_OtherExpense.jpg`,
        blob: formData.slipPhoto
      },
      status: 'pending',
      retries: 0,
      ts: Date.now() + 1 // Ensure it's after the create task
    })

    await log('info', 'Other expense submitted and added to sync queue.', { context: { localId } })
    
    savedLocally.value = true
    appStore.showToast('Saved Offline!', 'success')
    
    processSyncQueue().catch(err => {
      console.error('Background sync failed:', err)
      log('error', 'Immediate background sync trigger failed', { context: { error: err instanceof Error ? err.message : String(err) } })
    })
    
    goHome()
  } catch (e: any) {
    console.error('Submit expense failed:', e)
    await log('error', 'Submit expense failed during local save', { context: { error: e.message || String(e) } })
    saveError.value = 'Failed to save expense. Please try again.'
  } finally {
    saving.value = false
  }
}

function goHome() {
  router.push('/')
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

.form-group select, .form-group input {
  padding: 0.75rem;
  border: 1px solid var(--border-color);
  border-radius: 0.5rem;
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

.btn-primary {
  width: 100%;
  background-color: #2563eb;
  color: white;
  border: none;
  padding: 1rem;
  border-radius: 0.5rem;
  font-weight: 700;
  font-size: 1.125rem;
  cursor: pointer;
}

.btn-primary:disabled {
  background-color: #93c5fd;
}

.success-message {
  background-color: #d1fae5;
  color: #065f46;
  padding: 1rem;
  border-radius: 0.5rem;
  text-align: center;
  font-weight: 600;
  border: 1px solid #10b981;
  margin-bottom: 1rem;
}

.error-message {
  background-color: #fff7ed;
  color: #c2410c;
  padding: 1rem;
  border-radius: 0.5rem;
  text-align: center;
  font-weight: 600;
  border: 1px solid #f97316;
  margin-bottom: 1rem;
}
</style>
