<template>
  <div class="summary-page">
    <div class="header">
      <button class="back-btn" @click="goBack">←</button>
      <h2>{{ title }}</h2>
    </div>

    <div v-if="loading" class="loading-state">Loading details...</div>

    <div v-else-if="load" class="content">
      <div class="load-info">
        <span class="ref">Load #{{ load.load_order_number }}</span>
        <span class="date">{{ formatDate(load.updated_on) }}</span>
      </div>

      <div class="details-section card">
        <h4>Captured Data</h4>

        <div v-if="hasPickupData">
          <div v-if="load.empty_pickup_weight_ton !== null" class="info-row">
            <span class="label">Pickup Empty Weight:</span>
            <span class="value">{{ load.empty_pickup_weight_ton }} Tons</span>
          </div>
          <div v-if="load.full_pickup_weight_ton !== null" class="info-row">
            <span class="label">Pickup Full Weight:</span>
            <span class="value">{{ load.full_pickup_weight_ton }} Tons</span>
          </div>
        </div>

        <div v-if="hasDropoffData">
          <div v-if="load.proof_of_delivery_number" class="info-row">
            <span class="label">POD #:</span>
            <span class="value">{{ load.proof_of_delivery_number }}</span>
          </div>
          <div v-if="load.full_dropoff_weight_ton !== null" class="info-row">
            <span class="label">Drop off Full Weight:</span>
            <span class="value">{{ load.full_dropoff_weight_ton }} Tons</span>
          </div>
          <div v-if="load.empty_dropoff_weight_ton !== null" class="info-row">
            <span class="label">Drop off Empty Weight:</span>
            <span class="value">{{ load.empty_dropoff_weight_ton }} Tons</span>
          </div>
        </div>
      </div>

      <div v-if="hasDocs" class="docs-section card">
        <h4>Documents</h4>

        <div v-if="load.load_doc_url || loadDocBlob" class="doc-item">
          <span class="doc-label">Load Document</span>
          <button type="button" class="btn-view-doc" @click="openDoc('load_doc', load.load_doc_url)">
            View PDF
          </button>
        </div>

        <div v-if="load.offload_doc_url || offloadDocBlob" class="doc-item">
          <span class="doc-label">Offload Document</span>
          <button type="button" class="btn-view-doc" @click="openDoc('offload_doc', load.offload_doc_url)">
            View PDF
          </button>
        </div>

        <div v-if="load.proof_of_delivery_doc_url || podDocBlob" class="doc-item">
          <span class="doc-label">POD Document</span>
          <button type="button" class="btn-view-doc" @click="openDoc('pod_doc', load.proof_of_delivery_doc_url)">
            View PDF
          </button>
        </div>
      </div>
    </div>

    <div v-else class="empty-state">Load not found or has no summary data.</div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { db } from '@/db'
import { storageService } from '@/services/storageService'
import type { LoadOrderRow, DocumentBlobRow } from '@/types/domain'

const route = useRoute()
const router = useRouter()

const load = ref<LoadOrderRow | null>(null)
const loadDocBlob = ref<DocumentBlobRow | null>(null)
const offloadDocBlob = ref<DocumentBlobRow | null>(null)
const podDocBlob = ref<DocumentBlobRow | null>(null)
const loading = ref(true)

const type = computed(() => (route.query.type as string) || 'ALL')

const title = computed(() => {
  if (type.value === 'PICKUP_SUMMARY') return 'Pickup Summary'
  if (type.value === 'DROPOFF_SUMMARY') return 'Drop off Summary'
  return 'Trip Summary'
})

const hasPickupData = computed(() => {
  if (!load.value) return false
  return load.value.empty_pickup_weight_ton !== null || load.value.full_pickup_weight_ton !== null
})

const hasDropoffData = computed(() => {
  if (!load.value) return false
  return (
    !!load.value.proof_of_delivery_number ||
    load.value.full_dropoff_weight_ton !== null ||
    load.value.empty_dropoff_weight_ton !== null
  )
})

const hasDocs = computed(() => {
  if (!load.value) return false
  return (
    !!load.value.load_doc_url ||
    !!loadDocBlob.value ||
    !!load.value.offload_doc_url ||
    !!offloadDocBlob.value ||
    !!load.value.proof_of_delivery_doc_url ||
    !!podDocBlob.value
  )
})

onMounted(async () => {
  const loadId = (route.query.id as string) || (route.query.loadId as string)

  if (loadId) {
    load.value = (await db.load_orders.get(loadId)) || null
  } else {
    // Fallback: active or latest load
    const profile = await db.user_profile.get('current')
    if (profile) {
      const driverLinks = await db.load_order_drivers.where('driver_id').equals(profile.user_id).toArray()
      const assignedIds = driverLinks.map((d) => d.load_order_id)
      if (assignedIds.length > 0) {
        const loads = await db.load_orders.where('id').anyOf(assignedIds).toArray()
        const activeCandidates = loads.filter((l) => l.trip_status_name !== 'Done with trip')
        activeCandidates.sort((a, b) => {
          if (a.is_current_load !== b.is_current_load) {
            return a.is_current_load ? -1 : 1
          }
          const aUnstarted = a.trip_status_name === 'Trip not started' ? 1 : 0
          const bUnstarted = b.trip_status_name === 'Trip not started' ? 1 : 0
          if (aUnstarted !== bUnstarted) {
            return aUnstarted - bUnstarted
          }
          return a.load_order_number - b.load_order_number
        })
        load.value = activeCandidates[0] || loads[0] || null
      }
    }
  }

  if (load.value) {
    const blobs = await db.document_blobs.where('entity_id').equals(load.value.id).toArray()
    for (const b of blobs) {
      if (b.key.startsWith('load_doc')) loadDocBlob.value = b
      if (b.key.startsWith('offload_doc')) offloadDocBlob.value = b
      if (b.key.startsWith('pod_doc')) podDocBlob.value = b
    }
  }

  loading.value = false
})

function goBack() {
  router.back()
}

function formatDate(dateStr?: string | null) {
  if (!dateStr) return ''
  const d = new Date(dateStr)
  return isNaN(d.getTime()) ? dateStr : d.toLocaleDateString()
}

async function openDoc(typeKey: 'load_doc' | 'offload_doc' | 'pod_doc', storagePath?: string | null) {
  if (!load.value) return

  let blobRow: DocumentBlobRow | null = null
  if (typeKey === 'load_doc') blobRow = loadDocBlob.value
  if (typeKey === 'offload_doc') blobRow = offloadDocBlob.value
  if (typeKey === 'pod_doc') blobRow = podDocBlob.value

  if (blobRow?.blob) {
    const url = URL.createObjectURL(blobRow.blob)
    window.open(url, '_blank')
    return
  }

  if (storagePath) {
    const url = await storageService.getBlobUrl(storagePath, 'load-order-documents', storagePath)
    if (url) {
      window.open(url, '_blank')
    }
  }
}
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

.loading-state,
.empty-state {
  text-align: center;
  padding: 3rem 1rem;
  color: var(--text-muted);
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

.load-info .date {
  color: var(--text-muted);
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

.info-row {
  display: flex;
  justify-content: space-between;
  padding: 0.5rem 0;
  border-bottom: 1px solid var(--border-color);
}

.info-row:last-child {
  border-bottom: none;
}

.info-row .label {
  color: var(--text-muted);
}

.info-row .value {
  font-weight: 600;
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

.btn-view-doc {
  padding: 0.5rem 1rem;
  background: var(--primary-color);
  color: white;
  border: none;
  border-radius: 6px;
  font-size: 0.875rem;
  font-weight: 600;
  cursor: pointer;
}
</style>
