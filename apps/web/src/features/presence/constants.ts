import type { PresenceStatus } from '@chat-app/shared'

export const STATUS_LABEL: Record<PresenceStatus, string> = {
  online: 'Online',
  playing: 'Playing',
  away: 'Away',
  lfg: 'Looking for match',
  offline: 'Offline',
}
