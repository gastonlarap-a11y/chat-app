import { render, screen, act } from '@testing-library/react'
import { createStore, Provider } from 'jotai'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, beforeEach } from 'vitest'
import type { Member } from '@chat-app/shared'
import { authAtom } from '../auth/atoms'
import { MemberList } from './MemberList'
import { __memberListRenderSpy, __memberRowRenderSpy } from './render-spies'
import { applyMembersSnapshot, presenceAtomFamily } from './atoms'

const member = (id: string, username: string): Member => ({
  user: { id, username, avatarUrl: null },
  role: 'member',
  presence: 'online',
})

/**
 * The architecture requirement, verified: N simultaneous presence changes must
 * re-render ONLY the affected rows — never sibling rows, never the list container.
 */
describe('MemberList render isolation', () => {
  const rowRenders = new Map<string, number>()
  let listRenders = 0

  beforeEach(() => {
    rowRenders.clear()
    listRenders = 0
    __memberRowRenderSpy.current = (userId) => {
      rowRenders.set(userId, (rowRenders.get(userId) ?? 0) + 1)
    }
    __memberListRenderSpy.current = () => {
      listRenders += 1
    }
    return () => {
      __memberRowRenderSpy.current = undefined
      __memberListRenderSpy.current = undefined
    }
  })

  function setup(serverId: string) {
    const store = createStore()
    store.set(authAtom, {
      status: 'authed',
      user: { id: 'me', username: 'me', avatarUrl: null },
    })
    applyMembersSnapshot(
      serverId,
      [member('u1', 'alice'), member('u2', 'bob'), member('u3', 'carol')],
      store,
    )
    render(
      <Provider store={store}>
        <MemoryRouter>
          <MemberList serverId={serverId} />
        </MemoryRouter>
      </Provider>,
    )
    return store
  }

  it('re-renders only the changed row on a status flip within a section', () => {
    const store = setup('srv-isolation')
    expect(screen.getByText('alice')).toBeInTheDocument()
    rowRenders.clear()
    listRenders = 0

    // online → playing: same (online) section, composition unchanged.
    act(() => {
      store.set(presenceAtomFamily('u1'), 'playing')
    })

    expect(rowRenders.get('u1')).toBe(1)
    expect(rowRenders.get('u2')).toBeUndefined()
    expect(rowRenders.get('u3')).toBeUndefined()
    expect(listRenders).toBe(0)
    expect(screen.getByText('Playing')).toBeInTheDocument()
  })

  it('re-renders the container only when section composition changes', () => {
    const store = setup('srv-sections')
    rowRenders.clear()
    listRenders = 0

    // online → offline: the user moves between sections → the container must update.
    act(() => {
      store.set(presenceAtomFamily('u2'), 'offline')
    })

    expect(listRenders).toBeGreaterThan(0)
    expect(screen.getByText(/Offline — 1/)).toBeInTheDocument()
  })

  it('a burst of 50 status changes never touches unaffected rows', () => {
    const serverId = 'srv-burst'
    const store = createStore()
    store.set(authAtom, {
      status: 'authed',
      user: { id: 'me', username: 'me', avatarUrl: null },
    })
    const many = Array.from({ length: 50 }, (_, i) =>
      member(`user-${i}`, `player${String(i).padStart(2, '0')}`),
    )
    applyMembersSnapshot(serverId, [...many, member('quiet', 'zzz-quiet')], store)
    render(
      <Provider store={store}>
        <MemoryRouter>
          <MemberList serverId={serverId} />
        </MemoryRouter>
      </Provider>,
    )
    rowRenders.clear()

    act(() => {
      for (const m of many) {
        store.set(presenceAtomFamily(m.user.id), 'lfg')
      }
    })

    expect(rowRenders.get('quiet')).toBeUndefined()
    expect(rowRenders.get('user-0')).toBe(1)
    expect(rowRenders.get('user-49')).toBe(1)
  })
})
