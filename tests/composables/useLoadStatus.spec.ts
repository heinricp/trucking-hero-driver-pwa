/** @vitest-environment happy-dom */
import 'fake-indexeddb/auto'
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { ref } from 'vue'
import { useLoadStatus } from '../../composables/useLoadStatus'
import { type LoadRow } from '../../utils/db'

// Mock composables
const { mockDb, mockSync } = vi.hoisted(() => ({
  mockDb: {
    loads: {
      update: vi.fn()
    },
    profile: {
      get: vi.fn().mockResolvedValue({ id: 'me', airtableId: 'driver-1' })
    },
    loadEvents: {
      add: vi.fn()
    }
  },
  mockSync: {
    addToSyncQueue: vi.fn()
  }
}))

vi.mock('~/composables/useDb', () => ({
  useDb: () => mockDb
}))

vi.mock('~/composables/useSync', () => ({
  useSync: () => mockSync
}))

describe('useLoadStatus needsConfirmation', () => {
  it('should return true if current status is NOT a waiting status', () => {
    const load = ref<LoadRow>({
      id: '1',
      multipleLoadsDriverUpdate: 'En route to Pickup 1',
      pickupLocation2: 'Loc 2'
    } as any)
    
    const { needsConfirmation, currentStatus, nextStatus } = useLoadStatus(load)
    
    expect(currentStatus.value).toBe('En route to Pickup 1')
    expect(nextStatus.value).toBe('Waiting at Pickup 1')
    expect(needsConfirmation.value).toBe(true)
  })

  it('should return false if current status IS a waiting status and position is empty', () => {
    const load = ref<LoadRow>({
      id: '1',
      multipleLoadsDriverUpdate: 'Waiting at Pickup 1',
      pickupLocation2: 'Loc 2'
    } as any)
    
    const { needsConfirmation, currentStatus, nextStatus } = useLoadStatus(load)
    
    expect(currentStatus.value).toBe('Waiting at Pickup 1')
    expect(nextStatus.value).toBe('Busy loading at Pickup 1')
    expect(needsConfirmation.value).toBe(false)
  })

  it('should return true if current status IS a waiting status and position is 1', () => {
    const load = ref<LoadRow>({
      id: '1',
      multipleLoadsDriverUpdate: 'Waiting at Pickup 1',
      numberInQueuePickup: '1',
      pickupLocation2: 'Loc 2'
    } as any)
    
    const { needsConfirmation } = useLoadStatus(load)
    expect(needsConfirmation.value).toBe(true)
  })

  it('should return false if current status IS a waiting status and position is not 1', () => {
    const load = ref<LoadRow>({
      id: '1',
      multipleLoadsDriverUpdate: 'Waiting at Pickup 1',
      numberInQueuePickup: '2',
      pickupLocation2: 'Loc 2'
    } as any)
    
    const { needsConfirmation } = useLoadStatus(load)
    expect(needsConfirmation.value).toBe(false)
  })

  it('should return true for "Trip not started"', () => {
    const load = ref<LoadRow>({
      id: '1',
      multipleLoadsDriverUpdate: 'Trip not started'
    } as any)
    
    const { needsConfirmation, currentStatus, nextStatus } = useLoadStatus(load)
    
    expect(currentStatus.value).toBe('Trip not started')
    expect(nextStatus.value).toBe('En route to Pickup 1')
    expect(needsConfirmation.value).toBe(true)
  })

  it('should return false if there is no next status', () => {
    const load = ref<LoadRow>({
      id: '1',
      multipleLoadsDriverUpdate: 'Done with loads trip'
    } as any)
    
    const { needsConfirmation, nextStatus } = useLoadStatus(load)
    
    expect(nextStatus.value).toBe(null)
    expect(needsConfirmation.value).toBe(false)
  })
  
  it('should handle double spaces in waiting status', () => {
     const load = ref<LoadRow>({
      id: '1',
      multipleLoadsDriverUpdate: 'Waiting at  Drop off 1'
    } as any)
    
    const { needsConfirmation } = useLoadStatus(load)
    expect(needsConfirmation.value).toBe(false)
  })
})

describe('useLoadStatus updateStatus', () => {
  it('should set currentLoad to "Not current" when status is "Done with loads trip"', async () => {
    const load = ref<LoadRow>({
      id: 'load123',
      multipleLoadsDriverUpdate: 'Busy offloading at Drop off 5'
    } as any)
    
    const { updateStatus } = useLoadStatus(load)
    
    await updateStatus('Done with loads trip')
    
    expect(mockDb.loads.update).toHaveBeenCalledWith('load123', expect.objectContaining({
      multipleLoadsDriverUpdate: 'Done with loads trip',
      currentLoad: 'Not current'
    }))
    
    expect(mockSync.addToSyncQueue).toHaveBeenCalledWith('loads', 'load123', 'update', expect.objectContaining({
      'Multiple loads driver update': 'Done with loads trip',
      'Current load': 'Not current'
    }))
  })
})
