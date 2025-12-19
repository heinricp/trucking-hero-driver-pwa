import { useDb, upsertProfile, log } from '~/composables/useDb'

// Minimal bootstrap that ensures Dexie is initialized and seeds empty rows on first run.
// Network sync is intentionally NOT performed here (stub for a later step).
export async function bootstrapAfterLogin() {
  const db = useDb()

  // seed profile if missing
  const existingProfile = await db.profile.get('me')
  if (!existingProfile) {
    await upsertProfile({ 
      id: 'me', 
      name: 'Driver', 
      email: '',
      truckingHeroClientId: 'client-1'
    })
  }

  // create tables (Dexie does this on first open), and ensure arrays exist
  const ordersCount = await db.orders.count()
  const trucksCount = await db.trucks.count()
  const loadsCount = await db.loads.count()

  // Optional: add a tiny sample so UI has something to render on first boot
  if (loadsCount === 0) {
    await db.loads.bulkPut([
      {
        id: 'load-1',
        truckId: 'truck-1',
        truckName: 'Demo Truck (ABC-123)',
        latestNote: 'Pickup at Warehouse A by 10 AM',
        pickupLocation1: 'Warehouse A, Port City',
        updatedAt: Date.now()
      }
    ])
  }

  if (ordersCount === 0) {
    await db.orders.bulkPut([
      {
        id: 'ord-1',
        status: 'pending',
        date: new Date().toISOString().slice(0, 10),
        station: 'Sample Fuel Station',
        truckId: 'truck-1',
        updatedAt: Date.now()
      }
    ])
  }

  if (trucksCount === 0) {
    await db.trucks.bulkPut([
      {
        id: 'truck-1',
        reg: 'ABC-123',
        name: 'T01',
        makeModel: 'Demo Truck',
        updatedAt: Date.now()
      }
    ])
  }

  await log('info', 'Bootstrap completed')
}
