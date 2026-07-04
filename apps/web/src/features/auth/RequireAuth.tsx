import { useEffect } from 'react'
import { useAtomValue } from 'jotai'
import { Navigate, Outlet } from 'react-router'
import { connectSocket } from '../../lib/socket'
import { authAtom } from './atoms'

export function RequireAuth() {
  const auth = useAtomValue(authAtom)

  useEffect(() => {
    if (auth.status === 'authed') {
      connectSocket()
    }
  }, [auth.status])

  if (auth.status === 'loading') {
    return (
      <div className="fullscreen-center" aria-busy="true">
        <p className="muted">Loading session…</p>
      </div>
    )
  }
  if (auth.status === 'anon') {
    return <Navigate to="/login" replace />
  }
  return <Outlet />
}
