/**
 * Typed, validated access to frontend environment variables.
 * Only the PUBLISHABLE key may live in the browser. A secret/service-role key is refused outright.
 */
const url = import.meta.env.VITE_SUPABASE_URL?.trim() ?? ''
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim() ?? ''

function isSecretKey(value: string): boolean {
  if (value.startsWith('sb_secret_')) return true
  const parts = value.split('.')
  if (parts.length === 3) {
    try {
      const payload = JSON.parse(atob(parts[1].replace(/-/g, '+').replace(/_/g, '/'))) as { role?: string }
      return payload.role === 'service_role'
    } catch {
      return false
    }
  }
  return false
}

if (key && isSecretKey(key)) {
  throw new Error(
    'VITE_SUPABASE_PUBLISHABLE_KEY contains a secret/service-role key. Remove it immediately and use the publishable (anon) key.',
  )
}

const looksLikePlaceholder = url.includes('YOUR-PROJECT-REF') || key === 'YOUR_PUBLISHABLE_KEY'

export const env = {
  supabaseUrl: url,
  supabasePublishableKey: key,
} as const

/** True only when real-looking values are present. The app must not claim a backend connection otherwise. */
// https is required, except for a local Supabase stack (http://127.0.0.1 or http://localhost).
const urlOk = /^https:\/\/.+/.test(url) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/?$/.test(url)

export const isSupabaseConfigured = urlOk && key.length > 20 && !looksLikePlaceholder
