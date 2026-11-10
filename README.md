# ResumeLift

ResumeLift is a Next.js App Router application for grounded resume optimization. The core flow parses PDF/DOCX/TXT resumes server-side, combines deterministic ATS checks with Groq analysis, and produces fact-preserving optimization diffs.

## Setup

Use Node.js 20.9+:

```powershell
npm install
Copy-Item .env.example .env.local
```

Set `GROQ_API_KEY` and the Supabase values in `.env.local`, then run:

```powershell
npm run dev
```

Open `http://localhost:3000`. Groq is called only from server routes. Never expose API keys in client code.

## Core flow

1. Use **Try sample**, paste a resume and job description, or upload PDF/DOCX/TXT (5 MB max).
2. Run the ATS scan. Server-side parsing is validated with Zod.
3. Review the hybrid score, keyword gaps, formatting warnings, and weak bullets.
4. Select **Optimize resume** to generate grounded side-by-side changes.

## Database

Run `supabase/schema.sql` in the Supabase SQL editor. It creates private resume/version/application tables and row-level security policies. Add an authenticated storage bucket in Supabase before enabling persistence.

## Security and next modules

The current unauthenticated routes do not persist resume data. Before production, add Supabase Auth guards, a delete-my-data action, rate limiting and per-user usage counters, safe job URL extraction with SSRF protection, Stripe entitlements, cover letters, and mock interviews. Keep all Groq calls in server routes and validate every response with Zod.
