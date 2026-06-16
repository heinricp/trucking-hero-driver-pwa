/** @vitest-environment happy-dom */
import 'fake-indexeddb/auto'
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import AddNote from '../../pages/add-note.vue'
import { db } from '../../utils/db'
import { nextTick } from 'vue'

// Mock useRouter
const mockPush = vi.fn()
vi.mock('vue-router', () => ({
  useRouter: () => ({
    push: mockPush
  })
}))

// Mock sync-logic
vi.mock('../../utils/sync-logic', () => ({
  syncLoads: vi.fn(() => Promise.resolve())
}))

// Mock useAppStore
const mockShowToast = vi.fn()
vi.mock('../../stores/app', () => ({
  useAppStore: () => ({
    showToast: mockShowToast,
    toast: { show: false, message: '', type: 'info' }
  })
}))

// Mock BrandLogo component
vi.mock('~/components/BrandLogo.vue', () => ({
  default: { template: '<div>Logo</div>' }
}))

describe('AddNote.vue', () => {
  beforeEach(async () => {
    await db.loads.clear()
    await db.syncQueue.clear()
    mockPush.mockClear()
    mockShowToast.mockClear()
  })

  it('should disable submit button when note is empty', async () => {
    const mockLoad = {
      id: 'load-1',
      referenceNumber: 12345,
      updatedAt: Date.now()
    }
    await db.loads.add(mockLoad as any)

    const wrapper = mount(AddNote, {
      global: {
        stubs: {
          BrandLogo: { template: '<div>Logo</div>' }
        }
      }
    })
    
    await new Promise(resolve => setTimeout(resolve, 200))
    await nextTick()

    const submitBtn = wrapper.find('.btn-submit')
    expect(submitBtn.attributes('disabled')).toBeDefined()
  })

  it('should update character count as user types', async () => {
    const mockLoad = { id: 'load-1' }
    await db.loads.add(mockLoad as any)

    const wrapper = mount(AddNote, {
      global: {
        stubs: {
          BrandLogo: { template: '<div>Logo</div>' }
        }
      }
    })
    
    await new Promise(resolve => setTimeout(resolve, 200))
    await nextTick()

    const textarea = wrapper.find('textarea')
    await textarea.setValue('Hello manager')
    
    expect(wrapper.find('.character-count').text()).toContain('13 / 1000')
    
    const submitBtn = wrapper.find('.btn-submit')
    expect(submitBtn.attributes('disabled')).toBeUndefined()
  })

  it('should clear note when clear button is clicked', async () => {
    const mockLoad = { id: 'load-1' }
    await db.loads.add(mockLoad as any)

    const wrapper = mount(AddNote, {
      global: {
        stubs: {
          BrandLogo: { template: '<div>Logo</div>' }
        }
      }
    })
    
    await new Promise(resolve => setTimeout(resolve, 200))
    await nextTick()

    const textarea = wrapper.find('textarea')
    await textarea.setValue('Some note')
    
    await wrapper.find('.btn-clear').trigger('click')
    
    expect(textarea.element.value).toBe('')
    expect(wrapper.find('.character-count').text()).toContain('0 / 1000')
  })

  it('should save to Dexie and syncQueue on submit', async () => {
    const mockLoad = {
      id: 'load-sync-test',
      referenceNumber: 999
    }
    await db.loads.add(mockLoad as any)

    const wrapper = mount(AddNote, {
      global: {
        stubs: {
          BrandLogo: { template: '<div>Logo</div>' }
        }
      }
    })
    
    await new Promise(resolve => setTimeout(resolve, 200))
    await nextTick()

    const testNote = 'This is a test note for manager'
    await wrapper.find('textarea').setValue(testNote)
    await wrapper.find('.btn-submit').trigger('click')

    // 1. Verify Dexie update
    const updatedLoad = await db.loads.get('load-sync-test')
    expect(updatedLoad?.noteDriverToManager).toBe(testNote)

    // 2. Verify syncQueue addition
    const queueItems = await db.syncQueue.toArray()
    expect(queueItems.length).toBe(1)
    expect(queueItems[0].table).toBe('loads')
    expect(queueItems[0].payload).toEqual({ 'Note Driver to Manager': testNote })

    // 3. Verify navigation and toast
    expect(mockPush).toHaveBeenCalledWith('/')
    expect(mockShowToast).toHaveBeenCalledWith('Note saved successfully', 'success')
  })
})
