/** @vitest-environment happy-dom */
import 'fake-indexeddb/auto'
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import Index from '../../pages/index.vue'
import { db } from '../../utils/db'
import { nextTick } from 'vue'

// Mock useRouter/navigateTo
const mockNavigateTo = vi.fn()
vi.stubGlobal('navigateTo', mockNavigateTo)
vi.stubGlobal('useRouter', () => ({
  push: vi.fn()
}))

// Mock composables
vi.mock('~/composables/useSync', () => ({
  useSync: () => ({
    startBackgroundSync: vi.fn(),
    isSyncing: { value: false },
    syncLoads: vi.fn()
  })
}))

vi.mock('~/stores/app', () => ({
  useAppStore: () => ({
    showToast: vi.fn(),
    toast: { show: false, message: '', type: 'info' }
  })
}))

// Mock components
vi.mock('~/components/BrandLogo.vue', () => ({
  default: { template: '<div>Logo</div>' }
}))

describe('Index.vue', () => {
  beforeEach(async () => {
    await db.loads.clear()
    await db.profile.clear()
    await db.profile.add({
      id: 'me',
      airtableId: 'driver-1',
      name: 'Test Driver',
      email: 'test@test.com',
      truckingHeroClientId: 'client-1'
    })
    mockNavigateTo.mockClear()
  })

  it('should disable "Add a Note" and "View Load Details" when no current load', async () => {
    const wrapper = mount(Index, {
      global: {
        stubs: {
          BrandLogo: { template: '<div>Logo</div>' },
          QueueUpdateModal: true,
          ConfirmationModal: true
        }
      }
    })
    
    // Wait for Dexie and reactivity
    await new Promise(resolve => setTimeout(resolve, 200))
    await nextTick()

    const buttons = wrapper.findAll('.action-btn')
    const addNoteBtn = buttons.find(b => b.text().includes('Add a Note'))
    const viewDetailsBtn = buttons.find(b => b.text().includes('View Load Details'))

    expect(addNoteBtn?.attributes('disabled')).toBeDefined()
    expect(viewDetailsBtn?.attributes('disabled')).toBeDefined()
  })

  it('should enable buttons when current load exists', async () => {
    const mockLoad = {
      id: 'load-1',
      referenceNumber: 12345,
      truckName: 'Test Truck',
      updatedAt: Date.now()
    }
    await db.loads.add(mockLoad as any)

    const wrapper = mount(Index, {
      global: {
        stubs: {
          BrandLogo: { template: '<div>Logo</div>' },
          QueueUpdateModal: true,
          ConfirmationModal: true
        }
      }
    })
    
    await new Promise(resolve => setTimeout(resolve, 200))
    await nextTick()

    const buttons = wrapper.findAll('.action-btn')
    const addNoteBtn = buttons.find(b => b.text().includes('Add a Note'))
    const viewDetailsBtn = buttons.find(b => b.text().includes('View Load Details'))

    expect(addNoteBtn?.attributes('disabled')).toBeUndefined()
    expect(viewDetailsBtn?.attributes('disabled')).toBeUndefined()
  })

  it('should navigate to add-note when button is clicked', async () => {
    const mockLoad = { id: 'load-1', updatedAt: Date.now() }
    await db.loads.add(mockLoad as any)

    const wrapper = mount(Index, {
      global: {
        stubs: {
          BrandLogo: { template: '<div>Logo</div>' },
          QueueUpdateModal: true,
          ConfirmationModal: true
        }
      }
    })
    
    await new Promise(resolve => setTimeout(resolve, 200))
    await nextTick()

    const addNoteBtn = wrapper.findAll('.action-btn').find(b => b.text().includes('Add a Note'))
    await addNoteBtn?.trigger('click')

    expect(mockNavigateTo).toHaveBeenCalledWith('/add-note')
  })
})
