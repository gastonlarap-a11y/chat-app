import { useAtomValue } from 'jotai'
import { Outlet } from 'react-router'
import { connectionAtom } from '../lib/socket'
import { ServerRail } from '../features/servers/ServerRail'
import { useIdleAway } from '../features/presence/useIdleAway'

export function AppLayout() {
  const connection = useAtomValue(connectionAtom)
  useIdleAway()

  return (
    <div className="app-layout">
      {connection === 'reconnecting' && (
        <div role="status" className="connection-banner">
          Reconnecting… live updates are paused.
        </div>
      )}
      <ServerRail />
      <Outlet />
    </div>
  )
}
