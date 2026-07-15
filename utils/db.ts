import pkg from 'dexie'
const { Dexie } = pkg
import type { Table } from 'dexie'

export interface ProfileRow {
  id: string
  airtableId?: string
  name: string
  username?: string
  email: string
  truckingHeroClientId: string
  currentTruckId?: string
  loadsOrdersIds?: string[]
  currentLoadRef?: string | number
  latestNote?: string
  lastSync?: number
  themePreference?: 'auto' | 'light' | 'dark'
  authToken?: string // Added for SW access
  syncLogs?: 'Yes' | 'No'
  minSyncLogLevel?: 'Info' | 'Warning' | 'Error'
}

export interface OrderRow {
  id: string
  status: 'pending' | 'busy' | 'completed' | 'synced' | 'failed' | 'orphaned'
  date: string
  station: string
  truckId: string // Airtable Record ID
  truckName: string // Display Name
  truckingHeroClientId: string
  fuelExpense: string
  updatedAt: number
  supplierOrderNr?: string
  supplierOrderDocUrl?: string
  supplierOrderDocBlob?: Blob
  supplierOrderDocFilename?: string
  litersPumped?: number
  odometer?: number
  odometerPhotoBlob?: Blob
  pumpPhoto1Blob?: Blob
  pumpPhoto2Blob?: Blob
  slipPhotoBlob?: Blob
  amountRand?: number
  deleted?: boolean
  odometerPhotoUrls?: string[]
  pumpPhotoUrls?: string[]
  slipPhotoUrls?: string[]
  refuelingLocationName?: string | string[]
  addedBy?: string
  lastEditedBy?: string
  hasPredefinedRate?: boolean
  fuelPrice?: number | null
}

export interface RefuelingLocationRow {
  id: string
  stationName: string
  shortName: string
  truckingHeroClientId: string[]
  gisLink?: string
  streetNameNumber?: string
  cityTown?: string
  province?: string
  fuelPrice?: number | null
  updatedAt: number
}

export interface TruckingHeroClientRow {
  id: string
  name: string
  updatedAt: number
}

export interface ClientRow {
  id: string
  name: string
  truckingHeroClientId: string[]
  updatedAt: number
}

export interface UserRow {
  id: string
  name: string
  truckingHeroClientId: string[]
  updatedAt: number
}

export interface LoadRow {
  id: string
  referenceNumber: number
  truckId: string
  truckName: string
  driverId?: string
  driverName?: string
  driverTakingOverId?: string
  driverTakingOverName?: string
  initialDriverId?: string
  initialDriverName?: string
  latestNote?: string
  truckingHeroClientId?: string
  truckingHeroClientName?: string
  loadClientId?: string
  loadClientName?: string
  pickupLocation1?: string
  dropOffLocation1?: string
  multiplePickupLocations?: number
  multipleDropOffLocations?: number
  multipleLoadsDriverUpdate?: string
  updatedAt: number
  // New fields for load details
  altRoutePickup?: string
  altRouteDropOff?: string
  altScaleSampleLocation?: string
  gisAltScaleSampleLocation?: string[]
  gisPickupLocation1?: string[]
  pickupDate?: string
  pickupTime?: string
  pickupLocation2?: string
  gisPickupLocation2?: string[]
  pickupLocation3?: string
  gisPickupLocation3?: string[]
  gisDropOffLocation1?: string[]
  dropOffDate?: string
  dropoffTime?: string
  dropOffLocation2?: string
  gisDropOffLocation2?: string[]
  dropOffLocation3?: string
  gisDropOffLocation3?: string[]
  dropOffLocation4?: string
  gisDropOffLocation4?: string[]
  dropOffLocation5?: string
  gisDropOffLocation5?: string[]
  noteDriverToManager?: string
  truckstopOrderDocumentUrl?: string
  truckstopOrderDocumentBlob?: Blob
  truckstopOrderDocumentFilename?: string
  status?: 'pending' | 'synced' | 'failed'
  // Dynamic Flow & Summary Fields
  numberInQueuePickup?: string
  numberInQueueDropoff?: string
  pickupTonEmpty?: number
  pickupTonFull?: number
  dropOffTonFull?: number
  dropOffTonEmpty?: number
  loadTypeFromGoods?: string
  loadDocBlob?: Blob
  loadDocFilename?: string
  offloadDocBlob?: Blob
  offloadDocFilename?: string
  podDocBlob?: Blob
  podDocFilename?: string
  podNumber?: number
  currentLoad?: string
}

export interface LocationRow {
  id: string
  name: string
  updatedAt: number
}

export interface TruckRow {
  id: string
  reg: string
  name: string
  makeModel?: string
  updatedAt: number
  maxRangePerTankKm?: number
  fuelTankCapacityL?: number
  maxOdometerCurrentMonth?: number
  maxTruckWeightTons?: number
}

