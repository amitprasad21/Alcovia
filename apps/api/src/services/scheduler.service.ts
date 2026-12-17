import { adjustForQuietHours, formatIst } from '@alcovia/shared';
import { OnboardingStage } from '@prisma/client';
import { Queue, Worker } from 'bullmq';
import { prisma } from '../lib/prisma.js';
import { redisConnection } from '../lib/redis.js';
import { clockService } from './clock.service.js';
import { notificationService } from './notification.service.js';

export const REMINDER_QUEUE_NAME = 'alcovia-reminders';

export interface ReminderJobPayload {
  workflowJobId: string;
  studentId: string;
  stage: OnboardingStage;
  cycle: number;
}

export class SchedulerService {
  private queue: Queue<ReminderJobPayload> | null = null;
  private worker: Worker<ReminderJobPayload> | null = null;

  async getConfig() {
    return prisma.reminderConfig.upsert({
      where: { key: 'DEFAULT' },
      update: {},
      create: {
        key: 'DEFAULT',
        reminderIntervalMinutes: 240,
        quietStartHour: 20,
        quietEndHour: 8,
        maxReminders: 3,
        escalationPolicy: 'NOTIFY_CRO',
      },
    });
  }

  startWorker() {
    if (this.queue) return;

    this.queue = new Queue<ReminderJobPayload>(REMINDER_QUEUE_NAME, {
      connection: redisConnection,
      defaultJobOptions: {
        removeOnComplete: 100,
        removeOnFail: 100,
      },
    });

    this.worker = new Worker<ReminderJobPayload>(
      REMINDER_QUEUE_NAME,
      async (job) => {
        await this.executeWorkflowJob(job.data.workflowJobId);
      },
      { connection: redisConnection },
    );

    this.worker.on('error', (err) => {
      console.error('[BullMQ Worker Error]', err.message);
    });
  }

  async stopWorker() {
    if (this.worker) {
      await this.worker.close();
      this.worker = null;
    }
    if (this.queue) {
      await this.queue.close();
      this.queue = null;
    }
  }

  /**
   * On server restart, re-enqueue any pending WorkflowJobs from PostgreSQL
   * using deterministic bullJobId so BullMQ deduplicates them automatically.
   */
  async recoverPendingJobs() {
    if (!this.queue) this.startWorker();
    const pendingJobs = await prisma.workflowJob.findMany({
      where: { status: { in: ['SCHEDULED', 'DEFERRED'] } },
    });
    const now = await clockService.getNow();

    for (const wf of pendingJobs) {
      const delayMs = Math.max(0, wf.scheduledFor.getTime() - now.getTime());
      await this.queue!.add(
        'send-reminder',
        {
          workflowJobId: wf.id,
          studentId: wf.studentId,
          stage: ((wf.payloadJson as { stage?: OnboardingStage } | null)?.stage) ?? 'PARENT_LINK_SENT',
          cycle: ((wf.payloadJson as { cycle?: number } | null)?.cycle) ?? 1,
        },
        {
          jobId: wf.bullJobId,
          delay: delayMs,
        },
      );
    }

    return pendingJobs.length;
  }

