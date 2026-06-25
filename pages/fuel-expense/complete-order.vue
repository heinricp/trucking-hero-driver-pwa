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
          Complete order: {{ order.supplierOrderNr || 'N/A' }}
          <button 
            v-if="order.supplierOrderDocUrl" 
            type="button" 
            class="btn-view-doc" 
            @click="viewDocument(order)"
          >
            📄 View Doc
          </button>
        </h2>
        <h2 v-else-if="loading">Loading order details...</h2>
        <h2 v-else>Order not found</h2>

        <form v-if="order" @submit.prevent="submitOrder" class="order-form">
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
                type="file" 
                accept="image/*" 
                capture="environment" 
                @change="onFileChange($event, 'odometerPhoto')"
                ref="odometerFile"
                style="display: none"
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
                type="file" 
                accept="image/*" 
                capture="environment" 
                @change="onFileChange($event, 'pumpPhoto')"
                ref="pumpFile"
                style="display: none"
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
                type="file" 
                accept="image/*" 
                capture="environment" 
                @change="onFileChange($event, 'pumpPhoto2')"
                ref="pumpFile2"
                style="display: none"
              />
              <button type="button" class="btn-photo" @click="$refs.pumpFile2.click()">
                {{ formData.pumpPhoto2 ? 'Change Photo' : 'Take Photo' }}
              </button>
              <div v-if="previews.pumpPhoto2" class="photo-preview">
                <img :src="previews.pumpPhoto2" alt="Pump Preview 2" />
              </div>
            </div>
          </div>

          <!-- Amount (Rand) - Conditional -->
          <div v-if="!order.hasPredefinedRate" class="form-group">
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
                type="file" 
                accept="image/*" 
                capture="environment" 
                @change="onFileChange($event, 'slipPhoto')"
                ref="slipFile"
                style="display: none"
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
            <div v-if="saveError" class="error-message">
              ⚠️ {{ saveError }}
            </div>
            <div v-else-if="savedOnline" class="success-message online">
              ✅ Order saved online!
            </div>
            <div v-else-if="savedLocally" class="success-message">
              ✅ Saved Offline!
            </div>
            
            <div v-if="(!savedLocally && !savedOnline) || saveError" class="actions-container">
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
import { ref, reactive, onMounted, computed, toRaw } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useDb, type OrderRow, type TruckRow } from '~/composables/useDb'
import { log } from '~/utils/db'
import { useSync } from '~/composables/useSync'
import { useAppStore } from '~/stores/app'

const route = useRoute()
const router = useRouter()
const db = useDb()
const { processSyncQueue } = useSync()
const appStore = useAppStore()

const orderId = computed(() => route.query.orderId as string)
const order = ref<OrderRow | undefined>()
const truck = ref<TruckRow | undefined>()
const loading = ref(true)
const saving = ref(false)
const savedLocally = ref(false)
const savedOnline = ref(false)
const saveError = ref('')

const formData = reactive({
  odometer: undefined as number | undefined,
  litersPumped: undefined as number | undefined,
  amountRand: undefined as number | undefined,
  odometerPhoto: null as Blob | null,
  pumpPhoto: null as Blob | null,
  pumpPhoto2: null as Blob | null,
  slipPhoto: null as Blob | null
})

const previews = reactive({
  odometerPhoto: '',
  pumpPhoto: '',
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

    // Pre-fill if exists
    formData.odometer = foundOrder.odometer
    formData.litersPumped = foundOrder.litersPumped
    formData.amountRand = foundOrder.amountRand

    // Load photos from blobs
    if (foundOrder.odometerPhotoBlob) {
      formData.odometerPhoto = foundOrder.odometerPhotoBlob
      previews.odometerPhoto = URL.createObjectURL(foundOrder.odometerPhotoBlob)
    }
    if (foundOrder.pumpPhoto1Blob) {
      formData.pumpPhoto = foundOrder.pumpPhoto1Blob
      previews.pumpPhoto = URL.createObjectURL(foundOrder.pumpPhoto1Blob)
    }
    if (foundOrder.pumpPhoto2Blob) {
      formData.pumpPhoto2 = foundOrder.pumpPhoto2Blob
      previews.pumpPhoto2 = URL.createObjectURL(foundOrder.pumpPhoto2Blob)
    }
    if (foundOrder.slipPhotoBlob) {
      formData.slipPhoto = foundOrder.slipPhotoBlob
      previews.slipPhoto = URL.createObjectURL(foundOrder.slipPhotoBlob)
    }

    // Fetch truck details for validation
    if (foundOrder.truckId) {
      truck.value = await db.trucks.get(foundOrder.truckId)
    }
  }
  loading.value = false
})

