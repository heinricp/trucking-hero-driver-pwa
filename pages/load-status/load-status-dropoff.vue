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

      <div v-if="isWeighted" class="weights-section card">
        <h4>TON Weights</h4>
        <div class="form-group">
          <label>Drop off TON Full weight</label>
          <input 
            v-model.number="dropOffTonFull" 
            type="number" 
            step="0.01" 
            placeholder="0.00"
            required
          />
        </div>
        <div class="form-group">
          <label>Drop off TON Empty weight</label>
          <input 
            v-model.number="dropOffTonEmpty" 
            type="number" 
            step="0.01" 
            placeholder="0.00"
            required
          />
        </div>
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
import { useDb, type LoadRow, type ProfileRow } from '~/composables/useDb'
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

const currentLoad = computed(() => {
  if (!profile.value || loads.value.length === 0) return loads.value[0]
  return loads.value.find(l => l.driverId === profile.value.airtableId) || loads.value[0]
})

const isWeighted = computed(() => currentLoad.value?.loadTypeFromGoods === 'Weighted goods')

const offloadDocImages = ref<Blob[]>([])
const podDocImages = ref<Blob[]>([])
const dropOffTonFull = ref<number | null>(null)
const dropOffTonEmpty = ref<number | null>(null)
const isSubmitting = ref(false)

const isFormValid = computed(() => {
  if (offloadDocImages.value.length === 0) return false
  if (podDocImages.value.length === 0) return false
  if (isWeighted.value) {
    return dropOffTonFull.value !== null && dropOffTonEmpty.value !== null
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
  if (!currentLoad.value) return
  isSubmitting.value = true

  try {
    // 1. Compile PDFs
    const offloadPdfBlob = await imagesToPdf(offloadDocImages.value)
    const offloadFilename = `${currentLoad.value.referenceNumber}_offload_doc.pdf`
    
    const podPdfBlob = await imagesToPdf(podDocImages.value)
    const podFilename = `${currentLoad.value.referenceNumber}_pod_doc.pdf`

    // 2. Update Dexie
    const updates: any = {
      multipleLoadsDriverUpdate: 'Done with loads trip',
      offloadDocBlob: offloadPdfBlob,
      offloadDocFilename: offloadFilename,
      podDocBlob: podPdfBlob,
      podDocFilename: podFilename,
      updatedAt: Date.now()
    }

    if (isWeighted.value) {
      updates.dropOffTonFull = dropOffTonFull.value
      updates.dropOffTonEmpty = dropOffTonEmpty.value
    }

    await db.loads.update(currentLoad.value.id, updates)

    // 3. Add to Sync Queue
    const syncData: any = {
      'Multiple loads driver update': 'Done with loads trip',
      'Offload Doc': { filename: offloadFilename, blob: offloadPdfBlob },
      'POD Doc': { filename: podFilename, blob: podPdfBlob }
    }

    if (isWeighted.value) {
      syncData['Drop off TON Full weight'] = dropOffTonFull.value
      syncData['Drop off TON Empty weight'] = dropOffTonEmpty.value
    }

    await addToSyncQueue('loads', currentLoad.value.id, 'update', syncData)

    await log('info', 'Drop off summary completed', { 
      context: { 
        loadId: currentLoad.value.id, 
        referenceNumber: currentLoad.value.referenceNumber,
        isWeighted: isWeighted.value 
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
</style>
