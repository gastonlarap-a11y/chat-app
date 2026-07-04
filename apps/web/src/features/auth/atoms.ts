import type { PublicUser } from '@chat-app/shared'
import { atom } from 'jotai'
import { api, ApiError } from '../../lib/api'
import { store, type AppStore } from '../../lib/store'

export type AuthState =
  | { status: 'loading' }
  | { status: 'anon' }
  | { status: 'authed'; user: PublicUser }

export const authAtom = atom<AuthState>({ status: 'loading' })

export async function loadMe(target: AppStore = store): Promise<void> {
  try {
    const user = await api.me()
    target.set(authAtom, { status: 'authed', user })
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      target.set(authAtom, { status: 'anon' })
      return
    }
    // Network/server failure: treat as anon so the user can retry from /login.
    target.set(authAtom, { status: 'anon' })
  }
}

export async function devLogin(
  username: string,
  target: AppStore = store,
): Promise<void> {
  const user = await api.devLogin(username)
  target.set(authAtom, { status: 'authed', user })
}

export async function logout(target: AppStore = store): Promise<void> {
  await api.logout()
  target.set(authAtom, { status: 'anon' })
}
