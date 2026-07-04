import type { Message, MessagesPage } from '@chat-app/shared'
import { atom } from 'jotai'
import { atomFamily } from 'jotai/utils'
import { api } from '../../lib/api'
import { store, type AppStore } from '../../lib/store'

/** A message plus client-only delivery state for optimistic sends. */
export interface UiMessage extends Message {
  pending?: boolean
}

export interface ChannelMessagesState {
  /** Oldest → newest (render order). The API returns newest-first pages. */
  items: UiMessage[]
  nextCursor: string | null
  status: 'idle' | 'loading' | 'loadingMore' | 'error'
  loaded: boolean
}

const initialState: ChannelMessagesState = {
  items: [],
  nextCursor: null,
  status: 'idle',
  loaded: false,
}

export const messagesAtomFamily = atomFamily(() =>
  atom<ChannelMessagesState>(initialState),
)

function setState(
  target: AppStore,
  channelId: string,
  update: Partial<ChannelMessagesState>,
): void {
  const current = target.get(messagesAtomFamily(channelId))
  target.set(messagesAtomFamily(channelId), { ...current, ...update })
}

export async function loadInitialMessages(
  channelId: string,
  target: AppStore = store,
): Promise<void> {
  const current = target.get(messagesAtomFamily(channelId))
  if (current.loaded || current.status === 'loading') {
    return
  }
  setState(target, channelId, { status: 'loading' })
  try {
    const page = await api.getMessages(channelId)
    setState(target, channelId, {
      items: [...page.items].reverse(),
      nextCursor: page.nextCursor,
      status: 'idle',
      loaded: true,
    })
  } catch {
    setState(target, channelId, { status: 'error' })
  }
}

/** Returns true when an older page was actually prepended (caller fixes scroll). */
export async function loadOlderMessages(
  channelId: string,
  target: AppStore = store,
): Promise<boolean> {
  const current = target.get(messagesAtomFamily(channelId))
  if (!current.loaded || current.status !== 'idle' || !current.nextCursor) {
    return false
  }
  setState(target, channelId, { status: 'loadingMore' })
  try {
    const page: MessagesPage = await api.getMessages(
      channelId,
      current.nextCursor,
    )
    const existing = target.get(messagesAtomFamily(channelId))
    setState(target, channelId, {
      items: [...[...page.items].reverse(), ...existing.items],
      nextCursor: page.nextCursor,
      status: 'idle',
    })
    return page.items.length > 0
  } catch {
    setState(target, channelId, { status: 'idle' })
    return false
  }
}

/**
 * Live append with reconciliation: an incoming message whose nonce matches a pending
 * optimistic message replaces it (the sender's own echo); duplicate ids are dropped
 * (at-least-once delivery).
 */
export function appendMessage(
  message: Message,
  target: AppStore = store,
): void {
  const current = target.get(messagesAtomFamily(message.channelId))
  if (!current.loaded) {
    return // Channel history not open — it will be fetched when viewed.
  }
  if (message.nonce) {
    const pendingIndex = current.items.findIndex(
      (item) => item.pending && item.nonce === message.nonce,
    )
    if (pendingIndex !== -1) {
      const items = [...current.items]
      items[pendingIndex] = message
      setState(target, message.channelId, { items })
      return
    }
  }
  if (current.items.some((item) => item.id === message.id)) {
    return
  }
  setState(target, message.channelId, { items: [...current.items, message] })
}

export function addPendingMessage(
  message: UiMessage,
  target: AppStore = store,
): void {
  const current = target.get(messagesAtomFamily(message.channelId))
  setState(target, message.channelId, {
    items: [...current.items, { ...message, pending: true }],
  })
}

/** Rollback for a failed optimistic send. */
export function removePendingMessage(
  channelId: string,
  nonce: string,
  target: AppStore = store,
): void {
  const current = target.get(messagesAtomFamily(channelId))
  setState(target, channelId, {
    items: current.items.filter(
      (item) => !(item.pending && item.nonce === nonce),
    ),
  })
}
