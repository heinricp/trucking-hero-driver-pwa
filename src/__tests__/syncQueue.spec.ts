import 'fake-indexeddb/auto'
import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest'
import { db } from '../db'
import { syncService } from '../services/syncService'
import { storageService } from '../services/storageService'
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
    const mockChain = {
      eq: vi.fn<() => typeof mockChain>().mockReturnThis(),
      select: vi.fn<() => Promise<{ data: Array<{ id: string }>; error: null }>>().mockResolvedValue({ data: [{ id: loadId }], error: null }),
      then: (resolve: (val: unknown) => unknown, reject: (err: unknown) => unknown) =>
        Promise.resolve({ data: [{ id: loadId }], error: null }).then(resolve, reject),
    }
    const mockUpdate = vi.fn<() => typeof mockChain>().mockReturnValue(mockChain)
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
    const errObj = { message: '500 Internal Server Error', status: 500 }
    const mockChain500 = {
      eq: vi.fn<() => typeof mockChain500>().mockReturnThis(),
      select: vi.fn<() => Promise<{ data: null; error: typeof errObj }>>().mockResolvedValue({ data: null, error: errObj }),
      then: (resolve: (val: unknown) => unknown, reject: (err: unknown) => unknown) =>
        Promise.resolve({ data: null, error: errObj }).then(resolve, reject),
    }
    const mockUpdate500 = vi.fn<() => typeof mockChain500>().mockReturnValue(mockChain500)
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
    const errObj = { message: 'PGRST116: JSON object requested, multiple (or no) rows returned', code: 'PGRST116' }
    const mockChain404 = {
      eq: vi.fn<() => typeof mockChain404>().mockReturnThis(),
      select: vi.fn<() => Promise<{ data: null; error: typeof errObj }>>().mockResolvedValue({ data: null, error: errObj }),
      then: (resolve: (val: unknown) => unknown, reject: (err: unknown) => unknown) =>
        Promise.resolve({ data: null, error: errObj }).then(resolve, reject),
    }
    const mockUpdate404 = vi.fn<() => typeof mockChain404>().mockReturnValue(mockChain404)
    vi.spyOn(supabase, 'from').mockReturnValue({
      update: mockUpdate404,
    } as unknown as ReturnType<typeof supabase.from>)

    await syncService.processSyncQueue()

    const queueItem = await db.sync_queue.get(id)
    expect(queueItem?.status).toBe('orphaned')

    const localRecord = await db.load_orders.get(loadId)
    expect(localRecord?.sync_state).toBe('orphaned')
  })

  it('correctly constructs save_expense_transaction payload with expense_type_id for FUEL_ORDER_COMPLETE', async () => {
    const expenseId = 'exp-fuel-1'
    const detailId = 'detail-fuel-1'
    const fuelTypeId = 'type-fuel-1'

    await db.expense_types.put({
      id: fuelTypeId,
      name: 'Diesel Fuel',
      system_code: 'FUEL',
      vat_rate_type: 'standard',
      max_expense_amount: null,
      is_driver_expense: true,
      scope_name: 'Single Truck',
      status: 'active',
    })

    await db.expenses.put({
      id: expenseId,
      detail_id: detailId,
      expense_number: 501,
      expense_type_id: fuelTypeId,
      is_fuel_order: true,
      truck_id: 'truck-1',
      driver_id: 'driver-1',
      expense_date: '2026-12-13',
      status: 'Open Order',
      payment_method: 'Account',
      amount_incl_vat: 2500,
      vat_rate_perc: 15,
      supplier_order_number: 'SUP-501',
      supplier_order_doc_url: null,
      slip_doc_url: null,
      location_id: 'loc-1',
      litres_pumped: null,
      price_per_litre: null,
      odometer_km: null,
      odometer_photo_url: null,
      pump_photo_1_url: null,
      pump_photo_2_url: null,
      sync_state: 'pending',
      updated_on: new Date().toISOString(),
    })

    // Blob records for storageService mock
    await db.document_blobs.bulkPut([
      {
        key: 'odo-key',
        entity_id: expenseId,
        bucket: 'expense-documents',
        storage_path: 'tenant/odometer.jpg',
        blob: new Blob(['odo'], { type: 'image/jpeg' }),
        mime_type: 'image/jpeg',
        sync_state: 'synced',
        created_at: new Date().toISOString(),
      },
      {
        key: 'pump1-key',
        entity_id: expenseId,
        bucket: 'expense-documents',
        storage_path: 'tenant/pump1.jpg',
        blob: new Blob(['p1'], { type: 'image/jpeg' }),
        mime_type: 'image/jpeg',
        sync_state: 'synced',
        created_at: new Date().toISOString(),
      },
      {
        key: 'slip-key',
        entity_id: expenseId,
        bucket: 'expense-documents',
        storage_path: 'tenant/slip.jpg',
        blob: new Blob(['slip'], { type: 'image/jpeg' }),
        mime_type: 'image/jpeg',
        sync_state: 'synced',
        created_at: new Date().toISOString(),
      },
    ])

    const item: SyncQueueItem = {
      op_type: 'FUEL_ORDER_COMPLETE',
      entity_id: expenseId,
      status: 'pending',
      retry_count: 0,
      last_error: null,
      payload: {
        op: 'FUEL_ORDER_COMPLETE',
        expenseId,
        detailId,
        expenseTypeId: '', // simulate missing expenseTypeId in payload to verify fallback
        truckId: 'truck-1',
        driverId: 'driver-1',
        locationId: 'loc-1',
        expenseDate: '2026-12-13',
        paymentMethod: 'Account',
        litresPumped: 120.5,
        odometerKm: 250000,
        amountInclVat: 2500,
        vatRatePerc: 15,
        supplierOrderNumber: 'SUP-501',
        supplierOrderDocUrl: null,
        blobKeys: {
          odometer: 'odo-key',
          pump1: 'pump1-key',
          slip: 'slip-key',
        },
      },
      created_at: new Date().toISOString(),
    }
    await db.sync_queue.add(item)

    vi.spyOn(storageService, 'ensureUploaded').mockImplementation(async (key) => `tenant/${key}.jpg`)

    let capturedPayload: Record<string, unknown> | null = null
    vi.spyOn(supabase, 'rpc').mockImplementation((fn, args) => {
      if (fn === 'save_expense_transaction') {
        capturedPayload = (args as { p_payload: Record<string, unknown> }).p_payload
        return Promise.resolve({ data: { id: expenseId }, error: null }) as never
      }
      return Promise.resolve({ data: null, error: null }) as never
    })

    await syncService.processSyncQueue()

    expect(await db.sync_queue.count()).toBe(0)
    expect(capturedPayload).toBeDefined()
    const payload = capturedPayload as Record<string, unknown>
    expect(payload.expense_type_id).toBe(fuelTypeId)
    expect(payload.id).toBe(expenseId)
    expect(payload.target_status).toBe('Incomplete')
    expect(Array.isArray(payload.details)).toBe(true)
    const details = payload.details as Array<{ truck_id: string }>
    expect(details[0].truck_id).toBe('truck-1')
    expect(payload.fuel).toBeDefined()
    const fuel = payload.fuel as { litres_pumped: number }
    expect(fuel.litres_pumped).toBe(120.5)

    const updatedExpense = await db.expenses.get(expenseId)
    expect(updatedExpense?.sync_state).toBe('synced')
  })

  it('correctly constructs save_expense_transaction payload for DRIVER_EXPENSE_CREATE', async () => {
    const expenseId = 'exp-driver-2'
    const detailId = 'detail-driver-2'
    const expenseTypeId = 'type-toll-1'

    await db.document_blobs.put({
      key: 'toll-slip-key',
      entity_id: expenseId,
      bucket: 'expense-documents',
      storage_path: 'tenant/toll_slip.jpg',
      blob: new Blob(['toll'], { type: 'image/jpeg' }),
      mime_type: 'image/jpeg',
      sync_state: 'synced',
      created_at: new Date().toISOString(),
    })

    const item: SyncQueueItem = {
      op_type: 'DRIVER_EXPENSE_CREATE',
      entity_id: expenseId,
      status: 'pending',
      retry_count: 0,
      last_error: null,
      payload: {
        op: 'DRIVER_EXPENSE_CREATE',
        expenseId,
        detailId,
        expenseTypeId,
        truckId: 'truck-1',
        driverId: 'driver-1',
        expenseDate: '2026-12-13',
        paymentMethod: 'Bank Card',
        amountInclVat: 150.0,
        vatRatePerc: 15,
        blobKeys: {
          slip: 'toll-slip-key',
        },
      },
      created_at: new Date().toISOString(),
    }
    await db.sync_queue.add(item)

    vi.spyOn(storageService, 'ensureUploaded').mockImplementation(async (key) => `tenant/${key}.jpg`)

    let capturedPayload: Record<string, unknown> | null = null
    vi.spyOn(supabase, 'rpc').mockImplementation((fn, args) => {
      if (fn === 'save_expense_transaction') {
        capturedPayload = (args as { p_payload: Record<string, unknown> }).p_payload
        return Promise.resolve({ data: { id: expenseId }, error: null }) as never
      }
      return Promise.resolve({ data: null, error: null }) as never
    })

    await syncService.processSyncQueue()

    expect(await db.sync_queue.count()).toBe(0)
    expect(capturedPayload).toBeDefined()
    const payload = capturedPayload as Record<string, unknown>
    expect(payload.expense_type_id).toBe(expenseTypeId)
    expect(payload.id).toBe(expenseId)
    expect(payload.target_status).toBe('Incomplete')
    expect(payload.payment_method).toBe('Bank Card')
    expect(Array.isArray(payload.details)).toBe(true)
    const details = payload.details as Array<{ amount_incl_vat: number }>
    expect(details[0].amount_incl_vat).toBe(150.0)
  })

  it('pullAllTables only syncs expenses with is_driver_expense = true and cleans up stale non-driver expenses', async () => {
    // Setup driver profile
    await db.user_profile.put({
      key: 'current',
      user_id: 'driver-1',
      username: 'johndoe',
      first_name: 'John',
      last_name: 'Doe',
      email: 'john@example.com',
      mobile_number: '+27123456789',
      trucking_hero_client_id: 'client-1',
      client_name: 'Hero Logistics',
      country_id: 'ZA',
      country_name: 'South Africa',
      currency_symbol: 'R',
      fuel_order_usage: 'Always',
      roles: ['driver'],
      last_synced_at: new Date().toISOString(),
    })

    // Pre-populate an invalid/non-driver expense in Dexie that shouldn't be kept
    await db.expenses.put({
      id: 'stale-non-driver-exp',
      detail_id: 'stale-non-driver-exp',
      expense_number: 999,
      expense_type_id: 'non-driver-type-id',
      is_fuel_order: false,
      truck_id: 'truck-1',
      driver_id: 'driver-1',
      expense_date: '2026-12-10',
      status: 'Complete',
      payment_method: 'Bank Card',
      amount_incl_vat: 500,
      vat_rate_perc: 15,
      supplier_order_number: null,
      supplier_order_doc_url: null,
      slip_doc_url: null,
      location_id: null,
      litres_pumped: null,
      price_per_litre: null,
      odometer_km: null,
      odometer_photo_url: null,
      pump_photo_1_url: null,
      pump_photo_2_url: null,
      sync_state: 'synced',
      updated_on: '2026-12-10T12:00:00Z',
    })

    const driverExpenseTypeId = 'driver-type-toll'

    // Mock supabase calls for pullAllTables
    vi.spyOn(supabase, 'from').mockImplementation((table: string) => {
      const createBuilder = (resolvedData: unknown = []) => {
        const builder: Record<string, unknown> = {}
        const methods = ['select', 'eq', 'gte', 'or', 'in', 'neq', 'order', 'limit']
        for (const m of methods) {
          builder[m] = vi.fn<() => unknown>().mockReturnValue(builder)
        }
        builder.then = (resolve: (val: { data: unknown; error: null }) => void) =>
          resolve({ data: resolvedData, error: null })
        return builder
      }

      if (table === 'expense_type') {
        return createBuilder([
          {
            id: driverExpenseTypeId,
            name: 'Toll Fee',
            system_code: null,
            vat_rate_type: 'standard',
            max_expense_amount: null,
            is_driver_expense: true,
            expense_scope_id: 'Single Truck',
            status: 'active',
            expense_type_truck: [],
          },
        ]) as never
      }

      if (table === 'expense_header') {
        return createBuilder([
          {
            id: 'valid-driver-exp-1',
            expense_number: 101,
            expense_type_id: driverExpenseTypeId,
            driver_id: 'driver-1',
            expense_date: '2026-12-12',
            status: 'Incomplete',
            payment_method: 'Bank Card',
            amount_incl_vat: 120,
            vat_rate_perc: 15,
            supplier_order_number: null,
            supplier_order_doc_url: null,
            slip_doc_url: null,
            updated_on: '2026-12-12T10:00:00Z',
            expense_type: { is_driver_expense: true },
            expense_detail: [
              {
                id: 'detail-1',
                expense_type_id: driverExpenseTypeId,
                truck_id: 'truck-101',
                amount_incl_vat: 120,
              },
            ],
            expense_fuel_detail: [],
          },
        ]) as never
      }

      return createBuilder([]) as never
    })

    await syncService.pullAllTables()

    const allExpenses = await db.expenses.toArray()
    const validExp = allExpenses.find((e) => e.id === 'valid-driver-exp-1')
    expect(validExp).toBeDefined()
    expect(validExp?.truck_id).toBe('truck-101')
    expect(allExpenses.some((e) => e.id === 'stale-non-driver-exp')).toBe(false)
  })

  it('pullAllTables extracts location_id and fuel details when expense_fuel_detail is a single object or an array', async () => {
    // Setup driver profile and location
    await db.user_profile.put({
      key: 'current',
      user_id: 'driver-1',
      username: 'johndoe',
      first_name: 'John',
      last_name: 'Doe',
      email: 'john@example.com',
      mobile_number: '+27123456789',
      trucking_hero_client_id: 'client-1',
      client_name: 'Hero Logistics',
      country_id: 'ZA',
      country_name: 'South Africa',
      currency_symbol: 'R',
      fuel_order_usage: 'Always',
      roles: ['driver'],
      last_synced_at: new Date().toISOString(),
    })

    const fuelLocationId = 'loc-astron-durbanville'
    await db.locations.put({
      id: fuelLocationId,
      name: 'Astron Durbanville',
      type: 'Fuel Station',
      address: '123 Main Rd, Durbanville',
      city: 'Cape Town',
      state_province: 'Western Cape',
      country_id: 'ZA',
      latitude: -33.83,
      longitude: 18.64,
      google_place_id: null,
      notes: null,
      status: 'active',
      location_types: [],
    })

    const fuelExpenseTypeId = 'exp-type-fuel'

    // Mock supabase calls for pullAllTables
    vi.spyOn(supabase, 'from').mockImplementation((table: string) => {
      const createBuilder = (resolvedData: unknown = []) => {
        const builder: Record<string, unknown> = {}
        const methods = ['select', 'eq', 'gte', 'or', 'in', 'neq', 'order', 'limit']
        for (const m of methods) {
          builder[m] = vi.fn<() => unknown>().mockReturnValue(builder)
        }
        builder.then = (resolve: (val: { data: unknown; error: null }) => void) =>
          resolve({ data: resolvedData, error: null })
        return builder
      }

      if (table === 'expense_type') {
        return createBuilder([
          {
            id: fuelExpenseTypeId,
            name: 'Diesel Fuel',
            system_code: 'FUEL',
            vat_rate_type: 'standard',
            max_expense_amount: null,
            is_driver_expense: true,
            expense_scope_id: 'Single Truck',
            status: 'active',
            expense_type_truck: [],
          },
        ]) as never
      }

      if (table === 'expense_header') {
        return createBuilder([
          // Order 1: expense_fuel_detail is a single object (PostgREST 1-to-1 default)
          {
            id: 'fuel-order-object-1',
            expense_number: 11,
            expense_type_id: fuelExpenseTypeId,
            driver_id: 'driver-1',
            expense_date: '2026-12-17',
            status: 'Open Order',
            payment_method: 'Account',
            amount_incl_vat: 0,
            vat_rate_perc: 15,
            supplier_order_number: 'SUP-11',
            supplier_order_doc_url: null,
            slip_doc_url: null,
            updated_on: '2026-12-17T12:00:00Z',
            expense_type: { is_driver_expense: true },
            expense_detail: {
              id: 'detail-obj-1',
              expense_type_id: fuelExpenseTypeId,
              truck_id: 'truck-at001',
              amount_incl_vat: 0,
            },
            expense_fuel_detail: {
              expense_header_id: 'fuel-order-object-1',
              location_id: fuelLocationId,
              litres_pumped: null,
              price_per_litre: null,
              odometer_km: null,
              odometer_photo_url: null,
              pump_photo_1_url: null,
              pump_photo_2_url: null,
            },
          },
          // Order 2: expense_fuel_detail is an array (PostgREST 1-to-many fallback)
          {
            id: 'fuel-order-array-2',
            expense_number: 12,
            expense_type_id: fuelExpenseTypeId,
            driver_id: 'driver-1',
            expense_date: '2026-12-17',
            status: 'Open Order',
            payment_method: 'Account',
            amount_incl_vat: 0,
            vat_rate_perc: 15,
            supplier_order_number: 'SUP-12',
            supplier_order_doc_url: null,
            slip_doc_url: null,
            updated_on: '2026-12-17T13:00:00Z',
            expense_type: { is_driver_expense: true },
            expense_detail: [
              {
                id: 'detail-arr-2',
                expense_type_id: fuelExpenseTypeId,
                truck_id: 'truck-at001',
                amount_incl_vat: 0,
              },
            ],
            expense_fuel_detail: [
              {
                expense_header_id: 'fuel-order-array-2',
                location_id: fuelLocationId,
                litres_pumped: 250.5,
                price_per_litre: 21.5,
                odometer_km: 125000,
                odometer_photo_url: null,
                pump_photo_1_url: null,
                pump_photo_2_url: null,
              },
            ],
          },
        ]) as never
      }

      return createBuilder([]) as never
    })

    await syncService.pullAllTables()

    const orderObj = await db.expenses.get('fuel-order-object-1')
    expect(orderObj).toBeDefined()
    expect(orderObj?.location_id).toBe(fuelLocationId)
    expect(orderObj?.truck_id).toBe('truck-at001')
    expect(orderObj?.is_fuel_order).toBe(true)

    // Verify location name lookup via db.locations
    const locObj = orderObj?.location_id ? await db.locations.get(orderObj.location_id) : null
    expect(locObj?.name).toBe('Astron Durbanville')

    const orderArr = await db.expenses.get('fuel-order-array-2')
    expect(orderArr).toBeDefined()
    expect(orderArr?.location_id).toBe(fuelLocationId)
    expect(orderArr?.litres_pumped).toBe(250.5)
    expect(orderArr?.price_per_litre).toBe(21.5)
    expect(orderArr?.odometer_km).toBe(125000)

    const locArr = orderArr?.location_id ? await db.locations.get(orderArr.location_id) : null
    expect(locArr?.name).toBe('Astron Durbanville')
  })

  it('TRIP_PROGRESSION_UPDATE persists load_doc_url, offload_doc_url, and proof_of_delivery_doc_url to load_order table', async () => {
    const loadId = 'load-doc-urls-test'
    await db.load_orders.put({
      id: loadId,
      load_order_number: 1004,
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
      load_confirmation_number: 'CONF-4',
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
        completedStopId: 'stop-1',
        completedStopSequence: 1,
        nextTripStatusId: 'trip-status-done-pickups',
        nextStopSequence: 2,
        emptyPickupWeightTon: 15.5,
        fullPickupWeightTon: 45.2,
        blobKeys: {
          loadDoc: 'blob-load-key',
          offloadDoc: 'blob-offload-key',
          podDoc: 'blob-pod-key',
        },
      },
      created_at: new Date().toISOString(),
    }
    await db.sync_queue.add(item)

    vi.spyOn(storageService, 'ensureUploaded').mockImplementation(async (key: string) => {
      if (key === 'blob-load-key') return 'tenant/load_doc_1.pdf'
      if (key === 'blob-offload-key') return 'tenant/offload_doc_1.pdf'
      if (key === 'blob-pod-key') return 'tenant/pod_doc_1.pdf'
      return null
    })

    let capturedLoadPayload: Record<string, unknown> | null = null

    vi.spyOn(supabase, 'from').mockImplementation((table: string) => {
      if (table === 'load_order_stop') {
        const chain = {
          eq: vi.fn<() => typeof chain>().mockReturnThis(),
          select: vi.fn<() => Promise<{ data: Array<{ id: string }>; error: null }>>().mockResolvedValue({ data: [{ id: 'stop-1' }], error: null }),
          then: (resolve: (val: unknown) => unknown, reject: (err: unknown) => unknown) =>
            Promise.resolve({ data: [{ id: 'stop-1' }], error: null }).then(resolve, reject),
        }
        return {
          update: vi.fn<() => typeof chain>().mockReturnValue(chain),
        } as never
      }

      if (table === 'load_order') {
        return {
          update: vi.fn<(payload: Record<string, unknown>) => unknown>().mockImplementation((payload: Record<string, unknown>) => {
            capturedLoadPayload = payload
            const chain = {
              eq: vi.fn<() => typeof chain>().mockReturnThis(),
              select: vi.fn<() => Promise<{ data: Array<{ id: string }>; error: null }>>().mockResolvedValue({ data: [{ id: loadId }], error: null }),
              then: (resolve: (val: unknown) => unknown, reject: (err: unknown) => unknown) =>
                Promise.resolve({ data: [{ id: loadId }], error: null }).then(resolve, reject),
            }
            return chain
          }),
        } as never
      }

      return {} as never
    })

    await syncService.processSyncQueue()

    expect(await db.sync_queue.count()).toBe(0)
    expect(capturedLoadPayload).toBeDefined()
    expect(capturedLoadPayload?.load_doc_url).toBe('tenant/load_doc_1.pdf')
    expect(capturedLoadPayload?.offload_doc_url).toBe('tenant/offload_doc_1.pdf')
    expect(capturedLoadPayload?.proof_of_delivery_doc_url).toBe('tenant/pod_doc_1.pdf')
    expect(capturedLoadPayload?.empty_pickup_weight_ton).toBe(15.5)
    expect(capturedLoadPayload?.full_pickup_weight_ton).toBe(45.2)
  })

  it('falls back to (load_order_id, location_sequence_number) when stop ID update matches 0 rows (e.g. after dispatcher load re-save)', async () => {
    const loadId = 'load-fallback-test'
    await db.load_orders.put({
      id: loadId,
      load_order_number: 1005,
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
      load_confirmation_number: 'CONF-5',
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

    const item1: SyncQueueItem = {
      op_type: 'TRIP_PROGRESSION_UPDATE',
      entity_id: loadId,
      status: 'pending',
      retry_count: 0,
      last_error: null,
      payload: {
        op: 'TRIP_PROGRESSION_UPDATE',
        loadOrderId: loadId,
        completedStopId: 'stop-old-uuid-1',
        completedStopSequence: 1,
        nextTripStatusId: 'trip-status-driving',
        nextStopSequence: 2,
      },
      created_at: '2026-12-18T10:00:00.000Z',
    }

    const item2: SyncQueueItem = {
      op_type: 'STOP_QUEUE_UPDATE',
      entity_id: loadId,
      status: 'pending',
      retry_count: 0,
      last_error: null,
      payload: {
        op: 'STOP_QUEUE_UPDATE',
        loadOrderId: loadId,
        stopId: 'stop-old-uuid-2',
        stopSequence: 2,
        queueOrderNumber: 1,
        queueUpdatedOn: new Date().toISOString(),
      },
      created_at: '2026-12-18T10:05:00.000Z',
    }

    await db.sync_queue.bulkAdd([item1, item2])

    const stopUpdateCalls: Array<{ filterCalls: Array<{ method: string; args: unknown[] }> }> = []

    vi.spyOn(supabase, 'from').mockImplementation((table: string) => {
      if (table === 'load_order_stop') {
        return {
          update: vi.fn<() => unknown>().mockImplementation(() => {
            const currentCall = { filterCalls: [] as Array<{ method: string; args: unknown[] }> }
            stopUpdateCalls.push(currentCall)

            const chain = {
              eq: vi.fn<(col: string, val: unknown) => typeof chain>().mockImplementation((col: string, val: unknown) => {
                currentCall.filterCalls.push({ method: 'eq', args: [col, val] })
                return chain
              }),
              select: vi.fn<() => Promise<{ data: Array<{ id: string }>; error: null }>>().mockImplementation(() => {
                // If filtering by ID ('stop-old-uuid-1' or 'stop-old-uuid-2'), return 0 rows to trigger fallback
                const idFilter = currentCall.filterCalls.find((f) => f.args[0] === 'id')
                if (idFilter) {
                  return Promise.resolve({ data: [], error: null })
                }
                return Promise.resolve({ data: [{ id: 'stop-new-uuid' }], error: null })
              }),
              then: (resolve: (val: unknown) => unknown, reject: (err: unknown) => unknown) =>
                Promise.resolve({ data: [{ id: 'stop-new-uuid' }], error: null }).then(resolve, reject),
            }
            return chain
          }),
        } as never
      }

      if (table === 'load_order') {
        const chain = {
          eq: vi.fn<() => typeof chain>().mockReturnThis(),
          select: vi.fn<() => Promise<{ data: Array<{ id: string }>; error: null }>>().mockResolvedValue({ data: [{ id: loadId }], error: null }),
          then: (resolve: (val: unknown) => unknown, reject: (err: unknown) => unknown) =>
            Promise.resolve({ data: [{ id: loadId }], error: null }).then(resolve, reject),
        }
        return {
          update: vi.fn<() => typeof chain>().mockReturnValue(chain),
        } as never
      }

      return {} as never
    })

    await syncService.processSyncQueue()

    expect(await db.sync_queue.count()).toBe(0)

    // Verify TRIP_PROGRESSION_UPDATE fallback was called:
    // Call 1: .eq('id', 'stop-old-uuid-1').select('id') -> returned []
    // Call 2 (fallback): .eq('load_order_id', loadId).eq('location_sequence_number', 1)
    const tripStopFallback = stopUpdateCalls.find((c) =>
      c.filterCalls.some((f) => f.args[0] === 'location_sequence_number' && f.args[1] === 1),
    )
    expect(tripStopFallback).toBeDefined()
    expect(tripStopFallback?.filterCalls).toEqual([
      { method: 'eq', args: ['load_order_id', loadId] },
      { method: 'eq', args: ['location_sequence_number', 1] },
    ])

    // Verify STOP_QUEUE_UPDATE fallback was called:
    // Call 3: .eq('id', 'stop-old-uuid-2').select('id') -> returned []
    // Call 4 (fallback): .eq('load_order_id', loadId).eq('location_sequence_number', 2)
    const queueStopFallback = stopUpdateCalls.find((c) =>
      c.filterCalls.some((f) => f.args[0] === 'location_sequence_number' && f.args[1] === 2),
    )
    expect(queueStopFallback).toBeDefined()
    expect(queueStopFallback?.filterCalls).toEqual([
      { method: 'eq', args: ['load_order_id', loadId] },
      { method: 'eq', args: ['location_sequence_number', 2] },
    ])
  })

  it('handles 0-row load_order update as orphaned record', async () => {
    const loadId = 'load-zero-rows-test'
    await db.load_orders.put({
      id: loadId,
      load_order_number: 1006,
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
      load_confirmation_number: 'CONF-6',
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

    // Mock load_order returning 0 rows from update
    vi.spyOn(supabase, 'from').mockImplementation((table: string) => {
      if (table === 'load_order') {
        const chain = {
          eq: vi.fn<() => typeof chain>().mockReturnThis(),
          select: vi.fn<() => Promise<{ data: Array<{ id: string }>; error: null }>>().mockResolvedValue({ data: [], error: null }),
          then: (resolve: (val: unknown) => unknown, reject: (err: unknown) => unknown) =>
            Promise.resolve({ data: [], error: null }).then(resolve, reject),
        }
        return {
          update: vi.fn<() => typeof chain>().mockReturnValue(chain),
        } as never
      }
      return {} as never
    })

    await syncService.processSyncQueue()

    const queueItem = await db.sync_queue.get(id)
    expect(queueItem?.status).toBe('orphaned')
    expect(queueItem?.last_error).toContain('PGRST116')

    const localRecord = await db.load_orders.get(loadId)
    expect(localRecord?.sync_state).toBe('orphaned')
  })
})
