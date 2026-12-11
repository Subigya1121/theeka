import { requireSupabase } from '@/lib/supabase'
import type { Category } from '@/types'
import { unwrap } from './errors'

export async function listCategories(): Promise<Category[]> {
  const sb = requireSupabase()
  return unwrap(await sb.from('professional_categories').select('id, slug, name').eq('is_active', true).order('sort_order'))
}
