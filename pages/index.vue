<template>
  <div class="home-container">
    <div class="home-card">
      <div class="home-header">
        <div class="brand">
          <BrandLogo />
        </div>
        <div class="header-right">
          <span class="status">{{ statusText }}</span>
          <button type="button" class="btn-sync" :disabled="isSyncing" @click="syncLoads">
            <span v-if="isSyncing">🔄</span>
            <span v-else>🔄</span>
            Sync
          </button>
          <button type="button" class="btn-settings" @click="goToSettings">
            <span>⚙️</span>
          </button>
        </div>
      </div>

      <div class="welcome">
        <h2>Hi{{ profile?.name ? `, ${profile.name}` : '' }}</h2>
      </div>

      <!-- Actions Grid (7 buttons, 4 rows) -->
      <div class="actions-grid">
        <!-- Row 1: Next Status Update Button -->
        <button 
          class="action-btn primary full-width status-update-btn" 
          :disabled="!currentLoad || !nextStatus || isUpdating" 
          @click="handleStatusUpdate"
        >
          <span class="icon" :class="{ 'truck-spinning': isUpdating }">{{ isUpdating ? '🚚' : '🚀' }}</span>
          <span class="label">
            <template v-if="isUpdating">Updating...</template>
            <template v-else-if="!nextStatus">You have no load allocated to you</template>
            <template v-else-if="needsQueueUpdate">
              Update Number in Queue from position <template v-if="currentQueueValue"> {{ currentQueueValue }}</template>
            </template>
            <template v-else>
              Change status from
              "<span class="status-emphasis">{{ currentStatus }}</span>"
              to "{{ nextStatus }}"
              <!-- "<span class="status-emphasis">{{ nextStatus }}</span>" -->
            </template>
          </span>
        </button>

        <!-- Row 2 -->
        <button class="action-btn" :disabled="!currentLoad" @click="addNote">
          <span class="icon">📝</span>
          <span class="label">Add a Note</span>
        </button>
        <button class="action-btn" :disabled="!currentLoad" @click="viewLoadDetails">
          <span class="icon">📋</span>
          <span class="label">View Load Details</span>
        </button>

        <!-- Row 3 -->
        <button class="action-btn" @click="addFuelExpense">
          <span class="icon">⛽</span>
          <span class="label">Add Fuel Expense</span>
        </button>
        <button class="action-btn" @click="addOtherExpense">
          <span class="icon">💸</span>
          <span class="label">Add Other Expense</span>
        </button>

        <!-- Row 4 -->
        <button class="action-btn" :disabled="!canChangeDriver" @click="changeDriver">
          <span class="icon">🔄</span>
          <span class="label">Change Driver</span>
        </button>
        <button class="action-btn outline" @click="viewHistory">
          <span class="icon">📜</span>
          <span class="label">View History</span>
        </button>
      </div>

      <!-- Current Load Card (F3.1) -->
      <div class="section">
        <div v-if="currentLoad" class="load-card conversational-layout">
          <p><span class="emphasized">{{ currentLoad.latestNote || 'No notes' }}</span></p>

          <p>Your are driving truck <span class="emphasized">{{ currentLoad.truckName || 'Not specified' }}</span> with load <span class="emphasized">{{ currentLoad.referenceNumber }}</span> for <span class="emphasized">{{ currentLoad.loadClientName || 'Not specified' }}</span>.</p>

          <p>
            <span class="emphasized">{{ currentLoad.pickupLocation1 || 'Not specified' }}</span> is the first of <span class="emphasized">{{ currentLoad.multiplePickupLocations || 0 }}</span> pickup locations and
            <br />
            <span class="emphasized">{{ currentLoad.dropOffLocation1 || 'Not specified' }}</span> is the first of <span class="emphasized">{{ currentLoad.multipleDropOffLocations || 0 }}</span> drop off locations.
            <br />
          </p>
        </div>
        <!--        <div v-else class="muted">No active load assigned.</div>-->
      </div>

    </div>

    <QueueUpdateModal 
      :show="showQueueModal" 
      :current-queue="currentQueueValue"
      :type="queueType"
      @close="showQueueModal = false"
      @save="onQueueUpdate"
    />

    <ConfirmationModal
      :show="showConfirmationModal"
      :current-status="currentStatus"
      :next-status="nextStatus || ''"
      @cancel="showConfirmationModal = false"
      @confirm="onConfirmStatusUpdate"
    />
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref, computed, watch } from 'vue'
import pkg from 'dexie'
const { liveQuery } = pkg
import { useObservable } from '@vueuse/rxjs'
import { useDb, logToDb, type ProfileRow, type LoadRow } from '~/composables/useDb'
import { useSync } from '~/composables/useSync'
import { useAppStore } from '~/stores/app'
import { useLoadStatus } from '~/composables/useLoadStatus'

