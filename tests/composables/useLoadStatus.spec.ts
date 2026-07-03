/** @vitest-environment happy-dom */
import 'fake-indexeddb/auto'
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { ref } from 'vue'
import { useLoadStatus } from '../../composables/useLoadStatus'
import { type LoadRow } from '../../utils/db'

// Mock composables
vi.mock('~/composables/useDb', () => ({
  useDb: () => ({
    loads: {
      update: vi.fn()
    }
  })
}))

vi.mock('~/composables/useSync', () => ({
  useSync: () => ({
    addToSyncQueue: vi.fn()
  })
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
