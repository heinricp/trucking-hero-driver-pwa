import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { mount, flushPromises } from '@vue/test-utils'
import { useAppStore } from '@/stores/app'
import {
  initPwaInstallListeners,
  resetPwaInstallBuffer,
  usePwaInstall,
  type BeforeInstallPromptEvent,
} from '@/composables/usePwaInstall'
import SettingsView from '@/views/SettingsView.vue'

vi.mock('vue-router', () => ({
  useRouter: () => ({
    push: vi.fn<() => void>(),
  }),
}))

vi.mock('@/composables/useSync', () => ({
  useSync: () => ({
    sync: vi.fn<() => Promise<void>>(),
  }),
}))

vi.mock('@/composables/useDarkMode', () => ({
  useDarkMode: () => ({
    isDark: { value: false },
    toggleDarkMode: vi.fn<() => void>(),
  }),
}))

vi.mock('@/services/authService', () => ({
  authService: {
    signOut: vi.fn<() => Promise<void>>(),
  },
}))

vi.mock('@/services/diagnosticsService', () => ({
  diagnosticsService: {
    exportDiagnostics: vi.fn<() => Promise<{ shared: boolean; downloaded: boolean }>>(),
  },
}))

function createMockBeforeInstallPromptEvent(outcome: 'accepted' | 'dismissed' = 'accepted') {
  const promptMock = vi.fn<() => Promise<void>>().mockResolvedValue(undefined)
  const event = new Event('beforeinstallprompt', { cancelable: true }) as BeforeInstallPromptEvent & {
    prompt: ReturnType<typeof vi.fn>
  }
  Object.defineProperty(event, 'platforms', { value: ['web'], configurable: true })
  Object.defineProperty(event, 'prompt', { value: promptMock, configurable: true })
  Object.defineProperty(event, 'userChoice', {
    value: Promise.resolve({ outcome, platform: 'web' }),
    configurable: true,
  })
  return { event, promptMock }
}

