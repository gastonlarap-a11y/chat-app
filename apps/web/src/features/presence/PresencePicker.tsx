import { useAtomValue } from 'jotai'
import type { PresenceStatus } from '@chat-app/shared'
import { store } from '../../lib/store'
import { updatePresence } from '../../lib/socket'
import { authAtom } from '../auth/atoms'
import { STATUS_LABEL } from './constants'
import { presenceAtomFamily } from './atoms'

const CHOICES = ['online', 'playing', 'lfg', 'away'] as const

export function PresencePicker() {
  const auth = useAtomValue(authAtom)
  const myId = auth.status === 'authed' ? auth.user.id : ''
  const presence = useAtomValue(presenceAtomFamily(myId))

  if (!myId) {
    return null
  }

  function onChange(status: (typeof CHOICES)[number]) {
    // Optimistic local set + server broadcast to everyone else.
    store.set(presenceAtomFamily(myId), status)
    updatePresence(status)
  }

  return (
    <label className="presence-picker">
      <span className="visually-hidden">Your status</span>
      <select
        value={presence === 'offline' ? 'online' : presence}
        onChange={(e) => onChange(e.target.value as (typeof CHOICES)[number])}
      >
        {CHOICES.map((choice) => (
          <option key={choice} value={choice}>
            {STATUS_LABEL[choice as PresenceStatus]}
          </option>
        ))}
      </select>
    </label>
  )
}
