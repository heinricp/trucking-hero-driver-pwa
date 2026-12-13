import { ref } from 'vue'
import { authService } from '@/services/authService'
import { syncService } from '@/services/syncService'
import { useAppStore } from '@/stores/app'

export function useBootstrap() {
  const isReady = ref(false)
  const isBootstrapping = ref(false)
  const error = ref<string | null>(null)
  const appStore = useAppStore()

  async function bootstrap(): Promise<boolean> {
    isBootstrapping.value = true
    error.value = null

    try {
      const profile = await authService.getCurrentProfile()
      if (!profile) {
        error.value = 'Not authenticated'
        return false
      }

      const syncResult = await syncService.runFullSync('startup')
      if (syncResult.success) {
        appStore.lastSyncAt = new Date().toLocaleTimeString()
      }

      isReady.value = true
      return true
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err)
      error.value = msg
      return false
    } finally {
      isBootstrapping.value = false
    }
  }

  return {
    isReady,
    isBootstrapping,
    error,
    bootstrap,
  }
}
