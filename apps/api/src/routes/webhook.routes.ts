import crypto from 'node:crypto';
import { PaymentWebhookSchema } from '@alcovia/shared';
import { Router } from 'express';
import { env } from '../config/env.js';
import { prisma } from '../lib/prisma.js';
import { onboardingService } from '../services/onboarding.service.js';

export const webhookRouter = Router();

webhookRouter.post('/payment', async (req, res) => {
  // Optional Razorpay HMAC signature verification when header is provided
  const signature = req.headers['x-razorpay-signature'] as string | undefined;
  if (signature) {
    const expected = crypto
      .createHmac('sha256', env.RAZORPAY_WEBHOOK_SECRET)
      .update(JSON.stringify(req.body))
      .digest('hex');
    if (signature !== expected) {
      res.status(401).json({ error: 'Invalid webhook signature' });
      return;
    }
  }

  const parsed = PaymentWebhookSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid webhook payload', details: parsed.error.flatten() });
    return;
  }

  const payload = parsed.data;

  // Record WebhookEvent idempotently
  const existingEvent = await prisma.webhookEvent.findUnique({
    where: { eventId: payload.eventId },
  });

  if (existingEvent && existingEvent.status === 'PROCESSED') {
    res.status(200).json({
      ok: true,
      duplicate: true,
      message: 'Webhook event already processed',
    });
    return;
  }

  if (!existingEvent) {
    await prisma.webhookEvent.create({
      data: {
        eventId: payload.eventId,
        provider: 'RAZORPAY',
        eventType: payload.eventType,
        payloadJson: payload,
        status: 'RECEIVED',
      },
    });
  }

  try {
    const result = await onboardingService.triggerOnboarding({
      source: 'RAZORPAY',
      idempotencyKey: `webhook:${payload.eventId}`,
      externalPaymentId: payload.eventId,
      studentName: payload.studentName,
      studentEmail: payload.studentEmail,
      studentPhone: payload.studentPhone,
      parentName: payload.parentName,
      parentEmail: payload.parentEmail,
      parentPhone: payload.parentPhone,
      amountInr: payload.amountInr,
    });

    await prisma.webhookEvent.update({
      where: { eventId: payload.eventId },
      data: {
        status: 'PROCESSED',
        processedAt: new Date(),
      },
    });

    res.status(result.duplicate ? 200 : 201).json({
      ok: true,
      duplicate: result.duplicate,
      studentId: result.student.id,
      onboardingUrl: result.onboardingUrl ?? null,
    });
  } catch (err) {
    await prisma.webhookEvent.update({
      where: { eventId: payload.eventId },
      data: {
        status: 'FAILED',
        errorMessage: err instanceof Error ? err.message : 'Unknown error',
      },
    });
    res.status(500).json({ error: 'Failed to process payment webhook' });
  }
});
