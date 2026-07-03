/** @vitest-environment happy-dom */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { ref, computed, nextTick } from 'vue'
import Index from '../../pages/index.vue'

// Mock useRouter/navigateTo
const mockNavigateTo = vi.fn()
vi.stubGlobal('navigateTo', mockNavigateTo)
vi.stubGlobal('useRouter', () => ({
  push: vi.fn()
}))

// Mock @vueuse/rxjs
const mockProfile = ref({ id: 'me', airtableId: 'drv1' })
const mockLoads = ref([])
vi.mock('@vueuse/rxjs', () => ({
  useObservable: (obs, options) => {
    // Determine if it's profile or loads based on the caller if possible, 
    // but here we can just use a trick or check the obs
    if (obs && obs._isProfile) return mockProfile
    return mockLoads
  }
}))

// Mock dexie liveQuery
vi.mock('dexie', () => ({
  default: {
    liveQuery: (fn) => {
      const obs = { subscribe: vi.fn() }
      if (fn.toString().includes('profile')) {
        (obs as any)._isProfile = true
      }
      return obs
    }
  }
}))

// Mock dependencies
vi.mock('~/composables/useDb', () => ({
  useDb: () => ({
    loads: {
      toArray: vi.fn().mockResolvedValue([]),
      get: vi.fn(),
      add: vi.fn(),
      update: vi.fn(),
      clear: vi.fn()
    },
    profile: {
      get: vi.fn().mockResolvedValue({ id: 'me', airtableId: 'drv1' }),
      clear: vi.fn()
    }
  })
}))

vi.mock('~/composables/useSync', () => ({
  useSync: () => ({
    isSyncing: ref(false),
    syncLoads: vi.fn()
  })
}))

const mockUseLoadStatus = {
  nextStatus: ref('Waiting at Pickup 1'),
  needsQueueUpdate: ref(false),
  isSummaryTransition: ref(false),
  needsConfirmation: ref(false),
  summaryPage: ref(null),
  updateStatus: vi.fn(),
  updateQueueNumber: vi.fn(),
  currentStatus: ref('En route to Pickup 1')
}

vi.mock('~/composables/useLoadStatus', () => ({
  useLoadStatus: () => mockUseLoadStatus
}))

vi.mock('~/stores/app', () => ({
  useAppStore: () => ({
    showToast: vi.fn()
  })
}))

describe('Index.vue Button Text', () => {
  it('should show position when queue position is set', async () => {
    mockUseLoadStatus.needsQueueUpdate.value = true
    mockUseLoadStatus.currentStatus.value = 'Waiting at Pickup 1'
    
    // Set mock data
    mockLoads.value = [{
      id: '1',
      driverId: 'drv1',
      numberInQueuePickup: '5',
      multipleLoadsDriverUpdate: 'Waiting at Pickup 1'
    }]
    
    const wrapper = mount(Index, {
      global: {
        stubs: {
          BrandLogo: true,
          QueueUpdateModal: true,
          ConfirmationModal: true
        }
      }
    })
    
    await nextTick()
    
    const button = wrapper.find('.status-update-btn')
    expect(button.text()).toContain('Update Number in Queue from position 5')
  })

  it('should NOT show position when queue position is empty', async () => {
    mockUseLoadStatus.needsQueueUpdate.value = true
    mockUseLoadStatus.currentStatus.value = 'Waiting at Pickup 1'
    
    // Set mock data
    mockLoads.value = [{
      id: '1',
      driverId: 'drv1',
      numberInQueuePickup: '', // Empty
      multipleLoadsDriverUpdate: 'Waiting at Pickup 1'
    }]
    
    const wrapper = mount(Index, {
      global: {
        stubs: {
          BrandLogo: true,
          QueueUpdateModal: true,
          ConfirmationModal: true
        }
      }
    })
    
    await nextTick()
    
    const button = wrapper.find('.status-update-btn')
    expect(button.text()).toBe('🚀Update Number in Queue from position')
  })
})
