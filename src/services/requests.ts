import { requireSupabase } from '@/lib/supabase'
import type { RequestHistoryItem, RequestStatus, ServiceRequest } from '@/types'
import { unwrap } from './errors'

export interface NewRequestInput {
  customerId: string
  professionalId: string | null
  categoryId: string | null
  title: string
  description: string
  location: string
  preferredDate: string | null
  contactName: string
  contactPhone: string
  contactEmail: string | null
  additionalRequirements: string | null
}

/** Always created as 'pending'. Nothing is confirmed until the professional accepts. */
export async function createRequest(input: NewRequestInput): Promise<string> {
  const sb = requireSupabase()
  const row = unwrap(
    await sb.from('service_requests').insert({
      customer_id: input.customerId,
      professional_id: input.professionalId,
      category_id: input.categoryId,
      title: input.title.trim(),
      description: input.description.trim(),
      location: input.location.trim(),
      preferred_date: input.preferredDate || null,
      contact_name: input.contactName.trim(),
      contact_phone: input.contactPhone.trim(),
      contact_email: input.contactEmail?.trim() || null,
      additional_requirements: input.additionalRequirements?.trim() || null,
      status: 'pending',
    }).select('id').single(),
  )
  return (row as unknown as { id: string }).id
}

export async function listMyRequests(customerId: string): Promise<ServiceRequest[]> {
  const sb = requireSupabase()
  return unwrap(await sb.from('service_requests').select('*').eq('customer_id', customerId).order('created_at', { ascending: false }))
}

export async function listIncomingRequests(professionalId: string): Promise<ServiceRequest[]> {
  const sb = requireSupabase()
  return unwrap(await sb.from('service_requests').select('*').eq('professional_id', professionalId).order('created_at', { ascending: false }))
}

export async function getRequestHistory(requestId: string): Promise<RequestHistoryItem[]> {
  const sb = requireSupabase()
  return unwrap(await sb.from('request_status_history').select('*').eq('request_id', requestId).order('created_at'))
}

/** All transition rules are enforced in the database function, not here. */
export async function updateRequestStatus(requestId: string, status: RequestStatus, message?: string): Promise<void> {
  const sb = requireSupabase()
  unwrap(await sb.rpc('update_request_status', { p_request_id: requestId, p_new_status: status, p_message: message?.trim() || null }))
}
