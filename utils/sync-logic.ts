import { db, log, type LoadRow, type ProfileRow, type TruckRow, type OrderRow, type RefuelingLocationRow, type TruckingHeroClientRow, type LocationRow, type ClientRow, type TruckExpenseRow, type UserRow } from './db'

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
  // Pick up pending items or failed items with fewer than 5 retries
  const queue = await db.syncQueue
    .filter(item => item.status === 'pending' || (item.status === 'failed' && item.retries < 5))
    .toArray()

  if (queue.length === 0) return

  await log('info', `Processing ${queue.length} items from syncQueue`)
  const headers = await getAuthHeader()
  
  for (const queueItem of queue) {
    let item = queueItem
    try {
      // Re-fetch item to get potential updates (e.g. new recordId from previous task)
      const latestItem = await db.syncQueue.get(queueItem.id!)
      if (!latestItem) continue
      item = latestItem
      if (item.payload._isImage) {
        if (!item.recordId || !item.recordId.startsWith('rec')) {
          await log('warn', `Skipping image upload for ${item.recordId} as it is not a valid Airtable ID yet.`)
          continue
        }

        const blob = item.payload.blob
        const contentType = blob.type || (item.payload.fileName.endsWith('.pdf') ? 'application/pdf' : 'image/jpeg')

        if (blob.size > 5 * 1024 * 1024) {
          await db.syncQueue.update(item.id!, { status: 'failed', error: 'Image exceeds 5MB limit' })
          await log('error', `Sync failed for item ${item.id}: Image exceeds 5MB limit`)
          continue
        }

        await log('debug', `Starting image upload: ${item.payload.fileName}`, { context: { size: blob.size, contentType } })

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
            contentType,
            file: base64Content
          }
        })
        await log('debug', `Successfully uploaded image: ${item.payload.fileName}`)
      } else {
        const payload = { ...item.payload }
        for (const key in payload) {
          if (typeof payload[key] === 'number' && isNaN(payload[key])) {
            payload[key] = 0
          }
        }

        const endpoint = item.table === 'loads' ? '/api/sync/loads' : '/api/sync/expenses'
        const response = await fetchFn<{ success: boolean, response: any }>(endpoint, {
          method: 'POST',
          headers,
          body: { recordId: item.action === 'create' ? undefined : item.recordId, fields: payload }
        })

        if (item.action === 'create' && response.success && response.response?.id) {
          const newAirtableId = response.response.id

          // Update the local record ID so we can find it later
          if (item.table === 'driverExpenses') {
            const localRecord = await db.driverExpenses.get(item.recordId)
            if (localRecord) {
              // We must delete and re-insert because ID is the primary key
              await db.driverExpenses.delete(item.recordId)
              await db.driverExpenses.put({ ...localRecord, id: newAirtableId })
              await log('debug', `Updated local driverExpense record ID from ${item.recordId} to ${newAirtableId}`)
            }
          }

          // Update subsequent 'upload-image' tasks in the queue with the newly assigned Airtable Record ID
          await db.syncQueue
            .where('recordId').equals(item.recordId)
            .and(q => q.payload._isImage === true)
            .modify({ recordId: newAirtableId })
          
          await log('debug', `Updated subsequent image uploads with new Airtable ID: ${newAirtableId}`)
          
          // Update current item recordId so the status update below works
          item.recordId = newAirtableId
        }
      }

      await db.syncQueue.delete(item.id!)
      if (item.table === 'All driver expenses' || item.table === 'orders') {
        const order = await db.orders.get(item.recordId)
        if (order) {
          await db.orders.update(item.recordId, { status: 'synced' })
        }
      } else if (item.table === 'driverExpenses') {
        await db.driverExpenses.update(item.recordId, { status: 'synced' })
      } else if (item.table === 'loads') {
        await db.loadEvents.where('loadId').equals(item.recordId).modify({ status: 'synced' })
      }
    } catch (e: any) {
      if (e.statusCode === 401 || e.statusCode === 403) {
        throw e
      }
      
      let errorMsg = e.message || 'Unknown sync error'
      let errorData = e.data
      
      // If e.data is a string, it might be the statusMessage
      if (typeof errorData === 'string') {
        errorMsg = errorData
      } else if (errorData && typeof errorData === 'object') {
        // If it is a Nuxt error object
        errorMsg = errorData.statusMessage || errorData.message || errorMsg
      }

      const retries = (item.retries || 0) + 1
      
      if (e.statusCode === 404) {
         await db.syncQueue.update(item.id!, { status: 'failed', error: 'Orphaned (404)' })
         await log('warn', `Sync failed for item ${item.id}: Orphaned (404). Item marked as failed.`, { sync: true })
         if (item.table === 'All driver expenses') {
            await db.orders.update(item.recordId, { status: 'orphaned' })
         } else if (item.table === 'loads') {
            await db.loadEvents.where('loadId').equals(item.recordId).modify({ status: 'orphaned' })
         }
      } else if (retries >= 5) {
        await db.syncQueue.update(item.id!, { status: 'failed', error: errorMsg, retries })
        await log('error', `Sync failed for item ${item.id} after 5 attempts: ${errorMsg}`, { sync: true, context: { error: errorMsg, data: errorData } })
        if (item.table === 'All driver expenses' || item.table === 'orders') {
          await db.orders.update(item.recordId, { status: 'failed' })
        } else if (item.table === 'driverExpenses') {
          await db.driverExpenses.update(item.recordId, { status: 'failed' })
        } else if (item.table === 'loads') {
          await db.loadEvents.where('loadId').equals(item.recordId).modify({ status: 'failed' })
        }
      } else {
        await db.syncQueue.update(item.id!, { retries })
        await log('warn', `Sync failed for item ${item.id}. Attempt ${retries}/5.`, { sync: true, context: { error: errorMsg, data: errorData } })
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

    // 0.1 Sync App Logs
    await syncAppLogs(fetchFn)

    // -1. Refresh token if needed
    // If this fails (e.g., 403), the error is caught after the sync queue has processed
    await checkAndRefreshToken(fetchFn)

    // 1. Profile
    const profileData = await fetchFn<{ profile: ProfileRow }>('/api/sync/profile', { headers })
    if (profileData.profile) {
      const current = await db.profile.get('me')
      await db.profile.put({ 
        ...profileData.profile, 
        authToken: current?.authToken,
        lastSync: current?.lastSync,
        themePreference: current?.themePreference
      })
    }

    // 2. Trucks
    const truckData = await fetchFn<{ trucks: TruckRow[] }>('/api/sync/trucks', { headers })
    if (truckData.trucks) {
      await db.trucks.clear()
      await db.trucks.bulkPut(truckData.trucks)
      await log('debug', `Synced ${truckData.trucks.length} trucks from remote.`)
    }

    // 2.1 Users
    const userData = await fetchFn<{ users: UserRow[] }>('/api/sync/users', { headers })
    if (userData.users) {
      await db.users.clear()
      await db.users.bulkPut(userData.users)
      await log('debug', `Synced ${userData.users.length} users from remote.`)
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
          supplierOrderDocFilename: order.supplierOrderDocFilename,
          // Merge remote URLs if available from API
          odometerPhotoUrls: order.odometerPhotoUrls || local?.odometerPhotoUrls,
          pumpPhotoUrls: order.pumpPhotoUrls || local?.pumpPhotoUrls,
          slipPhotoUrls: order.slipPhotoUrls || local?.slipPhotoUrls
        }

        // Download blob if needed
        if (enriched.supplierOrderDocUrl && !enriched.supplierOrderDocBlob && (typeof navigator !== 'undefined' ? navigator.onLine : true)) {
          try {
            const res = await fetch(enriched.supplierOrderDocUrl)
            if (res.ok) {
              enriched.supplierOrderDocBlob = await res.blob()
              await log('debug', `Downloaded Supplier order doc for order ${order.id}`)
            }
          } catch (err) {
            console.error('Failed to download supplier order document:', err)
          }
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
            await log('warn', `Reconciliation: Order ${localOrder.id} is 'busy' but missing from remote. Marked as 'orphaned'.`, { context: { order: localOrder } })
          } else {
            await db.orders.delete(localOrder.id)
            await log('info', `Reconciliation: Deleted pending order ${localOrder.id} as it is missing from remote response.`, { context: { orderId: localOrder.id } })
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
      await log('debug', `Synced ${locData.locations.length} locations from remote.`)
    }

    // 6. Clients
    const clientData = await fetchFn<{ clients: ClientRow[] }>('/api/sync/clients', { headers })
    if (clientData.clients) {
      await db.clients.clear()
      await db.clients.bulkPut(clientData.clients)
      await log('debug', `Synced ${clientData.clients.length} clients from remote.`)
    }

    // 7. Loads
    const loadData = await fetchFn<{ loads: any[] }>('/api/sync/loads', { headers })
    if (loadData.loads) {
      const trucks = await db.trucks.toArray()
      const truckMap = new Map(trucks.map(t => [t.id, t.name]))
      const users = await db.users.toArray()
      const userMap = new Map(users.map(u => [u.id, u.name]))
      const heroClients = await db.truckingHeroClients.toArray()
      const heroClientMap = new Map(heroClients.map(c => [c.id, c.name]))
      const clients = await db.clients.toArray()
      const clientMap = new Map(clients.map(c => [c.id, c.name]))
      const locations = await db.locations.toArray()
      const locationMap = new Map(locations.map(l => [l.id, l.name]))

      const remoteIds = new Set(loadData.loads.map(l => l.id))
      
      for (const l of loadData.loads) {
        // Warning for multiple attachments
        if (l.truckstopOrderDocuments && l.truckstopOrderDocuments.length > 1) {
          await log('warn', `Multiple attachments exist for the load order: ${l.referenceNumber}`)
        }

        const local = await db.loads.get(l.id)
        
        const enriched: LoadRow = {
          ...l,
          truckName: truckMap.get(l.truckId) || l.truckName || 'Unknown Truck',
          driverName: userMap.get(l.driverId || '') || l.driverName || '',
          driverTakingOverName: userMap.get(l.driverTakingOverId || '') || l.driverTakingOverName || '',
          initialDriverName: userMap.get(l.initialDriverId || '') || l.initialDriverName || '',
          truckingHeroClientName: heroClientMap.get(l.truckingHeroClientId || '') || l.truckingHeroClientId || '',
          loadClientName: clientMap.get(l.loadClientId || '') || l.loadClientName || '',
          pickupLocation1: locationMap.get(l.pickupLocation1 || '') || l.pickupLocation1 || '',
          dropOffLocation1: locationMap.get(l.dropOffLocation1 || '') || l.dropOffLocation1 || '',
          altScaleSampleLocation: locationMap.get(l.altScaleSampleLocation || '') || l.altScaleSampleLocation || '',
          pickupLocation2: locationMap.get(l.pickupLocation2 || '') || l.pickupLocation2 || '',
          pickupLocation3: locationMap.get(l.pickupLocation3 || '') || l.pickupLocation3 || '',
          dropOffLocation2: locationMap.get(l.dropOffLocation2 || '') || l.dropOffLocation2 || '',
          dropOffLocation3: locationMap.get(l.dropOffLocation3 || '') || l.dropOffLocation3 || '',
          dropOffLocation4: locationMap.get(l.dropOffLocation4 || '') || l.dropOffLocation4 || '',
          dropOffLocation5: locationMap.get(l.dropOffLocation5 || '') || l.dropOffLocation5 || '',
          truckstopOrderDocumentFilename: l.truckstopOrderDocumentFilename,
          // Preserve blob if URL hasn't changed
          truckstopOrderDocumentBlob: local?.truckstopOrderDocumentUrl === l.truckstopOrderDocumentUrl ? local?.truckstopOrderDocumentBlob : undefined
        }

        // Download blob if needed
        if (enriched.truckstopOrderDocumentUrl && !enriched.truckstopOrderDocumentBlob && (typeof navigator !== 'undefined' ? navigator.onLine : true)) {
          try {
            const res = await fetch(enriched.truckstopOrderDocumentUrl)
            if (res.ok) {
              enriched.truckstopOrderDocumentBlob = await res.blob()
              await log('debug', `Downloaded Truckstop order document for load ${l.referenceNumber}`)
            }
          } catch (err) {
            console.error('Failed to download load document:', err)
          }
        }
        
        // Remove the internal array before storing
        delete (enriched as any).truckstopOrderDocuments
        
        await db.loads.put(enriched)
      }

      // Reconciliation: remove loads not in remote anymore
      const localLoads = await db.loads.toArray()
      for (const localLoad of localLoads) {
        if (!remoteIds.has(localLoad.id)) {
          await db.loads.delete(localLoad.id)
          await log('info', `Reconciliation: Deleted load ${localLoad.referenceNumber} as it is missing from remote.`)
        }
      }

      await log('info', `Background sync: ${loadData.loads.length} loads synced`)
    }

    // 8. Truck Expenses (Lookup data) - Moved out of the block to ensure it always runs
    await syncTruckExpenses(fetchFn)

    await db.profile.update('me', { lastSync: Date.now() })
  } catch (e: any) {
    if (e.statusCode === 401 || e.statusCode === 403) {
      throw e
    }
    await log('error', `Background sync failed: ${e.message}`, { sync: true, context: { error: e.message, data: e.data } })
  }
}

