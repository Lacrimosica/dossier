# 05 — Hand-offs to the profile chat

Status: done


Spec: `../spec.md` ("Hand-off to the profile chat").

## What

- `ProfileChat` takes an optional `draft`: open at once with the text box filled in, not sent.
- `/profile` reads `?chat=<applicationId>&from=<unitId|messageId>[&lines=0,2]` and builds the draft on the server (no personal text in the URL). Unknown ids open the panel empty.
- In "Save points to profile…", the main button for a resume in another language becomes **Add with the profile chat**.
- In the Refine panel, a declined reply shows **Add to my profile**. Triage decides how a reply is known to be declined: a `ChatMessage.declined` column (migration, data export and import) or "an AI message without `edits`".

## Done when

- Profile page tests: draft from a unit's ticked lines, from a declined message, and empty for unknown ids.
- Refine panel test: the button shows on a declined reply only.
- If a column is added: migration, `data-export.ts` and `data-import.ts` cover it, with their tests.
- lint, typecheck and tests pass.

## Comments

Decided at triage: a `ChatMessage.declined` column (migration `20261109165006_chat_declined`), in data export with a `false` default so older files still import.

Built: the refine job stores `declined`, and the page passes it to the panel, which shows "Add it to my profile" under a declined reply. `chatDraftSource()` and `profileChatDraft()` (`src/lib/profile-chat-draft.ts`) build the draft on the server. `ProfileChat` takes `draft` (opens at once, text in the box, cursor at the end, not sent). `SavePointsDialog` offers "Add with the profile chat" as its main button when the languages differ, with "Save as written" beside it.

Notes:
- The chat gets ticked lines by number, so edits made in the dialog before choosing the chat stay behind. The draft is editable in the chat anyway.
- The draft from a declined reply quotes the request and ends with "Here's what to add: " for the person to finish.
- While writing the tests I found `Number("")` turning an empty `lines` into `[0]`, and fixed it.
- I also fixed a race in the existing "clearing the chat" test, which only passed when it asserted while the optimistic clear was still pending.
