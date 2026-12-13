import 'fake-indexeddb/auto'
import { describe, it, expect, beforeEach } from 'vitest'
import { db } from '../db'
import { dexieAuthStorage } from '../db/authStorage'

describe('dexieAuthStorage Adapter', () => {
  beforeEach(async () => {
    await db.auth_sessions.clear()
  })

  it('stores, retrieves, and removes auth sessions in Dexie', async () => {
    const testKey = 'sb-test-auth-token'
    const testSession = JSON.stringify({
      access_token: 'fake-access-token-123',
      refresh_token: 'fake-refresh-token-456',
      user: { id: 'user-uuid-1' },
    })

    // 1. Initial get should return null
    expect(await dexieAuthStorage.getItem(testKey)).toBeNull()

    // 2. Set item
    await dexieAuthStorage.setItem(testKey, testSession)

    // 3. Verify retrieved value matches
    const retrieved = await dexieAuthStorage.getItem(testKey)
    expect(retrieved).toBe(testSession)

    // Verify row in db table
    const row = await db.auth_sessions.get(testKey)
    expect(row).toBeDefined()
    expect(row?.value).toBe(testSession)

    // 4. Remove item
    await dexieAuthStorage.removeItem(testKey)
    expect(await dexieAuthStorage.getItem(testKey)).toBeNull()
    expect(await db.auth_sessions.get(testKey)).toBeUndefined()
  })
})