export async function syncAppLogs(fetchFn: typeof fetch | any = $fetch) {
  try {
    const unsyncedLogs = await db.logs
      .where('sync').equals(1)
      .toArray()
    
    // Filter locally to double check synced status
    const pendingLogs = unsyncedLogs.filter(l => l.synced !== 1)

    if (pendingLogs.length === 0) return

    await log('info', `Syncing ${pendingLogs.length} logs to Airtable`)
    const headers = await getAuthHeader()
    if (!headers.Authorization) return

    // Batch in 20s (Airtable requested reduction)
    for (let i = 0; i < pendingLogs.length; i += 20) {
      const batch = pendingLogs.slice(i, i + 20)
      try {
        await fetchFn('/api/sync/logs', {
          method: 'POST',
          headers,
          body: { logs: batch }
        })
        
        const ids = batch.map(l => l.id!)
        await db.logs.where('id').anyOf(ids).modify({ synced: 1 })
      } catch (e: any) {
        // Log locally but don't re-throw to avoid blocking main sync
        const errorMsg = e.data?.statusMessage || e.message || 'Unknown syncAppLogs batch error'
        console.error('Failed to sync log batch:', e)
        await log('error', `Failed to sync log batch: ${errorMsg}`, { context: { error: errorMsg, data: e.data } })
        break 
      }
    }
  } catch (e: any) {
    console.error('syncAppLogs error:', e)
  }
}

export async function syncTruckExpenses(fetchFn: typeof fetch | any = $fetch) {
  try {
    const headers = await getAuthHeader()
    if (!headers.Authorization) return

    const data = await fetchFn<{ truckExpenses: TruckExpenseRow[] }>('/api/sync/truck-expenses', { headers })
    if (data.truckExpenses) {
      await db.truckExpenses.clear()
      await db.truckExpenses.bulkPut(data.truckExpenses)
      await log('debug', `Synced ${data.truckExpenses.length} truck expenses lookup data.`)
    }
  } catch (e: any) {
    await log('error', `syncTruckExpenses failed: ${e.message}`)
  }
}
