/** @vitest-environment happy-dom */
import 'fake-indexeddb/auto'
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import SelectTruck from '../pages/fuel-expense/select-truck.vue'
import { db } from '../utils/db'
import { nextTick } from 'vue'

// Mock useRouter
vi.mock('vue-router', () => ({
  useRouter: () => ({
    push: vi.fn()
  })
}))

// Mock BrandLogo component
vi.mock('~/components/BrandLogo.vue', () => ({
  default: { template: '<div>Logo</div>' }
}))

describe('SelectTruck.vue', () => {
  beforeEach(async () => {
    await db.loads.clear()
    await db.trucks.clear()
    await db.profile.clear()
    
    // Add profile to avoid potential errors if component expects it
    await db.profile.put({
      id: 'me',
      name: 'Test Driver',
      email: 'test@example.com',
      truckingHeroClientId: 'client-1'
    })
  })

  it('Scenario: Active Load - renders only "Your Current Load’s Truck"', async () => {
    // 1. Setup data: active load with truck
    await db.trucks.bulkAdd([
      { id: 'truck-1', name: 'My Assigned Truck', reg: 'ABC 123', updatedAt: Date.now() },
      { id: 'truck-2', name: 'Other Truck', reg: 'XYZ 789', updatedAt: Date.now() }
    ])
    await db.loads.add({
      id: 'load-1',
      truckId: 'truck-1',
      truckName: 'My Assigned Truck',
      referenceNumber: 123,
      updatedAt: Date.now()
    })

    const wrapper = mount(SelectTruck)

    // Give some time for Dexie liveQuery and useObservable to react
    await new Promise(resolve => setTimeout(resolve, 200))
    await nextTick()

    // Verify "Your Current Load’s Truck" is visible
    expect(wrapper.text()).toContain('Your Current Load’s Truck')
    expect(wrapper.text()).toContain('My Assigned Truck')
    
    // Verify "All Trucks" is NOT visible
    expect(wrapper.text()).not.toContain('All Trucks')
    expect(wrapper.text()).not.toContain('Other Truck')
  })

  it('Scenario: No Active Load - renders only "All Trucks"', async () => {
    // 1. Setup data: trucks but NO active load
    await db.trucks.bulkAdd([
      { id: 'truck-1', name: 'Truck A', reg: 'AAA 111', updatedAt: Date.now() },
      { id: 'truck-2', name: 'Truck B', reg: 'BBB 222', updatedAt: Date.now() }
    ])

    const wrapper = mount(SelectTruck)

    await new Promise(resolve => setTimeout(resolve, 200))
    await nextTick()

    // Verify "Your Current Load’s Truck" is NOT visible
    expect(wrapper.text()).not.toContain('Your Current Load’s Truck')
    
    // Verify "All Trucks" is visible
    expect(wrapper.text()).toContain('All Trucks')
    expect(wrapper.text()).toContain('Truck A')
    expect(wrapper.text()).toContain('Truck B')
  })

  it('Search logic: Active Load matching query', async () => {
    await db.trucks.add({ id: 'truck-1', name: 'My Assigned Truck', reg: 'ABC 123', updatedAt: Date.now() })
    await db.loads.add({ id: 'load-1', truckId: 'truck-1', referenceNumber: 123, updatedAt: Date.now() })

    const wrapper = mount(SelectTruck)
    await new Promise(resolve => setTimeout(resolve, 200))
    
    const searchInput = wrapper.find('input')
    await searchInput.setValue('assigned')
    await nextTick()

    expect(wrapper.text()).toContain('My Assigned Truck')
    expect(wrapper.text()).not.toContain('No trucks found.')
  })

  it('Search logic: Active Load NOT matching query', async () => {
    await db.trucks.add({ id: 'truck-1', name: 'My Assigned Truck', reg: 'ABC 123', updatedAt: Date.now() })
    await db.loads.add({ id: 'load-1', truckId: 'truck-1', referenceNumber: 123, updatedAt: Date.now() })

    const wrapper = mount(SelectTruck)
    await new Promise(resolve => setTimeout(resolve, 200))
    
    const searchInput = wrapper.find('input')
    await searchInput.setValue('wrong')
    await nextTick()

    expect(wrapper.text()).not.toContain('My Assigned Truck')
    expect(wrapper.text()).toContain('No trucks found.')
  })
})
