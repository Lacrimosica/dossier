# Bring what an application adds back to the profile

Status: needs-triage

## Problem Statement

The profile is meant to be where everything about the candidate lives, and every tailored resume is written from it. In practice, people keep adding things while they refine an application: they type a skill into the resume's Skills line, attach a tool to a role in the unit editor, write a bullet about work they'd forgotten, add a language or an interest, or tell the AI a fact for this one job. All of that stays on that one application. The next resume is tailored from a profile that never learned it, so the person adds it again, or forgets.

Today nothing connects the two. `offResume()` lists what the profile has and the resume doesn't, with Add, but nothing goes the other way. The only path back is `addMatchSkill`, for a skill the posting asked for. Retyping things into the profile editor is a chore, so people don't do it, and the profile slowly falls behind their best resumes.

## Solution

When a resume has something the profile doesn't, say so on the application and offer to add it, through the same checked **profile changes** that the profile chat and the connector's `update_profile` already use. Nothing is synced automatically and nothing new is stored. The application is compared with the profile each time it's shown, just as `offResume()` does in the other direction, so there's no link between the two to keep up to date.

Three ways back, cheapest first:

1. **"Not in your profile yet"** in the note above the resume: skills, languages and interests on the resume that the profile lacks, and skills attached to a role or project on this resume that the profile entry lacks, each with **Add to profile**. Pure comparison, no AI.
2. **"Save points to profile…"** on a role's or project's unit: the person picks which of its lines become bullets on the profile entry. Tailored bullets are rewrites, so the app can't work out which ones are new. The person decides.
3. **Hand-offs to the profile chat** when a direct save isn't right: the resume is in another language than the profile, or the Refine chat refused a request because the profile lacks a fact.

The application's own facts (APP-15) get **Move to profile**.

## User Stories

### Not in your profile yet

1. As a job seeker, I want a skill I typed into a resume's Skills line to be offered for my profile, so that the next resume has it without retyping.
2. As a job seeker, I want a skill I attached to a role on one resume to be offered for that role in my profile, so that the role's skills grow where they belong.
3. As a job seeker, I want a language or interest I added to a resume to be offered for my profile, so that I don't keep two lists.
4. As a job seeker, I want to add one item or all of them at once, so that a long list doesn't mean many clicks.
5. As a job seeker, I want an added item to disappear from the list once it's in my profile, so that the list only shows what's still missing.
6. As a job seeker, I want to undo an add from the toast, so that a slip isn't permanent.
7. As a job seeker, I want the list closed behind its count, so that a resume-only skill I added on purpose doesn't nag me.
8. As a job seeker in strict mode, I want items the fact guard marked on the resume to need my say-so before they reach my profile, so that an invented name doesn't spread.

### Save points to profile

9. As a job seeker, I want to pick lines from a role on this resume and add them as bullets to that role in my profile, so that work I remembered while applying isn't lost.
10. As a job seeker, I want lines that already read like one of the role's profile bullets to start unticked, so that I don't copy rewrites back by accident.
11. As a job seeker, I want to edit a line before it's saved, so that I can make it general enough for every resume.
12. As a job seeker, I want the save refused with a plain message if I changed the role in my profile meanwhile, so that nothing overwrites newer work.

### Hand-offs and facts

13. As a job seeker writing an Italian resume from an English profile, I want "Save points to profile…" to open the profile chat with those lines, so that they arrive in my profile's language.
14. As a job seeker, when Refine with AI says my profile lacks a fact, I want a button that opens the profile chat with my request ready to send, so that I add it once, for every application.
15. As a job seeker, I want to move a fact I told the AI for one application into my profile's facts, so that every application can use it.

### Everyone

16. As a keyboard or screen-reader user, I want the list, the dialog and their buttons reachable and announced, so that I can use them like the rest of the app.
17. As a job seeker using privacy mode, I want the new list and dialog blurred like other personal details, so that screen sharing stays safe.

## Implementation Decisions

**No new write path.** Every write goes through `checkProfileChanges` and `applyProfileChanges` (`src/lib/profile-changes.ts`, `src/lib/profile-changes-apply.ts`), and every undo through `undoProfileChanges`. Duplicate matching, skill linking, sort order, stale-entry checks and undo all come with them. No schema change, no migration, nothing to add to data export or import.

