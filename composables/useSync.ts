import { useDb, type LoadRow, type ProfileRow, type TruckRow, type OrderRow, type RefuelingLocationRow, type TruckingHeroClientRow, log } from '~/composables/useDb'
import { useAppStore } from '~/stores/app'

export function useSync() {
  const db = useDb()
  const appStore = useAppStore()
  const { isSyncing } = storeToRefs(appStore)
  
  const getAuthHeader = () => {
    if (process.client) {
        const token = localStorage.getItem('hero_token')
        return token ? { Authorization: `Bearer ${token}` } : {}
    }
    return {}
  }

  const processSyncQueue = async () => {
    const queue = await db.syncQueue.where('status').equals('pending').toArray()
    if (queue.length === 0) return

    console.log(`[DEBUG_LOG] Processing ${queue.length} items from syncQueue`)
    
    for (const item of queue) {
      try {
        if (item.payload._isImage) {
          // Handle Image Upload
          console.log(`[DEBUG_LOG] Syncing image for record ${item.recordId}, field ${item.payload.fieldId}`)
          
          const blob = item.payload.blob
          console.log(`[DEBUG_LOG] Converting Blob to Base64. Type: ${blob.type}, size: ${blob.size}`)
          
          if (blob.size > 5 * 1024 * 1024) {
            console.error(`[DEBUG_LOG] Image too large for record ${item.recordId}: ${blob.size} bytes. Skipping.`)
            await db.syncQueue.update(item.id!, { status: 'failed', error: 'Image exceeds 5MB limit' })
            continue
          }

          // Convert Blob to Base64
          const reader = new FileReader()
          const base64Promise = new Promise<string>((resolve, reject) => {
            reader.onload = () => {
              const result = reader.result as string
              // Remove the data URL prefix (e.g., "data:image/jpeg;base64,")
              const base64 = result.split(',')[1]
              resolve(base64)
            }
            reader.onerror = reject
            reader.readAsDataURL(blob)
          })
          
          const base64Content = await base64Promise

          await $fetch('/api/sync/upload-image', {
            method: 'POST',
            headers: getAuthHeader(),
            body: {
              recordId: item.recordId,
              fieldId: item.payload.fieldId,
              filename: item.payload.fileName,
              contentType: blob.type,
              file: base64Content
            }
          })
        } else {
          // Robust check for NaN in payload values
          const payload = { ...item.payload }
          for (const key in payload) {
            if (typeof payload[key] === 'number' && isNaN(payload[key])) {
              console.warn(`[DEBUG_LOG] NaN detected in field ${key} for record ${item.recordId}. Setting to 0.`)
              payload[key] = 0
            }
          }

          // Handle Record Update
          await $fetch('/api/sync/expenses', {
            method: 'POST',
            headers: getAuthHeader(),
            body: {
              recordId: item.recordId,
              fields: payload
            }
          })
        }

        // Success: Remove from queue
        await db.syncQueue.delete(item.id!)
        console.log(`[DEBUG_LOG] Sync success for ${item.recordId}`)
        
        // Update local record status if it's an order
        if (item.table === 'All driver expenses') {
          const order = await db.orders.get(item.recordId)
          if (order) {
            await db.orders.update(item.recordId, { status: 'synced' })
          }
        }
      } catch (e: any) {
        const errorMsg = e.data?.statusMessage || e.message || 'Unknown sync error'
        console.error(`Sync failed for item ${item.id}:`, errorMsg, e.data)
        const retries = (item.retries || 0) + 1
        
        if (e.statusCode === 404) {
           // Orphaned record
           await db.syncQueue.update(item.id!, { status: 'failed', error: 'Orphaned (404)' })
           if (item.table === 'All driver expenses') {
              await db.orders.update(item.recordId, { status: 'orphaned' })
           }
        } else if (retries >= 5) {
          // Permanent failure
          await db.syncQueue.update(item.id!, { status: 'failed', error: e.message, retries })
          if (item.table === 'All driver expenses') {
            await db.orders.update(item.recordId, { status: 'failed' })
          }
        } else {
          // Just update retry count, keep pending for next run
          await db.syncQueue.update(item.id!, { retries })
        }
      }
    }
  }

  const syncProfile = async () => {
    try {
      const data = await $fetch<{ profile: ProfileRow }>('/api/sync/profile', {
        headers: getAuthHeader()
      })
      if (data.profile) {
        await db.profile.put(data.profile)
      }
    } catch (e) {
      console.error('Failed to sync profile:', e)
    }
  }

  const syncTrucks = async () => {
    try {
      const data = await $fetch<{ trucks: TruckRow[] }>('/api/sync/trucks', {
        headers: getAuthHeader()
      })
      if (data.trucks && Array.isArray(data.trucks)) {
        await db.trucks.clear()
        await db.trucks.bulkPut(data.trucks)
        await log('info', `Synced ${data.trucks.length} trucks`)
      }
    } catch (e) {
      console.error('Failed to sync trucks:', e)
      await log('error', 'Failed to sync trucks')
    }
  }

  const syncOrders = async () => {
    try {
      const data = await $fetch<{ orders: OrderRow[] }>('/api/sync/orders', {
        headers: getAuthHeader()
      })
      if (data.orders && Array.isArray(data.orders)) {
        // Enrich orders with truckName from local trucks table (User Requirement)
        const trucks = await db.trucks.toArray()
        const truckMap = new Map(trucks.map(t => [t.id, t.name]))
        
        const enrichedOrders = data.orders.map(o => ({
          ...o,
          truckName: truckMap.get(o.truckId) || o.truckName || ''
        }))

        // Merge instead of clear to preserve offline changes that are not yet synced
        // await db.orders.clear()
        // We only clear if we want to ensure we don't have zombie records, but we have housekeeping for that.
        // The spec says: "The data stored by the driver while offline will take preference over changes made by the office staff online."
        
        for (const order of enrichedOrders) {
          const local = await db.orders.get(order.id)
          if (local && local.status !== 'synced' && local.status !== 'orphaned') {
            // Keep local version if it's pending/failed
            continue
          }
          await db.orders.put(order)
        }
        await log('info', `Synced ${enrichedOrders.length} orders`)
      }
    } catch (e) {
      console.error('Failed to sync orders:', e)
      await log('error', 'Failed to sync orders')
    }
  }

  const syncRefuelingLocations = async () => {
    try {
      const data = await $fetch<{ refuelingLocations: RefuelingLocationRow[], truckingHeroClients: TruckingHeroClientRow[] }>('/api/sync/refueling-locations', {
        headers: getAuthHeader()
      })
      if (data.refuelingLocations && Array.isArray(data.refuelingLocations)) {
        await db.refuelingLocations.clear()
        await db.refuelingLocations.bulkPut(data.refuelingLocations)
        await log('info', `Synced ${data.refuelingLocations.length} refueling locations`)
      }
      if (data.truckingHeroClients && Array.isArray(data.truckingHeroClients)) {
        await db.truckingHeroClients.clear()
        await db.truckingHeroClients.bulkPut(data.truckingHeroClients)
        await log('info', `Synced ${data.truckingHeroClients.length} trucking hero clients`)
      }
    } catch (e) {
      console.error('Failed to sync refueling locations:', e)
      await log('error', 'Failed to sync refueling locations')
    }
  }

  const housekeeping = async () => {
    try {
      const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000
      // An old order is one that has not been updated in the last 7 days 
      // AND where Liters pumped is not empty 
      // AND where it was successfully synced to the airtable base.
      const oldOrders = await db.orders
        .where('updatedAt').below(sevenDaysAgo)
        .and(order => !!order.litersPumped && order.status === 'synced')
        .toArray()

      if (oldOrders.length > 0) {
        const idsToDelete = oldOrders.map(o => o.id)
        await db.orders.bulkDelete(idsToDelete)
        await log('info', `Housekeeping: Deleted ${idsToDelete.length} old synced orders`)
      }
    } catch (e) {
      console.error('Housekeeping failed:', e)
      await log('error', 'Housekeeping failed')
    }
  }

  const syncLoads = async (force = false) => {
    if (appStore.isSyncing && !force) {
      console.log('[DEBUG_LOG] syncLoads already in progress, skipping.')
      return
    }
    appStore.setIsSyncing(true)
    
    try {
      console.log('[DEBUG_LOG] syncLoads started')
      // 0. Process Sync Queue before fetching fresh data
      await processSyncQueue()

      // Housekeeping
      await housekeeping()

      // 1. Always sync profile first to ensure we have client context
      await syncProfile()
      console.log('[DEBUG_LOG] Profile synced')

      // 2. Sync trucks (needed for selection)
      await syncTrucks()
      console.log('[DEBUG_LOG] Trucks synced')

      // 3. Sync orders
      await syncOrders()
      console.log('[DEBUG_LOG] Orders synced')

      // 4. Sync refueling locations
      await syncRefuelingLocations()
      console.log('[DEBUG_LOG] Refueling locations synced')

      // 5. Sync loads
      console.log('[DEBUG_LOG] Fetching loads...')
      const data = await $fetch<{ loads: LoadRow[] }>('/api/sync/loads', {
        headers: getAuthHeader()
      })
      
      if (data.loads && Array.isArray(data.loads)) {
        // Clear old loads and insert new ones
        await db.loads.clear()
        await db.loads.bulkPut(data.loads)
        
        const now = Date.now()
        
        // Persist lastSync to profile
        const profile = await db.profile.get('me')
        if (profile) {
          await db.profile.update('me', { lastSync: now })
        }
        
        await log('info', `Synced ${data.loads.length} loads`)
        console.log(`[DEBUG_LOG] Synced ${data.loads.length} loads`)
      }
    } catch (e) {
      console.error('Failed to sync loads:', e)
      await log('error', 'Failed to sync loads')
    } finally {
      appStore.setIsSyncing(false)
      console.log('[DEBUG_LOG] syncLoads finished')
    }
  }

  // Initial sync and background interval
  const startBackgroundSync = async () => {
    if (appStore.backgroundSyncStarted) {
      console.log('[DEBUG_LOG] Background sync already started, skipping initial call.')
      // Ensure syncLoads is not stuck if we think it started but it's not syncing
      if (!appStore.isSyncing) {
        console.log('[DEBUG_LOG] Sync not running, triggering opportunistic sync.')
        syncLoads()
      }
      return
    }

    console.log('[DEBUG_LOG] Starting background sync process.')
    appStore.setBackgroundSyncStarted(true)

    // Initial sync
    console.log('[DEBUG_LOG] Triggering initial syncLoads')
    await syncLoads()
    console.log('[DEBUG_LOG] Initial syncLoads completed')
    
    // Every 10 minutes as per Spec F2.2
    if (process.client) {
        setInterval(() => {
            console.log('[DEBUG_LOG] Scheduled background sync running...')
            syncLoads()
        }, 10 * 60 * 1000)
    }
  }

  return {
    isSyncing,
    syncLoads,
    processSyncQueue,
    startBackgroundSync
  }
}
