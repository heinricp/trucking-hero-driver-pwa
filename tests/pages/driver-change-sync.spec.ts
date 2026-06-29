/** @vitest-environment happy-dom */
import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest'
import { mount } from '@vue/test-utils'
import SyncStatus from '../../pages/driver-change/driver-change-sync.vue'
import { nextTick } from 'vue'

// Mock useRouter
const mockPush = vi.fn()
vi.stubGlobal('useRouter', () => ({
  push: mockPush
}))

// Mock useSync
const mockProcessSyncQueue = vi.fn()
const mockSyncLoads = vi.fn()
vi.mock('~/composables/useSync', () => ({
  useSync: () => ({
    processSyncQueue: mockProcessSyncQueue,
    syncLoads: mockSyncLoads
  })
}))

// Mock components
vi.mock('~/components/BrandLogo.vue', () => ({
  default: { template: '<div>Logo</div>' }
}))

describe('Sync Status Page', () => {
  beforeEach(() => {
    mockPush.mockClear()
    mockProcessSyncQueue.mockClear()
    mockSyncLoads.mockClear()
    vi.stubGlobal('navigator', { onLine: true })
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('should show offline message if starting offline', async () => {
    vi.stubGlobal('navigator', { onLine: false })
    const wrapper = mount(SyncStatus, {
      global: {
        stubs: {
          BrandLogo: true
        }
      }
    })
    await nextTick()
    
    expect(wrapper.text()).toContain('You are currently offline')
    expect(wrapper.find('.action-btn').exists()).toBe(true)
    expect(mockProcessSyncQueue).not.toHaveBeenCalled()
  })

  it('should progress through phases and redirect to home', async () => {
    // We need to resolve the promises manually or use vi.advanceTimersByTime
    let resolveQueue: any
    mockProcessSyncQueue.mockReturnValue(new Promise(resolve => { resolveQueue = resolve }))
    
    let resolveSync: any
    mockSyncLoads.mockReturnValue(new Promise(resolve => { resolveSync = resolve }))

    const wrapper = mount(SyncStatus, {
      global: {
        stubs: {
          BrandLogo: true
        }
      }
    })
    await nextTick()
    await Promise.resolve()
    await nextTick()
    
    expect(wrapper.text()).toContain('Hang tight while your driver change is confirmed')
    expect(mockProcessSyncQueue).toHaveBeenCalled()

    // Complete Phase 1
    resolveQueue()
    await nextTick()
    await Promise.resolve()
    await nextTick()

    expect(wrapper.text()).toContain('Nearly there, just finalizing the change')
    
    // Advance timer for Phase 2 delay (3000ms)
    vi.advanceTimersByTime(3000)
    await nextTick()
    await Promise.resolve()
    await nextTick()

    expect(mockSyncLoads).toHaveBeenCalledWith(true)

    // Complete Phase 2
    resolveSync()
    await nextTick()
    await Promise.resolve()
    await nextTick()

    expect(wrapper.text()).toContain('All set! Redirecting you home')

    // Advance timer for final redirect (1500ms)
    vi.advanceTimersByTime(1500)
    await nextTick()
    await Promise.resolve()
    await nextTick()

    expect(mockPush).toHaveBeenCalledWith('/')
  })
})
