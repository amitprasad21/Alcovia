# Alcovia Demo Video — Simple Step-by-Step Action & Speaking Script

> **How to Record Your Screen on Windows:**
> - **Option 1 — Loom (Recommended for submission, gives you a shareable link):**
>   Open **https://loom.com** (or Loom Desktop App) → choose **Screen + Cam** (or **Screen Only**) → **Full Screen** → press **`Ctrl + Shift + L`** to start/stop recording.
> - **Option 2 — Windows Built-in Recorder (Xbox Game Bar):**
>   Click inside your Chrome browser window → press **`Win + Alt + R`** to start recording, and press **`Win + Alt + R`** again to stop. *(Video saves to `C:\Users\<YourName>\Videos\Captures`. Note: Game Bar records only one app window, so keep all tabs inside the same Chrome window!)*
> - **Option 3 — Windows Snipping Tool (Video):**
>   Press **`Win + Shift + S`** → click the **Video Camera** icon → drag over your screen → click **Start**.

---

## Before You Press Record (Do These 3 Things First)
1. Open Chrome and go to **`https://alcovia-self.vercel.app/login`**. Wait until the page loads (this wakes up the free Render server).
2. Close unrelated tabs so only **Tab 1** (`alcovia-self.vercel.app/login`) is open.
3. Keep this file open on your phone or second monitor so you can read the **"SAY THIS"** lines naturally.

---

## PART A — LIVE DEMO (About 7 Minutes)

### Step 1: Login & Dashboard Overview (1 Minute)
**DO THIS:**
1. Press **`Win + Alt + R`** (or start Loom) to begin recording.
2. On **`https://alcovia-self.vercel.app/login`**, click the **Admin** button (`admin@alcovia.local` fills in).
3. Click **Sign In**.

**SAY THIS:**
> *"Hi, I'm Amit. Today I'm walking you through the Alcovia Zero-Touch Student Onboarding & Engagement Engine. The goal of this system is to automate a student's journey from payment or trial all the way to parent onboarding, app installation, first login, and daily engagement—with zero manual chasing.*
>
> *I'll start by logging in as an Admin. Here on the Dashboard, all numbers come directly from our PostgreSQL database: total students, students awaiting parent forms, students awaiting app installation, and items in Needs Attention. At the top, we also have our App Clock in IST so we can fast-forward time and test 4-hour reminders and quiet hours live."*

---

### Step 2: Quiet Hours & Triggering Onboarding (2 Minutes)
**DO THIS:**
1. Look at the top bar (**App Clock (IST)**). Click **Jump 8 PM IST**.
   *(You will see a green toast at the bottom-right.)*
2. Click **Simulate Payment** (top-right dark green button).
3. Fill in the form:
   - **Student Name:** `Rohan Verma`
   - **Student Phone:** `+919876543210`
   - **Parent Name:** `Suresh Verma`
   - **Parent Email:** `suresh.verma@example.com`
   - **Parent Phone:** `+919876543201`
4. Click **Start Onboarding**.
5. A green box appears at the top with a link (`/onboarding/...`).
   - **Right-click that link → Open link in new tab** (this opens **Tab 2**).
   - Stay on **Tab 1** (Admin) for now—do NOT submit Tab 2 yet!

**SAY THIS:**
> *"First, let's test IST quiet hours. I'll jump the app clock to 8:00 PM IST, which is inside our 8 PM to 8 AM quiet-hours window.*
>
> *Now I'll simulate a successful Razorpay payment for a new student, Rohan Verma. Notice the backend handles this idempotently—if Razorpay sends the exact same webhook three times, only one onboarding process is created.*
>
> *Right away, the system generated a unique, expiring parent onboarding link. I've opened it in another tab, but let's pretend the parent hasn't filled it yet."*

---

### Step 3: Prove Quiet Hours Deferral to 8:00 AM IST (1.5 Minutes)
**DO THIS (still on Tab 1 — Admin):**
1. Click **Notification Outbox** in the left menu.
   *(Point at the top 3 rows: WhatsApp & Email sent to Suresh Verma, In-App sent to CRO.)*
2. Click **Students & Pipeline** in the left menu → click **Rohan Verma**.
   *(Point at Activity Timeline: "Reminder deferred for IST quiet hours — scheduled for 08:00 am IST".)*
3. Click **+4h** in the top clock bar (clock moves to ~12:00 AM IST).
   *(Point at **Reminders Sent: 0**.)*
4. Click **Jump 8 AM Next Day** in the top clock bar.
   *(Point at **Reminders Sent: 1**!)*
5. Click **Reset** in the top clock bar to return to real time.

**SAY THIS:**
> *"In the Notification Outbox, we can see the initial WhatsApp and Email went to the parent and an alert went to the CRO.*
>
> *On Rohan's profile, look at the Activity Timeline: the 4-hour follow-up reminder fell during quiet hours, so the scheduler did NOT skip it and did NOT send it at night—it deferred it to 8:00 AM IST the next day.*
>
> *If I advance the clock by 4 hours to midnight, Reminders Sent stays at 0. Now when I jump to 8:00 AM the next day, the deferred reminder immediately fires and Reminders Sent becomes 1."*

---

### Step 4: Parent Submits Form & Token Self-Destructs (1.5 Minutes)
**DO THIS:**
1. Click **Tab 2** (the `/onboarding/...` Parent Form tab).
2. Leave the pre-filled details, and fill in:
   - **Grade (6–12):** `Grade 10`
   - **Preferred Deep-Work Window:** `Evening (6 PM - 9 PM)`
   - **School Name:** `DPS Gurugram`
   - **City:** `Gurugram`
