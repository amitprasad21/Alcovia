import { z } from 'zod';

export const RoleEnum = z.enum(['ADMIN', 'CRO', 'STUDENT', 'PARENT']);
export type Role = z.infer<typeof RoleEnum>;

export const OnboardingStageEnum = z.enum([
  'TRIGGERED',
  'PARENT_LINK_SENT',
  'PARENT_FORM_COMPLETED',
  'APP_LINK_SENT',
  'FIRST_LOGIN_COMPLETED',
  'ADAPTIVE_ONBOARDING_COMPLETED',
  'ACTIVE',
]);
export type OnboardingStage = z.infer<typeof OnboardingStageEnum>;

export const NotificationChannelEnum = z.enum(['SMS', 'WHATSAPP', 'EMAIL', 'IN_APP']);
export type NotificationChannel = z.infer<typeof NotificationChannelEnum>;

export const NotificationStatusEnum = z.enum([
  'PENDING',
  'PROCESSING',
  'SENT',
  'FAILED',
  'CANCELLED',
]);
export type NotificationStatus = z.infer<typeof NotificationStatusEnum>;

export const PaymentWebhookSchema = z.object({
  eventId: z.string().min(3),
  eventType: z.string().default('payment.captured'),
  studentName: z.string().min(2),
  studentEmail: z.string().email().optional(),
  studentPhone: z.string().min(8).optional(),
  parentName: z.string().min(2),
  parentEmail: z.string().email(),
  parentPhone: z.string().min(8),
  amountInr: z.number().positive(),
  currency: z.string().default('INR'),
});

export const GrantTrialSchema = z.object({
  studentName: z.string().min(2),
  studentEmail: z.string().email().optional(),
  studentPhone: z.string().min(8).optional(),
  parentName: z.string().min(2),
  parentEmail: z.string().email(),
  parentPhone: z.string().min(8),
  croId: z.string().optional(),
  idempotencyKey: z.string().min(3).optional(),
});

export const ParentOnboardingSubmitSchema = z.object({
  parentName: z.string().min(2, 'Parent name is required'),
  parentPhone: z.string().min(8, 'Valid parent phone is required'),
  parentEmail: z.string().email('Valid parent email is required'),
  studentName: z.string().min(2, 'Student name is required'),
  studentPhone: z.string().min(8).optional().or(z.literal('')),
  studentGrade: z.string().min(1, 'Grade / class is required'),
  schoolName: z.string().min(2, 'School name is required'),
  city: z.string().min(2, 'City is required'),
  preferredStudyTime: z.string().optional(),
});

export const ReminderConfigUpdateSchema = z.object({
  reminderIntervalMinutes: z.number().int().min(15).max(1440),
  quietStartHour: z.number().int().min(0).max(23),
  quietEndHour: z.number().int().min(0).max(23),
  maxReminders: z.number().int().min(1).max(20),
  escalationPolicy: z.enum(['NOTIFY_CRO', 'PAUSE_AND_FLAG', 'NOTIFY_ADMIN_AND_CRO']),
  apkDownloadUrl: z.string().url(),
});

export const QuestionConditionSchema = z.object({
  dependsOnQuestionKey: z.string(),
  operator: z.enum(['EQUALS', 'NOT_EQUALS', 'IN']),
  value: z.union([z.string(), z.array(z.string())]),
});
