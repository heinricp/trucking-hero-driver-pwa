import { Dexie, type Table } from 'dexie'

export interface ProfileRow {
  id: string
  name: string
  email: string
}

export interface OrderRow {
  id: string
  status: 'pending' | 'in_progress' | 'completed'
  date: string
  station: string
  truckId: string
  updatedAt: number
}

export interface TruckRow {
  id: string
  reg: string
  makeModel?: string
  updatedAt: number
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
  trucks!: Table<TruckRow, string>
  logs!: Table<LogRow, number>

  constructor() {
    super('trucking-hero')
    this.version(1).stores({
      profile: 'id',
      orders: 'id, updatedAt, status, truckId',
      trucks: 'id, reg, updatedAt',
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
  return db.orders.toArray()
}

export async function log(level: LogRow['level'], message: string) {
  const db = useDb()
  await db.logs.add({ level, message, ts: Date.now() })
}
