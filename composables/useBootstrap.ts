import { useDb, upsertProfile, logToDb } from '~/composables/useDb'
import { useSync } from '~/composables/useSync'

// Minimal bootstrap that ensures Dexie is initialized and seeds empty rows on first run.
// Network sync is intentionally NOT performed here (stub for a later step).
export async function bootstrapAfterLogin() {
  const db = useDb()
  const { startBackgroundSync } = useSync()

  const token = process.client ? localStorage.getItem('hero_token') : null

  // seed profile if missing
  const existingProfile = await db.profile.get('me')
  if (!existingProfile) {
    await upsertProfile({ 
      id: 'me', 
      airtableId: 'recSampleUser',
      username: 'sample_driver',
      name: 'Driver', 
      email: '',
      truckingHeroClientId: 'client-1',
      authToken: token || undefined
    })
  } else if (token && existingProfile.authToken !== token) {
    // Update existing profile with latest token if it changed
    await db.profile.update('me', { authToken: token })
  }

  // create tables (Dexie does this on first open), and ensure arrays exist
  await db.orders.count()
  await db.trucks.count()
  await db.locations.count()
  await db.loads.count()
  await db.refuelingLocations.count()
  await db.truckingHeroClients.count()

  await logToDb('info', 'Bootstrap completed')

  // Start the background sync process
  await startBackgroundSync()
}
