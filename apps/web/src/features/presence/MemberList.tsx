import { useAtomValue } from 'jotai'
import { useNavigate } from 'react-router'
import { authAtom } from '../auth/atoms'
import { openDm } from '../servers/atoms'
import {
  memberInfoAtomFamily,
  offlineIdsAtomFamily,
  onlineIdsAtomFamily,
  presenceAtomFamily,
} from './atoms'
import { STATUS_LABEL } from './constants'
import { __memberListRenderSpy, __memberRowRenderSpy } from './render-spies'

export function MemberList({ serverId }: { serverId: string }) {
  __memberListRenderSpy.current?.()
  const onlineIds = useAtomValue(onlineIdsAtomFamily(serverId))
  const offlineIds = useAtomValue(offlineIdsAtomFamily(serverId))

  return (
    <div className="member-list">
      <MemberSection serverId={serverId} title="Online" ids={onlineIds} />
      <MemberSection serverId={serverId} title="Offline" ids={offlineIds} />
      {onlineIds.length === 0 && offlineIds.length === 0 && (
        <p className="muted pane-empty">
          Nobody here yet — share the invite code.
        </p>
      )}
    </div>
  )
}

function MemberSection({
  serverId,
  title,
  ids,
}: {
  serverId: string
  title: string
  ids: string[]
}) {
  if (ids.length === 0) {
    return null
  }
  return (
    <section aria-label={`${title} members`}>
      <h3 className="member-section-title">
        {title} — {ids.length}
      </h3>
      <ul className="member-rows">
        {ids.map((userId) => (
          <MemberRow key={userId} serverId={serverId} userId={userId} />
        ))}
      </ul>
    </section>
  )
}

/**
 * Subscribes ONLY to this user's presence atom (plus the rarely-changing member
 * info map): 50 concurrent presence updates re-render 50 rows, nothing else.
 */
function MemberRow({
  serverId,
  userId,
}: {
  serverId: string
  userId: string
}) {
  __memberRowRenderSpy.current?.(userId)
  const presence = useAtomValue(presenceAtomFamily(userId))
  const info = useAtomValue(memberInfoAtomFamily(serverId))[userId]
  const auth = useAtomValue(authAtom)
  const navigate = useNavigate()
  if (!info) {
    return null
  }
  const isSelf = auth.status === 'authed' && auth.user.id === userId

  async function onOpenDm() {
    const dm = await openDm(userId)
    await navigate(`/dms/${dm.id}`)
  }

  return (
    <li>
      <button
        type="button"
        className="member-row"
        disabled={isSelf}
        title={isSelf ? 'This is you' : `Message ${info.user.username}`}
        onClick={() => void onOpenDm()}
      >
        <span
          className={`status-dot status-${presence}`}
          aria-hidden="true"
        />
        <span className="member-name">
          {info.user.username}
          {info.role === 'owner' && (
            <span className="muted" title="Lobby owner">
              {' '}
              ♦
            </span>
          )}
        </span>
        <span className="member-status muted">{STATUS_LABEL[presence]}</span>
      </button>
    </li>
  )
}