const maxLiters = computed(() => truck.value?.fuelTankCapacityL)
const maxOdometer = computed(() => {
  if (truck.value?.maxOdometerCurrentMonth && truck.value?.maxRangePerTankKm) {
    return truck.value.maxOdometerCurrentMonth + truck.value.maxRangePerTankKm
  }
  return undefined
})

const isFormComplete = computed(() => {
  if (!order.value) return false
  
  const hasOdometer = formData.odometer !== undefined && formData.odometer !== null && formData.odometer > 0
  const hasOdometerPhoto = !!formData.odometerPhoto
  const hasLiters = formData.litersPumped !== undefined && formData.litersPumped !== null && formData.litersPumped > 0
  const hasPumpPhoto = !!formData.pumpPhoto
  const hasSlipPhoto = !!formData.slipPhoto
  
  const basicFields = hasOdometer && hasOdometerPhoto && hasLiters && hasPumpPhoto && hasSlipPhoto
  
  if (order.value.hasPredefinedRate) {
    return basicFields
  } else {
    return basicFields && formData.amountRand !== undefined && formData.amountRand !== null && formData.amountRand > 0
  }
})

async function saveProgress() {
  if (!order.value) return
  saveError.value = ''

  // Minimal validation: if provided, must be positive and within limits
  if (formData.odometer !== undefined && formData.odometer !== null) {
    if (formData.odometer <= 0) {
      saveError.value = 'Odometer reading must be greater than 0.'
      return
    }
    if (maxOdometer.value && formData.odometer > maxOdometer.value) {
      saveError.value = `Odometer reading cannot exceed ${maxOdometer.value.toLocaleString()}.`
      return
    }
  }
  if (formData.litersPumped !== undefined && formData.litersPumped !== null) {
    if (formData.litersPumped <= 0) {
      saveError.value = 'Liters pumped must be greater than 0.'
      return
    }
    if (maxLiters.value && formData.litersPumped > maxLiters.value) {
      saveError.value = `Liters pumped cannot exceed ${maxLiters.value.toLocaleString()} L.`
      return
    }
  }
  if (!order.value.hasPredefinedRate && formData.amountRand !== undefined && formData.amountRand !== null && formData.amountRand <= 0) {
    saveError.value = 'Amount (Rand) must be greater than 0.'
    return
  }

  saving.value = true
  try {
    const updatedOrder: OrderRow = {
      ...toRaw(order.value),
      status: 'busy',
      updatedAt: Date.now(),
      odometer: formData.odometer,
      litersPumped: formData.litersPumped,
      amountRand: order.value.hasPredefinedRate ? undefined : formData.amountRand,
      odometerPhotoBlob: formData.odometerPhoto || undefined,
      pumpPhoto1Blob: formData.pumpPhoto || undefined,
      pumpPhoto2Blob: formData.pumpPhoto2 || undefined,
      slipPhotoBlob: formData.slipPhoto || undefined
    }

    await db.orders.put(updatedOrder)
    await log('debug', 'User saved partial fuel expense progress locally.', { context: { orderId: updatedOrder.id } })
    appStore.showToast('Progress saved locally', 'success')
  } catch (e) {
    console.error('Save progress failed:', e)
    await log('error', 'Failed to save fuel expense progress locally', { context: { error: e instanceof Error ? e.message : String(e), orderId: orderId.value } })
    saveError.value = 'Failed to save progress locally.'
  } finally {
    saving.value = false
  }
}

