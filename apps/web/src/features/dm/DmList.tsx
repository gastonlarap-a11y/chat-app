import { useEffect } from 'react'
import { useAtomValue } from 'jotai'
import { NavLink } from 'react-router'
import { dmsAtom, loadDms } from '../servers/atoms'

export function DmList() {
  const dms = useAtomValue(dmsAtom)

  useEffect(() => {
    void loadDms()
  }, [])

  if (dms.status === 'loading' && !dms.loaded) {
    return (
      <ul className="channel-list" aria-busy="true">
        <li className="skeleton skeleton-line" />
        <li className="skeleton skeleton-line" />
      </ul>
    )
  }
  if (dms.status === 'error') {
    return (
      <div className="pane-error">
        <p className="error-text">Could not load conversations.</p>
        <button
          type="button"
          className="button"
          onClick={() => void loadDms(undefined, true)}
        >
          Retry
        </button>
      </div>
    )
  }
  if (dms.data.length === 0) {
    return (
      <p className="muted pane-empty">
        No conversations yet — click a member inside a lobby to start one.
      </p>
    )
  }
  return (
    <ul className="channel-list">
      {dms.data.map((dm) => (
        <li key={dm.id}>
          <NavLink to={`/dms/${dm.id}`} className="channel-link">
            {dm.other.username}
          </NavLink>
        </li>
      ))}
    </ul>
  )
}
