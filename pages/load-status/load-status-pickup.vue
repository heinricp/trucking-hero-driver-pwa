<template>
  <div class="summary-page">
    <div class="header">
      <button class="back-btn" @click="goBack">←</button>
      <h2>Pickup Summary</h2>
    </div>

    <div v-if="currentLoad" class="content">
      <div class="load-info">
        <span class="ref">#{{ currentLoad.referenceNumber }}</span>
        <span class="type">{{ currentLoad.loadTypeFromGoods }}</span>
      </div>

      <DocumentCapture 
        title="Load Document" 
        description="Capture all pages of your load document"
        @update:images="onLoadDocUpdate"
      />

      <div v-if="isWeighted" class="weights-section card">
        <h4>Weights (Tons)</h4>
        <div class="form-group">
          <label>Pickup Empty Weight (Ton)</label>
          <input 
            v-model.number="pickupTonEmpty" 
            type="number" 
            step="0.01" 
            placeholder="0.00"
            required
          />
        </div>
        <div class="form-group">
          <label>Pickup Full Weight (Ton)</label>
          <input 
            v-model.number="pickupTonFull" 
            type="number" 
            step="0.01" 
            placeholder="0.00"
            required
          />
          <div v-if="maxWeight > 0" class="rate-info">
            Max allowed: {{ maxWeight }} Tons
          </div>
        </div>
      </div>

      <div v-if="weightError" class="error-message">
        ⚠️ {{ weightError }}
      </div>

      <div class="actions">
        <button 
          class="btn-submit" 
          :disabled="isSubmitting || !isFormValid" 
          @click="submit"
        >
          {{ isSubmitting ? 'Compiling PDF...' : 'Complete All Pickups' }}
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'
import pkg from 'dexie'
const { liveQuery } = pkg
import { useObservable } from '@vueuse/rxjs'
import { useDb, type LoadRow, type ProfileRow, type TruckRow } from '~/composables/useDb'
import { log } from '~/utils/db'
import { useSync } from '~/composables/useSync'
import { useAppStore } from '~/stores/app'
import { imagesToPdf } from '~/utils/pdf'

const db = useDb()
const appStore = useAppStore()
const { addToSyncQueue } = useSync()

const profile = useObservable<ProfileRow>(
  liveQuery(() => db.profile.get('me')) as any
)

const loads = useObservable<LoadRow[]>(
  liveQuery(() => db.loads.toArray()) as any,
  { initialValue: [] }
)

const trucks = useObservable<TruckRow[]>(
  liveQuery(() => db.trucks.toArray()) as any,
  { initialValue: [] }
)

const currentLoad = computed(() => {
  if (!profile.value || loads.value.length === 0) return null
  return loads.value.find(l => 
    l.driverId === profile.value.airtableId && 
    l.currentLoad !== 'Not current'
  ) || null
})

const currentTruck = computed(() => {
  return trucks.value.find(t => t.id === currentLoad.value?.truckId)
})

const maxWeight = computed(() => currentTruck.value?.maxTruckWeightTons || 0)

const isWeighted = computed(() => currentLoad.value?.loadTypeFromGoods === 'Weighted goods')

const loadDocImages = ref<Blob[]>([])
const pickupTonEmpty = ref<number | null>(null)
const pickupTonFull = ref<number | null>(null)
const isSubmitting = ref(false)

const weightError = computed(() => {
  if (!isWeighted.value) return ''

  // if (pickupTonEmpty.value !== null && pickupTonEmpty.value < 0) {
  //   return 'Pickup Empty weight must be greater than or equal to 0.'
  // }
  if (pickupTonEmpty.value !== null) {
    if (pickupTonEmpty.value < 0) {
      return 'Pickup Empty weight must be greater than or equal to 0.'
    }
    if (maxWeight.value > 0 && pickupTonEmpty.value > maxWeight.value) {
      return `Pickup Empty weight exceeds maximum allowed (${maxWeight.value} Tons).`
    }
  }

  if (pickupTonFull.value !== null) {
    if (pickupTonFull.value < 0) {
      return 'Pickup Full weight must be greater than or equal to 0.'
    }
    if (maxWeight.value > 0 && pickupTonFull.value > maxWeight.value) {
      return `Pickup Full weight exceeds maximum allowed (${maxWeight.value} Tons).`
    }
  }

  return ''
})

const isFormValid = computed(() => {
  if (loadDocImages.value.length === 0) return false
  if (isWeighted.value) {
    if (pickupTonEmpty.value === null || pickupTonFull.value === null) return false
    
    const emptyOk = pickupTonEmpty.value >= 0
    let fullOk = pickupTonFull.value >= 0
    if (maxWeight.value > 0) {
      fullOk = fullOk && pickupTonFull.value <= maxWeight.value
    }
    
    return emptyOk && fullOk
  }
  return true
})

