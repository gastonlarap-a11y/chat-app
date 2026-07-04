import { z } from 'zod';
import { PresenceStatusSchema, PublicUserSchema } from './auth.schema.js';

export const ServerSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1).max(100),
  inviteCode: z.string().min(1).max(12),
  ownerId: z.string().min(1),
});
export type Server = z.infer<typeof ServerSchema>;

export const ChannelTypeSchema = z.enum(['text', 'dm']);
export type ChannelType = z.infer<typeof ChannelTypeSchema>;

export const ChannelSchema = z.object({
  id: z.string().min(1),
  type: ChannelTypeSchema,
  serverId: z.string().nullable(),
  name: z.string().nullable(),
});
export type Channel = z.infer<typeof ChannelSchema>;

/** DM listing includes the counterpart user so the UI can label the thread. */
export const DmChannelSchema = ChannelSchema.extend({
  other: PublicUserSchema,
});
export type DmChannel = z.infer<typeof DmChannelSchema>;

export const MemberRoleSchema = z.enum(['owner', 'member']);
export const MemberSchema = z.object({
  user: PublicUserSchema,
  role: MemberRoleSchema,
  /** Presence snapshot at fetch time; live updates arrive via `presence:changed`. */
  presence: PresenceStatusSchema,
});
export type Member = z.infer<typeof MemberSchema>;

export const CreateServerInputSchema = z.object({
  name: z.string().trim().min(1).max(100),
});
export type CreateServerInput = z.infer<typeof CreateServerInputSchema>;

export const JoinServerInputSchema = z.object({
  inviteCode: z.string().trim().min(1).max(12),
});
export type JoinServerInput = z.infer<typeof JoinServerInputSchema>;

export const CreateChannelInputSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1)
    .max(100)
    .regex(/^[a-z0-9-]+$/, 'lowercase letters, digits and dashes only'),
});
export type CreateChannelInput = z.infer<typeof CreateChannelInputSchema>;

export const OpenDmInputSchema = z.object({
  userId: z.string().min(1),
});
export type OpenDmInput = z.infer<typeof OpenDmInputSchema>;
