# Phase 1 — Repository, Deployment Scope, and Build Baseline

Date: 2026-12-31

## Purpose
Establish the exact repository and deployment target before any application code changes. This phase is read-only except for this audit document on the isolated audit branch.

## Verified repository identity
- Repository: `teguhsuhandana/IDX-UI`
- Default branch: `main`
- Main HEAD: `643dd744cf4816d9e8ba67a465e6e65bf2c92269`
- Main latest commit message: `ROIC otomatis untuk Q1, ROE untuk bank`
- Main latest commit date: 2026-12-30T17:15:26Z
- Repository metadata marks this repository as a fork of `NeaByteLab/IDX-UI`.
- Audit branch: `audit/xbrl-integration-plan`
- Audit branch HEAD: `49486832ee53455b59efc533ca591cf7af018b84`
- The audit branch is separate from main. Main HEAD is unchanged.

## Vercel access and deployment verification
- Vercel team discovery returned team `BANAFSHA` (slug `banafsha`, plan Hobby).
- The connected team context identifies BANAFSHA (`team_K4l1O8fFZc58jce1cpHCy42Z`) but its Git-linked project listing exposes only `banafsha-learning-adventure`.
- User-provided Vercel dashboard screenshot at `vercel.com/banafsha/idx-ui` explicitly shows project `idx-ui`, team BANAFSHA, production deployment status `Ready`, deployment URL `idx-6mde68329-banafsha.vercel.app`, and production domain `idx-ui-one.vercel.app`.
- The screenshot shows source branch `main` and commit prefix `643dd74`, matching repository main HEAD `643dd744cf4816d9e8ba67a465e6e65bf2c92269` exactly.
- Vercel connector calls `get_project(idOrName=idx-ui)` with both team slug and team ID returned `404 Project not found`; `open_deployments` by full SHA also returned no deployment. This conflicts with the direct dashboard screenshot and is treated as a connector visibility/scope limitation, not as evidence the project or deployment is absent.
- Deployment identity and deployed commit are therefore confirmed by the screenshot, while API-accessible project metadata and build logs remain unavailable through the current connector.
- No Vercel project settings, environment variables, secrets, deployment configuration, or production resources were changed.

## Current build configuration read from main
- `package.json` defines `build: vite build` and `dev: vite`; no npm test or lint script is declared.
- Runtime dependencies include React 19, React Router 7, LibSQL client, Drizzle ORM, Recharts and Lucide.
- Build dependencies include Vite 6, TypeScript 5.7, React Vite plugin and Tailwind Vite plugin.
- `vite.config.ts` enables React and Tailwind Vite plugins.
- `index.html` mounts `/src/web/main.tsx`.
- `vercel.json` rewrites `/api/*` to `/api/[...route]` and other paths to `/index.html`.
- The active route table is in `src/web/App.tsx`. It includes portfolio, wealth, dividend calendar, discovery, stock list/sector, annual-report and public-expose pages, stock detail, dividend calculator, planning tools and framework.
- The API client in `src/web/lib/api.ts` calls `/api/dashboard` and uses an admin key stored in browser localStorage for writes.
- The active API handler `api/[...route].ts` imports `@libsql/client` and contains the SQP-ID V8.5 gate evaluator. It documents a 4-year window as a user-approved deviation from a 5-year written guide, a 12.785% base rate assumption, and estimated tax assumptions in ROIC. These are audit targets; this phase does not approve changing them.
- The fetched source files are from main HEAD above.

## Tests actually performed in this phase
- Read GitHub repository metadata, branches and latest commits.
- Confirmed main and audit branch commit identities.
- Read package.json, vite.config.ts, vercel.json, index.html, active route table, frontend API client and active API handler from main.
- Queried connected Vercel team context, project list and repository-linked deployment lookup.

## Tests NOT performed
- No clean dependency install.
- No `vite build` or TypeScript compiler run.
- No browser, route, mobile, accessibility, API, authentication, or database runtime tests.
- No independent production URL HTTP check.
- No production database read/write test.
- No XBRL parser execution or import.

## Findings and blockers
1. Production deployment identity and commit are confirmed from the dashboard screenshot, but Vercel API project metadata/build logs are not accessible through the current connector scope.
2. No local repository checkout/build runner is available through the current GitHub read tools; reading source files is not equivalent to running a build.
3. The API client stores the admin write key in localStorage. This needs a security and operational review, including whether the server validates it safely; do not print or retrieve any secret.
4. The active API contains a second copy of SQP-ID gate evaluation logic. Its parity with `src/web/lib/gates.ts` must be tested before any formula change.
5. The repository is a fork. The screenshot confirms the `idx-ui` Vercel project deploys the expected `main` commit, but project-level settings still require accessible metadata before they can be audited.

## Exit criteria for Phase 1
- Vercel project and production domain are confirmed from the dashboard screenshot.
- Deployed production commit is confirmed to match repository main.
- Project-level metadata/build logs are accessible for independent verification.
- A clean build and TypeScript check have been executed on the intended commit in a safe environment.

Until these criteria are met, do not merge audit work to main, change production data, or deploy.
