import 'fake-indexeddb/auto'
import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { mount, flushPromises } from '@vue/test-utils'
import { router } from '../router'
import { db } from '../db'
import { supabase } from '../lib/supabase'
import { authService } from '../services/authService'
import SessionExpiredView from '../views/SessionExpiredView.vue'
import type { UserProfileRow } from '../types/domain'
import type { Session } from '@supabase/supabase-js'

function makeProfile(userId = 'user-uuid-1'): UserProfileRow {
  return {
    key: 'current',
    user_id: userId,
    trucking_hero_client_id: 'tenant-uuid-1',
    tenant_name: 'Test Carrier',
    country_id: 'country-uuid-1',
    fuel_order_usage: 'Required',
    username: 'driver1',
    first_name: 'John',
    last_name: 'Doe',
    full_name: 'John Doe',
    email: 'driver1@example.com',
    roles: ['driver'],
    synced_at: new Date().toISOString(),
  }
}

describe('Router Authentication & Offline Guard', () => {
  beforeEach(async () => {
    setActivePinia(createPinia())
    await db.user_profile.clear()
    await db.auth_sessions.clear()
    await db.sync_queue.clear()
    await db.load_orders.clear()
    await router.push('/login')
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('redirects unauthenticated users to /login when accessing protected routes', async () => {
    await router.push('/')
    expect(router.currentRoute.value.path).toBe('/login')
    expect(router.currentRoute.value.query.redirect).toBe('/')
  })

  it('allows authenticated navigation to protected routes when offline (!navigator.onLine)', async () => {
    await db.user_profile.put(makeProfile())

    // Mock offline status
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)

    await router.push('/load-details')
    expect(router.currentRoute.value.path).toBe('/load-details')

    await router.push('/expenses/expense-add')
    expect(router.currentRoute.value.path).toBe('/expenses/expense-add')
  })

  it('redirects authenticated users away from /login to /', async () => {
    // Start on another route first
    await router.push('/session-expired')

    await db.user_profile.put(makeProfile())

    // Mock offline or valid session so landing on '/' succeeds
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)

    await router.push('/login')
    expect(router.currentRoute.value.path).toBe('/')
  })

  it('allows navigating directly to /login when online with cached profile but missing or expired Supabase session', async () => {
    await router.push('/session-expired')
    await db.user_profile.put(makeProfile())
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true)

    // Case 1: null session
    vi.spyOn(supabase.auth, 'getSession').mockResolvedValue({
      data: { session: null },
      error: null,
    } as Awaited<ReturnType<typeof supabase.auth.getSession>>)

    await router.push('/login')
    expect(router.currentRoute.value.path).toBe('/login')

    // Case 2: 401 session error
    await router.push('/session-expired')
    vi.spyOn(supabase.auth, 'getSession').mockResolvedValue({
      data: { session: null },
      error: { status: 401, message: 'Invalid Refresh Token' },
    } as unknown as Awaited<ReturnType<typeof supabase.auth.getSession>>)

    await router.push('/login')
    expect(router.currentRoute.value.path).toBe('/login')
  })

  it('redirects /login to / when online with cached profile and valid Supabase session', async () => {
    await router.push('/session-expired')
    await db.user_profile.put(makeProfile())
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true)

    vi.spyOn(supabase.auth, 'getSession').mockResolvedValue({
      data: { session: { access_token: 'valid-token', user: { id: 'user-uuid-1' } } as Session },
      error: null,
    } as Awaited<ReturnType<typeof supabase.auth.getSession>>)

    await router.push('/login')
    expect(router.currentRoute.value.path).toBe('/')
  })

  it('SessionExpiredView Log In clears db.auth_sessions, preserves profile & sync_queue, and navigates to /login without looping', async () => {
    await db.user_profile.put(makeProfile('user-uuid-1'))
    await db.auth_sessions.put({ key: 'sb-stale-token', value: '{"refresh_token":"revoked"}' })
    await db.sync_queue.put({
      id: 'queue-item-1',
      operation_type: 'ADD_LOAD_MESSAGE',
      payload: {
        messageId: 'msg-1',
        loadOrderId: 'load-1',
        message: 'Arrived at gate',
      },
      status: 'pending',
      retry_count: 0,
      created_at: new Date().toISOString(),
    })

    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true)
    const signOutSpy = vi
      .spyOn(supabase.auth, 'signOut')
      .mockResolvedValue({ error: null } as Awaited<ReturnType<typeof supabase.auth.signOut>>)
    vi.spyOn(supabase.auth, 'getSession').mockResolvedValue({
      data: { session: null },
      error: { status: 400, message: 'Invalid Refresh Token: Already Used' },
    } as unknown as Awaited<ReturnType<typeof supabase.auth.getSession>>)

    await router.push('/session-expired')
    expect(router.currentRoute.value.path).toBe('/session-expired')

    const wrapper = mount(SessionExpiredView, {
      global: {
        plugins: [router],
      },
    })

    await wrapper.get('.btn-login').trigger('click')
    await flushPromises()
    await vi.waitFor(() => {
      expect(router.currentRoute.value.path).toBe('/login')
    })

    expect(signOutSpy).toHaveBeenCalledWith({ scope: 'local' })
    expect(await db.auth_sessions.count()).toBe(0)
    expect((await db.user_profile.get('current'))?.user_id).toBe('user-uuid-1')
    expect(await db.sync_queue.count()).toBe(1)
    expect(router.currentRoute.value.query.reauth).toBe('1')
  })

  it('preserves cross-user handover detection after clearLocalAuthSession()', async () => {
    await db.user_profile.put(makeProfile('driver-old'))
    await db.auth_sessions.put({ key: 'sb-old', value: '{}' })
    await db.sync_queue.put({
      id: 'queue-old-driver',
      operation_type: 'ADD_LOAD_MESSAGE',
      payload: {
        messageId: 'msg-old',
        loadOrderId: 'load-old',
        message: 'Old driver note',
      },
      status: 'pending',
      retry_count: 0,
      created_at: new Date().toISOString(),
    })

    vi.spyOn(supabase.auth, 'signOut').mockResolvedValue({ error: null } as Awaited<
      ReturnType<typeof supabase.auth.signOut>
    >)

    // Step 1: Clear expired session on SessionExpiredView
    await authService.clearLocalAuthSession()
    expect(await db.auth_sessions.count()).toBe(0)
    expect((await db.user_profile.get('current'))?.user_id).toBe('driver-old')
    expect(await db.sync_queue.count()).toBe(1)

    // Step 2: Different driver logs in and hydrates profile -> previous driver's queue must be wiped
    vi.spyOn(supabase, 'from').mockImplementation((table: string) => {
      if (table === 'trucking_hero_user') {
        return {
          select: () => ({
            eq: () => ({
              single: async () => ({
                data: {
                  id: 'driver-new',
                  trucking_hero_client_id: 'tenant-uuid-1',
                  username: 'driver2',
                  first_name: 'Jane',
                  last_name: 'Smith',
                  email: 'driver2@example.com',
                  trucking_hero_client: {
                    id: 'tenant-uuid-1',
                    name: 'Test Carrier',
                    fuel_order_usage: 'Required',
                  },
                },
                error: null,
              }),
            }),
          }),
        } as unknown as ReturnType<typeof supabase.from>
      }
      return {
        select: () => ({
          eq: async () => ({
            data: [{ app_role: 'driver' }],
            error: null,
          }),
        }),
      } as unknown as ReturnType<typeof supabase.from>
    })

    await authService.hydrateProfile({ user: { id: 'driver-new' } } as Session)

    expect((await db.user_profile.get('current'))?.user_id).toBe('driver-new')
    expect(await db.sync_queue.count()).toBe(0)
  })
})
