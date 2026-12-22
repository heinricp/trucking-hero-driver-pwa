<template>
  <div class="home-container">
    <div class="home-card">
      <div class="home-header">
        <div class="brand">
          <BrandLogo />
        </div>
        <div class="header-right">
          <span class="status">{{ statusText }}</span>
          <button type="button" class="btn-sync" :disabled="appStore.isSyncing" @click="handleManualSync">
            <span>🔄</span>
            Sync
          </button>
          <button type="button" class="btn-settings" @click="goToSettings">
            <span>⚙️</span>
          </button>
        </div>
      </div>

      <div class="welcome">
        <h2>Hi{{ profile?.first_name ? `, ${profile.first_name}` : '' }}</h2>
      </div>

      <!-- Actions Grid (7 buttons, 4 rows) -->
      <div class="actions-grid">
        <!-- Row 1: Next Status Update Button -->
        <button
          type="button"
          class="action-btn primary full-width status-update-btn"
          :disabled="!currentLoad || !nextDisplayLabel || isUpdating"
          @click="handleStatusClick"
        >
          <span class="icon" :class="{ 'truck-spinning': isUpdating }">{{ isUpdating ? '🚚' : '🚀' }}</span>
          <span class="label">
            <template v-if="isUpdating">Updating...</template>
            <template v-else-if="!currentLoad || !nextDisplayLabel">You have no load allocated to you</template>
            <template v-else-if="needsQueueUpdate">
              Update Number in Queue from position <template v-if="currentQueuePosition">{{ currentQueuePosition }}</template>
            </template>
            <template v-else>
              Change status from
              "<span class="status-emphasis">{{ currentDisplayLabel }}</span>"
              to "{{ nextDisplayLabel }}"
            </template>
          </span>
        </button>

        <!-- Row 2 -->
        <button type="button" class="action-btn" :disabled="!currentLoad" @click="addNote">
          <span class="icon">📝</span>
          <span class="label">Add a Note</span>
        </button>
        <button type="button" class="action-btn" :disabled="!currentLoad" @click="viewLoadDetails">
          <span class="icon">📋</span>
          <span class="label">View Load Details</span>
        </button>

        <!-- Row 3 -->
        <button type="button" class="action-btn" @click="addFuelExpense">
          <span class="icon">⛽</span>
          <span class="label">Add Fuel Expense</span>
        </button>
        <button type="button" class="action-btn" @click="addOtherExpense">
          <span class="icon">💸</span>
          <span class="label">Add Other Expense</span>
        </button>

        <!-- Row 4 -->
        <button type="button" class="action-btn" :disabled="!hasTakeoverDriver" @click="changeDriver">
          <span class="icon">🔄</span>
          <span class="label">Change Driver</span>
        </button>
        <button type="button" class="action-btn outline" @click="viewHistory">
          <span class="icon">📜</span>
          <span class="label">View History</span>
        </button>
      </div>

      <!-- Current Load Card -->
      <div class="section">
        <div v-if="currentLoad" class="load-card conversational-layout">
          <!-- Latest Note -->
          <p>
            <span class="emphasized">{{ latestNoteText }}</span>
            <span
              v-if="isLatestNoteAcknowledged"
              class="ack-badge"
              title="Acknowledged by dispatch"
              aria-label="Acknowledged by dispatch"
            >
              👍
            </span>
          </p>

          <!-- Vehicle and Load info -->
          <p>
            You are driving truck <span class="emphasized">{{ truckDisplayName }}</span> with load
            <span class="emphasized">#{{ currentLoad.load_order_number }}</span> for
            <span class="emphasized">{{ clientDisplayName }}</span>.
          </p>

          <!-- Stops Summary -->
          <p v-if="pickupStops.length > 0 || dropoffStops.length > 0">
            <span class="emphasized">{{ firstPickupLocationName }}</span> is the first of
            <span class="emphasized">{{ pickupStops.length }}</span> pickup locations and
            <br />
            <span class="emphasized">{{ firstDropoffLocationName }}</span> is the first of
            <span class="emphasized">{{ dropoffStops.length }}</span> drop off locations.
          </p>

          <!-- SCALE Waypoint Reminder Banner (Decision 2 Option A) -->
          <div
            v-for="scaleStop in upcomingScaleWaypoints"
            :key="scaleStop.id"
            class="scale-waypoint-banner"
          >
            <div class="scale-banner-text">
              <span>⚖️</span>
              <span>Via Scale: <strong class="emphasized">{{ scaleStop.location_name }}</strong></span>
            </div>
            <button
              type="button"
              class="icon-btn"
              title="Open Scale in Maps"
              @click="openMap(scaleStop.google_maps_url || (scaleStop.location_name ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(scaleStop.location_name)}` : 'https://www.google.com/maps'))"
            >
              📍
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- Modals -->
    <QueueUpdateModal
      :show="showQueueModal"
      :current-queue="currentQueuePosition"
      :type="queuePhaseLabel"
      @close="showQueueModal = false"
      @save="onQueueSave"
    />

    <ConfirmationModal
      :show="showConfirmationModal"
      :current-status="currentDisplayLabel"
      :next-status="nextDisplayLabel || ''"
      @cancel="showConfirmationModal = false"
      @confirm="onConfirmStatusUpdate"
    />
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, watch } from 'vue'
import { useRouter } from 'vue-router'
import { db } from '@/db'
import { useTripProgression } from '@/composables/useTripProgression'
import { useSync } from '@/composables/useSync'
import { useAppStore } from '@/stores/app'
import BrandLogo from '@/components/BrandLogo.vue'
import QueueUpdateModal from '@/components/QueueUpdateModal.vue'
import ConfirmationModal from '@/components/ConfirmationModal.vue'
import type { UserProfileRow, TruckRow, MasterClientRow, LoadOrderMessageRow } from '@/types/domain'

