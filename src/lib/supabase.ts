import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { env, isSupabaseConfigured } from '@/lib/env'

/**
 * Single Supabase client for the whole app. `null` when the project is not configured yet,
 * so Phase 1 screens keep working and nothing pretends to be connected.
 * Row Level Security in the database is the real security layer; this client only holds the publishable key.
 */
export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(env.supabaseUrl, env.supabasePublishableKey, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
    })
  : null

/** Use in services: throws a clear error instead of failing silently when Supabase is not configured. */
export function requireSupabase(): SupabaseClient {
  if (!supabase) {
    throw new Error('Supabase is not configured. Copy .env.example to .env.local and add your project URL and publishable key.')
  }
  return supabase
}
