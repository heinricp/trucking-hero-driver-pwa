import 'fake-indexeddb/auto'
import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest'
import { db } from '../db'
import { syncService } from '../services/syncService'
import { supabase } from '../lib/supabase'
import type { SyncQueueItem } from '../types/sync'
import type { LoadOrderRow } from '../types/domain'

describe('Domain Sync Queue (FIFO, Retry & Orphan Logic)', () => {
  beforeEach(async () => {
    await db.sync_queue.clear()
    await db.load_orders.clear()
    await db.expenses.clear()
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('processes queue operations FIFO and removes completed items', async () => {
    // Insert mock load order in Dexie
    const loadId = 'test-load-order-1'
    const loadRow: LoadOrderRow = {
      id: loadId,
      load_order_number: 1001,
      trucking_hero_client_id: 'tenant-1',
      master_client_id: 'client-1',
      commodity_id: 'comm-1',
      truck_id: 'truck-1',
      load_order_status_id: 'status-1',
      load_order_status_name: 'Accepted',
      trip_status_id: 'trip-status-1',
      trip_status_name: 'Driving',
      current_stop_sequence: 1,
      is_current_load: true,
      load_confirmation_number: 'CONF-1',
      truck_stop_order_doc_url: null,
      load_doc_url: null,
      offload_doc_url: null,
      proof_of_delivery_doc_url: null,
      proof_of_delivery_number: null,
      empty_pickup_weight_ton: null,
      full_pickup_weight_ton: null,
      empty_dropoff_weight_ton: null,
      full_dropoff_weight_ton: null,
      sync_state: 'pending',
      updated_on: new Date().toISOString(),
    }
    await db.load_orders.put(loadRow)

    // Queue 2 operations for this load order
    const item1: SyncQueueItem = {
      op_type: 'STOP_QUEUE_UPDATE',
      entity_id: loadId,
      status: 'pending',
      retry_count: 0,
      last_error: null,
      payload: {
        op: 'STOP_QUEUE_UPDATE',
        loadOrderId: loadId,
        stopId: 'stop-1',
        queueOrderNumber: 2,
        queueUpdatedOn: new Date().toISOString(),
      },
      created_at: '2026-12-13T10:00:00.000Z',
    }

    const item2: SyncQueueItem = {
      op_type: 'TRIP_PROGRESSION_UPDATE',
      entity_id: loadId,
      status: 'pending',
      retry_count: 0,
      last_error: null,
      payload: {
        op: 'TRIP_PROGRESSION_UPDATE',
        loadOrderId: loadId,
        nextTripStatusId: 'trip-status-2',
        nextStopSequence: 2,
      },
      created_at: '2026-12-13T10:05:00.000Z',
    }

    await db.sync_queue.bulkAdd([item1, item2])
    expect(await db.sync_queue.count()).toBe(2)

    // Mock successful Supabase calls
    const mockEq = vi.fn<() => Promise<{ data: null; error: null }>>().mockResolvedValue({ data: null, error: null })
    const mockUpdate = vi.fn<() => { eq: typeof mockEq }>().mockReturnValue({ eq: mockEq })
    vi.spyOn(supabase, 'from').mockReturnValue({
      update: mockUpdate,
    } as unknown as ReturnType<typeof supabase.from>)

    await syncService.processSyncQueue()

    // Both should be processed and cleared from queue
    expect(await db.sync_queue.count()).toBe(0)
    const updatedLoad = await db.load_orders.get(loadId)
    expect(updatedLoad?.sync_state).toBe('synced')
  })

  it('increments retry_count and preserves queue item on transient error', async () => {
    const loadId = 'test-load-order-2'
    const item: SyncQueueItem = {
      op_type: 'STOP_QUEUE_UPDATE',
      entity_id: loadId,
      status: 'pending',
      retry_count: 1,
      last_error: null,
      payload: {
        op: 'STOP_QUEUE_UPDATE',
        loadOrderId: loadId,
        stopId: 'stop-1',
        queueOrderNumber: 3,
        queueUpdatedOn: new Date().toISOString(),
      },
      created_at: new Date().toISOString(),
    }
    const id = await db.sync_queue.add(item)

    // Mock network 500 error
    const mockEq500 = vi.fn<() => Promise<{ data: null; error: { message: string; status: number } }>>().mockResolvedValue({
      data: null,
      error: { message: '500 Internal Server Error', status: 500 },
    })
    const mockUpdate500 = vi.fn<() => { eq: typeof mockEq500 }>().mockReturnValue({ eq: mockEq500 })
    vi.spyOn(supabase, 'from').mockReturnValue({
      update: mockUpdate500,
    } as unknown as ReturnType<typeof supabase.from>)

    await syncService.processSyncQueue()

    const queueItem = await db.sync_queue.get(id)
    expect(queueItem).toBeDefined()
    expect(queueItem?.status).toBe('pending')
    expect(queueItem?.retry_count).toBe(2)
    expect(queueItem?.last_error).toContain('500 Internal Server Error')
  })

  it('transitions queue item and local record to orphaned on 404 / PGRST116', async () => {
    const loadId = 'deleted-load-order-3'
    await db.load_orders.put({
      id: loadId,
      load_order_number: 1003,
      trucking_hero_client_id: 'tenant-1',
      master_client_id: 'client-1',
      commodity_id: 'comm-1',
      truck_id: 'truck-1',
      load_order_status_id: 'status-1',
      load_order_status_name: 'Accepted',
      trip_status_id: 'trip-status-1',
      trip_status_name: 'Driving',
      current_stop_sequence: 1,
      is_current_load: true,
      load_confirmation_number: null,
      truck_stop_order_doc_url: null,
      load_doc_url: null,
      offload_doc_url: null,
      proof_of_delivery_doc_url: null,
      proof_of_delivery_number: null,
      empty_pickup_weight_ton: null,
      full_pickup_weight_ton: null,
      empty_dropoff_weight_ton: null,
      full_dropoff_weight_ton: null,
      sync_state: 'pending',
      updated_on: new Date().toISOString(),
    })

    const item: SyncQueueItem = {
      op_type: 'TRIP_PROGRESSION_UPDATE',
      entity_id: loadId,
      status: 'pending',
      retry_count: 0,
      last_error: null,
      payload: {
        op: 'TRIP_PROGRESSION_UPDATE',
        loadOrderId: loadId,
        nextTripStatusId: 'trip-status-2',
        nextStopSequence: 2,
      },
      created_at: new Date().toISOString(),
    }
    const id = await db.sync_queue.add(item)

    // Mock PGRST116 / 404
    const mockEq404 = vi.fn<() => Promise<{ data: null; error: { message: string; code: string } }>>().mockResolvedValue({
      data: null,
      error: { message: 'PGRST116: JSON object requested, multiple (or no) rows returned', code: 'PGRST116' },
    })
    const mockUpdate404 = vi.fn<() => { eq: typeof mockEq404 }>().mockReturnValue({ eq: mockEq404 })
    vi.spyOn(supabase, 'from').mockReturnValue({
      update: mockUpdate404,
    } as unknown as ReturnType<typeof supabase.from>)

    await syncService.processSyncQueue()

    const queueItem = await db.sync_queue.get(id)
    expect(queueItem?.status).toBe('orphaned')

    const localRecord = await db.load_orders.get(loadId)
    expect(localRecord?.sync_state).toBe('orphaned')
  })
})
