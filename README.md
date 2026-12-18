# EDMO 360 Campaign Planner

A marketing user turns an event brief into approved, ready-to-launch campaigns for the fictional Connected University. The flow has five strict steps: **Brief → Recommendations → Drafts → Safety checks → Launch**. A chat assistant can run the same flow from plain language.

Stack: React 19 + Vite + Tailwind on the client, Node + Express on the server, SQL through Knex (SQLite locally, Postgres when deployed).

## Setup

Requires Node 20 or newer.

```bash
git clone <repo-url> edmo-campaign-planner && cd edmo-campaign-planner
npm install
cp .env.example .env
npm run dev
```

Open http://localhost:5173 (the API runs on port 4000 behind Vite's proxy). The database file, schema and users are created on first start. Run `npm test` for the test suite.

Sign in as **Maya Patel** (Marketing) for full access, or **Sam Rivera** (Admissions Advisor) to see the role block. Switch between them at any time from the role switcher in the sidebar.

### Configuration

Everything comes from environment variables; `.env.example` documents each one.

| Variable | Purpose |
| --- | --- |
| `SEED_USERS` | Users created or updated on startup, as `email\|name\|role` entries separated by `;`. Roles: `marketing`, `advisor`. Required. |
| `LAUNCH_BASE_URL` | Base URL for the simulated landing pages and forms. Required. |
| `SESSION_SECRET` | Signs the session cookie. Required in production; in development a random one is generated per start. |
| `DATABASE_URL`, `DATABASE_SSL` | Postgres connection. When empty, SQLite is used at `SQLITE_FILE`. |
| `PORT`, `CLIENT_PORT` | API and Vite dev server ports. |
| `LLM_API_KEY`, `LLM_BASE_URL`, `LLM_MODEL` | Optional LLM copy generator (any OpenAI-compatible chat-completions API). Without a key, the offline template generator is used. |

### Deploying

`render.yaml` is a Render blueprint: one Node web service that serves both the API and the built React app, plus a Postgres database. Create a blueprint from the repository and fill in `SEED_USERS` and `LAUNCH_BASE_URL` when prompted. `SESSION_SECRET` is generated and `DATABASE_URL` is linked automatically.

On any other Node host: `npm ci --include=dev && npm run build`, then `npm start` with `NODE_ENV=production` and the variables above.

## What it does

1. **Brief.** Event type, program, title, date and time (Eastern), audience, registration goal and paid budget. Checked in the browser and again on the server, which rejects past dates, budgets under $100 and unknown values.
2. **Recommendations.** A rules engine scores the six channels against the audience and event type and recommends 4 to 6. Each card shows the targeting, the reason, an on/off switch, an editable budget and estimated registrations. A summary shows the selected budget against the paid budget and the estimate against the goal. Approval is blocked when nothing is selected, when budgets exceed the paid budget, or when a selected paid channel has no budget.

   | Channel | Cost per registration | Why |
   | --- | --- | --- |
   | Google Search | $45 | High-intent searchers looking for the degree |
   | LinkedIn | $55 | Best for working professionals |
   | Meta (FB/IG) | $28 | Broad awareness at a lower cost |
   | Retargeting | $18 | Re-engages past visitors who did not register |
   | Email | $2 | Existing inquiry list |
   | Organic Social | $0 | Fixed estimate of 15 registrations |

   Estimated registrations = `floor(budget ÷ cost per registration)`, recalculated on the server on every budget edit. Organic Social has no media cost, so its budget stays at $0 (the API rejects anything else) and it counts a fixed 15. Email gets a small share of the budget, about 2%.

3. **Drafts.** Approving the plan generates ad copy for each selected channel, one landing page and one registration form. Each asset has a realistic preview (search ad, social card, display ad, email, landing page, form) and can be edited, regenerated or approved. Editing or regenerating an approved asset sends it back to draft.
4. **Safety checks.** These run on the server before any approval, and live in the editor as you type. Failing assets are blocked with a clear message, and the last result is stored on the asset.
   - Google Search headlines are at most 30 characters and descriptions at most 90. The other channels have their own limits, in `shared/domain.ts`.
   - No promises of guaranteed admission, acceptance, a job, placement or salary ("guaranteed admission", "100% placement", "double your salary" and similar).
   - The registration form must have an email field and a **required** email-consent field.
5. **Launch.** Unlocks only when every asset is approved. A confirmation dialog shows channels and spend. The simulated launch gives each asset an external ID and a live URL, lists everything that went live, and locks the plan.
6. **Roles and audit.** Only the Marketing role can use the planner. Advisors get a 403 screen in the UI and `403 Forbidden` from every planner API route. Every create, edit, approval, blocked approval, regeneration, reopen, launch and denied access is logged with who, what changed (old → new values), which item, and when. The log has its own page and a per-plan activity feed.
7. **Chat assistant (stretch).** For example: "Plan a webinar for the Online MBA on Jan 14 with $4,000", "Set LinkedIn budget to $1,200", "Drop organic", "Approve the plan", "Regenerate the Google copy", "Approve all drafts", "Launch", "Status". Approvals, launches and reopening always come back as a **Confirm** button, and nothing changes until it is clicked.

## Architecture

