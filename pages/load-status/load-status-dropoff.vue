<template>
  <div class="summary-page">
    <div class="header">
      <button class="back-btn" @click="goBack">←</button>
      <h2>Drop off Summary</h2>
    </div>

    <div v-if="currentLoad" class="content">
      <div class="load-info">
        <span class="ref">#{{ currentLoad.referenceNumber }}</span>
        <span class="type">{{ currentLoad.loadTypeFromGoods }}</span>
      </div>

      <DocumentCapture 
        title="Offload Document" 
        description="Capture all pages of your offload document"
        @update:images="onOffloadDocUpdate"
      />

      <DocumentCapture 
        title="POD Document" 
        description="Capture all pages of your Proof of Delivery document"
        @update:images="onPodDocUpdate"
      />

      <div class="form-group card">
        <label>POD #</label>
        <input 
          v-model.number="podNumber" 
          type="number" 
          placeholder="Enter POD number"
          required
        />
      </div>

      <div v-if="isWeighted" class="weights-section card">
        <h4>Weights (Tons)</h4>
        <div class="form-group">
          <label>Drop off Full Weight (Ton)</label>
          <input 
            v-model.number="dropOffTonFull" 
            type="number" 
            step="0.01" 
            placeholder="0.00"
            required
          />
          <div v-if="maxWeight > 0" class="rate-info">
            Max allowed: {{ maxWeight }} Tons
          </div>
        </div>
        <div class="form-group">
          <label>Drop off Empty Weight (Ton)</label>
          <input 
            v-model.number="dropOffTonEmpty" 
            type="number" 
            step="0.01" 
            placeholder="0.00"
            required
          />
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
          {{ isSubmitting ? 'Compiling PDFs...' : 'Complete Loads Trip' }}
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

const offloadDocImages = ref<Blob[]>([])
const podDocImages = ref<Blob[]>([])
const podNumber = ref<number | null>(null)
const dropOffTonFull = ref<number | null>(null)
const dropOffTonEmpty = ref<number | null>(null)
const isSubmitting = ref(false)

const weightError = computed(() => {
  if (!isWeighted.value) return ''

  // if (dropOffTonEmpty.value !== null && dropOffTonEmpty.value < 0) {
  //   return 'Drop off Empty weight must be greater than or equal to 0.'
  // }
  if (dropOffTonEmpty.value !== null) {
    if (dropOffTonEmpty.value < 0) {
      return 'Drop off Empty weight must be greater than or equal to 0.'
    }
    if (maxWeight.value > 0 && dropOffTonEmpty.value > maxWeight.value) {
      return `Drop off Empty weight exceeds maximum allowed (${maxWeight.value} Tons).`
    }
  }

  if (dropOffTonFull.value !== null) {
    if (dropOffTonFull.value < 0) {
      return 'Drop off Full weight must be greater than or equal to 0.'
    }
    if (maxWeight.value > 0 && dropOffTonFull.value > maxWeight.value) {
      return `Drop off Full weight exceeds maximum allowed (${maxWeight.value} Tons).`
    }
  }

  return ''
})

const isFormValid = computed(() => {
  if (offloadDocImages.value.length === 0) return false
  if (podDocImages.value.length === 0) return false
  if (podNumber.value === null || podNumber.value <= 0) return false
  if (isWeighted.value) {
    if (dropOffTonFull.value === null || dropOffTonEmpty.value === null) return false
    
    const emptyOk = dropOffTonEmpty.value >= 0
    let fullOk = dropOffTonFull.value >= 0
    if (maxWeight.value > 0) {
      fullOk = fullOk && dropOffTonFull.value <= maxWeight.value
    }
    
    return emptyOk && fullOk
  }
  return true
})

function onOffloadDocUpdate(images: Blob[]) {
  offloadDocImages.value = images
}

function onPodDocUpdate(images: Blob[]) {
  podDocImages.value = images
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
    // 1. Compile PDFs
    const offloadPdfBlob = await imagesToPdf(offloadDocImages.value)
    const offloadFilename = `${load.referenceNumber}_offload_doc.pdf`
    
    const podPdfBlob = await imagesToPdf(podDocImages.value)
    const podFilename = `${load.referenceNumber}_pod_doc.pdf`

    // 2. Update Dexie
    const updates: any = {
      multipleLoadsDriverUpdate: 'Done with loads trip',
      currentLoad: 'Not current',
      offloadDocBlob: offloadPdfBlob,
      offloadDocFilename: offloadFilename,
      podDocBlob: podPdfBlob,
      podDocFilename: podFilename,
      podNumber: podNumber.value,
      updatedAt: Date.now()
    }

    if (isWeightedLoad) {
      updates.dropOffTonFull = Number(dropOffTonFull.value?.toFixed(2))
      updates.dropOffTonEmpty = Number(dropOffTonEmpty.value?.toFixed(2))
    }

    await db.loads.update(load.id, updates)

    // 2b. Record history event
    const driverId = profile.value?.username || profile.value?.airtableId || 'unknown'
    await db.loadEvents.add({
      type: 'DROPOFF_SUMMARY',
      loadId: load.id,
      referenceNumber: load.referenceNumber,
      driverId,
      dropOffTonFull: updates.dropOffTonFull,
      dropOffTonEmpty: updates.dropOffTonEmpty,
      podNumber: updates.podNumber,
      offloadDocBlob: offloadPdfBlob,
      podDocBlob: podPdfBlob,
      updatedAt: Date.now(),
      status: 'pending'
    })

    // 3. Add to Sync Queue
    const syncData: any = {
      'Multiple loads driver update': 'Done with loads trip',
      'Current load': 'Not current',
      'Offload Doc': { filename: offloadFilename, blob: offloadPdfBlob },
      'POD Doc': { filename: podFilename, blob: podPdfBlob },
      'POD #': podNumber.value
    }

    if (isWeightedLoad) {
      syncData['Drop off TON Full weight'] = Number(dropOffTonFull.value?.toFixed(2))
      syncData['Drop off TON Empty weight'] = Number(dropOffTonEmpty.value?.toFixed(2))
    }

    await addToSyncQueue('loads', load.id, 'update', syncData)

    await log('info', 'Drop off summary completed', { 
      context: { 
        loadId: load.id, 
        referenceNumber: load.referenceNumber,
        isWeighted: isWeightedLoad 
      } 
    })

    appStore.showToast('Trip summary completed', 'success')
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
    dropOffTonFull.value = currentLoad.value.dropOffTonFull || null
    dropOffTonEmpty.value = currentLoad.value.dropOffTonEmpty || null
    podNumber.value = currentLoad.value.podNumber || null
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
