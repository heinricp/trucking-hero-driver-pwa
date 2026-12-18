import Dexie, { type EntityTable } from 'dexie'
import type {
  AuthSessionRow,
  UserProfileRow,
  TruckRow,
  DriverRow,
  LocationRow,
  LocationFuelPriceRow,
  MasterClientRow,
  CommodityRow,
  TripStatusRow,
  TripStopTypeRow,
  VatRateRow,
  ExpenseTypeRow,
  ExpenseTypeTruckRow,
  LoadOrderRow,
  LoadOrderStopRow,
  LoadOrderDriverRow,
  LoadOrderMessageRow,
  LoadEventRow,
  LocalExpenseRow,
  DocumentBlobRow,
  AppLogRow,
} from '../types/domain'
import type { SyncQueueItem } from '../types/sync'

const MAX_APP_LOGS = 1000

export class TruckingHeroDriverDb extends Dexie {
  auth_sessions!: EntityTable<AuthSessionRow, 'key'>
  user_profile!: EntityTable<UserProfileRow, 'key'>

  // Reference & Lookup Tables
  trucks!: EntityTable<TruckRow, 'id'>
  drivers!: EntityTable<DriverRow, 'id'>
  locations!: EntityTable<LocationRow, 'id'>
  location_fuel_prices!: EntityTable<LocationFuelPriceRow, 'id'>
  master_clients!: EntityTable<MasterClientRow, 'id'>
  commodities!: EntityTable<CommodityRow, 'id'>
  trip_statuses!: EntityTable<TripStatusRow, 'id'>
  trip_stop_types!: EntityTable<TripStopTypeRow, 'id'>
  vat_rates!: EntityTable<VatRateRow, 'id'>
  expense_types!: EntityTable<ExpenseTypeRow, 'id'>
  expense_type_trucks!: EntityTable<ExpenseTypeTruckRow, 'id'>

  // Operational Load Tables (Normalized)
  load_orders!: EntityTable<LoadOrderRow, 'id'>
  load_order_stops!: EntityTable<LoadOrderStopRow, 'id'>
  load_order_drivers!: EntityTable<LoadOrderDriverRow, 'id'>
  load_order_messages!: EntityTable<LoadOrderMessageRow, 'id'>
  load_events!: EntityTable<LoadEventRow, 'id'>

  // Operational Fuel & Ad-Hoc Driver Expenses
  expenses!: EntityTable<LocalExpenseRow, 'id'>

  // Offline Binary Storage, Domain Sync Queue & Local Diagnostics
  document_blobs!: EntityTable<DocumentBlobRow, 'key'>
  sync_queue!: EntityTable<SyncQueueItem, 'id'>
  app_logs!: EntityTable<AppLogRow, 'id'>

  constructor() {
    super('TruckingHeroDriverDb')

    this.version(1).stores({
      auth_sessions: 'key',
      user_profile: 'key, user_id, trucking_hero_client_id',

      trucks: 'id, status, registration_number',
      drivers: 'id, status, username',
      locations: 'id, location_type_name, status',
      location_fuel_prices: 'id, location_id, [location_id+effective_start_date]',
      master_clients: 'id, status',
      commodities: 'id, status',
      trip_statuses: 'id, name, sort_order',
      trip_stop_types: 'id, code',
      vat_rates: 'id, vat_rate_type',
      expense_types: 'id, system_code, is_driver_expense, status',
      expense_type_trucks: 'id, expense_type_id, truck_id, [expense_type_id+truck_id]',

      load_orders: 'id, load_order_number, truck_id, trip_status_id, is_current_load, updated_on',
      load_order_stops:
        'id, load_order_id, [load_order_id+location_sequence_number], stop_type_code, is_completed',
      load_order_drivers:
        'id, load_order_id, driver_id, [load_order_id+is_takeover_driver], [driver_id+is_takeover_driver]',
      load_order_messages: 'id, load_order_id, created_on',
      load_events: '++id, load_order_id, driver_id, event_type, created_at, sync_state',

      expenses:
        'id, expense_type_id, truck_id, driver_id, status, is_fuel_order, expense_date, sync_state',

      document_blobs: 'key, entity_id, bucket, storage_path, sync_state',
      sync_queue: '++id, status, op_type, entity_id, created_at',
      app_logs: '++id, level, category, timestamp',
    })
  }

  async logEvent(
    level: AppLogRow['level'],
    category: AppLogRow['category'],
    message: string,
    context?: Record<string, unknown>,
  ): Promise<void> {
    try {
      const timestamp = new Date().toISOString()
      await this.app_logs.add({
        timestamp,
        level,
        category,
        message,
        context,
      })

      const count = await this.app_logs.count()
      if (count > MAX_APP_LOGS) {
        const excess = count - MAX_APP_LOGS
        const oldest = await this.app_logs.orderBy('id').limit(excess).primaryKeys()
        if (oldest.length > 0) {
          await this.app_logs.bulkDelete(oldest)
        }
      }
    } catch (err) {
      console.error('Failed to write app log to Dexie:', err)
    }
  }
}

export const db = new TruckingHeroDriverDb()

export async function cleanupLegacyDatabases(): Promise<void> {
  try {
    if (typeof Dexie.getDatabaseNames === 'function') {
      const names = await Dexie.getDatabaseNames()
      const legacyNames = ['HeroDb', 'TruckingHeroDB']
      for (const legacyName of legacyNames) {
        if (names.includes(legacyName)) {
          await Dexie.delete(legacyName)
          console.log(`[DB] Cleaned up legacy database: ${legacyName}`)
        }
      }
    }
  } catch (err) {
    console.warn('[DB] Legacy database cleanup check skipped or failed:', err)
  }
}

export async function initDatabase(): Promise<TruckingHeroDriverDb> {
  await cleanupLegacyDatabases()
  if (!db.isOpen()) {
    await db.open()
  }
  return db
}
