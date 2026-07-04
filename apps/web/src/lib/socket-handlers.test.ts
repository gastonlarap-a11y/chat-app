import { createStore } from 'jotai'
import { describe, expect, it } from 'vitest'
import { messagesAtomFamily } from '../features/chat/atoms'
import {
  memberIdsAtomFamily,
  presenceAtomFamily,
} from '../features/presence/atoms'
import { createSocketHandlers } from './socket'

const author = { id: 'u9', username: 'nina', avatarUrl: null }

describe('socket event handlers (store wiring, no React)', () => {
  it('presence:changed writes straight into the per-user atom', () => {
    const store = createStore()
    const handlers = createSocketHandlers(store)

    handlers.presenceChanged({ userId: 'u9', status: 'playing' })

    expect(store.get(presenceAtomFamily('u9'))).toBe('playing')
  })

  it('message:new appends to an open channel', () => {
    const store = createStore()
    const handlers = createSocketHandlers(store)
    store.set(messagesAtomFamily('chan-sock'), {
      items: [],
      nextCursor: null,
      status: 'idle',
      loaded: true,
    })

    handlers.messageNew({
      id: '1',
      channelId: 'chan-sock',
      author,
      content: 'gg',
      createdAt: new Date().toISOString(),
    })

    expect(store.get(messagesAtomFamily('chan-sock')).items).toHaveLength(1)
  })

  it('member:joined registers the member and their presence', () => {
    const store = createStore()
    const handlers = createSocketHandlers(store)

    handlers.memberJoined({
      serverId: 'srv-sock',
      member: { user: author, role: 'member', presence: 'lfg' },
    })

    expect(store.get(memberIdsAtomFamily('srv-sock'))).toEqual(['u9'])
    expect(store.get(presenceAtomFamily('u9'))).toBe('lfg')
  })
})
