import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { prisma } from '../lib/prisma.js';
import { clockService } from '../services/clock.service.js';
import { schedulerService } from '../services/scheduler.service.js';

const app = createApp();

let adminCookie = '';

describe('Alcovia Zero-Touch Onboarding Engine — 16 Core Scenarios', () => {
  beforeAll(async () => {
    await clockService.reset();
    // Ensure default config is standard (240m, 20..8 IST, max 3)
    await prisma.reminderConfig.upsert({
      where: { key: 'DEFAULT' },
      update: {
        reminderIntervalMinutes: 240,
        quietStartHour: 20,
        quietEndHour: 8,
        maxReminders: 3,
        escalationPolicy: 'NOTIFY_CRO',
      },
      create: {
        key: 'DEFAULT',
        reminderIntervalMinutes: 240,
        quietStartHour: 20,
        quietEndHour: 8,
        maxReminders: 3,
        escalationPolicy: 'NOTIFY_CRO',
      },
    });

    const loginRes = await request(app)
      .post('/api/auth/login')
      .send({ email: 'admin@alcovia.local', password: 'admin123' });
    expect(loginRes.status).toBe(200);
    adminCookie = loginRes.headers['set-cookie'][0];
  });

  afterAll(async () => {
    await clockService.reset();
    await schedulerService.stopWorker();
    await prisma.$disconnect();
  });

  it('TEST 1: Admin creates a trial student -> exactly 1 onboarding process created', async () => {
    const key = `trial-test-${Date.now()}`;
    const res1 = await request(app)
      .post('/api/admin/students/trial')
      .set('Cookie', adminCookie)
      .send({
        studentName: 'Test Trial Student',
        parentName: 'Test Trial Parent',
        parentEmail: `trial.parent.${Date.now()}@example.com`,
        parentPhone: '+919876543210',
        idempotencyKey: key,
      });

    expect(res1.status).toBe(201);
    expect(res1.body.duplicate).toBe(false);
    const studentId = res1.body.student.id;

    // Double click with same idempotencyKey
    const res2 = await request(app)
      .post('/api/admin/students/trial')
      .set('Cookie', adminCookie)
      .send({
        studentName: 'Test Trial Student',
        parentName: 'Test Trial Parent',
        parentEmail: `trial.parent.${Date.now()}@example.com`,
        parentPhone: '+919876543210',
        idempotencyKey: key,
      });

    expect(res2.status).toBe(200);
    expect(res2.body.duplicate).toBe(true);

    const processCount = await prisma.onboardingProcess.count({ where: { studentId } });
    expect(processCount).toBe(1);
  });

  it('TEST 2 & TEST 3: Payment webhook triggers onboarding once even if delivered 3 times', async () => {
    const eventId = `evt_rzp_${Date.now()}`;
    const payload = {
      eventId,
      eventType: 'payment.captured',
      studentName: 'Riya Kapoor',
      studentEmail: `riya.${Date.now()}@student.alcovia.local`,
      studentPhone: '+919811112222',
      parentName: 'Sunita Kapoor',
      parentEmail: `sunita.${Date.now()}@example.com`,
      parentPhone: '+919811112200',
      amountInr: 14999,
    };

    const r1 = await request(app).post('/api/webhooks/payment').send(payload);
    const r2 = await request(app).post('/api/webhooks/payment').send(payload);
    const r3 = await request(app).post('/api/webhooks/payment').send(payload);

    expect(r1.status).toBe(201);
    expect(r1.body.duplicate).toBe(false);
    expect(r2.status).toBe(200);
    expect(r2.body.duplicate).toBe(true);
    expect(r3.status).toBe(200);
    expect(r3.body.duplicate).toBe(true);

    const payments = await prisma.payment.count({ where: { externalPaymentId: eventId } });
    expect(payments).toBe(1);
  });

  it('TEST 4 & TEST 5: Parent link accesses only associated student and token invalidates after submit', async () => {
    const eventId = `evt_parent_${Date.now()}`;
    const res = await request(app).post('/api/webhooks/payment').send({
      eventId,
      studentName: 'Arjun Nair',
      studentEmail: `arjun.${Date.now()}@student.alcovia.local`,
      studentPhone: '+919822223333',
      parentName: 'Deepak Nair',
      parentEmail: `deepak.${Date.now()}@example.com`,
      parentPhone: '+919822223300',
      amountInr: 14999,
    });
    const url: string = res.body.onboardingUrl;
    const token = url.split('/').pop()!;

    const getForm = await request(app).get(`/api/parent/onboarding/${token}`);
    expect(getForm.status).toBe(200);
    expect(getForm.body.student.name).toBe('Arjun Nair');

    const submitForm = await request(app)
      .post(`/api/parent/onboarding/${token}`)
      .send({
        parentName: 'Deepak Nair',
        parentPhone: '+919822223300',
        parentEmail: `deepak.${Date.now()}@example.com`,
        studentName: 'Arjun Nair',
        studentPhone: '+919822223333',
        studentGrade: 'Class 10',
        schoolName: 'NPS Indiranagar',
        city: 'Bengaluru',
      });
    expect(submitForm.status).toBe(200);
    expect(submitForm.body.currentStage).toBe('APP_LINK_SENT');

    // Reusing token must fail
    const reuse = await request(app).get(`/api/parent/onboarding/${token}`);
    expect(reuse.status).toBe(404);
    expect(reuse.body.reason).toBe('TOKEN_ALREADY_USED');
  });

  it('TEST 6, TEST 7 & TEST 8: Reminders appear in outbox, 10 PM IST defers to 8 AM IST, max reminders escalate', async () => {
    // Jump clock to 6:00 PM IST (18:00) so +4 hours = 10:00 PM IST (22:00) -> quiet hours!
    await clockService.reset();
    await clockService.advanceToIstHour(18, false);

    const eventId = `evt_quiet_${Date.now()}`;
    const res = await request(app).post('/api/webhooks/payment').send({
      eventId,
      studentName: 'Quiet Hours Student',
      parentName: 'Quiet Parent',
      parentEmail: `quiet.${Date.now()}@example.com`,
      parentPhone: '+919833334400',
      amountInr: 14999,
    });
    const studentId = res.body.studentId as string;

    // Check scheduled WorkflowJob: should be DEFERRED to 8:00 AM IST next day!
    const wf = await prisma.workflowJob.findFirst({
      where: { studentId, status: 'DEFERRED' },
    });
    expect(wf).not.toBeNull();

    // Advance 4 hours (now 10 PM IST) -> deferred reminder must NOT be sent yet!
    await request(app)
      .post('/api/admin/clock/advance')
      .set('Cookie', adminCookie)
      .send({ minutes: 240 });

    let proc = await prisma.onboardingProcess.findUnique({ where: { studentId } });
    expect(proc?.reminderCount).toBe(0);

    // Jump to 8:00 AM IST next day -> deferred reminder MUST fire now!
    await request(app)
      .post('/api/admin/clock/jump-ist')
      .set('Cookie', adminCookie)
      .send({ hour: 8, forceNextDay: false });

    proc = await prisma.onboardingProcess.findUnique({ where: { studentId } });
    expect(proc?.reminderCount).toBeGreaterThanOrEqual(1);

    // Advance enough cycles to hit maxReminders (3) and trigger escalation
    // (including jumping past 8 PM quiet hours to 8 AM next day for the escalation check)
    for (let i = 0; i < 3; i++) {
      await request(app)
        .post('/api/admin/clock/advance')
        .set('Cookie', adminCookie)
        .send({ minutes: 240 });
    }
    await request(app)
      .post('/api/admin/clock/jump-ist')
      .set('Cookie', adminCookie)
      .send({ hour: 8, forceNextDay: false });

    proc = await prisma.onboardingProcess.findUnique({ where: { studentId } });
    expect(proc?.reminderCount).toBe(3);
    expect(proc?.escalatedAt).not.toBeNull();
  });

  it('TEST 9: Notification failure records attempts, executes fallback, and flags Needs Attention', async () => {
    const res = await request(app).post('/api/webhooks/payment').send({
      eventId: `evt_fail_${Date.now()}`,
      studentName: 'Failed Phone Student',
      parentName: 'Invalid Phone Parent',
      parentEmail: `valid.fallback.${Date.now()}@example.com`,
      parentPhone: '+910000000000', // triggers simulated WhatsApp/SMS failure
      amountInr: 14999,
    });
    const studentId = res.body.studentId as string;

    const failed = await prisma.notification.findFirst({
      where: { studentId, status: 'FAILED', isNeedsAttention: true, fallbackFromId: null },
      include: { attempts: true },
    });
    expect(failed).not.toBeNull();
    expect(failed!.attempts.length).toBe(3);

    const fallback = await prisma.notification.findFirst({
      where: { studentId, fallbackFromId: failed!.id },
    });
    expect(fallback).not.toBeNull();
  });

  it('TEST 10: Restart recovery re-enqueues pending jobs without duplicating', async () => {
    schedulerService.startWorker();
    const count1 = await schedulerService.recoverPendingJobs();
    const count2 = await schedulerService.recoverPendingJobs();
    expect(count1).toBe(count2);
  });

  it('TEST 11, TEST 12 & TEST 13: Student first login updates stage, NO skips exam questions, admin edit works', async () => {
    const studentEmail = `login.test.${Date.now()}@student.alcovia.local`;
    const res = await request(app).post('/api/webhooks/payment').send({
      eventId: `evt_login_${Date.now()}`,
      studentName: 'First Login Student',
      studentEmail,
      parentName: 'Login Parent',
      parentEmail: `login.parent.${Date.now()}@example.com`,
      parentPhone: '+919844445500',
      amountInr: 14999,
    });
    const studentId = res.body.studentId as string;
    const token = (res.body.onboardingUrl as string).split('/').pop()!;

    // Submit parent form
    await request(app)
      .post(`/api/parent/onboarding/${token}`)
      .send({
        parentName: 'Login Parent',
        parentPhone: '+919844445500',
        parentEmail: `login.parent.${Date.now()}@example.com`,
        studentName: 'First Login Student',
        studentGrade: 'Class 9',
        schoolName: 'Modern School',
        city: 'Delhi',
      });

    // Student logs in for the first time
    const sLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: studentEmail, password: 'student123' });
    expect(sLogin.status).toBe(200);
    const studentCookie = sLogin.headers['set-cookie'][0];

    const me = await request(app).get('/api/student/me').set('Cookie', studentCookie);
    expect(me.status).toBe(200);
    expect(me.body.student.currentStage).toBe('FIRST_LOGIN_COMPLETED');

    // Answer NO to competitive exams -> target_exam must NOT appear
    const ansRes = await request(app)
      .post('/api/student/onboarding/answers')
      .set('Cookie', studentCookie)
      .send({
        answers: {
          primary_goal: 'HABITS',
          preparing_competitive_exams: 'NO',
        },
      });
    expect(ansRes.status).toBe(200);
    const keys = ansRes.body.flow.questions.map((q: { key: string }) => q.key);
    expect(keys).not.toContain('target_exam');

    // Admin edits a question without redeploy
    const qList = await request(app).get('/api/admin/questions').set('Cookie', adminCookie);
    const goalQ = qList.body.questions.find((q: { key: string }) => q.key === 'primary_goal');
    const updatedPrompt = 'Updated Goal Prompt (Live Edit)';
    await request(app)
      .put(`/api/admin/questions/${goalQ.id}`)
      .set('Cookie', adminCookie)
      .send({ prompt: updatedPrompt });

    const meAfterEdit = await request(app).get('/api/student/me').set('Cookie', studentCookie);
    const editedQ = meAfterEdit.body.flow.questions.find((q: { key: string }) => q.key === 'primary_goal');
    expect(editedQ.prompt).toBe(updatedPrompt);
  });

  it('TEST 14 & TEST 15: Pause automation holds reminders; Resume continues without duplicates', async () => {
    await clockService.reset();
    await clockService.advanceToIstHour(10, false); // 10 AM IST (daytime)

    const res = await request(app).post('/api/webhooks/payment').send({
      eventId: `evt_pause_${Date.now()}`,
      studentName: 'Pause Resume Student',
      parentName: 'Pause Parent',
      parentEmail: `pause.${Date.now()}@example.com`,
      parentPhone: '+919855556600',
      amountInr: 14999,
    });
    const studentId = res.body.studentId as string;

    await request(app)
      .post(`/api/admin/students/${studentId}/pause`)
      .set('Cookie', adminCookie);

    await request(app)
      .post('/api/admin/clock/advance')
      .set('Cookie', adminCookie)
      .send({ minutes: 240 });

    let proc = await prisma.onboardingProcess.findUnique({ where: { studentId } });
    expect(proc?.reminderCount).toBe(0);

    await request(app)
      .post(`/api/admin/students/${studentId}/resume`)
      .set('Cookie', adminCookie);

    await request(app)
      .post('/api/admin/clock/advance')
      .set('Cookie', adminCookie)
      .send({ minutes: 240 });

    proc = await prisma.onboardingProcess.findUnique({ where: { studentId } });
    expect(proc?.reminderCount).toBe(1);
  });

  it('TEST 16: Missing daily study log triggers engagement nudge and escalation', async () => {
    await clockService.reset();
    await clockService.advanceToIstHour(11, false); // 11 AM IST

    const activeStudent = await prisma.student.findFirst({ where: { currentStage: 'ACTIVE' } });
    expect(activeStudent).not.toBeNull();

    const checkRes = await request(app)
      .post('/api/admin/engagement/check')
      .set('Cookie', adminCookie)
      .send({ studentId: activeStudent!.id });

    expect(checkRes.status).toBe(200);
    expect(checkRes.body.nudgedCount).toBe(1);
  });
});
