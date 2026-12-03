import { randomUUID } from "node:crypto";
import { HttpStatus, Injectable, type OnModuleDestroy } from "@nestjs/common";
import { ErrorCode, type SseEventPayload } from "@spectrace/shared";
import type { FastifyReply, FastifyRequest } from "fastify";
import { AppException } from "../../common/exceptions/app.exception.js";

const HEARTBEAT_INTERVAL_MS = 25_000;
const MAX_SSE_CONNECTIONS_PER_USER = 5;

interface SseSubscriber {
  connectionId: string;
  projectId: string;
  userId: string;
  reply: FastifyReply;
  heartbeatTimer: ReturnType<typeof setInterval>;
  cleanup: () => void;
}

@Injectable()
export class SseBrokerService implements OnModuleDestroy {
  private readonly projectSubscribers = new Map<string, Map<string, SseSubscriber>>();
  private readonly userConnectionCounts = new Map<string, number>();

  getProjectSubscriberCount(projectId: string): number {
    return this.projectSubscribers.get(projectId)?.size ?? 0;
  }

  getUserConnectionCount(userId: string): number {
    return this.userConnectionCounts.get(userId) ?? 0;
  }

  subscribe(projectId: string, userId: string, req: FastifyRequest, reply: FastifyReply): void {
    const currentUserCount = this.userConnectionCounts.get(userId) ?? 0;
    if (currentUserCount >= MAX_SSE_CONNECTIONS_PER_USER) {
      throw new AppException(
        ErrorCode.SSE_CONNECTION_LIMIT,
        HttpStatus.TOO_MANY_REQUESTS,
        `Maximum concurrent SSE connections (${MAX_SSE_CONNECTIONS_PER_USER}) reached for this user`,
      );
    }

    const connectionId = randomUUID();
    reply.hijack();

    const corsHeaders = reply.getHeaders();
    for (const [headerName, headerValue] of Object.entries(corsHeaders)) {
      if (headerValue !== undefined) {
        reply.raw.setHeader(headerName, headerValue);
      }
    }

    reply.raw.writeHead(HttpStatus.OK, {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    });

    reply.raw.write(": connected\n\n");

    let cleaned = false;

    const cleanup = () => {
      if (cleaned) {
        return;
      }
      cleaned = true;

      clearInterval(subscriber.heartbeatTimer);

      const projectMap = this.projectSubscribers.get(projectId);
      if (projectMap) {
        projectMap.delete(connectionId);
        if (projectMap.size === 0) {
          this.projectSubscribers.delete(projectId);
        }
      }

      const activeCount = this.userConnectionCounts.get(userId) ?? 0;
      if (activeCount <= 1) {
        this.userConnectionCounts.delete(userId);
      } else {
        this.userConnectionCounts.set(userId, activeCount - 1);
      }

      if (!reply.raw.writableEnded && !reply.raw.destroyed) {
        try {
          reply.raw.end();
        } catch {
          // Ignore socket already closed
        }
      }
    };

    const heartbeatTimer = setInterval(() => {
      if (reply.raw.writableEnded || reply.raw.destroyed) {
        cleanup();
        return;
      }
      try {
        reply.raw.write(": keep-alive\n\n");
      } catch {
        cleanup();
      }
    }, HEARTBEAT_INTERVAL_MS);

    const subscriber: SseSubscriber = {
      connectionId,
      projectId,
      userId,
      reply,
      heartbeatTimer,
      cleanup,
    };

    let projectMap = this.projectSubscribers.get(projectId);
    if (!projectMap) {
      projectMap = new Map<string, SseSubscriber>();
      this.projectSubscribers.set(projectId, projectMap);
    }
    projectMap.set(connectionId, subscriber);
    this.userConnectionCounts.set(userId, currentUserCount + 1);

    req.raw.on("close", cleanup);
    reply.raw.on("error", cleanup);
  }

  publish(projectId: string, event: SseEventPayload): void {
    const projectMap = this.projectSubscribers.get(projectId);
    if (!projectMap || projectMap.size === 0) {
      return;
    }

    const serialized = `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`;

    for (const subscriber of Array.from(projectMap.values())) {
      if (subscriber.reply.raw.writableEnded || subscriber.reply.raw.destroyed) {
        subscriber.cleanup();
        continue;
      }
      try {
        subscriber.reply.raw.write(serialized);
      } catch {
        subscriber.cleanup();
      }
    }
  }

  onModuleDestroy(): void {
    for (const projectMap of Array.from(this.projectSubscribers.values())) {
      for (const subscriber of Array.from(projectMap.values())) {
        subscriber.cleanup();
      }
    }
    this.projectSubscribers.clear();
    this.userConnectionCounts.clear();
  }
}
