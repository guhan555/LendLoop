## Working agreement

Never create Git commits automatically. The user handles commits and pushes.

Write and edit code only. Do not start the app, Convex, Docker, seeds, builds, tests, dependency installs, or Git publishing unless the user explicitly requests that execution. Never start Docker Desktop automatically. The user runs and checks the application.

Keep scripts small and readable. Demo seeding creates admin, lender and borrower accounts through Clerk, then their profiles and tools in Convex. Do not add automated test fixtures, smoke commands, or hidden service management.

Use only `.env.local` for local configuration, with `CLERK_FRONTEND_API_URL` for Clerk's issuer URL. The user-run `dev:convex` command applies backend settings automatically; do not require a separate backend env file or manual `convex env set` step.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
