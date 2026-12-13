<template>
  <div class="summary-page">
    <div class="header">
      <button class="back-btn" @click="goBack">←</button>
      <h2>Pickup Summary</h2>
    </div>

    <div v-if="currentLoad" class="content">
      <div class="load-info">
        <span class="ref">#{{ currentLoad.load_order_number }}</span>
      </div>

      <DocumentCapture
        title="Load Document"
        description="Capture all pages of your load document"
        @update:images="onLoadDocUpdate"
      />

      <div v-if="isWeightedCommodity" class="weights-section card">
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
        </div>
      </div>

      <div v-if="weightError" class="error-message">⚠️ {{ weightError }}</div>

      <div class="actions">
        <button class="btn-submit" :disabled="isSubmitting || !isFormValid" @click="submit">
          {{ isSubmitting ? 'Compiling PDF...' : 'Complete All Pickups' }}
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
const { currentLoad, isWeightedCommodity, completePickupPhase } = useTripProgression()

const loadDocImages = ref<Blob[]>([])
const pickupTonEmpty = ref<number | null>(null)
const pickupTonFull = ref<number | null>(null)
const isSubmitting = ref(false)

const weightError = computed(() => {
  if (!isWeightedCommodity.value) return ''

  if (pickupTonEmpty.value !== null && pickupTonEmpty.value < 0) {
    return 'Pickup Empty weight must be greater than or equal to 0.'
  }

  if (pickupTonFull.value !== null && pickupTonFull.value < 0) {
    return 'Pickup Full weight must be greater than or equal to 0.'
  }

  if (
    pickupTonEmpty.value !== null &&
    pickupTonFull.value !== null &&
    pickupTonFull.value <= pickupTonEmpty.value
  ) {
    return 'Pickup Full weight must be greater than Pickup Empty weight.'
  }

  return ''
})

const isFormValid = computed(() => {
  if (loadDocImages.value.length === 0) return false
  if (isWeightedCommodity.value) {
    if (pickupTonEmpty.value === null || pickupTonFull.value === null) return false
    return pickupTonEmpty.value >= 0 && pickupTonFull.value > pickupTonEmpty.value
  }
  return true
})

function onLoadDocUpdate(images: Blob[]) {
  loadDocImages.value = images
}

function goBack() {
  router.push('/')
}

async function submit() {
  if (!currentLoad.value) return
  isSubmitting.value = true

  try {
    const pdfBlob = await imagesToPdf(loadDocImages.value)

    await completePickupPhase({
      loadDocBlob: pdfBlob,
      emptyWeightTon: pickupTonEmpty.value ?? undefined,
      fullWeightTon: pickupTonFull.value ?? undefined,
    })

    appStore.showToast('Pickup summary completed', 'success')
    router.push('/')
  } catch (err: unknown) {
    console.error('Failed to complete pickup summary:', err)
    appStore.showToast('Failed to save pickup summary', 'error')
  } finally {
    isSubmitting.value = false
  }
}

onMounted(() => {
  if (currentLoad.value) {
    pickupTonEmpty.value = currentLoad.value.empty_pickup_weight_ton || null
    pickupTonFull.value = currentLoad.value.full_pickup_weight_ton || null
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
