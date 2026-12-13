import 'fake-indexeddb/auto'
import { describe, it, expect, beforeEach } from 'vitest'
import Dexie from 'dexie'
import { TruckingHeroDriverDb, cleanupLegacyDatabases } from '../db'

describe('TruckingHeroDriverDb & Legacy Cleanup', () => {
  let db: TruckingHeroDriverDb

  beforeEach(async () => {
    db = new TruckingHeroDriverDb()
    await db.open()
  })

  it('initializes all expected domain tables and stores', () => {
    expect(db.tables.map((t) => t.name)).toEqual(
      expect.arrayContaining([
        'auth_sessions',
        'user_profile',
        'trucks',
        'drivers',
        'locations',
        'location_fuel_prices',
        'master_clients',
        'commodities',
        'trip_statuses',
        'trip_stop_types',
        'vat_rates',
        'expense_types',
        'expense_type_trucks',
        'load_orders',
        'load_order_stops',
        'load_order_drivers',
        'load_order_messages',
        'expenses',
        'document_blobs',
        'sync_queue',
        'app_logs',
      ]),
    )
  })

  it('ring-buffers app_logs at 1000 records', async () => {
    await db.app_logs.clear()

    // Add 1005 logs
    const logs = []
    for (let i = 1; i <= 1005; i++) {
      logs.push({
        timestamp: new Date().toISOString(),
        level: 'info' as const,
        category: 'sync' as const,
        message: `Log message #${i}`,
      })
    }

    await db.app_logs.bulkAdd(logs)
    expect(await db.app_logs.count()).toBe(1005)

    // Trigger ring-buffer trim via logEvent
    await db.logEvent('info', 'sync', 'Trigger log')

    const count = await db.app_logs.count()
    expect(count).toBeLessThanOrEqual(1000)
  })

  it('cleans up legacy HeroDb and TruckingHeroDB instances', async () => {
    // Create legacy test databases
    const heroDb = new Dexie('HeroDb')
    heroDb.version(1).stores({ test: 'id' })
    await heroDb.open()

    const truckingHeroDb = new Dexie('TruckingHeroDB')
    truckingHeroDb.version(1).stores({ test: 'id' })
    await truckingHeroDb.open()

    let dbs = await Dexie.getDatabaseNames()
    expect(dbs).toContain('HeroDb')
    expect(dbs).toContain('TruckingHeroDB')

    await cleanupLegacyDatabases()

    dbs = await Dexie.getDatabaseNames()
    expect(dbs).not.toContain('HeroDb')
    expect(dbs).not.toContain('TruckingHeroDB')
  })
})
