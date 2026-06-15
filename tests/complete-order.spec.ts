/** @vitest-environment happy-dom */
import 'fake-indexeddb/auto'
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import CompleteOrder from '../pages/fuel-expense/complete-order.vue'
import { db } from '../utils/db'
import { nextTick } from 'vue'

// Mock useRouter and useRoute
vi.mock('vue-router', () => ({
  useRouter: () => ({
    push: vi.fn()
  }),
  useRoute: () => ({
    query: { orderId: 'test-order-1' }
  })
}))

// Mock BrandLogo component
vi.mock('~/components/BrandLogo.vue', () => ({
  default: { template: '<div>Logo</div>' }
}))

// Mock log from utils/db
vi.mock('~/utils/db', async (importOriginal) => {
  const actual = await importOriginal() as any
  return {
    ...actual,
    log: vi.fn()
  }
})

// Mock useSync
vi.mock('~/composables/useSync', () => ({
  useSync: () => ({
    processSyncQueue: vi.fn()
  })
}))

// Mock useAppStore
vi.mock('~/stores/app', () => ({
  useAppStore: () => ({
    setPageTitle: vi.fn(),
    addLog: vi.fn(),
    showToast: vi.fn()
  })
}))

// Mock URL.createObjectURL
if (typeof window !== 'undefined') {
  global.URL.createObjectURL = vi.fn(() => 'mock-url')
  global.URL.revokeObjectURL = vi.fn()
}

describe('CompleteOrder.vue Validation', () => {
  beforeEach(async () => {
    await db.orders.clear()
    await db.trucks.clear()
    // Reset any other state if needed
  })

  it('should show validation error if liters exceed capacity', async () => {
    // 1. Setup truck with capacity
    await db.trucks.add({
      id: 'truck-1',
      name: 'Test Truck',
      reg: 'ABC 123',
      fuelTankCapacityL: 500,
      updatedAt: Date.now()
    })

    // 2. Setup order for that truck
    await db.orders.add({
      id: 'test-order-1',
      truckId: 'truck-1',
      status: 'busy',
      updatedAt: Date.now()
    } as any)

    const wrapper = mount(CompleteOrder, {
      global: {
        stubs: {
          BrandLogo: { template: '<div>Logo</div>' }
        }
      }
    })
    
    // Wait for onMounted to finish and Dexie to respond
    await new Promise(resolve => setTimeout(resolve, 200))
    await nextTick()

    // 3. Set liters > capacity
    const litersInput = wrapper.find('input[id="liters"]')
    await litersInput.setValue(501)
    
    // Trigger saveProgress (this should trigger validation)
    const saveButton = wrapper.findAll('button').find(b => b.text().includes('Save Progress'))
    await saveButton?.trigger('click')
    await nextTick()

    // 4. Verify error message
    expect(wrapper.text()).toContain('Liters pumped cannot exceed 500 L.')
  })

  it('should show validation error if odometer exceeds max allowed', async () => {
    // 1. Setup truck with odometer limits
    await db.trucks.add({
      id: 'truck-1',
      name: 'Test Truck',
      reg: 'ABC 123',
      maxOdometerCurrentMonth: 100000,
      maxRangePerTankKm: 1000,
      updatedAt: Date.now()
    })

    // 2. Setup order
    await db.orders.add({
      id: 'test-order-1',
      truckId: 'truck-1',
      status: 'busy',
      updatedAt: Date.now()
    } as any)

    const wrapper = mount(CompleteOrder, {
      global: {
        stubs: {
          BrandLogo: { template: '<div>Logo</div>' }
        }
      }
    })
    await new Promise(resolve => setTimeout(resolve, 200))
    await nextTick()

    // 3. Set odometer > max allowed (101000)
    const odoInput = wrapper.find('input[id="odometer"]')
    await odoInput.setValue(101001)
    
    const saveButton = wrapper.findAll('button').find(b => b.text().includes('Save Progress'))
    await saveButton?.trigger('click')
    await nextTick()

    // 4. Verify error message
    // Use a regex to be flexible with whitespace (toLocaleString can use non-breaking spaces or commas)
    expect(wrapper.text()).toMatch(/Odometer reading cannot exceed 101[,\s\u00A0]000/)
  })

  it('should not show validation error if limits are missing', async () => {
    // 1. Setup truck WITHOUT limits
    await db.trucks.add({
      id: 'truck-1',
      name: 'Test Truck',
      reg: 'ABC 123',
      updatedAt: Date.now()
    })

    await db.orders.add({
      id: 'test-order-1',
      truckId: 'truck-1',
      status: 'busy',
      updatedAt: Date.now()
    } as any)

    const wrapper = mount(CompleteOrder, {
      global: {
        stubs: {
          BrandLogo: { template: '<div>Logo</div>' }
        }
      }
    })
    await new Promise(resolve => setTimeout(resolve, 200))
    await nextTick()

    // 2. Set high values
    const litersInput = wrapper.find('input[id="liters"]')
    await litersInput.setValue(9999)
    const odoInput = wrapper.find('input[id="odometer"]')
    await odoInput.setValue(999999)
    
    const saveButton = wrapper.findAll('button').find(b => b.text().includes('Save Progress'))
    await saveButton?.trigger('click')
    await nextTick()

    // 3. Should NOT have validation error about limits (but might have others if fields are missing)
    // We check specifically for the limit-related messages
    expect(wrapper.text()).not.toContain('cannot exceed')
  })
})
