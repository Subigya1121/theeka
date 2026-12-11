import { requireSupabase } from '@/lib/supabase'
import type {
  AvailabilitySlot, ContactPreference, DirectoryProfessional, PortfolioItem, ProfessionalProfile,
  ServiceLocation, Skill, VerificationSubmission, Availability,
} from '@/types'
import { AppError, unwrap, unwrapCount } from './errors'
import { removeFile } from './storage'

export const PAGE_SIZE = 12
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

// ---------------------------------------------------------------- public discovery

export type SortKey = 'newest' | 'experience' | 'name'

export interface ProfessionalFilters {
  q: string
  category: string
  district: string
  minExperience: number
  availability: '' | Availability
  sort: SortKey
}

export const DEFAULT_FILTERS: ProfessionalFilters = {
  q: '', category: '', district: '', minExperience: 0, availability: '', sort: 'newest',
}

export interface SearchResult { items: DirectoryProfessional[]; total: number }

/** Characters that would break PostgREST's or() syntax or act as LIKE wildcards. */
const cleanTerm = (term: string): string => term.replace(/[%_,()*\\:]/g, ' ').replace(/\s+/g, ' ').trim()

export async function searchProfessionals(filters: ProfessionalFilters, page: number): Promise<SearchResult> {
  const sb = requireSupabase()
  let query = sb.from('professional_directory').select('*', { count: 'exact' })

  if (filters.category) query = query.eq('category_slug', filters.category)
  if (filters.district) query = query.contains('locations', JSON.stringify([{ district: filters.district }]))
  if (filters.minExperience > 0) query = query.gte('years_experience', filters.minExperience)
  if (filters.availability) query = query.eq('availability', filters.availability)

  const term = cleanTerm(filters.q)
  if (term) {
    query = query.or(
      `full_name.ilike.%${term}%,title.ilike.%${term}%,skills_text.ilike.%${term}%,locations_text.ilike.%${term}%,category_name.ilike.%${term}%`,
    )
  }

  if (filters.sort === 'experience') query = query.order('years_experience', { ascending: false, nullsFirst: false })
  else if (filters.sort === 'name') query = query.order('full_name', { ascending: true })
  else query = query.order('created_at', { ascending: false })
  query = query.order('id') // stable ordering across pages

  const from = (Math.max(1, page) - 1) * PAGE_SIZE
  const { data, error, count } = await query.range(from, from + PAGE_SIZE - 1)
  if (error) throw new AppError('Could not load professionals. Please try again.', error.code)
  return { items: (data ?? []) as DirectoryProfessional[], total: count ?? 0 }
}

export async function getProfessional(id: string): Promise<DirectoryProfessional | null> {
  if (!UUID.test(id)) return null
  const sb = requireSupabase()
  const data = unwrap(await sb.from('professional_directory').select('*').eq('id', id).maybeSingle())
  return (data as DirectoryProfessional | null) ?? null
}

export async function getProfessionalsByIds(ids: string[]): Promise<DirectoryProfessional[]> {
  if (ids.length === 0) return []
  const sb = requireSupabase()
  return (unwrap(await sb.from('professional_directory').select('*').in('id', ids)) ?? []) as DirectoryProfessional[]
}

export async function getPublicPortfolio(professionalId: string): Promise<PortfolioItem[]> {
  const sb = requireSupabase()
  return unwrap(await sb.from('professional_portfolio').select('*').eq('professional_id', professionalId).order('sort_order').order('created_at'))
}

export async function getPublicAvailability(professionalId: string): Promise<AvailabilitySlot[]> {
  const sb = requireSupabase()
  return unwrap(await sb.from('professional_availability').select('*').eq('professional_id', professionalId).order('day_of_week').order('start_time'))
}

// ---------------------------------------------------------------- the signed-in professional

export interface MyProfessional {
  profile: ProfessionalProfile
  skills: Skill[]
  locations: ServiceLocation[]
  slots: AvailabilitySlot[]
  portfolio: PortfolioItem[]
  submissions: VerificationSubmission[]
}

export interface VerificationDocumentDraft {
  object_path: string
  professional_id: string
  file_name: string
  state: 'ready' | 'deleting'
  created_at: string
}

/** Creates the DRAFT professional profile for the current account (idempotent, done by a database function). */
export async function becomeProfessional(): Promise<string> {
  const sb = requireSupabase()
  return unwrap(await sb.rpc('become_professional')) as string
}

