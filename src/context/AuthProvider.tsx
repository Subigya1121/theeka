import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { User } from '@supabase/supabase-js'
import { isSupabaseConfigured } from '@/lib/env'
import { supabase } from '@/lib/supabase'
import { friendlyMessage } from '@/services/errors'
import type { AccountProfile, AppRole } from '@/types'
import { AuthContext, type AuthStatus, type AuthValue } from './AuthContext'

interface State {
  status: AuthStatus
  user: User | null
  roles: AppRole[]
  profile: AccountProfile | null
  sessionExpired: boolean
  loadError: string | null
}

const initial: State = {
  status: isSupabaseConfigured ? 'loading' : 'unconfigured',
  user: null, roles: [], profile: null, sessionExpired: false, loadError: null,
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>(initial)
  const userRef = useRef<User | null>(null)
  const manualSignOut = useRef(false)
  const wasAuthenticated = useRef(false)

  const load = useCallback(async (user: User | null) => {
    if (!supabase) return
    userRef.current = user
    if (user) wasAuthenticated.current = true
    if (!user) {
      const expired = wasAuthenticated.current && !manualSignOut.current
      wasAuthenticated.current = false
      manualSignOut.current = false
      setState({ status: 'anonymous', user: null, roles: [], profile: null, sessionExpired: expired, loadError: null })
      return
    }
    try {
      const [roles, profile] = await Promise.all([
        supabase.from('user_roles').select('role').eq('user_id', user.id),
        supabase.from('profiles').select('id, full_name, phone, avatar_path').eq('id', user.id).maybeSingle(),
      ])
      if (roles.error) throw roles.error
      if (profile.error) throw profile.error
      setState({
        status: 'authenticated', user,
        roles: (roles.data ?? []).map((r) => r.role as AppRole),
        profile: (profile.data as AccountProfile | null) ?? null,
        sessionExpired: false, loadError: null,
      })
    } catch (err) {
      setState({ status: 'authenticated', user, roles: [], profile: null, sessionExpired: false, loadError: friendlyMessage(err) })
      throw err
    }
  }, [])

  useEffect(() => {
    if (!supabase) return

    let disposed = false

    // Restore the persisted Supabase session explicitly on app startup.
      void supabase.auth.getSession().then(async ({ data: { session }, error }) => {
      if (disposed) return
      if (error) {
        setState((current) => ({ ...current, status: 'anonymous', loadError: friendlyMessage(error) }))
        return
      }
      await load(session?.user ?? null)
      }).catch((err: unknown) => {
        if (disposed) return
        setState((current) => ({
          ...current,
          status: current.user ? 'authenticated' : 'anonymous',
          loadError: friendlyMessage(err),
        }))
    })

    // Supabase callbacks must not call auth methods synchronously, so defer profile loading.
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      setTimeout(() => {
        if (!disposed) void load(session?.user ?? null).catch(() => undefined)
      }, 0)
    })

    return () => {
      disposed = true
      data.subscription.unsubscribe()
    }
  }, [load])

  const refresh = useCallback(async () => { await load(userRef.current) }, [load])

  const signOut = useCallback(async () => {
    if (!supabase) throw new Error('Supabase is not configured.')
    manualSignOut.current = true
    const { error } = await supabase.auth.signOut()
    if (error) {
      manualSignOut.current = false
      throw error
    }
  }, [])

  const value = useMemo<AuthValue>(
    () => ({ ...state, hasRole: (role) => state.roles.includes(role), refresh, signOut }),
    [state, refresh, signOut],
  )
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