async function onFileChange(event: Event, field: 'odometerPhoto' | 'pumpPhoto' | 'pumpPhoto2' | 'slipPhoto') {
  const input = event.target as HTMLInputElement
  if (input.files && input.files[0]) {
    const file = input.files[0]
    
    // Compression logic (max 1024px)
    try {
      const compressedBlob = await compressImage(file, 1024, 1024)
      
      // Check if the compressed blob is still over 5MB
      if (compressedBlob.size > 5 * 1024 * 1024) {
        alert('The compressed image is too large (over 5MB). Please try a different photo.')
        return
      }

      formData[field] = compressedBlob
      previews[field] = URL.createObjectURL(compressedBlob)
    } catch (e) {
      console.error('Image compression failed:', e)
      await log('warn', 'Fuel expense image compression failed, using original', { context: { field, error: e instanceof Error ? e.message : String(e) } })
      // Fallback to original file if compression fails (though we should handle it better)
      formData[field] = file
      previews[field] = URL.createObjectURL(file)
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

async function submitOrder() {
  if (!order.value) return
  
  // Validation
  saveError.value = ''
  
  if (formData.odometer === undefined || formData.odometer === null || formData.odometer <= 0) {
    saveError.value = 'Odometer reading is required and must be greater than 0.'
    return
  }
  if (maxOdometer.value && formData.odometer > maxOdometer.value) {
    saveError.value = `Odometer reading cannot exceed ${maxOdometer.value.toLocaleString()}.`
    return
  }
  if (!formData.odometerPhoto) {
    saveError.value = 'Odometer photo is required.'
    return
  }
  if (formData.litersPumped === undefined || formData.litersPumped === null || formData.litersPumped <= 0) {
    saveError.value = 'Liters pumped is required and must be greater than 0.'
    return
  }
  if (maxLiters.value && formData.litersPumped > maxLiters.value) {
    saveError.value = `Liters pumped cannot exceed ${maxLiters.value.toLocaleString()} L.`
    return
  }
  if (!formData.pumpPhoto) {
    saveError.value = 'Pump photo 1 is required.'
    return
  }
  if (!order.value.hasPredefinedRate) {
    if (formData.amountRand === undefined || formData.amountRand === null || formData.amountRand <= 0) {
      saveError.value = 'Amount (Rand) is required and must be greater than 0.'
      return
    }
  }
  if (!formData.slipPhoto) {
    saveError.value = 'Slip photo is required.'
    return
  }

  saving.value = true

  try {
    const profile = await db.profile.get('me')
    if (!profile) throw new Error('User profile not found')

    const updatedOrder: OrderRow = {
      ...toRaw(order.value),
      status: 'completed',
      date: new Date().toISOString(), // Actual completion time
      odometer: formData.odometer || 0,
      litersPumped: formData.litersPumped || 0,
      amountRand: order.value.hasPredefinedRate ? undefined : formData.amountRand,
      addedBy: order.value.addedBy || profile.username || profile.airtableId || '',
      lastEditedBy: profile.username || profile.airtableId || '',
      updatedAt: Date.now(),
      odometerPhotoBlob: formData.odometerPhoto,
      pumpPhoto1Blob: formData.pumpPhoto,
      pumpPhoto2Blob: formData.pumpPhoto2,
      slipPhotoBlob: formData.slipPhoto
    }

    // 1. Update Dexie
    await db.orders.put(updatedOrder)

    // 2. Add to Sync Queue
    const syncPayload: any = {
      'Odometer': Number(formData.odometer || 0),
      'Liters pumped': Number(formData.litersPumped || 0),
      'Date and time': updatedOrder.date.split('T')[0],
      'Payment option': 'Account',
      'Added by': updatedOrder.addedBy,
      'Last edited by': updatedOrder.lastEditedBy
    }

    // Only include Amount (Rand) if no predefined rate
    if (!order.value.hasPredefinedRate) {
      syncPayload['Amount (Rand)'] = formData.amountRand !== undefined ? Number(formData.amountRand) : null
    }

    // Only add Driver if we have a valid airtableId
    if (profile.airtableId) {
      syncPayload['Driver'] = [profile.airtableId]
    }

    await db.syncQueue.add({
      table: 'All driver expenses',
      recordId: order.value.id,
      action: 'update',
      payload: syncPayload,
      status: 'pending',
      retries: 0,
      ts: Date.now()
    })
    await log('info', 'Fuel expense submitted and added to sync queue.', { context: { orderId: order.value.id } })

    const now = new Date().toISOString()
    const timestamp = now.slice(0, 10).replace(/-/g, '') + now.slice(11, 16).replace(/:/g, '')
    const truckName = order.value.truckName?.replace(/\s+/g, '_') || 'Truck'

    if (formData.odometerPhoto) {
      console.log(`[DEBUG_LOG] Adding Odometer Photo to sync queue. Type: ${formData.odometerPhoto.type}, Size: ${formData.odometerPhoto.size}`)
      await db.syncQueue.add({
        table: 'All driver expenses',
        recordId: order.value.id,
        action: 'update',
        payload: {
          _isImage: true,
          fieldId: 'fldb7Ylixn8PqXgCy', // Odometer photo
          fileName: `${truckName}_${timestamp}_Odometer.jpg`,
          blob: formData.odometerPhoto
        },
        status: 'pending',
        retries: 0,
        ts: Date.now()
      })
    }

    if (formData.pumpPhoto) {
      await db.syncQueue.add({
        table: 'All driver expenses',
        recordId: order.value.id,
        action: 'update',
        payload: {
          _isImage: true,
          fieldId: 'fldyG3GJWbzgPukGg', // Pump photo
          fileName: `${truckName}_${timestamp}_Pump1.jpg`,
          blob: formData.pumpPhoto
        },
        status: 'pending',
        retries: 0,
        ts: Date.now()
      })
    }

    if (formData.pumpPhoto2) {
      await db.syncQueue.add({
        table: 'All driver expenses',
        recordId: order.value.id,
        action: 'update',
        payload: {
          _isImage: true,
          fieldId: 'fldyG3GJWbzgPukGg', // Pump photo
          fileName: `${truckName}_${timestamp}_Pump2.jpg`,
          blob: formData.pumpPhoto2
        },
        status: 'pending',
        retries: 0,
        ts: Date.now()
      })
    }

    if (formData.slipPhoto) {
      await db.syncQueue.add({
        table: 'All driver expenses',
        recordId: order.value.id,
        action: 'update',
        payload: {
          _isImage: true,
          fieldId: 'fldUOTLe6dqv9ovHf', // Slip photo
          fileName: `${truckName}_${timestamp}_Slip.jpg`,
          blob: formData.slipPhoto
        },
        status: 'pending',
        retries: 0,
        ts: Date.now()
      })
    }
    
    // Initial Success Message
    savedLocally.value = true
    saveError.value = ''
    
    // Show toast for better visibility after navigation
    appStore.showToast('Saved Offline!', 'success')
    
    // Kick off sync in background (not awaited)
    processSyncQueue().catch(syncErr => {
      console.error('Background sync failed:', syncErr)
      log('error', 'Immediate background sync trigger failed for fuel expense', { context: { error: syncErr instanceof Error ? syncErr.message : String(syncErr) } })
    })

    // Navigate home immediately
    goHome()
  } catch (e: any) {
    console.error('Save failed:', e)
    await log('error', 'Submit fuel expense failed during local save', { context: { error: e.message || String(e), orderId: order.value?.id } })
    saveError.value = 'The data could not be saved. Please try again!'
  } finally {
    saving.value = false
  }
}

function goHome() {
  router.push('/')
}

function goOrders() {
  if (order.value?.truckId) {
    router.push({
      path: '/fuel-expense/truck-orders',
      query: { truckId: order.value.truckId }
    })
  } else {
    router.push('/fuel-expense/select-truck')
  }
}

function viewDocument(order: OrderRow) {
  if (order.supplierOrderDocBlob) {
    try {
      const url = URL.createObjectURL(order.supplierOrderDocBlob)
      const viewableTypes = ['application/pdf', 'image/jpeg', 'image/png', 'image/gif', 'text/plain']
      const isViewable = viewableTypes.includes(order.supplierOrderDocBlob.type)
      
      if (isViewable) {
        window.open(url, '_blank')
      } else {
        const link = document.createElement('a')
        link.href = url
        link.download = order.supplierOrderDocFilename || 'supplier-order-doc'
        document.body.appendChild(link)
        link.click()
        document.body.removeChild(link)
        setTimeout(() => URL.revokeObjectURL(url), 100)
      }
    } catch (e) {
      console.error('Failed to open local document:', e)
      if (order.supplierOrderDocUrl) openUrl(order.supplierOrderDocUrl)
    }
  } else if (order.supplierOrderDocUrl) {
    openUrl(order.supplierOrderDocUrl)
  }
}

function openUrl(url: string | undefined) {
  if (!url) return
  let targetUrl = url.trim()
  if (targetUrl && !/^https?:\/\//i.test(targetUrl)) {
    targetUrl = `https://${targetUrl}`
  }
  window.open(targetUrl, '_blank')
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

.required {
  color: #ef4444;
  margin-left: 0.125rem;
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

.content-section h2 {
  font-size: 1.125rem;
  font-weight: 600;
  color: var(--text-muted);
  margin-bottom: 1.5rem;
}

.order-subtitle {
  font-size: 1.25rem;
  font-weight: 600;
  color: var(--text-color);
  margin-bottom: 1.5rem;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
}

.btn-view-doc {
  background: var(--background-color);
  border: 1px solid var(--border-color);
  border-radius: 6px;
  padding: 0.25rem 0.5rem;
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
  font-weight: 600;
  color: var(--text-color);
  font-size: 0.875rem;
}

.form-group input {
  padding: 0.75rem;
  border: 1px solid var(--border-color);
  border-radius: 0.5rem;
  font-size: 1rem;
  background: var(--input-bg);
  color: var(--text-color);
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

.btn-secondary {
  background-color: #6b7280;
}

.btn-secondary:hover {
  background-color: #4b5563;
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

.success-message.online {
  background-color: #10b981;
  color: white;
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

.label-with-action {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.btn-add-optional {
  background: none;
  border: none;
  color: #2563eb;
  font-size: 0.875rem;
  font-weight: 600;
  cursor: pointer;
  padding: 0;
}

.btn-remove-optional {
  background: none;
  border: none;
  color: #ef4444;
  font-size: 0.875rem;
  font-weight: 600;
  cursor: pointer;
  padding: 0;
}

@media (max-width: 640px) {
  .page-card {
    border-radius: 0;
  }
}
</style>
