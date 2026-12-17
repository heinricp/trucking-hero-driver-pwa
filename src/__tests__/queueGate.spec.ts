import { describe, it, expect, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { db } from '../db'
import { useTripProgression } from '../composables/useTripProgression'
import QueueUpdateModal from '../components/QueueUpdateModal.vue'
import type {
  TripStatusRow,
  TripStopTypeRow,
  CommodityRow,
  LocationRow,
  TruckRow,
  DriverRow,
  LoadOrderRow,
  LoadOrderStopRow,
} from '../types/domain'

describe('Per-Stop Queue Gate', () => {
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

    const statuses: TripStatusRow[] = [
      { id: 'ts-1', name: 'Trip not started', sort_order: 1, status: 'active' },
      { id: 'ts-2', name: 'Driving', sort_order: 2, status: 'active' },
      { id: 'ts-3', name: 'Waiting', sort_order: 3, status: 'active' },
      { id: 'ts-4', name: 'Busy loading', sort_order: 4, status: 'active' },
      { id: 'ts-5', name: 'Done with pickups', sort_order: 5, status: 'active' },
      { id: 'ts-6', name: 'Busy offloading', sort_order: 6, status: 'active' },
      { id: 'ts-7', name: 'Done with trip', sort_order: 7, status: 'active' },
    ]
    await db.trip_statuses.bulkPut(statuses)

    const stopTypes: TripStopTypeRow[] = [
      { id: 'st-pickup', code: 'PICKUP', name: 'Pick Up', status: 'active' },
      { id: 'st-dropoff', code: 'DROPOFF', name: 'Drop Off', status: 'active' },
    ]
    await db.trip_stop_types.bulkPut(stopTypes)

    const truck: TruckRow = {
      id: 'truck-1',
      name: 'Truck 1',
      registration_number: 'CA 100-200',
      fuel_tank_capacity_litre: 600,
      max_range_per_tank_km: 2000,
      prior_max_odometer_km: null,
      status: 'active',
    }
    await db.trucks.put(truck)

    const driver: DriverRow = {
      id: 'driver-123',
      name: 'John Doe',
      username: 'johndoe',
      first_name: 'John',
      last_name: 'Doe',
      status: 'active',
    }
    await db.drivers.put(driver)

    const commodity: CommodityRow = {
      id: 'comm-1',
      name: 'Timber',
      is_weighted_commodity: false,
      status: 'active',
    }
    await db.commodities.put(commodity)

    const locations: LocationRow[] = [
      {
        id: 'loc-1',
        name: 'Depot A',
        location_type_id: 'lt-std',
        location_type_name: 'Standard',
        address: '10 Depot Way',
        latitude: -26.1,
        longitude: 28.1,
        google_maps_url: null,
        status: 'active',
      },
      {
        id: 'loc-2',
        name: 'Depot B',
        location_type_id: 'lt-std',
        location_type_name: 'Standard',
        address: '20 Depot Way',
        latitude: -26.2,
        longitude: 28.2,
        google_maps_url: null,
        status: 'active',
      },
    ]
    await db.locations.bulkPut(locations)
  })

  it('gates busy loading/offloading until queue_order_number is 1 and isolates queue state per stop', async () => {
    const load: LoadOrderRow = {
      id: 'load-queue-test',
      load_order_number: 1001,
      trucking_hero_client_id: 'client-abc',
      master_client_id: 'client-xyz',
      commodity_id: 'comm-1',
      truck_id: 'truck-1',
      load_order_status_id: 'los-1',
      load_order_status_name: 'Accepted',
      trip_status_id: 'ts-3',
      trip_status_name: 'Waiting',
      current_stop_sequence: 1,
      is_current_load: true,
      load_confirmation_number: 'LC-1001',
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

    await db.load_order_drivers.put({
      id: 'lod-1',
      load_order_id: 'load-queue-test',
      driver_id: 'driver-123',
      is_takeover_driver: false,
    })

    const stops: LoadOrderStopRow[] = [
      {
        id: 'stop-q1',
        load_order_id: 'load-queue-test',
        stop_type_id: 'st-pickup',
        stop_type_code: 'PICKUP',
        location_id: 'loc-1',
        location_sequence_number: 1,
        scheduled_date: '2026-12-21',
        scheduled_time: '08:00',
        alternative_route_url: null,
        queue_order_number: null, // Initial: not set
        queue_updated_on: null,
        is_completed: false,
        completed_on: null,
      },
      {
        id: 'stop-q2',
        load_order_id: 'load-queue-test',
        stop_type_id: 'st-pickup',
        stop_type_code: 'PICKUP',
        location_id: 'loc-2',
        location_sequence_number: 2,
        scheduled_date: '2026-12-21',
        scheduled_time: '12:00',
        alternative_route_url: null,
        queue_order_number: null,
        queue_updated_on: null,
        is_completed: false,
        completed_on: null,
      },
    ]
    await db.load_order_stops.bulkPut(stops)

    const progression = useTripProgression()
    await progression.refresh()

    // 1. When queue_order_number is null -> needsQueueUpdate = true, needsConfirmation = false
    expect(progression.isWaiting.value).toBe(true)
    expect(progression.currentQueuePosition.value).toBeNull()
    expect(progression.needsQueueUpdate.value).toBe(true)
    expect(progression.needsConfirmation.value).toBe(false)

    // 2. Setting queue position to 4 -> still waiting in queue (needsQueueUpdate = true)
    await progression.updateStopQueuePosition(4)
    await progression.refresh()

    expect(progression.currentQueuePosition.value).toBe(4)
    expect(progression.needsQueueUpdate.value).toBe(true)
    expect(progression.needsConfirmation.value).toBe(false)

    // Confirm STOP_QUEUE_UPDATE was enqueued in sync_queue
    const queuedItems = await db.sync_queue.toArray()
    expect(queuedItems.some((q) => q.op_type === 'STOP_QUEUE_UPDATE' && q.entity_id === 'load-queue-test')).toBe(true)

    // 3. Setting queue position to 1 -> unlocks Busy loading
    await progression.updateStopQueuePosition(1)
    await progression.refresh()

    expect(progression.currentQueuePosition.value).toBe(1)
    expect(progression.needsQueueUpdate.value).toBe(false)
    expect(progression.needsConfirmation.value).toBe(true)
    expect(progression.nextDisplayLabel.value).toBe('Busy loading at Pickup 1')

    // 4. Advance to Busy loading
    await progression.advanceStep()
    await progression.refresh()
    expect(progression.currentDisplayLabel.value).toBe('Busy loading at Pickup 1')

    // 5. Finish loading Stop 1 -> Driving to Pickup 2
    await progression.advanceStep()
    await progression.refresh()
    expect(progression.currentDisplayLabel.value).toBe('En route to Pickup 2')

    // 6. Arrive at Stop 2 -> Waiting at Pickup 2
    await progression.advanceStep()
    await progression.refresh()
    expect(progression.currentDisplayLabel.value).toBe('Waiting at Pickup 2')

    // Assert Stop 2 has its own isolated queue position (null, not 1 from Stop 1)
    expect(progression.currentQueuePosition.value).toBeNull()
    expect(progression.needsQueueUpdate.value).toBe(true)
    expect(progression.needsConfirmation.value).toBe(false)

    // Update Stop 2 to position 1
    await progression.updateStopQueuePosition(1)
    await progression.refresh()
    expect(progression.currentQueuePosition.value).toBe(1)
    expect(progression.needsQueueUpdate.value).toBe(false)
    expect(progression.nextDisplayLabel.value).toBe('Busy loading at Pickup 2')
  })

  it('QueueUpdateModal emits position selection and handles 10+ properly', async () => {
    const wrapper = mount(QueueUpdateModal, {
      props: {
        show: true,
        currentQueue: 3,
        type: 'Pickup',
      },
    })

    expect(wrapper.find('.modal-content').exists()).toBe(true)
    expect(wrapper.text()).toContain('Update Queue Number')

    const buttons = wrapper.findAll('.queue-options .queue-btn')
    expect(buttons.length).toBe(10) // 1 to 9, plus 10+

    // Click button '1' then click Update button
    await buttons[0].trigger('click')
    await wrapper.find('.btn-save').trigger('click')

    expect(wrapper.emitted('save')).toBeTruthy()
    expect(wrapper.emitted('save')![0]).toEqual([1])

    // Re-mount with '10+' click
    const wrapper2 = mount(QueueUpdateModal, {
      props: {
        show: true,
        currentQueue: 1,
        type: 'Drop off',
      },
    })

    const buttons2 = wrapper2.findAll('.queue-options .queue-btn')
    const tenPlusBtn = buttons2[buttons2.length - 1]
    expect(tenPlusBtn.text()).toContain('10+')
    await tenPlusBtn.trigger('click')
    await wrapper2.find('.btn-save').trigger('click')

    expect(wrapper2.emitted('save')![0]).toEqual([10])

    // Test cancel button
    const wrapper3 = mount(QueueUpdateModal, {
      props: {
        show: true,
        currentQueue: null,
      },
    })
    await wrapper3.find('.btn-cancel').trigger('click')
    expect(wrapper3.emitted('close')).toBeTruthy()
  })
})
