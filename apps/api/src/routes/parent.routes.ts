import { ParentOnboardingSubmitSchema } from '@alcovia/shared';
import { Router } from 'express';
import { onboardingService } from '../services/onboarding.service.js';

export const parentRouter = Router();

parentRouter.get('/onboarding/:token', async (req, res) => {
  const result = await onboardingService.validateParentToken(req.params.token);
  if (!result.valid) {
    res.status(result.reason === 'TOKEN_EXPIRED' ? 410 : 404).json({
      valid: false,
      reason: result.reason,
    });
    return;
  }
  res.json(result);
});

parentRouter.post('/onboarding/:token', async (req, res) => {
  const parsed = ParentOnboardingSubmitSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
    return;
  }

  try {
    const student = await onboardingService.submitParentForm(req.params.token, parsed.data);
    res.json({
      ok: true,
      studentId: student.id,
      currentStage: student.currentStage,
      message: 'Parent onboarding completed. App download link has been sent!',
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'UNKNOWN';
    if (msg === 'INVALID_TOKEN' || msg === 'TOKEN_ALREADY_USED' || msg === 'TOKEN_EXPIRED') {
      res.status(msg === 'TOKEN_EXPIRED' ? 410 : 400).json({ error: msg });
      return;
    }
    res.status(500).json({ error: 'Failed to submit parent onboarding form' });
  }
});
