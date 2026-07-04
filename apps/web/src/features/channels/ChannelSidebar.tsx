import { useAtomValue } from 'jotai'
import { NavLink } from 'react-router'
import { channelsAtomFamily, loadChannels } from '../servers/atoms'

export function ChannelSidebar({ serverId }: { serverId: string }) {
  const channels = useAtomValue(channelsAtomFamily(serverId))

  if (channels.status === 'loading' && !channels.loaded) {
    return (
      <ul className="channel-list" aria-busy="true">
        <li className="skeleton skeleton-line" />
        <li className="skeleton skeleton-line" />
        <li className="skeleton skeleton-line" />
      </ul>
    )
  }
  if (channels.status === 'error') {
    return (
      <div className="pane-error">
        <p className="error-text">Could not load channels.</p>
        <button
          type="button"
          className="button"
          onClick={() => void loadChannels(serverId, undefined, true)}
        >
          Retry
        </button>
      </div>
    )
  }
  if (channels.data.length === 0) {
    return <p className="muted pane-empty">No channels yet.</p>
  }
  return (
    <ul className="channel-list">
      {channels.data.map((channel) => (
        <li key={channel.id}>
          <NavLink
            to={`/servers/${serverId}/channels/${channel.id}`}
            className="channel-link"
          >
            <span aria-hidden="true">#</span> {channel.name}
          </NavLink>
        </li>
      ))}
    </ul>
  )
}
