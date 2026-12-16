import { isInQuietHours } from '@alcovia/shared';
import { prisma } from '../lib/prisma.js';
import { clockService } from './clock.service.js';
import { notificationService } from './notification.service.js';
import { schedulerService } from './scheduler.service.js';

export class EngagementService {
  /**
   * Stage 6: Check active students for missing daily study logs (today in IST)
   * and trigger escalation: Student nudge -> Parent nudge -> CRO escalation.
   */
  async runStudyLogCheck(studentIdFilter?: string) {
    const now = await clockService.getNow();
    const config = await schedulerService.getConfig();

    // Respect IST quiet hours
    if (isInQuietHours(now, { quietStartHour: config.quietStartHour, quietEndHour: config.quietEndHour })) {
      return { deferred: true, reason: 'Inside IST quiet hours', nudgedCount: 0 };
    }

    const startOfDay = new Date(now);
    startOfDay.setHours(0, 0, 0, 0);

    const activeStudents = await prisma.student.findMany({
      where: {
        id: studentIdFilter,
        currentStage: 'ACTIVE',
        automationPaused: false,
      },
      include: {
        parent: true,
        assignedCro: true,
        studyLogs: {
          where: { logDate: { gte: startOfDay } },
        },
      },
    });

    let nudgedCount = 0;
    for (const student of activeStudents) {
      if (student.studyLogs.length > 0) continue;

      // Count prior missed-log nudges in last 48h to determine escalation tier
      const priorNudges = await prisma.notification.count({
        where: {
          studentId: student.id,
          templateKey: { startsWith: 'STUDY_LOG_MISSING' },
          createdAt: { gte: new Date(now.getTime() - 48 * 60 * 60 * 1000) },
        },
      });

      if (priorNudges === 0 && student.phone) {
        await notificationService.dispatch({
          studentId: student.id,
          recipientType: 'STUDENT',
          recipientAddress: student.phone,
          channel: 'SMS',
          templateKey: 'STUDY_LOG_MISSING_STUDENT',
          content: `Hi ${student.name}, don't forget to submit your daily study log on Alcovia today!`,
          relatedStage: 'ACTIVE',
          scheduledAt: now,
        });
      } else if (priorNudges === 1 && student.parent) {
        await notificationService.dispatch({
          studentId: student.id,
          recipientType: 'PARENT',
          recipientAddress: student.parent.phone,
          channel: 'WHATSAPP',
          templateKey: 'STUDY_LOG_MISSING_PARENT',
          content: `Hi ${student.parent.name}, ${student.name} hasn't submitted their daily study log yet. Please check in with them.`,
          relatedStage: 'ACTIVE',
          scheduledAt: now,
        });
      } else if (student.assignedCro) {
        await notificationService.dispatch({
          studentId: student.id,
          recipientType: 'CRO',
          recipientAddress: student.assignedCro.email,
          channel: 'EMAIL',
          templateKey: 'STUDY_LOG_MISSING_CRO_ESCALATION',
          subject: `Engagement Escalation: ${student.name} missed study logs`,
          content: `${student.name} has missed consecutive daily study logs. Please reach out for a 1:1 check-in.`,
          relatedStage: 'ACTIVE',
          scheduledAt: now,
        });
      }

      await prisma.activityEvent.create({
        data: {
          studentId: student.id,
          actorRole: 'SYSTEM',
          eventType: 'ENGAGEMENT_NUDGE',
          title: 'Missing daily study log check',
          description: `Dispatched engagement nudge (tier ${Math.min(priorNudges + 1, 3)}).`,
          createdAt: now,
        },
      });

      nudgedCount++;
    }

    return { deferred: false, nudgedCount };
  }
}

export const engagementService = new EngagementService();
