import type { PublicUser } from '@chat-app/shared';

/** Strips private fields (provider ids, email) before anything leaves the API. */
export function toPublicUser(user: {
  id: string;
  username: string;
  avatarUrl: string | null;
}): PublicUser {
  return { id: user.id, username: user.username, avatarUrl: user.avatarUrl };
}
