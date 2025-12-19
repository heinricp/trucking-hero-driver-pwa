import { useDb, type LoadRow } from '~/composables/useDb'

export function useSync() {
  const db = useDb()
  const isSyncing = ref(false)
  const lastSync = ref<number | null>(null)

  const syncLoads = async () => {
    if (isSyncing.value) return
    isSyncing.value = true
    
    try {
      // In a real app, this would use $fetch with auth headers
      const data = await $fetch<{ loads: LoadRow[] }>('/api/sync/loads')
      
      if (data.loads && Array.isArray(data.loads)) {
        // Clear old loads and insert new ones
        await db.loads.clear()
        await db.loads.bulkPut(data.loads)
        
        const now = Date.now()
        lastSync.value = now
        
        // Persist lastSync to profile
        const profile = await db.profile.get('me')
        if (profile) {
          await db.profile.update('me', { lastSync: now })
        }
        
        await log('info', `Synced ${data.loads.length} loads`)
      }
    } catch (e) {
      console.error('Failed to sync loads:', e)
      await log('error', 'Failed to sync loads')
    } finally {
      isSyncing.value = false
    }
  }

  // Initial sync and background interval
  const startBackgroundSync = () => {
    // Initial sync
    syncLoads()
    
    // Every 10 minutes as per Spec F2.2
    if (process.client) {
        setInterval(() => {
            syncLoads()
        }, 10 * 60 * 1000)
    }
  }

  return {
    isSyncing,
    lastSync,
    syncLoads,
    startBackgroundSync
  }
}
