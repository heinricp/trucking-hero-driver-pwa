import { db, log, type LoadRow, type ProfileRow, type TruckRow, type OrderRow, type RefuelingLocationRow, type TruckingHeroClientRow, type LocationRow, type ClientRow } from './db'

export async function getAuthHeader() {
  const profile = await db.profile.get('me')
  if (profile && profile.authToken) {
    return { Authorization: `Bearer ${profile.authToken}` }
  }
  return {}
}

export async function checkAndRefreshToken(fetchFn: typeof fetch | any = $fetch) {
  if (typeof window === 'undefined' || !navigator.onLine) return

  const tokenTs = localStorage.getItem('hero_token_ts')
  if (!tokenTs) return

  const ageInMs = Date.now() - parseInt(tokenTs)
  const eightyDaysInMs = 80 * 24 * 60 * 60 * 1000

  if (ageInMs > eightyDaysInMs) {
    await log('info', 'Token is older than 80 days. Proactively refreshing token.')
    try {
      const data = await fetchFn<{ token: string, timestamp: number }>('/api/auth/refresh', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${localStorage.getItem('hero_token')}`
        }
      })

      if (data.token) {
        localStorage.setItem('hero_token', data.token)
        localStorage.setItem('hero_token_ts', String(data.timestamp))
        
        const profile = await db.profile.get('me')
        if (profile) {
          profile.authToken = data.token
          await db.profile.put(profile)
        }
        
        await log('info', 'Proactive token refresh successful')
      }
    } catch (e: any) {
      await log('error', `Proactive token refresh failed: ${e.message}`)
      throw e // Re-throw to be caught by the calling sync function
    }
  }
}

export async function processSyncQueue(fetchFn: typeof fetch | any = $fetch) {
  const queue = await db.syncQueue.where('status').equals('pending').toArray()
  if (queue.length === 0) return

  await log('info', `Processing ${queue.length} items from syncQueue`)
  const headers = await getAuthHeader()
  
  for (const item of queue) {
    try {
      if (item.payload._isImage) {
        const blob = item.payload.blob
        if (blob.size > 5 * 1024 * 1024) {
          await db.syncQueue.update(item.id!, { status: 'failed', error: 'Image exceeds 5MB limit' })
          await log('error', `Sync failed for item ${item.id}: Image exceeds 5MB limit`)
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
      await log('error', `Sync failed for item ${item.id}: ${errorMsg}`)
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
        await log('warn', 'No auth token found, skipping sync.')
        return
    }

    // 0. Process Sync Queue (Final Sync)
    // This uses the current (still valid) token
    await processSyncQueue(fetchFn)

    // -1. Refresh token if needed
    // If this fails (e.g., 403), the error is caught after the sync queue has processed
    await checkAndRefreshToken(fetchFn)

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
      
      const remoteOrderIds = new Set(orderData.orders.map(o => o.id))

      for (const order of orderData.orders) {
        if (order.deleted) {
          await db.orders.delete(order.id)
          continue
        }

        const local = await db.orders.get(order.id)
        if (local && (local.status === 'completed' || local.status === 'failed')) continue

        const enriched: OrderRow = {
          ...order,
          truckName: truckMap.get(order.truckId) || order.truckName || '',
          // Preserve local fields if 'busy'
          status: local?.status === 'busy' ? 'busy' : order.status,
          odometer: local?.status === 'busy' ? local.odometer : order.odometer,
          litersPumped: local?.status === 'busy' ? local.litersPumped : order.litersPumped,
          amountRand: local?.status === 'busy' ? local.amountRand : order.amountRand,
          // Preserve local blobs
          odometerPhotoBlob: local?.odometerPhotoBlob,
          pumpPhoto1Blob: local?.pumpPhoto1Blob,
          pumpPhoto2Blob: local?.pumpPhoto2Blob,
          slipPhotoBlob: local?.slipPhotoBlob,
          supplierOrderDocBlob: local?.supplierOrderDocBlob,
          // Merge remote URLs if available from API
          odometerPhotoUrls: order.odometerPhotoUrls || local?.odometerPhotoUrls,
          pumpPhotoUrls: order.pumpPhotoUrls || local?.pumpPhotoUrls,
          slipPhotoUrls: order.slipPhotoUrls || local?.slipPhotoUrls
        }
        await db.orders.put(enriched)
      }

      // Reconciliation: Remove local 'pending' orders that are missing from remote response
      // For 'busy' orders, mark as 'orphaned' instead of deleting to preserve local progress
      const localOpenOrders = await db.orders
        .where('status')
        .anyOf(['pending', 'busy'])
        .toArray()

      for (const localOrder of localOpenOrders) {
        if (!remoteOrderIds.has(localOrder.id)) {
          if (localOrder.status === 'busy') {
            await db.orders.update(localOrder.id, { status: 'orphaned' })
            await log('warn', `Reconciliation: Order ${localOrder.id} is 'busy' but missing from remote. Marked as 'orphaned'.`)
          } else {
            await db.orders.delete(localOrder.id)
            await log('info', `Reconciliation: Deleted pending order ${localOrder.id} as it is missing from remote response.`)
          }
        }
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
    await log('error', `Background sync failed: ${e.message}`)
  }
}
