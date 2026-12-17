import crypto from 'node:crypto';
import { GrantTrialSchema, ReminderConfigUpdateSchema } from '@alcovia/shared';
import { OnboardingStage } from '@prisma/client';
import { Router } from 'express';
import { z } from 'zod';
import { env } from '../config/env.js';
import { prisma } from '../lib/prisma.js';
import { requireAuth, requireRole } from '../middleware/auth.middleware.js';
import { clockService } from '../services/clock.service.js';
import { engagementService } from '../services/engagement.service.js';
import { notificationService } from '../services/notification.service.js';
import { hashOnboardingToken, onboardingService } from '../services/onboarding.service.js';
import { questionService } from '../services/question.service.js';
import { schedulerService } from '../services/scheduler.service.js';

export const adminRouter = Router();

adminRouter.use(requireAuth, requireRole('ADMIN', 'CRO'));

adminRouter.get('/dashboard', async (_req, res) => {
  const now = await clockService.getNow();
  const [
    stageGroups,
    stuckRaw,
    failedNotifications,
    needsAttentionCount,
    recentActivity,
    clockState,
    notificationSummary,
  ] = await Promise.all([
    prisma.student.groupBy({
      by: ['currentStage'],
      _count: { _all: true },
    }),
    prisma.student.findMany({
      where: { currentStage: { not: 'ACTIVE' } },
      take: 10,
      orderBy: { stageEnteredAt: 'asc' },
      include: {
        assignedCro: { select: { id: true, name: true } },
        onboardingProcess: { select: { reminderCount: true, escalatedAt: true } },
      },
    }),
    prisma.notification.count({ where: { status: 'FAILED' } }),
    prisma.notification.count({ where: { isNeedsAttention: true, resolvedAt: null } }),
    prisma.activityEvent.findMany({
      take: 15,
      orderBy: { createdAt: 'desc' },
      include: { student: { select: { id: true, name: true } } },
    }),
    clockService.getState(),
    prisma.notification.groupBy({
      by: ['status'],
      _count: { _all: true },
    }),
  ]);

  const stageCounts: Record<string, number> = {
    TRIGGERED: 0,
    PARENT_LINK_SENT: 0,
    PARENT_FORM_COMPLETED: 0,
    APP_LINK_SENT: 0,
    FIRST_LOGIN_COMPLETED: 0,
    ADAPTIVE_ONBOARDING_COMPLETED: 0,
    ACTIVE: 0,
  };

  let totalStudents = 0;
  for (const g of stageGroups) {
    stageCounts[g.currentStage] = g._count._all;
    totalStudents += g._count._all;
  }

  const stuckStudents = stuckRaw.map((s) => ({
    id: s.id,
    name: s.name,
    currentStage: s.currentStage,
    stuckMinutes: Math.max(0, Math.round((now.getTime() - s.stageEnteredAt.getTime()) / 60_000)),
    automationPaused: s.automationPaused,
    reminderCount: s.onboardingProcess?.reminderCount ?? 0,
    escalatedAt: s.onboardingProcess?.escalatedAt ?? null,
    croName: s.assignedCro?.name ?? 'Unassigned',
  }));

  res.json({
    metrics: {
      totalStudents,
      awaitingParentForm: stageCounts.PARENT_LINK_SENT,
      awaitingAppInstall: stageCounts.APP_LINK_SENT,
      notLoggedIn: stageCounts.PARENT_LINK_SENT + stageCounts.APP_LINK_SENT,
      completedOnboarding:
        stageCounts.FIRST_LOGIN_COMPLETED +
        stageCounts.ADAPTIVE_ONBOARDING_COMPLETED +
        stageCounts.ACTIVE,
      activeStudents: stageCounts.ACTIVE,
      failedNotifications,
      needsAttentionCount,
    },
    stageCounts,
    notificationSummary,
    stuckStudents,
    recentActivity,
    clock: clockState,
  });
});

adminRouter.get('/cros', async (_req, res) => {
  const cros = await prisma.user.findMany({
    where: { role: { in: ['CRO', 'ADMIN'] } },
    select: { id: true, name: true, email: true, role: true },
  });
  res.json({ cros });
});

