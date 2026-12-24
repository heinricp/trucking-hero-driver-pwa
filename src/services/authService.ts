import { supabase } from '../lib/supabase'
import { db } from '../db'
import type { UserProfileRow, FeatureUsage, Enums } from '../types/domain'
import type { Session, User } from '@supabase/supabase-js'

export class AuthService {
  async getCurrentProfile(): Promise<UserProfileRow | undefined> {
    return await db.user_profile.get('current')
  }

  async getSession(): Promise<Session | null> {
    const { data } = await supabase.auth.getSession()
    return data.session
  }

  async getUser(): Promise<User | null> {
    const { data } = await supabase.auth.getUser()
    return data.user
  }

  async hydrateProfile(session: Session): Promise<UserProfileRow> {
    const userId = session.user.id

    // Fetch user details, tenant client, and roles from Supabase
    const { data: userData, error: userError } = await supabase
      .from('trucking_hero_user')
      .select('*, trucking_hero_client:trucking_hero_client_id(*)')
      .eq('id', userId)
      .single()

    if (userError || !userData) {
      throw new Error(`Failed to load user profile: ${userError?.message || 'User not found'}`)
    }

    const { data: rolesData, error: rolesError } = await supabase
      .from('trucking_hero_user_role')
      .select('app_role')
      .eq('trucking_hero_user_id', userId)

    if (rolesError) {
      throw new Error(`Failed to load user roles: ${rolesError.message}`)
    }

    const roles = (rolesData || []).map((r) => r.app_role) as Enums<'app_role_enum'>[]
    const client = userData.trucking_hero_client as {
      id: string
      name: string
      fuel_order_usage: FeatureUsage
    } | null

    const profile: UserProfileRow = {
      key: 'current',
      user_id: userId,
      trucking_hero_client_id: userData.trucking_hero_client_id,
      tenant_name: client?.name || '',
      country_id: '',
      fuel_order_usage: client?.fuel_order_usage || 'Required',
      username: userData.username,
      first_name: userData.first_name || '',
      last_name: userData.last_name || '',
      full_name: `${userData.first_name || ''} ${userData.last_name || ''}`.trim(),
      email: userData.email || '',
      roles,
      synced_at: new Date().toISOString(),
    }

    // Check Multi-Session Cache Policy (Section 2.1)
    const existingProfile = await db.user_profile.get('current')
    if (existingProfile && existingProfile.user_id !== userId) {
      // Cross-User Device Handover: Clear previous user's domain data
      await db.transaction(
        'rw',
        [
          db.load_orders,
          db.load_order_stops,
          db.load_order_drivers,
          db.load_order_messages,
          db.load_events,
          db.expenses,
          db.document_blobs,
          db.sync_queue,
        ],
        async () => {
          await db.load_orders.clear()
          await db.load_order_stops.clear()
          await db.load_order_drivers.clear()
          await db.load_order_messages.clear()
          await db.load_events.clear()
          await db.expenses.clear()
          await db.document_blobs.clear()
          await db.sync_queue.clear()
        },
      )
      await db.logEvent('info', 'auth', `Cleared domain tables for cross-user login: ${userId}`)
    }

    await db.user_profile.put(profile)
    await db.logEvent('info', 'auth', `Hydrated user profile for ${profile.username} (${userId})`)

    return profile
  }

  async clearLocalAuthSession(): Promise<void> {
    try {
      await supabase.auth.signOut({ scope: 'local' })
    } catch {
      // Fallback if Supabase client signOut throws on corrupted storage
    }
    await db.auth_sessions.clear()
    await db.logEvent('info', 'auth', 'Cleared local auth session for re-authentication')
  }

  async logout(): Promise<void> {
    try {
      await supabase.auth.signOut()
    } catch (err) {
      console.warn('Sign out error:', err)
    }
    await db.user_profile.delete('current')
    await db.logEvent('info', 'auth', 'User logged out')
  }

  async signOut(): Promise<void> {
    return this.logout()
  }
}

export const authService = new AuthService()