const router = useRouter()
const appStore = useAppStore()
const { sync } = useSync()

const {
  currentLoad,
  pickupStops,
  dropoffStops,
  upcomingScaleWaypoints,
  currentDisplayLabel,
  nextDisplayLabel,
  currentQueuePosition,
  queuePhaseLabel,
  needsQueueUpdate,
  needsConfirmation,
  summaryRoute,
  hasTakeoverDriver,
  advanceStep,
  updateStopQueuePosition,
} = useTripProgression()

const profile = ref<UserProfileRow | null>(null)
const truck = ref<TruckRow | null>(null)
const masterClient = ref<MasterClientRow | null>(null)
const latestNote = ref<LoadOrderMessageRow | null>(null)

const showQueueModal = ref(false)
const showConfirmationModal = ref(false)
const isUpdating = ref(false)

const statusText = computed(() => {
  if (!appStore.isOnline) return 'Offline'
  if (appStore.isSyncing) return 'Syncing...'
  if (appStore.lastSyncAt) return `Synced: ${appStore.lastSyncAt}`
  return 'Online'
})

//const truckDisplayName = computed(() => truck.value?.registration_number || truck.value?.name || 'Not specified')
const truckDisplayName = computed(() => truck.value?.name || truck.value?.name || 'Not specified')
const clientDisplayName = computed(() => masterClient.value?.name || 'Not specified')
const latestNoteText = computed(() => latestNote.value?.message_text || 'No notes')
const isLatestNoteAcknowledged = computed(() => Boolean(latestNote.value?.is_acknowledged))

const firstPickupLocationName = computed(() => pickupStops.value[0]?.location_name || 'Not specified')
const firstDropoffLocationName = computed(() => dropoffStops.value[0]?.location_name || 'Not specified')

async function loadContextData() {
  profile.value = (await db.user_profile.get('current')) || null

  if (currentLoad.value) {
    if (currentLoad.value.truck_id) {
      truck.value = (await db.trucks.get(currentLoad.value.truck_id)) || null
    }
    if (currentLoad.value.master_client_id) {
      masterClient.value = (await db.master_clients.get(currentLoad.value.master_client_id)) || null
    }

    const messages = await db.load_order_messages
      .where('load_order_id')
      .equals(currentLoad.value.id)
      .reverse()
      .sortBy('created_on')

    latestNote.value = messages[0] || null
  } else {
    truck.value = null
    masterClient.value = null
    latestNote.value = null
  }
}

onMounted(() => {
  void loadContextData()
})

watch(currentLoad, () => {
  void loadContextData()
})

async function handleManualSync() {
  await sync('manual')
  await loadContextData()
}

function handleStatusClick() {
  if (!currentLoad.value) return

  if (needsQueueUpdate.value) {
    showQueueModal.value = true
    return
  }

  if (summaryRoute.value) {
    router.push(summaryRoute.value)
    return
  }

  if (needsConfirmation.value) {
    showConfirmationModal.value = true
    return
  }

  void executeStatusAdvance()
}

async function onQueueSave(queueNum: number) {
  showQueueModal.value = false
  await updateStopQueuePosition(queueNum)
}

async function onConfirmStatusUpdate() {
  showConfirmationModal.value = false
  await executeStatusAdvance()
}

async function executeStatusAdvance() {
  isUpdating.value = true
  try {
    await advanceStep()
  } catch (err: unknown) {
    console.error('Failed to advance step:', err)
    appStore.showToast('Could not advance trip status.', 'error')
  } finally {
    isUpdating.value = false
  }
}