adminRouter.get('/students', async (req, res) => {
  const now = await clockService.getNow();
  const search = (req.query.search as string | undefined)?.trim();
  const stage = req.query.stage as OnboardingStage | undefined;
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 50));

  const where = {
    ...(stage ? { currentStage: stage } : {}),
    ...(search
      ? {
          OR: [
            { name: { contains: search, mode: 'insensitive' as const } },
            { email: { contains: search, mode: 'insensitive' as const } },
            { parent: { name: { contains: search, mode: 'insensitive' as const } } },
            { parent: { email: { contains: search, mode: 'insensitive' as const } } },
          ],
        }
      : {}),
  };

  const [students, total] = await Promise.all([
    prisma.student.findMany({
      where,
      include: {
        parent: true,
        assignedCro: { select: { id: true, name: true, email: true } },
        onboardingProcess: true,
      },
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.student.count({ where }),
  ]);

  const enriched = students.map((s) => ({
    ...s,
    stuckMinutes:
      s.currentStage === 'ACTIVE'
        ? 0
        : Math.max(0, Math.round((now.getTime() - s.stageEnteredAt.getTime()) / 60_000)),
  }));

  res.json({ students: enriched, total, page, limit });
});

adminRouter.post('/students/trial', async (req, res) => {
  const parsed = GrantTrialSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid trial payload', details: parsed.error.flatten() });
    return;
  }

  const data = parsed.data;
  const idempotencyKey =
    data.idempotencyKey ||
    `trial:${data.parentEmail.toLowerCase()}:${data.studentName.toLowerCase()}`;

  const result = await onboardingService.triggerOnboarding({
    source: 'TRIAL',
    idempotencyKey,
    studentName: data.studentName,
    studentEmail: data.studentEmail,
    studentPhone: data.studentPhone,
    parentName: data.parentName,
    parentEmail: data.parentEmail,
    parentPhone: data.parentPhone,
    amountInr: 0,
    croId: data.croId,
    actorId: req.auth!.userId,
  });

  res.status(result.duplicate ? 200 : 201).json({
    ok: true,
    duplicate: result.duplicate,
    student: result.student,
    onboardingUrl: result.onboardingUrl ?? null,
  });
});

adminRouter.get('/students/:id', async (req, res) => {
  const student = await prisma.student.findUnique({
    where: { id: req.params.id },
    include: {
      parent: true,
      assignedCro: { select: { id: true, name: true, email: true } },
      onboardingProcess: true,
      payments: true,
      notifications: {
        orderBy: { createdAt: 'desc' },
        include: { attempts: { orderBy: { attemptNumber: 'asc' } } },
      },
      workflowJobs: { orderBy: { scheduledFor: 'desc' } },
      activityEvents: { orderBy: { createdAt: 'desc' } },
      answers: true,
      studyLogs: { orderBy: { logDate: 'desc' } },
    },
  });

  if (!student) {
    res.status(404).json({ error: 'Student not found' });
    return;
  }

  res.json({ student });
});

adminRouter.patch('/students/:id/assign-cro', async (req, res) => {
  const parsed = z.object({ croId: z.string().min(1) }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'croId is required' });
    return;
  }

  const student = await prisma.student.update({
    where: { id: req.params.id },
    data: { assignedCroId: parsed.data.croId },
    include: { assignedCro: { select: { id: true, name: true, email: true } } },
  });

  await prisma.activityEvent.create({
    data: {
      studentId: student.id,
      actorId: req.auth!.userId,
      actorRole: req.auth!.role,
      eventType: 'CRO_ASSIGNED',
      title: 'CRO assigned',
      description: `Assigned to ${student.assignedCro?.name ?? parsed.data.croId}`,
    },
  });

  res.json({ ok: true, student });
});

adminRouter.post('/students/:id/pause', async (req, res) => {
  const now = await clockService.getNow();
  const student = await prisma.student.update({
    where: { id: req.params.id },
    data: { automationPaused: true },
  });

  await prisma.onboardingProcess.updateMany({
    where: { studentId: student.id },
    data: { isPaused: true, pausedAt: now },
  });

  await prisma.activityEvent.create({
    data: {
      studentId: student.id,
      actorId: req.auth!.userId,
      actorRole: req.auth!.role,
      eventType: 'AUTOMATION_PAUSED',
      title: 'Automation paused',
      description: 'Admin paused automated reminders and nudges for this student.',
      createdAt: now,
    },
  });

  res.json({ ok: true, automationPaused: true });
});

