import type { Member, PresenceStatus, PublicUser } from '@chat-app/shared'
import { atom } from 'jotai'
import { atomFamily, selectAtom } from 'jotai/utils'
import { store, type AppStore } from '../../lib/store'

/**
 * High-frequency presence design:
 * - `presenceAtomFamily(userId)` — one atom per user. 50 simultaneous status changes
 *   are 50 isolated writes; only the row subscribed to that user re-renders.
 * - `memberIdsAtomFamily(serverId)` / `memberInfoAtomFamily(serverId)` — identity and
 *   static profile data change on join/leave only, NEVER on a status change, so list
 *   containers stay quiet while statuses churn.
 * - Section splits (online/offline) go through `selectAtom` with array equality: they
 *   re-emit only when the section's composition changes, not on playing→lfg flips.
 */
export const presenceAtomFamily = atomFamily(() =>
  atom<PresenceStatus>('offline'),
)

export interface MemberInfo {
  user: PublicUser
  role: Member['role']
}

export const memberIdsAtomFamily = atomFamily(() => atom<string[]>([]))
export const memberInfoAtomFamily = atomFamily(() =>
  atom<Record<string, MemberInfo>>({}),
)

function sameArray(a: string[], b: string[]): boolean {
  return a.length === b.length && a.every((value, i) => value === b[i])
}

const onlineIdsBaseFamily = atomFamily((serverId: string) =>
  atom((get) =>
    get(memberIdsAtomFamily(serverId)).filter(
      (id) => get(presenceAtomFamily(id)) !== 'offline',
    ),
  ),
)
const offlineIdsBaseFamily = atomFamily((serverId: string) =>
  atom((get) =>
    get(memberIdsAtomFamily(serverId)).filter(
      (id) => get(presenceAtomFamily(id)) === 'offline',
    ),
  ),
)

export const onlineIdsAtomFamily = atomFamily((serverId: string) =>
  selectAtom(onlineIdsBaseFamily(serverId), (ids) => ids, sameArray),
)
export const offlineIdsAtomFamily = atomFamily((serverId: string) =>
  selectAtom(offlineIdsBaseFamily(serverId), (ids) => ids, sameArray),
)

/** REST snapshot (initial load and reconnection resync) → atoms. */
export function applyMembersSnapshot(
  serverId: string,
  members: Member[],
  target: AppStore = store,
): void {
  const sorted = [...members].sort((a, b) =>
    a.user.username.localeCompare(b.user.username),
  )
  target.set(
    memberInfoAtomFamily(serverId),
    Object.fromEntries(
      sorted.map((m) => [m.user.id, { user: m.user, role: m.role }]),
    ),
  )
  target.set(
    memberIdsAtomFamily(serverId),
    sorted.map((m) => m.user.id),
  )
  for (const member of sorted) {
    target.set(presenceAtomFamily(member.user.id), member.presence)
  }
}

/** Live `member:joined` event → atoms. */
export function upsertMember(
  serverId: string,
  member: Member,
  target: AppStore = store,
): void {
  const info = target.get(memberInfoAtomFamily(serverId))
  target.set(memberInfoAtomFamily(serverId), {
    ...info,
    [member.user.id]: { user: member.user, role: member.role },
  })
  const ids = target.get(memberIdsAtomFamily(serverId))
  if (!ids.includes(member.user.id)) {
    const next = [...ids, member.user.id]
    const byName = target.get(memberInfoAtomFamily(serverId))
    next.sort((a, b) =>
      (byName[a]?.user.username ?? '').localeCompare(
        byName[b]?.user.username ?? '',
      ),
    )
    target.set(memberIdsAtomFamily(serverId), next)
  }
  target.set(presenceAtomFamily(member.user.id), member.presence)
}
