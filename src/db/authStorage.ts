import type { SupportedStorage } from '@supabase/supabase-js'
import { db } from './index'

export const dexieAuthStorage: SupportedStorage = {
  async getItem(key: string): Promise<string | null> {
    const row = await db.auth_sessions.get(key)
    return row?.value ?? null
  },
  async setItem(key: string, value: string): Promise<void> {
    await db.auth_sessions.put({
      key,
      value,
      updated_at: new Date().toISOString(),
    })
  },
  async removeItem(key: string): Promise<void> {
    await db.auth_sessions.delete(key)
  },
}