adminRouter.post('/students/:id/resume', async (req, res) => {
  const now = await clockService.getNow();
  const student = await prisma.student.update({
    where: { id: req.params.id },
    data: { automationPaused: false },
    include: { onboardingProcess: true },
  });

  await prisma.onboardingProcess.updateMany({
    where: { studentId: student.id },
    data: { isPaused: false, pausedAt: null },
  });

  await prisma.activityEvent.create({
    data: {
      studentId: student.id,
      actorId: req.auth!.userId,
      actorRole: req.auth!.role,
      eventType: 'AUTOMATION_RESUMED',
      title: 'Automation resumed',
      description: 'Admin resumed automated workflow.',
      createdAt: now,
    },
  });

  // Schedule next eligible reminder if still waiting and no active job exists
  if (student.currentStage === 'PARENT_LINK_SENT' || student.currentStage === 'APP_LINK_SENT') {
    const activeJob = await prisma.workflowJob.findFirst({
      where: { studentId: student.id, status: { in: ['SCHEDULED', 'DEFERRED'] } },
    });
    if (!activeJob) {
      const nextCycle = (student.onboardingProcess?.reminderCount ?? 0) + 1;
      const priorJobsCount = await prisma.workflowJob.count({
        where: { studentId: student.id, jobType: 'STAGE_REMINDER' },
      });
      await schedulerService.scheduleNextReminder(
        student.id,
        student.currentStage,
        nextCycle,
        priorJobsCount,
      );
    }
  }

  res.json({ ok: true, automationPaused: false });
});

adminRouter.post('/students/:id/resend', async (req, res) => {
  const student = await prisma.student.findUnique({
    where: { id: req.params.id },
    include: { parent: true },
  });
  if (!student || !student.parent) {
    res.status(404).json({ error: 'Student or parent not found' });
    return;
  }

  const now = await clockService.getNow();
  let generatedUrl: string | null = null;

  if (student.currentStage === 'PARENT_LINK_SENT' || student.currentStage === 'TRIGGERED') {
    // Invalidate old tokens and issue a fresh one
    await prisma.onboardingToken.updateMany({
      where: { studentId: student.id, invalidatedAt: null },
      data: { invalidatedAt: now },
    });
    const rawToken = crypto.randomBytes(24).toString('hex');
    await prisma.onboardingToken.create({
      data: {
        studentId: student.id,
        tokenHash: hashOnboardingToken(rawToken),
        expiresAt: new Date(now.getTime() + 48 * 60 * 60 * 1000),
        createdAt: now,
      },
    });
    generatedUrl = `${env.APP_BASE_URL}/onboarding/${rawToken}`;

    await notificationService.dispatch({
      studentId: student.id,
      recipientType: 'PARENT',
      recipientAddress: student.parent.phone,
      channel: 'WHATSAPP',
      templateKey: 'MANUAL_RESEND_PARENT_LINK',
      content: `[Manual Resend] Complete ${student.name}'s Alcovia onboarding form: ${generatedUrl}`,
      relatedStage: student.currentStage,
      scheduledAt: now,
    });
  } else if (student.currentStage === 'APP_LINK_SENT') {
    const config = await schedulerService.getConfig();
    await notificationService.dispatch({
      studentId: student.id,
      recipientType: 'PARENT',
      recipientAddress: student.parent.phone,
      channel: 'WHATSAPP',
      templateKey: 'MANUAL_RESEND_APK',
      content: `[Manual Resend] Download the Alcovia app for ${student.name}: ${config.apkDownloadUrl}`,
      relatedStage: student.currentStage,
      scheduledAt: now,
    });
  }

  await prisma.activityEvent.create({
    data: {
      studentId: student.id,
      actorId: req.auth!.userId,
      actorRole: req.auth!.role,
      eventType: 'MANUAL_STEP_RESENT',
      title: 'Step manually resent',
      description: `Admin manually resent ${student.currentStage} notification.`,
      createdAt: now,
    },
  });

  res.json({ ok: true, onboardingUrl: generatedUrl });
});

adminRouter.get('/notifications', async (req, res) => {
  const status = req.query.status as string | undefined;
  const channel = req.query.channel as string | undefined;
  const studentId = req.query.studentId as string | undefined;

  const notifications = await prisma.notification.findMany({
    where: {
      ...(status ? { status: status as never } : {}),
      ...(channel ? { channel: channel as never } : {}),
      ...(studentId ? { studentId } : {}),
    },
    include: {
      student: { select: { id: true, name: true, currentStage: true } },
      attempts: { orderBy: { attemptNumber: 'asc' } },
    },
    orderBy: { createdAt: 'desc' },
    take: 150,
  });

  res.json({ notifications });
});

adminRouter.post('/notifications/:id/retry', async (req, res) => {
  const result = await notificationService.attemptDelivery(req.params.id);
  res.json({ ok: true, ...result });
});

adminRouter.post('/notifications/:id/resolve', async (req, res) => {
  const now = await clockService.getNow();
  const updated = await prisma.notification.update({
    where: { id: req.params.id },
    data: { isNeedsAttention: false, resolvedAt: now },
  });
  res.json({ ok: true, notification: updated });
});

