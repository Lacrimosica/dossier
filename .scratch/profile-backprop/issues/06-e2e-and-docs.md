# 06 — End to end and docs

Status: needs-triage
Blocked by: 02, 03, 04, 05

Spec: `../spec.md` ("Testing Decisions": End to end, "Docs").

## What

- `e2e/profile-backprop.spec.ts`: type a skill into a demo application's Skills line, add it from the note, see it on `/profile`, undo. Save one point from a role and see it on the profile role. Move a fact.
- `e2e/accessibility.spec.ts`: the application with the note open, and with the Save points dialog open.
- A declined refine answer in `e2e/fake-ai.mts` if the hand-off e2e is written.
- DEVELOPMENT.md: "Back to the profile" after the off-resume paragraph. README.md: one line under application features.

## Done when

- `docker/bin/yarn build && docker/bin/yarn test:e2e` passes, axe included.
- Docs describe the behaviour as built.