3. Click **Complete Parent Onboarding**.
   *(You will see "Registration Completed!".)*
4. Press **`F5`** (or click browser **Refresh**) on that same tab.
   *(You will see the red error: "This onboarding link is invalid, expired, or has already been used.")*
5. Switch back to **Tab 1 (Admin)** → click **Notification Outbox** in the left menu.

**SAY THIS:**
> *"Now I'm acting as the parent opening the secure link. Notice the parent doesn't need a password, and this token only shows their own child's details.*
>
> *I'll select Grade 10, a study window, school, and city, and submit. Immediately, the form saves and the APK download link is sent.*
>
> *If anyone refreshes or tries to reuse this link, it is permanently invalidated. Back in the Admin Outbox, we can see the APK download links were sent to both the parent and Rohan, and Rohan's stage moved to `APP_LINK_SENT`."*

---

### Step 5: Needs Attention, Pause/Resume & CRO View (1 Minute)
**DO THIS (on Tab 1 — Admin):**
1. Click **Needs Attention** in the left menu.
   *(Point at Diya Verma's failed WhatsApp send.)*
2. Click **Students & Pipeline** → click **Pause** on any student → click **Resume**.
3. Click **Sign Out** (bottom-left of sidebar).
4. On `/login`, click **CRO** → click **Sign In**.
   *(Show the dashboard briefly.)*
5. Click **Sign Out** again so you're back on `/login`.

**SAY THIS:**
> *"Under Needs Attention, nothing fails silently. Here we see Diya Verma's failed WhatsApp due to an invalid phone number—with retry attempts, fallback, and a button to retry or resolve.*
>
> *Admins can also pause and resume automation for any student at any time. And if I log in as a CRO—Customer Relations Officer—they get access to monitor their assigned students, view the Outbox, and handle escalations."*

---

### Step 6: Student First Login, Adaptive Questions & Study Log (1.5 Minutes)
**DO THIS:**
1. On `/login`, click **Student** (`kabir.joshi@student.alcovia.local`) → click **Sign In**.
2. You land on **`/student`**. Point at the top-left badge: **`Stage: FIRST_LOGIN_COMPLETED`**.
3. Under **Adaptive Onboarding Questions**:
   - Click any answer on Question 1.
   - On Question 2 (*"Are you preparing for competitive exams?"*):
     - Click **No** → show that no exam question appears.
     - Click **Yes** → show *"Which competitive exam are you targeting?"* immediately appears!
   - Pick an exam and pick daily study hours → **`Completed`** badge appears.
4. Under **Deep-Work & Daily Study Log**:
   - Leave `45` minutes, type `"Math + project work"`, click **Log Study**.

**SAY THIS:**
> *"Finally, let's log in as a student, Kabir Joshi. The moment Kabir authenticates for the first time, our backend detects first login and updates his stage to `FIRST_LOGIN_COMPLETED`, stopping install reminders.*
>
> *Next is Stage 5: Adaptive Onboarding. Notice this is rule-based and deterministic—if Kabir answers No to competitive exams, exam-prep questions are never shown. If he answers Yes, the target exam question appears immediately. All questions and branching rules can be edited from the Admin Question Builder without redeploying.*
>
> *And at the bottom, we have a working Stage 6 slice where Kabir can log his daily study minutes; missing logs trigger automated nudges from student to parent to CRO."*

---

## PART B — ENGINEERING REASONING (About 3–4 Minutes)

*(Stay on the `/student` or `/admin` screen—or show your VS Code / GitHub repo—and speak through these 6 clear points:)*

**SAY THIS:**
> *"To wrap up, here is the engineering reasoning behind the system:*
>
> 1. ***Architecture:* I built a TypeScript monorepo with Next.js on Vercel for the frontend, Express + BullMQ on Render for the backend, Neon PostgreSQL with Prisma for persistence, and Upstash Redis for delayed jobs. Keeping Express separate from Next.js lets the BullMQ worker run reliably in a persistent process.**
>
> 2. ***Idempotency:* Duplicate webhooks or double-clicks never start onboarding twice because `WebhookEvent.eventId` and `Payment.idempotencyKey` have unique constraints in PostgreSQL, wrapped in a Prisma transaction. Scheduled reminders also use deterministic `bullJobId` keys and atomic `updateMany` claims so no reminder is sent twice.**
>
> 3. ***No Silent Failures:* Every notification creates a persistent `Notification` and `NotificationAttempt` record. Failures retry up to 3 times, fall back to an alternate channel like SMS or Email, and appear in Needs Attention.**
>
> 4. ***Restart Safety:* Pending jobs live in both Redis and PostgreSQL (`WorkflowJob`). On server startup, `recoverPendingJobs()` re-enqueues any unfinished jobs without duplicating them.**
>
> 5. ***IST Quiet Hours:* All scheduling converts timestamps to `Asia/Kolkata` (`UTC+05:30`) independent of the server timezone, deferring night-time reminders to 8:00 AM IST the next day.**
>
> 6. ***Decision Engine & 10x Scale:* Branching is deliberately rule-based so an LLM can never contradict a student's saved answers; an LLM would only be used for optional roadmap summaries. At 10,000 students, the first bottlenecks would be single-process worker throughput and provider rate limits, which we'd solve by scaling BullMQ workers into a separate pool and adding Redis-backed per-channel rate limiting.*
>
> *Thank you for watching!"*

---

### Stop Recording
Press **`Win + Alt + R`** (or click Stop in Loom), copy your Loom link, and submit:
- **GitHub Repo:** `https://github.com/amitprasad21/Alcovia`
- **Live App:** `https://alcovia-self.vercel.app/login`
- **Loom Video:** your recorded link
