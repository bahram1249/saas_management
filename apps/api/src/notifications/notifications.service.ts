import { Injectable } from '@nestjs/common';
import { NotificationType, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.module';
import { NotificationDeliveryService } from './notification-delivery.service';

export interface NotifyInput {
  workspaceId: string;
  userId?: string | null;
  type: NotificationType;
  metadata?: Record<string, unknown>;
  dedupKey?: string;
}

@Injectable()
export class NotificationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly delivery: NotificationDeliveryService,
  ) {}

  async notify(input: NotifyInput): Promise<boolean> {
    const dedupKey = input.dedupKey ?? null;
    if (dedupKey) {
      const existing = await this.prisma.notification.findUnique({
        where: { dedupKey },
        select: { id: true },
      });
      if (existing) return false;
    }
    const since = new Date(Date.now() - 60 * 60 * 1000);
    const recent = await this.prisma.notification.count({
      where: {
        workspaceId: input.workspaceId,
        type: input.type,
        createdAt: { gte: since },
      },
    });
    if (recent >= 20) return false;
    try {
      const notification = await this.prisma.notification.create({
        data: {
          workspaceId: input.workspaceId,
          userId: input.userId ?? null,
          type: input.type,
          titleKey: `notification.${input.type}.title`,
          bodyKey: `notification.${input.type}.body`,
          metadata: (input.metadata ?? {}) as Prisma.InputJsonValue,
          dedupKey,
        },
      });
      await this.delivery.deliver(notification).catch(() => undefined);
      return true;
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        return false;
      }
      throw error;
    }
  }

  async list(workspaceId: string, userId: string, limit = 30) {
    const items = await this.prisma.notification.findMany({
      where: {
        workspaceId,
        OR: [{ userId: null }, { userId }],
      },
      orderBy: { createdAt: 'desc' },
      take: Math.min(Math.max(limit, 1), 100),
      select: {
        id: true,
        type: true,
        titleKey: true,
        bodyKey: true,
        metadata: true,
        readAt: true,
        createdAt: true,
      },
    });
    const unread = await this.prisma.notification.count({
      where: {
        workspaceId,
        OR: [{ userId: null }, { userId }],
        readAt: null,
      },
    });
    return { items, unread };
  }

  async markRead(workspaceId: string, userId: string, notificationId: string) {
    const updated = await this.prisma.notification.updateMany({
      where: {
        id: notificationId,
        workspaceId,
        OR: [{ userId: null }, { userId }],
        readAt: null,
      },
      data: { readAt: new Date() },
    });
    return { ok: true, updated: updated.count };
  }

  async markAllRead(workspaceId: string, userId: string) {
    const updated = await this.prisma.notification.updateMany({
      where: {
        workspaceId,
        OR: [{ userId: null }, { userId }],
        readAt: null,
      },
      data: { readAt: new Date() },
    });
    return { ok: true, updated: updated.count };
  }
}
