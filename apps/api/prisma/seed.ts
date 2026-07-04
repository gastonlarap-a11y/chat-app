/**
 * Idempotent dev seed: run any number of times without duplicating data.
 * Creates two dev users, the "Chat App HQ" lobby with #general / #lfg,
 * and 120 messages in #general to exercise cursor pagination.
 */
import { PrismaMssql } from '@prisma/adapter-mssql';
import { PrismaClient } from '../src/generated/prisma/client';

const databaseUrl = process.env['DATABASE_URL'];
if (!databaseUrl) {
  throw new Error('DATABASE_URL is required to seed');
}
const prisma = new PrismaClient({ adapter: new PrismaMssql(databaseUrl) });

const SEED_MESSAGE_COUNT = 120;

async function upsertDevUser(providerId: string, username: string) {
  return prisma.user.upsert({
    where: { provider_providerId: { provider: 'dev', providerId } },
    update: {},
    create: { provider: 'dev', providerId, username },
  });
}

async function main() {
  const alice = await upsertDevUser('seed-alice', 'alice');
  const bob = await upsertDevUser('seed-bob', 'bob');

  const server = await prisma.server.upsert({
    where: { inviteCode: 'HQ-DEMO' },
    update: {},
    create: {
      name: 'Chat App HQ',
      inviteCode: 'HQ-DEMO',
      ownerId: alice.id,
      members: {
        create: [
          { userId: alice.id, role: 'owner' },
          { userId: bob.id, role: 'member' },
        ],
      },
    },
  });

  const channelNames = ['general', 'lfg'];
  const channels: Record<string, { id: string }> = {};
  for (const name of channelNames) {
    const existing = await prisma.channel.findFirst({
      where: { serverId: server.id, name },
    });
    channels[name] =
      existing ??
      (await prisma.channel.create({
        data: { type: 'text', serverId: server.id, name },
      }));
  }

  const generalId = channels['general'].id;
  const existingCount = await prisma.message.count({
    where: { channelId: generalId },
  });
  const missing = SEED_MESSAGE_COUNT - existingCount;
  if (missing > 0) {
    await prisma.message.createMany({
      data: Array.from({ length: missing }, (_, i) => {
        const n = existingCount + i + 1;
        return {
          channelId: generalId,
          authorId: n % 2 === 0 ? alice.id : bob.id,
          content: `Seed message #${n} — welcome to Chat App HQ!`,
        };
      }),
    });
  }

  console.log(
    `Seeded: users alice/bob, server "Chat App HQ" (invite HQ-DEMO), #general with ${SEED_MESSAGE_COUNT} messages.`,
  );
}

main()
  .catch((e: unknown) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
