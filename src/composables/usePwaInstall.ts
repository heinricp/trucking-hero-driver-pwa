import { computed } from 'vue'
import { useAppStore } from '@/stores/app'

export interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[]
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>
  prompt(): Promise<void>
}

export type PwaInstallState = 'installed' | 'prompt' | 'ios' | 'manual'

let activeAppStore: ReturnType<typeof useAppStore> | null = null
let bufferedPrompt: BeforeInstallPromptEvent | null = null
let listenersInitialized = false

export function isStandaloneMode(): boolean {
  if (typeof window === 'undefined') {
    return false
  }
  const mediaStandalone =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(display-mode: standalone)').matches
  const navigatorStandalone = Boolean(
    (window.navigator as Navigator & { standalone?: boolean }).standalone,
  )
  return mediaStandalone || navigatorStandalone
}

export function isIosDevice(): boolean {
  if (typeof navigator === 'undefined') {
    return false
  }
  const ua = navigator.userAgent || ''
  const isClassicIos = /iPad|iPhone|iPod/i.test(ua)
  const isIpadOs = navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1
  return isClassicIos || isIpadOs
}

function handleBeforeInstallPrompt(event: Event) {
  event.preventDefault()
  const promptEvent = event as BeforeInstallPromptEvent
  bufferedPrompt = promptEvent
  activeAppStore?.setDeferredInstallPrompt(promptEvent)
}

function handleAppInstalled() {
  bufferedPrompt = null
  activeAppStore?.setDeferredInstallPrompt(null)
  activeAppStore?.setIsInstalled(true)
}

function ensureWindowListeners() {
  if (typeof window === 'undefined' || listenersInitialized) {
    return
  }
  window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt)
  window.addEventListener('appinstalled', handleAppInstalled)
  listenersInitialized = true
}

// Register early at module load so events fired before app mount are buffered
ensureWindowListeners()

export function initPwaInstallListeners(appStore: ReturnType<typeof useAppStore>): void {
  ensureWindowListeners()
  activeAppStore = appStore

  const standalone = isStandaloneMode()
  appStore.setIsInstalled(standalone)

  if (standalone) {
    bufferedPrompt = null
    appStore.setDeferredInstallPrompt(null)
  } else if (bufferedPrompt) {
    appStore.setDeferredInstallPrompt(bufferedPrompt)
  }
}

export function resetPwaInstallBuffer(): void {
  bufferedPrompt = null
}

export function usePwaInstall() {
  const appStore = useAppStore()

  const isInstalled = computed(() => appStore.isInstalled || isStandaloneMode())
  const canPromptInstall = computed(
    () => !isInstalled.value && Boolean(appStore.deferredInstallPrompt),
  )

  const installState = computed<PwaInstallState>(() => {
    if (isInstalled.value) {
      return 'installed'
    }
    if (appStore.deferredInstallPrompt) {
      return 'prompt'
    }
    if (isIosDevice()) {
      return 'ios'
    }
    return 'manual'
  })

  async function triggerInstall(): Promise<'accepted' | 'dismissed' | 'unavailable'> {
    const promptEvent = appStore.deferredInstallPrompt
    if (!promptEvent || typeof promptEvent.prompt !== 'function') {
      return 'unavailable'
    }

    await promptEvent.prompt()
    const choice = await promptEvent.userChoice
    if (choice.outcome === 'accepted') {
      bufferedPrompt = null
      appStore.setDeferredInstallPrompt(null)
    }
    return choice.outcome
  }

  return {
    installState,
    canPromptInstall,
    isInstalled,
    triggerInstall,
  }
}