export async function loadMyProfessional(userId: string): Promise<MyProfessional | null> {
  const sb = requireSupabase()
  const profile = unwrap(await sb.from('professional_profiles').select('*').eq('user_id', userId).maybeSingle()) as ProfessionalProfile | null
  if (!profile) return null
  const [skills, locations, slots, portfolio, submissions] = await Promise.all([
    sb.from('professional_skills').select('*').eq('professional_id', profile.id).order('created_at'),
    sb.from('professional_locations').select('*').eq('professional_id', profile.id).order('created_at'),
    sb.from('professional_availability').select('*').eq('professional_id', profile.id).order('day_of_week').order('start_time'),
    sb.from('professional_portfolio').select('*').eq('professional_id', profile.id).order('sort_order').order('created_at'),
    sb.from('verification_submissions').select('*').eq('professional_id', profile.id).order('submitted_at', { ascending: false }),
  ])
  return {
    profile,
    skills: unwrap(skills), locations: unwrap(locations), slots: unwrap(slots),
    portfolio: unwrap(portfolio), submissions: unwrap(submissions),
  }
}

export interface ProfessionalPatch {
  category_id?: string | null
  title?: string | null
  bio?: string | null
  service_description?: string | null
  years_experience?: number | null
  languages?: string[]
  availability?: Availability
  contact_preference?: ContactPreference
}

export async function updateMyProfessional(userId: string, patch: ProfessionalPatch): Promise<void> {
  const sb = requireSupabase()
  unwrap(await sb.from('professional_profiles').update(patch).eq('user_id', userId).select('id').single())
}

export async function addSkill(professionalId: string, skill: string): Promise<void> {
  const sb = requireSupabase()
  unwrap(await sb.from('professional_skills').insert({ professional_id: professionalId, skill: skill.trim() }).select('id').single())
}
export async function removeSkill(id: string): Promise<void> {
  const sb = requireSupabase()
  unwrap(await sb.from('professional_skills').delete().eq('id', id).select('id').single())
}

export async function addLocation(professionalId: string, district: string, area: string): Promise<void> {
  const sb = requireSupabase()
  unwrap(await sb.from('professional_locations').insert({ professional_id: professionalId, district, area: area.trim() || null }).select('id').single())
}
export async function removeLocation(id: string): Promise<void> {
  const sb = requireSupabase()
  unwrap(await sb.from('professional_locations').delete().eq('id', id).select('id').single())
}

export async function addSlot(professionalId: string, day: number, start: string, end: string): Promise<void> {
  const sb = requireSupabase()
  unwrap(await sb.from('professional_availability').insert({ professional_id: professionalId, day_of_week: day, start_time: start, end_time: end }).select('id').single())
}
export async function removeSlot(id: string): Promise<void> {
  const sb = requireSupabase()
  unwrap(await sb.from('professional_availability').delete().eq('id', id).select('id').single())
}

export async function addPortfolioItem(
  professionalId: string,
  input: { title: string; description: string; imagePath: string; sortOrder: number },
): Promise<void> {
  const sb = requireSupabase()
  unwrap(
    await sb.from('professional_portfolio').insert({
      professional_id: professionalId, title: input.title.trim(), description: input.description.trim() || null,
      image_path: input.imagePath, sort_order: input.sortOrder,
    }).select('id').single(),
  )
}
export async function removePortfolioItem(item: PortfolioItem): Promise<void> {
  const sb = requireSupabase()
  unwrap(await sb.from('professional_portfolio').delete().eq('id', item.id).select('id').single())
  await removeFile('portfolio', item.image_path).catch(() => undefined)
}

export async function submitForVerification(documentPaths: string[]): Promise<void> {
  const sb = requireSupabase()
  unwrap(await sb.rpc('submit_for_verification', { p_document_paths: documentPaths }))
}

export async function listVerificationDocumentDrafts(): Promise<VerificationDocumentDraft[]> {
  const sb = requireSupabase()
  return unwrap(await sb.from('verification_document_drafts').select('*').order('created_at'))
}

export async function saveVerificationDocumentDraft(path: string, fileName: string): Promise<void> {
  const sb = requireSupabase()
  unwrap(await sb.rpc('save_verification_document_draft', { p_path: path, p_file_name: fileName }))
}

export async function deleteVerificationDocumentDraft(path: string): Promise<void> {
  const sb = requireSupabase()
  unwrap(await sb.rpc('delete_verification_document_draft', { p_path: path }))
}

export async function markVerificationDocumentDraftDeleting(path: string): Promise<void> {
  const sb = requireSupabase()
  unwrap(await sb.rpc('mark_verification_document_draft_deleting', { p_path: path }))
}

export async function countMyProfessionalRequests(professionalId: string): Promise<number> {
  const sb = requireSupabase()
  return unwrapCount(await sb.from('service_requests').select('id', { count: 'exact', head: true }).eq('professional_id', professionalId))
}