const db = useDb()
const router = useRouter()
const { startBackgroundSync, isSyncing, syncLoads } = useSync()
const appStore = useAppStore()

// Use liveQuery for reactive data from Dexie
const profile = useObservable<ProfileRow>(
  liveQuery(() => db.profile.get('me')) as any
)

const loads = useObservable<LoadRow[]>(
  liveQuery(() => db.loads.toArray()) as any,
  { initialValue: [] }
)

const currentLoad = computed(() => {
  // If no profile or no loads at all, show nothing
  if (!profile.value || loads.value.length === 0) return null

  return loads.value.find(l =>
      l.driverId === profile.value.airtableId &&           // 1. Must be assigned to you
      l.currentLoad !== 'Not current'                      // 2. Must not be marked "Not current"
  ) || null // 3. Return null if no active load is found (removes the fallback)
})

watch(loads, (newLoads) => {
  logToDb('debug', `Loads updated: ${newLoads.length} loads`).catch(e => console.error(e))
})
watch(currentLoad, (newLoad) => {
  logToDb('debug', `Current load updated: ${newLoad?.referenceNumber || 'null'}`).catch(e => console.error(e))
})


const {
  nextStatus,
  needsQueueUpdate,
  isSummaryTransition,
  needsConfirmation,
  summaryPage,
  updateStatus,
  updateQueueNumber,
  currentStatus
} = useLoadStatus(currentLoad)

const showQueueModal = ref(false)
const showConfirmationModal = ref(false)
const isUpdating = ref(false)
const queueType = computed(() => currentStatus.value.includes('Pickup') ? 'Pickup' : 'Drop off')
const currentQueueValue = computed(() => {
  if (!currentLoad.value) return ''
  const val = queueType.value === 'Pickup' ? currentLoad.value.numberInQueuePickup : currentLoad.value.numberInQueueDropoff
  return val || ''
})

const canChangeDriver = computed(() => {
  if (!currentLoad.value || !profile.value) return false
  return !!currentLoad.value.driverTakingOverId && currentLoad.value.driverTakingOverId !== profile.value.airtableId
})

async function handleStatusUpdate() {
  if (!currentLoad.value || !nextStatus.value) return

  if (needsQueueUpdate.value) {
    showQueueModal.value = true
    return
  }

  if (needsConfirmation.value) {
    showConfirmationModal.value = true
    return
  }

  await performStatusUpdate()
}

async function onConfirmStatusUpdate() {
  showConfirmationModal.value = false
  await performStatusUpdate()
}

async function performStatusUpdate() {
  const statusToSet = nextStatus.value
  if (!statusToSet) return

  if (isSummaryTransition.value && summaryPage.value) {
    navigateTo(summaryPage.value)
    return
  }

  try {
    isUpdating.value = true

    await updateStatus(statusToSet)
    appStore.showToast(`Status updated to: ${statusToSet}`, 'success')

    // Improvement: Auto-open queue modal if moving to Waiting and queue is empty
    if (statusToSet.startsWith('Waiting at')) {
      const isPickup = statusToSet.includes('Pickup')
      const queueVal = isPickup
          ? currentLoad.value?.numberInQueuePickup
          : currentLoad.value?.numberInQueueDropoff

      if (!queueVal) {
        showQueueModal.value = true
      }
    }
  } catch (e) {
    appStore.showToast('Failed to update status', 'error')
  } finally {
    isUpdating.value = false
  }
}

async function onQueueUpdate(value: string) {
  try {
    await updateQueueNumber(queueType.value, value)
    showQueueModal.value = false
    appStore.showToast('Queue number updated', 'success')
  } catch (e) {
    appStore.showToast('Failed to update queue number', 'error')
  }
}

