import { describe, it, expect, vi, beforeEach } from 'vitest'
import 'fake-indexeddb/auto'
import { db } from '../utils/db'
import { processSyncQueue } from '../utils/sync-logic'

// Mocking global functions and modules
vi.stubGlobal('$fetch', vi.fn())
vi.stubGlobal('FileReader', class {
  readAsDataURL() { this.onload() }
  onload() {}
  result = 'data:image/jpeg;base64,mockcontent'
})

describe('Driver Expenses Creation and Sync', () => {
  beforeEach(async () => {
    await db.driverExpenses.clear()
    await db.syncQueue.clear()
    await db.profile.clear()
    await db.profile.put({ 
        id: 'me', 
        name: 'Test User', 
        email: 'test@example.com', 
        truckingHeroClientId: 'client1', 
        authToken: 'test-token',
        username: 'testuser',
        airtableId: 'recDriver1'
    })
  })

  it('should process create expense task and update subsequent image task with Airtable ID', async () => {
    const localId = 'local-exp-123'
    const airtableId = 'recNewExp456'

    // 1. Mock local expense
    await db.driverExpenses.put({
      id: localId,
      status: 'pending',
      date: new Date().toISOString(),
      truckId: 'truck1',
      truckName: 'Truck 1',
      truckingHeroClientId: 'client1',
      expenseId: 'exp1',
      expenseName: 'Tolls',
      amountRand: 150.50,
      paymentOption: 'Cash',
      addedBy: 'testuser',
      lastEditedBy: 'testuser',
      updatedAt: Date.now()
    })

    // 2. Add 'create' task to queue
    await db.syncQueue.add({
      table: 'driverExpenses',
      recordId: localId,
      action: 'create',
      payload: { 
        'Amount (Rand)': 150.50,
        'Added by': 'testuser',
        'Last edited by': 'testuser'
      },
      status: 'pending',
      retries: 0,
      ts: Date.now()
    })

    // 3. Add 'update' task (image) to queue with SAME localId
    await db.syncQueue.add({
      table: 'driverExpenses',
      recordId: localId,
      action: 'update',
      payload: { 
        _isImage: true, 
        fieldId: 'fldPhoto', 
        fileName: 'test.jpg',
        blob: new Blob(['photo'], { type: 'image/jpeg' }) 
      },
      status: 'pending',
      retries: 0,
      ts: Date.now() + 10
    })

    // 4. Mock fetch for creation and image upload
    const fetchMock = vi.fn().mockImplementation((url, options) => {
      if (url === '/api/sync/expenses' && !options.body.recordId) {
        return Promise.resolve({ success: true, response: { id: airtableId } })
      }
      if (url === '/api/sync/upload-image') {
        return Promise.resolve({ success: true })
      }
      return Promise.resolve({ success: true })
    })

    // 5. Process first task (create)
    // We'll process only the first one to check intermediate state if needed, 
    // but processSyncQueue processes all.
    await processSyncQueue(fetchMock)

    // Check if fetch was called for creation
    expect(fetchMock).toHaveBeenCalledWith('/api/sync/expenses', expect.objectContaining({
      body: expect.objectContaining({
        fields: expect.objectContaining({
          'Amount (Rand)': 150.50,
          'Added by': 'testuser',
          'Last edited by': 'testuser'
        })
      })
    }))

    // Check if fetch was called for image upload with the NEW Airtable ID
    expect(fetchMock).toHaveBeenCalledWith('/api/sync/upload-image', expect.objectContaining({
      body: expect.objectContaining({
        recordId: airtableId,
        filename: 'test.jpg'
      })
    }))

    // Verify queue is empty
    const queue = await db.syncQueue.toArray()
    expect(queue.length).toBe(0)

    // Verify local expense is marked as synced and ID updated to Airtable ID
    const savedExpense = await db.driverExpenses.get(airtableId)
    expect(savedExpense?.status).toBe('synced')
    expect(savedExpense?.id).toBe(airtableId)

    // Verify old local ID is removed
    const oldExpense = await db.driverExpenses.get(localId)
    expect(oldExpense).toBeUndefined()
  })
})
