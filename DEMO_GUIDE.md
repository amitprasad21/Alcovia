# Alcovia Demo & Loom Walkthrough Guide (10–15 Minutes)

## Part A — Live Product Demo
1. **Admin Login & Dashboard Overview:** Sign in at `/login` as `admin@alcovia.local`. Show real-time pipeline counts, stuck durations, and sample data indicators.
2. **Stage 1–3 Trigger & Quiet-Hours Deferral:**
   - Click **Jump 8 PM IST** or **+4h** so the next reminder falls after 8:00 PM IST.
   - Click **Simulate Payment** (or **Grant Trial**) to create a new student.
   - Open the student's detail page and **Notification Outbox** to show the parent link sent immediately and the first 4-hour reminder **DEFERRED** to 8:00 AM IST next day.
   - Click **Jump 8 AM Next Day** to prove the deferred reminder fires at 8:00 AM IST without being skipped or duplicated.
3. **Stage 4 Parent Registration & First Login:**
   - Open the generated `/onboarding/<token>` link in a new tab, submit the parent form, and show the token immediately invalidates on reuse.
   - Show the APK link notification in the Outbox.
   - Log in as the new student at `/login` to trigger `FIRST_LOGIN_COMPLETED`.
4. **Stage 5 Adaptive Onboarding & Live Question Edit:**
   - Answer **NO** to competitive exam preparation and show exam-specific questions are skipped.
   - Edit a question prompt in `/admin/questions` and refresh `/student` to show zero-deploy updates.
5. **Needs Attention & Pause/Resume:**
   - Show Diya Verma's failed WhatsApp send in `/admin/needs-attention` (retries + fallback + error reason).
   - Pause and resume a student's automation in `/admin/students`.

## Part B — Engineering Reasoning
- **Architecture:** Monorepo (`apps/web` Next.js, `apps/api` Express + BullMQ, `packages/shared` Zod + IST time utilities). Chosen for clean separation between HTTP APIs and persistent background workers.
- **Idempotency:** Unique `eventId` on `WebhookEvent`, unique `idempotencyKey` on `Payment`, and Prisma `$transaction` + `updateMany` atomic claims prevent duplicate onboardings or double-dispatched reminders.
- **Restart Safety:** BullMQ persists delayed jobs in Redis with deterministic `bullJobId`, backed by `WorkflowJob` rows in PostgreSQL. On startup, `recoverPendingJobs()` re-enqueues any pending jobs without duplication.
- **Quiet Hours:** All scheduling uses `Asia/Kolkata` (`UTC+05:30`) independent of server timezone; overnight reminders defer to `08:00 IST` rather than being dropped.
- **Question Engine & AI Boundary:** Deterministic rule-based evaluation (`BranchingRule`) guarantees a student is never shown contradictory questions. LLMs should only be used for optional post-onboarding summaries or tone personalization, never for branching safety.
- **10x–10,000 Student Scale:** At 10,000 students, split the BullMQ worker into a dedicated process/autoscaled pool, add Redis-backed rate limiting per notification provider, and partition/archive `ActivityEvent` and `NotificationAttempt` tables.
