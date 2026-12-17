import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createRouter, createMemoryHistory } from 'vue-router'
import { db } from '../db'
import { authService } from '../services/authService'
import { routes } from '../router'
import { supabase } from '../lib/supabase'

describe('Offline Auth & Sync Resilience', () => {
  const originalOnLine = navigator.onLine

  beforeEach(async () => {
    setActivePinia(createPinia())
    await Promise.all(db.tables.map((t) => t.clear()))
  })

  afterEach(() => {
    Object.defineProperty(navigator, 'onLine', {
      value: originalOnLine,
      configurable: true,
      writable: true,
    })
    vi.restoreAllMocks()
  })

  it('allows navigation and does not redirect to /session-expired or /login when offline with expired/absent session', async () => {
    // 1. Seed existing local user profile from previous session
    await db.user_profile.put({
      key: 'current',
      user_id: 'driver-offline-1',
      trucking_hero_client_id: 'client-1',
      tenant_name: 'Client 1',
      country_id: 'country-za',
      fuel_order_usage: 'Required',
      roles: ['driver'],
      username: 'offlinedriver',
      first_name: 'Offline',
      last_name: 'Driver',
      full_name: 'Offline Driver',
      email: 'offline@example.com',
      synced_at: new Date(Date.now() - 3600 * 1000).toISOString(),
    })

    // 2. Set offline
    Object.defineProperty(navigator, 'onLine', {
      value: false,
      configurable: true,
      writable: true,
    })

    // 3. Mock Supabase session to simulate expired / missing remote session
    vi.spyOn(supabase.auth, 'getSession').mockResolvedValue({
      data: { session: null },
      error: { name: 'AuthApiError', message: 'JWT expired', status: 401 },
    } as never)

    // 4. Create router with application routes and guards
    const router = createRouter({
      history: createMemoryHistory(),
      routes,
    })

    // Navigate to protected home route
    await router.push('/')
    expect(router.currentRoute.value.path).toBe('/')

    // Navigate to load details
    await router.push('/load-details')
    expect(router.currentRoute.value.path).toBe('/load-details')

    // Navigate to add expense
    await router.push('/expenses/expense-add')
    expect(router.currentRoute.value.path).toBe('/expenses/expense-add')

    // Verify it was NOT redirected to session-expired or login
    expect(router.currentRoute.value.path).not.toBe('/session-expired')
    expect(router.currentRoute.value.path).not.toBe('/login')
  })

  it('preserves pending sync_queue items and local domain data on same-user re-login', async () => {
    // 1. Seed existing profile for user-1
    await db.user_profile.put({
      key: 'current',
      user_id: 'user-1',
      trucking_hero_client_id: 'client-abc',
      tenant_name: 'Client ABC',
      country_id: 'country-za',
      fuel_order_usage: 'Required',
      roles: ['driver'],
      username: 'driver1',
      first_name: 'Driver',
      last_name: 'One',
      full_name: 'Driver One',
      email: 'driver1@example.com',
      synced_at: new Date().toISOString(),
    })

    // 2. Seed pending sync_queue items
    await db.sync_queue.bulkPut([
      {
        id: 1,
        op_type: 'STOP_QUEUE_UPDATE',
        entity_id: 'stop-1',
        payload: { op: 'STOP_QUEUE_UPDATE', stopId: 'stop-1', queueOrderNumber: 2 },
        retry_count: 0,
        status: 'pending',
        created_at: new Date().toISOString(),
      },
      {
        id: 2,
        op_type: 'DRIVER_EXPENSE_CREATE',
        entity_id: 'exp-1',
        payload: {
          op: 'DRIVER_EXPENSE_CREATE',
          expenseId: 'exp-1',
          detailId: 'det-1',
          expenseTypeId: 'et-toll',
          expenseDate: '2026-12-21',
          amountInclVat: 150,
          vatRatePerc: 15,
          paymentMethod: 'Bank Card',
          driverId: 'user-1',
          truckId: 'truck-1',
          blobKeys: { slip: 'exp-1:slip' },
        },
        retry_count: 0,
        status: 'pending',
        created_at: new Date().toISOString(),
      },
    ])

    // 3. Seed domain load order
    await db.load_orders.put({
      id: 'load-1',
      load_order_number: 5500,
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
      load_confirmation_number: 'LC-5500',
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

    // 4. Mock Supabase user query for hydrateProfile
    vi.spyOn(supabase, 'from').mockImplementation((table: string) => {
      if (table === 'trucking_hero_user') {
        return {
          select: () => ({
            eq: () => ({
              single: () =>
                Promise.resolve({
                  data: {
                    id: 'user-1',
                    trucking_hero_client_id: 'client-abc',
                    username: 'driver1',
                    first_name: 'Driver',
                    last_name: 'One',
                    email: 'driver1@example.com',
                    status: 'active',
                    trucking_hero_client: {
                      id: 'client-abc',
                      name: 'Client ABC',
                      fuel_order_usage: 'Required',
                    },
                  },
                  error: null,
                }),
            }),
          }),
        } as never
      }
      if (table === 'trucking_hero_user_role') {
        return {
          select: () => ({
            eq: () => Promise.resolve({ data: [{ app_role: 'driver' }], error: null }),
          }),
        } as never
      }
      return { select: () => Promise.resolve({ data: [], error: null }) } as never
    })

    // 5. Hydrate same user
    await authService.hydrateProfile({
      user: { id: 'user-1', email: 'driver1@example.com' },
    } as never)

    // 6. Assert queue and domain tables are preserved
    const queue = await db.sync_queue.toArray()
    expect(queue).toHaveLength(2)
    expect(queue.map((q) => q.op_type)).toEqual(['STOP_QUEUE_UPDATE', 'DRIVER_EXPENSE_CREATE'])

    const load = await db.load_orders.get('load-1')
    expect(load).toBeDefined()
    expect(load?.load_order_number).toBe(5500)
  })

  it('clears domain tables and pending sync_queue on cross-user login', async () => {
    // 1. Seed user-1 data
    await db.user_profile.put({
      key: 'current',
      user_id: 'user-1',
      trucking_hero_client_id: 'client-abc',
      tenant_name: 'Client ABC',
      country_id: 'country-za',
      fuel_order_usage: 'Required',
      roles: ['driver'],
      username: 'driver1',
      first_name: 'Driver',
      last_name: 'One',
      full_name: 'Driver One',
      email: 'driver1@example.com',
      synced_at: new Date().toISOString(),
    })

    await db.sync_queue.put({
      id: 1,
      op_type: 'STOP_QUEUE_UPDATE',
      entity_id: 'stop-1',
      payload: { op: 'STOP_QUEUE_UPDATE', stopId: 'stop-1', queueOrderNumber: 2 },
      retry_count: 0,
      status: 'pending',
      created_at: new Date().toISOString(),
    })

    await db.load_orders.put({
      id: 'load-user1',
      load_order_number: 1111,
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
      load_confirmation_number: 'LC-1111',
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

    await db.load_order_stops.put({
      id: 'stop-user1',
      load_order_id: 'load-user1',
      stop_type_id: 'st-pickup',
      stop_type_code: 'PICKUP',
      location_id: 'loc-1',
      location_sequence_number: 1,
      scheduled_date: null,
      scheduled_time: null,
      alternative_route_url: null,
      queue_order_number: null,
      queue_updated_on: null,
      is_completed: false,
      completed_on: null,
    })

    await db.load_order_drivers.put({
      id: 'lod-user1',
      load_order_id: 'load-user1',
      driver_id: 'user-1',
      is_takeover_driver: false,
    })

    await db.load_order_messages.put({
      id: 'msg-user1',
      load_order_id: 'load-user1',
      sender_user_id: 'user-1',
      message_text: 'Hello from user 1',
      is_acknowledged: false,
      created_on: new Date().toISOString(),
    })

    await db.expenses.put({
      id: 'exp-user1',
      expense_type_id: 'et-1',
      expense_type_name: 'Toll',
      system_code: 'TOLL',
      is_fuel: false,
      expense_date: '2026-12-21',
      amount_incl_vat: 200,
      vat_rate_perc: 15,
      payment_method: 'Account',
      supplier_order_number: null,
      slip_doc_url: null,
      status: 'Incomplete',
      driver_id: 'user-1',
      driver_name: 'Driver One',
      truck_id: 'truck-1',
      truck_name: 'Truck 1',
      fuel_detail: null,
      sync_state: 'synced',
    })

    await db.document_blobs.put({
      key: 'blob-user1',
      blob: new Blob(['data']),
      mime_type: 'image/jpeg',
      byte_size: 4,
      status: 'pending',
      created_at: new Date().toISOString(),
    })

    // 2. Mock Supabase response for new user (user-2)
    vi.spyOn(supabase, 'from').mockImplementation((table: string) => {
      if (table === 'trucking_hero_user') {
        return {
          select: () => ({
            eq: () => ({
              single: () =>
                Promise.resolve({
                  data: {
                    id: 'user-2',
                    trucking_hero_client_id: 'client-def',
                    username: 'driver2',
                    first_name: 'Driver',
                    last_name: 'Two',
                    email: 'driver2@example.com',
                    status: 'active',
                    trucking_hero_client: {
                      id: 'client-def',
                      name: 'Client DEF',
                      fuel_order_usage: 'Required',
                    },
                  },
                  error: null,
                }),
            }),
          }),
        } as never
      }
      if (table === 'trucking_hero_user_role') {
        return {
          select: () => ({
            eq: () => Promise.resolve({ data: [{ app_role: 'driver' }], error: null }),
          }),
        } as never
      }
      return { select: () => Promise.resolve({ data: [], error: null }) } as never
    })

    // 3. Hydrate new user (user-2)
    await authService.hydrateProfile({
      user: { id: 'user-2', email: 'driver2@example.com' },
    } as never)

    // 4. Assert domain tables and sync_queue were cleared
    expect(await db.sync_queue.count()).toBe(0)
    expect(await db.load_orders.count()).toBe(0)
    expect(await db.load_order_stops.count()).toBe(0)
    expect(await db.load_order_drivers.count()).toBe(0)
    expect(await db.load_order_messages.count()).toBe(0)
    expect(await db.expenses.count()).toBe(0)
    expect(await db.document_blobs.count()).toBe(0)

    // Verify current profile is user-2
    const profile = await db.user_profile.get('current')
    expect(profile?.user_id).toBe('user-2')
    expect(profile?.username).toBe('driver2')
  })
})
