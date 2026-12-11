import { useAuth } from '@/context/AuthContext'
import { loadMyProfessional } from '@/services/professionals'
import { useAsync } from './useAsync'

/** Loads the signed-in professional's profile and everything attached to it. */
export function useMyProfessional() {
  const { user } = useAuth()
  const userId = user!.id
  return useAsync(() => loadMyProfessional(userId), userId)
}
