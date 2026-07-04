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
        
        <div v-if="load" class="details-content load-card conversational-layout">
          <div class="detail-block">
            <p>Load details for load <span class="emphasized">{{ load.referenceNumber }}</span></p>
          </div>

          <div v-if="load.truckstopOrderDocumentUrl || load.truckstopOrderDocumentBlob" class="detail-block with-map">
            <div class="text-info">
              <p>Truckstop order document:</p>
            </div>
            <button type="button" class="icon-btn" title="View Document" @click="viewDocument">
              📄
            </button>
          </div>

          <div v-if="load.altRoutePickup" class="detail-block with-map">
            <div class="text-info">
              <p>Alternative route to pickup:</p>
            </div>
            <button type="button" class="icon-btn" title="Open in Maps" @click="openMap(load.altRoutePickup)">
              📍
            </button>
          </div>

          <div v-if="load.altRouteDropOff" class="detail-block with-map">
            <div class="text-info">
              <p>Alternative route to drop off:</p>
            </div>
            <button type="button" class="icon-btn" title="Open in Maps" @click="openMap(load.altRouteDropOff)">
              📍
            </button>
          </div>

          <div v-if="load.altScaleSampleLocation" class="detail-block with-map">
            <div class="text-info">
              <p>Alternative scale / sample location:</p>
              <p><span class="emphasized">{{ load.altScaleSampleLocation }}</span></p>
            </div>
            <button v-if="load.gisAltScaleSampleLocation?.length" type="button" class="icon-btn" title="Open in Maps" @click="openMap(load.gisAltScaleSampleLocation)">
              📍
            </button>
          </div>

          <div v-if="load.pickupLocation1" class="detail-block with-map">
            <div class="text-info">
              <p>Pickup location 1:</p>
              <p><span class="emphasized">{{ load.pickupLocation1 }}</span></p>
            </div>
            <button v-if="load.gisPickupLocation1?.length" type="button" class="icon-btn" title="Open in Maps" @click="openMap(load.gisPickupLocation1)">
              📍
            </button>
          </div>

          <div v-if="load.pickupDate || load.pickupTime" class="detail-block">
            <p>Pickup date and time:</p>
            <p><span class="emphasized">{{ load.pickupDate }}</span>, <span class="emphasized">{{ load.pickupTime }}</span></p>
          </div>

          <div v-if="load.pickupLocation2" class="detail-block with-map">
            <div class="text-info">
              <p>Pickup location 2:</p>
              <p><span class="emphasized">{{ load.pickupLocation2 }}</span></p>
            </div>
            <button v-if="load.gisPickupLocation2?.length" type="button" class="icon-btn" title="Open in Maps" @click="openMap(load.gisPickupLocation2)">
              📍
            </button>
          </div>

          <div v-if="load.pickupLocation3" class="detail-block with-map">
            <div class="text-info">
              <p>Pickup location 3:</p>
              <p><span class="emphasized">{{ load.pickupLocation3 }}</span></p>
            </div>
            <button v-if="load.gisPickupLocation3?.length" type="button" class="icon-btn" title="Open in Maps" @click="openMap(load.gisPickupLocation3)">
              📍
            </button>
          </div>

          <div v-if="load.dropOffLocation1" class="detail-block with-map">
            <div class="text-info">
              <p>Drop off location 1:</p>
              <p><span class="emphasized">{{ load.dropOffLocation1 }}</span></p>
            </div>
            <button v-if="load.gisDropOffLocation1?.length" type="button" class="icon-btn" title="Open in Maps" @click="openMap(load.gisDropOffLocation1)">
              📍
            </button>
          </div>

          <div v-if="load.dropOffDate || load.dropoffTime" class="detail-block">
            <p>Drop off date and time:</p>
            <p><span class="emphasized">{{ load.dropOffDate }}</span>, <span class="emphasized">{{ load.dropoffTime }}</span></p>
          </div>

          <div v-if="load.dropOffLocation2" class="detail-block with-map">
            <div class="text-info">
              <p>Drop off location 2:</p>
              <p><span class="emphasized">{{ load.dropOffLocation2 }}</span></p>
            </div>
            <button v-if="load.gisDropOffLocation2?.length" type="button" class="icon-btn" title="Open in Maps" @click="openMap(load.gisDropOffLocation2)">
              📍
            </button>
          </div>

          <div v-if="load.dropOffLocation3" class="detail-block with-map">
            <div class="text-info">
              <p>Drop off location 3:</p>
              <p><span class="emphasized">{{ load.dropOffLocation3 }}</span></p>
            </div>
            <button v-if="load.gisDropOffLocation3?.length" type="button" class="icon-btn" title="Open in Maps" @click="openMap(load.gisDropOffLocation3)">
              📍
            </button>
          </div>

          <div v-if="load.dropOffLocation4" class="detail-block with-map">
            <div class="text-info">
              <p>Drop off location 4:</p>
              <p><span class="emphasized">{{ load.dropOffLocation4 }}</span></p>
            </div>
            <button v-if="load.gisDropOffLocation4?.length" type="button" class="icon-btn" title="Open in Maps" @click="openMap(load.gisDropOffLocation4)">
              📍
            </button>
          </div>

          <div v-if="load.dropOffLocation5" class="detail-block with-map">
            <div class="text-info">
              <p>Drop off location 5:</p>
              <p><span class="emphasized">{{ load.dropOffLocation5 }}</span></p>
            </div>
            <button v-if="load.gisDropOffLocation5?.length" type="button" class="icon-btn" title="Open in Maps" @click="openMap(load.gisDropOffLocation5)">
              📍
            </button>
          </div>
        </div>

        <div v-else class="empty-state">
          No load details available.
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import pkg from 'dexie'
const { liveQuery } = pkg
import { useObservable } from '@vueuse/rxjs'
import { useDb, type LoadRow, type ProfileRow } from '~/composables/useDb'

