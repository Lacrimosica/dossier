# 03 — Move an application's fact to the profile

Status: done

Spec: `../spec.md` ("Facts", "Actions": `moveFactToProfile`).

## What

- `moveFactToProfile({ id, factId })`: checks the profile's room (`MAX_FACTS`, reuse `checkRoom(null)` from `src/lib/fact-actions.ts`) and sets `applicationId` to null. Undo puts it back.
- **Move to profile** in the menu of each fact in the application's `FactList` (`posting-tab.tsx`). The fact leaves the list and the toast offers Undo.

Independent of 01 and 02.

## Done when

- db tests: moves, refuses past `MAX_FACTS` with the existing copy, undo puts it back on the application, a fact from another application is refused.
- Component test for the menu item.
- lint, typecheck and tests pass.

## Comments

Built: `moveFactToProfile` and `moveFactBack` in `src/lib/fact-actions.ts` (next to the other fact actions, not in the application's actions.ts), and a "Move to profile" button next to Remove in `FactList`, shown only for an application's facts that have text. 4 db tests and 3 component tests.

Decided while building:
- A moved fact goes last among the profile's facts (a new `sort`). Undo puts back its old `sort` and `applicationId`.
- A fact the profile already has (same text, ignoring case and spaces) is refused with a pointer to Remove, rather than making a duplicate.
- Undo is refused when the fact was removed or moved again since.
