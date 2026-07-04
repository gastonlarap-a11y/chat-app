import { createStore } from 'jotai'
import { describe, expect, it } from 'vitest'
import type { Message } from '@chat-app/shared'
import {
  addPendingMessage,
  appendMessage,
  messagesAtomFamily,
  removePendingMessage,
  type ChannelMessagesState,
} from './atoms'

const author = { id: 'me', username: 'me', avatarUrl: null }

function loadedState(
  items: ChannelMessagesState['items'] = [],
): ChannelMessagesState {
  return { items, nextCursor: null, status: 'idle', loaded: true }
}

function msg(id: string, extra?: Partial<Message>): Message {
  return {
    id,
    channelId: 'chan-atoms',
    author,
    content: `m${id}`,
    createdAt: new Date().toISOString(),
    ...extra,
  }
}

describe('chat message reducers', () => {
  it('reconciles the sender echo with the pending optimistic message by nonce', () => {
    const store = createStore()
    const channel = 'chan-atoms'
    store.set(messagesAtomFamily(channel), loadedState())

    addPendingMessage(
      { ...msg('pending-n1'), nonce: 'n1', pending: true },
      store,
    )
    expect(store.get(messagesAtomFamily(channel)).items).toHaveLength(1)

    // Server echo arrives (via message:new or the ack) with the same nonce.
    appendMessage(msg('101', { nonce: 'n1' }), store)

    const items = store.get(messagesAtomFamily(channel)).items
    expect(items).toHaveLength(1)
    expect(items[0].id).toBe('101')
    expect(items[0].pending).toBeUndefined()
  })

  it('drops duplicate ids (at-least-once delivery)', () => {
    const store = createStore()
    store.set(messagesAtomFamily('chan-atoms'), loadedState([msg('7')]))

    appendMessage(msg('7'), store)
    appendMessage(msg('8'), store)

    const items = store.get(messagesAtomFamily('chan-atoms')).items
    expect(items.map((m) => m.id)).toEqual(['7', '8'])
  })

  it('ignores messages for channels whose history is not open', () => {
    const store = createStore()
    appendMessage(msg('1', { channelId: 'never-opened' }), store)
    expect(store.get(messagesAtomFamily('never-opened')).items).toHaveLength(0)
  })

  it('rolls back a failed optimistic send without touching real messages', () => {
    const store = createStore()
    const channel = 'chan-atoms'
    store.set(messagesAtomFamily(channel), loadedState([msg('1')]))
    addPendingMessage({ ...msg('pending-x'), nonce: 'x', pending: true }, store)

    removePendingMessage(channel, 'x', store)

    expect(
      store.get(messagesAtomFamily(channel)).items.map((m) => m.id),
    ).toEqual(['1'])
  })
})
