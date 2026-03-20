import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest'
import Dexie from 'dexie'
import FAKE_IDB from 'fake-indexeddb'
import FAKE_IDB_KEY_RANGE from 'fake-indexeddb/lib/FDBKeyRange'
import { HeroDb, type OrderRow } from '../utils/db'

// Use an in-memory database for testing
let db: HeroDb

beforeAll(() => {
  // Set Dexie to use the fake IndexedDB for all instances in this test file
  Dexie.dependencies.indexedDB = FAKE_IDB
  Dexie.dependencies.IDBKeyRange = FAKE_IDB_KEY_RANGE
  
  db = new HeroDb()
})

beforeEach(async () => {
  // Clear all data before each test to ensure isolation
  if (db.isOpen()) {
    await db.orders.clear()
  } else {
    await db.open()
  }
})

afterAll(async () => {
  if (db.isOpen()) {
    await db.delete()
    db.close()
  }
})

describe('Fuel Order with Photos', () => {
  it('should save a completed order with photo blobs', async () => {
    // 1. Create a mock order and photo blobs
    const orderId = 'test-order-1'
    const mockOrder: Omit<OrderRow, 'id'> & { id: string } = {
      id: orderId,
      status: 'in_progress',
      date: new Date().toISOString(),
      station: 'Test Station',
      truckId: 'truck-1',
      truckName: 'Test Truck',
      truckingHeroClientId: 'client-1',
      fuelExpense: 'expense-1',
      updatedAt: Date.now()
    }

    const createMockBlob = (text: string) => new Blob([text], { type: 'image/jpeg' })
    const odometerPhotoBlob = createMockBlob('odometer')
    const pumpPhoto1Blob = createMockBlob('pump1')
    const slipPhotoBlob = createMockBlob('slip')

    // 2. Add the initial order to the database
    await db.orders.add(mockOrder)

    // 3. Simulate completing the order
    const completedOrder: OrderRow = {
      ...mockOrder,
      status: 'completed',
      odometer: 12345,
      litersPumped: 100,
      odometerPhotoBlob,
      pumpPhoto1Blob,
      slipPhotoBlob,
      updatedAt: Date.now()
    }

    await db.orders.put(completedOrder)

    // 4. Retrieve the order and verify the blobs are saved
    const savedOrder = await db.orders.get(orderId)

    expect(savedOrder).toBeDefined()
    expect(savedOrder?.status).toBe('completed')
    expect(savedOrder?.odometer).toBe(12345)
    expect(savedOrder?.odometerPhotoBlob).toBeInstanceOf(Blob)
    expect(savedOrder?.pumpPhoto1Blob).toBeInstanceOf(Blob)
    expect(savedOrder?.slipPhotoBlob).toBeInstanceOf(Blob)

    // Optional: Verify blob content
    if (savedOrder?.odometerPhotoBlob) {
      const content = await savedOrder.odometerPhotoBlob.text()
      expect(content).toBe('odometer')
    }
  })

  it('should retrieve an order and its blobs correctly', async () => {
    const orderId = 'test-order-2'
    const createMockBlob = (text: string) => new Blob([text], { type: 'image/png' })
    
    const orderWithBlobs: OrderRow = {
      id: orderId,
      status: 'synced',
      date: new Date().toISOString(),
      station: 'Another Station',
      truckId: 'truck-2',
      truckName: 'Another Truck',
      truckingHeroClientId: 'client-2',
      fuelExpense: 'expense-2',
      odometer: 54321,
      litersPumped: 200,
      odometerPhotoBlob: createMockBlob('odometer-2'),
      pumpPhoto1Blob: createMockBlob('pump1-2'),
      slipPhotoBlob: createMockBlob('slip-2'),
      updatedAt: Date.now()
    }

    await db.orders.add(orderWithBlobs)

    const retrievedOrder = await db.orders.get(orderId)

    expect(retrievedOrder).toBeDefined()
    expect(retrievedOrder?.id).toBe(orderId)
    expect(retrievedOrder?.odometerPhotoBlob).not.toBeNull()
    expect(retrievedOrder?.pumpPhoto1Blob).not.toBeNull()
    expect(retrievedOrder?.slipPhotoBlob).not.toBeNull()

    if (retrievedOrder?.pumpPhoto1Blob) {
      const content = await retrievedOrder.pumpPhoto1Blob.text()
      expect(content).toBe('pump1-2')
    }
  })
})
