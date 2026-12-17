# Alcovia — Complete Step-by-Step Loom Recording & Demo Guide (10–15 Minutes)

> **Before You Hit Record (30-Second Prep):**
> 1. Open **`https://alcovia-self.vercel.app/login`** in Chrome (wakes up Render's free backend so there is zero cold-start delay during recording).
> 2. Have **one normal Chrome window** (for Admin / CRO / Student) and **one Incognito window or second tab** ready (for the Parent Onboarding Form).
> 3. Keep your **Demo Credentials** handy:
>    - **Admin:** `admin@alcovia.local` / `admin123`
>    - **CRO:** `cro@alcovia.local` / `cro123`
>    - **Sample Student:** `kabir.joshi@student.alcovia.local` / `student123`
>    - **Any Newly Created Student:** `<generated email from student profile>` / `student123`

---

## Roles Overview (Say This Briefly in Your Intro)
- **Admin (`admin@alcovia.local`):** Full control over the entire onboarding pipeline, granting trials, simulating payments, configuring quiet hours & reminder intervals, editing adaptive questions, pausing/resuming automation, and fast-forwarding the Demo Clock.
- **CRO (`cro@alcovia.local`):** Customer Relations Officer. Shares the Operations Console to monitor assigned students, view stuck durations, inspect the Notification Outbox, handle Needs Attention escalations, and manually resend steps.
- **Parent (Public Token Link `/onboarding/<token>`):** Needs **no password**. Opens the unique 48-hour link sent via WhatsApp/Email, sees *only* their own child's details, submits school/grade/city, and receives the APK link. Link self-destructs after 1 use.
- **Student (`/student`):** Logs in with their credentials; **first login** automatically marks Stage 4 complete (`FIRST_LOGIN_COMPLETED`), runs Stage 5 **Adaptive Onboarding Questions**, and logs Stage 6 **Deep-Work & Daily Study Logs**.

---

## PART A — LIVE PRODUCT DEMO (Minutes 0:00 – 8:00)

### Scene 1: Admin Login & Dashboard Overview (0:00 – 1:15)
1. Start on **`https://alcovia-self.vercel.app/login`**.
2. Point out the 3 quick-fill buttons (**Admin**, **CRO**, **Student**).
3. Click **Admin** → click **Sign In**.
4. You land on **Dashboard (`/admin`)**. Point out:
   - **KPI Cards:** Total Students, Awaiting Parent Form, Awaiting App Install, Needs Attention (all live from PostgreSQL).
   - **Onboarding Stage Distribution:** Visual breakdown across Stages 1–6.
   - **Students in Pipeline (Stuck Duration):** Shows exactly how long each student has been waiting in their current stage.
   - **Top Demo Clock Bar:** Shows the current **App Clock (IST)** and fast-forward buttons (`+1h`, `+4h`, `Jump 8 PM IST`, `Jump 8 AM Next Day`, `Reset`).

---

### Scene 2: Stage 1–3 — Quiet Hours & Fast-Forward Demo (1:15 – 3:30)
> *Goal: Prove that a reminder due at night (8 PM–8 AM IST) is NOT skipped and NOT sent at night—it defers to 8:00 AM IST the next day.*

1. In the top **App Clock (IST)** bar, click **Jump 8 PM IST** (a toast confirms the clock is now at 8:00 PM IST, inside quiet hours).
2. Click **Simulate Payment** (top-right button on `/admin`).
3. Fill in the modal:
   - **Student Name:** `Rohan Verma`
   - **Student Phone:** `+919876543210`
   - **Parent Name:** `Suresh Verma`
   - **Parent Email:** `suresh.verma@example.com`
   - **Parent Phone:** `+919876500001`
4. Click **Start Onboarding**.
5. **Point out the green banner** that appears at the top with the unique `/onboarding/<token>` link.
   - **Right-click that link → Open in new tab** (do **not** submit it yet!).
6. Return to the Admin tab → click **Notification Outbox** in the left sidebar (`/admin/notifications`):
   - Show that **WhatsApp** + **Email** to Suresh Verma and **In-App** notification to the CRO were sent immediately (`SENT`).
7. Click **Students & Pipeline** (`/admin/students`) → click **Rohan Verma** (`/admin/students/<id>`):
   - Show **Activity Timeline**: you will see *"Reminder deferred for IST quiet hours — scheduled for 08:00 am IST"*.
8. Click **+4h** in the top bar (clock moves to ~12:00 AM IST):
   - Point out **Reminders Sent is still `0`** (no night-time spam!).
9. Click **Jump 8 AM Next Day** in the top bar:
   - Point out the toast *"1 job(s) processed"*, **Reminders Sent is now `1`**, and **Notification Outbox** now has Reminder #1 sent at `8:00 AM IST`!
10. *(Optional)* Click **Reset** in the top clock bar to return to real IST time.

---

### Scene 3: Stage 4 — Parent Form Submission & Token Security (3:30 – 5:00)
1. Switch to the browser tab with Rohan's **`/onboarding/<token>`** form.
2. Explain: *"Notice the parent didn't need a password, and this token only loads Rohan's data—no other student's data is accessible."*
3. Select **Grade (6–12):** `Grade 10`, **Preferred Deep-Work Window:** `Evening (6 PM – 9 PM)`, **School Name:** `DPS Gurugram`, **City:** `Gurugram`.
4. Click **Complete Parent Onboarding**.
5. **Prove single-use token security:** Click browser **Refresh (F5)** on that same `/onboarding/<token>` URL → show the error: *"This onboarding link is invalid, expired, or has already been used."*
6. Switch back to the **Admin** tab → click **Notification Outbox**:
   - Show that the **APK Download Link** was immediately sent to both the Parent (WhatsApp) and Rohan (SMS), and Rohan's stage is now **`APP_LINK_SENT`**.

---

### Scene 4: Pause/Resume, Needs Attention & CRO View (5:00 – 6:15)
1. Go to **Needs Attention** (`/admin/needs-attention`):
   - Show **Diya Verma**'s failed WhatsApp notification (`+910000000000` carrier rejection). Explain: *"Nothing fails silently—failures are retried 3 times, fall back to Email/SMS, and surface here for ops."*
   - Click **Retry** (or **Mark Resolved**) to show live resolution.
2. Go to **Students & Pipeline** (`/admin/students`):
   - Click **Pause** on a student → click **+4h** in the top bar (no reminder fires while paused) → click **Resume**.
3. Go to **Question Builder** (`/admin/questions`) and **Settings & Rules** (`/admin/settings`) briefly:
   - Show that reminder intervals, IST quiet hours (`20` to `8`), max reminders (`3`), escalation policy, and the adaptive question tree are all configurable in the UI and saved to PostgreSQL without redeploying.
4. **Show CRO Login (Quick Switch):**
   - Click **Sign Out** at the bottom-left of the sidebar.
   - On `/login`, click **CRO** (`cro@alcovia.local`) → **Sign In** → show that the CRO can monitor students, view Outbox, and handle Needs Attention escalations.
   - Click **Sign Out** again so you're ready for Scene 5.

---

### Scene 5: Stage 4 → 5 → 6 — Student First Login, Adaptive Questions & Study Log (6:15 – 8:00)
1. On **`/login`**, click **Student** (`kabir.joshi@student.alcovia.local` / `student123`) → click **Sign In**.
2. You land on **`/student`**:
   - Point out the header: **Stage: `FIRST_LOGIN_COMPLETED`** — *"Logging in for the first time is our explicit app-install/first-login signal."*
3. Under **Adaptive Onboarding Questions**:
   - Answer **Question 1** (e.g. *Launch a real-world project / startup*).
   - On **Question 2** (*"Are you preparing for competitive exams?"*):
     - Click **No** → show that **`target_exam` is NOT displayed**.
     - Click **Yes** → show that **`target_exam` immediately appears** deterministically!
   - Answer `target_exam` and **Daily Study Hours** → show the **`Completed`** badge and stage updating to **`ACTIVE`**.
4. Under **Deep-Work & Daily Study Log** (Stage 6):
   - Enter `45` minutes and `"Physics + startup pitch notes"` → click **Log Study** → show it saved below.
5. *(Optional)* Sign out, log back in as **Admin**, and show Kabir Joshi is now **`ACTIVE`** on the Dashboard!

---

## PART B — ENGINEERING REASONING (Minutes 8:00 – 12:30)

Cover these 7 points clearly while showing your code or dashboard:

1. **Architecture & Stack:**
   - Monorepo (`apps/web` Next.js App Router, `apps/api` Express + BullMQ, `packages/shared` Zod schemas + IST time utilities).
   - PostgreSQL (Neon) via Prisma ORM + Redis (Upstash) for BullMQ delayed jobs.
   - Separated Express API/worker from Next.js so background workers and restart recovery run reliably in a long-lived Node process.

2. **Idempotency (Zero Duplicate Onboardings or Messages):**
   - `WebhookEvent.eventId` and `Payment.idempotencyKey` have database-level `UNIQUE` constraints.
   - `triggerOnboarding()` wraps student/parent/payment/process/token creation in a single `prisma.$transaction`.
   - `WorkflowJob` uses deterministic `bullJobId` (`reminder-${studentId}-${stage}-${cycle}`) + atomic `updateMany` claiming so concurrent workers or double-clicks never send duplicate reminders.

3. **No Silent Failures (Retries + Fallback + Needs Attention):**
   - Every notification creates a persistent `Notification` + `NotificationAttempt` record.
   - Failed deliveries retry up to 3 times, automatically trigger a fallback channel (`WHATSAPP → SMS → EMAIL`), log an `ActivityEvent`, and surface in **Needs Attention** (`/admin/needs-attention`).

4. **Restart Safety:**
   - Delayed reminders live in Redis (BullMQ) AND `WorkflowJob` in PostgreSQL.
   - On server startup, `schedulerService.recoverPendingJobs()` queries `SCHEDULED`/`DEFERRED` jobs from Postgres and re-enqueues them with the same `bullJobId` so nothing is lost or duplicated across restarts.

5. **IST Quiet Hours (`Asia/Kolkata`):**
   - `packages/shared/src/time.ts` calculates `UTC+05:30` wall-clock hours independent of the server's OS timezone.
   - Reminders between `20:00` and `08:00 IST` are deferred to `08:00 IST` next day—never dropped.

6. **Adaptive Question Engine & Where LLM Fits vs. Rules:**
   - `QuestionService` evaluates `BranchingRule` deterministically against saved `OnboardingAnswer` rows, guaranteeing a student is never shown contradictory questions.
   - **Why rule-based?** Branching correctness is safety-critical—an LLM must never hallucinate or override prior facts. An LLM would only add value for optional post-onboarding roadmap summaries or friendly copy personalization.

7. **V1 Limitations, Key Metrics & 10x–10,000 Scale:**
   - **V1 cuts:** Mocked SMS/WhatsApp/Email adapters (ready to swap for Twilio/Meta/Resend), single global quiet-hours config (easily extendable per-parent).
   - **Metrics to watch:** Time-to-First-Login, Parent Form Conversion Rate, % of Reminders Deferred/Escalated, Notification Failure Rate, and 7-Day Study Log Streak.
   - **What breaks first at 10,000 students:** Single-process BullMQ worker + provider rate limits → solution: split the worker into an autoscaled worker pool, add Redis-backed per-channel rate limiting, and partition/archive `ActivityEvent` & `NotificationAttempt` tables.
