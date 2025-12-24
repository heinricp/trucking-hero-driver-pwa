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

        await db.orders.clear()
        await db.orders.bulkPut(enrichedOrders)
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

  const syncLoads = async (force = false) => {
    if (appStore.isSyncing && !force) {
      console.log('[DEBUG_LOG] syncLoads already in progress, skipping.')
      return
    }
    appStore.setIsSyncing(true)
    
    try {
      console.log('[DEBUG_LOG] syncLoads started')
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
    startBackgroundSync
  }
}
