import { describe, it, expect, vi, beforeEach } from 'vitest'
import 'fake-indexeddb/auto'
import { syncLoads, processSyncQueue } from '../utils/sync-logic'
import { db } from '../utils/db'

// Mocking global functions and modules
vi.stubGlobal('$fetch', vi.fn())
vi.stubGlobal('FileReader', class {
  readAsDataURL() { this.onload() }
  onload() {}
  result = 'data:image/jpeg;base64,mockcontent'
})

describe('Sync Logic', () => {
  beforeEach(async () => {
    await db.syncQueue.clear()
    await db.profile.clear()
    await db.loads.clear()
    await db.profile.put({ id: 'me', name: 'Test User', email: 'test@example.com', truckingHeroClientId: 'client1', authToken: 'test-token' })
  })

  it('processSyncQueue should call API for pending items', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ success: true })
    await db.syncQueue.add({
      table: 'All driver expenses',
      recordId: 'rec123',
      action: 'update',
      payload: { odometer: 1000 },
      status: 'pending',
      retries: 0,
      ts: Date.now()
    })

    await processSyncQueue(fetchMock)

    expect(fetchMock).toHaveBeenCalledWith('/api/sync/expenses', expect.objectContaining({
      method: 'POST',
      body: { recordId: 'rec123', fields: { odometer: 1000 } }
    }))
    const queue = await db.syncQueue.toArray()
    expect(queue.length).toBe(0)
  })

  it('syncLoads should fetch all data types', async () => {
    const fetchMock = vi.fn().mockImplementation((url) => {
      if (url === '/api/sync/profile') return Promise.resolve({ profile: { id: 'me', name: 'Test User' } })
      if (url === '/api/sync/trucks') return Promise.resolve({ trucks: [{ 
        id: 'truck1', 
        name: 'Truck 1',
        fuelTankCapacityL: 500,
        maxRangePerTankKm: 1000,
        maxOdometerCurrentMonth: 100000
      }] })
      if (url === '/api/sync/orders') return Promise.resolve({ orders: [] })
      if (url === '/api/sync/refueling-locations') return Promise.resolve({ refuelingLocations: [], truckingHeroClients: [] })
      if (url === '/api/sync/locations') return Promise.resolve({ locations: [] })
      if (url === '/api/sync/clients') return Promise.resolve({ clients: [] })
      if (url === '/api/sync/loads') return Promise.resolve({ loads: [{ id: 'load1', truckId: 'truck1' }] })
      return Promise.resolve({})
    })

    await syncLoads(fetchMock)

    expect(fetchMock).toHaveBeenCalledWith('/api/sync/loads', expect.any(Object))
    const loads = await db.loads.toArray()
    expect(loads.length).toBe(1)
    expect(loads[0].truckName).toBe('Truck 1')
  })
})