function addNote() {
  router.push('/add-note')
}

function viewLoadDetails() {
  router.push('/load-details')
}

function addFuelExpense() {
  if (currentLoad.value?.truck_id) {
    router.push({
      path: '/fuel-expense/truck-orders',
      query: { truckId: currentLoad.value.truck_id },
    })
  } else {
    router.push('/fuel-expense/select-truck')
  }
}

function addOtherExpense() {
  router.push('/expenses/expense-add')
}

function changeDriver() {
  router.push('/driver-change/initiate-driver-change')
}

function viewHistory() {
  router.push('/history/history-view')
}

function goToSettings() {
  router.push('/settings')
}

function openMap(url: string) {
  window.open(url, '_blank')
}
</script>

<style scoped>
.home-container {
  min-height: 100vh;
  background-color: var(--background-color);
  padding: 1rem;
  display: flex;
  justify-content: center;
  align-items: flex-start;
}

.home-card {
  background: var(--card-background);
  width: 100%;
  max-width: 600px;
  border-radius: 12px;
  box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1);
  overflow: hidden;
  border: 1px solid var(--border-color);
  padding: 1.25rem;
}

.home-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  border-bottom: 1px solid var(--border-color);
  padding-bottom: 1rem;
  margin-bottom: 1.25rem;
}

.brand {
  display: flex;
  align-items: center;
}

.header-right {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  flex-wrap: wrap;
  justify-content: flex-end;
  flex: 1;
}

.status {
  font-size: 0.75rem;
  color: var(--text-muted);
  white-space: nowrap;
}

.btn-sync {
  background: var(--background-color);
  border: 1px solid var(--border-color);
  padding: 0.25rem 0.5rem;
  border-radius: 6px;
  font-size: 0.75rem;
  color: var(--text-color);
  cursor: pointer;
  display: flex;
  align-items: center;
  gap: 0.25rem;
}

.btn-sync:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.btn-settings {
  background: none;
  border: 1px solid var(--border-color);
  padding: 0.25rem 0.5rem;
  border-radius: 6px;
  font-size: 0.75rem;
  color: var(--text-color);
  cursor: pointer;
  display: flex;
  align-items: center;
  gap: 0.25rem;
}

.welcome {
  margin-bottom: 1.5rem;
}

.welcome h2 {
  margin: 0;
  font-size: 1.5rem;
  color: var(--text-color);
}

.section {
  margin-bottom: 1.5rem;
}

.load-card {
  background: var(--background-color);
  border: 1px solid var(--border-color);
  border-radius: 8px;
  padding: 1rem;
}

.conversational-layout p {
  margin: 0 0 0.5rem 0;
  line-height: 1.4;
  color: var(--text-muted);
}

.conversational-layout p:last-child {
  margin-bottom: 0;
}

.emphasized {
  font-weight: 700;
  color: var(--text-color);
}

.ack-badge {
  display: inline-block;
  margin-left: 0.35rem;
  font-size: 1rem;
  vertical-align: middle;
}

.actions-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 1rem;
  margin-bottom: 2rem;
}

.action-btn {
  display: flex;
  flex-direction: row;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  padding: 0.6rem 1rem;
  background: var(--primary-color);
  color: white;
  border: none;
  border-radius: 12px;
  cursor: pointer;
  transition: background 0.2s;
}

.action-btn:hover:not(:disabled) {
  opacity: 0.9;
}

.action-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.action-btn.full-width {
  grid-column: span 2;
}

.action-btn.outline {
  background: transparent;
  border: 1px solid var(--border-color);
  color: var(--text-color);
}

.status-update-btn {
  min-height: 3.5rem;
}

.status-emphasis {
  font-weight: 800;
  font-size: 1rem;
  font-style: italic;
  text-decoration: underline;
}

.icon {
  font-size: 1.25rem;
}

.label {
  font-weight: 600;
  font-size: 0.875rem;
}

.truck-spinning {
  display: inline-block;
  animation: spin 1s infinite linear;
}

@keyframes spin {
  0% {
    transform: rotate(0deg);
  }
  100% {
    transform: rotate(360deg);
  }
}

.scale-waypoint-banner {
  margin-top: 0.75rem;
  padding: 0.75rem;
  background: rgba(245, 158, 11, 0.1);
  border: 1px dashed #f59e0b;
  border-radius: 8px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
}

.scale-banner-text {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  font-size: 0.875rem;
  color: var(--text-color);
}

.icon-btn {
  background: var(--card-background);
  border: 1px solid var(--border-color);
  border-radius: 6px;
  padding: 0.25rem 0.5rem;
  cursor: pointer;
}
</style>