function onLoadDocUpdate(images: Blob[]) {
  loadDocImages.value = images
}

function goBack() {
  navigateTo('/')
}

async function submit() {
  const load = currentLoad.value
  if (!load) return
  const isWeightedLoad = isWeighted.value // Capture locally before any updates
  isSubmitting.value = true

  try {
    // 1. Compile PDF
    const pdfBlob = await imagesToPdf(loadDocImages.value)
    const filename = `${load.referenceNumber}_load_doc.pdf`

    // 2. Update Dexie
    const updates: any = {
      multipleLoadsDriverUpdate: 'Done with all pickups',
      loadDocBlob: pdfBlob,
      loadDocFilename: filename,
      updatedAt: Date.now()
    }

    if (isWeightedLoad) {
      updates.pickupTonEmpty = Number(pickupTonEmpty.value?.toFixed(2))
      updates.pickupTonFull = Number(pickupTonFull.value?.toFixed(2))
    }

    await db.loads.update(load.id, updates)

    // 2b. Record history event
    const driverId = profile.value?.username || profile.value?.airtableId || 'unknown'
    await db.loadEvents.add({
      type: 'PICKUP_SUMMARY',
      loadId: load.id,
      referenceNumber: load.referenceNumber,
      driverId,
      pickupTonEmpty: updates.pickupTonEmpty,
      pickupTonFull: updates.pickupTonFull,
      loadDocBlob: pdfBlob,
      updatedAt: Date.now(),
      status: 'pending'
    })

    // 3. Add to Sync Queue
    const syncData: any = {
      'Multiple loads driver update': 'Done with all pickups',
      'Load Doc': { filename, blob: pdfBlob } // sync-logic will handle this
    }

    if (isWeightedLoad) {
      syncData['Pickup TON Empty weight'] = Number(pickupTonEmpty.value?.toFixed(2))
      syncData['Pickup TON Full weight'] = Number(pickupTonFull.value?.toFixed(2))
    }

    await addToSyncQueue('loads', load.id, 'update', syncData)

    await log('info', 'Pickup summary completed', { 
      context: { 
        loadId: load.id, 
        referenceNumber: load.referenceNumber,
        isWeighted: isWeightedLoad 
      } 
    })

    appStore.showToast('Pickup summary completed', 'success')
    navigateTo('/')
  } catch (e) {
    console.error(e)
    appStore.showToast('Failed to save summary', 'error')
  } finally {
    isSubmitting.value = false
  }
}

// Pre-fill if already exists
onMounted(() => {
  if (currentLoad.value) {
    pickupTonEmpty.value = currentLoad.value.pickupTonEmpty || null
    pickupTonFull.value = currentLoad.value.pickupTonFull || null
  }
})
</script>

<style scoped>
.summary-page {
  padding: 1rem;
  max-width: 600px;
  margin: 0 auto;
}

.header {
  display: flex;
  align-items: center;
  gap: 1rem;
  margin-bottom: 1.5rem;
}

.back-btn {
  background: none;
  border: none;
  font-size: 1.5rem;
  color: var(--text-color);
  padding: 0.5rem;
}

.header h2 {
  margin: 0;
}

.load-info {
  display: flex;
  justify-content: space-between;
  margin-bottom: 1.5rem;
  background: var(--background-color);
  padding: 0.75rem;
  border-radius: 8px;
  font-weight: 600;
}

.load-info .ref {
  color: var(--primary-color);
}

.card {
  background: var(--card-background);
  padding: 1rem;
  border-radius: 12px;
  border: 1px solid var(--border-color);
  margin-bottom: 1.5rem;
}

.card h4 {
  margin: 0 0 1rem 0;
  color: var(--text-color);
}

.form-group {
  margin-bottom: 1rem;
}

.form-group label {
  display: block;
  font-size: 0.875rem;
  font-weight: 600;
  margin-bottom: 0.5rem;
  color: var(--text-muted);
}

.rate-info {
  font-size: 0.875rem;
  color: var(--primary-color);
  font-weight: 500;
  margin-top: 0.25rem;
}

.form-group input {
  width: 100%;
  padding: 0.75rem;
  border: 1px solid var(--border-color);
  border-radius: 8px;
  background: var(--input-bg);
  color: var(--text-color);
}

.actions {
  margin-top: 2rem;
  padding-bottom: 2rem;
}

.btn-submit {
  width: 100%;
  padding: 1rem;
  background: var(--primary-color);
  color: white;
  border: none;
  border-radius: 12px;
  font-weight: 600;
  font-size: 1.1rem;
}

.btn-submit:disabled {
  opacity: 0.5;
}

.error-message {
  background-color: #fff7ed;
  color: #c2410c;
  padding: 1rem;
  border-radius: 12px;
  text-align: center;
  font-weight: 600;
  border: 1px solid #f97316;
  margin-top: 1rem;
}
</style>
