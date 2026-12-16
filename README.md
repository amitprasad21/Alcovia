# Alcovia — Zero-Touch Student Onboarding & Engagement Engine

Automated student onboarding pipeline from payment/trial trigger to parent registration, IST-aware reminder scheduling, app first login, adaptive onboarding, and ongoing engagement.

## Prerequisites
- Node.js 20+ (`v24.12.0` verified) & npm 10+
- Docker Desktop (for PostgreSQL 16 on port `5433` & Redis 7 on port `6379`)

## Quick Start
```bash
cp .env.example .env
# Also copy .env to apps/api/.env for Prisma CLI
docker-compose up -d
npm install
npm run db:migrate
npm run db:seed
npm run dev
```
- **Web App:** http://localhost:3000 (Admin, Parent, Student portals)
- **API Server:** http://localhost:4000 (`GET /health`)

## Run Tests
```bash
npm test
```

## Demo Credentials
- **Admin:** `admin@alcovia.local` / `admin123`
- **CRO:** `cro@alcovia.local` / `cro123`
- **Sample Student:** `kabir.joshi@student.alcovia.local` / `student123`

## Key Assumptions
1. **Mocked Notifications & Payments:** SMS, WhatsApp, Email, and Razorpay webhooks are simulated with deterministic failure triggers (phones containing `0000`, emails containing `bounce`) and persisted in the Notification Outbox.
2. **First Login Signal:** Since no native Android APK is shipped in this web take-home, the first authenticated student login (`POST /api/auth/login` with `STUDENT` role) acts as the explicit app-install/first-login completion event.
3. **Escalation Default:** After 3 unanswered reminders (configurable), the system stops reminding, flags the process as escalated, and notifies the assigned CRO.
4. **Demo Clock:** Time fast-forward adjusts an application-level `DemoClock` offset in PostgreSQL without modifying the OS clock.

See [DEMO_GUIDE.md](DEMO_GUIDE.md) for the Loom walkthrough outline and engineering trade-offs.
