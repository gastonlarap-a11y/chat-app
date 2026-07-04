import { useAtomValue } from 'jotai'
import { useNavigate } from 'react-router'
import { disconnectSocket } from '../../lib/socket'
import { PresencePicker } from '../presence/PresencePicker'
import { authAtom, logout } from './atoms'

export function UserBar() {
  const auth = useAtomValue(authAtom)
  const navigate = useNavigate()

  if (auth.status !== 'authed') {
    return null
  }

  async function onLogout() {
    disconnectSocket()
    await logout()
    await navigate('/login')
  }

  return (
    <footer className="user-bar">
      {auth.user.avatarUrl ? (
        <img className="avatar" src={auth.user.avatarUrl} alt="" />
      ) : (
        <span className="avatar avatar-fallback" aria-hidden="true">
          {auth.user.username[0]?.toUpperCase()}
        </span>
      )}
      <div className="user-bar-info">
        <span className="member-name">{auth.user.username}</span>
        <PresencePicker />
      </div>
      <button
        type="button"
        className="button button-ghost"
        onClick={() => void onLogout()}
        title="Log out"
      >
        ⎋
      </button>
    </footer>
  )
}