describe('PWA Install Lifecycle & Settings UI', () => {
  const originalMatchMedia = window.matchMedia
  const originalUserAgent = navigator.userAgent
  const originalPlatform = navigator.platform
  const originalMaxTouchPoints = navigator.maxTouchPoints

  function setMatchMedia(matches: boolean) {
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      configurable: true,
      value: vi.fn<(query: string) => MediaQueryList>().mockImplementation((query: string) => ({
        matches,
        media: query,
        onchange: null,
        addListener: vi.fn<() => void>(),
        removeListener: vi.fn<() => void>(),
        addEventListener: vi.fn<() => void>(),
        removeEventListener: vi.fn<() => void>(),
        dispatchEvent: vi.fn<() => boolean>(),
      })),
    })
  }

  function setUserAgent(ua: string, platform = 'Linux armv8l', maxTouchPoints = 0) {
    Object.defineProperty(navigator, 'userAgent', {
      value: ua,
      configurable: true,
    })
    Object.defineProperty(navigator, 'platform', {
      value: platform,
      configurable: true,
    })
    Object.defineProperty(navigator, 'maxTouchPoints', {
      value: maxTouchPoints,
      configurable: true,
    })
  }

  beforeEach(() => {
    setActivePinia(createPinia())
    resetPwaInstallBuffer()
    setMatchMedia(false)
    setUserAgent('Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/120.0.0.0 Mobile Safari/537.36')
    delete (window.navigator as Navigator & { standalone?: boolean }).standalone
  })

  afterEach(() => {
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      configurable: true,
      value: originalMatchMedia,
    })
    Object.defineProperty(navigator, 'userAgent', {
      value: originalUserAgent,
      configurable: true,
    })
    Object.defineProperty(navigator, 'platform', {
      value: originalPlatform,
      configurable: true,
    })
    Object.defineProperty(navigator, 'maxTouchPoints', {
      value: originalMaxTouchPoints,
      configurable: true,
    })
  })

  it('captures beforeinstallprompt, calls preventDefault, stores prompt, and transitions to prompt state', () => {
    const appStore = useAppStore()
    initPwaInstallListeners(appStore)
    const { installState, canPromptInstall } = usePwaInstall()

    expect(installState.value).toBe('manual')
    expect(canPromptInstall.value).toBe(false)

    const { event } = createMockBeforeInstallPromptEvent('accepted')
    window.dispatchEvent(event)

    expect(event.defaultPrevented).toBe(true)
    expect(appStore.deferredInstallPrompt).toBe(event)
    expect(installState.value).toBe('prompt')
    expect(canPromptInstall.value).toBe(true)
  })

  it('buffers early beforeinstallprompt fired before initPwaInstallListeners is called', () => {
    const { event } = createMockBeforeInstallPromptEvent('accepted')
    window.dispatchEvent(event)

    const appStore = useAppStore()
    initPwaInstallListeners(appStore)

    expect(event.defaultPrevented).toBe(true)
    expect(appStore.deferredInstallPrompt).toBe(event)
  })

  it('invokes prompt() on triggerInstall(), clears prompt when accepted, and retains when dismissed', async () => {
    const appStore = useAppStore()
    initPwaInstallListeners(appStore)
    const { triggerInstall } = usePwaInstall()

    // Dismissed case retains deferredInstallPrompt
    const dismissed = createMockBeforeInstallPromptEvent('dismissed')
    window.dispatchEvent(dismissed.event)

    const dismissedOutcome = await triggerInstall()
    expect(dismissed.promptMock).toHaveBeenCalledTimes(1)
    expect(dismissedOutcome).toBe('dismissed')
    expect(appStore.deferredInstallPrompt).toBe(dismissed.event)

    // Accepted case clears deferredInstallPrompt
    const accepted = createMockBeforeInstallPromptEvent('accepted')
    window.dispatchEvent(accepted.event)

    const acceptedOutcome = await triggerInstall()
    expect(accepted.promptMock).toHaveBeenCalledTimes(1)
    expect(acceptedOutcome).toBe('accepted')
    expect(appStore.deferredInstallPrompt).toBeNull()
  })

  it('clears deferredInstallPrompt and marks installed when appinstalled event fires', () => {
    const appStore = useAppStore()
    initPwaInstallListeners(appStore)
    const { installState, isInstalled } = usePwaInstall()

    const { event } = createMockBeforeInstallPromptEvent('accepted')
    window.dispatchEvent(event)
    expect(installState.value).toBe('prompt')

    window.dispatchEvent(new Event('appinstalled'))

    expect(appStore.deferredInstallPrompt).toBeNull()
    expect(appStore.isInstalled).toBe(true)
    expect(isInstalled.value).toBe(true)
    expect(installState.value).toBe('installed')
  })

  it('reports installed state when display-mode: standalone media query matches', () => {
    setMatchMedia(true)
    const appStore = useAppStore()
    initPwaInstallListeners(appStore)
    const { installState, isInstalled } = usePwaInstall()

    expect(isInstalled.value).toBe(true)
    expect(installState.value).toBe('installed')
  })

  it('reports ios state and renders Add to Home Screen instructions in SettingsView on iOS Safari', async () => {
    setUserAgent(
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
      'iPhone',
      5,
    )
    const appStore = useAppStore()
    initPwaInstallListeners(appStore)

    const wrapper = mount(SettingsView, {
      global: {
        stubs: {
          BrandLogo: true,
        },
      },
    })
    await flushPromises()

    const row = wrapper.get('[data-testid="pwa-install-row"]')
    expect(row.text()).toContain('Install App')
    expect(row.text()).toContain('Share → Add to Home Screen')
    expect(row.find('.btn-install').exists()).toBe(false)
  })

  it('renders native Install button in SettingsView when prompt is available and triggers install on click', async () => {
    const appStore = useAppStore()
    initPwaInstallListeners(appStore)
    const { event, promptMock } = createMockBeforeInstallPromptEvent('accepted')
    window.dispatchEvent(event)

    const wrapper = mount(SettingsView, {
      global: {
        stubs: {
          BrandLogo: true,
        },
      },
    })
    await flushPromises()

    const btn = wrapper.get('.btn-install')
    expect(btn.text()).toContain('Install')

    await btn.trigger('click')
    await flushPromises()

    expect(promptMock).toHaveBeenCalledTimes(1)
    expect(appStore.deferredInstallPrompt).toBeNull()
  })

  it('renders App Installed badge in SettingsView when running standalone', async () => {
    setMatchMedia(true)
    const appStore = useAppStore()
    initPwaInstallListeners(appStore)

    const wrapper = mount(SettingsView, {
      global: {
        stubs: {
          BrandLogo: true,
        },
      },
    })
    await flushPromises()

    const row = wrapper.get('[data-testid="pwa-install-row"]')
    expect(row.text()).toContain('App Installed')
    expect(row.find('.install-status-badge').text()).toContain('Installed')
  })
})