  async cancelPendingJobsForStudent(studentId: string) {
    const jobs = await prisma.workflowJob.findMany({
      where: { studentId, status: { in: ['SCHEDULED', 'DEFERRED'] } },
    });

    for (const wf of jobs) {
      if (this.queue) {
        try {
          await Promise.race([
            (async () => {
              const bullJob = await this.queue!.getJob(wf.bullJobId);
              if (bullJob) await bullJob.remove();
            })(),
            new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 1500)),
          ]);
        } catch {
          // Job may already be active, removed, or Redis slow
        }
      }
    }

    await prisma.workflowJob.updateMany({
      where: { studentId, status: { in: ['SCHEDULED', 'DEFERRED'] } },
      data: { status: 'CANCELLED' },
    });
  }

  /**
   * Schedule the next reminder for a student, applying IST quiet-hours deferral.
   */
  async scheduleNextReminder(
    studentId: string,
    stage: OnboardingStage,
    cycle: number,
    resumedAttempt = 0,
  ) {
    const student = await prisma.student.findUnique({
      where: { id: studentId },
      include: { onboardingProcess: true },
    });
    if (!student || student.automationPaused || student.onboardingProcess?.isPaused) {
      return null;
    }
    if (student.currentStage !== stage) {
      return null;
    }

    const config = await this.getConfig();
    const now = await clockService.getNow();
    const rawTarget = new Date(now.getTime() + config.reminderIntervalMinutes * 60_000);
    const { scheduledAt, wasDeferred } = adjustForQuietHours(rawTarget, {
      quietStartHour: config.quietStartHour,
      quietEndHour: config.quietEndHour,
    });

    const bullJobId =
      resumedAttempt > 0
        ? `reminder-${studentId}-${stage}-${cycle}-r${resumedAttempt}`
        : `reminder-${studentId}-${stage}-${cycle}`;
    const existing = await prisma.workflowJob.findUnique({ where: { bullJobId } });
    if (existing) {
      return existing;
    }

    const wf = await prisma.workflowJob.create({
      data: {
        studentId,
        jobType: 'STAGE_REMINDER',
        bullJobId,
        scheduledFor: scheduledAt,
        status: wasDeferred ? 'DEFERRED' : 'SCHEDULED',
        payloadJson: { stage, cycle, wasDeferred },
      },
    });

    await prisma.onboardingProcess.update({
      where: { studentId },
      data: { nextReminderAt: scheduledAt },
    });

    if (wasDeferred) {
      await prisma.activityEvent.create({
        data: {
          studentId,
          actorRole: 'SYSTEM',
          eventType: 'REMINDER_DEFERRED',
          title: 'Reminder deferred for IST quiet hours',
          description: `Reminder #${cycle} fell in quiet hours and was deferred to ${formatIst(scheduledAt)}`,
          metadataJson: { scheduledAt: scheduledAt.toISOString(), cycle, stage },
        },
      });
    }

    if (this.queue) {
      const delayMs = Math.max(0, scheduledAt.getTime() - now.getTime());
      try {
        await Promise.race([
          this.queue.add(
            'send-reminder',
            { workflowJobId: wf.id, studentId, stage, cycle },
            { jobId: bullJobId, delay: delayMs },
          ),
          new Promise((_, reject) =>
            setTimeout(() => reject(new Error('BullMQ enqueue timeout')), 2000),
          ),
        ]);
      } catch (err) {
        console.warn('[Scheduler] BullMQ enqueue skipped/timed out (saved in Postgres):', (err as Error).message);
      }
    }

    return wf;
  }

  /**
   * Process all jobs whose scheduledFor <= current simulated clock.
   * Called when demo time is fast-forwarded.
   */
  async processDueJobs() {
    const now = await clockService.getNow();
    const dueJobs = await prisma.workflowJob.findMany({
      where: {
        status: { in: ['SCHEDULED', 'DEFERRED'] },
        scheduledFor: { lte: now },
      },
      orderBy: { scheduledFor: 'asc' },
    });

    let processed = 0;
    for (const job of dueJobs) {
      const didRun = await this.executeWorkflowJob(job.id);
      if (didRun) processed++;
    }
    return processed;
  }

  /**
   * Idempotently claim and execute a single WorkflowJob.
   */
  async executeWorkflowJob(workflowJobId: string): Promise<boolean> {
    const claimed = await prisma.workflowJob.updateMany({
      where: {
        id: workflowJobId,
        status: { in: ['SCHEDULED', 'DEFERRED'] },
      },
      data: { status: 'COMPLETED' },
    });

    if (claimed.count === 0) {
      return false; // Already executed or cancelled
    }

    const wf = await prisma.workflowJob.findUnique({ where: { id: workflowJobId } });
    if (!wf) return false;

    const payload = (wf.payloadJson as { stage?: OnboardingStage; cycle?: number } | null) ?? {};
    const stage = payload.stage ?? 'PARENT_LINK_SENT';
    const cycle = payload.cycle ?? 1;

    const student = await prisma.student.findUnique({
      where: { id: wf.studentId },
      include: {
        parent: true,
        assignedCro: true,
        onboardingProcess: true,
      },
    });

    if (!student || !student.onboardingProcess) return false;

    // If paused or stage already moved forward, do not send
    if (student.automationPaused || student.onboardingProcess.isPaused) {
      await prisma.activityEvent.create({
        data: {
          studentId: student.id,
          actorRole: 'SYSTEM',
          eventType: 'REMINDER_SKIPPED_PAUSED',
          title: 'Reminder skipped (automation paused)',
          description: `Stage ${stage} reminder #${cycle} held because automation is paused.`,
        },
      });
      return false;
    }

    if (student.currentStage !== stage) {
      return false;
    }

    const config = await this.getConfig();
    const now = await clockService.getNow();

    // Check if max reminders reached -> Escalate and stop further reminders
    if (student.onboardingProcess.reminderCount >= config.maxReminders) {
      await prisma.onboardingProcess.update({
        where: { studentId: student.id },
        data: {
          escalationCount: { increment: 1 },
          escalatedAt: now,
          nextReminderAt: null,
          isPaused: config.escalationPolicy === 'PAUSE_AND_FLAG',
        },
      });

      if (student.assignedCro) {
        await notificationService.dispatch({
          studentId: student.id,
          recipientType: 'CRO',
          recipientAddress: student.assignedCro.email,
          channel: 'EMAIL',
          templateKey: 'ESCALATION_MAX_REMINDERS',
          subject: `Escalation: ${student.name} stuck at ${stage}`,
          content: `${student.name} has reached ${config.maxReminders} reminders at stage ${stage} without progress. Policy: ${config.escalationPolicy}.`,
          relatedStage: stage,
          scheduledAt: now,
        });
      }

      await prisma.activityEvent.create({
        data: {
          studentId: student.id,
          actorRole: 'SYSTEM',
          eventType: 'ESCALATION_TRIGGERED',
          title: 'Max reminders reached — Escalated',
          description: `Reached ${config.maxReminders} reminders at ${stage}. Executed policy: ${config.escalationPolicy}.`,
        },
      });

      return true;
    }

    // Send reminder to Parent (+ Student if stage is APP_LINK_SENT) and CRO
    if (student.parent) {
      const reminderMsg =
        stage === 'PARENT_LINK_SENT'
          ? `Reminder #${cycle}: Please complete the Alcovia parent onboarding form for ${student.name}.`
          : `Reminder #${cycle}: Please help ${student.name} install the Alcovia app and log in for the first time.`;

      await notificationService.dispatch({
        studentId: student.id,
        recipientType: 'PARENT',
        recipientAddress: student.parent.phone,
        channel: 'WHATSAPP',
        templateKey: `REMINDER_${stage}`,
        content: reminderMsg,
        relatedStage: stage,
        scheduledAt: now,
      });
    }

    if (stage === 'APP_LINK_SENT' && student.phone) {
      await notificationService.dispatch({
        studentId: student.id,
        recipientType: 'STUDENT',
        recipientAddress: student.phone,
        channel: 'SMS',
        templateKey: 'REMINDER_STUDENT_FIRST_LOGIN',
        content: `Reminder #${cycle}: Download the Alcovia app (${config.apkDownloadUrl}) and log in to start your journey!`,
        relatedStage: stage,
        scheduledAt: now,
      });
    }

    if (student.assignedCro) {
      await notificationService.dispatch({
        studentId: student.id,
        recipientType: 'CRO',
        recipientAddress: student.assignedCro.email,
        channel: 'IN_APP',
        templateKey: 'CRO_FOLLOWUP_REMINDER',
        subject: `Follow-up #${cycle}: ${student.name} (${stage})`,
        content: `Automated reminder #${cycle} sent for ${student.name} at stage ${stage}.`,
        relatedStage: stage,
        scheduledAt: now,
      });
    }

    const updated = await prisma.onboardingProcess.update({
      where: { studentId: student.id },
      data: {
        reminderCount: { increment: 1 },
        lastReminderAt: now,
      },
    });

    await prisma.activityEvent.create({
      data: {
        studentId: student.id,
        actorRole: 'SYSTEM',
        eventType: 'REMINDER_SENT',
        title: `Reminder #${cycle} dispatched`,
        description: `Sent ${stage} reminder #${cycle} at ${formatIst(now)}`,
      },
    });

    // Schedule next reminder or escalation check
    if (updated.reminderCount <= config.maxReminders) {
      await this.scheduleNextReminder(student.id, stage, cycle + 1);
    }

    return true;
  }
}

export const schedulerService = new SchedulerService();
