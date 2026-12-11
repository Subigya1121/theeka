import { requireSupabase } from '@/lib/supabase'
import type { AppNotification } from '@/types'
import { unwrap, unwrapCount } from './errors'

export async function listNotifications(userId: string, limit = 50): Promise<AppNotification[]> {
  const sb = requireSupabase()
  return unwrap(await sb.from('notifications').select('id, type, title, body, link, read_at, created_at').eq('user_id', userId).order('created_at', { ascending: false }).limit(limit))
}

export async function countUnread(userId: string): Promise<number> {
  const sb = requireSupabase()
  return unwrapCount(await sb.from('notifications').select('id', { count: 'exact', head: true }).eq('user_id', userId).is('read_at', null))
}

export async function markRead(userId: string, id: string): Promise<void> {
  const sb = requireSupabase()
  unwrap(await sb.from('notifications').update({ read_at: new Date().toISOString() }).eq('id', id).eq('user_id', userId).select('id'))
}

export async function markAllRead(userId: string): Promise<void> {
  const sb = requireSupabase()
  unwrap(await sb.from('notifications').update({ read_at: new Date().toISOString() }).eq('user_id', userId).is('read_at', null).select('id'))
}
