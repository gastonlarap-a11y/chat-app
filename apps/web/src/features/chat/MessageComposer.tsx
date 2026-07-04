import { useState, type FormEvent } from 'react'
import { useAtomValue } from 'jotai'
import { authAtom } from '../auth/atoms'
import { sendMessageOverSocket } from '../../lib/socket'
import {
  addPendingMessage,
  appendMessage,
  removePendingMessage,
} from './atoms'

export function MessageComposer({ channelId }: { channelId: string }) {
  const auth = useAtomValue(authAtom)
  const [value, setValue] = useState('')
  const [error, setError] = useState<string | null>(null)

  if (auth.status !== 'authed') {
    return null
  }
  const me = auth.user

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    const content = value.trim()
    if (!content) {
      return
    }
    // Optimistic: append locally with a nonce, clear the input right away, and
    // reconcile (or roll back restoring the draft) when the ack arrives.
    const nonce = crypto.randomUUID()
    setError(null)
    setValue('')
    addPendingMessage({
      id: `pending-${nonce}`,
      channelId,
      author: me,
      content,
      createdAt: new Date().toISOString(),
      nonce,
    })
    try {
      const message = await sendMessageOverSocket({ channelId, content, nonce })
      appendMessage(message)
    } catch (cause) {
      removePendingMessage(channelId, nonce)
      setValue(content) // Never lose the user's input.
      setError(cause instanceof Error ? cause.message : 'Failed to send')
    }
  }

  return (
    <form className="composer" onSubmit={(e) => void onSubmit(e)}>
      {error && (
        <p role="alert" className="error-text">
          {error} — press Enter to retry.
        </p>
      )}
      <input
        aria-label="Message"
        placeholder="Message…"
        value={value}
        maxLength={2000}
        onChange={(e) => setValue(e.target.value)}
      />
      <button type="submit" className="button button-primary" disabled={!value.trim()}>
        Send
      </button>
    </form>
  )
}
