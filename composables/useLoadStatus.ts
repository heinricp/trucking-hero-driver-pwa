import { computed, type Ref } from 'vue'
import { type LoadRow, log } from '~/utils/db'
import { useDb } from '~/composables/useDb'
import { useSync } from '~/composables/useSync'

export const LOAD_STATES = [
  'Trip not started',
  'En route to Pickup 1',
  'Waiting at Pickup 1',
  'Busy loading at Pickup 1',
  'En route to Pickup 2',
  'Waiting at Pickup 2',
  'Busy loading  at Pickup 2', // Note: double space in Airtable
  'En route to Pickup 3',
  'Waiting at Pickup 3',
  'Busy loading at Pickup 3',
  'Done with all pickups',
  'En route to Drop off 1',
  'Waiting at  Drop off 1', // Note: double space
  'Busy offloading at  Drop off 1', // Note: double space
  'En route to  Drop off 2', // Note: double space
  'Waiting at Drop off 2',
  'Busy offloading at Drop off 2',
  'En route to Drop off 3',
  'Waiting at Drop off 3',
  'Busy offloading at Drop off 3',
  'En route to Drop off 4',
  'Waiting at Drop off 4',
  'Busy offloading at Drop off 4',
  'En route to Drop off 5',
  'Waiting at Drop off 5',
  'Busy offloading at Drop off 5',
  'Done with loads trip'
] as const

export type LoadStatus = typeof LOAD_STATES[number]

export function useLoadStatus(load: Ref<LoadRow | undefined>) {
  const currentStatus = computed(() => (load.value?.multipleLoadsDriverUpdate as LoadStatus) || 'Trip not started')

  const nextStatus = computed(() => {
    if (!load.value) return null

    const currentIndex = LOAD_STATES.indexOf(currentStatus.value)
    if (currentIndex === -1 || currentIndex === LOAD_STATES.length - 1) return null

    let nextIdx = currentIndex + 1
    
    // Skip Logic
    while (nextIdx < LOAD_STATES.length) {
      const status = LOAD_STATES[nextIdx]
      
      // Pickup skipping
      if (status.includes('Pickup 2') && !load.value.pickupLocation2) {
        nextIdx++
        continue
      }
      if (status.includes('Pickup 3') && !load.value.pickupLocation3) {
        nextIdx++
        continue
      }
      
      // Drop off skipping
      if (status.includes('Drop off 2') && !load.value.dropOffLocation2) {
        nextIdx++
        continue
      }
      if (status.includes('Drop off 3') && !load.value.dropOffLocation3) {
        nextIdx++
        continue
      }
      if (status.includes('Drop off 4') && !load.value.dropOffLocation4) {
        nextIdx++
        continue
      }
      if (status.includes('Drop off 5') && !load.value.dropOffLocation5) {
        nextIdx++
        continue
      }
      
      break
    }

    return LOAD_STATES[nextIdx] || null
  })

  const isWaiting = computed(() => currentStatus.value.startsWith('Waiting at'))
  
  const needsQueueUpdate = computed(() => {
    if (!isWaiting.value || !load.value) return false
    
    if (currentStatus.value.includes('Pickup')) {
      return load.value.numberInQueuePickup !== '1'
    }
    if (currentStatus.value.includes('Drop off')) {
      return load.value.numberInQueueDropoff !== '1'
    }
    
    return false
  })

  const isSummaryTransition = computed(() => {
    return nextStatus.value === 'Done with all pickups' || nextStatus.value === 'Done with loads trip'
  })

  const needsConfirmation = computed(() => {
    if (!nextStatus.value) return false
    
    const isCurrentlyWaiting = currentStatus.value.toLowerCase().includes('waiting at')
    
    if (isCurrentlyWaiting) {
      const queueVal = currentStatus.value.includes('Pickup') 
        ? load.value?.numberInQueuePickup 
        : load.value?.numberInQueueDropoff
      
      // If waiting, ONLY confirm if position is 1
      return queueVal === '1'
    }
    
    // For all other statuses, confirmation is needed
    return true
  })

  const summaryPage = computed(() => {
    const next = nextStatus.value
    if (next === 'Done with all pickups') return '/load-status/load-status-pickup'
    if (next === 'Done with loads trip') return '/load-status/load-status-dropoff'
    return null
  })

  async function updateStatus(status: LoadStatus) {
    const loadRecord = load.value
    if (!loadRecord) return
    
    const db = useDb()
    const { addToSyncQueue } = useSync()

    const updates: any = {
      multipleLoadsDriverUpdate: status,
      updatedAt: Date.now()
    }
    const syncFields: any = {
      'Multiple loads driver update': status
    }

    if (status === 'Done with loads trip') {
      updates.currentLoad = 'Not current'
      syncFields['Current load'] = 'Not current'
    }

    // Clear queue fields when moving to Busy status
    if (status.startsWith('Busy loading')) {
      updates.numberInQueuePickup = ''
      syncFields['Number in queue (Pickup)'] = null
    } else if (status.startsWith('Busy offloading')) {
      updates.numberInQueueDropoff = ''
      syncFields['Number in queue (Drop off)'] = null
    }

    // 1. Update locally
    await db.loads.update(loadRecord.id, updates)

    // 1b. Record history event
    const profile = await db.profile.get('me')
    const driverId = profile?.username || profile?.airtableId || 'unknown'
    
    await db.loadEvents.add({
      type: 'STATUS_CHANGE',
      loadId: loadRecord.id,
      referenceNumber: loadRecord.referenceNumber,
      driverId,
      prevStatus: currentStatus.value,
      newStatus: status,
      updatedAt: Date.now(),
      status: 'pending'
    })

    // 2. Add to sync queue
    await addToSyncQueue('loads', loadRecord.id, 'update', syncFields)

    await log('info', `Load status updated to: ${status}`, { 
      context: { 
        loadId: loadRecord.id, 
        referenceNumber: loadRecord.referenceNumber 
      } 
    })
  }

  async function updateQueueNumber(type: 'Pickup' | 'Drop off', value: string) {
    const loadRecord = load.value
    if (!loadRecord) return
    
    const db = useDb()
    const { addToSyncQueue } = useSync()

    const field = type === 'Pickup' ? 'numberInQueuePickup' : 'numberInQueueDropoff'
    const airtableField = type === 'Pickup' ? 'Number in queue (Pickup)' : 'Number in queue (Drop off)'

    // 1. Update locally
    await db.loads.update(loadRecord.id, {
      [field]: value,
      updatedAt: Date.now()
    })

    // 2. Add to sync queue
    await addToSyncQueue('loads', loadRecord.id, 'update', {
      [airtableField]: value
    })

    await log('info', `Queue number updated for ${type}: ${value}`, { 
      context: { 
        loadId: loadRecord.id, 
        referenceNumber: loadRecord.referenceNumber 
      } 
    })
  }

  return {
    currentStatus,
    nextStatus,
    isWaiting,
    needsQueueUpdate,
    isSummaryTransition,
    needsConfirmation,
    summaryPage,
    updateStatus,
    updateQueueNumber
  }
}
