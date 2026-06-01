import { describe, it, expect, vi, beforeEach } from 'vitest'
import 'fake-indexeddb/auto'
import { db, log } from '../utils/db'
import { syncAppLogs } from '../utils/sync-logic'

vi.stubGlobal('$fetch', vi.fn())

describe('App Logs Sync', () => {
  beforeEach(async () => {
    await db.logs.clear()
    await db.profile.clear()
    await db.profile.put({ 
        id: 'me', 
        name: 'Test User', 
        email: 'test@example.com', 
        truckingHeroClientId: 'client1', 
        authToken: 'test-token',
        syncLogs: 'Yes',
        minSyncLogLevel: 'Warning'
    })
  })

  it('log() should mark logs for sync based on profile', async () => {
    await log('info', 'This is info')
    await log('warn', 'This is warning')
    await log('error', 'This is error')

    const logs = await db.logs.toArray()
    const infoLog = logs.find(l => l.message === 'This is info')
    const warnLog = logs.find(l => l.message === 'This is warning')
    const errorLog = logs.find(l => l.message === 'This is error')

    expect(infoLog?.sync).toBe(0)
    expect(warnLog?.sync).toBe(1)
    expect(errorLog?.sync).toBe(1)
  })

  it('log() should allow forced sync', async () => {
    await log('info', 'Forced info', { sync: true })
    const logs = await db.logs.toArray()
    expect(logs[0].sync).toBe(1)
  })

  it('log() should store context as string', async () => {
    await log('info', 'Context log', { context: { foo: 'bar' } })
    const logs = await db.logs.toArray()
    expect(logs[0].context).toBe(JSON.stringify({ foo: 'bar' }))
  })

  it('syncAppLogs should batch logs and call API', async () => {
    // Add 60 logs marked for sync
    const logEntries = []
    for (let i = 0; i < 60; i++) {
        logEntries.push({
            level: 'error' as const,
            message: `Log ${i}`,
            ts: Date.now(),
            sync: 1,
            synced: 0
        })
    }
    // @ts-ignore
    await db.logs.bulkAdd(logEntries)

    const fetchMock = vi.fn().mockResolvedValue({ success: true, count: 50 })
    await syncAppLogs(fetchMock)

    // Should be called 3 times (20 + 20 + 20)
    expect(fetchMock).toHaveBeenCalledTimes(3)
    
    const syncedCount = await db.logs.where('synced').equals(1).count()
    expect(syncedCount).toBe(60)
  })

  it('log() should respect disabled sync in profile even with force sync', async () => {
    await db.profile.update('me', { syncLogs: 'No' })
    await log('error', 'Critical error but sync disabled', { sync: true })
    
    const logs = await db.logs.toArray()
    expect(logs[0].sync).toBe(0)
  })

  it('log() should force sync when enabled in profile', async () => {
    await db.profile.update('me', { syncLogs: 'Yes', minSyncLogLevel: 'Error' })
    await log('info', 'Info log with force sync', { sync: true })
    
    const logs = await db.logs.toArray()
    const logEntry = logs.find(l => l.message === 'Info log with force sync')
    expect(logEntry?.sync).toBe(1)
  })
})
