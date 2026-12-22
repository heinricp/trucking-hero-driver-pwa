import { describe, it, expect, beforeEach, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createRouter, createMemoryHistory } from 'vue-router'
import { db } from '../db'
import { syncService } from '../services/syncService'
import { storageService } from '../services/storageService'
import { useSync } from '../composables/useSync'
import { supabase } from '../lib/supabase'
import { routes } from '../router'
import HomeView from '../views/HomeView.vue'
import SelectTruckView from '../views/fuel-expense/SelectTruckView.vue'
import TruckOrdersView from '../views/fuel-expense/TruckOrdersView.vue'
import CompleteOrderView from '../views/fuel-expense/CompleteOrderView.vue'
import FuelOrderView from '../views/fuel-expense/FuelOrderView.vue'
import { useAppStore } from '../stores/app'
import type { LocalExpenseRow } from '../types/domain'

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

describe('Fuel Expense Flow — Drafts & Pull-Sync Protection', () => {
  beforeEach(async () => {
    vi.restoreAllMocks()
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

  it('preserves local draft fuel orders during pull sync', async () => {
    const draftOrder: LocalExpenseRow = {
      id: 'order-draft-1',
      detail_id: 'detail-draft-1',
      expense_number: 1001,
      expense_type_id: 'et-fuel',
      is_fuel_order: true,
      truck_id: 'truck-1',
      driver_id: 'driver-123',
      expense_date: '2026-12-22',
      status: 'Open Order',
      payment_method: 'Account',
      amount_incl_vat: 0,
      vat_rate_perc: 15,
      supplier_order_number: 'SO-DRAFT-1',
      supplier_order_doc_url: null,
      slip_doc_url: null,
      location_id: 'loc-fuel-1',
      litres_pumped: 220,
      price_per_litre: null,
      odometer_km: 125400,
      odometer_photo_url: null,
      pump_photo_1_url: null,
      pump_photo_2_url: null,
      sync_state: 'synced',
      is_draft: true,
      updated_on: '2026-12-22T09:00:00.000Z',
    }
    await db.expenses.put(draftOrder)

    const remoteExpenses = [
      {
        id: 'order-draft-1',
        expense_number: 1001,
        expense_type_id: 'et-fuel',
        expense_type: { is_driver_expense: true },
        driver_id: null,
        expense_date: '2026-12-22',
        status: 'Open Order',
        payment_method: 'Account',
        amount_incl_vat: 0,
        vat_rate_perc: 15,
        supplier_order_number: 'SO-DRAFT-1',
        supplier_order_doc_url: null,
        slip_doc_url: null,
        updated_on: '2026-12-22T10:00:00.000Z',
        expense_detail: [{ id: 'detail-draft-1', truck_id: 'truck-1', expense_type_id: 'et-fuel' }],
        expense_fuel_detail: [{ location_id: 'loc-fuel-1', litres_pumped: null, odometer_km: null }],
      },
      {
        id: 'order-fresh-2',
        expense_number: 1002,
        expense_type_id: 'et-fuel',
        expense_type: { is_driver_expense: true },
        driver_id: null,
        expense_date: '2026-12-22',
        status: 'Open Order',
        payment_method: 'Account',
        amount_incl_vat: 0,
        vat_rate_perc: 15,
        supplier_order_number: 'SO-FRESH-2',
        supplier_order_doc_url: null,
        slip_doc_url: null,
        updated_on: '2026-12-22T10:00:00.000Z',
        expense_detail: [{ id: 'detail-fresh-2', truck_id: 'truck-1', expense_type_id: 'et-fuel' }],
        expense_fuel_detail: [{ location_id: 'loc-fuel-1', litres_pumped: null, odometer_km: null }],
      },
    ]

    vi.spyOn(supabase, 'from').mockImplementation((table: string) => {
      if (table === 'expense_type') {
        return createQueryChain([
          {
            id: 'et-fuel',
            name: 'Fuel',
            system_code: 'FUEL',
            is_driver_expense: true,
            max_expense_amount: null,
            status: 'active',
          },
        ]) as never
      }
      if (table === 'expense_header') {
        return createQueryChain(remoteExpenses) as never
      }
      return createQueryChain([]) as never
    })

    await syncService.pullAllTables()

    const preservedDraft = await db.expenses.get('order-draft-1')
    expect(preservedDraft?.is_draft).toBe(true)
    expect(preservedDraft?.odometer_km).toBe(125400)
    expect(preservedDraft?.litres_pumped).toBe(220)

    const freshOrder = await db.expenses.get('order-fresh-2')
    expect(freshOrder).toBeDefined()
    expect(freshOrder?.supplier_order_number).toBe('SO-FRESH-2')
    expect(freshOrder?.is_draft).toBeUndefined()
  })

  it('clears is_draft when enqueueFuelOrderComplete commits a completed fuel order', async () => {
    vi.spyOn(syncService, 'processSyncQueue').mockResolvedValue(undefined)

    const draftOrder: LocalExpenseRow = {
      id: 'order-draft-2',
      detail_id: 'detail-draft-2',
      expense_number: 1003,
      expense_type_id: 'et-fuel',
      is_fuel_order: true,
      truck_id: 'truck-1',
      driver_id: 'driver-123',
      expense_date: '2026-12-22',
      status: 'Open Order',
      payment_method: 'Account',
      amount_incl_vat: 0,
      vat_rate_perc: 15,
      supplier_order_number: 'SO-DRAFT-2',
      supplier_order_doc_url: null,
      slip_doc_url: null,
      location_id: 'loc-fuel-1',
      litres_pumped: 100,
      price_per_litre: null,
      odometer_km: 120000,
      odometer_photo_url: null,
      pump_photo_1_url: null,
      pump_photo_2_url: null,
      sync_state: 'synced',
      is_draft: true,
      updated_on: '2026-12-22T09:00:00.000Z',
    }
    await db.expenses.put(draftOrder)

    const { enqueueFuelOrderComplete } = useSync()
    await enqueueFuelOrderComplete({
      expenseId: 'order-draft-2',
      detailId: 'detail-draft-2',
      expenseTypeId: 'et-fuel',
      truckId: 'truck-1',
      driverId: 'driver-123',
      locationId: 'loc-fuel-1',
      expenseDate: '2026-12-22',
      paymentMethod: 'Account',
      litresPumped: 350,
      odometerKm: 120500,
      amountInclVat: 0,
      vatRatePerc: 15,
      supplierOrderNumber: 'SO-DRAFT-2',
      supplierOrderDocUrl: null,
      blobKeys: {
        odometer: 'odometer_order-draft-2',
        pump1: 'pump1_order-draft-2',
        slip: 'slip_order-draft-2',
      },
    })

    const updated = await db.expenses.get('order-draft-2')
    expect(updated?.is_draft).toBe(false)
    expect(updated?.sync_state).toBe('pending')
    expect(updated?.status).toBe('Incomplete')
    expect(updated?.litres_pumped).toBe(350)
    expect(updated?.odometer_km).toBe(120500)

    const queued = await db.sync_queue.toArray()
    expect(queued).toHaveLength(1)
    expect(queued[0]?.op_type).toBe('FUEL_ORDER_COMPLETE')
  })
})

describe('Fuel Expense Flow — SelectTruckView & TruckOrdersView', () => {
  beforeEach(async () => {
    vi.restoreAllMocks()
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

    await db.trucks.put({
      id: 'truck-1',
      name: 'Volvo FH16',
      registration_number: 'CA 123-456',
      fuel_tank_capacity_litre: 600,
      max_range_per_tank_km: 1500,
      prior_max_odometer_km: null,
      status: 'active',
    })

    await db.locations.put({
      id: 'loc-fuel-1',
      name: 'Astron Durbanville',
      location_type_id: 'lt-fuel',
      location_type_name: 'Fuel - Negotiated',
      address: 'Main Rd',
      latitude: -33.83,
      longitude: 18.65,
      google_maps_url: 'https://maps.google.com/?q=Astron',
      status: 'active',
    })
  })

  it('renders truck name as primary and registration number as secondary in SelectTruckView', async () => {
    const router = createRouter({ history: createMemoryHistory(), routes })
    await router.push('/fuel-expense/select-truck')
    await router.isReady()

    const wrapper = mount(SelectTruckView, {
      global: { plugins: [router] },
    })

    await new Promise((r) => setTimeout(r, 50))
    await flushPromises()

    expect(wrapper.find('.truck-name').text()).toBe('Volvo FH16')
    expect(wrapper.find('.truck-reg').text()).toBe('CA 123-456')

    wrapper.unmount()
  })

  it('routes directly to /fuel-expense/complete-order, renders Draft/Missing Remote badges, and resolves supplier doc by prefixed key', async () => {
    await db.expenses.bulkPut([
      {
        id: 'order-1',
        detail_id: 'detail-1',
        expense_number: 2001,
        expense_type_id: 'et-fuel',
        is_fuel_order: true,
        truck_id: 'truck-1',
        driver_id: 'driver-123',
        expense_date: '2026-12-22',
        status: 'Open Order',
        payment_method: 'Account',
        amount_incl_vat: 0,
        vat_rate_perc: 15,
        supplier_order_number: 'SO-100',
        supplier_order_doc_url: 'tenant/supplier/so-100.pdf',
        slip_doc_url: null,
        location_id: 'loc-fuel-1',
        litres_pumped: 120,
        price_per_litre: null,
        odometer_km: 50000,
        odometer_photo_url: null,
        pump_photo_1_url: null,
        pump_photo_2_url: null,
        sync_state: 'synced',
        is_draft: true,
        updated_on: '2026-12-22T09:00:00.000Z',
      },
      {
        id: 'order-2',
        detail_id: 'detail-2',
        expense_number: 2002,
        expense_type_id: 'et-fuel',
        is_fuel_order: true,
        truck_id: 'truck-1',
        driver_id: 'driver-123',
        expense_date: '2026-12-22',
        status: 'Open Order',
        payment_method: 'Account',
        amount_incl_vat: 0,
        vat_rate_perc: 15,
        supplier_order_number: 'SO-200',
        supplier_order_doc_url: null,
        slip_doc_url: null,
        location_id: 'loc-fuel-1',
        litres_pumped: null,
        price_per_litre: null,
        odometer_km: null,
        odometer_photo_url: null,
        pump_photo_1_url: null,
        pump_photo_2_url: null,
        sync_state: 'orphaned',
        updated_on: '2026-12-22T09:00:00.000Z',
      },
    ])

    const router = createRouter({ history: createMemoryHistory(), routes })
    await router.push({ path: '/fuel-expense/truck-orders', query: { truckId: 'truck-1' } })
    await router.isReady()
    const pushSpy = vi.spyOn(router, 'push')

    const getBlobUrlSpy = vi.spyOn(storageService, 'getBlobUrl').mockResolvedValue('blob:mock-doc')
    const windowOpenSpy = vi.spyOn(window, 'open').mockImplementation(() => null)

    const wrapper = mount(TruckOrdersView, {
      global: { plugins: [router] },
    })

    await new Promise((r) => setTimeout(r, 50))
    await flushPromises()

    expect(wrapper.find('.badge-draft').text()).toBe('Draft')
    expect(wrapper.find('.badge-orphaned').text()).toBe('Missing Remote')

    // Click document icon -> uses `${order.id}:supplier_doc`
    await wrapper.find('button[title="View Document"]').trigger('click')
    await flushPromises()
    expect(getBlobUrlSpy).toHaveBeenCalledWith(
      'order-1:supplier_doc',
      'expense-documents',
      'tenant/supplier/so-100.pdf',
    )
    expect(windowOpenSpy).toHaveBeenCalledWith('blob:mock-doc', '_blank')

    // Click Update Order -> routes directly to /fuel-expense/complete-order
    await wrapper.find('.btn-update-order').trigger('click')
    expect(pushSpy).toHaveBeenCalledWith({
      path: '/fuel-expense/complete-order',
      query: { orderId: 'order-1' },
    })

    wrapper.unmount()
  })
})

describe('Fuel Expense Flow — CompleteOrderView Drafts, Validation & Submit', () => {
  beforeEach(async () => {
    vi.restoreAllMocks()
    setActivePinia(createPinia())
    await Promise.all(db.tables.map((t) => t.clear()))

    if (!URL.createObjectURL) {
      URL.createObjectURL = vi.fn<(obj: Blob | MediaSource) => string>(() => 'blob:preview-url')
    } else {
      vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:preview-url')
    }
    if (!URL.revokeObjectURL) {
      URL.revokeObjectURL = vi.fn<(url: string) => void>()
    } else {
      vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
    }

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

    await db.trucks.put({
      id: 'truck-1',
      name: 'Volvo FH16',
      registration_number: 'CA 123-456',
      fuel_tank_capacity_litre: 500,
      max_range_per_tank_km: 1500,
      prior_max_odometer_km: null,
      status: 'active',
    })

    await db.locations.put({
      id: 'loc-fuel-1',
      name: 'Astron Durbanville',
      location_type_id: 'lt-fuel',
      location_type_name: 'Fuel - Negotiated',
      address: 'Main Rd',
      latitude: -33.83,
      longitude: 18.65,
      google_maps_url: null,
      status: 'active',
    })

    await db.expenses.put({
      id: 'order-complete-1',
      detail_id: 'detail-complete-1',
      expense_number: 3001,
      expense_type_id: 'et-fuel',
      is_fuel_order: true,
      truck_id: 'truck-1',
      driver_id: 'driver-123',
      expense_date: '2026-12-22',
      status: 'Open Order',
      payment_method: 'Account',
      amount_incl_vat: 0,
      vat_rate_perc: 15,
      supplier_order_number: 'SO-300',
      supplier_order_doc_url: 'tenant/supplier/so-300.pdf',
      slip_doc_url: null,
      location_id: 'loc-fuel-1',
      litres_pumped: null,
      price_per_litre: null,
      odometer_km: null,
      odometer_photo_url: null,
      pump_photo_1_url: null,
      pump_photo_2_url: null,
      sync_state: 'synced',
      updated_on: '2026-12-22T09:00:00.000Z',
    })
  })

  it('saves partial draft progress, blocks liters exceeding maxLiters, and pre-fills on reload', async () => {
    const router = createRouter({ history: createMemoryHistory(), routes })
    await router.push({ path: '/fuel-expense/complete-order', query: { orderId: 'order-complete-1' } })
    await router.isReady()

    const wrapper = mount(CompleteOrderView, {
      global: { plugins: [router] },
    })
    await new Promise((r) => setTimeout(r, 50))
    await flushPromises()

    // Incomplete form -> shows Save Progress
    expect(wrapper.find('button.btn-primary').text()).toBe('Save Progress')

    // Enter odometer and liters exceeding tank capacity (500 L)
    await wrapper.find('#odometer').setValue('150000')
    await wrapper.find('#liters').setValue('650')
    await wrapper.find('button.btn-primary').trigger('click')
    await flushPromises()

    expect(wrapper.find('.error-message').text()).toContain('Liters pumped cannot exceed 500 L.')

    // Fix liters within limit and save progress
    await wrapper.find('#liters').setValue('320')
    await wrapper.find('button.btn-primary').trigger('click')
    await new Promise((r) => setTimeout(r, 50))
    await flushPromises()

    const savedDraft = await db.expenses.get('order-complete-1')
    expect(savedDraft?.is_draft).toBe(true)
    expect(savedDraft?.odometer_km).toBe(150000)
    expect(savedDraft?.litres_pumped).toBe(320)

    wrapper.unmount()

    // Re-mount with a fresh router and verify pre-fill
    const router2 = createRouter({ history: createMemoryHistory(), routes })
    await router2.push({ path: '/fuel-expense/complete-order', query: { orderId: 'order-complete-1' } })
    await router2.isReady()

    const wrapper2 = mount(CompleteOrderView, {
      global: { plugins: [router2] },
    })
    await vi.waitFor(() => {
      expect(wrapper2.find('#odometer').exists()).toBe(true)
    })

    expect((wrapper2.find('#odometer').element as HTMLInputElement).value).toBe('150000')
    expect((wrapper2.find('#liters').element as HTMLInputElement).value).toBe('320')
    wrapper2.unmount()
  })

  it('switches to Submit Order when complete, clears drafts, shows Saved Offline! toast, and navigates home immediately', async () => {
    vi.spyOn(syncService, 'processSyncQueue').mockResolvedValue(undefined)

    // Pre-seed draft blobs so all 3 required photos are loaded on mount
    const dummyBlob = new Blob(['img'], { type: 'image/jpeg' })
    const now = new Date().toISOString()
    await db.expenses.update('order-complete-1', {
      is_draft: true,
      odometer_km: 151000,
      litres_pumped: 400,
    })
    await db.document_blobs.bulkPut([
      {
        key: 'draft_odometer_order-complete-1',
        entity_id: 'order-complete-1',
        bucket: 'expense-documents',
        storage_path: '',
        mime_type: 'image/jpeg',
        file_name: 'odo.jpg',
        blob: dummyBlob,
        sync_state: 'cached',
        created_at: now,
      },
      {
        key: 'draft_pump1_order-complete-1',
        entity_id: 'order-complete-1',
        bucket: 'expense-documents',
        storage_path: '',
        mime_type: 'image/jpeg',
        file_name: 'pump1.jpg',
        blob: dummyBlob,
        sync_state: 'cached',
        created_at: now,
      },
      {
        key: 'draft_slip_order-complete-1',
        entity_id: 'order-complete-1',
        bucket: 'expense-documents',
        storage_path: '',
        mime_type: 'image/jpeg',
        file_name: 'slip.jpg',
        blob: dummyBlob,
        sync_state: 'cached',
        created_at: now,
      },
    ])

    const router = createRouter({ history: createMemoryHistory(), routes })
    await router.push({ path: '/fuel-expense/complete-order', query: { orderId: 'order-complete-1' } })
    await router.isReady()
    const pushSpy = vi.spyOn(router, 'push')
    const appStore = useAppStore()
    const toastSpy = vi.spyOn(appStore, 'showToast')

    const wrapper = mount(CompleteOrderView, {
      global: { plugins: [router] },
    })
    await new Promise((r) => setTimeout(r, 50))
    await flushPromises()

    expect(wrapper.find('button.btn-primary').text()).toBe('Submit Order')

    await wrapper.find('form.order-form').trigger('submit.prevent')
    await new Promise((r) => setTimeout(r, 50))
    await flushPromises()

    const submitted = await db.expenses.get('order-complete-1')
    expect(submitted?.is_draft).toBe(false)
    expect(submitted?.sync_state).toBe('pending')

    // Draft blobs cleaned up
    expect(await db.document_blobs.get('draft_odometer_order-complete-1')).toBeUndefined()
    expect(await db.document_blobs.get('draft_pump1_order-complete-1')).toBeUndefined()
    expect(await db.document_blobs.get('draft_slip_order-complete-1')).toBeUndefined()

    expect(toastSpy).toHaveBeenCalledWith('Saved Offline!', 'success')
    expect(pushSpy).toHaveBeenCalledWith('/')

    wrapper.unmount()
  })
})

describe('Fuel Expense Flow — Read-Only FuelOrderView (Order History View)', () => {
  beforeEach(async () => {
    vi.restoreAllMocks()
    setActivePinia(createPinia())
    await Promise.all(db.tables.map((t) => t.clear()))

    if (!URL.createObjectURL) {
      URL.createObjectURL = vi.fn<(obj: Blob | MediaSource) => string>(() => 'blob:local-photo')
    } else {
      vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:local-photo')
    }
    if (!URL.revokeObjectURL) {
      URL.revokeObjectURL = vi.fn<(url: string) => void>()
    } else {
      vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
    }
  })

  it('renders strictly read-only Order History View, routes History to /history/history-view, and shows Local vs Central photo badges', async () => {
    const dummyBlob = new Blob(['img'], { type: 'image/jpeg' })
    const now = new Date().toISOString()

    await db.expenses.put({
      id: 'hist-order-1',
      detail_id: 'hist-detail-1',
      expense_number: 4001,
      expense_type_id: 'et-fuel',
      is_fuel_order: true,
      truck_id: 'truck-1',
      driver_id: 'driver-123',
      expense_date: '2026-12-22',
      status: 'Open Order', // Even if Open Order, must remain strictly read-only
      payment_method: 'Account',
      amount_incl_vat: 1500,
      vat_rate_perc: 15,
      supplier_order_number: 'SO-HIST-1',
      supplier_order_doc_url: 'tenant/supplier/so-hist.pdf',
      slip_doc_url: 'tenant/slips/slip.jpg',
      location_id: 'loc-fuel-1',
      litres_pumped: 300,
      price_per_litre: 22.5,
      odometer_km: 160000,
      odometer_photo_url: 'tenant/odometers/odo.jpg',
      pump_photo_1_url: 'tenant/pumps/pump1.jpg',
      pump_photo_2_url: null,
      sync_state: 'synced',
      updated_on: now,
    })

    // Seed one local blob (odometer) and one leftover draft blob (should be ignored)
    await db.document_blobs.bulkPut([
      {
        key: 'odometer_hist-order-1_1234',
        entity_id: 'hist-order-1',
        bucket: 'expense-documents',
        storage_path: 'tenant/odometers/odo.jpg',
        mime_type: 'image/jpeg',
        file_name: 'odo.jpg',
        blob: dummyBlob,
        sync_state: 'uploaded',
        created_at: now,
      },
      {
        key: 'draft_pump1_hist-order-1',
        entity_id: 'hist-order-1',
        bucket: 'expense-documents',
        storage_path: '',
        mime_type: 'image/jpeg',
        file_name: 'draft_pump1.jpg',
        blob: dummyBlob,
        sync_state: 'cached',
        created_at: now,
      },
    ])

    vi.spyOn(storageService, 'getBlobUrl').mockImplementation(async (_key, _bucket, path) => {
      if (path === 'tenant/pumps/pump1.jpg') return 'https://signed.example/pump1.jpg'
      if (path === 'tenant/slips/slip.jpg') return 'https://signed.example/slip.jpg'
      return null
    })

    const router = createRouter({ history: createMemoryHistory(), routes })
    await router.push({ path: '/fuel-expense/fuel-order', query: { orderId: 'hist-order-1' } })
    await router.isReady()
    const pushSpy = vi.spyOn(router, 'push')

    const wrapper = mount(FuelOrderView, {
      global: { plugins: [router] },
    })

    await vi.waitFor(() => {
      expect(wrapper.find('.order-details').exists()).toBe(true)
    })

    expect(wrapper.find('h1').text()).toBe('Order History View')
    expect(wrapper.text()).not.toContain('Complete Fuel Order')
    expect(wrapper.find('.badge-uploaded').text()).toBe('Synced')

    // Local badge for odometer photo, Central badges for pump1 & slip
    expect(wrapper.findAll('.source-local')).toHaveLength(1)
    expect(wrapper.findAll('.source-central')).toHaveLength(2)

    await wrapper.find('.btn-history').trigger('click')
    expect(pushSpy).toHaveBeenCalledWith('/history/history-view')

    wrapper.unmount()
  })

  it('displays Failed sync status and warning banner when sync_queue has a failed entry', async () => {
    const now = new Date().toISOString()

    await db.expenses.put({
      id: 'hist-order-failed',
      detail_id: 'hist-detail-failed',
      expense_number: 4002,
      expense_type_id: 'et-fuel',
      is_fuel_order: true,
      truck_id: 'truck-1',
      driver_id: 'driver-123',
      expense_date: '2026-12-22',
      status: 'Incomplete',
      payment_method: 'Account',
      amount_incl_vat: 0,
      vat_rate_perc: 15,
      supplier_order_number: 'SO-FAIL-1',
      supplier_order_doc_url: null,
      slip_doc_url: null,
      location_id: 'loc-fuel-1',
      litres_pumped: 200,
      price_per_litre: null,
      odometer_km: 161000,
      odometer_photo_url: null,
      pump_photo_1_url: null,
      pump_photo_2_url: null,
      sync_state: 'pending',
      updated_on: now,
    })

    await db.sync_queue.add({
      op_type: 'FUEL_ORDER_COMPLETE',
      entity_id: 'hist-order-failed',
      status: 'failed',
      retry_count: 5,
      last_error: 'Network error',
      payload: {
        op: 'FUEL_ORDER_COMPLETE',
        expenseId: 'hist-order-failed',
        detailId: 'hist-detail-failed',
        expenseTypeId: 'et-fuel',
        truckId: 'truck-1',
        driverId: 'driver-123',
        locationId: 'loc-fuel-1',
        expenseDate: '2026-12-22',
        paymentMethod: 'Account',
        litresPumped: 200,
        odometerKm: 161000,
        amountInclVat: 0,
        vatRatePerc: 15,
        supplierOrderNumber: 'SO-FAIL-1',
        supplierOrderDocUrl: null,
        blobKeys: { odometer: 'a', pump1: 'b', slip: 'c' },
      },
      created_at: now,
    })

    const router = createRouter({ history: createMemoryHistory(), routes })
    await router.push({ path: '/fuel-expense/fuel-order', query: { orderId: 'hist-order-failed' } })
    await router.isReady()

    const wrapper = mount(FuelOrderView, {
      global: { plugins: [router] },
    })

    await vi.waitFor(() => {
      expect(wrapper.find('.badge-failed').exists()).toBe(true)
    })

    expect(wrapper.find('.badge-failed').text()).toBe('Failed')
    expect(wrapper.find('.warning-message').text()).toContain(
      'This order has a sync issue. Please contact support if the problem persists.',
    )
    expect(wrapper.find('.warning-detail').text()).toBe('Network error')

    wrapper.unmount()
  })

  it('blocks CompleteOrderView submission when negotiated fuel cost exceeds expense_type max_expense_amount', async () => {
    const today = new Date().toISOString().slice(0, 10)
    const now = new Date().toISOString()

    await db.trucks.put({
      id: 'truck-max-1',
      name: 'Truck Max',
      registration_number: 'CA-MAX-1',
      fuel_tank_capacity_litre: 800,
      max_range_per_tank_km: 1500,
      prior_max_odometer_km: null,
      status: 'active',
    })

    await db.locations.put({
      id: 'loc-neg-1',
      name: 'Astron Durbanville',
      location_type_id: 'lt-neg',
      location_type_name: 'Fuel - Negotiated',
      address: 'Main Rd',
      latitude: null,
      longitude: null,
      google_maps_url: null,
      status: 'active',
    })

    await db.location_fuel_prices.put({
      id: 'lfp-1',
      location_id: 'loc-neg-1',
      effective_start_date: '2020-01-01',
      effective_end_date: '2099-12-31',
      price_rand_litre: 25.85,
    })

    await db.expense_types.put({
      id: 'et-fuel-capped',
      name: 'Fuel',
      system_code: 'FUEL',
      vat_rate_type: 'zero-rated',
      max_expense_amount: 5000,
      is_driver_expense: true,
      scope_name: 'Single Truck',
      status: 'active',
    })

    await db.expenses.put({
      id: 'order-cap-neg',
      detail_id: 'detail-cap-neg',
      expense_number: 5001,
      expense_type_id: 'et-fuel-capped',
      is_fuel_order: true,
      truck_id: 'truck-max-1',
      driver_id: null,
      expense_date: today,
      status: 'Open Order',
      payment_method: 'Account',
      amount_incl_vat: 0,
      vat_rate_perc: 15,
      supplier_order_number: 'SO-CAP-1',
      supplier_order_doc_url: null,
      slip_doc_url: null,
      location_id: 'loc-neg-1',
      litres_pumped: null,
      price_per_litre: null,
      odometer_km: null,
      odometer_photo_url: null,
      pump_photo_1_url: null,
      pump_photo_2_url: null,
      sync_state: 'synced',
      updated_on: now,
    })

    const dummyBlob = new Blob(['img'], { type: 'image/jpeg' })
    await db.document_blobs.bulkPut([
      {
        key: 'draft_odometer_order-cap-neg',
        entity_id: 'order-cap-neg',
        bucket: 'expense-documents',
        storage_path: '',
        mime_type: 'image/jpeg',
        file_name: 'odo.jpg',
        blob: dummyBlob,
        sync_state: 'cached',
        created_at: now,
      },
      {
        key: 'draft_pump1_order-cap-neg',
        entity_id: 'order-cap-neg',
        bucket: 'expense-documents',
        storage_path: '',
        mime_type: 'image/jpeg',
        file_name: 'p1.jpg',
        blob: dummyBlob,
        sync_state: 'cached',
        created_at: now,
      },
      {
        key: 'draft_slip_order-cap-neg',
        entity_id: 'order-cap-neg',
        bucket: 'expense-documents',
        storage_path: '',
        mime_type: 'image/jpeg',
        file_name: 'slip.jpg',
        blob: dummyBlob,
        sync_state: 'cached',
        created_at: now,
      },
    ])

    const router = createRouter({ history: createMemoryHistory(), routes })
    await router.push({ path: '/fuel-expense/complete-order', query: { orderId: 'order-cap-neg' } })
    await router.isReady()

    const wrapper = mount(CompleteOrderView, {
      global: { plugins: [router] },
    })

    await vi.waitFor(() => {
      expect(wrapper.find('#liters').exists()).toBe(true)
    })

    await wrapper.find('#odometer').setValue(200)
    await wrapper.find('#liters').setValue(500)
    await wrapper.find('form').trigger('submit')

    await vi.waitFor(() => {
      expect(wrapper.find('.error-message').exists()).toBe(true)
    })

    expect(wrapper.find('.error-message').text()).toContain(
      'Expense amount (R12925.00) exceeds maximum allowed amount (R5000.00).',
    )
    expect(await db.sync_queue.count()).toBe(0)

    wrapper.unmount()
  })

  it('blocks CompleteOrderView submission when commercial fuel amount exceeds expense_type max_expense_amount', async () => {
    const today = new Date().toISOString().slice(0, 10)
    const now = new Date().toISOString()

    await db.trucks.put({
      id: 'truck-max-2',
      name: 'Truck Max 2',
      registration_number: 'CA-MAX-2',
      fuel_tank_capacity_litre: 800,
      max_range_per_tank_km: 1500,
      prior_max_odometer_km: null,
      status: 'active',
    })

    await db.locations.put({
      id: 'loc-comm-1',
      name: 'Shell N1',
      location_type_id: 'lt-comm',
      location_type_name: 'Fuel - Commercial',
      address: 'N1 Highway',
      latitude: null,
      longitude: null,
      google_maps_url: null,
      status: 'active',
    })

    await db.expense_types.put({
      id: 'et-fuel-capped',
      name: 'Fuel',
      system_code: 'FUEL',
      vat_rate_type: 'zero-rated',
      max_expense_amount: 5000,
      is_driver_expense: true,
      scope_name: 'Single Truck',
      status: 'active',
    })

    await db.expenses.put({
      id: 'order-cap-comm',
      detail_id: 'detail-cap-comm',
      expense_number: 5002,
      expense_type_id: 'et-fuel-capped',
      is_fuel_order: true,
      truck_id: 'truck-max-2',
      driver_id: null,
      expense_date: today,
      status: 'Open Order',
      payment_method: 'Account',
      amount_incl_vat: 0,
      vat_rate_perc: 15,
      supplier_order_number: 'SO-CAP-2',
      supplier_order_doc_url: null,
      slip_doc_url: null,
      location_id: 'loc-comm-1',
      litres_pumped: null,
      price_per_litre: null,
      odometer_km: null,
      odometer_photo_url: null,
      pump_photo_1_url: null,
      pump_photo_2_url: null,
      sync_state: 'synced',
      updated_on: now,
    })

    const dummyBlob = new Blob(['img'], { type: 'image/jpeg' })
    await db.document_blobs.bulkPut([
      {
        key: 'draft_odometer_order-cap-comm',
        entity_id: 'order-cap-comm',
        bucket: 'expense-documents',
        storage_path: '',
        mime_type: 'image/jpeg',
        file_name: 'odo.jpg',
        blob: dummyBlob,
        sync_state: 'cached',
        created_at: now,
      },
      {
        key: 'draft_pump1_order-cap-comm',
        entity_id: 'order-cap-comm',
        bucket: 'expense-documents',
        storage_path: '',
        mime_type: 'image/jpeg',
        file_name: 'p1.jpg',
        blob: dummyBlob,
        sync_state: 'cached',
        created_at: now,
      },
      {
        key: 'draft_slip_order-cap-comm',
        entity_id: 'order-cap-comm',
        bucket: 'expense-documents',
        storage_path: '',
        mime_type: 'image/jpeg',
        file_name: 'slip.jpg',
        blob: dummyBlob,
        sync_state: 'cached',
        created_at: now,
      },
    ])

    const router = createRouter({ history: createMemoryHistory(), routes })
    await router.push({ path: '/fuel-expense/complete-order', query: { orderId: 'order-cap-comm' } })
    await router.isReady()

    const wrapper = mount(CompleteOrderView, {
      global: { plugins: [router] },
    })

    await vi.waitFor(() => {
      expect(wrapper.find('#amount').exists()).toBe(true)
    })

    await wrapper.find('#odometer').setValue(200)
    await wrapper.find('#liters').setValue(200)
    await wrapper.find('#amount').setValue(6500)
    await wrapper.find('form').trigger('submit')

    await vi.waitFor(() => {
      expect(wrapper.find('.error-message').exists()).toBe(true)
    })

    expect(wrapper.find('.error-message').text()).toContain(
      'Expense amount (R6500.00) exceeds maximum allowed amount (R5000.00).',
    )
    expect(await db.sync_queue.count()).toBe(0)

    wrapper.unmount()
  })
})

describe('Fuel Expense Flow — HomeView Entry Routing', () => {
  beforeEach(async () => {
    vi.restoreAllMocks()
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

    await db.trip_statuses.put({
      id: 'ts-1',
      name: 'Trip not started',
      sort_order: 1,
      status: 'active',
    })

    await db.trucks.put({
      id: 'truck-1',
      name: 'AT001',
      registration_number: 'CA 123-456',
      fuel_tank_capacity_litre: 600,
      max_range_per_tank_km: 1500,
      prior_max_odometer_km: null,
      status: 'active',
    })
  })

  it('bypasses SelectTruckView and routes directly to TruckOrdersView when active load has a truck_id', async () => {
    await db.load_orders.put({
      id: 'load-1',
      load_order_number: 101,
      trucking_hero_client_id: 'client-abc',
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
    })

    await db.load_order_drivers.put({
      id: 'lod-1',
      load_order_id: 'load-1',
      driver_id: 'driver-123',
      is_takeover_driver: false,
    })

    const router = createRouter({ history: createMemoryHistory(), routes })
    await router.push('/')
    await router.isReady()
    const pushSpy = vi.spyOn(router, 'push')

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

    await vi.waitFor(() => {
      expect(wrapper.text()).toContain('AT001')
    })

    const fuelBtn = wrapper
      .findAll('button.action-btn')
      .find((btn) => btn.text().includes('Add Fuel Expense'))
    expect(fuelBtn).toBeDefined()

    await fuelBtn!.trigger('click')

    expect(pushSpy).toHaveBeenCalledWith({
      path: '/fuel-expense/truck-orders',
      query: { truckId: 'truck-1' },
    })

    wrapper.unmount()
  })

  it('routes to SelectTruckView when the driver has no active load', async () => {
    const router = createRouter({ history: createMemoryHistory(), routes })
    await router.push('/')
    await router.isReady()
    const pushSpy = vi.spyOn(router, 'push')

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

    await new Promise((r) => setTimeout(r, 50))
    await flushPromises()

    const fuelBtn = wrapper
      .findAll('button.action-btn')
      .find((btn) => btn.text().includes('Add Fuel Expense'))
    expect(fuelBtn).toBeDefined()

    await fuelBtn!.trigger('click')

    expect(pushSpy).toHaveBeenCalledWith('/fuel-expense/select-truck')

    wrapper.unmount()
  })

  it('routes to SelectTruckView when the active load has no truck_id assigned', async () => {
    await db.load_orders.put({
      id: 'load-no-truck',
      load_order_number: 102,
      trucking_hero_client_id: 'client-abc',
      master_client_id: null,
      commodity_id: null,
      truck_id: null,
      load_order_status_id: 'los-1',
      load_order_status_name: 'Accepted',
      trip_status_id: 'ts-1',
      trip_status_name: 'Trip not started',
      current_stop_sequence: 1,
      is_current_load: true,
      load_confirmation_number: 'CONF-102',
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

    await db.load_order_drivers.put({
      id: 'lod-no-truck',
      load_order_id: 'load-no-truck',
      driver_id: 'driver-123',
      is_takeover_driver: false,
    })

    const router = createRouter({ history: createMemoryHistory(), routes })
    await router.push('/')
    await router.isReady()
    const pushSpy = vi.spyOn(router, 'push')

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

    await vi.waitFor(() => {
      expect(wrapper.text()).toContain('#102')
    })

    const fuelBtn = wrapper
      .findAll('button.action-btn')
      .find((btn) => btn.text().includes('Add Fuel Expense'))
    expect(fuelBtn).toBeDefined()

    await fuelBtn!.trigger('click')

    expect(pushSpy).toHaveBeenCalledWith('/fuel-expense/select-truck')

    wrapper.unmount()
  })
})
