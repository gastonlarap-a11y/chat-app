import { useEffect } from 'react'
import { useAtomValue } from 'jotai'
import { Navigate, useParams } from 'react-router'
import { store } from '../../lib/store'
import { joinChannel, leaveChannel } from '../../lib/socket'
import {
  activeChannelIdAtom,
  channelsAtomFamily,
  dmsAtom,
} from '../servers/atoms'
import { presenceAtomFamily } from '../presence/atoms'
import { STATUS_LABEL } from '../presence/constants'
import { MessageComposer } from './MessageComposer'
import { MessageList } from './MessageList'

export function ChatView({ kind }: { kind: 'channel' | 'dm' }) {
  const { channelId, serverId } = useParams<{
    channelId: string
    serverId: string
  }>()
  if (!channelId) {
    return <Navigate to="/" replace />
  }
  return (
    <section className="chat-view">
      <ChatHeader kind={kind} channelId={channelId} serverId={serverId} />
      <MessageList channelId={channelId} />
      <MessageComposer channelId={channelId} />
      <ChannelPresence channelId={channelId} />
    </section>
  )
}

/** Joins the socket room for live messages while this channel is on screen. */
function ChannelPresence({ channelId }: { channelId: string }) {
  useEffect(() => {
    store.set(activeChannelIdAtom, channelId)
    joinChannel(channelId)
    return () => {
      leaveChannel(channelId)
      store.set(activeChannelIdAtom, null)
    }
  }, [channelId])
  return null
}

function ChatHeader({
  kind,
  channelId,
  serverId,
}: {
  kind: 'channel' | 'dm'
  channelId: string
  serverId?: string
}) {
  if (kind === 'channel' && serverId) {
    return <ChannelHeader serverId={serverId} channelId={channelId} />
  }
  return <DmHeader channelId={channelId} />
}

function ChannelHeader({
  serverId,
  channelId,
}: {
  serverId: string
  channelId: string
}) {
  const channels = useAtomValue(channelsAtomFamily(serverId))
  const channel = channels.data.find((c) => c.id === channelId)
  return (
    <header className="chat-header">
      <h2>
        <span aria-hidden="true">#</span> {channel?.name ?? '…'}
      </h2>
    </header>
  )
}

function DmHeader({ channelId }: { channelId: string }) {
  const dms = useAtomValue(dmsAtom)
  const dm = dms.data.find((d) => d.id === channelId)
  const presence = useAtomValue(presenceAtomFamily(dm?.other.id ?? ''))
  return (
    <header className="chat-header">
      <h2>{dm?.other.username ?? 'Direct message'}</h2>
      {dm && (
        <span className="member-status muted">
          <span className={`status-dot status-${presence}`} aria-hidden="true" />{' '}
          {STATUS_LABEL[presence]}
        </span>
      )}
    </header>
  )
}
