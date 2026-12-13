import 'fake-indexeddb/auto'
import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest'
import { router } from '../router'
import { db } from '../db'
import type { UserProfileRow } from '../types/domain'

describe('Router Authentication & Offline Guard', () => {
  beforeEach(async () => {
    await db.user_profile.clear()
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
    // Populate cached user profile
    const profile: UserProfileRow = {
      key: 'current',
      user_id: 'user-uuid-1',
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
    await db.user_profile.put(profile)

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

    const profile: UserProfileRow = {
      key: 'current',
      user_id: 'user-uuid-1',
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
    await db.user_profile.put(profile)

    // Mock offline or valid session so landing on '/' succeeds
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)

    await router.push('/login')
    expect(router.currentRoute.value.path).toBe('/')
  })
})
