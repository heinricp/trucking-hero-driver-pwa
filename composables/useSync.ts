import { useDb, type LoadRow, type ProfileRow, type TruckRow, log } from '~/composables/useDb'

export function useSync() {
  const db = useDb()
  const isSyncing = ref(false)
  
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

  const syncLoads = async () => {
    if (isSyncing.value) return
    isSyncing.value = true
    
    try {
      // 1. Always sync profile first to ensure we have client context
      await syncProfile()

      // 2. Sync trucks (needed for selection)
      await syncTrucks()

      // 3. Sync loads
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
    syncLoads,
    startBackgroundSync
  }
}
