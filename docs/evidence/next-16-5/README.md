# Next 16.4.4 -> 16.5.1 (security upgrade)

Why: `npm audit --omit=dev` listed 7 moderate Next advisories for 16.0.0–16.4.4
(use cache / Cache Components leaks and poisoning, SVG image-optimisation bypass,
response injection). This app uses Cache Components.

Change: `next` and `eslint-config-next` 16.4.4 -> 16.5.1. Lockfile changes are only
next's own transitive deps (swc, @next/env, sharp 0.35.5 -> 0.35.6, @swc/helpers,
new @next/safe-image-optimization 0.0.5). See `04-lockfile-diff.txt`.

Upgrade notes read (`node_modules/next/dist/docs/app/guides/upgrading/version-16.md`
and 16.5 version-history entries): only removal of `experimental.lockDistDir` (not used).
16.5 `next dev` now syncs managed blocks in `AGENTS.md` on every start (`agentRules`,
`experimental.agentUpgrade`). No code or config change needed.

| Check | Before (16.4.4) | After (16.5.1) | Evidence |
|---|---|---|---|
| typegen, lint, typecheck | pass | pass | 00-baseline.txt, 02-after.txt |
| unit tests | 175/175 | 175/175 | same |
| build | pass | pass, same routes | same |
| audit --omit=dev | 1 pkg, 7 moderate | 0 vulnerabilities | same |
| first-load JS / | 144.4 kB | 146.5 kB | 01-first-load-before.txt, 03-first-load-after.txt |
| first-load JS /trips | 150.7 kB | 152.8 kB | same |
| first-load JS /trips/new | 150.7 kB | 152.8 kB | same |
| first-load JS /trips/[id] | 154.4 kB | 156.4 kB | same (budget 200 kB) |
| e2e (Playwright, chromium-headless-shell 1243) | not run | 12/12 pass | 05-e2e.txt |

First-load JS: gzip sum of scripts loaded on first visit, prod server, measured with the
locally cached chromium_headless_shell-1234 (Playwright 1.63 expects 1243, not installed).

## Open item for the owner: `next dev` writes an agent-upgrade block

Running `next dev` (e2e web server) on 16.5.1 added a `nextjs-agent-upgrade` block to
`AGENTS.md` (see `06-agents-md-block-not-committed.diff`). It tells agents to follow
upgrade reminders that the Next CLI prints. Not committed: it conflicts with the rule
not to act on build-output upgrade nudges. `next dev` re-adds it on each start until
`experimental.agentUpgrade: false` is set in `next.config.ts` (config change, owner's call).
No upgrade nudges appeared in build or e2e output.