export interface TruckExpenseRow {
  id: string
  name: string
  expenseType: string
  activeStatus: string
  maxAmount?: number
  truckingHeroClientId: string[]
  updatedAt: number
}

export interface DriverExpenseRow {
  id: string
  status: 'pending' | 'synced' | 'failed' | 'orphaned'
  date: string
  truckId: string
  truckName: string
  truckingHeroClientId: string
  expenseId: string
  expenseName: string
  amountRand: number
  paymentOption: string
  slipPhotoBlob?: Blob
  slipPhotoUrl?: string
  addedBy?: string
  lastEditedBy?: string
  updatedAt: number
}

export interface LoadEventRow {
  id?: number
  type: 'STATUS_CHANGE' | 'PICKUP_SUMMARY' | 'DROPOFF_SUMMARY'
  loadId: string
  referenceNumber: string | number
  driverId: string // used for filtering by user
  prevStatus?: string
  newStatus?: string
  // Summary data
  pickupTonEmpty?: number
  pickupTonFull?: number
  dropOffTonFull?: number
  dropOffTonEmpty?: number
  podNumber?: number
  loadDocBlob?: Blob
  offloadDocBlob?: Blob
  podDocBlob?: Blob
  // Metadata
  updatedAt: number
  status: 'pending' | 'synced' | 'failed' | 'orphaned'
}

export interface SyncQueueRow {
  id?: number
  table: string
  recordId: string
  action: 'create' | 'update' | 'delete'
  payload: any
  status: 'pending' | 'failed'
  retries: number
  error?: string
  ts: number
}

export interface LogRow {
  id?: number
  level: 'debug' | 'info' | 'warn' | 'error'
  message: string
  ts: number
  sync?: number // 1 for true, 0 for false
  synced?: number // 1 for true, 0 for false
  context?: string
  userId?: string
}

export class HeroDb extends Dexie {
  profile!: Table<ProfileRow, string>
  orders!: Table<OrderRow, string>
  loads!: Table<LoadRow, string>
  clients!: Table<ClientRow, string>
  locations!: Table<LocationRow, string>
  trucks!: Table<TruckRow, string>
  users!: Table<UserRow, string>
  truckExpenses!: Table<TruckExpenseRow, string>
  driverExpenses!: Table<DriverExpenseRow, string>
  refuelingLocations!: Table<RefuelingLocationRow, string>
  truckingHeroClients!: Table<TruckingHeroClientRow, string>
  syncQueue!: Table<SyncQueueRow, number>
  logs!: Table<LogRow, number>
  loadEvents!: Table<LoadEventRow, number>

  constructor() {
    super('trucking-hero')
    this.version(20).stores({
      profile: 'id',
      orders: 'id, updatedAt, status, truckId',
      loads: 'id, truckId, updatedAt, status',
      clients: 'id, name, updatedAt',
      locations: 'id, name, updatedAt',
      trucks: 'id, reg, name, updatedAt',
      users: 'id, name, updatedAt',
      truckExpenses: 'id, expenseType, activeStatus, updatedAt',
      driverExpenses: 'id, updatedAt, status, truckId, expenseId',
      refuelingLocations: 'id, shortName, updatedAt',
      truckingHeroClients: 'id, name, updatedAt',
      syncQueue: '++id, status, table, recordId, ts',
      logs: '++id, ts, sync, synced',
      loadEvents: '++id, type, loadId, driverId, updatedAt, status'
    })
  }
}

export const db = new HeroDb()

export async function log(level: LogRow['level'], message: string, options: { sync?: boolean, context?: any } = {}) {
  try {
    const profile = await db.profile.get('me')
    const syncLogsEnabled = profile?.syncLogs === 'Yes'
    let shouldSync = false

    if (syncLogsEnabled) {
      if (options.sync) {
        shouldSync = true
      } else {
        const levels = ['debug', 'info', 'warn', 'error']
        const minLevelStr = (profile.minSyncLogLevel || 'Error').toLowerCase()
        const minLevel = minLevelStr === 'warning' ? 'warn' : minLevelStr
        
        const currentIdx = levels.indexOf(level)
        const minIdx = levels.indexOf(minLevel as any)
        
        if (currentIdx >= minIdx && minIdx !== -1) {
          shouldSync = true
        }
      }
    }

    await db.logs.add({ 
      level, 
      message, 
      ts: Date.now(), 
      sync: shouldSync ? 1 : 0, 
      synced: 0,
      context: options.context ? JSON.stringify(options.context) : undefined,
      userId: profile?.id
    })
  } catch (e) {
    console.error('Logging to IndexedDB failed:', e)
  }
}
