import { db, log, type LoadRow, type ProfileRow, type TruckRow, type OrderRow, type RefuelingLocationRow, type TruckingHeroClientRow, type LocationRow, type ClientRow } from './db'

export async function getAuthHeader() {
  const profile = await db.profile.get('me')
  if (profile && profile.authToken) {
    return { Authorization: `Bearer ${profile.authToken}` }
  }
  return {}
}

export async function processSyncQueue(fetchFn: typeof fetch | any = $fetch) {
  const queue = await db.syncQueue.where('status').equals('pending').toArray()
  if (queue.length === 0) return

  console.log(`[SYNC_LOG] Processing ${queue.length} items from syncQueue`)
  const headers = await getAuthHeader()
  
  for (const item of queue) {
    try {
      if (item.payload._isImage) {
        const blob = item.payload.blob
        if (blob.size > 5 * 1024 * 1024) {
          await db.syncQueue.update(item.id!, { status: 'failed', error: 'Image exceeds 5MB limit' })
          continue
        }

        const base64Content = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader()
          reader.onload = () => resolve((reader.result as string).split(',')[1])
          reader.onerror = reject
          reader.readAsDataURL(blob)
        })

        await fetchFn('/api/sync/upload-image', {
          method: 'POST',
          headers,
          body: {
            recordId: item.recordId,
            fieldId: item.payload.fieldId,
            filename: item.payload.fileName,
            contentType: blob.type,
            file: base64Content
          }
        })
      } else {
        const payload = { ...item.payload }
        for (const key in payload) {
          if (typeof payload[key] === 'number' && isNaN(payload[key])) {
            payload[key] = 0
          }
        }

        await fetchFn('/api/sync/expenses', {
          method: 'POST',
          headers,
          body: { recordId: item.recordId, fields: payload }
        })
      }

      await db.syncQueue.delete(item.id!)
      if (item.table === 'All driver expenses') {
        const order = await db.orders.get(item.recordId)
        if (order) {
          await db.orders.update(item.recordId, { status: 'synced' })
        }
      }
    } catch (e: any) {
      if (e.statusCode === 401 || e.statusCode === 403) {
        throw e
      }
      const errorMsg = e.data?.statusMessage || e.message || 'Unknown sync error'
      console.error(`Sync failed for item ${item.id}:`, errorMsg)
      const retries = (item.retries || 0) + 1
      
      if (e.statusCode === 404) {
         await db.syncQueue.update(item.id!, { status: 'failed', error: 'Orphaned (404)' })
         if (item.table === 'All driver expenses') {
            await db.orders.update(item.recordId, { status: 'orphaned' })
         }
      } else if (retries >= 5) {
        await db.syncQueue.update(item.id!, { status: 'failed', error: e.message, retries })
        if (item.table === 'All driver expenses') {
          await db.orders.update(item.recordId, { status: 'failed' })
        }
      } else {
        await db.syncQueue.update(item.id!, { retries })
      }
    }
  }
}

export async function syncLoads(fetchFn: typeof fetch | any = $fetch) {
  try {
    const headers = await getAuthHeader()
    if (!headers.Authorization) {
        console.warn('[SYNC_LOG] No auth token found, skipping sync.')
        return
    }

    // 0. Process Sync Queue
    await processSyncQueue(fetchFn)

    // 1. Profile
    const profileData = await fetchFn<{ profile: ProfileRow }>('/api/sync/profile', { headers })
    if (profileData.profile) {
      await db.profile.put({ ...profileData.profile, authToken: (await db.profile.get('me'))?.authToken })
    }

    // 2. Trucks
    const truckData = await fetchFn<{ trucks: TruckRow[] }>('/api/sync/trucks', { headers })
    if (truckData.trucks) {
      await db.trucks.clear()
      await db.trucks.bulkPut(truckData.trucks)
    }

    // 3. Orders
    const orderData = await fetchFn<{ orders: OrderRow[] }>('/api/sync/orders', { headers })
    if (orderData.orders) {
      const trucks = await db.trucks.toArray()
      const truckMap = new Map(trucks.map(t => [t.id, t.name]))
      for (const order of orderData.orders) {
        const enriched = { ...order, truckName: truckMap.get(order.truckId) || order.truckName || '' }
        const local = await db.orders.get(order.id)
        if (local && (local.status === 'completed' || local.status === 'failed')) continue
        await db.orders.put(enriched)
      }
    }

    // 4. Refueling Locations & Clients
    const refData = await fetchFn<{ refuelingLocations: RefuelingLocationRow[], truckingHeroClients: TruckingHeroClientRow[] }>('/api/sync/refueling-locations', { headers })
    if (refData.refuelingLocations) {
      await db.refuelingLocations.clear()
      await db.refuelingLocations.bulkPut(refData.refuelingLocations)
    }
    if (refData.truckingHeroClients) {
      await db.truckingHeroClients.clear()
      await db.truckingHeroClients.bulkPut(refData.truckingHeroClients)
    }

    // 5. Locations
    const locData = await fetchFn<{ locations: LocationRow[] }>('/api/sync/locations', { headers })
    if (locData.locations) {
      await db.locations.clear()
      await db.locations.bulkPut(locData.locations)
    }

    // 6. Clients
    const clientData = await fetchFn<{ clients: ClientRow[] }>('/api/sync/clients', { headers })
    if (clientData.clients) {
      await db.clients.clear()
      await db.clients.bulkPut(clientData.clients)
    }

    // 7. Loads
    const loadData = await fetchFn<{ loads: LoadRow[] }>('/api/sync/loads', { headers })
    if (loadData.loads) {
      const trucks = await db.trucks.toArray()
      const truckMap = new Map(trucks.map(t => [t.id, t.name]))
      const heroClients = await db.truckingHeroClients.toArray()
      const heroClientMap = new Map(heroClients.map(c => [c.id, c.name]))
      const clients = await db.clients.toArray()
      const clientMap = new Map(clients.map(c => [c.id, c.name]))
      const locations = await db.locations.toArray()
      const locationMap = new Map(locations.map(l => [l.id, l.name]))

      const enrichedLoads = loadData.loads.map(l => ({
        ...l,
        truckName: truckMap.get(l.truckId) || l.truckName || 'Unknown Truck',
        truckingHeroClientName: heroClientMap.get(l.truckingHeroClientId || '') || l.truckingHeroClientId || '',
        loadClientName: clientMap.get(l.loadClientId || '') || l.loadClientName || '',
        pickupLocation1: locationMap.get(l.pickupLocation1 || '') || l.pickupLocation1 || '',
        dropOffLocation1: locationMap.get(l.dropOffLocation1 || '') || l.dropOffLocation1 || ''
      }))

      await db.loads.clear()
      await db.loads.bulkPut(enrichedLoads)
      await db.profile.update('me', { lastSync: Date.now() })
      await log('info', `Background sync: ${enrichedLoads.length} loads synced`)
    }
  } catch (e: any) {
    if (e.statusCode === 401 || e.statusCode === 403) {
      throw e
    }
    console.error('[SYNC_LOG] Background sync failed:', e)
  }
}
