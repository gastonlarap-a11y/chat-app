import { useEffect, useRef } from 'react'
import { useAtomValue } from 'jotai'
import {
  loadInitialMessages,
  loadOlderMessages,
  messagesAtomFamily,
  type UiMessage,
} from './atoms'

export function MessageList({ channelId }: { channelId: string }) {
  const state = useAtomValue(messagesAtomFamily(channelId))
  const containerRef = useRef<HTMLDivElement>(null)
  const sentinelRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    void loadInitialMessages(channelId)
  }, [channelId])

  // Stick to the bottom when new messages arrive and we're already near it.
  const lastId = state.items[state.items.length - 1]?.id
  useEffect(() => {
    const el = containerRef.current
    if (!el) {
      return
    }
    const nearBottom =
      el.scrollHeight - el.scrollTop - el.clientHeight < 120
    if (nearBottom) {
      el.scrollTop = el.scrollHeight
    }
  }, [lastId])

  // Top sentinel → fetch the older page, preserving the scroll position.
  useEffect(() => {
    const container = containerRef.current
    const sentinel = sentinelRef.current
    if (!container || !sentinel) {
      return
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) {
          return
        }
        const previousHeight = container.scrollHeight
        const previousTop = container.scrollTop
        void loadOlderMessages(channelId).then((prepended) => {
          if (prepended) {
            requestAnimationFrame(() => {
              container.scrollTop =
                container.scrollHeight - previousHeight + previousTop
            })
          }
        })
      },
      { root: container },
    )
    observer.observe(sentinel)
    return () => observer.disconnect()
  }, [channelId, state.loaded])

  if (state.status === 'loading' && !state.loaded) {
    return (
      <div className="message-list" aria-busy="true">
        <div className="skeleton skeleton-message" />
        <div className="skeleton skeleton-message" />
        <div className="skeleton skeleton-message wide" />
      </div>
    )
  }
  if (state.status === 'error' && !state.loaded) {
    return (
      <div className="message-list pane-error">
        <p className="error-text">Could not load messages.</p>
        <button
          type="button"
          className="button"
          onClick={() => void loadInitialMessages(channelId)}
        >
          Retry
        </button>
      </div>
    )
  }
  if (state.loaded && state.items.length === 0) {
    return (
      <div className="message-list pane-empty">
        <p className="muted">No messages yet — say hi below.</p>
      </div>
    )
  }

  return (
    <div className="message-list" ref={containerRef} role="log">
      {state.nextCursor && (
        <div ref={sentinelRef} className="history-sentinel" aria-hidden="true">
          {state.status === 'loadingMore' ? 'Loading history…' : ''}
        </div>
      )}
      <ol className="messages">
        {state.items.map((message) => (
          <MessageItem key={message.nonce ?? message.id} message={message} />
        ))}
      </ol>
    </div>
  )
}

function MessageItem({ message }: { message: UiMessage }) {
  const time = new Date(message.createdAt).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  })
  return (
    <li className={`message${message.pending ? ' message-pending' : ''}`}>
      <span className="message-author">{message.author.username}</span>
      <span className="message-time muted">
        {message.pending ? 'sending…' : time}
      </span>
      <p className="message-content">{message.content}</p>
    </li>
  )
}
