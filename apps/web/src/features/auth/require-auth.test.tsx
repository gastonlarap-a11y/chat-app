import { render, screen } from '@testing-library/react'
import { createStore, Provider } from 'jotai'
import { MemoryRouter, Route, Routes } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { authAtom } from './atoms'
import { RequireAuth } from './RequireAuth'

vi.mock('../../lib/socket', () => ({ connectSocket: vi.fn() }))

function renderAt(store: ReturnType<typeof createStore>) {
  return render(
    <Provider store={store}>
      <MemoryRouter initialEntries={['/']}>
        <Routes>
          <Route path="/login" element={<p>login page</p>} />
          <Route element={<RequireAuth />}>
            <Route path="/" element={<p>private home</p>} />
          </Route>
        </Routes>
      </MemoryRouter>
    </Provider>,
  )
}

describe('RequireAuth', () => {
  it('shows a session loader while auth is resolving', () => {
    const store = createStore()
    store.set(authAtom, { status: 'loading' })
    renderAt(store)
    expect(screen.getByText(/Loading session/)).toBeInTheDocument()
  })

  it('redirects anonymous visitors to /login', () => {
    const store = createStore()
    store.set(authAtom, { status: 'anon' })
    renderAt(store)
    expect(screen.getByText('login page')).toBeInTheDocument()
  })

  it('renders the protected outlet when authenticated', () => {
    const store = createStore()
    store.set(authAtom, {
      status: 'authed',
      user: { id: 'u1', username: 'alice', avatarUrl: null },
    })
    renderAt(store)
    expect(screen.getByText('private home')).toBeInTheDocument()
  })
})
