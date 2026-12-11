import { createContext, useContext } from 'react'
import type { User } from '@supabase/supabase-js'
import type { AccountProfile, AppRole } from '@/types'

export type AuthStatus = 'loading' | 'unconfigured' | 'anonymous' | 'authenticated'

export interface AuthValue {
  status: AuthStatus
  user: User | null
  roles: AppRole[]
  profile: AccountProfile | null
  /** Set when a signed-in session ended without the user choosing to sign out. */
  sessionExpired: boolean
  loadError: string | null
  hasRole: (role: AppRole) => boolean
  refresh: () => Promise<void>
  signOut: () => Promise<void>
}

export const AuthContext = createContext<AuthValue | null>(null)

export function useAuth(): AuthValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>')
  return ctx
}
