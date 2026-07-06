<template>
  <div class="driver-change-container">
    <div class="driver-change-card">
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
        <h3>CHANGE DRIVER</h3>
        
        <div v-if="currentLoad" class="details-content load-card conversational-layout">
          <div class="detail-block">
            <p v-if="!showSecondaryConfirmation">
              Do you want to remove yourself as the driver of truck <span class="emphasized">{{ currentLoad.truckName }}</span>, 
              hand the truck over to <span class="emphasized">{{ driverTakingOverDisplayName }}</span>{{ secondTruckExtension }}?
            </p>
            <p v-else>
              Are you sure you want to remove yourself as the Driver of the truck?
            </p>
          </div>

          <div class="actions-row">
            <button class="action-btn" @click="handleYes">Yes</button>
            <button class="action-btn outline" @click="handleNo">No</button>
          </div>
        </div>

        <div v-else class="empty-state">
          No active load found to initiate driver change.
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, onMounted } from 'vue'
import pkg from 'dexie'
const { liveQuery } = pkg
import { useObservable } from '@vueuse/rxjs'
import { useDb, type LoadRow, type ProfileRow, type UserRow, log } from '~/composables/useDb'
import { useSync } from '~/composables/useSync'

const db = useDb()
const router = useRouter()
const { syncLoads } = useSync()

const profile = useObservable<ProfileRow>(
  liveQuery(() => db.profile.get('me')) as any
)

const loads = useObservable<LoadRow[]>(
  liveQuery(() => db.loads.toArray()) as any,
  { initialValue: [] }
)

const users = useObservable<UserRow[]>(
  liveQuery(() => db.users.toArray()) as any,
  { initialValue: [] }
)

const currentLoad = computed(() => {
  if (!profile.value || loads.value.length === 0) return null
  return loads.value.find(l => 
    l.driverId === profile.value.airtableId && 
    l.currentLoad !== 'Not current'
  ) || null
})
const secondLoad = computed(() => {
  if (!currentLoad.value || !profile.value || loads.value.length < 2) return null
  return loads.value.find(l => 
    l.id !== currentLoad.value?.id && 
    l.driverTakingOverId === profile.value?.airtableId && 
    l.truckingHeroClientId === currentLoad.value?.truckingHeroClientId
  )
})

const driverTakingOverDisplayName = computed(() => {
  if (!currentLoad.value) return ''
  if (currentLoad.value.driverTakingOverName) return currentLoad.value.driverTakingOverName
  
  const user = users.value.find(u => u.id === currentLoad.value?.driverTakingOverId)
  return user ? user.name : (currentLoad.value.driverTakingOverId || '')
})

const secondTruckExtension = computed(() => {
  if (secondLoad.value) {
    return ` and make you the truck driver of truck ${secondLoad.value.truckName}`
  }
  return ''
})

const showSecondaryConfirmation = ref(false)

onMounted(() => {
  log('info', 'Driver initiated change process', { context: { page: 'initiate-driver-change' } })
})

function goHome() {
  log('warn', 'Driver change process aborted by user (Home button)')
  router.push('/')
}

function handleNo() {
  log('warn', 'Driver change process aborted by user (No button)')
  router.push('/')
}

async function handleYes() {
  const loadRecord = currentLoad.value
  if (!showSecondaryConfirmation.value) {
    showSecondaryConfirmation.value = true
    return
  }

  // Final confirmation
  if (!loadRecord || !profile.value) return

  try {
    await db.transaction('rw', db.loads, db.syncQueue, async () => {
      const load = await db.loads.get(loadRecord.id)
      if (!load) throw new Error('Load not found in IndexedDB')

      // Sequence Step A: Read current Driver (driverId) and copy to Initial driver (initialDriverId)
      const initialDriver = load.driverId
      
      // Sequence Step B: Read Driver taking over (driverTakingOverId) and copy to Driver (driverId)
      const newDriver = load.driverTakingOverId

      await db.loads.update(load.id, {
        initialDriverId: initialDriver,
        driverId: newDriver,
        status: 'pending'
      })

      // Add to syncQueue
      await db.syncQueue.add({
        table: 'loads',
        recordId: load.id,
        action: 'update',
        payload: {
          'Initial driver': initialDriver ? [initialDriver] : [],
          'Driver': newDriver ? [newDriver] : []
        },
        status: 'pending',
        retries: 0,
        ts: Date.now()
      })
    })

    log('info', 'Driver change transaction completed successfully', { 
      context: { 
        loadId: loadRecord.id,
        newDriver: loadRecord.driverTakingOverId 
      } 
    })

    router.push('/driver-change/driver-change-sync')
  } catch (err: any) {
    log('error', 'Driver change transaction failed', { context: { error: err.message } })
    alert('Failed to update driver change. Please try again.')
  }
}
</script>

<style scoped>
.driver-change-container {
  min-height: 100vh;
  background-color: var(--background-color);
  padding: 1rem;
  display: flex;
  justify-content: center;
  align-items: flex-start;
}

.driver-change-card {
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
  padding: 1.25rem;
}

.details-content {
  display: flex;
  flex-direction: column;
  gap: 1.5rem;
}

.detail-block p {
  margin: 0;
  line-height: 1.5;
  color: var(--text-muted);
  font-size: 1.1rem;
}

.emphasized {
  font-weight: 700;
  color: var(--text-color);
}

.actions-row {
  display: flex;
  gap: 1rem;
}

.action-btn {
  flex: 1;
  padding: 0.75rem;
  background: var(--primary-color);
  color: white;
  border: none;
  border-radius: 8px;
  font-weight: 600;
  cursor: pointer;
}

.action-btn.outline {
  background: var(--card-background);
  border: 1px solid var(--border-color);
  color: var(--text-color);
}

.empty-state {
  text-align: center;
  color: var(--text-muted);
  padding: 2rem 0;
}
</style>
