import {
  NotificationChannel,
  NotificationStatus,
  OnboardingStage,
  RecipientType,
} from '@prisma/client';
import { prisma } from '../lib/prisma.js';
import { clockService } from './clock.service.js';

export interface SendNotificationInput {
  studentId: string;
  recipientType: RecipientType;
  recipientAddress: string;
  channel: NotificationChannel;
  templateKey: string;
  subject?: string;
  content: string;
  relatedStage: OnboardingStage;
  scheduledAt?: Date;
  fallbackFromId?: string;
  maxAttempts?: number;
}

const FALLBACK_CHANNEL: Record<NotificationChannel, NotificationChannel | null> = {
  WHATSAPP: 'SMS',
  SMS: 'EMAIL',
  EMAIL: 'SMS',
  IN_APP: null,
};

/**
 * Mocked delivery adapter.
 * Simulates deterministic failures for invalid phone numbers / bounced emails
 * so Needs Attention, retries, and channel fallbacks can be tested reliably.
 */
function simulateDelivery(channel: NotificationChannel, address: string): { ok: boolean; error?: string } {
  const lower = address.toLowerCase();
  if ((channel === 'SMS' || channel === 'WHATSAPP') && (lower.includes('0000') || lower.includes('invalid') || lower.length < 8)) {
    return { ok: false, error: `Invalid ${channel} phone number (${address}): carrier rejected` };
  }
  if (channel === 'EMAIL' && (lower.includes('bounce') || lower.includes('invalid') || !lower.includes('@'))) {
    return { ok: false, error: `Email bounced (550 5.1.1 User unknown: ${address})` };
  }
  if (lower.includes('fail')) {
    return { ok: false, error: `Simulated ${channel} gateway timeout` };
  }
  return { ok: true };
}

export class NotificationService {
  /**
   * Create a persistent notification record and execute delivery with retries + fallback.
   */
  async dispatch(input: SendNotificationInput) {
    const now = await clockService.getNow();
    const maxAttempts = input.maxAttempts ?? 3;

    const notification = await prisma.notification.create({
      data: {
        studentId: input.studentId,
        recipientType: input.recipientType,
        recipientAddress: input.recipientAddress,
        channel: input.channel,
        templateKey: input.templateKey,
        subject: input.subject,
        content: input.content,
        status: 'PROCESSING',
        attemptCount: 0,
        maxAttempts,
        scheduledAt: input.scheduledAt ?? now,
        relatedStage: input.relatedStage,
        fallbackFromId: input.fallbackFromId,
      },
    });

    return this.attemptDelivery(notification.id);
  }

  async attemptDelivery(notificationId: string): Promise<{ status: NotificationStatus; notificationId: string }> {
    const notification = await prisma.notification.findUnique({
      where: { id: notificationId },
      include: { student: { include: { parent: true } } },
    });
    if (!notification) {
      throw new Error(`Notification ${notificationId} not found`);
    }

    let finalStatus: NotificationStatus = 'FAILED';
    let lastError: string | undefined;

    for (let attempt = notification.attemptCount + 1; attempt <= notification.maxAttempts; attempt++) {
      const result = simulateDelivery(notification.channel, notification.recipientAddress);
      const now = await clockService.getNow();

      await prisma.notificationAttempt.create({
        data: {
          notificationId: notification.id,
          attemptNumber: attempt,
          channel: notification.channel,
          status: result.ok ? 'SENT' : 'FAILED',
          errorMessage: result.error,
          attemptedAt: now,
        },
      });

      if (result.ok) {
        await prisma.notification.update({
          where: { id: notification.id },
          data: {
            status: 'SENT',
            attemptCount: attempt,
            sentAt: now,
            failureReason: null,
            isNeedsAttention: false,
          },
        });
        finalStatus = 'SENT';
        break;
      } else {
        lastError = result.error;
        await prisma.notification.update({
          where: { id: notification.id },
          data: {
            attemptCount: attempt,
            status: attempt >= notification.maxAttempts ? 'FAILED' : 'PENDING',
            failureReason: result.error,
            isNeedsAttention: attempt >= notification.maxAttempts,
          },
        });
      }
    }

    if (finalStatus === 'FAILED') {
      await prisma.activityEvent.create({
        data: {
          studentId: notification.studentId,
          actorRole: 'SYSTEM',
          eventType: 'NOTIFICATION_FAILED',
          title: `${notification.channel} delivery failed`,
          description: lastError ?? 'Delivery failed after maximum retries',
          metadataJson: { notificationId: notification.id, channel: notification.channel },
        },
      });

      // Attempt sensible channel fallback if not already a fallback
      if (!notification.fallbackFromId) {
        const fallbackChannel = FALLBACK_CHANNEL[notification.channel];
        const fallbackAddress = this.resolveFallbackAddress(notification, fallbackChannel);
        if (fallbackChannel && fallbackAddress) {
          await this.dispatch({
            studentId: notification.studentId,
            recipientType: notification.recipientType,
            recipientAddress: fallbackAddress,
            channel: fallbackChannel,
            templateKey: `${notification.templateKey}_FALLBACK`,
            subject: notification.subject ?? undefined,
            content: `[Fallback from ${notification.channel}] ${notification.content}`,
            relatedStage: notification.relatedStage,
            fallbackFromId: notification.id,
            maxAttempts: 2,
          });
        }
      }
    }

    return { status: finalStatus, notificationId: notification.id };
  }

  private resolveFallbackAddress(
    notification: {
      recipientType: RecipientType;
      recipientAddress: string;
      student: { phone: string | null; email: string | null; parent: { phone: string; email: string } | null };
    },
    fallbackChannel: NotificationChannel | null,
  ): string | null {
    if (!fallbackChannel) return null;
    if (notification.recipientType === 'PARENT' && notification.student.parent) {
      return fallbackChannel === 'EMAIL'
        ? notification.student.parent.email
        : notification.student.parent.phone;
    }
    if (notification.recipientType === 'STUDENT') {
      return fallbackChannel === 'EMAIL' ? notification.student.email : notification.student.phone;
    }
    return notification.recipientAddress;
  }
}

export const notificationService = new NotificationService();
