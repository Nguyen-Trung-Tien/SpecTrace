import { HttpStatus, Injectable } from "@nestjs/common";
import {
  ErrorCode,
  type ListNotificationsQuery,
  type NotificationItem,
  type NotificationType,
  type PaginationMeta,
  type ProjectRole,
  type SseEventPayload,
  type SseEventType,
} from "@spectrace/shared";
import { AppException } from "../../common/exceptions/app.exception.js";
import type { DbOrTx } from "../../database/database.module.js";
import { type NotificationRow, NotificationsRepository } from "./notifications.repository.js";
import { SseBrokerService } from "./sse-broker.service.js";

export interface NotifyProjectUsersInput {
  projectId: string;
  actorId: string | null;
  roles?: ProjectRole[];
  explicitUserIds?: string[];
  type: NotificationType;
  title: string;
  metadata?: Record<string, unknown> | null;
  link?: string | null;
}

export interface EmitProjectEventInput {
  projectId: string;
  type: SseEventType;
  actorId: string | null;
  entityCode?: string | null;
  message: string;
  metadata?: Record<string, unknown> | null;
  link?: string | null;
  recipientUserIds: string[];
}

function toNotificationItem(row: NotificationRow): NotificationItem {
  return {
    id: row.id,
    userId: row.userId,
    projectId: row.projectId,
    type: row.type,
    title: row.title,
    metadata: row.metadata ?? null,
    link: row.link,
    isRead: row.isRead,
    createdAt: row.createdAt.toISOString(),
  };
}

@Injectable()
export class NotificationsService {
  constructor(
    private readonly notificationsRepository: NotificationsRepository,
    private readonly sseBroker: SseBrokerService,
  ) {}

  async listForUser(
    userId: string,
    query: ListNotificationsQuery,
  ): Promise<{
    items: { items: NotificationItem[]; unreadCount: number };
    pagination: PaginationMeta;
  }> {
    const result = await this.notificationsRepository.findByUser(userId, query);
    const totalPages = Math.ceil(result.total / query.limit);

    return {
      items: {
        items: result.items.map(toNotificationItem),
        unreadCount: result.unreadCount,
      },
      pagination: {
        page: query.page,
        limit: query.limit,
        total: result.total,
        totalPages,
        hasNextPage: query.page < totalPages,
        hasPrevPage: query.page > 1,
      },
    };
  }

  async markRead(userId: string, notificationId: string): Promise<NotificationItem> {
    const updated = await this.notificationsRepository.markRead(userId, notificationId);
    if (!updated) {
      throw new AppException(
        ErrorCode.NOTIFICATION_NOT_FOUND,
        HttpStatus.NOT_FOUND,
        "Notification not found",
      );
    }

    return toNotificationItem(updated);
  }

  async markAllRead(userId: string): Promise<{ updatedCount: number }> {
    const updatedCount = await this.notificationsRepository.markAllRead(userId);
    return { updatedCount };
  }

  /**
   * Persist notifications inside the caller's DB transaction and return resolved recipient user IDs
   * so the caller can pass them to `emitProjectEventAfterCommit` strictly after commit.
   */
  async notifyProjectUsersInTx(tx: DbOrTx, input: NotifyProjectUsersInput): Promise<string[]> {
    const recipientSet = new Set<string>();

    if (input.roles && input.roles.length > 0) {
      const roleMemberIds = await this.notificationsRepository.findProjectMemberIdsByRoles(
        tx,
        input.projectId,
        input.roles,
        input.actorId,
      );
      for (const id of roleMemberIds) {
        recipientSet.add(id);
      }
    }

    if (input.explicitUserIds) {
      for (const id of input.explicitUserIds) {
        if (id && id !== input.actorId) {
          recipientSet.add(id);
        }
      }
    }

    const recipientIds = Array.from(recipientSet);
    if (recipientIds.length === 0) {
      return [];
    }

    await this.notificationsRepository.insertMany(
      tx,
      recipientIds.map((userId) => ({
        userId,
        projectId: input.projectId,
        type: input.type,
        title: input.title.slice(0, 255),
        metadata: input.metadata ?? null,
        link: input.link ?? null,
      })),
    );

    return recipientIds;
  }

  emitProjectEventAfterCommit(input: EmitProjectEventInput): void {
    const payload: SseEventPayload = {
      type: input.type,
      projectId: input.projectId,
      actorId: input.actorId,
      entityCode: input.entityCode ?? null,
      message: input.message,
      metadata: input.metadata ?? null,
      link: input.link ?? null,
      recipientUserIds: input.recipientUserIds,
      timestamp: new Date().toISOString(),
    };

    this.sseBroker.publish(input.projectId, payload);
  }
}
