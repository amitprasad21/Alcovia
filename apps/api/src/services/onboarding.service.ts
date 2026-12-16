import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { PaymentSource, Prisma } from '@prisma/client';
import { env } from '../config/env.js';
import { prisma } from '../lib/prisma.js';
import { clockService } from './clock.service.js';
import { notificationService } from './notification.service.js';
import { schedulerService } from './scheduler.service.js';

export interface TriggerOnboardingInput {
  source: PaymentSource;
  idempotencyKey: string;
  externalPaymentId?: string;
  studentName: string;
  studentEmail?: string;
  studentPhone?: string;
  parentName: string;
  parentEmail: string;
  parentPhone: string;
  amountInr?: number;
  croId?: string;
  actorId?: string;
}

export function hashOnboardingToken(rawToken: string): string {
  return crypto
    .createHmac('sha256', env.ONBOARDING_TOKEN_PEPPER)
    .update(rawToken)
    .digest('hex');
}

export class OnboardingService {
  /**
   * Idempotent entry point for both Payment Webhooks and Admin-granted Trials.
   * Guarantees at-most-once onboarding creation even under concurrent retries.
   */
  async triggerOnboarding(input: TriggerOnboardingInput) {
    const now = await clockService.getNow();

    // Fast path idempotency check
    const existingPayment = await prisma.payment.findUnique({
      where: { idempotencyKey: input.idempotencyKey },
      include: { student: { include: { onboardingProcess: true, parent: true } } },
    });

    if (existingPayment) {
      return {
        duplicate: true,
        student: existingPayment.student,
        onboardingProcess: existingPayment.student.onboardingProcess,
        rawToken: null,
      };
    }

    // Pick assigned CRO (requested or default CRO)
    let croId = input.croId;
    if (!croId) {
      const defaultCro = await prisma.user.findFirst({ where: { role: 'CRO' } });
      croId = defaultCro?.id;
    }

    const rawToken = crypto.randomBytes(24).toString('hex');
    const tokenHash = hashOnboardingToken(rawToken);
    const expiresAt = new Date(now.getTime() + 48 * 60 * 60 * 1000);

    try {
      const txResult = await prisma.$transaction(async (tx) => {
        // Create student user account for demo student login if email provided
        const studentEmail =
          input.studentEmail ||
          `${input.studentName.toLowerCase().replace(/[^a-z0-9]/g, '.')}.${Date.now().toString().slice(-4)}@student.alcovia.local`;

        let studentUser = await tx.user.findUnique({ where: { email: studentEmail } });
        if (!studentUser) {
          const passwordHash = await bcrypt.hash('student123', 10);
          studentUser = await tx.user.create({
            data: {
              email: studentEmail,
              passwordHash,
              name: input.studentName,
              role: 'STUDENT',
              phone: input.studentPhone ?? null,
            },
          });
        }

        const student = await tx.student.create({
          data: {
            userId: studentUser.id,
            name: input.studentName,
            email: studentEmail,
            phone: input.studentPhone ?? null,
            assignedCroId: croId ?? null,
            currentStage: 'PARENT_LINK_SENT',
            stageEnteredAt: now,
          },
        });

        const parent = await tx.parent.create({
          data: {
            studentId: student.id,
            name: input.parentName,
            email: input.parentEmail,
            phone: input.parentPhone,
          },
        });

        await tx.payment.create({
          data: {
            studentId: student.id,
            source: input.source,
            externalPaymentId: input.externalPaymentId,
            idempotencyKey: input.idempotencyKey,
            amountInr: input.amountInr ?? 0,
            status: 'CAPTURED',
            createdAt: now,
          },
        });

        const onboardingProcess = await tx.onboardingProcess.create({
          data: {
            studentId: student.id,
            stage: 'PARENT_LINK_SENT',
            reminderCount: 0,
            createdAt: now,
          },
        });

        await tx.onboardingToken.create({
          data: {
            studentId: student.id,
            tokenHash,
            expiresAt,
            createdAt: now,
          },
        });

        await tx.activityEvent.create({
          data: {
            studentId: student.id,
            actorId: input.actorId,
            actorRole: input.source === 'TRIAL' ? 'ADMIN' : 'SYSTEM',
            eventType: 'ONBOARDING_TRIGGERED',
            title:
              input.source === 'TRIAL'
                ? 'Trial granted & onboarding started'
                : 'Payment captured & onboarding started',
            description: `Generated secure parent onboarding link (expires in 48h).`,
            createdAt: now,
          },
        });

        return { student, parent, onboardingProcess };
      });

      const onboardingUrl = `${env.APP_BASE_URL}/onboarding/${rawToken}`;

      // Stage 2: Send link via WhatsApp + Email to parent
      await notificationService.dispatch({
        studentId: txResult.student.id,
        recipientType: 'PARENT',
        recipientAddress: input.parentPhone,
        channel: 'WHATSAPP',
        templateKey: 'PARENT_ONBOARDING_LINK',
        content: `Welcome to Alcovia, ${input.parentName}! Complete ${input.studentName}'s onboarding form here: ${onboardingUrl}`,
        relatedStage: 'PARENT_LINK_SENT',
        scheduledAt: now,
      });

      await notificationService.dispatch({
        studentId: txResult.student.id,
        recipientType: 'PARENT',
        recipientAddress: input.parentEmail,
        channel: 'EMAIL',
        templateKey: 'PARENT_ONBOARDING_LINK',
        subject: `Action Required: Complete ${input.studentName}'s Alcovia Onboarding`,
        content: `Hi ${input.parentName}, please complete ${input.studentName}'s onboarding form at ${onboardingUrl}. This link expires in 48 hours.`,
        relatedStage: 'PARENT_LINK_SENT',
        scheduledAt: now,
      });

      // Notify assigned CRO
      if (croId) {
        const cro = await prisma.user.findUnique({ where: { id: croId } });
        if (cro) {
          await notificationService.dispatch({
            studentId: txResult.student.id,
            recipientType: 'CRO',
            recipientAddress: cro.email,
            channel: 'IN_APP',
            templateKey: 'CRO_NEW_STUDENT',
            subject: `New student assigned: ${input.studentName}`,
            content: `${input.studentName} entered onboarding via ${input.source}. Parent link sent to ${input.parentName}.`,
            relatedStage: 'PARENT_LINK_SENT',
            scheduledAt: now,
          });
        }
      }

      // Schedule Stage 3 follow-up reminder #1
      await schedulerService.scheduleNextReminder(txResult.student.id, 'PARENT_LINK_SENT', 1);

      return {
        duplicate: false,
        student: txResult.student,
        onboardingProcess: txResult.onboardingProcess,
        rawToken,
        onboardingUrl,
      };
    } catch (err) {
      // Handle concurrent race on unique idempotencyKey
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        const existing = await prisma.payment.findUnique({
          where: { idempotencyKey: input.idempotencyKey },
          include: { student: { include: { onboardingProcess: true } } },
        });
        if (existing) {
          return {
            duplicate: true,
            student: existing.student,
            onboardingProcess: existing.student.onboardingProcess,
            rawToken: null,
          };
        }
      }
      throw err;
    }
  }

  /**
   * Validate a raw parent onboarding token without exposing other students' data.
   */
  async validateParentToken(rawToken: string) {
    const tokenHash = hashOnboardingToken(rawToken);
    const record = await prisma.onboardingToken.findUnique({
      where: { tokenHash },
      include: {
        student: {
          include: { parent: true },
        },
      },
    });

    if (!record) {
      return { valid: false as const, reason: 'INVALID_TOKEN' };
    }
    if (record.usedAt || record.invalidatedAt) {
      return { valid: false as const, reason: 'TOKEN_ALREADY_USED' };
    }
    const now = await clockService.getNow();
    if (record.expiresAt < now) {
      return { valid: false as const, reason: 'TOKEN_EXPIRED' };
    }

    return {
      valid: true as const,
      student: {
        id: record.student.id,
        name: record.student.name,
        phone: record.student.phone ?? '',
        grade: record.student.grade ?? '',
        schoolName: record.student.schoolName ?? '',
        city: record.student.city ?? '',
        preferredStudyTime: record.student.preferredStudyTime ?? '',
      },
      parent: {
        name: record.student.parent?.name ?? '',
        email: record.student.parent?.email ?? '',
        phone: record.student.parent?.phone ?? '',
      },
    };
  }

  /**
   * Stage 4: Parent submits form -> invalidate token, send APK link, schedule login reminders.
   */
  async submitParentForm(
    rawToken: string,
    data: {
      parentName: string;
      parentPhone: string;
      parentEmail: string;
      studentName: string;
      studentPhone?: string;
      studentGrade: string;
      schoolName: string;
      city: string;
      preferredStudyTime?: string;
    },
  ) {
    const tokenHash = hashOnboardingToken(rawToken);
    const now = await clockService.getNow();

    const record = await prisma.onboardingToken.findUnique({
      where: { tokenHash },
      include: { student: { include: { parent: true } } },
    });

    if (!record) {
      throw new Error('INVALID_TOKEN');
    }
    if (record.usedAt || record.invalidatedAt) {
      throw new Error('TOKEN_ALREADY_USED');
    }
    if (record.expiresAt < now) {
      throw new Error('TOKEN_EXPIRED');
    }

    const updatedStudent = await prisma.$transaction(async (tx) => {
      // Atomic single-use token claim
      const claimed = await tx.onboardingToken.updateMany({
        where: { id: record.id, usedAt: null, invalidatedAt: null },
        data: { usedAt: now, invalidatedAt: now },
      });
      if (claimed.count === 0) {
        throw new Error('TOKEN_ALREADY_USED');
      }

      const student = await tx.student.update({
        where: { id: record.studentId },
        data: {
          name: data.studentName,
          phone: data.studentPhone || null,
          grade: data.studentGrade,
          schoolName: data.schoolName,
          city: data.city,
          preferredStudyTime: data.preferredStudyTime || null,
          currentStage: 'APP_LINK_SENT',
          stageEnteredAt: now,
        },
        include: { parent: true, assignedCro: true },
      });

      await tx.parent.update({
        where: { studentId: record.studentId },
        data: {
          name: data.parentName,
          phone: data.parentPhone,
          email: data.parentEmail,
        },
      });

      await tx.onboardingProcess.update({
        where: { studentId: record.studentId },
        data: {
          stage: 'APP_LINK_SENT',
          parentFormCompletedAt: now,
          appLinkSentAt: now,
          reminderCount: 0,
        },
      });

      await tx.activityEvent.create({
        data: {
          studentId: record.studentId,
          actorRole: 'PARENT',
          eventType: 'PARENT_FORM_COMPLETED',
          title: 'Parent onboarding form submitted',
          description: `Form completed by ${data.parentName}. Token invalidated and APK link dispatched.`,
          createdAt: now,
        },
      });

      return student;
    });

    // Cancel Stage 3 reminders
    await schedulerService.cancelPendingJobsForStudent(updatedStudent.id);

    const config = await schedulerService.getConfig();
    const apkUrl = config.apkDownloadUrl;

    // Send APK download link to parent
    await notificationService.dispatch({
      studentId: updatedStudent.id,
      recipientType: 'PARENT',
      recipientAddress: data.parentPhone,
      channel: 'WHATSAPP',
      templateKey: 'APK_DOWNLOAD_PARENT',
      content: `Thank you ${data.parentName}! Download the Alcovia Student App for ${data.studentName} here: ${apkUrl}`,
      relatedStage: 'APP_LINK_SENT',
      scheduledAt: now,
    });

    // Send APK download link to student if phone provided
    if (data.studentPhone && data.studentPhone.trim().length > 0) {
      await notificationService.dispatch({
        studentId: updatedStudent.id,
        recipientType: 'STUDENT',
        recipientAddress: data.studentPhone,
        channel: 'SMS',
        templateKey: 'APK_DOWNLOAD_STUDENT',
        content: `Hi ${data.studentName}! Install the Alcovia app (${apkUrl}) and log in with your student credentials to begin.`,
        relatedStage: 'APP_LINK_SENT',
        scheduledAt: now,
      });
    }

    // Schedule Stage 4 reminder (waiting for first login)
    await schedulerService.scheduleNextReminder(updatedStudent.id, 'APP_LINK_SENT', 1);

    return updatedStudent;
  }

  /**
   * Stage 4 completion: Explicit first authenticated login signal.
   */
  async recordFirstLogin(studentId: string) {
    const student = await prisma.student.findUnique({
      where: { id: studentId },
      include: { onboardingProcess: true },
    });
    if (!student) throw new Error('STUDENT_NOT_FOUND');

    if (student.firstLoginAt) {
      return { alreadyLoggedIn: true, student };
    }

    const now = await clockService.getNow();
    const updated = await prisma.$transaction(async (tx) => {
      const s = await tx.student.update({
        where: { id: studentId },
        data: {
          firstLoginAt: now,
          currentStage: 'FIRST_LOGIN_COMPLETED',
          stageEnteredAt: now,
        },
      });

      await tx.onboardingProcess.update({
        where: { studentId },
        data: {
          stage: 'FIRST_LOGIN_COMPLETED',
          firstLoginAt: now,
          reminderCount: 0,
          nextReminderAt: null,
        },
      });

      await tx.activityEvent.create({
        data: {
          studentId,
          actorId: student.userId,
          actorRole: 'STUDENT',
          eventType: 'FIRST_LOGIN_COMPLETED',
          title: 'Student logged in for the first time',
          description: `App installation & first login verified via authenticated session.`,
          createdAt: now,
        },
      });

      return s;
    });

    await schedulerService.cancelPendingJobsForStudent(studentId);
    return { alreadyLoggedIn: false, student: updated };
  }
}

export const onboardingService = new OnboardingService();
