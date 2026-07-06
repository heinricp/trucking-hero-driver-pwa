<template>
  <div class="summary-page">
    <div class="header">
      <button class="back-btn" @click="goBack">←</button>
      <h2>{{ title }}</h2>
    </div>

    <div v-if="loading" class="loading-state">
      Loading details...
    </div>

    <div v-else-if="event" class="content">
      <div class="load-info">
        <span class="ref">Load #{{ event.referenceNumber }}</span>
        <span class="date">{{ formatDate(event.updatedAt) }}</span>
      </div>

      <div class="details-section card">
        <h4>Captured Data</h4>
        
        <div v-if="event.type === 'PICKUP_SUMMARY'">
          <div class="info-row">
            <span class="label">Pickup Empty Weight:</span>
            <span class="value">{{ event.pickupTonEmpty }} Tons</span>
          </div>
          <div class="info-row">
            <span class="label">Pickup Full Weight:</span>
            <span class="value">{{ event.pickupTonFull }} Tons</span>
          </div>
        </div>

        <div v-if="event.type === 'DROPOFF_SUMMARY'">
          <div class="info-row">
            <span class="label">POD #:</span>
            <span class="value">{{ event.podNumber }}</span>
          </div>
          <div class="info-row">
            <span class="label">Drop off Full Weight:</span>
            <span class="value">{{ event.dropOffTonFull }} Tons</span>
          </div>
          <div class="info-row">
            <span class="label">Drop off Empty Weight:</span>
            <span class="value">{{ event.dropOffTonEmpty }} Tons</span>
          </div>
        </div>
      </div>

      <div class="docs-section card">
        <h4>Documents</h4>
        
        <div v-if="event.loadDocBlob" class="doc-item">
          <span class="doc-label">Load Document</span>
          <button class="btn-view-doc" @click="viewBlob(event.loadDocBlob, 'load_doc.pdf')">
            View PDF
          </button>
        </div>

        <div v-if="event.offloadDocBlob" class="doc-item">
          <span class="doc-label">Offload Document</span>
          <button class="btn-view-doc" @click="viewBlob(event.offloadDocBlob, 'offload_doc.pdf')">
            View PDF
          </button>
        </div>

        <div v-if="event.podDocBlob" class="doc-item">
          <span class="doc-label">POD Document</span>
          <button class="btn-view-doc" @click="viewBlob(event.podDocBlob, 'pod_doc.pdf')">
            View PDF
          </button>
        </div>
      </div>
    </div>

    <div v-else class="empty-state">
      Event not found or has no summary data.
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useDb, type LoadEventRow } from '~/composables/useDb'

const route = useRoute()
const router = useRouter()
const db = useDb()

const event = ref<LoadEventRow | null>(null)
const loading = ref(true)

const title = computed(() => {
  if (!event.value) return 'Summary'
  return event.value.type === 'PICKUP_SUMMARY' ? 'Pickup Summary' : 'Drop off Summary'
})

onMounted(async () => {
  const eventId = Number(route.query.id)
  if (eventId) {
    const data = await db.loadEvents.get(eventId)
    if (data) {
      event.value = data
    }
  }
  loading.value = false
})

function goBack() {
  router.back()
}

function formatDate(ts: number) {
  return new Date(ts).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })
}

function viewBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.target = '_blank'
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  setTimeout(() => URL.revokeObjectURL(url), 100)
}
</script>

<style scoped>
.summary-page {
  padding: 1rem;
  max-width: 600px;
  margin: 0 auto;
  min-height: 100vh;
  background-color: var(--background-color);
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
  font-size: 1.5rem;
  font-weight: 700;
}

.load-info {
  display: flex;
  justify-content: space-between;
  margin-bottom: 1.5rem;
  background: var(--background-color);
  padding: 0.75rem;
  border-radius: 8px;
  font-weight: 600;
  border: 1px solid var(--border-color);
}

.load-info .ref {
  color: var(--primary-color);
}

.load-info .date {
  font-size: 0.875rem;
  color: var(--text-muted);
}

.card {
  background: var(--card-background);
  padding: 1.25rem;
  border-radius: 12px;
  border: 1px solid var(--border-color);
  margin-bottom: 1.5rem;
}

.card h4 {
  margin: 0 0 1rem 0;
  color: var(--text-muted);
  font-size: 0.75rem;
  text-transform: uppercase;
  letter-spacing: 0.05em;
}

.info-row {
  display: flex;
  justify-content: space-between;
  margin-bottom: 0.75rem;
  padding-bottom: 0.5rem;
  border-bottom: 1px dashed var(--border-color);
}

.info-row:last-child {
  border-bottom: none;
  margin-bottom: 0;
}

.info-row .label {
  font-weight: 600;
  color: var(--text-muted);
  font-size: 0.9375rem;
}

.info-row .value {
  color: var(--text-color);
  font-weight: 700;
}

.doc-item {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0.75rem 0;
  border-bottom: 1px solid var(--border-color);
}

.doc-item:last-child {
  border-bottom: none;
}

.doc-label {
  font-weight: 600;
  font-size: 0.9375rem;
}

.btn-view-doc {
  background-color: var(--primary-color);
  color: white;
  border: none;
  padding: 0.4rem 1rem;
  border-radius: 0.5rem;
  font-weight: 600;
  font-size: 0.875rem;
  cursor: pointer;
}

.loading-state, .empty-state {
  text-align: center;
  padding: 3rem;
  color: var(--text-muted);
}
</style>
