/** @vitest-environment happy-dom */
import 'fake-indexeddb/auto'
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import LoadDetails from '../../pages/load-details.vue'
import { db } from '../../utils/db'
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

describe('LoadDetails.vue', () => {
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
  })

  it('should render load details correctly', async () => {
    // 1. Setup mock load
    const mockLoad = {
      id: 'load-1',
      referenceNumber: 12345,
      driverId: 'driver-1',
      currentLoad: 'Current',
      truckId: 'truck-1',
      truckName: 'Test Truck',
      pickupLocation1: 'Pickup Loc 1',
      gisPickupLocation1: ['https://maps.google.com/?q=-25.7479,28.2293'],
      pickupDate: '2026-06-20',
      pickupTime: '08:00',
      dropOffLocation1: 'Drop Loc 1',
      gisDropOffLocation1: ['https://maps.google.com/?q=-33.9249,18.4241'],
      dropOffDate: '2026-06-21',
      dropoffTime: '16:00',
      updatedAt: Date.now()
    }
    await db.loads.add(mockLoad as any)

    const wrapper = mount(LoadDetails, {
      global: {
        stubs: {
          BrandLogo: { template: '<div>Logo</div>' }
        }
      }
    })
    
    // Wait for Dexie and reactivity
    await new Promise(resolve => setTimeout(resolve, 200))
    await nextTick()

    // 2. Verify text content
    expect(wrapper.text()).toContain('Load details for load 12345')
    expect(wrapper.text()).toContain('Pickup location 1:')
    expect(wrapper.text()).toContain('Pickup Loc 1')
    expect(wrapper.text()).toContain('2026-06-20, 08:00')
    expect(wrapper.text()).toContain('Drop Loc 1')
    expect(wrapper.text()).toContain('2026-06-21, 16:00')

    // 3. Verify map buttons exist
    const mapButtons = wrapper.findAll('.icon-btn')
    expect(mapButtons.length).toBe(2)
  })

  it('should not render missing fields', async () => {
    // 1. Setup mock load with minimal fields
    const mockLoad = {
      id: 'load-2',
      referenceNumber: 67890,
      driverId: 'driver-1',
      currentLoad: 'Current',
      truckId: 'truck-1',
      truckName: 'Test Truck',
      updatedAt: Date.now()
    }
    await db.loads.add(mockLoad as any)

    const wrapper = mount(LoadDetails, {
      global: {
        stubs: {
          BrandLogo: { template: '<div>Logo</div>' }
        }
      }
    })
    
    await new Promise(resolve => setTimeout(resolve, 200))
    await nextTick()

    // 2. Verify only reference number is shown
    expect(wrapper.text()).toContain('Load details for load 67890')
    expect(wrapper.text()).not.toContain('Pickup location 1:')
    expect(wrapper.text()).not.toContain('Drop off location 1:')
    
    const mapButtons = wrapper.findAll('.icon-btn')
    expect(mapButtons.length).toBe(0)
  })

  it('should open map when pindrop is clicked', async () => {
    const gisUrl = 'https://maps.google.com/?q=-25,28'
    const mockLoad = {
      id: 'load-3',
      referenceNumber: 11111,
      driverId: 'driver-1',
      currentLoad: 'Current',
      pickupLocation1: 'Map Test Loc',
      gisPickupLocation1: [gisUrl],
      updatedAt: Date.now()
    }
    await db.loads.add(mockLoad as any)

    const windowSpy = vi.spyOn(window, 'open').mockImplementation(() => null)

    const wrapper = mount(LoadDetails, {
      global: {
        stubs: {
          BrandLogo: { template: '<div>Logo</div>' }
        }
      }
    })
    
    await new Promise(resolve => setTimeout(resolve, 200))
    await nextTick()

    const mapButton = wrapper.find('.icon-btn')
    await mapButton.trigger('click')

    expect(windowSpy).toHaveBeenCalledWith(gisUrl, '_blank')
    windowSpy.mockRestore()
  })
})
