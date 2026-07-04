import {
  ChannelSchema,
  DmChannelSchema,
  MemberSchema,
  MessagesPageSchema,
  PublicUserSchema,
  ServerSchema,
  type Channel,
  type DmChannel,
  type Member,
  type MessagesPage,
  type PublicUser,
  type Server,
} from '@chat-app/shared'
import { z, type ZodType } from 'zod'

export class ApiError extends Error {
  readonly status: number

  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

async function request<T>(
  schema: ZodType<T>,
  path: string,
  init?: RequestInit,
): Promise<T> {
  const response = await fetch(`/api${path}`, {
    headers: init?.body ? { 'content-type': 'application/json' } : undefined,
    ...init,
  })
  if (!response.ok) {
    let message = `Request failed (${response.status})`
    try {
      const body = (await response.json()) as { message?: string | string[] }
      if (body.message) {
        message = Array.isArray(body.message)
          ? body.message.join('; ')
          : body.message
      }
    } catch {
      // Non-JSON error body — keep the generic message.
    }
    throw new ApiError(response.status, message)
  }
  if (response.status === 204) {
    return undefined as T
  }
  return schema.parse(await response.json())
}

const post = (body: unknown): RequestInit => ({
  method: 'POST',
  body: JSON.stringify(body),
})

export const api = {
  me: (): Promise<PublicUser> => request(PublicUserSchema, '/auth/me'),
  devLogin: (username: string): Promise<PublicUser> =>
    request(PublicUserSchema, '/auth/dev-login', post({ username })),
  logout: (): Promise<void> =>
    request(z.void(), '/auth/logout', { method: 'POST' }),

  listServers: (): Promise<Server[]> =>
    request(z.array(ServerSchema), '/servers'),
  createServer: (name: string): Promise<Server> =>
    request(ServerSchema, '/servers', post({ name })),
  joinServer: (inviteCode: string): Promise<Server> =>
    request(ServerSchema, '/servers/join', post({ inviteCode })),
  getChannels: (serverId: string): Promise<Channel[]> =>
    request(z.array(ChannelSchema), `/servers/${serverId}/channels`),
  getMembers: (serverId: string): Promise<Member[]> =>
    request(z.array(MemberSchema), `/servers/${serverId}/members`),

  listDms: (): Promise<DmChannel[]> => request(z.array(DmChannelSchema), '/dms'),
  openDm: (userId: string): Promise<DmChannel> =>
    request(DmChannelSchema, '/dms', post({ userId })),

  getMessages: (channelId: string, cursor?: string): Promise<MessagesPage> =>
    request(
      MessagesPageSchema,
      `/channels/${channelId}/messages${cursor ? `?cursor=${cursor}` : ''}`,
    ),
}
