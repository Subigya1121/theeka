import { requireSupabase } from '@/lib/supabase'
import { unwrap } from './errors'

export interface AccountPatch {
  full_name?: string
  phone?: string | null
  avatar_path?: string | null
}

export async function updateAccountProfile(userId: string, patch: AccountPatch): Promise<void> {
  const sb = requireSupabase()
  unwrap(await sb.from('profiles').update(patch).eq('id', userId).select('id').single())
}
