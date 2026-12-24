import { createClient } from '@supabase/supabase-js'
import type { Database } from '../types/database.types'
import { dexieAuthStorage } from '../db/authStorage'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || 'https://placeholder.supabase.co'
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || 'placeholder-anon-key'

export const supabase = createClient<Database>(supabaseUrl, supabaseAnonKey, {
  auth: {
    storage: dexieAuthStorage,
    autoRefreshToken: typeof window !== 'undefined',
    persistSession: true,
    detectSessionInUrl: typeof window !== 'undefined',
  },
})
