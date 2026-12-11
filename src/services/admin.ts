import { requireSupabase } from '@/lib/supabase'
import type {
  AccountProfile, AppRole, PortfolioItem, ProfessionalProfile, RequestStatus, ServiceLocation, ServiceRequest,
  Skill, VerificationStatus, VerificationSubmission,
} from '@/types'
import { unwrap, unwrapCount } from './errors'

export interface AdminProfessionalRow {
  profile: ProfessionalProfile
  name: string
  phone: string | null
  categoryName: string | null
}

async function accountsByIds(ids: string[]): Promise<Map<string, Pick<AccountProfile, 'id' | 'full_name' | 'phone'>>> {
  const map = new Map<string, Pick<AccountProfile, 'id' | 'full_name' | 'phone'>>()
  if (ids.length === 0) return map
  const sb = requireSupabase()
  const rows = unwrap(await sb.from('profiles').select('id, full_name, phone').in('id', ids))
  for (const r of rows) map.set(r.id, r)
  return map
}

export async function listProfessionalsForAdmin(status?: VerificationStatus): Promise<AdminProfessionalRow[]> {
  const sb = requireSupabase()
  let q = sb.from('professional_profiles').select('*').order('submitted_at', { ascending: true, nullsFirst: false }).limit(300)
  if (status) q = q.eq('verification_status', status)
  const profiles = unwrap(await q) as ProfessionalProfile[]
  const [accounts, cats] = await Promise.all([
    accountsByIds(profiles.map((p) => p.user_id)),
    sb.from('professional_categories').select('id, name'),
  ])
  const catMap = new Map(unwrap(cats).map((c: { id: string; name: string }) => [c.id, c.name]))
  return profiles.map((profile) => ({
    profile,
    name: accounts.get(profile.user_id)?.full_name || 'Unnamed',
    phone: accounts.get(profile.user_id)?.phone ?? null,
    categoryName: profile.category_id ? catMap.get(profile.category_id) ?? null : null,
  }))
}

export interface AdminProfessionalDetail {
  skills: Skill[]
  locations: ServiceLocation[]
  portfolio: PortfolioItem[]
  submissions: VerificationSubmission[]
  notes: { id: string; note: string; created_at: string }[]
}

export async function getAdminProfessionalDetail(professionalId: string): Promise<AdminProfessionalDetail> {
  const sb = requireSupabase()
  const [skills, locations, portfolio, submissions, notes] = await Promise.all([
    sb.from('professional_skills').select('*').eq('professional_id', professionalId),
    sb.from('professional_locations').select('*').eq('professional_id', professionalId),
    sb.from('professional_portfolio').select('*').eq('professional_id', professionalId).order('sort_order'),
    sb.from('verification_submissions').select('*').eq('professional_id', professionalId).order('submitted_at', { ascending: false }),
    sb.from('verification_internal_notes').select('id, note, created_at').eq('professional_id', professionalId).order('created_at', { ascending: false }),
  ])
  return { skills: unwrap(skills), locations: unwrap(locations), portfolio: unwrap(portfolio), submissions: unwrap(submissions), notes: unwrap(notes) }
}

export async function reviewProfessional(
  professionalId: string,
  decision: Extract<VerificationStatus, 'verified' | 'rejected' | 'more_info_required'>,
  feedback: string,
  internalNote: string,
): Promise<void> {
  const sb = requireSupabase()
  unwrap(
    await sb.rpc('review_professional', {
      p_professional_id: professionalId, p_decision: decision,
      p_feedback: feedback.trim() || null, p_internal_note: internalNote.trim() || null,
    }),
  )
}

export interface AdminStats {
  accounts: number
  professionalsByStatus: Record<VerificationStatus, number>
  requestsByStatus: Record<RequestStatus, number>
}

const VERIFICATION: VerificationStatus[] = ['draft', 'pending_review', 'verified', 'rejected', 'more_info_required']
const REQUEST: RequestStatus[] = ['pending', 'accepted', 'declined', 'more_info_required', 'cancelled', 'completed']

export async function loadAdminStats(): Promise<AdminStats> {
  const sb = requireSupabase()
  const head = { count: 'exact' as const, head: true }
  const [accounts, pro, req] = await Promise.all([
    sb.from('profiles').select('id', head),
    Promise.all(VERIFICATION.map((s) => sb.from('professional_profiles').select('id', head).eq('verification_status', s))),
    Promise.all(REQUEST.map((s) => sb.from('service_requests').select('id', head).eq('status', s))),
  ])
  return {
    accounts: unwrapCount(accounts),
    professionalsByStatus: Object.fromEntries(VERIFICATION.map((s, i) => [s, unwrapCount(pro[i])])) as Record<VerificationStatus, number>,
    requestsByStatus: Object.fromEntries(REQUEST.map((s, i) => [s, unwrapCount(req[i])])) as Record<RequestStatus, number>,
  }
}

export interface AdminCustomerRow { id: string; full_name: string; phone: string | null; roles: AppRole[]; created_at: string }

export async function listAccounts(): Promise<AdminCustomerRow[]> {
  const sb = requireSupabase()
  const [profiles, roles] = await Promise.all([
    sb.from('profiles').select('id, full_name, phone, created_at').order('created_at', { ascending: false }).limit(300),
    sb.from('user_roles').select('user_id, role'),
  ])
  const roleMap = new Map<string, AppRole[]>()
  for (const r of unwrap(roles) as { user_id: string; role: AppRole }[]) {
    roleMap.set(r.user_id, [...(roleMap.get(r.user_id) ?? []), r.role])
  }
  return (unwrap(profiles) as Omit<AdminCustomerRow, 'roles'>[]).map((p) => ({ ...p, roles: roleMap.get(p.id) ?? [] }))
}

export async function listAllRequests(status?: RequestStatus): Promise<ServiceRequest[]> {
  const sb = requireSupabase()
  let q = sb.from('service_requests').select('*').order('created_at', { ascending: false }).limit(300)
  if (status) q = q.eq('status', status)
  return unwrap(await q)
}
