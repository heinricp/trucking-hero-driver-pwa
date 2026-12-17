import 'fake-indexeddb/auto'
import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { db } from '../db'
import { useTripProgression } from '../composables/useTripProgression'
import { syncService } from '../services/syncService'
import { supabase } from '../lib/supabase'
import type { LoadOrderRow, LoadOrderDriverRow, UserProfileRow, TripStatusRow } from '../types/domain'

describe('Current Load Order Determination & Trip Progression', () => {
  const driverId = '49becfcc-400f-460d-9ea6-359015cf3080'
  const tenantId = 'client-tenant-uuid'

  beforeEach(async () => {
    setActivePinia(createPinia())
    await db.user_profile.clear()
    await db.load_orders.clear()
    await db.load_order_drivers.clear()
    await db.load_order_stops.clear()
    await db.trip_statuses.clear()
    await db.sync_queue.clear()
    await db.document_blobs.clear()

    const profile: UserProfileRow = {
      key: 'current',
      user_id: driverId,
      trucking_hero_client_id: tenantId,
      first_name: 'John',
      last_name: 'Driver',
      username: 'jdriver',
      email: 'driver@test.com',
      contact_number: '123456789',
      role: 'driver',
      truck_id: 'truck-1',
      truck_registration_number: 'TRUCK-01',
      contractor_id: null,
      is_client_contractor: false,
      is_driver: true,
      is_manager: false,
      is_admin: false,
      is_controller: false,
      is_fin_admin: false,
    }
    await db.user_profile.put(profile)

    const statuses: TripStatusRow[] = [
      { id: 'ts-1', name: 'Trip not started', sort_order: 1 },
      { id: 'ts-2', name: 'Driving', sort_order: 2 },
      { id: 'ts-3', name: 'At Pickup location', sort_order: 3 },
      { id: 'ts-4', name: 'At Dropoff location', sort_order: 4 },
      { id: 'ts-5', name: 'Done with trip', sort_order: 5 },
    ]
    await db.trip_statuses.bulkPut(statuses)
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('selects lowest load_order_number when multiple unstarted loads are assigned', async () => {
    // Load 7 has a UUID that is alphabetically earlier than Load 4 to reproduce Dexie primary-key order
    const load7Id = '00000000-0000-0000-0000-000000000007'
    const load4Id = 'ffffffff-ffff-ffff-ffff-ffffffff0004'

    const load7: LoadOrderRow = {
      id: load7Id,
      load_order_number: 7,
      trucking_hero_client_id: tenantId,
      master_client_id: 'client-1',
      commodity_id: null,
      truck_id: 'truck-1',
      load_order_status_id: 'status-accepted',
      load_order_status_name: 'Accepted',
      trip_status_id: 'ts-1',
      trip_status_name: 'Trip not started',
      current_stop_sequence: 1,
      is_current_load: false,
      load_confirmation_number: 'CONF-7',
      truck_stop_order_doc_url: null,
      load_doc_url: null,
      offload_doc_url: null,
      proof_of_delivery_doc_url: null,
      proof_of_delivery_number: null,
      empty_pickup_weight_ton: null,
      full_pickup_weight_ton: null,
      empty_dropoff_weight_ton: null,
      full_dropoff_weight_ton: null,
      sync_state: 'synced',
      updated_on: new Date().toISOString(),
    }

    const load4: LoadOrderRow = {
      id: load4Id,
      load_order_number: 4,
      trucking_hero_client_id: tenantId,
      master_client_id: 'client-1',
      commodity_id: null,
      truck_id: 'truck-1',
      load_order_status_id: 'status-accepted',
      load_order_status_name: 'Accepted',
      trip_status_id: 'ts-1',
      trip_status_name: 'Trip not started',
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
      sync_state: 'synced',
      updated_on: new Date().toISOString(),
    }

    await db.load_orders.bulkPut([load7, load4])

    const driverLinks: LoadOrderDriverRow[] = [
      { id: 'dlink-7', load_order_id: load7Id, driver_id: driverId, is_takeover_driver: false },
      { id: 'dlink-4', load_order_id: load4Id, driver_id: driverId, is_takeover_driver: false },
    ]
    await db.load_order_drivers.bulkPut(driverLinks)

    const progression = useTripProgression()
    await progression.refresh()

    expect(progression.currentLoad.value).not.toBeNull()
    expect(progression.currentLoad.value?.id).toBe(load4Id)
    expect(progression.currentLoad.value?.load_order_number).toBe(4)
  })

  it('prioritizes an in-progress trip over an unstarted trip with a lower load_order_number', async () => {
    const load4Id = 'load-4-id'
    const load7Id = 'load-7-id'

    // Load 4: Trip not started, is_current_load: false
    const load4: LoadOrderRow = {
      id: load4Id,
      load_order_number: 4,
      trucking_hero_client_id: tenantId,
      master_client_id: 'client-1',
      commodity_id: null,
      truck_id: 'truck-1',
      load_order_status_id: 'status-accepted',
      load_order_status_name: 'Accepted',
      trip_status_id: 'ts-1',
      trip_status_name: 'Trip not started',
      current_stop_sequence: 1,
      is_current_load: false,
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
      sync_state: 'synced',
      updated_on: new Date().toISOString(),
    }

    // Load 7: In progress ("Driving"), is_current_load: true
    const load7: LoadOrderRow = {
      id: load7Id,
      load_order_number: 7,
      trucking_hero_client_id: tenantId,
      master_client_id: 'client-1',
      commodity_id: null,
      truck_id: 'truck-1',
      load_order_status_id: 'status-accepted',
      load_order_status_name: 'Accepted',
      trip_status_id: 'ts-2',
      trip_status_name: 'Driving',
      current_stop_sequence: 1,
      is_current_load: true,
      load_confirmation_number: 'CONF-7',
      truck_stop_order_doc_url: null,
      load_doc_url: null,
      offload_doc_url: null,
      proof_of_delivery_doc_url: null,
      proof_of_delivery_number: null,
      empty_pickup_weight_ton: null,
      full_pickup_weight_ton: null,
      empty_dropoff_weight_ton: null,
      full_dropoff_weight_ton: null,
      sync_state: 'synced',
      updated_on: new Date().toISOString(),
    }

    await db.load_orders.bulkPut([load4, load7])

    const driverLinks: LoadOrderDriverRow[] = [
      { id: 'dlink-4', load_order_id: load4Id, driver_id: driverId, is_takeover_driver: false },
      { id: 'dlink-7', load_order_id: load7Id, driver_id: driverId, is_takeover_driver: false },
    ]
    await db.load_order_drivers.bulkPut(driverLinks)

    const progression = useTripProgression()
    await progression.refresh()

    expect(progression.currentLoad.value?.id).toBe(load7Id)
    expect(progression.currentLoad.value?.load_order_number).toBe(7)
  })

  it('promotes the next load on the truck to is_current_load = true on offline trip completion', async () => {
    const load4Id = 'load-4-id'
    const load7Id = 'load-7-id'

    const load4: LoadOrderRow = {
      id: load4Id,
      load_order_number: 4,
      trucking_hero_client_id: tenantId,
      master_client_id: 'client-1',
      commodity_id: null,
      truck_id: 'truck-1',
      load_order_status_id: 'status-accepted',
      load_order_status_name: 'Accepted',
      trip_status_id: 'ts-4',
      trip_status_name: 'At Dropoff location',
      current_stop_sequence: 2,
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
      sync_state: 'synced',
      updated_on: new Date().toISOString(),
    }

    const load7: LoadOrderRow = {
      id: load7Id,
      load_order_number: 7,
      trucking_hero_client_id: tenantId,
      master_client_id: 'client-1',
      commodity_id: null,
      truck_id: 'truck-1',
      load_order_status_id: 'status-accepted',
      load_order_status_name: 'Accepted',
      trip_status_id: 'ts-1',
      trip_status_name: 'Trip not started',
      current_stop_sequence: 1,
      is_current_load: false,
      load_confirmation_number: 'CONF-7',
      truck_stop_order_doc_url: null,
      load_doc_url: null,
      offload_doc_url: null,
      proof_of_delivery_doc_url: null,
      proof_of_delivery_number: null,
      empty_pickup_weight_ton: null,
      full_pickup_weight_ton: null,
      empty_dropoff_weight_ton: null,
      full_dropoff_weight_ton: null,
      sync_state: 'synced',
      updated_on: new Date().toISOString(),
    }

    await db.load_orders.bulkPut([load4, load7])

    await db.load_order_stops.bulkPut([
      {
        id: 'stop-4-dropoff',
        load_order_id: load4Id,
        stop_type_id: 'st-dropoff',
        stop_type_code: 'DROPOFF',
        location_id: 'loc-1',
        location_sequence_number: 2,
        scheduled_date: null,
        scheduled_time: null,
        alternative_route_url: null,
        queue_order_number: null,
        queue_updated_on: null,
        is_completed: false,
        completed_on: null,
      },
    ])

    await db.load_order_drivers.bulkPut([
      { id: 'dlink-4', load_order_id: load4Id, driver_id: driverId, is_takeover_driver: false },
      { id: 'dlink-7', load_order_id: load7Id, driver_id: driverId, is_takeover_driver: false },
    ])

    const progression = useTripProgression()
    await progression.refresh()

    expect(progression.currentLoad.value?.id).toBe(load4Id)

    // Complete dropoff phase for load 4
    const offloadBlob = new Blob(['offload'], { type: 'application/pdf' })
    const podBlob = new Blob(['pod'], { type: 'application/pdf' })

    await progression.completeDropoffPhase({
      offloadDocBlob: offloadBlob,
      podDocBlob: podBlob,
      podNumber: 'POD-4444',
      emptyWeightTon: 15.2,
      fullWeightTon: 42.1,
    })

    // Load 4 should now be Done with trip and is_current_load = false
    const updatedLoad4 = await db.load_orders.get(load4Id)
    expect(updatedLoad4?.trip_status_name).toBe('Done with trip')
    expect(updatedLoad4?.is_current_load).toBe(false)

    // Load 7 should be promoted to is_current_load = true
    const updatedLoad7 = await db.load_orders.get(load7Id)
    expect(updatedLoad7?.is_current_load).toBe(true)

    // progression currentLoad should now be Load 7
    expect(progression.currentLoad.value?.id).toBe(load7Id)
    expect(progression.currentLoad.value?.load_order_number).toBe(7)
  })

  function createMockQuery(data: unknown = []) {
    const query: Record<string, unknown> = {}
    const methods = ['select', 'eq', 'neq', 'gte', 'or', 'in']
    for (const m of methods) {
      query[m] = vi.fn<() => typeof query>().mockImplementation(() => query)
    }
    query.then = (resolve: (val: { data: unknown; error: null }) => void) =>
      resolve({ data, error: null })
    return query
  }

  it('syncService sets is_current_load = true only for load in truck_current_load_view', async () => {
    const load4Id = 'sync-load-4'
    const load7Id = 'sync-load-7'

    const mockLoadOrders = [
      {
        id: load7Id,
        load_order_number: 7,
        trucking_hero_client_id: tenantId,
        master_client_id: 'client-1',
        commodity_id: null,
        truck_id: 'truck-1',
        load_order_status_id: 'status-accepted',
        load_order_status: { name: 'Accepted' },
        trip_status_id: 'ts-1',
        trip_status: { name: 'Trip not started' },
        current_stop_sequence: 1,
        load_confirmation_number: 'CONF-7',
        truck_stop_order_doc_url: null,
        load_doc_url: null,
        offload_doc_url: null,
        proof_of_delivery_doc_url: null,
        proof_of_delivery_number: null,
        empty_pickup_weight_ton: null,
        full_pickup_weight_ton: null,
        empty_dropoff_weight_ton: null,
        full_dropoff_weight_ton: null,
        updated_on: new Date().toISOString(),
        load_order_stop: [],
        load_order_driver: [{ id: 'dlink-7', driver_id: driverId, is_takeover_driver: false }],
        load_order_message: [],
      },
      {
        id: load4Id,
        load_order_number: 4,
        trucking_hero_client_id: tenantId,
        master_client_id: 'client-1',
        commodity_id: null,
        truck_id: 'truck-1',
        load_order_status_id: 'status-accepted',
        load_order_status: { name: 'Accepted' },
        trip_status_id: 'ts-1',
        trip_status: { name: 'Trip not started' },
        current_stop_sequence: 1,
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
        updated_on: new Date().toISOString(),
        load_order_stop: [],
        load_order_driver: [{ id: 'dlink-4', driver_id: driverId, is_takeover_driver: false }],
        load_order_message: [],
      },
    ]

    vi.spyOn(supabase, 'from').mockImplementation((table: string) => {
      if (table === 'trip_status') {
        return createMockQuery([
          { id: 'ts-1', name: 'Trip not started', display_order: 1, status: 'active' },
          { id: 'ts-5', name: 'Done with trip', display_order: 5, status: 'active' },
        ]) as unknown as ReturnType<typeof supabase.from>
      }

      if (table === 'truck_current_load_view') {
        return createMockQuery([
          { load_order_id: load4Id, is_current_load: true },
        ]) as unknown as ReturnType<typeof supabase.from>
      }

      if (table === 'load_order') {
        return createMockQuery(mockLoadOrders) as unknown as ReturnType<typeof supabase.from>
      }

      return createMockQuery([]) as unknown as ReturnType<typeof supabase.from>
    })

    await syncService.pullAllTables()

    const dbLoad4 = await db.load_orders.get(load4Id)
    const dbLoad7 = await db.load_orders.get(load7Id)

    expect(dbLoad4?.is_current_load).toBe(true)
    expect(dbLoad7?.is_current_load).toBe(false)
  })

  it('syncService falls back to local ranking when truck_current_load_view is empty', async () => {
    const load4Id = 'sync-load-4-fallback'
    const load7Id = 'sync-load-7-fallback'

    const mockLoadOrders = [
      {
        id: load7Id,
        load_order_number: 7,
        trucking_hero_client_id: tenantId,
        master_client_id: 'client-1',
        commodity_id: null,
        truck_id: 'truck-1',
        load_order_status_id: 'status-accepted',
        load_order_status: { name: 'Accepted' },
        trip_status_id: 'ts-1',
        trip_status: { name: 'Trip not started' },
        current_stop_sequence: 1,
        load_confirmation_number: 'CONF-7',
        truck_stop_order_doc_url: null,
        load_doc_url: null,
        offload_doc_url: null,
        proof_of_delivery_doc_url: null,
        proof_of_delivery_number: null,
        empty_pickup_weight_ton: null,
        full_pickup_weight_ton: null,
        empty_dropoff_weight_ton: null,
        full_dropoff_weight_ton: null,
        updated_on: new Date().toISOString(),
        load_order_stop: [],
        load_order_driver: [{ id: 'dlink-7', driver_id: driverId, is_takeover_driver: false }],
        load_order_message: [],
      },
      {
        id: load4Id,
        load_order_number: 4,
        trucking_hero_client_id: tenantId,
        master_client_id: 'client-1',
        commodity_id: null,
        truck_id: 'truck-1',
        load_order_status_id: 'status-accepted',
        load_order_status: { name: 'Accepted' },
        trip_status_id: 'ts-1',
        trip_status: { name: 'Trip not started' },
        current_stop_sequence: 1,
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
        updated_on: new Date().toISOString(),
        load_order_stop: [],
        load_order_driver: [{ id: 'dlink-4', driver_id: driverId, is_takeover_driver: false }],
        load_order_message: [],
      },
    ]

    vi.spyOn(supabase, 'from').mockImplementation((table: string) => {
      if (table === 'trip_status') {
        return createMockQuery([
          { id: 'ts-1', name: 'Trip not started', display_order: 1, status: 'active' },
          { id: 'ts-5', name: 'Done with trip', display_order: 5, status: 'active' },
        ]) as unknown as ReturnType<typeof supabase.from>
      }

      if (table === 'truck_current_load_view') {
        // Return empty view data to trigger fallback
        return createMockQuery([]) as unknown as ReturnType<typeof supabase.from>
      }

      if (table === 'load_order') {
        return createMockQuery(mockLoadOrders) as unknown as ReturnType<typeof supabase.from>
      }

      return createMockQuery([]) as unknown as ReturnType<typeof supabase.from>
    })

    await syncService.pullAllTables()

    const dbLoad4 = await db.load_orders.get(load4Id)
    const dbLoad7 = await db.load_orders.get(load7Id)

    // Load 4 should have won local ranking (load_order_number 4 vs 7)
    expect(dbLoad4?.is_current_load).toBe(true)
    expect(dbLoad7?.is_current_load).toBe(false)
  })
})
