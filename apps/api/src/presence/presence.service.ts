import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { PRESENCE_STALE_MS, type PresenceStatus } from '@chat-app/shared';
import { PrismaService } from '../prisma/prisma.service';
import {
  PRESENCE_CHANGED,
  type PresenceChangedPayload,
} from '../realtime/domain-events';

const SWEEP_INTERVAL_MS = 30_000;

interface PresenceEntry {
  status: PresenceStatus;
  sockets: Set<string>;
  lastHeartbeat: number;
}

/**
 * In-memory presence state machine (single instance; the scaling path is moving this
 * map to Redis with TTLs — see realtime plugin notes). Multi-tab aware: a user only
 * goes offline when their LAST socket disconnects. Emits PRESENCE_CHANGED domain
 * events, deduped (same status is never re-emitted).
 */
@Injectable()
export class PresenceService implements OnModuleDestroy {
  private readonly logger = new Logger(PresenceService.name);
  private readonly entries = new Map<string, PresenceEntry>();
  private readonly sweepTimer: NodeJS.Timeout;

  constructor(
    private readonly events: EventEmitter2,
    private readonly prisma: PrismaService,
  ) {
    this.sweepTimer = setInterval(() => this.sweepStale(), SWEEP_INTERVAL_MS);
    // Never keep the process alive just for the sweeper.
    this.sweepTimer.unref();
  }

  onModuleDestroy(): void {
    clearInterval(this.sweepTimer);
  }

  connect(userId: string, socketId: string): void {
    const entry = this.entries.get(userId) ?? {
      status: 'offline' as PresenceStatus,
      sockets: new Set<string>(),
      lastHeartbeat: Date.now(),
    };
    entry.sockets.add(socketId);
    entry.lastHeartbeat = Date.now();
    this.entries.set(userId, entry);
    if (entry.status === 'offline') {
      this.setStatus(userId, entry, 'online');
    }
  }

  /** Returns true when this was the user's last socket (they went offline). */
  disconnect(userId: string, socketId: string): boolean {
    const entry = this.entries.get(userId);
    if (!entry) {
      return false;
    }
    entry.sockets.delete(socketId);
    if (entry.sockets.size > 0) {
      return false;
    }
    this.entries.delete(userId);
    this.emit(userId, 'offline');
    this.touchLastSeen(userId);
    return true;
  }

  /** Explicit client status change ('offline' is excluded at the contract level). */
  update(userId: string, status: Exclude<PresenceStatus, 'offline'>): void {
    const entry = this.entries.get(userId);
    if (!entry) {
      return; // Not connected — ignore rather than resurrect state.
    }
    entry.lastHeartbeat = Date.now();
    this.setStatus(userId, entry, status);
  }

  heartbeat(userId: string): void {
    const entry = this.entries.get(userId);
    if (entry) {
      entry.lastHeartbeat = Date.now();
    }
  }

  getStatus(userId: string): PresenceStatus {
    return this.entries.get(userId)?.status ?? 'offline';
  }

  /** Safety net for clients that stop heartbeating without disconnecting (sleep, etc.). */
  private sweepStale(): void {
    const cutoff = Date.now() - PRESENCE_STALE_MS;
    for (const [userId, entry] of this.entries) {
      if (entry.lastHeartbeat < cutoff && entry.status !== 'away') {
        this.setStatus(userId, entry, 'away');
      }
    }
  }

  private setStatus(
    userId: string,
    entry: PresenceEntry,
    status: PresenceStatus,
  ): void {
    if (entry.status === status) {
      return;
    }
    entry.status = status;
    this.emit(userId, status);
  }

  private emit(userId: string, status: PresenceStatus): void {
    const payload: PresenceChangedPayload = { userId, status };
    this.events.emit(PRESENCE_CHANGED, payload);
  }

  private touchLastSeen(userId: string): void {
    this.prisma.user
      .update({ where: { id: userId }, data: { lastSeenAt: new Date() } })
      .catch((error: unknown) =>
        this.logger.warn(`failed to persist lastSeenAt for ${userId}`, error),
      );
  }
}
