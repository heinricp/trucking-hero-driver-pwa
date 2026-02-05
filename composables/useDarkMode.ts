import { useColorMode } from '@vueuse/core'
import { useDb } from './useDb'
import { watch, computed } from 'vue'

export function useDarkMode() {
  const mode = useColorMode({
    emitAuto: true,
  })

  const isDark = computed(() => mode.value === 'dark')

  // Sync mode to Dexie when it changes
  watch(mode, async (newMode) => {
    if (process.client) {
      const db = useDb()
      const profile = await db.profile.get('me')
      if (profile && profile.themePreference !== newMode) {
        await db.profile.update('me', { themePreference: newMode as any })
      }
    }
  })

  // Function to load preference from Dexie
  const loadPreference = async () => {
    if (process.client) {
      const db = useDb()
      const profile = await db.profile.get('me')
      if (profile?.themePreference) {
        mode.value = profile.themePreference
      }
    }
  }

  return {
    mode,
    isDark,
    loadPreference
  }
}
