import { describe, it, expect, beforeEach, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createRouter, createMemoryHistory } from 'vue-router'
import { db } from '../db'
import { useTripProgression } from '../composables/useTripProgression'
import HomeView from '../views/HomeView.vue'
import LoadDetailsView from '../views/LoadDetailsView.vue'
import { routes } from '../router'
import type {
  TripStatusRow,
  TripStopTypeRow,
  CommodityRow,
  LocationRow,
  TruckRow,
  DriverRow,
  LoadOrderRow,
  LoadOrderStopRow,
  LoadOrderDriverRow,
} from '../types/domain'

describe('Dynamic Multi-Stop Progression & SCALE Waypoints', () => {
  beforeEach(async () => {
    setActivePinia(createPinia())
    await Promise.all(db.tables.map((t) => t.clear()))

    // 1. Seed user profile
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

    // 2. Seed Trip Statuses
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

    // 3. Seed Stop Types
    const stopTypes: TripStopTypeRow[] = [
      { id: 'st-pickup', code: 'PICKUP', name: 'Pick Up', status: 'active' },
      { id: 'st-dropoff', code: 'DROPOFF', name: 'Drop Off', status: 'active' },
      { id: 'st-scale', code: 'SCALE', name: 'Scale / Weighbridge', status: 'active' },
    ]
    await db.trip_stop_types.bulkPut(stopTypes)

    // 4. Seed Truck & Driver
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
      id: 'driver-123',
      name: 'John Doe',
      username: 'johndoe',
      first_name: 'John',
      last_name: 'Doe',
      status: 'active',
    }
    await db.drivers.put(driver)

    // 5. Seed Commodity (Weighted)
    const commodity: CommodityRow = {
      id: 'comm-coal',
      name: 'Coal',
      is_weighted_commodity: true,
      status: 'active',
    }
    await db.commodities.put(commodity)

    // 6. Seed Locations (14 locations: 5 pickup, 2 scale, 1 scale, 6 dropoff)
    const locations: LocationRow[] = []
    for (let i = 1; i <= 14; i++) {
      locations.push({
        id: `loc-${i}`,
        name: `Location ${i}`,
        location_type_id: i === 3 || i === 6 || i === 10 ? 'lt-scale' : 'lt-std',
        location_type_name: i === 3 || i === 6 || i === 10 ? 'Scale' : 'Standard',
        address: `${i} Industrial Road`,
        latitude: -26.0 + i * 0.05,
        longitude: 28.0 + i * 0.05,
        google_maps_url: `https://maps.google.com/?q=-26.${i},28.${i}`,
        status: 'active',
      })
    }
    await db.locations.bulkPut(locations)
  })

  it('progresses accurately through 5 PICKUP stops, 6 DROPOFF stops, and interleaved SCALE stops', async () => {
    // Setup a 14-stop load:
    // Stops:
    // 1: PICKUP (Pickup 1)
    // 2: PICKUP (Pickup 2)
    // 3: SCALE (Scale 1)
    // 4: PICKUP (Pickup 3)
    // 5: PICKUP (Pickup 4)
    // 6: SCALE (Scale 2)
    // 7: PICKUP (Pickup 5)
    // 8: DROPOFF (Drop off 1)
    // 9: DROPOFF (Drop off 2)
    // 10: SCALE (Scale 3)
    // 11: DROPOFF (Drop off 3)
    // 12: DROPOFF (Drop off 4)
    // 13: DROPOFF (Drop off 5)
    // 14: DROPOFF (Drop off 6)
    const load: LoadOrderRow = {
      id: 'load-multi-stop',
      load_order_number: 9001,
      trucking_hero_client_id: 'client-abc',
      master_client_id: 'client-xyz',
      commodity_id: 'comm-coal',
      truck_id: 'truck-1',
      load_order_status_id: 'los-1',
      load_order_status_name: 'Accepted',
      trip_status_id: 'ts-1',
      trip_status_name: 'Trip not started',
      current_stop_sequence: 1,
      is_current_load: true,
      load_confirmation_number: 'LC-9001',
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

    const driverLink: LoadOrderDriverRow = {
      id: 'lod-1',
      load_order_id: 'load-multi-stop',
      driver_id: 'driver-123',
      is_takeover_driver: false,
    }
    await db.load_order_drivers.put(driverLink)

    const stopDefs: Array<{ seq: number; code: 'PICKUP' | 'DROPOFF' | 'SCALE' }> = [
      { seq: 1, code: 'PICKUP' },
      { seq: 2, code: 'PICKUP' },
      { seq: 3, code: 'SCALE' },
      { seq: 4, code: 'PICKUP' },
      { seq: 5, code: 'PICKUP' },
      { seq: 6, code: 'SCALE' },
      { seq: 7, code: 'PICKUP' },
      { seq: 8, code: 'DROPOFF' },
      { seq: 9, code: 'DROPOFF' },
      { seq: 10, code: 'SCALE' },
      { seq: 11, code: 'DROPOFF' },
      { seq: 12, code: 'DROPOFF' },
      { seq: 13, code: 'DROPOFF' },
      { seq: 14, code: 'DROPOFF' },
    ]

    const stops: LoadOrderStopRow[] = stopDefs.map((def) => ({
      id: `stop-${def.seq}`,
      load_order_id: 'load-multi-stop',
      stop_type_id: def.code === 'PICKUP' ? 'st-pickup' : def.code === 'DROPOFF' ? 'st-dropoff' : 'st-scale',
      stop_type_code: def.code,
      location_id: `loc-${def.seq}`,
      location_sequence_number: def.seq,
      scheduled_date: '2026-12-20',
      scheduled_time: '08:00',
      alternative_route_url: null,
      queue_order_number: null,
      queue_updated_on: null,
      is_completed: false,
      completed_on: null,
    }))
    await db.load_order_stops.bulkPut(stops)

    const progression = useTripProgression()
    await progression.refresh()

    // 1. Initial assertions
    expect(progression.isWeightedCommodity.value).toBe(true)
    expect(progression.pickupStops.value).toHaveLength(5)
    expect(progression.dropoffStops.value).toHaveLength(6)
    expect(progression.orderedStops.value).toHaveLength(14)

    // Check display labels for all stops
    const pickupLabels = progression.pickupStops.value.map((s) => s.display_label)
    expect(pickupLabels).toEqual(['Pickup 1', 'Pickup 2', 'Pickup 3', 'Pickup 4', 'Pickup 5'])

    const dropoffLabels = progression.dropoffStops.value.map((s) => s.display_label)
    expect(dropoffLabels).toEqual([
      'Drop off 1',
      'Drop off 2',
      'Drop off 3',
      'Drop off 4',
      'Drop off 5',
      'Drop off 6',
    ])

    // Step 0: Trip not started
    expect(progression.currentDisplayLabel.value).toBe('Trip not started')
    expect(progression.nextDisplayLabel.value).toBe('En route to Pickup 1')
    expect(progression.needsConfirmation.value).toBe(true)

    // Start trip -> Driving to Pickup 1
    await progression.advanceStep()
    await progression.refresh()
    expect(progression.currentDisplayLabel.value).toBe('En route to Pickup 1')
    expect(progression.nextDisplayLabel.value).toBe('Waiting at Pickup 1')

    // Arrive at Pickup 1 -> Waiting
    await progression.advanceStep()
    await progression.refresh()
    expect(progression.currentDisplayLabel.value).toBe('Waiting at Pickup 1')
    expect(progression.needsQueueUpdate.value).toBe(true)

    // Update queue position to 1
    await progression.updateStopQueuePosition(1)
    await progression.refresh()
    expect(progression.needsQueueUpdate.value).toBe(false)
    expect(progression.nextDisplayLabel.value).toBe('Busy loading at Pickup 1')

    // Start loading at Pickup 1
    await progression.advanceStep()
    await progression.refresh()
    expect(progression.currentDisplayLabel.value).toBe('Busy loading at Pickup 1')
    expect(progression.nextDisplayLabel.value).toBe('En route to Pickup 2')

    // Finish loading at Pickup 1 -> Driving to Pickup 2 (Stop 1 is completed)
    await progression.advanceStep()
    await progression.refresh()
    expect(progression.currentDisplayLabel.value).toBe('En route to Pickup 2')
    const completedStops = progression.orderedStops.value.filter((s) => s.is_completed)
    expect(completedStops.map((s) => s.location_sequence_number)).toContain(1)

    // Pickup 2 progression: Driving -> Waiting -> Busy loading -> Driving to Pickup 3
    await progression.advanceStep() // Waiting
    await progression.updateStopQueuePosition(1)
    await progression.advanceStep() // Busy loading
    await progression.refresh()
    expect(progression.currentDisplayLabel.value).toBe('Busy loading at Pickup 2')
    expect(progression.nextDisplayLabel.value).toBe('En route to Pickup 3')

    // Finish Pickup 2 -> Driving to Pickup 3 (Stop seq 4 in true sequence, with Stop 3 Scale upcoming)
    await progression.advanceStep()
    await progression.refresh()
    expect(progression.currentDisplayLabel.value).toBe('En route to Pickup 3')

    // Verify upcoming SCALE waypoint 1 (seq 3) is detected
    expect(progression.upcomingScaleWaypoints.value.map((s) => s.location_sequence_number)).toContain(3)

    // Progress through Pickup 3 and Pickup 4
    await progression.advanceStep() // Waiting at Pickup 3
    await progression.updateStopQueuePosition(1)
    await progression.advanceStep() // Busy loading at Pickup 3
    await progression.advanceStep() // Driving to Pickup 4
    await progression.advanceStep() // Waiting at Pickup 4
    await progression.updateStopQueuePosition(1)
    await progression.advanceStep() // Busy loading at Pickup 4
    await progression.advanceStep() // Driving to Pickup 5

    await progression.refresh()
    expect(progression.currentDisplayLabel.value).toBe('En route to Pickup 5')

    // Progress through Pickup 5 -> Busy loading at Pickup 5 (Last pickup!)
    await progression.advanceStep() // Waiting at Pickup 5
    await progression.updateStopQueuePosition(1)
    await progression.advanceStep() // Busy loading at Pickup 5
    await progression.refresh()

    expect(progression.currentDisplayLabel.value).toBe('Busy loading at Pickup 5')
    expect(progression.nextDisplayLabel.value).toBe('Done with all pickups')
    expect(progression.summaryRoute.value).toBe('/load-status/load-status-pickup')

    // Complete Pickup Phase with document and weights
    const fakeBlob = new Blob(['test-load-doc'], { type: 'image/jpeg' })
    await progression.completePickupPhase({
      loadDocBlob: fakeBlob,
      emptyWeightTon: 15.5,
      fullWeightTon: 48.2,
    })
    await progression.refresh()

    // Assert transition to Drop off phase
    expect(progression.currentDisplayLabel.value).toBe('Done with all pickups')
    expect(progression.nextDisplayLabel.value).toBe('En route to Drop off 1')

    // Progress through Drop offs 1 through 5
    for (let dropIdx = 1; dropIdx <= 5; dropIdx++) {
      await progression.advanceStep() // Driving to Drop off {dropIdx}
      await progression.refresh()
      expect(progression.currentDisplayLabel.value).toBe(`En route to Drop off ${dropIdx}`)

      await progression.advanceStep() // Waiting at Drop off {dropIdx}
      await progression.updateStopQueuePosition(1)
      await progression.advanceStep() // Busy offloading at Drop off {dropIdx}
      await progression.refresh()
      expect(progression.currentDisplayLabel.value).toBe(`Busy offloading at Drop off ${dropIdx}`)
    }

    // Advance to Drop off 6 (Final drop off)
    await progression.advanceStep() // Driving to Drop off 6
    await progression.refresh()
    expect(progression.currentDisplayLabel.value).toBe('En route to Drop off 6')

    await progression.advanceStep() // Waiting at Drop off 6
    await progression.updateStopQueuePosition(1)
    await progression.advanceStep() // Busy offloading at Drop off 6
    await progression.refresh()
    expect(progression.currentDisplayLabel.value).toBe('Busy offloading at Drop off 6')
    expect(progression.nextDisplayLabel.value).toBe('Done with loads trip')
    expect(progression.summaryRoute.value).toBe('/load-status/load-status-dropoff')

    // Complete Dropoff Phase
    const fakeOffloadBlob = new Blob(['test-offload-doc'], { type: 'image/jpeg' })
    const fakePodBlob = new Blob(['test-pod-doc'], { type: 'image/jpeg' })
    await progression.completeDropoffPhase({
      offloadDocBlob: fakeOffloadBlob,
      podDocBlob: fakePodBlob,
      podNumber: 'POD-998877',
      emptyWeightTon: 15.2,
      fullWeightTon: 48.0,
    })
    await progression.refresh()

    const finalLoad = await db.load_orders.get('load-multi-stop')
    expect(finalLoad?.trip_status_name).toBe('Done with trip')
    expect(finalLoad?.is_current_load).toBe(false)
    expect(finalLoad?.proof_of_delivery_number).toBe('POD-998877')
  })

  it('renders SCALE waypoint banners in HomeView and true sequence in LoadDetailsView', async () => {
    // Seed load at Stop 4 (Driving to Pickup 3) with upcoming Scale at seq 3
    const load: LoadOrderRow = {
      id: 'load-view-test',
      load_order_number: 8822,
      trucking_hero_client_id: 'client-abc',
      master_client_id: 'client-xyz',
      commodity_id: 'comm-coal',
      truck_id: 'truck-1',
      load_order_status_id: 'los-1',
      load_order_status_name: 'Accepted',
      trip_status_id: 'ts-2',
      trip_status_name: 'Driving',
      current_stop_sequence: 4, // Driving to Pickup 3
      is_current_load: true,
      load_confirmation_number: 'LC-8822',
      truck_stop_order_doc_url: 'orders/doc-8822.pdf',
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
      id: 'lod-view',
      load_order_id: 'load-view-test',
      driver_id: 'driver-123',
      is_takeover_driver: false,
    })

    const stops: LoadOrderStopRow[] = [
      {
        id: 'stop-1',
        load_order_id: 'load-view-test',
        stop_type_id: 'st-pickup',
        stop_type_code: 'PICKUP',
        location_id: 'loc-1',
        location_sequence_number: 1,
        scheduled_date: '2026-12-21',
        scheduled_time: '08:00',
        alternative_route_url: null,
        queue_order_number: null,
        queue_updated_on: null,
        is_completed: true,
        completed_on: '2026-12-21T09:00:00Z',
      },
      {
        id: 'stop-2',
        load_order_id: 'load-view-test',
        stop_type_id: 'st-pickup',
        stop_type_code: 'PICKUP',
        location_id: 'loc-2',
        location_sequence_number: 2,
        scheduled_date: '2026-12-21',
        scheduled_time: '10:00',
        alternative_route_url: null,
        queue_order_number: null,
        queue_updated_on: null,
        is_completed: true,
        completed_on: '2026-12-21T11:00:00Z',
      },
      {
        id: 'stop-3',
        load_order_id: 'load-view-test',
        stop_type_id: 'st-scale',
        stop_type_code: 'SCALE',
        location_id: 'loc-3',
        location_sequence_number: 3,
        scheduled_date: null,
        scheduled_time: null,
        alternative_route_url: null,
        queue_order_number: null,
        queue_updated_on: null,
        is_completed: false,
        completed_on: null,
      },
      {
        id: 'stop-4',
        load_order_id: 'load-view-test',
        stop_type_id: 'st-pickup',
        stop_type_code: 'PICKUP',
        location_id: 'loc-4',
        location_sequence_number: 4,
        scheduled_date: '2026-12-21',
        scheduled_time: '14:00',
        alternative_route_url: null,
        queue_order_number: null,
        queue_updated_on: null,
        is_completed: false,
        completed_on: null,
      },
    ]
    await db.load_order_stops.bulkPut(stops)

    // Mount HomeView
    const router = createRouter({
      history: createMemoryHistory(),
      routes,
    })

    const homeWrapper = mount(HomeView, {
      global: {
        plugins: [router],
        stubs: {
          BrandLogo: true,
          QueueUpdateModal: true,
        },
      },
    })

    // Allow async loadData to populate
    await new Promise((r) => setTimeout(r, 100))
    await homeWrapper.vm.$nextTick()

    // Assert Scale Waypoint Banner is rendered
    const scaleBanners = homeWrapper.findAll('.scale-waypoint-banner')
    expect(scaleBanners.length).toBeGreaterThan(0)
    expect(homeWrapper.text()).toContain('Via Scale: Location 3')

    // Test map button click
    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null)
    const mapBtn = homeWrapper.find('.scale-waypoint-banner .icon-btn')
    expect(mapBtn.exists()).toBe(true)
    await mapBtn.trigger('click')
    expect(openSpy).toHaveBeenCalledWith(expect.stringContaining('https://maps.google.com/'), '_blank')
    openSpy.mockRestore()

    // Mount LoadDetailsView
    const detailsWrapper = mount(LoadDetailsView, {
      global: {
        plugins: [router],
        stubs: {
          BrandLogo: true,
        },
      },
    })

    await new Promise((r) => setTimeout(r, 100))
    await detailsWrapper.vm.$nextTick()

    // Assert true-sequence rendering
    const text = detailsWrapper.text()
    expect(text).toContain('Stop 1 — Pickup 1')
    expect(text).toContain('Stop 2 — Pickup 2')
    expect(text).toContain('Stop 3 — Scale / Sample')
    expect(text).toContain('Stop 4 — Pickup 3')
    expect(text).toContain('Load details for load #8822')
    expect(text).toContain('Truckstop order document')

    // Verify completed badges are shown for completed stops
    const completedBadges = detailsWrapper.findAll('.completed-badge')
    expect(completedBadges.length).toBe(2)

    // Verify location map buttons are rendered for all stops
    const mapButtons = detailsWrapper.findAll('.stop-actions .icon-btn')
    expect(mapButtons.length).toBe(4) // 4 stops, each with a location map button
    const detailsOpenSpy = vi.spyOn(window, 'open').mockImplementation(() => null)
    await mapButtons[0].trigger('click')
    expect(detailsOpenSpy).toHaveBeenCalledWith(expect.stringContaining('https://maps.google.com/'), '_blank')
    detailsOpenSpy.mockRestore()
  })
})
