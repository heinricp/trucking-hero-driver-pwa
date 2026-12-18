import 'fake-indexeddb/auto'
import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { mount, flushPromises } from '@vue/test-utils'
import { createRouter, createMemoryHistory } from 'vue-router'
import { db } from '../db'
import { syncService } from '../services/syncService'
import HomeView from '../views/HomeView.vue'
import { routes } from '../router'
import type {
  TripStatusRow,
  TripStopTypeRow,
  TruckRow,
  DriverRow,
  LocationRow,
  LoadOrderRow,
  LoadOrderStopRow,
  LoadOrderDriverRow,
  LoadOrderMessageRow,
} from '../types/domain'

describe('HomeView Latest Note Acknowledgement', () => {
  const driverId = 'driver-123'
  const tenantId = 'client-abc'
  const loadId = 'load-101'

  beforeEach(async () => {
    setActivePinia(createPinia())
    await Promise.all(db.tables.map((t) => t.clear()))

    // 1. User profile
    await db.user_profile.put({
      key: 'current',
      user_id: driverId,
      trucking_hero_client_id: tenantId,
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

    // 2. Trip Statuses
    const statuses: TripStatusRow[] = [
      { id: 'ts-1', name: 'Trip not started', sort_order: 1, status: 'active' },
      { id: 'ts-2', name: 'Driving', sort_order: 2, status: 'active' },
    ]
    await db.trip_statuses.bulkPut(statuses)

    // 3. Stop Types
    const stopTypes: TripStopTypeRow[] = [
      { id: 'st-pickup', code: 'PICKUP', name: 'Pick Up', status: 'active' },
      { id: 'st-dropoff', code: 'DROPOFF', name: 'Drop Off', status: 'active' },
    ]
    await db.trip_stop_types.bulkPut(stopTypes)

    // 4. Truck & Driver
    const truck: TruckRow = {
      id: 'truck-1',
      name: 'Volvo FH16',
      registration_number: 'CA 123-456',
      fuel_tank_capacity_litre: 800,
      max_range_per_tank_km: 2500,
      prior_max_odometer_km: null,
      status: 'active',
    }
    await db.trucks.put(truck)

    const driver: DriverRow = {
      id: driverId,
      name: 'John Doe',
      username: 'johndoe',
      first_name: 'John',
      last_name: 'Doe',
      status: 'active',
    }
    await db.drivers.put(driver)

    // 5. Locations
    const locations: LocationRow[] = [
      {
        id: 'loc-1',
        name: 'Durban Port',
        location_type_id: 'lt-std',
        location_type_name: 'Standard',
        address: '1 Bayhead Road',
        latitude: -29.85,
        longitude: 31.02,
        google_maps_url: null,
        status: 'active',
      },
      {
        id: 'loc-2',
        name: 'JHB Depot',
        location_type_id: 'lt-std',
        location_type_name: 'Standard',
        address: '10 Main Reef Road',
        latitude: -26.2,
        longitude: 28.04,
        google_maps_url: null,
        status: 'active',
      },
    ]
    await db.locations.bulkPut(locations)

    // 6. Load Order
    const load: LoadOrderRow = {
      id: loadId,
      load_order_number: 101,
      trucking_hero_client_id: tenantId,
      master_client_id: null,
      commodity_id: null,
      truck_id: 'truck-1',
      load_order_status_id: 'los-1',
      load_order_status_name: 'Accepted',
      trip_status_id: 'ts-1',
      trip_status_name: 'Trip not started',
      current_stop_sequence: 1,
      is_current_load: true,
      load_confirmation_number: 'CONF-101',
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
    await db.load_orders.put(load)

    // 7. Load Order Driver Link
    const driverLink: LoadOrderDriverRow = {
      id: 'lod-1',
      load_order_id: loadId,
      driver_id: driverId,
      is_takeover_driver: false,
    }
    await db.load_order_drivers.put(driverLink)

    // 8. Stops
    const stops: LoadOrderStopRow[] = [
      {
        id: 'stop-1',
        load_order_id: loadId,
        stop_type_id: 'st-pickup',
        stop_type_code: 'PICKUP',
        location_id: 'loc-1',
        location_sequence_number: 1,
        scheduled_date: '2026-12-17',
        scheduled_time: '08:00',
        alternative_route_url: null,
        queue_order_number: null,
        queue_updated_on: null,
        is_completed: false,
        completed_on: null,
      },
      {
        id: 'stop-2',
        load_order_id: loadId,
        stop_type_id: 'st-dropoff',
        stop_type_code: 'DROPOFF',
        location_id: 'loc-2',
        location_sequence_number: 2,
        scheduled_date: '2026-12-17',
        scheduled_time: '16:00',
        alternative_route_url: null,
        queue_order_number: null,
        queue_updated_on: null,
        is_completed: false,
        completed_on: null,
      },
    ]
    await db.load_order_stops.bulkPut(stops)

    vi.spyOn(syncService, 'runFullSync').mockResolvedValue({ success: true })
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('renders note text with thumbs-up badge when latest note is acknowledged', async () => {
    const message: LoadOrderMessageRow = {
      id: 'msg-1',
      load_order_id: loadId,
      sender_user_id: driverId,
      message_text: 'Arrived at gate 4',
      is_acknowledged: true,
      created_on: '2026-12-17T12:00:00Z',
    }
    await db.load_order_messages.put(message)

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
          ConfirmationModal: true,
        },
      },
    })

    await new Promise((r) => setTimeout(r, 200))
    await flushPromises()

    expect(wrapper.text()).toContain('Arrived at gate 4')
    const ackBadge = wrapper.find('.ack-badge')
    expect(ackBadge.exists()).toBe(true)
    expect(ackBadge.text()).toBe('👍')
    expect(ackBadge.attributes('title')).toBe('Acknowledged by dispatch')
    expect(ackBadge.attributes('aria-label')).toBe('Acknowledged by dispatch')
  })

  it('renders note text without thumbs-up badge when latest note is not acknowledged', async () => {
    const message: LoadOrderMessageRow = {
      id: 'msg-2',
      load_order_id: loadId,
      sender_user_id: driverId,
      message_text: 'Delayed in traffic on N1',
      is_acknowledged: false,
      created_on: '2026-12-17T12:30:00Z',
    }
    await db.load_order_messages.put(message)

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
          ConfirmationModal: true,
        },
      },
    })

    await new Promise((r) => setTimeout(r, 200))
    await flushPromises()

    expect(wrapper.text()).toContain('Delayed in traffic on N1')
    const ackBadge = wrapper.find('.ack-badge')
    expect(ackBadge.exists()).toBe(false)
  })

  it('renders "No notes" and no thumbs-up badge when no notes exist', async () => {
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
          ConfirmationModal: true,
        },
      },
    })

    await new Promise((r) => setTimeout(r, 200))
    await flushPromises()

    expect(wrapper.text()).toContain('No notes')
    const ackBadge = wrapper.find('.ack-badge')
    expect(ackBadge.exists()).toBe(false)
  })

  it('evaluates acknowledgement state for the newest message when multiple messages exist', async () => {
    const olderMessage: LoadOrderMessageRow = {
      id: 'msg-old',
      load_order_id: loadId,
      sender_user_id: driverId,
      message_text: 'Older message (acknowledged)',
      is_acknowledged: true,
      created_on: '2026-12-17T10:00:00Z',
    }
    const newerMessage: LoadOrderMessageRow = {
      id: 'msg-new',
      load_order_id: loadId,
      sender_user_id: driverId,
      message_text: 'Newest message (pending)',
      is_acknowledged: false,
      created_on: '2026-12-17T14:00:00Z',
    }
    await db.load_order_messages.bulkPut([olderMessage, newerMessage])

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
          ConfirmationModal: true,
        },
      },
    })

    await new Promise((r) => setTimeout(r, 200))
    await flushPromises()

    expect(wrapper.text()).toContain('Newest message (pending)')
    expect(wrapper.find('.ack-badge').exists()).toBe(false)

    // Now acknowledge the newer message in Dexie and trigger manual sync
    await db.load_order_messages.update('msg-new', { is_acknowledged: true })
    const syncButton = wrapper.find('.btn-sync')
    expect(syncButton.exists()).toBe(true)
    await syncButton.trigger('click')
    await new Promise((r) => setTimeout(r, 200))
    await flushPromises()

    expect(wrapper.text()).toContain('Newest message (pending)')
    expect(wrapper.find('.ack-badge').exists()).toBe(true)
    expect(wrapper.find('.ack-badge').text()).toBe('👍')
  })
})