**Change types used.** No new ones are needed:
- A skill in the Skills line: `addSkills`.
- A skill on a role's or project's unit (`unit.skills`) that the profile entry lacks: `edit` with `entry: { skills: [name] }`. `applyOne` only *adds* links the entry doesn't have yet (`linkedSkillIds` filters what's already linked), so this never removes a skill. A skill the profile doesn't have at all is created by the same call (`skillIdsFor`).
- A language: `addLanguages`, read through `findSpokenLanguage` so "Inglese" is `en`. The level comes from the resume's line ("Inglese: C1") when `languagesLine` can be read back, otherwise the person picks one in the card.
- An interest: `addInterests`.
- Bullets: `addBullets`.
- Facts: not a profile change. Move to profile sets `Fact.applicationId` to null (see below).

**The comparison** (`src/lib/on-resume-only.ts`, pure, shared with the browser): `onResumeOnly(profile, units, labels)` mirrors `offResume()` and returns items `{ key, name, change }`, where `change` is the `ProfileChange` that adds it.
- Lines are split with the same `lineItems()` (pull it out of `off-resume.ts` and share it) and matched whole with `sameName`, so "Go" isn't found in "Google". Languages are compared by code through `spokenLanguage`/`spokenLanguageName`, so "Inglese" on the resume matches English in the profile.
- Unit skills come only from a unit's own `skills` (a unit without one shows the profile's, so it has nothing new), for `experience:` and `project:` units whose entry still exists in the profile. Each missing skill is one item keyed `unit-skill:<unitId>:<name>`. The card names the role ("Kubernetes, on your Acme role").
- Keys are stable and work like `offResume`'s, so the action can work the list out again from the key: `skill:<name>`, `language:<code or name>`, `interest:<name>`, `unit-skill:<unitId>:<name>`, all lowercased.
- Items the unit's `unverified` list names are flagged `unverified: true`.
- A skill that's both in the line and on a role becomes one item per place. Adding the role one also adds the skill, and the line item then drops out on the next load.

**The note.** `TrimmedNotice` gains a third part, "Not in your profile yet (N)", closed by default like the off-resume skills (`6799fd1`), under the existing ones. Each item has **Add to profile**, and the part has **Add all**. Its items are wrapped in `data-private`. In strict mode an `unverified` item's button is replaced by "Check this" with a "This is right" tick, as in the profile chat's cards.

**Actions** (`src/app/(app)/applications/[id]/actions.ts`):
- `addToProfile({ id, keys, confirmed })` loads the application and profile, works `onResumeOnly` out again, keeps the items whose keys were sent (a key no longer listed means the profile caught up or the resume changed: skip it and count it in the toast), refuses unconfirmed `unverified` items in strict mode, runs `checkProfileChanges`, and applies with `versions: null`, since the changes were just built against the profile as it is now. It answers with the undo steps and how many landed. It refreshes both the application and `/profile`.
- `undoAddToProfile({ undo })` plays back `undoProfileChanges`. The toast's Undo calls it.
- `saveBulletsToProfile({ id, unitId, bullets, version })` builds one `addBullets` change for the unit's profile entry and applies it with `versions: { "<section>:<entryId>": version }`. `version` is the entry's `updatedAt` from when the dialog opened, so an entry saved since is refused with "This role changed in your profile since you opened this. Close and try again." It answers with undo steps.
- `moveFactToProfile({ id, factId })` sets `applicationId` to null after the profile's own `MAX_FACTS` check (reuse `checkRoom(null)` from `fact-actions.ts`). Undo puts the `applicationId` back.

**Save points to profile…** A menu item on `experience:` and `project:` units in `unit-frame.tsx`, shown only while the profile entry still exists. It opens a dialog (`ui/dialog`) listing the unit's lines (`bulletLines`), each with a tick and an editable text field. A line starts unticked when `similarBullet(line, entryBullets)` finds one of the entry's profile bullets that reads the same. That's a pure helper in `src/lib/similar-bullet.ts`: lowercase, strip punctuation, then token overlap (Jaccard) at or above 0.6, plus an exact match after normalising. In strict mode a line containing a word from the unit's `unverified` list shows "Check this" and needs its tick plus "This is right", or an edit, before it can be saved. Saving with nothing ticked is disabled.

**Language.** The profile has no language of its own. Settings → "Base resume language" (`resumeLanguage`, null for English) is how the profile's text is printed, so treat it as the profile's language. When the application's `language` differs from it:
- "Save points to profile…" shows a short note ("This resume is in Italian and your profile in English. The profile chat can add these in English.") and its main button becomes **Add with the profile chat**, which opens the hand-off below with the ticked lines. Saving them as written stays available as a secondary button.
- Interests in the note are left out (they're words in the resume's language). Skills and languages are still offered: skill names are mostly names of tools, and languages are matched by code.

