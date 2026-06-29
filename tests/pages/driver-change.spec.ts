/** @vitest-environment happy-dom */
import 'fake-indexeddb/auto'
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import Index from '../../pages/index.vue'
import InitiateDriverChange from '../../pages/driver-change/initiate-driver-change.vue'
import { db } from '../../utils/db'
import { nextTick } from 'vue'

// Mock useRouter/navigateTo
const mockNavigateTo = vi.fn()
const mockPush = vi.fn()
const mockAlert = vi.fn()
vi.stubGlobal('navigateTo', mockNavigateTo)
vi.stubGlobal('alert', mockAlert)
vi.stubGlobal('useRouter', () => ({
  push: mockPush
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

describe('Driver Change Feature', () => {
  beforeEach(async () => {
    await db.loads.clear()
    await db.profile.clear()
    await db.syncQueue.clear()
    await db.logs.clear()
    mockNavigateTo.mockClear()
    mockPush.mockClear()
    
    await db.profile.add({
      id: 'me',
      airtableId: 'recCurrentDriver',
      name: 'Current Driver',
      email: 'driver@test.com',
      truckingHeroClientId: 'client-1'
    })
  })

  describe('Home Page Button Logic', () => {
    it('should disable "Change Driver" button when no driver is taking over', async () => {
      await db.loads.add({
        id: 'load-1',
        referenceNumber: 123,
        truckName: 'Truck 1',
        driverId: 'recCurrentDriver',
        updatedAt: Date.now()
      } as any)

      const wrapper = mount(Index)
      await new Promise(resolve => setTimeout(resolve, 200))
      await nextTick()

      const btn = wrapper.findAll('.action-btn').find(b => b.text().includes('Change Driver'))
      expect(btn?.attributes('disabled')).toBeDefined()
    })

    it('should disable "Change Driver" button when current driver is taking over', async () => {
      await db.loads.add({
        id: 'load-1',
        referenceNumber: 123,
        truckName: 'Truck 1',
        driverId: 'recCurrentDriver',
        driverTakingOverId: 'recCurrentDriver',
        updatedAt: Date.now()
      } as any)

      const wrapper = mount(Index)
      await new Promise(resolve => setTimeout(resolve, 200))
      await nextTick()

      const btn = wrapper.findAll('.action-btn').find(b => b.text().includes('Change Driver'))
      expect(btn?.attributes('disabled')).toBeDefined()
    })

    it('should enable "Change Driver" button when a different driver is taking over', async () => {
      await db.loads.add({
        id: 'load-1',
        referenceNumber: 123,
        truckName: 'Truck 1',
        driverId: 'recCurrentDriver',
        driverTakingOverId: 'recNewDriver',
        updatedAt: Date.now()
      } as any)

      const wrapper = mount(Index)
      await new Promise(resolve => setTimeout(resolve, 200))
      await nextTick()

      const btn = wrapper.findAll('.action-btn').find(b => b.text().includes('Change Driver'))
      expect(btn?.attributes('disabled')).toBeUndefined()
    })
  })

  describe('Initiate Driver Change Page', () => {
    it('should show second truck extension when a matching second load exists', async () => {
      await db.loads.bulkAdd([
        {
          id: 'load-1',
          referenceNumber: 123,
          truckName: 'Truck 1',
          driverId: 'recCurrentDriver',
          driverTakingOverId: 'recNewDriver',
          truckingHeroClientId: 'client-1',
          updatedAt: Date.now()
        },
        {
          id: 'load-2',
          referenceNumber: 456,
          truckName: 'Truck 2',
          driverId: 'recOtherDriver',
          driverTakingOverId: 'recCurrentDriver',
          truckingHeroClientId: 'client-1',
          updatedAt: Date.now()
        }
      ] as any)

      const wrapper = mount(InitiateDriverChange)
      await new Promise(resolve => setTimeout(resolve, 200))
      await nextTick()

      expect(wrapper.text()).toContain('and make you the truck driver of truck Truck 2')
    })

    it('should display the driver name instead of ID when hand-over name is available', async () => {
      await db.loads.add({
        id: 'load-1',
        referenceNumber: 123,
        truckName: 'Truck 1',
        driverId: 'recCurrentDriver',
        driverName: 'JohanG',
        driverTakingOverId: 'recNewDriver',
        driverTakingOverName: 'HeinrichP Driver TH',
        truckingHeroClientId: 'client-1',
        updatedAt: Date.now()
      } as any)

      const wrapper = mount(InitiateDriverChange)
      await new Promise(resolve => setTimeout(resolve, 200))
      await nextTick()

      expect(wrapper.text()).toContain('hand the truck over to HeinrichP Driver TH')
      expect(wrapper.text()).not.toContain('recNewDriver')
    })

    it('should correctly identify the load to hand over when multiple loads are synced (swap scenario)', async () => {
      // Driver A is Driver of Load 114, and Taking Over Load 116
      await db.loads.bulkAdd([
        {
          id: 'load-114',
          referenceNumber: 114,
          truckName: 'Truck 114',
          driverId: 'recCurrentDriver', // Driver A
          driverName: 'Driver A',
          driverTakingOverId: 'recOtherDriver', // Driver B
          driverTakingOverName: 'Driver B',
          truckingHeroClientId: 'client-1',
          updatedAt: Date.now()
        },
        {
          id: 'load-116',
          referenceNumber: 116,
          truckName: 'Truck 116',
          driverId: 'recOtherDriver', // Driver B
          driverName: 'Driver B',
          driverTakingOverId: 'recCurrentDriver', // Driver A
          driverTakingOverName: 'Driver A',
          truckingHeroClientId: 'client-1',
          updatedAt: Date.now()
        }
      ] as any)

      const wrapper = mount(InitiateDriverChange)
      await new Promise(resolve => setTimeout(resolve, 200))
      await nextTick()

      // The prompt should be about Load 114 (the one Driver A is currently driving)
      expect(wrapper.text()).toContain('Do you want to remove yourself as the driver of truck Truck 114')
      expect(wrapper.text()).toContain('hand the truck over to Driver B')
      // The extension should be about Load 116 (the one Driver A is taking over)
      expect(wrapper.text()).toContain('and make you the truck driver of truck Truck 116')
    })

    it('should NOT show second truck extension when no matching second load exists', async () => {
      await db.loads.add({
        id: 'load-1',
        referenceNumber: 123,
        truckName: 'Truck 1',
        driverId: 'recCurrentDriver',
        driverTakingOverId: 'recNewDriver',
        truckingHeroClientId: 'client-1',
        updatedAt: Date.now()
      } as any)

      const wrapper = mount(InitiateDriverChange)
      await new Promise(resolve => setTimeout(resolve, 200))
      await nextTick()

      expect(wrapper.text()).not.toContain('and make you the truck driver of truck')
    })

    it('should perform mutation and add to syncQueue on "Yes" confirmation', async () => {
      await db.loads.add({
        id: 'load-1',
        referenceNumber: 123,
        truckName: 'Truck 1',
        driverId: 'recCurrentDriver',
        driverTakingOverId: 'recNewDriver',
        truckingHeroClientId: 'client-1',
        updatedAt: Date.now()
      } as any)

      const wrapper = mount(InitiateDriverChange)
      await new Promise(resolve => setTimeout(resolve, 200))
      await nextTick()

      // First "Yes" (initial prompt)
      const yesBtn = wrapper.findAll('.action-btn').find(b => b.text() === 'Yes')
      await yesBtn?.trigger('click')
      await nextTick()

      expect(wrapper.text()).toContain('Are you sure you want to remove yourself as the Driver')

      // Second "Yes" (final confirmation)
      await yesBtn?.trigger('click')
      await new Promise(resolve => setTimeout(resolve, 200)) // Wait for transaction

      const updatedLoad = await db.loads.get('load-1')
      expect(updatedLoad?.driverId).toBe('recNewDriver')
      expect(updatedLoad?.initialDriverId).toBe('recCurrentDriver')
      expect(updatedLoad?.status).toBe('pending')

      const syncQueue = await db.syncQueue.toArray()
      expect(syncQueue).toHaveLength(1)
      expect(syncQueue[0].payload).toEqual({
        'Initial driver': ['recCurrentDriver'],
        'Driver': ['recNewDriver']
      })

      expect(mockPush).toHaveBeenCalledWith('/driver-change/driver-change-sync')
      
      const logs = await db.logs.toArray()
      expect(logs.some(l => l.message.includes('transaction completed successfully'))).toBe(true)
    })
  })
})
