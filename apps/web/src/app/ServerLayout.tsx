import { useEffect } from 'react'
import { useAtomValue } from 'jotai'
import { Navigate, Outlet, useParams } from 'react-router'
import { store } from '../lib/store'
import {
  activeServerIdAtom,
  channelsAtomFamily,
  loadChannels,
  loadMembers,
  serversAtom,
} from '../features/servers/atoms'
import { ChannelSidebar } from '../features/channels/ChannelSidebar'
import { MemberList } from '../features/presence/MemberList'
import { UserBar } from '../features/auth/UserBar'

export function ServerLayout() {
  const { serverId } = useParams<{ serverId: string }>()
  if (!serverId) {
    return <Navigate to="/" replace />
  }
  return <ServerLayoutInner serverId={serverId} />
}

function ServerLayoutInner({ serverId }: { serverId: string }) {
  const servers = useAtomValue(serversAtom)
  const channels = useAtomValue(channelsAtomFamily(serverId))
  const server = servers.data.find((s) => s.id === serverId)

  useEffect(() => {
    store.set(activeServerIdAtom, serverId)
    void loadChannels(serverId)
    void loadMembers(serverId)
    return () => {
      store.set(activeServerIdAtom, null)
    }
  }, [serverId])

  return (
    <>
      <aside className="sidebar">
        <header className="sidebar-header">
          <h2>{server?.name ?? 'Lobby'}</h2>
          {server && (
            <p className="muted invite-code" title="Share to invite people">
              invite: <code>{server.inviteCode}</code>
            </p>
          )}
        </header>
        <ChannelSidebar serverId={serverId} />
        <UserBar />
      </aside>
      <main className="main-pane">
        <FirstChannelRedirect serverId={serverId} loaded={channels.loaded} />
        <Outlet />
      </main>
      <aside className="member-pane" aria-label="Members">
        <MemberList serverId={serverId} />
      </aside>
    </>
  )
}

/** On /servers/:id with no channel selected, jump to the first channel once known. */
function FirstChannelRedirect({
  serverId,
  loaded,
}: {
  serverId: string
  loaded: boolean
}) {
  const { channelId } = useParams<{ channelId: string }>()
  const channels = useAtomValue(channelsAtomFamily(serverId))
  if (channelId || !loaded || channels.data.length === 0) {
    return null
  }
  return (
    <Navigate
      to={`/servers/${serverId}/channels/${channels.data[0].id}`}
      replace
    />
  )
}
