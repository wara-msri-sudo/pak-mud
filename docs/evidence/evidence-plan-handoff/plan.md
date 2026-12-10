# Plan: evidence as plan.md and handoff.md

## Baseline
On `env-guardrails` (PR #4) at `4532625`: lint, typecheck, 230 unit, build, audit (0 vulnerabilities), 18 e2e all PASS.

## Contract (approved in chat)
- **Story:** As the person resuming a slice in a new session, I want each slice's evidence to be one plan file and one handoff file, so I can pick up the work without reading many raw logs.
- **Acceptance criteria:**
  1. Given the workflow, when a slice runs, then its evidence is `docs/evidence/<slice>/plan.md` and `handoff.md` only.
  2. Given a PASS in the handoff, then its proof is a short excerpt in `handoff.md` or a CI run link (the "every PASS has evidence" rule still holds).
  3. Given `npm run verify`, then it prints PASS/FAIL per check with test counts and keeps the full log out of the repo.
- **Out of scope:** rewriting evidence of earlier slices.

## Playbook
Refactor (process and tooling). No app behavior changes.

## Build plan
Files:
- change `docs/workflow.md`: new "Evidence files" section; Stage 0, 5A, build plan gate, Stage 6, Stage 7, resume prompt and checklist point at the two files.
- change `CLAUDE.md`: rule 6, verify command, verification surface.
- change `docs/README.md`: evidence line.
- change `scripts/verify.sh`: no slice argument; summary with counts; log to a temp file.
- new `docs/evidence/evidence-plan-handoff/plan.md`, `handoff.md`: this PR under the new rule.
