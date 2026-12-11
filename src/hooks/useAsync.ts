import { useCallback, useEffect, useRef, useState } from 'react'
import { friendlyMessage } from '@/services/errors'

interface AsyncState<T> {
  key: string
  data: T | null
  error: string | null
  loading: boolean
}

/**
 * Runs an async loader on mount and whenever `key` changes; `reload()` re-runs it.
 * - A new `key` shows the loading state (never stale results from the previous key).
 * - `reload()` keeps showing the current data while it refreshes, so forms the person is
 *   typing in are not replaced by a spinner after each background save.
 * - Late responses from superseded runs are ignored.
 */
export function useAsync<T>(loader: () => Promise<T>, key: string) {
  const [state, setState] = useState<AsyncState<T>>({ key, data: null, error: null, loading: true })
  const [tick, setTick] = useState(0)
  const loaderRef = useRef(loader)
  useEffect(() => { loaderRef.current = loader })

  useEffect(() => {
    let cancelled = false
    loaderRef
      .current()
      .then((data) => { if (!cancelled) setState({ key, data, error: null, loading: false }) })
      .catch((err: unknown) => { if (!cancelled) setState({ key, data: null, error: friendlyMessage(err), loading: false }) })
    return () => { cancelled = true }
  }, [key, tick])

  const reload = useCallback(() => {
    setState((s) => (s.data ? s : { ...s, loading: true, error: null }))
    setTick((t) => t + 1)
  }, [])

  const stale = state.key !== key
  return {
    data: stale ? null : state.data,
    error: stale ? null : state.error,
    loading: stale || state.loading,
    reload,
  }
}
