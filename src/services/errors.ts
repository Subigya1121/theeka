import type { PostgrestError } from '@supabase/supabase-js'

export class AppError extends Error {
  code?: string
  constructor(message: string, code?: string) {
    super(message)
    this.name = 'AppError'
    this.code = code
  }
}

interface ErrorLike { code?: string; message?: string; name?: string }

/** Turns database/auth errors into messages that are safe and useful to show to people. */
export function friendlyMessage(err: unknown): string {
  if (err instanceof AppError) return err.message
  const e = (err ?? {}) as ErrorLike
  switch (e.code) {
    case '42501': return 'You do not have permission to do that.'
    case '23505': return 'That already exists.'
    case '23514': return 'Some values are not valid. Please check the form and try again.'
    case '23503': return 'That item is no longer available.'
    case '54000': return e.message ?? 'You have reached a limit.'
    case 'PGRST116': return 'Not found.'
    // Messages raised by our own database functions are written for people.
    case 'P0001':
    case 'P0002':
    case '28000':
      return e.message ?? 'That action is not allowed.'
    default:
  }
  if (e.message && /failed to fetch|networkerror|load failed/i.test(e.message)) {
    return 'Network problem. Check your connection and try again.'
  }
  return 'Something went wrong. Please try again.'
}

/** Unwraps a Supabase response: returns data or throws an AppError with a friendly message. */
export function unwrap<T>(res: { data: T | null; error: PostgrestError | null }): T {
  if (res.error) throw new AppError(friendlyMessage(res.error), res.error.code)
  return res.data as T
}

export function unwrapCount(res: { count: number | null; error: PostgrestError | null }): number {
  if (res.error) throw new AppError(friendlyMessage(res.error), res.error.code)
  return res.count ?? 0
}
