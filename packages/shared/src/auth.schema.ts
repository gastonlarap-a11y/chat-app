import { z } from 'zod';

/** Presence values are Strings in the DB (SQL Server has no enums) — this is the contract. */
export const PresenceStatusSchema = z.enum([
  'online',
  'playing',
  'away',
  'lfg',
  'offline',
]);
export type PresenceStatus = z.infer<typeof PresenceStatusSchema>;

export const PublicUserSchema = z.object({
  id: z.string().min(1),
  username: z.string().min(1).max(50),
  avatarUrl: z.url().nullable(),
});
export type PublicUser = z.infer<typeof PublicUserSchema>;

/** Dev-only login (NODE_ENV=development): lets two local browsers act as two users. */
export const DevLoginInputSchema = z.object({
  username: z.string().trim().min(2).max(50),
});
export type DevLoginInput = z.infer<typeof DevLoginInputSchema>;
