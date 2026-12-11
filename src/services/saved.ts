import { requireSupabase } from '@/lib/supabase'
import type { DirectoryProfessional } from '@/types'
import { unwrap } from './errors'
import { getProfessionalsByIds } from './professionals'

export async function listSavedIds(userId: string): Promise<string[]> {
  const sb = requireSupabase()
  const rows = unwrap(await sb.from('saved_professionals').select('professional_id').eq('user_id', userId).order('created_at', { ascending: false }))
  return rows.map((r: { professional_id: string }) => r.professional_id)
}

/** Saved professionals that are still verified (others drop out of the directory view). */
export async function listSavedProfessionals(userId: string): Promise<DirectoryProfessional[]> {
  const ids = await listSavedIds(userId)
  const found = await getProfessionalsByIds(ids)
  return ids.map((id) => found.find((p) => p.id === id)).filter((p): p is DirectoryProfessional => Boolean(p))
}

export async function saveProfessional(userId: string, professionalId: string): Promise<void> {
  const sb = requireSupabase()
  unwrap(await sb.from('saved_professionals').insert({ user_id: userId, professional_id: professionalId }).select('professional_id').single())
}

export async function unsaveProfessional(userId: string, professionalId: string): Promise<void> {
  const sb = requireSupabase()
  unwrap(await sb.from('saved_professionals').delete().eq('user_id', userId).eq('professional_id', professionalId).select('professional_id'))
}
