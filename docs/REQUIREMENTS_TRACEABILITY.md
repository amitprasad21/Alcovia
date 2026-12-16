# Alcovia – Requirements Traceability Matrix

| ID | PDF Requirement | Implementation Module | Automated Test |
|----|----------------|----------------------|----------------|
| R1 | Stage 1: Payment webhook or Admin trial triggers onboarding | `apps/api/src/services/onboarding.service.ts` (`triggerOnboarding`) | Test 1, Test 2 |
| R2 | Stage 1: Idempotency — duplicate webhooks / double clicks never duplicate onboarding | `WebhookEvent` unique `eventId`, `Payment` unique `idempotencyKey`, Prisma `$transaction` | Test 3 |
| R3 | Stage 2: Unique, secure, expiring parent onboarding link (token hash stored) | `OnboardingToken` (`tokenHash`, `expiresAt`, `usedAt`), `parent.routes.ts` | Test 4, Test 5 |
| R4 | Stage 2: Send link via SMS/WhatsApp + Email & notify assigned CRO | `notification.service.ts` (`queueNotification`) | Test 4, Test 6 |
| R5 | Stage 3: Reminders every 4h (configurable), quiet hours 8 AM–8 PM IST (defer, never skip) | `packages/shared/src/time.ts`, `scheduler.service.ts`, BullMQ delayed jobs | Test 6, Test 7 |
| R6 | Stage 3: Configurable max reminders & escalation | `ReminderConfig`, `scheduler.service.ts` | Test 8 |
| R7 | Stage 4: Form submit triggers immediate notification + APK link to parent & student | `parent.routes.ts` -> `onboarding.service.ts` | Test 5 |
| R8 | Stage 4: First authenticated login marks installed/first login | `auth.routes.ts` / `student.routes.ts` (`recordFirstLogin`) | Test 11 |
| R9 | Stage 5: Adaptive rule-based question engine, editable in admin without deploy | `Question`, `QuestionOption`, `BranchingRule`, `question.service.ts` | Test 12, Test 13 |
| R10 | Stage 6: Engagement monitoring (missed study log -> nudge student, parent, escalate CRO) | `engagement.service.ts`, `DailyStudyLog`, `MentorSession` | Test 16 |
| R11 | Admin Panel: Pipeline, stuck duration, outbox, needs-attention, pause/resume, resend, config | `apps/web/src/app/admin/**`, `apps/api/src/routes/admin.routes.ts` | Test 14, Test 15, Playwright |
| R12 | Fast-forward demo clock (1h, 4h, 8 PM, 8 AM next day, reset) | `DemoClock` table + `clock.service.ts` | Test 7, Playwright |
| R13 | Nothing fails silently: retries, fallback channel, Needs Attention visibility | `Notification`, `NotificationAttempt`, `notification.service.ts` | Test 9 |
| R14 | Restart safety: BullMQ + Redis + Postgres state recovery without duplicates | `WorkflowJob` + BullMQ `jobId` deduplication | Test 10 |
| R15 | Security: Role-based access (`ADMIN`, `CRO`, `STUDENT`, `PARENT`), no cross-student access | `auth.middleware.ts`, httpOnly JWT cookies | Auth & RBAC tests |