const statusText = computed(() => {
  if (isSyncing.value) return 'Syncing...'

  if (profile.value?.lastSync) {
    const date = new Date(profile.value.lastSync)
    const isToday = new Date().toDateString() === date.toDateString()

    const hh = String(date.getHours()).padStart(2, '0')
    const mm = String(date.getMinutes()).padStart(2, '0')

    if (isToday) {
      return `Synced: ${hh}:${mm}`
    }

    const y = date.getFullYear()
    const m = String(date.getMonth() + 1).padStart(2, '0')
    const d = String(date.getDate()).padStart(2, '0')
    return `Last Sync: ${y}-${m}-${d} ${hh}:${mm}`
  }

  return 'Ready (offline cache)'
})

onMounted(async () => {
})

function goToSettings() {
  navigateTo('/settings')
}

function viewLoadDetails() {
  navigateTo('/load-details')
}

function addNote() {
  navigateTo('/add-note')
}

function addFuelExpense() {
  if (currentLoad.value?.truckId) {
    navigateTo({
      path: '/fuel-expense/truck-orders',
      query: { truckId: currentLoad.value.truckId }
    })
  } else {
    navigateTo('/fuel-expense/select-truck')
  }
}

function addOtherExpense() {
  navigateTo('/expenses/expense-add')
}

function changeDriver() {
  navigateTo('/driver-change/initiate-driver-change')
}

function viewHistory() {
  router.push('/history/history-view')
}
</script>

<style scoped>
.home-container {
  min-height: 100vh;
  display: flex;
  align-items: flex-start;
  justify-content: center;
  padding: 1rem;
  background: var(--background-color);
}

.home-card {
  background: var(--card-background);
  width: 100%;
  max-width: 600px;
  border-radius: 12px;
  box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1);
  padding: 1.25rem;
  border: 1px solid var(--border-color);
}

.home-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 1.5rem;
  gap: 1rem;
  flex-wrap: wrap;
  border-bottom: 1px solid var(--border-color);
  padding-bottom: 1rem;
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

.actions-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 1rem;
  margin-bottom: 2rem;
}

.action-btn {
  display: flex;
  flex-direction: row; /* Align side-by-side */
  align-items: center;
  justify-content: center;
  gap: 0.5rem;         /* Space between icon and text */
  padding: 0.6rem 1rem; /* Reduced top/bottom padding */
  background: var(--primary-color);
  color: white;
  border: none;
  border-radius: 12px;
  cursor: pointer;
  transition: background 0.2s;
}

.action-btn:hover {
  filter: brightness(0.9);
}

.action-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
  filter: grayscale(0.5);
}

.action-btn.outline {
  background: var(--card-background);
  border: 1px solid var(--border-color);
  color: var(--text-color);
}

.action-btn.full-width {
  grid-column: span 2;
}

.action-btn.outline:hover {
  background: var(--background-color);
}

.status-update-btn {
  margin-bottom: 0.5rem;
  min-height: 3.5rem;
  background: linear-gradient(135deg, var(--primary-color) 0%, #0056b3 100%);
  border: 1px solid rgba(255, 255, 255, 0.1);
  box-shadow: 0 4px 6px -1px rgba(0, 123, 255, 0.3);
}

.status-update-btn:active {
  transform: translateY(1px);
  box-shadow: 0 2px 4px -1px rgba(0, 123, 255, 0.3);
}

.truck-spinning {
  display: inline-block;
  animation: spin 1s linear infinite;
}
@keyframes spin {
  100% { transform: rotate(360deg); }
}

.status-update-btn .label {
  font-size: 1rem;
}

.status-update-btn .status-emphasis {
  font-weight: 800;
  font-size: 1rem;
  font-style: italic;
  text-decoration: underline;
}

.action-btn .icon {
  font-size: 1.25rem;
  margin-bottom: 0;
}

.action-btn .label {
  font-weight: 600;
  font-size: 0.875rem;
}


.muted {
  font-size: 0.875rem;
  color: var(--text-muted);
  text-align: center;
  padding: 1rem 0;
}
</style>
