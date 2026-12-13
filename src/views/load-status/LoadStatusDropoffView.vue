<template>
  <div class="summary-page">
    <div class="header">
      <button class="back-btn" @click="goBack">←</button>
      <h2>Drop off Summary</h2>
    </div>

    <div v-if="currentLoad" class="content">
      <div class="load-info">
        <span class="ref">#{{ currentLoad.load_order_number }}</span>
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
          v-model="podNumber"
          type="text"
          maxlength="50"
          placeholder="Enter POD number"
          required
        />
      </div>

      <div v-if="isWeightedCommodity" class="weights-section card">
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

      <div v-if="weightError" class="error-message">⚠️ {{ weightError }}</div>

      <div class="actions">
        <button class="btn-submit" :disabled="isSubmitting || !isFormValid" @click="submit">
          {{ isSubmitting ? 'Compiling PDFs...' : 'Complete Loads Trip' }}
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { useTripProgression } from '@/composables/useTripProgression'
import { useAppStore } from '@/stores/app'
import { imagesToPdf } from '@/utils/pdf'
import DocumentCapture from '@/components/DocumentCapture.vue'

const router = useRouter()
const appStore = useAppStore()
const { currentLoad, isWeightedCommodity, completeDropoffPhase } = useTripProgression()

const offloadDocImages = ref<Blob[]>([])
const podDocImages = ref<Blob[]>([])
const podNumber = ref('')
const dropOffTonFull = ref<number | null>(null)
const dropOffTonEmpty = ref<number | null>(null)
const isSubmitting = ref(false)

const weightError = computed(() => {
  if (!isWeightedCommodity.value) return ''

  if (dropOffTonEmpty.value !== null && dropOffTonEmpty.value < 0) {
    return 'Drop off Empty weight must be greater than or equal to 0.'
  }

  if (dropOffTonFull.value !== null && dropOffTonFull.value < 0) {
    return 'Drop off Full weight must be greater than or equal to 0.'
  }

  if (
    dropOffTonEmpty.value !== null &&
    dropOffTonFull.value !== null &&
    dropOffTonFull.value <= dropOffTonEmpty.value
  ) {
    return 'Drop off Full weight must be greater than Drop off Empty weight.'
  }

  return ''
})

const isFormValid = computed(() => {
  if (offloadDocImages.value.length === 0) return false
  if (podDocImages.value.length === 0) return false
  if (!podNumber.value.trim()) return false

  if (isWeightedCommodity.value) {
    if (dropOffTonFull.value === null || dropOffTonEmpty.value === null) return false
    return dropOffTonEmpty.value >= 0 && dropOffTonFull.value > dropOffTonEmpty.value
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
  router.push('/')
}

async function submit() {
  if (!currentLoad.value) return
  isSubmitting.value = true

  try {
    const [offloadPdfBlob, podPdfBlob] = await Promise.all([
      imagesToPdf(offloadDocImages.value),
      imagesToPdf(podDocImages.value),
    ])

    await completeDropoffPhase({
      offloadDocBlob: offloadPdfBlob,
      podDocBlob: podPdfBlob,
      podNumber: podNumber.value.trim(),
      emptyWeightTon: dropOffTonEmpty.value ?? undefined,
      fullWeightTon: dropOffTonFull.value ?? undefined,
    })

    appStore.showToast('Drop off summary completed', 'success')
    router.push('/')
  } catch (err: unknown) {
    console.error('Failed to complete dropoff summary:', err)
    appStore.showToast('Failed to save drop off summary', 'error')
  } finally {
    isSubmitting.value = false
  }
}

onMounted(() => {
  if (currentLoad.value) {
    podNumber.value = currentLoad.value.proof_of_delivery_number || ''
    dropOffTonFull.value = currentLoad.value.full_dropoff_weight_ton || null
    dropOffTonEmpty.value = currentLoad.value.empty_dropoff_weight_ton || null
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
  cursor: pointer;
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

.error-message {
  color: #ef4444;
  margin-bottom: 1rem;
  font-size: 0.875rem;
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
  cursor: pointer;
}

.btn-submit:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
</style>
