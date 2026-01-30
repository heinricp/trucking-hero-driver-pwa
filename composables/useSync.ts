import { useDb, type LoadRow, type ProfileRow, type TruckRow, type OrderRow, type RefuelingLocationRow, type TruckingHeroClientRow, type LocationRow, type ClientRow, log } from '~/composables/useDb'
import { useAppStore } from '~/stores/app'

export function useSync() {
  const db = useDb()
  const appStore = useAppStore()
  const { isSyncing } = storeToRefs(appStore)
  const router = useRouter()
  
  const getAuthHeader = () => {
    if (process.client) {
        const token = localStorage.getItem('hero_token')
        return token ? { Authorization: `Bearer ${token}` } : {}
    }
    return {}
  }

  const handleAuthError = async (e: any) => {
    if (e.statusCode === 401 && process.client && navigator.onLine) {
        console.error('[DEBUG_LOG] Session expired or invalid. Clearing session.')
        appStore.showToast('Your session has expired. Please log in again.', 'warning')
        localStorage.removeItem('hero_token')
        localStorage.removeItem('hero_token_ts')
        appStore.resetSyncStatus()
        appStore.setBackgroundSyncStarted(false)
        await db.profile.clear()
        router.push('/login')
        return true
    }
    return false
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
        if (await handleAuthError(e)) return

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
      if (await handleAuthError(e)) return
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
      if (await handleAuthError(e)) return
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
          truckName: truckMap.get(o.truckId) || o.truckName || '',
          lastEditedBy: o.lastEditedBy || ''
        }))

        // Merge instead of clear to preserve offline changes that are not yet synced
        for (const order of enrichedOrders) {
          // Skip records marked as deleted if any made it through (extra safety)
          if ((order as any).deleted) {
            continue
          }
          const local = await db.orders.get(order.id)
          // Protect user-entered data that hasn't synced yet (completed/failed)
          if (local && (local.status === 'completed' || local.status === 'failed')) {
            continue
          }
          // The user confirmed that the local blob can always be overwritten with the latest document stored online.
          // This ensures that any updates to the document by the office are reflected locally.
          await db.orders.put(order)
        }

        // F3.3: Aggressive Pre-fetch of Supplier order documents
        const openOrders = enrichedOrders.filter(o => 
          (o.litersPumped === undefined || o.litersPumped === null || (typeof o.litersPumped === 'string' && o.litersPumped === '') || o.litersPumped < 0) && 
          o.supplierOrderDocUrl
        )
        if (openOrders.length > 0) {
          console.log(`[DEBUG_LOG] Pre-fetching ${openOrders.length} documents...`)
          appStore.setSyncStatusText('Downloading documents...')
          let downloaded = 0
          for (const order of openOrders) {
            try {
              const localOrder = await db.orders.get(order.id)
              if (localOrder && localOrder.supplierOrderDocBlob) {
                // Already downloaded
                downloaded++
                continue
              }

              const blob = await $fetch<Blob>(order.supplierOrderDocUrl!, {
                responseType: 'blob'
              })
              await db.orders.update(order.id, { supplierOrderDocBlob: blob })
              downloaded++
              appStore.setSyncProgress(Math.round((downloaded / openOrders.length) * 100))
            } catch (err) {
              if (await handleAuthError(err)) return
              console.error(`Failed to download doc for order ${order.id}:`, err)
            }
          }
          appStore.setSyncProgress(0)
          appStore.setSyncStatusText('')
        }

        await log('info', `Synced ${enrichedOrders.length} orders`)
      }
    } catch (e) {
      if (await handleAuthError(e)) return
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
      if (await handleAuthError(e)) return
      console.error('Failed to sync refueling locations:', e)
      await log('error', 'Failed to sync refueling locations')
    }
  }

  const syncLocations = async () => {
    try {
      const data = await $fetch<{ locations: LocationRow[] }>('/api/sync/locations', {
        headers: getAuthHeader()
      })
      if (data.locations && Array.isArray(data.locations)) {
        await db.locations.clear()
        await db.locations.bulkPut(data.locations)
        await log('info', `Synced ${data.locations.length} locations`)
      }
    } catch (e) {
      if (await handleAuthError(e)) return
      console.error('Failed to sync locations:', e)
      await log('error', 'Failed to sync locations')
    }
  }

  const syncClients = async () => {
    try {
      const data = await $fetch<{ clients: ClientRow[] }>('/api/sync/clients', {
        headers: getAuthHeader()
      })
      if (data.clients && Array.isArray(data.clients)) {
        await db.clients.clear()
        await db.clients.bulkPut(data.clients)
        await log('info', `Synced ${data.clients.length} clients`)
      }
    } catch (e) {
      if (await handleAuthError(e)) return
      console.error('Failed to sync clients:', e)
      await log('error', 'Failed to sync clients')
    }
  }

  const housekeeping = async () => {
    try {
      const fifteenDaysAgo = Date.now() - 15 * 24 * 60 * 60 * 1000
      
      // Successful and Orphaned records can be deleted from local storage 
      // after 15 days from the last status update (updatedAt).
      const oldRecords = await db.orders
        .where('updatedAt').below(fifteenDaysAgo)
        .and(order => order.status === 'synced' || order.status === 'orphaned')
        .toArray()

      if (oldRecords.length > 0) {
        const idsToDelete = oldRecords.map(o => o.id)
        await db.orders.bulkDelete(idsToDelete)
        await log('info', `Housekeeping: Deleted ${idsToDelete.length} old synced/orphaned orders`)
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

    // Check if we are online
    if (process.client && !navigator.onLine) {
      console.log('[DEBUG_LOG] Offline, skipping syncLoads')
      return
    }
    
    // Safety check: if we're here, we're starting a fresh sync.
    // Reset status just in case it was partially set
    appStore.resetSyncStatus()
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

      // 5. Sync locations (for loads)
      await syncLocations()
      console.log('[DEBUG_LOG] Locations synced')

      // 6. Sync clients (for loads)
      await syncClients()
      console.log('[DEBUG_LOG] Clients synced')

      // 7. Sync loads
      console.log('[DEBUG_LOG] Fetching loads...')
      const data = await $fetch<{ loads: LoadRow[] }>('/api/sync/loads', {
        headers: getAuthHeader()
      })
      
      if (data.loads && Array.isArray(data.loads)) {
        // Enrich loads with truck, client and location names from local db
        const trucks = await db.trucks.toArray()
        const truckMap = new Map(trucks.map(t => [t.id, t.name]))
        
        const truckingHeroClients = await db.truckingHeroClients.toArray()
        const truckingHeroClientMap = new Map(truckingHeroClients.map(c => [c.id, c.name]))

        const clients = await db.clients.toArray()
        const clientMap = new Map(clients.map(c => [c.id, c.name]))

        const locations = await db.locations.toArray()
        const locationMap = new Map(locations.map(l => [l.id, l.name]))
        
        const enrichedLoads = data.loads.map(l => ({
          ...l,
          truckName: truckMap.get(l.truckId) || l.truckName || 'Unknown Truck',
          truckingHeroClientName: truckingHeroClientMap.get(l.truckingHeroClientId || '') || l.truckingHeroClientId || '',
          loadClientName: clientMap.get(l.loadClientId || '') || l.loadClientName || l.loadClientId || '', 
          pickupLocation1: locationMap.get(l.pickupLocation1 || '') || l.pickupLocation1 || '',
          dropOffLocation1: locationMap.get(l.dropOffLocation1 || '') || l.dropOffLocation1 || ''
        }))

        // Clear old loads and insert new ones
        await db.loads.clear()
        await db.loads.bulkPut(enrichedLoads)
        
        const now = Date.now()
        
        // Persist lastSync to profile
        const profile = await db.profile.get('me')
        if (profile) {
          await db.profile.update('me', { lastSync: now })
        }
        
        await log('info', `Synced ${enrichedLoads.length} loads`)
        console.log(`[DEBUG_LOG] Synced ${enrichedLoads.length} loads`)
      }
    } catch (e) {
      if (await handleAuthError(e)) {
        appStore.resetSyncStatus()
        return
      }
      console.error('Failed to sync loads:', e)
      await log('error', 'Failed to sync loads')
    } finally {
      appStore.resetSyncStatus()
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

    // Reset status on start to be safe
    appStore.resetSyncStatus()

    console.log('[DEBUG_LOG] Starting background sync process.')
    appStore.setBackgroundSyncStarted(true)

    // Initial sync
    console.log('[DEBUG_LOG] Triggering initial syncLoads')
    await syncLoads()
    console.log('[DEBUG_LOG] Initial syncLoads completed')
    
    // Every 10 minutes as per Spec F2.2
    if (process.client) {
        // 1. Regular interval while the app is active
        setInterval(() => {
            console.log('[DEBUG_LOG] Scheduled background sync running...')
            syncLoads()
        }, 10 * 60 * 1000)

        // 2. Visibility change: Trigger sync when the user returns to the app
        // This is essential for mobile because the OS often pauses JavaScript 
        // when the screen is locked or the app is in the background.
        document.addEventListener('visibilitychange', async () => {
            if (document.visibilityState === 'visible') {
                console.log('[DEBUG_LOG] App became visible, checking if sync is needed...')
                const profile = await db.profile.get('me')
                const now = Date.now()
                const tenMinutes = 10 * 60 * 1000
                
                // Only sync if it's been more than 10 minutes since the last successful sync
                if (profile && (!profile.lastSync || (now - profile.lastSync > tenMinutes))) {
                    console.log('[DEBUG_LOG] More than 10 minutes since last sync, triggering opportunistic sync.')
                    syncLoads()
                }
            }
        })

        // 3. Periodic Background Sync (Experimental/Android)
        // This attempts to register a background task that the OS can run even when the app is closed.
        // Note: Requires the app to be "installed" as a PWA and supported by the browser (Chrome on Android).
        if ('serviceWorker' in navigator && 'periodicSync' in (navigator as any)) {
            try {
                const registration = await navigator.serviceWorker.ready;
                // @ts-ignore
                const tags = await registration.periodicSync.getTags();
                if (!tags.includes('sync-loads')) {
                    // @ts-ignore
                    await registration.periodicSync.register('sync-loads', {
                        minInterval: 10 * 60 * 1000,
                    });
                    console.log('[DEBUG_LOG] Periodic Background Sync registered for "sync-loads"')
                }
            } catch (e) {
                // This often fails if engagement is low or not installed, which is expected
                console.warn('[DEBUG_LOG] Periodic Background Sync registration failed:', e)
            }
        }
    }
  }

  return {
    isSyncing,
    syncLoads,
    processSyncQueue,
    startBackgroundSync
  }
}