const db = useDb()
const router = useRouter()

const profile = useObservable<ProfileRow>(
  liveQuery(() => db.profile.get('me')) as any
)

const loads = useObservable<LoadRow[]>(
  liveQuery(() => db.loads.toArray()) as any,
  { initialValue: [] }
)

const load = computed(() => {
  if (!profile.value || loads.value.length === 0) return null
  return loads.value.find(l => 
    l.driverId === profile.value.airtableId && 
    l.currentLoad !== 'Not current'
  ) || null
})

function goHome() {
  router.push('/')
}

function openMap(gis: string | string[] | undefined) {
  if (!gis) return
  const url = Array.isArray(gis) ? gis[0] : gis
  if (!url || typeof url !== 'string') return
  
  let targetUrl = url.trim()
  if (targetUrl && !/^https?:\/\//i.test(targetUrl)) {
    targetUrl = `https://${targetUrl}`
  }
  window.open(targetUrl, '_blank')
}

function viewDocument() {
  if (!load.value) return
  
  if (load.value.truckstopOrderDocumentBlob) {
    const url = URL.createObjectURL(load.value.truckstopOrderDocumentBlob)
    const viewableTypes = ['application/pdf', 'image/jpeg', 'image/png', 'image/gif', 'text/plain']
    const isViewable = viewableTypes.includes(load.value.truckstopOrderDocumentBlob.type)
    
    if (isViewable) {
      window.open(url, '_blank')
    } else {
      const link = document.createElement('a')
      link.href = url
      link.download = load.value.truckstopOrderDocumentFilename || 'truckstop-order'
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
      setTimeout(() => URL.revokeObjectURL(url), 100)
    }
  } else if (load.value.truckstopOrderDocumentUrl) {
    window.open(load.value.truckstopOrderDocumentUrl, '_blank')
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
  padding-bottom: 0.25rem;
}

.conversational-layout p {
  margin: 0 0 0.15rem 0;
  line-height: 1.3;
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

.icon-btn {
  background: var(--background-color);
  border: 1px solid var(--border-color);
  padding: 0.35rem;
  font-size: 1rem;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 6px;
  transition: all 0.2s;
  flex-shrink: 0;
}

.icon-btn:hover {
  background-color: var(--border-color);
}

.empty-state {
  text-align: center;
  color: var(--text-muted);
  padding: 2rem 0;
}
</style>
