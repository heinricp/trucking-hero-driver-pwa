import { db, log } from '~/utils/db'
import { syncLoads as sharedSyncLoads, processSyncQueue as sharedProcessSyncQueue } from '~/utils/sync-logic'
import { useAppStore } from '~/stores/app'

export function useSync() {
  const appStore = useAppStore()
  const { isSyncing } = storeToRefs(appStore)
  const router = useRouter()
  
  const handleAuthError = async (e: any) => {
    if ((e.statusCode === 401 || e.statusCode === 403) && process.client && navigator.onLine) {
        console.error(`[DEBUG_LOG] Session error (${e.statusCode}). Suspending sync.`)
        
        // Ensure we don't start multiple redirections if called multiple times
        if (appStore.isSyncSuspended) return true

        if (e.statusCode === 403) {
            appStore.showToast('Your account is inactive. Please contact your administrator.', 'error')
        } else {
            appStore.showToast('Your session has expired. Please re-authenticate to sync your data.', 'warning')
        }
        
        appStore.setIsSyncSuspended(true)
        // Reset syncing state but KEEP isSyncSuspended as true
        appStore.setIsSyncing(false)
        
        // Wait a bit for the toast to be visible before redirecting
        setTimeout(() => {
          router.push('/session-expired')
        }, 500)
        
        return true
    }
    return false
  }

  const checkAndRefreshToken = async () => {
    if (!process.client || !navigator.onLine) return

    const tokenTs = localStorage.getItem('hero_token_ts')
    if (!tokenTs) return

    const ageInMs = Date.now() - parseInt(tokenTs)
    const eightyDaysInMs = 80 * 24 * 60 * 60 * 1000

    if (ageInMs > eightyDaysInMs) {
      console.log('[DEBUG_LOG] Token is older than 80 days. Proactively refreshing token.')
      try {
        const data = await $fetch<{ token: string, timestamp: number }>('/api/auth/refresh', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${localStorage.getItem('hero_token')}`
          }
        })

        if (data.token) {
          localStorage.setItem('hero_token', data.token)
          localStorage.setItem('hero_token_ts', String(data.timestamp))
          
          // Update Dexie profile for SW access
          const profile = await db.profile.get('me')
          if (profile) {
            profile.authToken = data.token
            await db.profile.put(profile)
          }
          
          console.log('[DEBUG_LOG] Proactive token refresh successful')
        }
      } catch (e: any) {
        console.error('[DEBUG_LOG] Proactive token refresh failed:', e)
        
        if (e.statusCode === 403) {
          console.warn('[DEBUG_LOG] Account inactive during refresh. Attempting final sync of pending data.')
          // Use current (still valid) token to sync what we can
          try {
            await sharedProcessSyncQueue($fetch)
          } catch (syncError) {
            console.error('[DEBUG_LOG] Final sync failed:', syncError)
          }
        }
        
        // Throw the error so syncLoads can catch it and handle it as a terminal event
        throw e
      }
    }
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
    } catch (e) {
      console.error('Housekeeping failed:', e)
    }
  }

  const syncLoads = async (force = false) => {
    if (appStore.isSyncSuspended && !force) {
      console.log('[DEBUG_LOG] Sync is suspended. Aborting syncLoads.')
      return
    }
    if (appStore.isSyncing && !force) return
    if (process.client && !navigator.onLine) return
    
    appStore.resetSyncStatus()
    appStore.setIsSyncing(true)
    
    try {
      await checkAndRefreshToken()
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
      console.log('[DEBUG_LOG] Sync is suspended. Aborting background sync start.')
      return
    }
    if (appStore.backgroundSyncStarted) {
      if (!appStore.isSyncing) syncLoads()
      return
    }

    appStore.resetSyncStatus()
    appStore.setBackgroundSyncStarted(true)
    await syncLoads()
    
    if (process.client) {
        // Regular interval while active
        setInterval(() => syncLoads(), 10 * 60 * 1000)

        // Visibility change
        document.addEventListener('visibilitychange', async () => {
            if (document.visibilityState === 'visible') {
                const profile = await db.profile.get('me')
                const now = Date.now()
                if (profile && (!profile.lastSync || (now - profile.lastSync > 10 * 60 * 1000))) {
                    syncLoads()
                }
            }
        })

        // Periodic Background Sync registration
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
                    console.log('[DEBUG_LOG] Periodic Background Sync registered')
                }
            } catch (e) {
                console.warn('[DEBUG_LOG] Periodic Sync registration failed:', e)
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
