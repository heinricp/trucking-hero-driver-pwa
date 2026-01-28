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
}

export interface OrderRow {
  id: string
  status: 'pending' | 'in_progress' | 'completed' | 'synced' | 'failed' | 'orphaned'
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
  litersPumped?: number
  odometer?: number
  amountRand?: number
  deleted?: boolean
  refuelingLocationName?: string | string[]
  lastEditedBy?: string
  hasPredefinedRate?: boolean
  fuelPrice?: number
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

export interface LoadRow {
  id: string
  referenceNumber: number
  truckId: string
  truckName: string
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
  level: 'info' | 'warn' | 'error'
  message: string
  ts: number
}

class HeroDb extends Dexie {
  profile!: Table<ProfileRow, string>
  orders!: Table<OrderRow, string>
  loads!: Table<LoadRow, string>
  clients!: Table<ClientRow, string>
  locations!: Table<LocationRow, string>
  trucks!: Table<TruckRow, string>
  refuelingLocations!: Table<RefuelingLocationRow, string>
  truckingHeroClients!: Table<TruckingHeroClientRow, string>
  syncQueue!: Table<SyncQueueRow, number>
  logs!: Table<LogRow, number>

  constructor() {
    super('trucking-hero')
    this.version(7).stores({
      profile: 'id',
      orders: 'id, updatedAt, status, truckId',
      loads: 'id, truckId, updatedAt',
      clients: 'id, name, updatedAt',
      locations: 'id, name, updatedAt',
      trucks: 'id, reg, name, updatedAt',
      refuelingLocations: 'id, shortName, updatedAt',
      truckingHeroClients: 'id, name, updatedAt',
      syncQueue: '++id, status, table, ts',
      logs: '++id, ts'
    })
  }
}

let _db: HeroDb | null = null

export function useDb() {
  if (!_db) {
    _db = new HeroDb()
  }
  return _db
}

export async function upsertProfile(row: ProfileRow) {
  const db = useDb()
  await db.profile.put(row)
}

export async function getProfile(): Promise<ProfileRow | undefined> {
  const db = useDb()
  return db.profile.get('me')
}

export async function getOrders(): Promise<OrderRow[]> {
  const db = useDb()
  return db.orders.orderBy('updatedAt').reverse().toArray()
}

export async function getLoads(): Promise<LoadRow[]> {
  const db = useDb()
  return db.loads.toArray()
}

export async function clearDatabase() {
  const db = useDb()
  await Promise.all([
    db.profile.clear(),
    db.orders.clear(),
    db.loads.clear(),
    db.clients.clear(),
    db.locations.clear(),
    db.trucks.clear(),
    db.refuelingLocations.clear(),
    db.truckingHeroClients.clear(),
    db.syncQueue.clear(),
    db.logs.clear()
  ])
}

export async function log(level: LogRow['level'], message: string) {
  const db = useDb()
  await db.logs.add({ level, message, ts: Date.now() })
}
