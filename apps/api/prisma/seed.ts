import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PrismaClient } from '@prisma/client';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });
dotenv.config();

const prisma = new PrismaClient();

function hashToken(raw: string): string {
  const pepper = process.env.ONBOARDING_TOKEN_PEPPER || 'alcovia_local_dev_token_pepper_2026';
  return crypto.createHmac('sha256', pepper).update(raw).digest('hex');
}

async function main() {
  console.log('Seeding Alcovia database...');

  const adminPass = await bcrypt.hash('admin123', 10);
  const croPass = await bcrypt.hash('cro123', 10);
  const studentPass = await bcrypt.hash('student123', 10);

  const admin = await prisma.user.upsert({
    where: { email: 'admin@alcovia.local' },
    update: {},
    create: {
      email: 'admin@alcovia.local',
      passwordHash: adminPass,
      name: 'Rohan Mehta (Admin)',
      role: 'ADMIN',
      phone: '+919810000001',
    },
  });

  const cro = await prisma.user.upsert({
    where: { email: 'cro@alcovia.local' },
    update: {},
    create: {
      email: 'cro@alcovia.local',
      passwordHash: croPass,
      name: 'Priya Nair (CRO)',
      role: 'CRO',
      phone: '+919810000002',
    },
  });

  await prisma.reminderConfig.upsert({
    where: { key: 'DEFAULT' },
    update: {},
    create: {
      key: 'DEFAULT',
      reminderIntervalMinutes: 240,
      quietStartHour: 20,
      quietEndHour: 8,
      maxReminders: 3,
      escalationPolicy: 'NOTIFY_CRO',
      apkDownloadUrl:
        process.env.APK_DOWNLOAD_URL ||
        'https://cdn.alcovia.example.com/app/alcovia-student-v1.0.0.apk',
    },
  });

  await prisma.demoClock.upsert({
    where: { key: 'DEFAULT' },
    update: {},
    create: { key: 'DEFAULT', offsetMinutes: 0 },
  });

  // Seed Adaptive Onboarding Questions
  const q1 = await prisma.question.upsert({
    where: { key: 'primary_goal' },
    update: {},
    create: {
      key: 'primary_goal',
      prompt: 'What is your primary goal with Alcovia this term?',
      helpText: 'Helps your mentor personalize your weekly roadmap.',
      type: 'SINGLE_CHOICE',
      orderIndex: 1,
      isEnabled: true,
      options: {
        create: [
          { label: 'Launch a real-world project / startup', value: 'ENTREPRENEURSHIP', orderIndex: 1 },
          { label: 'Master deep-work, study consistency & well-being', value: 'HABITS', orderIndex: 2 },
          { label: 'Explore careers via 1:1 mentors & The Syndicate', value: 'MENTORSHIP', orderIndex: 3 },
        ],
      },
    },
  });

  const q2 = await prisma.question.upsert({
    where: { key: 'preparing_competitive_exams' },
    update: {},
    create: {
      key: 'preparing_competitive_exams',
      prompt: 'Are you preparing for competitive exams (JEE, NEET, Olympiads, SAT)?',
      helpText: 'We only show exam-prep modules if you select Yes.',
      type: 'BOOLEAN',
      orderIndex: 2,
      isEnabled: true,
      options: {
        create: [
          { label: 'Yes', value: 'YES', orderIndex: 1 },
          { label: 'No', value: 'NO', orderIndex: 2 },
        ],
      },
    },
  });

  await prisma.question.upsert({
    where: { key: 'target_exam' },
    update: {},
    create: {
      key: 'target_exam',
      prompt: 'Which competitive exam are you targeting?',
      type: 'SINGLE_CHOICE',
      orderIndex: 3,
      isEnabled: true,
      options: {
        create: [
          { label: 'JEE Main / Advanced', value: 'JEE', orderIndex: 1 },
          { label: 'NEET UG', value: 'NEET', orderIndex: 2 },
          { label: 'Olympiads / NTSE', value: 'OLYMPIAD', orderIndex: 3 },
          { label: 'SAT / International', value: 'SAT', orderIndex: 4 },
        ],
      },
      branchingRules: {
        create: [
          {
            dependsOnQuestionKey: 'preparing_competitive_exams',
            operator: 'EQUALS',
            expectedValue: 'YES',
          },
        ],
      },
    },
  });

  await prisma.question.upsert({
    where: { key: 'daily_study_hours' },
    update: {},
    create: {
      key: 'daily_study_hours',
      prompt: 'How many hours per day can you commit to focused self-study?',
      type: 'SINGLE_CHOICE',
      orderIndex: 4,
      isEnabled: true,
      options: {
        create: [
          { label: '1 - 2 hours', value: '1_2_HOURS', orderIndex: 1 },
          { label: '2 - 4 hours', value: '2_4_HOURS', orderIndex: 2 },
          { label: '4+ hours', value: '4_PLUS_HOURS', orderIndex: 3 },
        ],
      },
    },
  });

  // Sample Student 1: ACTIVE (completed entire flow)
  const existingSample1 = await prisma.user.findUnique({
    where: { email: 'aarav@student.alcovia.local' },
  });
  if (!existingSample1) {
    const s1User = await prisma.user.create({
      data: {
        email: 'aarav@student.alcovia.local',
        passwordHash: studentPass,
        name: 'Aarav Sharma',
        role: 'STUDENT',
        phone: '+919820000101',
      },
    });
    const now = new Date();
    const s1 = await prisma.student.create({
      data: {
        userId: s1User.id,
        name: 'Aarav Sharma',
        email: 'aarav@student.alcovia.local',
        phone: '+919820000101',
        grade: 'Class 11',
        schoolName: 'Delhi Public School, R.K. Puram',
        city: 'New Delhi',
        preferredStudyTime: 'Evening (6 PM - 9 PM)',
        assignedCroId: cro.id,
        currentStage: 'ACTIVE',
        stageEnteredAt: new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000),
        firstLoginAt: new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000),
        isSampleData: true,
        parent: {
          create: {
            name: 'Vikram Sharma',
            email: 'vikram.sharma@example.com',
            phone: '+919820000100',
          },
        },
        payments: {
          create: {
            source: 'RAZORPAY',
            externalPaymentId: 'pay_sample_aarav_001',
            idempotencyKey: 'webhook:evt_sample_aarav_001',
            amountInr: 14999,
            status: 'CAPTURED',
          },
        },
        onboardingProcess: {
          create: {
            stage: 'ACTIVE',
            parentFormCompletedAt: new Date(now.getTime() - 3 * 24 * 60 * 60 * 1000),
            appLinkSentAt: new Date(now.getTime() - 3 * 24 * 60 * 60 * 1000),
            firstLoginAt: new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000),
            adaptiveCompletedAt: new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000),
          },
        },
        notifications: {
          create: [
            {
              recipientType: 'PARENT',
              recipientAddress: '+919820000100',
              channel: 'WHATSAPP',
              templateKey: 'PARENT_ONBOARDING_LINK',
              content: 'Welcome to Alcovia, Vikram! Complete Aarav onboarding.',
              status: 'SENT',
              attemptCount: 1,
              scheduledAt: new Date(now.getTime() - 3 * 24 * 60 * 60 * 1000),
              sentAt: new Date(now.getTime() - 3 * 24 * 60 * 60 * 1000),
              relatedStage: 'PARENT_LINK_SENT',
            },
          ],
        },
        activityEvents: {
          create: [
            {
              actorRole: 'SYSTEM',
              eventType: 'ONBOARDING_TRIGGERED',
              title: 'Sample student onboarded',
              description: 'Demo sample student in ACTIVE stage.',
            },
          ],
        },
      },
    });
    await prisma.onboardingAnswer.createMany({
      data: [
        {
          studentId: s1.id,
          questionId: q1.id,
          questionKey: 'primary_goal',
          questionVersion: 1,
          answerValue: 'SCHOOL_EXCELLENCE',
        },
        {
          studentId: s1.id,
          questionId: q2.id,
          questionVersion: 1,
          questionKey: 'preparing_competitive_exams',
          answerValue: 'NO',
        },
      ],
    });
  }

  // Sample Student 2: PARENT_LINK_SENT with a failed SMS notification (for Needs Attention)
  const existingSample2 = await prisma.user.findUnique({
    where: { email: 'diya.verma@student.alcovia.local' },
  });
  if (!existingSample2) {
    const s2User = await prisma.user.create({
      data: {
        email: 'diya.verma@student.alcovia.local',
        passwordHash: studentPass,
        name: 'Diya Verma',
        role: 'STUDENT',
      },
    });
    const now = new Date();
    await prisma.student.create({
      data: {
        userId: s2User.id,
        name: 'Diya Verma',
        email: 'diya.verma@student.alcovia.local',
        assignedCroId: cro.id,
        currentStage: 'PARENT_LINK_SENT',
        stageEnteredAt: new Date(now.getTime() - 5 * 60 * 60 * 1000),
        isSampleData: true,
        parent: {
          create: {
            name: 'Meera Verma',
            email: 'meera.verma@example.com',
            phone: '+910000000000',
          },
        },
        payments: {
          create: {
            source: 'TRIAL',
            idempotencyKey: 'trial:sample:diya',
            amountInr: 0,
            status: 'CAPTURED',
          },
        },
        onboardingProcess: {
          create: {
            stage: 'PARENT_LINK_SENT',
            reminderCount: 1,
          },
        },
        tokens: {
          create: {
            tokenHash: hashToken('sample-diya-demo-token-12345'),
            expiresAt: new Date(now.getTime() + 43 * 60 * 60 * 1000),
          },
        },
        notifications: {
          create: [
            {
              recipientType: 'PARENT',
              recipientAddress: '+910000000000',
              channel: 'WHATSAPP',
              templateKey: 'PARENT_ONBOARDING_LINK',
              content: 'Welcome to Alcovia! Complete Diya onboarding.',
              status: 'FAILED',
              attemptCount: 3,
              scheduledAt: new Date(now.getTime() - 5 * 60 * 60 * 1000),
              failureReason: 'Invalid WHATSAPP phone number (+910000000000): carrier rejected',
              relatedStage: 'PARENT_LINK_SENT',
              isNeedsAttention: true,
            },
          ],
        },
        activityEvents: {
          create: [
            {
              actorRole: 'SYSTEM',
              eventType: 'NOTIFICATION_FAILED',
              title: 'WhatsApp delivery failed',
              description: 'Invalid phone number (+910000000000) flagged for Needs Attention.',
            },
          ],
        },
      },
    });
  }

  // Sample Student 3: APP_LINK_SENT (awaiting first student login)
  const existingSample3 = await prisma.user.findUnique({
    where: { email: 'kabir.joshi@student.alcovia.local' },
  });
  if (!existingSample3) {
    const s3User = await prisma.user.create({
      data: {
        email: 'kabir.joshi@student.alcovia.local',
        passwordHash: studentPass,
        name: 'Kabir Joshi',
        role: 'STUDENT',
        phone: '+919820000303',
      },
    });
    const now = new Date();
    await prisma.student.create({
      data: {
        userId: s3User.id,
        name: 'Kabir Joshi',
        email: 'kabir.joshi@student.alcovia.local',
        phone: '+919820000303',
        grade: 'Class 10',
        schoolName: 'National Public School',
        city: 'Bengaluru',
        assignedCroId: cro.id,
        currentStage: 'APP_LINK_SENT',
        stageEnteredAt: new Date(now.getTime() - 3 * 60 * 60 * 1000),
        isSampleData: true,
        parent: {
          create: {
            name: 'Ananya Joshi',
            email: 'ananya.joshi@example.com',
            phone: '+919820000300',
          },
        },
        payments: {
          create: {
            source: 'RAZORPAY',
            externalPaymentId: 'pay_sample_kabir_003',
            idempotencyKey: 'webhook:evt_sample_kabir_003',
            amountInr: 14999,
            status: 'CAPTURED',
          },
        },
        onboardingProcess: {
          create: {
            stage: 'APP_LINK_SENT',
            parentFormCompletedAt: new Date(now.getTime() - 3 * 60 * 60 * 1000),
            appLinkSentAt: new Date(now.getTime() - 3 * 60 * 60 * 1000),
            reminderCount: 0,
          },
        },
      },
    });
  }

  console.log('Seed completed. Admin:', admin.email, '| CRO:', cro.email);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
