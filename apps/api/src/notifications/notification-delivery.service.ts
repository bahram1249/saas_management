import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Notification } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.module';
import { MailService } from '../mail/mail.service';
import { AppException, ErrorCodes } from '../common/app-exception';

interface Actor {
  userId: string;
  workspaceId: string;
}

@Injectable()
export class NotificationDeliveryService {
  private readonly logger = new Logger(NotificationDeliveryService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
    private readonly config: ConfigService,
  ) {}

  async list(workspaceId: string) {
    return {
      items: await this.prisma.notificationChannel.findMany({
        where: { workspaceId },
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          type: true,
          target: true,
          enabled: true,
          createdAt: true,
        },
      }),
    };
  }

  async create(actor: Actor, input: { type: 'EMAIL' | 'WEBHOOK' | 'SMS'; target: string }) {
    const target = input.target.trim();
    if (input.type === 'EMAIL' && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(target)) {
      throw new AppException(ErrorCodes.VALIDATION_FAILED, 'Invalid email target', 400);
    }
    if (input.type === 'WEBHOOK' && !/^https?:\/\//.test(target)) {
      throw new AppException(ErrorCodes.VALIDATION_FAILED, 'Webhook target must be HTTP(S)', 400);
    }
    if (input.type === 'SMS' && !/^\+?[0-9]{6,20}$/.test(target)) {
      throw new AppException(ErrorCodes.VALIDATION_FAILED, 'Invalid SMS target', 400);
    }
    return this.prisma.notificationChannel.create({
      data: {
        workspaceId: actor.workspaceId,
        type: input.type,
        target,
        createdById: actor.userId,
      },
      select: { id: true, type: true, target: true, enabled: true, createdAt: true },
    });
  }

  async remove(workspaceId: string, channelId: string) {
    const deleted = await this.prisma.notificationChannel.deleteMany({
      where: { id: channelId, workspaceId },
    });
    if (deleted.count === 0) {
      throw new AppException(ErrorCodes.NOT_FOUND, 'Notification channel not found', 404);
    }
    return { ok: true };
  }

  async deliver(notification: Notification): Promise<void> {
    const channels = await this.prisma.notificationChannel.findMany({
      where: { workspaceId: notification.workspaceId, enabled: true },
      select: { id: true, type: true, target: true },
    });
    if (channels.length === 0) return;
    const subject = `AbarHost: ${notification.type}`;
    const text = JSON.stringify({
      type: notification.type,
      metadata: notification.metadata,
      createdAt: notification.createdAt,
    });
    for (const channel of channels) {
      try {
        if (channel.type === 'EMAIL') {
          await this.mail.send({
            to: channel.target,
            subject,
            text,
            html: `<pre>${escapeHtml(text)}</pre>`,
          });
          continue;
        }
        if (channel.type === 'WEBHOOK') {
          const response = await fetch(channel.target, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              type: notification.type,
              metadata: notification.metadata,
              createdAt: notification.createdAt,
            }),
            signal: AbortSignal.timeout(5000),
          });
          if (!response.ok) {
            this.logger.warn(`Webhook channel ${channel.id} returned HTTP ${response.status}`);
          }
          continue;
        }
        const smsUrl = this.config.get<string>('SMS_WEBHOOK_URL');
        if (!smsUrl) {
          this.logger.warn('SMS channel configured but SMS_WEBHOOK_URL is not set');
          continue;
        }
        await fetch(smsUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(this.config.get<string>('SMS_WEBHOOK_TOKEN')
              ? { Authorization: `Bearer ${this.config.get<string>('SMS_WEBHOOK_TOKEN')}` }
              : {}),
          },
          body: JSON.stringify({ to: channel.target, text: subject }),
          signal: AbortSignal.timeout(5000),
        });
      } catch (error) {
        this.logger.warn(
          `Notification delivery failed for channel ${channel.id}: ${
            error instanceof Error ? error.message : String(error)
          }`,
        );
      }
    }
  }
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}
