# EDMO 360 Campaign Planner

My take on the EDMO 360 campaign planner assignment. A marketer at Connected University (a made-up school, all data uses `example.edu`) turns an event brief into a launched campaign:

**Brief → Recommendations → Drafts → Safety checks → Launch**

Each step is locked until the previous one is done, and every rule is enforced on the server. A small chat assistant can drive the same flow in plain English, always asking for confirmation before approving or launching.

**Stack:** React 19 + Vite + Tailwind, Express, SQL through Knex (SQLite locally, Postgres when deployed).

## Running it locally

Needs Node 20+.

```bash
git clone https://github.com/abhinavmi713/edmo-campaign-planner.git && cd edmo-campaign-planner
npm install
cp .env.example .env
npm run dev
```

Open http://localhost:5173. The database and users are created on first start. Sign in as **Maya Patel** (Marketing) to use the planner, or **Sam Rivera** (Admissions Advisor) to see the 403 block. You can switch from the sidebar any time.

All config comes from `.env` (see `.env.example`). Nothing is hardcoded. The LLM key is optional; without it, the built-in template generator writes the copy.

**Deploying:** `render.yaml` is a Render blueprint (one web service plus Postgres). Create a Blueprint from the repo and fill in `SEED_USERS` and `LAUNCH_BASE_URL`.

## Channel numbers

| Channel | Cost per registration |
| --- | --- |
| Google Search | $45 |
| LinkedIn | $55 |
| Meta (FB/IG) | $28 |
| Retargeting | $18 |
| Email | $2 (about 2% of budget) |
| Organic Social | $0, fixed estimate of 15 |

Estimated registrations = `floor(budget / cost per registration)`, recalculated on the server on every budget change.

## Architecture

```
client/  React, React Router, SWR
   │  fetch /api/*  (signed httpOnly cookie)
   ▼
server/app.ts       thin Express routes, advisors get 403 + an audit entry
   ▼
server/planner.ts   all the rules: status changes, budgets, safety checks, launch gate, audit
   ├── recommendations.ts   channel scoring and budget split
   ├── generation/          one TextGenerator interface: template.ts (default) and llm.ts
   ├── chat/                rule-based parser + confirm before acting
   └── db.ts                Knex on SQLite or Postgres

shared/   types, channel numbers and safety checks used by both sides
```

In production Express also serves the built React app, so it's one service. Plan status goes `planning` → `drafting` → `launched`, and a plan in `drafting` can be reopened.

## Data model

| Table | Columns |
| --- | --- |
| `users` | id, email, name, role (`marketing` / `advisor`) |
| `event_briefs` | id, title, event_type, program, event_date, event_time, audience, registration_goal, paid_budget, status, created_by, timestamps |
| `recommendations` | id, brief_id, channel, audience, reason, budget, cost_per_registration, estimated_registrations, selected, position |
| `assets` | id, brief_id, kind, channel, content (JSON), status, errors (JSON), version, generator, approved_by, external_ref, live_url, timestamps |
| `audit_logs` | id, user_id, brief_id, action, item, changes (JSON, old → new), created_at |

## Decisions I made and why

- **All rules live in `server/planner.ts`.** The UI, the API and the chat go through the same gates, so none of them can skip a check.
- **Safety checks are shared.** `shared/checks.ts` gives instant feedback in the editor, but only the server's result decides an approval.
- **Every write locks the plan row first.** A double click or a stale tab gets a `409` instead of overwriting something. My first version passed on SQLite but failed two race tests on Postgres, which is how I found this.
- **Knex with SQLite locally.** Nothing to install on a laptop, and Postgres is just a `DATABASE_URL` away.
- **Template generator by default.** It always fits the character limits. LLM copy goes through the same checks and falls back to the template if the API fails.

## Tests

`npm test` runs 53 tests on an in-memory database. The 8 required by the brief are in `tests/required.test.ts`, numbered to match.

## What I'd build next

- Real SSO instead of the user picker, with per-program permissions.
- Real launch connectors for Google Ads, Meta, LinkedIn and email (launch is simulated right now).
- Learning cost per registration from past results instead of fixed numbers.
- A post-launch dashboard comparing actual registrations with the estimates.

## How I used AI tools

I used an AI coding assistant for boilerplate, first drafts of components and tests, and reviewing edge cases. The design was mine: the data model, the status flow, the gates and the channel rules. I tested everything myself, in the browser as both roles and against Postgres, and rewrote whatever the assistant got wrong.
