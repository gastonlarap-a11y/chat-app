import { useEffect, useState, type FormEvent } from 'react'
import { useAtomValue } from 'jotai'
import { NavLink, useNavigate } from 'react-router'
import {
  createServer,
  joinServer,
  loadServers,
  serversAtom,
} from './atoms'

function initials(name: string): string {
  return name
    .split(/\s+/)
    .map((word) => word[0] ?? '')
    .join('')
    .slice(0, 2)
    .toUpperCase()
}

export function ServerRail() {
  const servers = useAtomValue(serversAtom)
  const [dialog, setDialog] = useState<'closed' | 'open'>('closed')

  useEffect(() => {
    void loadServers()
  }, [])

  return (
    <nav className="server-rail" aria-label="Lobbies">
      <NavLink to="/" className="rail-button rail-home" title="Home / DMs">
        @
      </NavLink>
      <hr className="rail-divider" />

      {servers.status === 'loading' && !servers.loaded && (
        <>
          <div className="rail-button skeleton" aria-hidden="true" />
          <div className="rail-button skeleton" aria-hidden="true" />
        </>
      )}
      {servers.status === 'error' && (
        <button
          type="button"
          className="rail-button rail-error"
          title="Failed to load lobbies — retry"
          onClick={() => void loadServers(undefined, true)}
        >
          !
        </button>
      )}
      {servers.data.map((server) => (
        <NavLink
          key={server.id}
          to={`/servers/${server.id}`}
          className="rail-button"
          title={server.name}
        >
          {initials(server.name)}
        </NavLink>
      ))}

      <button
        type="button"
        className="rail-button rail-add"
        title="Create or join a lobby"
        aria-expanded={dialog === 'open'}
        onClick={() => setDialog(dialog === 'open' ? 'closed' : 'open')}
      >
        +
      </button>
      {dialog === 'open' && <LobbyDialog onClose={() => setDialog('closed')} />}
    </nav>
  )
}

function LobbyDialog({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate()
  const [name, setName] = useState('')
  const [code, setCode] = useState('')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function run(action: () => Promise<{ id: string }>) {
    if (pending) {
      return
    }
    setPending(true)
    setError(null)
    try {
      const server = await action()
      onClose()
      await navigate(`/servers/${server.id}`)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Something went wrong')
    } finally {
      setPending(false)
    }
  }

  function onCreate(event: FormEvent) {
    event.preventDefault()
    void run(() => createServer(name.trim()))
  }
  function onJoin(event: FormEvent) {
    event.preventDefault()
    void run(() => joinServer(code.trim()))
  }

  return (
    <div className="lobby-dialog" role="dialog" aria-label="Create or join a lobby">
      <form onSubmit={onCreate}>
        <label htmlFor="lobby-name">Create a lobby</label>
        <input
          id="lobby-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="My squad"
          maxLength={100}
          required
        />
        <button type="submit" className="button" disabled={pending}>
          Create
        </button>
      </form>
      <form onSubmit={onJoin}>
        <label htmlFor="invite-code">Join with invite code</label>
        <input
          id="invite-code"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          placeholder="8-char code"
          maxLength={12}
          required
        />
        <button type="submit" className="button" disabled={pending}>
          Join
        </button>
      </form>
      {error && (
        <p role="alert" className="error-text">
          {error}
        </p>
      )}
      <button type="button" className="button button-ghost" onClick={onClose}>
        Close
      </button>
    </div>
  )
}