adminRouter.get('/needs-attention', async (_req, res) => {
  const now = await clockService.getNow();
  const [failedNotifications, expiredTokens, escalatedProcesses] = await Promise.all([
    prisma.notification.findMany({
      where: { isNeedsAttention: true, resolvedAt: null },
      include: { student: { select: { id: true, name: true, currentStage: true } } },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.onboardingToken.findMany({
      where: { usedAt: null, invalidatedAt: null, expiresAt: { lt: now } },
      include: { student: { select: { id: true, name: true, currentStage: true } } },
    }),
    prisma.onboardingProcess.findMany({
      where: { escalatedAt: { not: null }, stage: { not: 'ACTIVE' } },
      include: {
        student: {
          select: {
            id: true,
            name: true,
            currentStage: true,
            assignedCro: { select: { name: true, email: true } },
          },
        },
      },
    }),
  ]);

  res.json({ failedNotifications, expiredTokens, escalatedProcesses });
});

adminRouter.get('/config', async (_req, res) => {
  const config = await schedulerService.getConfig();
  const auditLogs = await prisma.auditLog.findMany({
    orderBy: { createdAt: 'desc' },
    take: 20,
  });
  res.json({ config, auditLogs });
});

adminRouter.put('/config', async (req, res) => {
  const parsed = ReminderConfigUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid configuration', details: parsed.error.flatten() });
    return;
  }

  const before = await schedulerService.getConfig();
  const updated = await prisma.reminderConfig.update({
    where: { key: 'DEFAULT' },
    data: parsed.data,
  });

  await prisma.auditLog.create({
    data: {
      actorId: req.auth!.userId,
      actorEmail: req.auth!.email,
      action: 'UPDATE_REMINDER_CONFIG',
      entityType: 'ReminderConfig',
      entityId: updated.id,
      beforeJson: before,
      afterJson: updated,
    },
  });

  res.json({ ok: true, config: updated });
});

adminRouter.get('/questions', async (_req, res) => {
  const questions = await questionService.listQuestions(true);
  res.json({ questions });
});

adminRouter.post('/questions', async (req, res) => {
  const schema = z.object({
    key: z.string().min(2),
    prompt: z.string().min(3),
    helpText: z.string().optional(),
    type: z.enum(['SINGLE_CHOICE', 'MULTI_CHOICE', 'TEXT', 'BOOLEAN']),
    orderIndex: z.number().int().min(0),
    isEnabled: z.boolean().optional(),
    options: z
      .array(z.object({ label: z.string(), value: z.string(), orderIndex: z.number().int() }))
      .optional(),
    branchingRules: z
      .array(
        z.object({
          dependsOnQuestionKey: z.string(),
          operator: z.enum(['EQUALS', 'NOT_EQUALS', 'IN']),
          expectedValue: z.string(),
        }),
      )
      .optional(),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid question payload', details: parsed.error.flatten() });
    return;
  }

  const question = await questionService.createQuestion(parsed.data);
  res.status(201).json({ ok: true, question });
});

adminRouter.put('/questions/:id', async (req, res) => {
  const question = await questionService.updateQuestion(req.params.id, req.body);
  res.json({ ok: true, question });
});

adminRouter.delete('/questions/:id', async (req, res) => {
  await prisma.question.delete({ where: { id: req.params.id } });
  res.json({ ok: true });
});

adminRouter.get('/clock', async (_req, res) => {
  const clock = await clockService.getState();
  res.json({ clock });
});

adminRouter.post('/clock/advance', async (req, res) => {
  const parsed = z.object({ minutes: z.number().int().min(1).max(10080) }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'minutes must be between 1 and 10080' });
    return;
  }

  const clock = await clockService.advanceByMinutes(parsed.data.minutes);
  const processedJobs = await schedulerService.processDueJobs();
  res.json({ ok: true, clock, processedJobs });
});

adminRouter.post('/clock/jump-ist', async (req, res) => {
  const parsed = z
    .object({
      hour: z.number().int().min(0).max(23),
      forceNextDay: z.boolean().optional(),
    })
    .safeParse(req.body);

  if (!parsed.success) {
    res.status(400).json({ error: 'hour must be 0..23' });
    return;
  }

  const clock = await clockService.advanceToIstHour(parsed.data.hour, parsed.data.forceNextDay ?? false);
  const processedJobs = await schedulerService.processDueJobs();
  res.json({ ok: true, clock, processedJobs });
});

adminRouter.post('/clock/reset', async (_req, res) => {
  const clock = await clockService.reset();
  res.json({ ok: true, clock });
});

adminRouter.post('/engagement/check', async (req, res) => {
  const studentId = (req.body as { studentId?: string } | undefined)?.studentId;
  const result = await engagementService.runStudyLogCheck(studentId);
  res.json({ ok: true, ...result });
});
