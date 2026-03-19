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
    try {
      await sharedProcessSyncQueue($fetch)
    } catch (e: any) {
      await handleAuthError(e)
    }
  }

  const housekeeping = async () => {
    try {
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
        await log('info', `Periodic sync timer started. Next sync scheduled for approx. ${nextSyncTime}.`)
        console.log(`[DEBUG_LOG] Periodic sync timer started. Next sync scheduled for approx. ${nextSyncTime}.`)

        setInterval(async () => {
            await log('info', `Starting periodic ${intervalMinutes}-minute sync.`)
            await syncLoads()
        }, intervalMinutes * 60 * 1000)

        document.addEventListener('visibilitychange', async () => {
            if (document.visibilityState === 'visible') {
                const profile = await db.profile.get('me')
                const now = Date.now()
                if (profile && (!profile.lastSync || (now - profile.lastSync > 10 * 60 * 1000))) {
                    await log('info', 'App became visible. Triggering opportunistic sync.')
                    await syncLoads()
                }
            }
        })

        // Service worker registration - wrapped to prevent blocking the rest of the function
        const registerPeriodicSync = async () => {
            if ('serviceWorker' in navigator && 'periodicSync' in (navigator as any)) {
                try {
                    console.log('[DEBUG_LOG] Attempting Periodic Sync registration...')
                    const registration = await navigator.serviceWorker.ready;
                    // @ts-ignore
                    const tags = await registration.periodicSync.getTags();
                    if (!tags.includes('sync-loads')) {
                        // @ts-ignore
                        await registration.periodicSync.register('sync-loads', {
                            minInterval: 10 * 60 * 1000,
                        });
                        await log('info', 'Periodic Background Sync registered for Service Worker.')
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
    await log('info', 'Running initial sync on startup.')
    console.log('[DEBUG_LOG] Running initial sync on startup.')
    await syncLoads()
  }

  return {
    isSyncing,
    syncLoads,
    processSyncQueue,
    startBackgroundSync
  }
}
