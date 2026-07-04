import {
  HEARTBEAT_INTERVAL_MS,
  type ClientToServerEvents,
  type MemberJoinedEvent,
  type Message,
  type PresenceChangedEvent,
  type PresenceStatus,
  type SendMessageInput,
  type ServerToClientEvents,
} from '@chat-app/shared'
import { atom } from 'jotai'
import { io, type Socket } from 'socket.io-client'
import { appendMessage } from '../features/chat/atoms'
import { presenceAtomFamily, upsertMember } from '../features/presence/atoms'
import {
  activeChannelIdAtom,
  activeServerIdAtom,
  loadMembers,
} from '../features/servers/atoms'
import { store, type AppStore } from './store'

export type AppSocket = Socket<ServerToClientEvents, ClientToServerEvents>

export type ConnectionState = 'idle' | 'connected' | 'reconnecting'
export const connectionAtom = atom<ConnectionState>('idle')

/**
 * Server-event handlers write straight into the Jotai store — no React involved.
 * Exported as a factory so tests can run them against an isolated store.
 */
export function createSocketHandlers(target: AppStore = store) {
  return {
    presenceChanged(event: PresenceChangedEvent): void {
      target.set(presenceAtomFamily(event.userId), event.status)
    },
    messageNew(message: Message): void {
      appendMessage(message, target)
    },
    memberJoined(event: MemberJoinedEvent): void {
      upsertMember(event.serverId, event.member, target)
    },
  }
}

let socket: AppSocket | null = null
let heartbeatTimer: ReturnType<typeof setInterval> | null = null

function startHeartbeat(current: AppSocket): void {
  stopHeartbeat()
  heartbeatTimer = setInterval(() => {
    current.emit('presence:heartbeat')
  }, HEARTBEAT_INTERVAL_MS)
}

function stopHeartbeat(): void {
  if (heartbeatTimer) {
    clearInterval(heartbeatTimer)
    heartbeatTimer = null
  }
}

export function connectSocket(): AppSocket {
  if (socket) {
    return socket
  }
  // Same-origin (Vite proxy in dev): the session cookie rides along automatically.
  const created: AppSocket = io()
  const handlers = createSocketHandlers()

  created.on('connect', () => {
    store.set(connectionAtom, 'connected')
    startHeartbeat(created)
    resyncAfterConnect(created)
  })
  created.on('disconnect', () => {
    store.set(connectionAtom, 'reconnecting')
    stopHeartbeat()
  })
  created.on('presence:changed', handlers.presenceChanged)
  created.on('message:new', handlers.messageNew)
  created.on('member:joined', handlers.memberJoined)

  socket = created
  return created
}

/** The socket may have missed events while down — re-join rooms and re-pull state. */
function resyncAfterConnect(current: AppSocket): void {
  const channelId = store.get(activeChannelIdAtom)
  if (channelId) {
    current.emit('channel:join', { channelId }, () => undefined)
  }
  const serverId = store.get(activeServerIdAtom)
  if (serverId) {
    void loadMembers(serverId)
  }
}

export function disconnectSocket(): void {
  stopHeartbeat()
  socket?.disconnect()
  socket = null
  store.set(connectionAtom, 'idle')
}

export function joinChannel(channelId: string): void {
  socket?.emit('channel:join', { channelId }, (ack) => {
    if (!ack.ok) {
      console.warn(`channel:join ${channelId} denied: ${ack.error ?? ''}`)
    }
  })
}

export function leaveChannel(channelId: string): void {
  socket?.emit('channel:leave', { channelId })
}

export function updatePresence(
  status: Exclude<PresenceStatus, 'offline'>,
): void {
  socket?.emit('presence:update', { status })
}

export function sendMessageOverSocket(
  input: SendMessageInput,
): Promise<Message> {
  return new Promise((resolve, reject) => {
    const current = socket
    if (!current?.connected) {
      reject(new Error('Not connected'))
      return
    }
    current.emit('message:send', input, (ack) => {
      if (ack.ok) {
        resolve(ack.message)
      } else {
        reject(new Error(ack.error))
      }
    })
  })
}
