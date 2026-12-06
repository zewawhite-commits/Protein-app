# Protein app: setup and move notes

Written 2026-12-06 while moving the project to a new setup. This file holds names only. Never put real keys or connection strings in it.

## What the app is

A mobile-first protein and nutrition tracker (PWA). React, TypeScript, Vite and Tailwind on the front end, serverless API routes in `api/`, deployed on Vercel.

## Services

| Service | Used for |
| --- | --- |
| GitHub | Code (`zewawhite-commits/protein-app`) |
| Vercel | Hosting and the API routes (`api/`) |
| Supabase | Accounts, sync, groups, premium and scan-quota data. Tables come from the SQL files in `supabase/` (start with `schema.sql`, then the others as needed) |
| Neon (Postgres) | Food and workout library, read through `DATABASE_URL` |
| Anthropic API | Photo recognition, AI coach, recipes, plans |
| Paystack | Plus and Pro payments (not set up yet; the app runs with payments switched off) |

## Environment variables (set in Vercel > Settings > Environment Variables)

Required:
- `DATABASE_URL` (Neon connection string)
- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`
- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`
- `ANTHROPIC_API_KEY`
- `PREMIUM_TOKEN_SECRET` (long random string, keep private)
- `ADMIN_EMAILS` (your email, for the admin page)

Payments (leave unset until Paystack is ready; payments stay off if any are missing):
- `PAYSTACK_SECRET_KEY`
- `PAYSTACK_PLAN_PLUS_MONTHLY`, `PAYSTACK_PLAN_PLUS_YEARLY`, `PAYSTACK_PLAN_PRO_MONTHLY`, `PAYSTACK_PLAN_PRO_YEARLY`

Optional:
- `USDA_API_KEY`, `PEXELS_API_KEY`, `UNSPLASH_ACCESS_KEY`, `PIXABAY_API_KEY`
- `SCAN_LIMIT_PLUS` (default 60), `SCAN_LIMIT_PRO` (default 200), `FREE_SCANS` (default 3)
- `AUTO_TRIAL`, `PAYMENT_FEE_PCT`

## Move checklist

1. Code is on GitHub. Clone it, or attach it in Claude Code.
2. Create or pick a Supabase project and run the SQL files in `supabase/` (`schema.sql` first).
3. Create or pick a Neon project. Load the food and workout library using the steps in `pipeline/README.md`. Use the direct (not pooled) connection string for the one-time import.
4. Import the repo into Vercel and add the environment variables above.
5. Update the domain, Google sign-in callback URLs and (later) the Paystack webhook to the new address.
6. Rotate any key you think may have been exposed.

## Status when this was written

- GitHub repo: connected with push access.
- Vercel: team `provora`, project `protein-app-s1hl`.
- Supabase: one project (`supabase-bistre-crystal`), not yet inspected.
- Neon: one project (`my-first-project`), created 2026-12-05, looks empty.
- Nothing has been changed in Vercel, Supabase or Neon yet.