```
client/  React + React Router + SWR
  │  Login · Plans · Plan workspace (5-step stepper) · Audit log · Chat panel · Role switcher
  │  fetch /api/*  (signed httpOnly session cookie)
  ▼
server/app.ts  Express routes
  │  requireSession → requirePlanner (403 + audit entry for advisors) → handler
  ▼
server/planner.ts  service layer: every gate lives here
  │  status machine, budget rules, safety checks, launch gate, audit writes
  ├── recommendations.ts     channel scoring and budget split
  ├── generation/            TextGenerator interface
  │     ├── template.ts      offline, deterministic variants that fit every limit
  │     └── llm.ts           OpenAI-compatible, validated with zod, falls back to template
  ├── chat/                  rule-based intent parser + confirm-before-act service
  └── db.ts, repository.ts   Knex: SQLite (better-sqlite3) or Postgres (pg)

shared/  used by both sides
  domain.ts (types, channel benchmarks, copy specs) · checks.ts (safety checks) · format.ts
```

In production Express also serves the built client, so the whole app is one service.

**Plan status machine:** `planning` → approve plan → `drafting` → every asset approved + confirm → `launched`. Reopening (`drafting` → `planning`) discards the drafts.

## Data model

| Table | Columns |
| --- | --- |
| `users` | id, email (unique), name, role (`marketing` \| `advisor`) |
| `event_briefs` | id, title, event_type, program, event_date, event_time, audience, registration_goal, paid_budget, status, created_by, created_at, updated_at, approved_at, launched_at |
| `recommendations` | id, brief_id, channel, audience, reason, budget, cost_per_registration, estimated_registrations, selected, position |
| `assets` | id, brief_id, kind (`ad_copy` \| `landing_page` \| `registration_form`), channel, content (JSON), status (`draft` \| `approved`), errors (JSON), version, generator, updated_at, approved_by, approved_at, external_ref, live_url |
| `audit_logs` | id, user_id, brief_id, action, item, changes (JSON), created_at |

The schema is a single Knex migration in `server/db.ts`, run on startup.

## Key decisions

- **One service layer behind thin routes.** Express routes only parse input and call `server/planner.ts`, which also re-checks the actor's role. Tests exercise the same code the API runs.
- **Safety checks are pure functions shared by client and server.** The editor shows the same messages the server returns with its `409`, but only the server's result decides an approval.
- **Every write locks the plan row first.** Each transaction starts with `UPDATE event_briefs … WHERE id = ? AND status = ?`, so changes to one plan happen one at a time. Asset writes also check the `updated_at` they read. A stale tab, a double click, or a budget edit racing an approval gets a `409` instead of a silent overwrite. The race tests pass on both SQLite and Postgres; the Postgres run is what showed that a plain `WHERE EXISTS` guard was not enough.
- **Knex for SQL portability.** SQLite needs no setup locally, and Postgres is one environment variable away. The code avoids engine-specific SQL and aggregates in JavaScript where needed.
- **Nothing seeded is hardcoded.** Users, the launch URL and the LLM settings come from the environment, and the server refuses to start with a clear message if a required value is missing.
- **Signed cookie sessions.** The cookie holds the user id, signed with `SESSION_SECRET`, so there is no sessions table. Real SSO would replace only the login route.
- **The template generator picks the first candidate that fits each limit,** so offline copy always passes. LLM output is validated and still goes through the checks. If it is malformed or the provider fails, generation falls back to the template, and each asset records which generator made it.
- **The chat parser is rule-based.** It is deterministic, works offline and is testable, and it asks for missing details instead of guessing. Confirm buttons call the normal role-checked service functions, so a replayed confirm hits the same gates and fails safely.
- **The promise check is deliberately strict.** Any use of "guarantee" is blocked. In admissions marketing a false positive is cheaper than a compliance problem.

## Tests

`npm test` runs 103 Vitest tests against an in-memory SQLite database. `tests/required.test.ts` holds the eight tests the reference guide asks for, numbered to match it:

1. A Google headline over 30 characters is blocked; exactly 30 passes.
2. A Google description over 90 characters is blocked.
3. "guaranteed admission" and "100% placement" are blocked.
4. A form without email consent is blocked; with a required consent field it passes.
5. Editing a channel budget recalculates estimated registrations.
6. Approving a rule-breaking asset through the API is rejected.
7. Launching with any unapproved asset is rejected.
8. The Admissions Advisor gets 403 from the planner APIs.

The other files cover boundary cases and promise phrases (`checks`), recommendations for every audience and event combination (`recommendations`), every approval gate, races and audit order (`planner`), HTTP status codes and forged cookies (`api`), the chat parser and confirm flow (`chat`), and LLM parsing and fallback (`generation`).

To run the suite against Postgres, set `TEST_DATABASE_URL` to an empty database and run `npx vitest run --no-file-parallelism`.

## What I'd build next

- Real SSO (SAML or OIDC) with role mapping and per-program permissions.
- Learn cost per registration from past launches instead of fixed benchmarks, and show confidence ranges.
- An LLM intent parser for chat, keeping the rule parser as a fallback, with multi-turn clarification.
- Asset comments, a second approver for compliance review, and audit log export.
- Real launch adapters (Google Ads, Meta, LinkedIn, email platform) behind the same launch step, with status polling.
- UTM tagging and a post-launch dashboard comparing actual registrations with the estimates.

## How I used AI tools

I used an AI coding assistant to speed up scaffolding, draft components and tests from my specifications, and review edge cases. I set the architecture, the status machine, the gates, the channel rules and the data model, and I checked the whole flow by hand in the browser with both roles. All data is fictional (`example.edu`).
