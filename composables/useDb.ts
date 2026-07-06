import { db, log, type ProfileRow, type LogRow } from '~/utils/db'

export { type ProfileRow, type OrderRow, type RefuelingLocationRow, type TruckingHeroClientRow, type ClientRow, type LoadRow, type LocationRow, type TruckRow, type SyncQueueRow, type LogRow, type TruckExpenseRow, type DriverExpenseRow, type LoadEventRow } from '~/utils/db'

export function useDb() {
  return db
}

export { log } from '~/utils/db'

export async function upsertProfile(row: ProfileRow) {
  await db.profile.put(row)
}

export async function clearDatabase() {
  await Promise.all([
    db.profile.clear(),
    db.orders.clear(),
    db.loads.clear(),
    db.clients.clear(),
    db.locations.clear(),
    db.trucks.clear(),
    db.truckExpenses.clear(),
    db.driverExpenses.clear(),
    db.refuelingLocations.clear(),
    db.truckingHeroClients.clear(),
    db.syncQueue.clear(),
    db.logs.clear(),
    db.loadEvents.clear()
  ])
}

export async function logToDb(level: LogRow['level'], message: string) {
  await log(level, message)
}
