import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { requireAuth, requireRole } from '../middleware/auth.middleware.js';
import { clockService } from '../services/clock.service.js';
import { questionService } from '../services/question.service.js';

export const studentRouter = Router();

studentRouter.use(requireAuth, requireRole('STUDENT'));

studentRouter.get('/me', async (req, res) => {
  const studentId = req.auth!.studentId;
  if (!studentId) {
    res.status(404).json({ error: 'Student profile not found' });
    return;
  }

  const [student, flow, studyLogs] = await Promise.all([
    prisma.student.findUnique({
      where: { id: studentId },
      include: {
        parent: { select: { name: true, email: true, phone: true } },
        assignedCro: { select: { name: true, email: true } },
        onboardingProcess: true,
      },
    }),
    questionService.getStudentQuestionFlow(studentId),
    prisma.dailyStudyLog.findMany({
      where: { studentId },
      orderBy: { logDate: 'desc' },
      take: 14,
    }),
  ]);

  res.json({ student, flow, studyLogs });
});

studentRouter.post('/onboarding/answers', async (req, res) => {
  const studentId = req.auth!.studentId;
  if (!studentId) {
    res.status(404).json({ error: 'Student profile not found' });
    return;
  }

  const parsed = z.object({ answers: z.record(z.string(), z.string()) }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid answers payload' });
    return;
  }

  const flow = await questionService.submitAnswers(studentId, parsed.data.answers);
  res.json({ ok: true, flow });
});

studentRouter.post('/study-logs', async (req, res) => {
  const studentId = req.auth!.studentId;
  if (!studentId) {
    res.status(404).json({ error: 'Student profile not found' });
    return;
  }

  const parsed = z.object({
    minutesStudied: z.number().int().min(1).max(1440),
    notes: z.string().max(500).optional(),
  }).safeParse(req.body);

  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid study log' });
    return;
  }

  const now = await clockService.getNow();
  const log = await prisma.dailyStudyLog.create({
    data: {
      studentId,
      logDate: now,
      minutesStudied: parsed.data.minutesStudied,
      notes: parsed.data.notes,
      createdAt: now,
    },
  });

  await prisma.activityEvent.create({
    data: {
      studentId,
      actorId: req.auth!.userId,
      actorRole: 'STUDENT',
      eventType: 'STUDY_LOG_SUBMITTED',
      title: 'Daily study log submitted',
      description: `Logged ${parsed.data.minutesStudied} minutes of study.`,
      createdAt: now,
    },
  });

  res.status(201).json({ ok: true, log });
});
