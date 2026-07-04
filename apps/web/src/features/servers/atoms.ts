import type { Channel, DmChannel, Server } from '@chat-app/shared'
import { atom } from 'jotai'
import { atomFamily } from 'jotai/utils'
import { api } from '../../lib/api'
import { store, type AppStore } from '../../lib/store'
import { applyMembersSnapshot } from '../presence/atoms'

interface Loadable<T> {
  data: T
  status: 'idle' | 'loading' | 'error'
  loaded: boolean
}

const loadable = <T>(data: T): Loadable<T> => ({
  data,
  status: 'idle',
  loaded: false,
})

export const serversAtom = atom<Loadable<Server[]>>(loadable([]))
export const channelsAtomFamily = atomFamily(() =>
  atom<Loadable<Channel[]>>(loadable([])),
)
export const dmsAtom = atom<Loadable<DmChannel[]>>(loadable([]))

/** What the user is looking at — the socket resyncs these after a reconnect. */
export const activeServerIdAtom = atom<string | null>(null)
export const activeChannelIdAtom = atom<string | null>(null)

async function load<T>(
  read: () => Loadable<T>,
  write: (value: Loadable<T>) => void,
  fetcher: () => Promise<T>,
  force = false,
): Promise<void> {
  const current = read()
  if (current.status === 'loading' || (current.loaded && !force)) {
    return
  }
  write({ ...current, status: 'loading' })
  try {
    write({ data: await fetcher(), status: 'idle', loaded: true })
  } catch {
    write({ ...current, status: 'error', loaded: current.loaded })
  }
}

export function loadServers(target: AppStore = store, force = false) {
  return load(
    () => target.get(serversAtom),
    (v) => target.set(serversAtom, v),
    () => api.listServers(),
    force,
  )
}

export function loadChannels(
  serverId: string,
  target: AppStore = store,
  force = false,
) {
  return load(
    () => target.get(channelsAtomFamily(serverId)),
    (v) => target.set(channelsAtomFamily(serverId), v),
    () => api.getChannels(serverId),
    force,
  )
}

export function loadDms(target: AppStore = store, force = false) {
  return load(
    () => target.get(dmsAtom),
    (v) => target.set(dmsAtom, v),
    () => api.listDms(),
    force,
  )
}

export async function loadMembers(
  serverId: string,
  target: AppStore = store,
): Promise<void> {
  const members = await api.getMembers(serverId)
  applyMembersSnapshot(serverId, members, target)
}

export async function createServer(
  name: string,
  target: AppStore = store,
): Promise<Server> {
  const server = await api.createServer(name)
  const current = target.get(serversAtom)
  target.set(serversAtom, { ...current, data: [...current.data, server] })
  return server
}

export async function joinServer(
  inviteCode: string,
  target: AppStore = store,
): Promise<Server> {
  const server = await api.joinServer(inviteCode)
  const current = target.get(serversAtom)
  if (!current.data.some((s) => s.id === server.id)) {
    target.set(serversAtom, { ...current, data: [...current.data, server] })
  }
  return server
}

export async function openDm(
  userId: string,
  target: AppStore = store,
): Promise<DmChannel> {
  const dm = await api.openDm(userId)
  const current = target.get(dmsAtom)
  if (!current.data.some((d) => d.id === dm.id)) {
    target.set(dmsAtom, { ...current, data: [dm, ...current.data] })
  }
  return dm
}
