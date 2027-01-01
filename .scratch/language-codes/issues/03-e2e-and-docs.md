# 03 — E2E and docs

Status: done
Blocked by: 02

## Done when

- The profile e2e spec adds a language through the picker; the accessibility spec opens the combobox.
- DEVELOPMENT.md says how languages are stored and named; README's profile bullet mentions it.

## Comments

- 2026-11-02: docs written; the e2e steps (picker in profile.spec, the open list in accessibility.spec) are written but not run yet: the Docker containers were stopped mid-run.
- 2026-12-25: both specs pass against a production build. The profile spec now waits for the "Updated French" toast and counts French again after a reload, since its count could pass before a second row arrived. The docs match the code.
- 2026-12-25: the spec stays open. Its "Connector" decision says `get_profile` returns each language's code, but it returns only the English name and level (`profileForPrompt` in `src/lib/ai/tasks/prompt-parts.ts`), though 02 lists it as done.
- 2026-12-31: `get_profile` returns each language as its English name, code and level, so the spec is done.
