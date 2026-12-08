import { useCallback, useEffect, useState } from 'react'
import { workspaceAdmin } from '../lib/workspaceAdmin'

export function useWorkspaceQuery<T>(businessId: string, action: string, details: Record<string, unknown> = {}, delay = 0) {
  const args = JSON.stringify(details)
  const key = JSON.stringify([businessId, action, args])
  const [version, setVersion] = useState(0)
  const [snapshot, setSnapshot] = useState<{ key: string; data?: T; error: boolean }>()
  const refresh = useCallback(() => setVersion(current => current + 1), [])

  useEffect(() => {
    const controller = new AbortController()
    const timer = setTimeout(() => {
      void workspaceAdmin<T>(businessId, action, JSON.parse(args), controller.signal).then(data => {
        if (!controller.signal.aborted) setSnapshot({ key, data, error: false })
      }).catch(() => {
        if (!controller.signal.aborted) setSnapshot(current => ({
          key, data: current?.key === key ? current.data : undefined, error: true,
        }))
      })
    }, delay)
    return () => { clearTimeout(timer); controller.abort() }
  }, [businessId, action, args, key, version, delay])

  return { data: snapshot?.key === key ? snapshot.data : undefined, error: snapshot?.key === key && snapshot.error, refresh }
}
