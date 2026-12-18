import 'fake-indexeddb/auto'
import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createRouter, createMemoryHistory } from 'vue-router'
import { createPinia, setActivePinia } from 'pinia'
import { db } from '../db'
import HistoryView from '../views/history/HistoryView.vue'

describe('HistoryView.vue', () => {
  let router: ReturnType<typeof createRouter>

  beforeEach(async () => {
    setActivePinia(createPinia())
    await db.expenses.clear()
    await db.load_orders.clear()
    await db.load_order_messages.clear()
    await db.load_events.clear()
    await db.trucks.clear()
    await db.locations.clear()
    await db.expense_types.clear()

    router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/', name: 'home', component: { template: '<div>Home</div>' } },
        { path: '/history', name: 'history', component: HistoryView },
        { path: '/load-status/summary-view', name: 'summary-view', component: { template: '<div>Summary</div>' } },
        { path: '/fuel-expense/fuel-order', name: 'fuel-order', component: { template: '<div>Fuel</div>' } },
        { path: '/expenses/expense-view', name: 'expense-view', component: { template: '<div>Expense</div>' } },
      ],
    })
    await router.push('/history')
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('renders LOAD STATUS transitions with load reference and transition details', async () => {
    await db.load_events.bulkPut([
      {
        load_order_id: 'load-4',
        load_order_number: 4,
        driver_id: 'driver-1',
        event_type: 'STATUS_CHANGE',
        prev_status: 'En route to Pickup 1',
        new_status: 'Waiting at Pickup 1',
        sync_state: 'synced',
        created_at: '2026-12-18T10:00:00Z',
      },
      {
        load_order_id: 'load-4',
        load_order_number: 4,
        driver_id: 'driver-1',
        event_type: 'STATUS_CHANGE',
        prev_status: 'Waiting at Pickup 1',
        new_status: 'Busy loading at Pickup 1',
        sync_state: 'synced',
        created_at: '2026-12-18T10:30:00Z',
      },
    ])

    const wrapper = mount(HistoryView, {
      global: {
        plugins: [router],
      },
    })

    await flushPromises()

    const cards = wrapper.findAll('.history-card')
    expect(cards).toHaveLength(2)

    // Most recent event first
    expect(cards[0].find('.type-tag').text()).toBe('LOAD STATUS')
    expect(cards[0].text()).toContain('#4')
    expect(cards[0].text()).toContain('Waiting at Pickup 1 → Busy loading at Pickup 1')

    expect(cards[1].find('.type-tag').text()).toBe('LOAD STATUS')
    expect(cards[1].text()).toContain('#4')
    expect(cards[1].text()).toContain('En route to Pickup 1 → Waiting at Pickup 1')
  })

  it('renders LOAD SUMMARY items with View button navigating to SummaryView', async () => {
    await db.load_events.bulkPut([
      {
        load_order_id: 'load-4',
        load_order_number: 4,
        driver_id: 'driver-1',
        event_type: 'PICKUP_SUMMARY',
        sync_state: 'synced',
        created_at: '2026-12-18T11:00:00Z',
      },
      {
        load_order_id: 'load-4',
        load_order_number: 4,
        driver_id: 'driver-1',
        event_type: 'DROPOFF_SUMMARY',
        sync_state: 'synced',
        created_at: '2026-12-18T14:00:00Z',
      },
    ])

    const pushSpy = vi.spyOn(router, 'push')

    const wrapper = mount(HistoryView, {
      global: {
        plugins: [router],
      },
    })

    await flushPromises()

    const cards = wrapper.findAll('.history-card')
    expect(cards).toHaveLength(2)

    // Dropoff summary (14:00)
    expect(cards[0].find('.type-tag').text()).toBe('LOAD SUMMARY')
    expect(cards[0].text()).toContain('#4')
    expect(cards[0].text()).toContain('Dropoff Completed')
    const viewDropoffBtn = cards[0].find('.btn-view')
    expect(viewDropoffBtn.exists()).toBe(true)

    await viewDropoffBtn.trigger('click')
    expect(pushSpy).toHaveBeenCalledWith({
      path: '/load-status/summary-view',
      query: { id: 'load-4', type: 'DROPOFF_SUMMARY' },
    })

    // Pickup summary (11:00)
    expect(cards[1].find('.type-tag').text()).toBe('LOAD SUMMARY')
    expect(cards[1].text()).toContain('#4')
    expect(cards[1].text()).toContain('Pickup Completed')
    const viewPickupBtn = cards[1].find('.btn-view')
    expect(viewPickupBtn.exists()).toBe(true)

    await viewPickupBtn.trigger('click')
    expect(pushSpy).toHaveBeenCalledWith({
      path: '/load-status/summary-view',
      query: { id: 'load-4', type: 'PICKUP_SUMMARY' },
    })
  })

  it('renders mixed history records (fuel, expenses, load events, messages) in chronological order', async () => {
    await db.trucks.put({ id: 'truck-1', name: 'Volvo FH16', registration_number: 'CA 123-456', status: 'active', fuel_tank_capacity_litre: 500, max_range_per_tank_km: 1500, prior_max_odometer_km: 100000 })
    await db.locations.put({ id: 'loc-1', name: 'Shell Ultra City', location_type_id: 'lt-1', location_type_name: 'Fuel - Commercial', address: 'N1 North', latitude: null, longitude: null, google_maps_url: null, status: 'active' })
    await db.expense_types.put({ id: 'et-toll', name: 'Toll Gate', system_code: 'TOLL', vat_rate_type: 'Standard', max_expense_amount: 1000, is_driver_expense: true, scope_name: 'Driver', status: 'active' })

    await db.expenses.bulkPut([
      {
        id: 'exp-fuel-1',
        detail_id: 'det-1',
        expense_number: 101,
        expense_type_id: 'et-fuel',
        is_fuel_order: true,
        truck_id: 'truck-1',
        driver_id: 'driver-1',
        expense_date: '2026-12-18T08:00:00Z',
        status: 'Approved',
        payment_method: 'Account',
        amount_incl_vat: 2500,
        vat_rate_perc: 15,
        supplier_order_number: 'SUP-123',
        supplier_order_doc_url: null,
        slip_doc_url: null,
        location_id: 'loc-1',
        litres_pumped: 120,
        price_per_litre: 20.83,
        odometer_km: 120500,
        odometer_photo_url: null,
        pump_photo_1_url: null,
        pump_photo_2_url: null,
        sync_state: 'synced',
        updated_on: '2026-12-18T08:00:00Z',
      },
      {
        id: 'exp-toll-1',
        detail_id: 'det-2',
        expense_number: 102,
        expense_type_id: 'et-toll',
        is_fuel_order: false,
        truck_id: 'truck-1',
        driver_id: 'driver-1',
        expense_date: '2026-12-18T09:00:00Z',
        status: 'Approved',
        payment_method: 'Cash',
        amount_incl_vat: 150,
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
        updated_on: '2026-12-18T09:00:00Z',
      },
    ])

    await db.load_events.put({
      load_order_id: 'load-4',
      load_order_number: 4,
      driver_id: 'driver-1',
      event_type: 'STATUS_CHANGE',
      prev_status: 'Trip not started',
      new_status: 'En route to Pickup 1',
      sync_state: 'synced',
      created_at: '2026-12-18T09:30:00Z',
    })

    await db.load_order_messages.put({
      id: 'msg-1',
      load_order_id: 'load-4',
      sender_user_id: 'disp-1',
      message_text: 'Please confirm ETA once loaded.',
      is_acknowledged: true,
      created_on: '2026-12-18T09:45:00Z',
    })

    const wrapper = mount(HistoryView, {
      global: {
        plugins: [router],
      },
    })

    await flushPromises()

    const cards = wrapper.findAll('.history-card')
    expect(cards).toHaveLength(4)

    // Order: 09:45 (Note), 09:30 (LOAD STATUS), 09:00 (Expense), 08:00 (Fuel Order)
    expect(cards[0].find('.type-tag').text()).toBe('Note')
    expect(cards[0].text()).toContain('Please confirm ETA once loaded.')

    expect(cards[1].find('.type-tag').text()).toBe('LOAD STATUS')
    expect(cards[1].text()).toContain('Trip not started → En route to Pickup 1')

    expect(cards[2].find('.type-tag').text()).toBe('Expense')
    expect(cards[2].text()).toContain('Toll Gate')

    expect(cards[3].find('.type-tag').text()).toBe('Fuel Order')
    expect(cards[3].text()).toContain('Shell Ultra City')
  })

  it('renders empty state when no history records exist', async () => {
    const wrapper = mount(HistoryView, {
      global: {
        plugins: [router],
      },
    })

    await flushPromises()

    expect(wrapper.find('.empty-state').exists()).toBe(true)
    expect(wrapper.find('.empty-state').text()).toContain('No recent history records found.')
  })
})
