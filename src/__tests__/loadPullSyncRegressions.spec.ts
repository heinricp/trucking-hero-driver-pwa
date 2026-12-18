import { describe, it, expect, beforeEach, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createRouter, createMemoryHistory } from 'vue-router'
import { db } from '../db'
import { syncService } from '../services/syncService'
import { useTripProgression } from '../composables/useTripProgression'
import HomeView from '../views/HomeView.vue'
import { routes } from '../router'
import { supabase } from '../lib/supabase'

describe('Load Pull Sync Regressions', () => {
  beforeEach(async () => {
    setActivePinia(createPinia())
    await Promise.all(db.tables.map((t) => t.clear()))

    await db.user_profile.put({
      key: 'current',
      user_id: 'driver-123',
      trucking_hero_client_id: 'client-abc',
      tenant_name: 'Client ABC',
      country_id: 'country-za',
      fuel_order_usage: 'Required',
      roles: ['driver'],
      username: 'johndoe',
      first_name: 'John',
      last_name: 'Doe',
      full_name: 'John Doe',
      email: 'john@example.com',
      synced_at: new Date().toISOString(),
    })
  })

  it('syncs active loads older than 30 days and only caps completed loads at 30 days', async () => {
    const sixtyDaysAgo = new Date(Date.now() - 60 * 24 * 60 * 60 * 1000).toISOString()
    const fortyFiveDaysAgo = new Date(Date.now() - 45 * 24 * 60 * 60 * 1000).toISOString()
    const tenDaysAgo = new Date(Date.now() - 10 * 24 * 60 * 60 * 1000).toISOString()

    // Mock Reference Lookups (Wave 1)
    const mockTripStatuses = [
      { id: 'ts-1', name: 'Trip not started', display_order: 1, status: 'active' },
      { id: 'ts-2', name: 'Driving', display_order: 2, status: 'active' },
      { id: 'ts-3', name: 'Waiting', display_order: 3, status: 'active' },
      { id: 'ts-4', name: 'Busy loading', display_order: 4, status: 'active' },
      { id: 'ts-5', name: 'Done with pickups', display_order: 5, status: 'active' },
      { id: 'ts-6', name: 'Busy offloading', display_order: 6, status: 'active' },
      { id: 'ts-7', name: 'Done with trip', display_order: 7, status: 'active' },
    ]

    const mockStopTypes = [
      { id: 'st-pickup', code: 'PICKUP', name: 'Pick Up', status: 'active' },
      { id: 'st-dropoff', code: 'DROPOFF', name: 'Drop Off', status: 'active' },
    ]

    // Mock Load Orders (Wave 2)
    const mockLoadOrders = [
      // 1. Active load older than 30 days (60 days old)
      {
        id: 'load-active-old',
        load_order_number: 101,
        trucking_hero_client_id: 'client-abc',
        master_client_id: 'client-xyz',
        commodity_id: null,
        truck_id: 'truck-1',
        load_order_status_id: 'los-1',
        load_order_status: { name: 'Accepted' },
        trip_status_id: 'ts-2',
        trip_status: { name: 'Driving' },
        current_stop_sequence: 1,
        load_confirmation_number: 'LC-101',
        truck_stop_order_doc_url: null,
        load_doc_url: null,
        offload_doc_url: null,
        proof_of_delivery_doc_url: null,
        proof_of_delivery_number: null,
        empty_pickup_weight_ton: null,
        full_pickup_weight_ton: null,
        empty_dropoff_weight_ton: null,
        full_dropoff_weight_ton: null,
        updated_on: sixtyDaysAgo,
        load_order_stop: [
          {
            id: 'stop-101',
            load_order_id: 'load-active-old',
            stop_type_id: 'st-pickup',
            trip_stop_type: { code: 'PICKUP' },
            location_id: 'loc-1',
            location_sequence_number: 1,
            scheduled_date: '2026-10-15',
            scheduled_time: '08:00',
            alternative_route_url: null,
            queue_order_number: null,
            queue_updated_on: null,
            is_completed: false,
            completed_on: null,
          },
        ],
        load_order_driver: [
          {
            id: 'lod-101-a',
            load_order_id: 'load-active-old',
            driver_id: 'driver-123',
            is_takeover_driver: false,
          },
          {
            id: 'lod-101-b',
            load_order_id: 'load-active-old',
            driver_id: 'driver-999',
            is_takeover_driver: true,
          },
        ],
        load_order_message: [],
      },
      // 2. Active load older than 30 days (45 days old)
      {
        id: 'load-unstarted-old',
        load_order_number: 102,
        trucking_hero_client_id: 'client-abc',
        master_client_id: 'client-xyz',
        commodity_id: null,
        truck_id: 'truck-1',
        load_order_status_id: 'los-1',
        load_order_status: { name: 'Accepted' },
        trip_status_id: 'ts-1',
        trip_status: { name: 'Trip not started' },
        current_stop_sequence: 1,
        load_confirmation_number: 'LC-102',
        truck_stop_order_doc_url: null,
        load_doc_url: null,
        offload_doc_url: null,
        proof_of_delivery_doc_url: null,
        proof_of_delivery_number: null,
        empty_pickup_weight_ton: null,
        full_pickup_weight_ton: null,
        empty_dropoff_weight_ton: null,
        full_dropoff_weight_ton: null,
        updated_on: fortyFiveDaysAgo,
        load_order_stop: [],
        load_order_driver: [
          {
            id: 'lod-102',
            load_order_id: 'load-unstarted-old',
            driver_id: 'driver-123',
            is_takeover_driver: false,
          },
        ],
        load_order_message: [],
      },
      // 3. Completed load within 30 days (10 days old)
      {
        id: 'load-done-recent',
        load_order_number: 103,
        trucking_hero_client_id: 'client-abc',
        master_client_id: 'client-xyz',
        commodity_id: null,
        truck_id: 'truck-1',
        load_order_status_id: 'los-1',
        load_order_status: { name: 'Accepted' },
        trip_status_id: 'ts-7',
        trip_status: { name: 'Done with trip' },
        current_stop_sequence: 1,
        load_confirmation_number: 'LC-103',
        truck_stop_order_doc_url: null,
        load_doc_url: null,
        offload_doc_url: null,
        proof_of_delivery_doc_url: null,
        proof_of_delivery_number: 'POD-103',
        empty_pickup_weight_ton: null,
        full_pickup_weight_ton: null,
        empty_dropoff_weight_ton: null,
        full_dropoff_weight_ton: null,
        updated_on: tenDaysAgo,
        load_order_stop: [],
        load_order_driver: [
          {
            id: 'lod-103',
            load_order_id: 'load-done-recent',
            driver_id: 'driver-123',
            is_takeover_driver: false,
          },
        ],
        load_order_message: [],
      },
    ]

    interface MockQueryChain {
      select: () => MockQueryChain
      eq: () => MockQueryChain
      neq: () => MockQueryChain
      gte: () => MockQueryChain
      or: () => MockQueryChain
      single: () => Promise<{ data: unknown; error: null }>
      then: <TResult1 = { data: unknown; error: null }, TResult2 = never>(
        onfulfilled?: ((value: { data: unknown; error: null }) => TResult1 | PromiseLike<TResult1>) | null,
        onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
      ) => Promise<TResult1 | TResult2>
    }

    function createQueryChain(data: unknown): MockQueryChain {
      const chain: MockQueryChain = {
        select: () => chain,
        eq: () => chain,
        neq: () => chain,
        gte: () => chain,
        or: () => chain,
        single: () => Promise.resolve({ data, error: null }),
        then: (resolve, reject) => Promise.resolve({ data, error: null }).then(resolve, reject),
      }
      return chain
    }

    vi.spyOn(supabase, 'from').mockImplementation((table: string) => {
      if (table === 'trip_status') {
        return createQueryChain(mockTripStatuses) as never
      }
      if (table === 'trip_stop_type') {
        return createQueryChain(mockStopTypes) as never
      }
      if (table === 'truck_current_load_view') {
        return createQueryChain([{ load_order_id: 'load-active-old' }]) as never
      }
      if (table === 'load_order') {
        return createQueryChain(mockLoadOrders) as never
      }
      return createQueryChain([]) as never
    })

    // Execute pullAllTables
    await syncService.pullAllTables()

    // Assert that active loads older than 30 days are preserved in Dexie
    const allLoads = await db.load_orders.toArray()
    expect(allLoads).toHaveLength(3)

    const activeOld = await db.load_orders.get('load-active-old')
    expect(activeOld).toBeDefined()
    expect(activeOld?.trip_status_name).toBe('Driving')
    expect(activeOld?.is_current_load).toBe(true)

    const unstartedOld = await db.load_orders.get('load-unstarted-old')
    expect(unstartedOld).toBeDefined()
    expect(unstartedOld?.trip_status_name).toBe('Trip not started')

    const doneRecent = await db.load_orders.get('load-done-recent')
    expect(doneRecent).toBeDefined()
    expect(doneRecent?.trip_status_name).toBe('Done with trip')
    expect(doneRecent?.is_current_load).toBe(false)
  })

  it('preserves all load_order_driver rows (including takeover drivers) and enables driver handover', async () => {
    // Seed reference data
    await db.trip_statuses.bulkPut([
      { id: 'ts-1', name: 'Trip not started', sort_order: 1, status: 'active' },
      { id: 'ts-2', name: 'Driving', sort_order: 2, status: 'active' },
      { id: 'ts-7', name: 'Done with trip', sort_order: 7, status: 'active' },
    ])
    await db.trucks.put({
      id: 'truck-1',
      name: 'Truck 1',
      registration_number: 'CA 777-888',
      fuel_tank_capacity_litre: 500,
      max_range_per_tank_km: 1500,
      prior_max_odometer_km: null,
      status: 'active',
    })

    // Seed load with primary + takeover driver
    await db.load_orders.put({
      id: 'load-takeover-test',
      load_order_number: 4001,
      trucking_hero_client_id: 'client-abc',
      master_client_id: 'client-xyz',
      commodity_id: null,
      truck_id: 'truck-1',
      load_order_status_id: 'los-1',
      load_order_status_name: 'Accepted',
      trip_status_id: 'ts-2',
      trip_status_name: 'Driving',
      current_stop_sequence: 1,
      is_current_load: true,
      load_confirmation_number: 'LC-4001',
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
    })

    await db.load_order_drivers.bulkPut([
      {
        id: 'lod-primary',
        load_order_id: 'load-takeover-test',
        driver_id: 'driver-123',
        is_takeover_driver: false,
      },
      {
        id: 'lod-takeover',
        load_order_id: 'load-takeover-test',
        driver_id: 'driver-takeover-999',
        is_takeover_driver: true,
      },
    ])

    const progression = useTripProgression()
    await progression.refresh()

    // Assert hasTakeoverDriver is true
    expect(progression.hasTakeoverDriver.value).toBe(true)

    // Mount HomeView and verify Change Driver button is enabled
    const router = createRouter({
      history: createMemoryHistory(),
      routes,
    })
    const wrapper = mount(HomeView, {
      global: {
        plugins: [router],
        stubs: {
          BrandLogo: true,
          QueueUpdateModal: true,
        },
      },
    })

    await new Promise((r) => setTimeout(r, 150))
    await flushPromises()

    const changeDriverBtn = wrapper.findAll('.action-btn').find((btn) => btn.text().includes('Change Driver'))
    expect(changeDriverBtn).toBeDefined()
    expect(changeDriverBtn!.attributes('disabled')).toBeUndefined()
  })

  it('removes obsolete load_order_stops and drivers when dispatcher edits a load order (regenerating stop UUIDs)', async () => {
    // 1. Seed initial load with v1 stops and drivers
    await db.trip_statuses.bulkPut([
      { id: 'ts-1', name: 'Trip not started', sort_order: 1, status: 'active' },
      { id: 'ts-2', name: 'Driving', sort_order: 2, status: 'active' },
      { id: 'ts-4', name: 'Busy loading', sort_order: 4, status: 'active' },
      { id: 'ts-5', name: 'Done with pickups', sort_order: 5, status: 'active' },
      { id: 'ts-7', name: 'Done with trip', sort_order: 7, status: 'active' },
    ])

    await db.load_orders.put({
      id: 'load-4',
      load_order_number: 4,
      trucking_hero_client_id: 'client-abc',
      master_client_id: 'client-xyz',
      commodity_id: null,
      truck_id: 'truck-1',
      load_order_status_id: 'los-1',
      load_order_status_name: 'Accepted',
      trip_status_id: 'ts-2',
      trip_status_name: 'Driving',
      current_stop_sequence: 1,
      is_current_load: true,
      load_confirmation_number: 'LC-4',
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
      updated_on: '2026-12-18T08:00:00Z',
    })

    await db.load_order_stops.bulkPut([
      {
        id: 'stop-v1-pickup',
        load_order_id: 'load-4',
        stop_type_id: 'st-pickup',
        stop_type_code: 'PICKUP',
        location_id: 'loc-pickup-1',
        location_sequence_number: 1,
        scheduled_date: '2026-12-18',
        scheduled_time: '08:00',
        alternative_route_url: null,
        queue_order_number: null,
        queue_updated_on: null,
        is_completed: false,
        completed_on: null,
      },
      {
        id: 'stop-v1-dropoff',
        load_order_id: 'load-4',
        stop_type_id: 'st-dropoff',
        stop_type_code: 'DROPOFF',
        location_id: 'loc-dropoff-1',
        location_sequence_number: 2,
        scheduled_date: '2026-12-18',
        scheduled_time: '14:00',
        alternative_route_url: null,
        queue_order_number: null,
        queue_updated_on: null,
        is_completed: false,
        completed_on: null,
      },
    ])

    await db.load_order_drivers.put({
      id: 'lod-v1',
      load_order_id: 'load-4',
      driver_id: 'driver-123',
      is_takeover_driver: false,
    })

    // 2. Dispatcher edits the load order: Supabase returns fresh stops and drivers with new UUIDs
    const mockSupabaseLoad4Edited = [
      {
        id: 'load-4',
        load_order_number: 4,
        trucking_hero_client_id: 'client-abc',
        master_client_id: 'client-xyz',
        commodity_id: null,
        truck_id: 'truck-1',
        load_order_status_id: 'los-1',
        load_order_status: { name: 'Accepted' },
        trip_status_id: 'ts-2',
        trip_status: { name: 'Driving' },
        current_stop_sequence: 1,
        load_confirmation_number: 'LC-4',
        truck_stop_order_doc_url: null,
        load_doc_url: null,
        offload_doc_url: null,
        proof_of_delivery_doc_url: null,
        proof_of_delivery_number: null,
        empty_pickup_weight_ton: null,
        full_pickup_weight_ton: null,
        empty_dropoff_weight_ton: null,
        full_dropoff_weight_ton: null,
        updated_on: '2026-12-18T09:00:00Z',
        load_order_stop: [
          {
            id: 'stop-v2-pickup',
            load_order_id: 'load-4',
            stop_type_id: 'st-pickup',
            trip_stop_type: { code: 'PICKUP' },
            location_id: 'loc-pickup-1',
            location_sequence_number: 1,
            scheduled_date: '2026-12-18',
            scheduled_time: '08:00',
            alternative_route_url: null,
            queue_order_number: null,
            queue_updated_on: null,
            is_completed: false,
            completed_on: null,
          },
          {
            id: 'stop-v2-dropoff',
            load_order_id: 'load-4',
            stop_type_id: 'st-dropoff',
            trip_stop_type: { code: 'DROPOFF' },
            location_id: 'loc-dropoff-1',
            location_sequence_number: 2,
            scheduled_date: '2026-12-18',
            scheduled_time: '14:00',
            alternative_route_url: null,
            queue_order_number: null,
            queue_updated_on: null,
            is_completed: false,
            completed_on: null,
          },
        ],
        load_order_driver: [
          {
            id: 'lod-v2',
            load_order_id: 'load-4',
            driver_id: 'driver-123',
            is_takeover_driver: false,
          },
        ],
        load_order_message: [],
      },
    ]

    interface MockQueryChain {
      select: () => MockQueryChain
      eq: () => MockQueryChain
      neq: () => MockQueryChain
      gte: () => MockQueryChain
      or: () => MockQueryChain
      single: () => Promise<{ data: unknown; error: null }>
      then: <TResult1 = { data: unknown; error: null }, TResult2 = never>(
        onfulfilled?: ((value: { data: unknown; error: null }) => TResult1 | PromiseLike<TResult1>) | null,
        onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
      ) => Promise<TResult1 | TResult2>
    }

    function createQueryChain(data: unknown): MockQueryChain {
      const chain: MockQueryChain = {
        select: () => chain,
        eq: () => chain,
        neq: () => chain,
        gte: () => chain,
        or: () => chain,
        single: () => Promise.resolve({ data, error: null }),
        then: (resolve, reject) => Promise.resolve({ data, error: null }).then(resolve, reject),
      }
      return chain
    }

    vi.spyOn(supabase, 'from').mockImplementation((table: string) => {
      if (table === 'load_order') {
        return createQueryChain(mockSupabaseLoad4Edited) as never
      }
      return createQueryChain([]) as never
    })

    await syncService.pullAllTables()

    // 3. Verify that obsolete stop UUIDs (stop-v1-pickup, stop-v1-dropoff) were removed from Dexie
    const allStops = await db.load_order_stops.where('load_order_id').equals('load-4').toArray()
    expect(allStops).toHaveLength(2)
    expect(allStops.map((s) => s.id).sort()).toEqual(['stop-v2-dropoff', 'stop-v2-pickup'])

    const allDrivers = await db.load_order_drivers.where('load_order_id').equals('load-4').toArray()
    expect(allDrivers).toHaveLength(1)
    expect(allDrivers[0].id).toBe('lod-v2')
  })

  it('removes stale local synced loads that are no longer returned, while preserving loads with pending queue mutations', async () => {
    // 1. Seed two synced local loads: one stale, one with pending sync mutation
    await db.load_orders.bulkPut([
      {
        id: 'load-stale',
        load_order_number: 10,
        trucking_hero_client_id: 'client-abc',
        master_client_id: 'client-xyz',
        commodity_id: null,
        truck_id: 'truck-1',
        load_order_status_id: 'los-1',
        load_order_status_name: 'Accepted',
        trip_status_id: 'ts-2',
        trip_status_name: 'Driving',
        current_stop_sequence: 1,
        is_current_load: false,
        load_confirmation_number: 'LC-10',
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
        updated_on: '2026-12-18T08:00:00Z',
      },
      {
        id: 'load-pending',
        load_order_number: 20,
        trucking_hero_client_id: 'client-abc',
        master_client_id: 'client-xyz',
        commodity_id: null,
        truck_id: 'truck-1',
        load_order_status_id: 'los-1',
        load_order_status_name: 'Accepted',
        trip_status_id: 'ts-4',
        trip_status_name: 'Busy loading',
        current_stop_sequence: 1,
        is_current_load: true,
        load_confirmation_number: 'LC-20',
        truck_stop_order_doc_url: null,
        load_doc_url: null,
        offload_doc_url: null,
        proof_of_delivery_doc_url: null,
        proof_of_delivery_number: null,
        empty_pickup_weight_ton: null,
        full_pickup_weight_ton: null,
        empty_dropoff_weight_ton: null,
        full_dropoff_weight_ton: null,
        sync_state: 'pending_update',
        updated_on: '2026-12-18T08:30:00Z',
      },
    ])

    await db.load_order_stops.bulkPut([
      {
        id: 'stop-stale-1',
        load_order_id: 'load-stale',
        stop_type_id: 'st-pickup',
        stop_type_code: 'PICKUP',
        location_id: 'loc-1',
        location_sequence_number: 1,
        scheduled_date: '2026-12-18',
        scheduled_time: '08:00',
        alternative_route_url: null,
        queue_order_number: null,
        queue_updated_on: null,
        is_completed: false,
        completed_on: null,
      },
      {
        id: 'stop-pending-1',
        load_order_id: 'load-pending',
        stop_type_id: 'st-pickup',
        stop_type_code: 'PICKUP',
        location_id: 'loc-2',
        location_sequence_number: 1,
        scheduled_date: '2026-12-18',
        scheduled_time: '08:00',
        alternative_route_url: null,
        queue_order_number: null,
        queue_updated_on: null,
        is_completed: false,
        completed_on: null,
      },
    ])

    await db.sync_queue.put({
      op_type: 'TRIP_PROGRESSION_UPDATE',
      entity_id: 'load-pending',
      payload: {
        op: 'TRIP_PROGRESSION_UPDATE',
        loadOrderId: 'load-pending',
        nextTripStatusId: 'ts-4',
        nextStopSequence: 1,
      },
      status: 'pending',
      retry_count: 0,
      created_at: new Date().toISOString(),
    })

    // Mock Supabase returning a completely new load 'load-active-new'
    const mockSupabaseLoads = [
      {
        id: 'load-active-new',
        load_order_number: 30,
        trucking_hero_client_id: 'client-abc',
        master_client_id: 'client-xyz',
        commodity_id: null,
        truck_id: 'truck-1',
        load_order_status_id: 'los-1',
        load_order_status: { name: 'Accepted' },
        trip_status_id: 'ts-2',
        trip_status: { name: 'Driving' },
        current_stop_sequence: 1,
        load_confirmation_number: 'LC-30',
        truck_stop_order_doc_url: null,
        load_doc_url: null,
        offload_doc_url: null,
        proof_of_delivery_doc_url: null,
        proof_of_delivery_number: null,
        empty_pickup_weight_ton: null,
        full_pickup_weight_ton: null,
        empty_dropoff_weight_ton: null,
        full_dropoff_weight_ton: null,
        updated_on: '2026-12-18T09:00:00Z',
        load_order_stop: [
          {
            id: 'stop-new-1',
            load_order_id: 'load-active-new',
            stop_type_id: 'st-pickup',
            trip_stop_type: { code: 'PICKUP' },
            location_id: 'loc-3',
            location_sequence_number: 1,
            scheduled_date: '2026-12-18',
            scheduled_time: '08:00',
            alternative_route_url: null,
            queue_order_number: null,
            queue_updated_on: null,
            is_completed: false,
            completed_on: null,
          },
        ],
        load_order_driver: [],
        load_order_message: [],
      },
    ]

    interface MockQueryChain {
      select: () => MockQueryChain
      eq: () => MockQueryChain
      neq: () => MockQueryChain
      gte: () => MockQueryChain
      or: () => MockQueryChain
      single: () => Promise<{ data: unknown; error: null }>
      then: <TResult1 = { data: unknown; error: null }, TResult2 = never>(
        onfulfilled?: ((value: { data: unknown; error: null }) => TResult1 | PromiseLike<TResult1>) | null,
        onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
      ) => Promise<TResult1 | TResult2>
    }

    function createQueryChain(data: unknown): MockQueryChain {
      const chain: MockQueryChain = {
        select: () => chain,
        eq: () => chain,
        neq: () => chain,
        gte: () => chain,
        or: () => chain,
        single: () => Promise.resolve({ data, error: null }),
        then: (resolve, reject) => Promise.resolve({ data, error: null }).then(resolve, reject),
      }
      return chain
    }

    vi.spyOn(supabase, 'from').mockImplementation((table: string) => {
      if (table === 'load_order') {
        return createQueryChain(mockSupabaseLoads) as never
      }
      return createQueryChain([]) as never
    })

    await syncService.pullAllTables()

    // 2. Verify:
    // - load-stale and its stops were deleted
    // - load-pending and its stops were preserved (due to pending sync_queue item)
    // - load-active-new was inserted
    const loads = await db.load_orders.toArray()
    const loadIds = loads.map((l) => l.id).sort()
    expect(loadIds).toEqual(['load-active-new', 'load-pending'])

    const staleStops = await db.load_order_stops.where('load_order_id').equals('load-stale').toArray()
    expect(staleStops).toHaveLength(0)

    const pendingStops = await db.load_order_stops.where('load_order_id').equals('load-pending').toArray()
    expect(pendingStops).toHaveLength(1)
  })

  it('serializes processSyncQueue and runFullSync via promise mutex to prevent concurrent sync races', async () => {
    const executionOrder: string[] = []

    const origProcessInternal = (syncService as unknown as { processSyncQueueInternal: () => Promise<void> })
      .processSyncQueueInternal
    const origPullInternal = (syncService as unknown as { pullAllTablesInternal: () => Promise<void> })
      .pullAllTablesInternal

    vi.spyOn(
      syncService as unknown as { processSyncQueueInternal: () => Promise<void> },
      'processSyncQueueInternal',
    ).mockImplementation(async () => {
      executionOrder.push('process_start')
      await new Promise((r) => setTimeout(r, 20))
      executionOrder.push('process_end')
    })

    vi.spyOn(
      syncService as unknown as { pullAllTablesInternal: () => Promise<void> },
      'pullAllTablesInternal',
    ).mockImplementation(async () => {
      executionOrder.push('pull_start')
      await new Promise((r) => setTimeout(r, 10))
      executionOrder.push('pull_end')
    })

    // Trigger concurrent push and full sync
    const p1 = syncService.processSyncQueue()
    const p2 = syncService.runFullSync('test_concurrent')

    await Promise.all([p1, p2])

    // Verify sequential execution: first processSyncQueue completes, then fullSync's (process + pull) executes
    expect(executionOrder).toEqual([
      'process_start',
      'process_end',
      'process_start',
      'process_end',
      'pull_start',
      'pull_end',
    ])

    // Restore spies
    ;(syncService as unknown as { processSyncQueueInternal: typeof origProcessInternal }).processSyncQueueInternal =
      origProcessInternal
    ;(syncService as unknown as { pullAllTablesInternal: typeof origPullInternal }).pullAllTablesInternal =
      origPullInternal
  })
})
