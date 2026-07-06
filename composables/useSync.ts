import { db, log } from '~/utils/db'
import { syncLoads as sharedSyncLoads, processSyncQueue as sharedProcessSyncQueue } from '~/utils/sync-logic'
import { useAppStore } from '~/stores/app'

export function useSync() {
  const appStore = useAppStore()
  const { isSyncing } = storeToRefs(appStore)
  const router = useRouter()
  
  const handleAuthError = async (e: any) => {
    if ((e.statusCode === 401 || e.statusCode === 403) && process.client && navigator.onLine) {
        await log('error', `Session error (${e.statusCode}). Suspending sync.`)
        
        if (appStore.isSyncSuspended) return true

        if (e.statusCode === 403) {
            appStore.showToast('Your account is inactive. Please contact your administrator.', 'error')
        } else {
            appStore.showToast('Your session has expired. Please re-authenticate to sync your data.', 'warning')
        }
        
        appStore.setIsSyncSuspended(true)
        appStore.setIsSyncing(false)
        
        setTimeout(() => {
          router.push('/session-expired')
        }, 500)
        
        return true
    }
    return false
  }

  const processSyncQueue = async () => {
    if (appStore.isSyncing) return
    appStore.setIsSyncing(true)
    try {
      await sharedProcessSyncQueue($fetch)
    } catch (e: any) {
      await handleAuthError(e)
    } finally {
      appStore.resetSyncStatus()
    }
  }

  const housekeeping = async () => {
    try {
      // 1. Clean up old orders
      const fifteenDaysAgo = Date.now() - 15 * 24 * 60 * 60 * 1000
      const oldRecords = await db.orders
        .where('updatedAt').below(fifteenDaysAgo)
        .and(order => order.status === 'synced' || order.status === 'orphaned')
        .toArray()

      if (oldRecords.length > 0) {
        const idsToDelete = oldRecords.map(o => o.id)
        await db.orders.bulkDelete(idsToDelete)
        await log('info', `Housekeeping: Deleted ${idsToDelete.length} old synced/orphaned orders`)
      }

      // 1b. Clean up old driver expenses
      const oldExpenses = await db.driverExpenses
        .where('updatedAt').below(fifteenDaysAgo)
        .and(exp => exp.status === 'synced' || exp.status === 'orphaned')
        .toArray()

      if (oldExpenses.length > 0) {
        const idsToDelete = oldExpenses.map(e => e.id)
        await db.driverExpenses.bulkDelete(idsToDelete)
        await log('info', `Housekeeping: Deleted ${idsToDelete.length} old synced/orphaned expenses`)
      }

      // 1c. Clean up old load events
      const oldEvents = await db.loadEvents
        .where('updatedAt').below(fifteenDaysAgo)
        .and(ev => ev.status === 'synced' || ev.status === 'orphaned')
        .toArray()

      if (oldEvents.length > 0) {
        const idsToDelete = oldEvents.map(ev => ev.id!)
        await db.loadEvents.bulkDelete(idsToDelete)
        await log('info', `Housekeeping: Deleted ${idsToDelete.length} old synced/orphaned load events`)
      }

      // 2. Clean up old logs (Keep only last 100, but preserve unsynced ones)
      const logCount = await db.logs.count()
      if (logCount > 100) {
        const excessCount = logCount - 100
        const oldLogs = await db.logs
          .orderBy('id')
          .limit(excessCount)
          .filter(l => l.sync !== 1 || l.synced === 1)
          .primaryKeys()
        
        if (oldLogs.length > 0) {
          await db.logs.bulkDelete(oldLogs)
          await log('info', `Housekeeping: Deleted ${oldLogs.length} old log messages (Kept last 100 and any unsynced)`)
        }
      }
    } catch (e: any) {
      await log('error', `Housekeeping failed: ${e.message}`)
    }
  }

  const syncLoads = async (force = false) => {
    if (appStore.isSyncSuspended && !force) {
      await log('warn', 'Sync is suspended. Aborting syncLoads.')
      return
    }
    if (appStore.isSyncing && !force) return
    if (process.client && !navigator.onLine) return
    
    appStore.setIsSyncing(true)
    
    try {
      await housekeeping()
      await sharedSyncLoads($fetch)
    } catch (e: any) {
      if (await handleAuthError(e)) {
        return
      }
    } finally {
      if (!appStore.isSyncSuspended) {
        appStore.resetSyncStatus()
      }
    }
  }

  const checkAndTriggerSync = async () => {
    if (appStore.isSyncSuspended) return
    if (appStore.isSyncing) return
    if (process.client && !navigator.onLine) return

    const profile = await db.profile.get('me')
    const now = Date.now()
    const tenMinutes = 10 * 60 * 1000

    if (!profile || !profile.lastSync || (now - profile.lastSync > tenMinutes)) {
      await log('info', 'Opportunistic sync triggered (navigation/visibility).')
      await syncLoads()
    }
  }

  const addToSyncQueue = async (table: string, recordId: string, action: 'create' | 'update' | 'delete', payload: any) => {
    // Separate fields from blobs
    const fields: any = {}
    const blobs: { fieldId: string, fileName: string, blob: Blob }[] = []

    for (const [key, value] of Object.entries(payload)) {
      if (value && typeof value === 'object' && 'blob' in value && 'filename' in value) {
        // Mapping field names to IDs for images
        let fieldId = ''
        if (key.trim() === 'Load Doc') fieldId = 'fldy0IMgwUSrKkA8b'
        else if (key.trim() === 'Offload Doc') fieldId = 'fldzGQSK3OgSYM6Br'
        else if (key.trim() === 'POD Doc') fieldId = 'fldGIuJ7j4XQvCrTP'
        
        if (fieldId) {
          blobs.push({ 
            fieldId, 
            fileName: (value as any).filename, 
            blob: (value as any).blob 
          })
        }
      } else {
        fields[key] = value
      }
    }

    // 1. Add blobs to queue as separate image tasks FIRST
    for (const b of blobs) {
      await db.syncQueue.add({
        table,
        recordId,
        action: 'update',
        payload: {
          _isImage: true,
          fieldId: b.fieldId,
          fileName: b.fileName,
          blob: b.blob
        },
        status: 'pending',
        retries: 0,
        ts: Date.now()
      })
    }

    // 2. Add fields update to queue SECOND
    if (Object.keys(fields).length > 0) {
      await db.syncQueue.add({
        table,
        recordId,
        action,
        payload: fields,
        status: 'pending',
        retries: 0,
        ts: Date.now()
      })
    }

    // 3. Trigger sync if online
    if (process.client && navigator.onLine) {
      processSyncQueue()
    }
  }

  const startBackgroundSync = async () => {
    if (appStore.isSyncSuspended) {
      await log('warn', 'Sync is suspended. Aborting background sync start.')
      return
    }
    if (appStore.backgroundSyncStarted) {
      if (!appStore.isSyncing) {
        await log('info', 'Background sync process already started. Triggering manual sync.')
        await syncLoads()
      }
      return
    }

    appStore.setBackgroundSyncStarted(true)
    
    // Set up timers and listeners FIRST
    if (process.client) {
        const intervalMinutes = 10
        
        // Log the timer setup BEFORE setInterval to ensure it's recorded
        const nextSyncTime = new Date(Date.now() + intervalMinutes * 60 * 1000).toLocaleTimeString()
        await log('debug', `Periodic sync timer started. Next sync scheduled for approx. ${nextSyncTime}.`)
        console.log(`[DEBUG_LOG] Periodic sync timer started. Next sync scheduled for approx. ${nextSyncTime}.`)

        setInterval(async () => {
            const nextSyncTime = new Date(Date.now() + intervalMinutes * 60 * 1000).toLocaleTimeString()
            await log('debug', `Starting periodic ${intervalMinutes}-minute sync. Next sync scheduled for approx. ${nextSyncTime}.`)
            console.log(`[DEBUG_LOG] Starting periodic ${intervalMinutes}-minute sync. Next sync scheduled for approx. ${nextSyncTime}.`)
            await syncLoads()
        }, intervalMinutes * 60 * 1000)

        document.addEventListener('visibilitychange', async () => {
            if (document.visibilityState === 'visible') {
                await checkAndTriggerSync()
            }
        })

        // Service worker registration - wrapped to prevent blocking the rest of the function
        const registerPeriodicSync = async () => {
            if ('serviceWorker' in navigator && 'periodicSync' in (navigator as any)) {
                try {
                    await log('debug', 'Attempting Periodic Sync registration...')
                    console.log('[DEBUG_LOG] Attempting Periodic Sync registration...')
                    const registration = await navigator.serviceWorker.ready;
                    // @ts-ignore
                    const tags = await registration.periodicSync.getTags();
                    if (!tags.includes('sync-loads')) {
                        // @ts-ignore
                        await registration.periodicSync.register('sync-loads', {
                            minInterval: 10 * 60 * 1000,
                        });
                        await log('info', 'Periodic Background Sync successfully registered for Service Worker.')
                    } else {
                        await log('debug', 'Periodic Background Sync already registered.')
                    }
                } catch (e: any) {
                    await log('warn', `Periodic Sync registration failed: ${e.message}`)
                    console.warn('[DEBUG_LOG] Periodic Sync registration failed:', e.message)
                }
            }
        }
        registerPeriodicSync()
    }

    // Now, run the initial sync
    await log('debug', 'Running initial sync on startup.')
    console.log('[DEBUG_LOG] Running initial sync on startup.')
    await syncLoads()
  }

  return {
    isSyncing,
    syncLoads,
    processSyncQueue,
    startBackgroundSync,
    checkAndTriggerSync,
    addToSyncQueue
  }
}
