# 03 — Move an application's fact to the profile

Status: needs-triage

Spec: `../spec.md` ("Facts", "Actions": `moveFactToProfile`).

## What

- `moveFactToProfile({ id, factId })`: checks the profile's room (`MAX_FACTS`, reuse `checkRoom(null)` from `src/lib/fact-actions.ts`) and sets `applicationId` to null. Undo puts it back.
- **Move to profile** in the menu of each fact in the application's `FactList` (`posting-tab.tsx`). The fact leaves the list and the toast offers Undo.

Independent of 01 and 02.

## Done when

- db tests: moves, refuses past `MAX_FACTS` with the existing copy, undo puts it back on the application, a fact from another application is refused.
- Component test for the menu item.
- lint, typecheck and tests pass.
