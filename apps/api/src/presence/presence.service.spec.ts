import type { EventEmitter2 } from '@nestjs/event-emitter';
import { PRESENCE_STALE_MS } from '@chat-app/shared';
import type { PrismaService } from '../prisma/prisma.service';
import { PRESENCE_CHANGED } from '../realtime/domain-events';
import { PresenceService } from './presence.service';

function makeService() {
  const emit = jest.fn();
  const events = { emit } as unknown as EventEmitter2;
  const userUpdate = jest.fn().mockResolvedValue({});
  const prisma = {
    user: { update: userUpdate },
  } as unknown as PrismaService;
  const service = new PresenceService(events, prisma);
  return { service, emit, userUpdate };
}

describe('PresenceService', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('goes online on first connect and emits once', () => {
    const { service, emit } = makeService();
    service.connect('u1', 's1');
    expect(service.getStatus('u1')).toBe('online');
    expect(emit).toHaveBeenCalledTimes(1);
    expect(emit).toHaveBeenCalledWith(PRESENCE_CHANGED, {
      userId: 'u1',
      status: 'online',
    });
  });

  it('is multi-tab aware: only the last disconnect goes offline', () => {
    const { service, emit, userUpdate } = makeService();
    service.connect('u1', 's1');
    service.connect('u1', 's2'); // second tab — no extra event
    expect(emit).toHaveBeenCalledTimes(1);

    expect(service.disconnect('u1', 's1')).toBe(false);
    expect(service.getStatus('u1')).toBe('online');

    expect(service.disconnect('u1', 's2')).toBe(true);
    expect(service.getStatus('u1')).toBe('offline');
    expect(emit).toHaveBeenLastCalledWith(PRESENCE_CHANGED, {
      userId: 'u1',
      status: 'offline',
    });
    expect(userUpdate).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'u1' } }),
    );
  });

  it('dedupes repeated status updates', () => {
    const { service, emit } = makeService();
    service.connect('u1', 's1');
    service.update('u1', 'lfg');
    service.update('u1', 'lfg');
    service.update('u1', 'playing');
    // online + lfg + playing — the duplicate lfg emits nothing.
    expect(emit).toHaveBeenCalledTimes(3);
  });

  it('ignores updates for users that never connected', () => {
    const { service, emit } = makeService();
    service.update('ghost', 'playing');
    expect(emit).not.toHaveBeenCalled();
    expect(service.getStatus('ghost')).toBe('offline');
  });

  it('sweeps stale users to away; heartbeats prevent it', () => {
    const { service, emit } = makeService();
    service.connect('u1', 's1');
    service.connect('u2', 's2');

    // u2 keeps heartbeating, u1 goes silent.
    jest.advanceTimersByTime(PRESENCE_STALE_MS / 2);
    service.heartbeat('u2');
    jest.advanceTimersByTime(PRESENCE_STALE_MS / 2 + 30_000);

    expect(service.getStatus('u1')).toBe('away');
    expect(service.getStatus('u2')).toBe('online');
    expect(emit).toHaveBeenCalledWith(PRESENCE_CHANGED, {
      userId: 'u1',
      status: 'away',
    });
  });

  it('a user-chosen away is not re-emitted by the sweep', () => {
    const { service, emit } = makeService();
    service.connect('u1', 's1');
    service.update('u1', 'away');
    emit.mockClear();
    jest.advanceTimersByTime(PRESENCE_STALE_MS + 60_000);
    expect(emit).not.toHaveBeenCalled();
  });
});