**Hand-off to the profile chat.** `ProfileChat` gains an optional `draft` prop: open the panel at once with the text box filled in, not sent. `/profile` reads `?chat=<application id>&from=<unit id or message id>` and builds the draft on the server, so no resume text goes into the URL, the browser history or the server's logs:
- from a unit: "Add these to my <role> at <company>: <ticked lines>". The dialog sends the ticked lines' indexes as `&lines=0,2,3`, not the text.
- from a refine message: the user's request that the AI declined, from `ChatMessage`.
The page checks that the application and unit or message exist and quietly opens the panel empty when they don't. The profile chat's own fact guard and language rule then apply as usual.

In the Refine panel (`refine-panel.tsx`), a reply whose job answered `declined: true` shows **Add to my profile**, which links to that hand-off. The refine job already knows `declined`: store it on the AI's `ChatMessage`. This needs a `declined Boolean @default(false)` column, which is the one schema change, and only if the reply text can't be told apart otherwise. Decide at triage whether a column is worth it, or show the button on every reply whose message has no `edits`.

**Facts.** In the application's facts list (`FactList` in `posting-tab.tsx`), each fact gains **Move to profile** in its menu, which calls `moveFactToProfile`. Undo is on the toast. The profile's facts and the application's are the same table, so the moved fact keeps its id and text.

**Fakes.** No new AI task, so `e2e/fake-ai.mts` needs nothing new. The refine fake needs one declined answer if story 14's e2e is written.

**Docs.** DEVELOPMENT.md gains "Back to the profile" after the off-resume paragraph in "AI provider", covering `onResumeOnly`, the keys, the actions and the hand-off. README.md mentions it under the application features. The Refine instructions in `refine-chat.ts` already tell the model to say what the candidate could add to their profile, so `REFINE_CHAT_VERSION` doesn't change.

## Testing Decisions

Test what you can see from outside, at the highest seam that exists.

- **Comparison (pure, `on-resume-only.test.ts`).** Skills in the line that the profile lacks, matched whole ("Go" vs "Google"). Unit skills against their entry, and none for a unit without its own `skills`. Languages by code across document languages. Interests left out when the languages differ. `unverified` flagged. Keys stable. Prior art: `off-resume.test.ts`.
- **Similar bullets (pure, `similar-bullet.test.ts`).** Exact after normalising, a light rewrite above the line, a different bullet below it.
- **Actions (db, `actions.db.test.ts`).** `addToProfile` adds each kind, skips stale keys and counts them, refuses unconfirmed unverified items in strict mode, and undoes. A unit skill links to the role without unlinking others. `saveBulletsToProfile` appends, and refuses a stale version. `moveFactToProfile` respects `MAX_FACTS` and undoes. Prior art: the `addFromProfile` tests and `profile-changes-apply.db.test.ts`.
- **Note and dialog (component).** The new part renders closed with its count, Add and Add all call the action with the right keys, strict mode swaps in "Check this". The dialog pre-unticks similar lines, edits a line, and switches to the chat button when the languages differ. Prior art: `application-view.test.tsx`.
- **Profile page.** `?chat=…` opens the panel with the draft for a unit and for a declined message, and empty for unknown ids.
- **End to end.** `e2e/profile-backprop.spec.ts`: type a skill into a demo application's Skills line, add it to the profile from the note, see it on `/profile`, undo it. Save one point from a role and see it on the profile role. `e2e/accessibility.spec.ts` covers the application with the note open and the dialog open.

## Out of Scope

- Syncing anything automatically, in either direction.
- Remembering "keep this on this resume only" per item. The list stays closed behind its count instead. Revisit if it nags in practice: it would need somewhere to store the dismissals.
- Sending a tailored summary, headline, a role's translated title (`unit.title`) or a degree's name back. They're written for one job on purpose.
- Detecting new bullets automatically, or rewriting resume bullets into profile bullets without the person asking.
- Cover letter and email text. They're prose for one job, and have no profile entry to go to.
- New roles, projects or degrees written only on a resume. Units always come from a profile entry, so there's no such thing today.
- The connector. Claude already has `update_profile`.

## Further Notes

Asked for by the user ("you add some stuff in the application phase and you want to add those to the profile in a sustainable manner without breaking a lot of stuff"). Decisions made while writing this, open to change at triage: `resumeLanguage` stands in for the profile's language; interests aren't offered across languages but skills are; similar bullets start unticked rather than hidden; the declined-reply button may need one column (see Hand-off).

There's no GLOSSARY.md yet. If one is started, "profile change" and "back to the profile" belong in it.

Suggested order: 01 comparison → 02 note and actions (usable on its own) → 03 move facts → 04 save points → 05 hand-offs → 06 e2e and docs.
