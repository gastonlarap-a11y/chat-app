import { useState, type FormEvent } from 'react'
import { useAtomValue } from 'jotai'
import { Navigate, useSearchParams } from 'react-router'
import { authAtom, devLogin } from './atoms'

export function LoginPage() {
  const auth = useAtomValue(authAtom)
  const [params] = useSearchParams()
  const [username, setUsername] = useState('')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (auth.status === 'authed') {
    return <Navigate to="/" replace />
  }

  const oauthFailed = params.get('error') === 'oauth'

  async function onDevLogin(event: FormEvent) {
    event.preventDefault()
    if (pending) {
      return
    }
    setPending(true)
    setError(null)
    try {
      await devLogin(username)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Login failed')
    } finally {
      setPending(false)
    }
  }

  return (
    <main className="fullscreen-center login">
      <section className="login-card">
        <h1>chat-app</h1>
        <p className="muted">Lobbies, chat and matchmaking for your crew.</p>

        {oauthFailed && (
          <p role="alert" className="error-text">
            Google sign-in failed. Please try again.
          </p>
        )}

        <a className="button button-primary" href="/api/auth/google">
          Continue with Google
        </a>

        {import.meta.env.DEV && (
          <form onSubmit={onDevLogin} className="dev-login">
            <label htmlFor="dev-username">Dev login (local only)</label>
            <input
              id="dev-username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="username"
              minLength={2}
              maxLength={50}
              required
            />
            {error && (
              <p role="alert" className="error-text">
                {error}
              </p>
            )}
            <button type="submit" className="button" disabled={pending}>
              {pending ? 'Signing in…' : 'Sign in as dev user'}
            </button>
          </form>
        )}
      </section>
    </main>
  )
}
