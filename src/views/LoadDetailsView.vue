<template>
  <div class="load-details-container">
    <div class="load-details-card">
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

      <div class="content-section section">
        <h3>LOAD DETAIL</h3>

        <div v-if="currentLoad" class="details-content load-card conversational-layout">
          <div class="detail-block">
            <p>
              Load details for load <span class="emphasized">#{{ currentLoad.load_order_number }}</span>
            </p>
          </div>

          <!-- Truckstop Order Document -->
          <div v-if="currentLoad.truck_stop_order_doc_url" class="detail-block with-map">
            <div class="text-info">
              <p>Truckstop order document:</p>
            </div>
            <button
              type="button"
              class="icon-btn"
              title="View Document"
              @click="viewTruckstopDoc"
            >
              📄
            </button>
          </div>

          <!-- True Sequence Loop: PICKUP, DROPOFF, SCALE in exact location_sequence_number order -->
          <div
            v-for="stop in orderedStops"
            :key="stop.id"
            class="detail-block with-map"
          >
            <div class="text-info">
              <p>
                Stop {{ stop.location_sequence_number }} — {{ stop.display_label }}:
                <span v-if="stop.is_completed" class="completed-badge">✅</span>
              </p>
              <p><span class="emphasized">{{ stop.location_name }}</span></p>
              <p v-if="stop.scheduled_date || stop.scheduled_time" class="scheduled-time">
                <span>📅 {{ stop.scheduled_date || '' }}</span>
                <span v-if="stop.scheduled_time"> ⏰ {{ stop.scheduled_time }}</span>
              </p>
            </div>
            <div class="stop-actions">
              <button
                type="button"
                class="icon-btn"
                title="Open in Maps"
                @click="openMap(getStopMapUrl(stop))"
              >
                📍
              </button>
              <button
                v-if="stop.alternative_route_url"
                type="button"
                class="icon-btn"
                title="Alternative Route"
                @click="openMap(stop.alternative_route_url)"
              >
                🛣️
              </button>
            </div>
          </div>
        </div>

        <div v-else class="empty-state">No active load assigned.</div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useRouter } from 'vue-router'
import { useTripProgression } from '@/composables/useTripProgression'
import { storageService } from '@/services/storageService'
import BrandLogo from '@/components/BrandLogo.vue'

const router = useRouter()
const { currentLoad, orderedStops } = useTripProgression()

function goHome() {
  router.push('/')
}

function getStopMapUrl(stop: { google_maps_url?: string | null; location_name?: string | null }): string {
  if (stop.google_maps_url) return stop.google_maps_url
  if (stop.location_name && stop.location_name !== 'Unknown Location') {
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(stop.location_name)}`
  }
  return 'https://www.google.com/maps'
}

function openMap(url: string) {
  window.open(url, '_blank')
}

async function viewTruckstopDoc() {
  if (!currentLoad.value?.truck_stop_order_doc_url) return
  const path = currentLoad.value.truck_stop_order_doc_url
  const url = await storageService.getBlobUrl(path, 'load-order-documents', path)
  if (url) {
    window.open(url, '_blank')
  }
}
</script>

<style scoped>
.load-details-container {
  min-height: 100vh;
  background-color: var(--background-color);
  padding: 1rem;
  display: flex;
  justify-content: center;
  align-items: flex-start;
}

.load-details-card {
  background: var(--card-background);
  width: 100%;
  max-width: 600px;
  border-radius: 12px;
  box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1);
  overflow: hidden;
  border: 1px solid var(--border-color);
}

.header-section {
  padding: 1.25rem;
  display: flex;
  align-items: center;
  justify-content: space-between;
  border-bottom: 1px solid var(--border-color);
}

.brand {
  display: flex;
  align-items: center;
}

.btn-home {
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

.btn-home:hover {
  opacity: 0.8;
}

.content-section {
  padding: 1.25rem;
}

.section h3 {
  font-size: 0.875rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.025em;
  color: var(--text-muted);
  margin-bottom: 0.75rem;
}

.load-card {
  background: var(--background-color);
  border: 1px solid var(--border-color);
  border-radius: 8px;
  padding: 0.75rem;
}

.details-content {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.detail-block {
  padding-bottom: 0.5rem;
  border-bottom: 1px solid var(--border-color);
}

.detail-block:last-child {
  border-bottom: none;
  padding-bottom: 0;
}

.conversational-layout p {
  margin: 0 0 0.25rem 0;
  line-height: 1.4;
  color: var(--text-muted);
}

.emphasized {
  font-weight: 700;
  color: var(--text-color);
}

.with-map {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 1rem;
}

.text-info {
  flex: 1;
}

.stop-actions {
  display: flex;
  gap: 0.5rem;
}

.completed-badge {
  font-size: 0.875rem;
  margin-left: 0.25rem;
}

.scheduled-time {
  font-size: 0.8rem;
  color: var(--text-muted);
}

.icon-btn {
  background: var(--card-background);
  border: 1px solid var(--border-color);
  border-radius: 6px;
  padding: 0.4rem 0.6rem;
  font-size: 1.125rem;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all 0.2s;
}

.icon-btn:hover {
  background: var(--background-color);
}

.empty-state {
  text-align: center;
  padding: 2rem;
  color: var(--text-muted);
}
</style>
