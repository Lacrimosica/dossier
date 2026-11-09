# Skill groups and fields

Status: ready-for-human

Slices 01–03 (groups, fields, faster assigning) are built. Grouped resumes, other names and AI sorting are still open. The slices are in `issues/`.

## Problem Statement

Skills are one flat list. That works for ten skills and falls apart at seventy, especially for someone with several kinds of work behind them: the profile this came from has 71 skills across tech, the third sector and hospitality, in Italian and English.

It hurts in three places:

- **Viewing.** The Skills card is one wall of chips with no structure.
- **Assigning.** "Skills you used here" shows every skill as a toggle on every role and project. It's slow, so links get missed. In that profile the Glue Labs bullets name Stripe, PayPal and Keycloak without linking them, and the café role has no links although its bullets say "Servizio ai tavoli". An unlinked skill reads as "partial" in the match (NEW-4), so the missed links cost real accuracy.
- **Resumes.** The skills section is one long line, and every skill has one spelling, so an English resume can't say "Table service" for "Servizio ai tavoli".

## Solution

The person can put each skill in one **group** they name themselves ("Backend", "Sala e banco"). A group can belong to one **field** ("Tech", "Terzo settore", "Ristorazione"), which only filters the screens. Groups print on resumes as labelled lines; fields never print.

Roles and projects pick skills through a search box and a row of skills their bullets already mention, instead of every toggle at once. Later slices let a skill or group have other names and let the AI propose the sorting.

Everything is optional. A profile with no groups looks and prints as it does today.

## User Stories

### Groups

1. As a job seeker with many skills, I want to make named groups, so that my skills aren't one wall of chips.
2. As a job seeker, I want each skill in at most one group, so that the structure stays easy to keep up.
3. As a job seeker, I want to move a skill to another group quickly, so that sorting 70 skills isn't a chore.
4. As a job seeker, I want to leave skills ungrouped, so that I don't have to sort everything at once.
5. As a job seeker, I want a new skill to start ungrouped, or in the group I added it from, so that adding stays one step.
6. As a job seeker, I want to rename and reorder groups, so that they read the way I want.
7. As a job seeker, I want to remove a group without losing its skills, and undo that, so that a slip isn't permanent.
8. As a job seeker, I want to collapse a group and see its count, so that a long list is easy to scan.
9. As a job seeker who doesn't use groups, I want the Skills card to look as it does now, apart from an "Add a group" action, so that the feature costs me nothing.

### Fields

10. As a job seeker with several career directions, I want to give a group a field, so that I can look at one direction at a time.
11. As a job seeker, I want to filter the Skills card by field, so that I can see only my hospitality skills.
12. As a job seeker, I want to rename or remove a field without losing its groups, so that fields stay cheap to change.
13. As a job seeker, I want fields never to print on a resume, so that they're only there to help me.
14. As a job seeker who doesn't use fields, I want no filter on screen, so that it isn't extra clutter.

### Assigning

15. As a job seeker editing a role, I want to see the skills attached to it, not every skill I have, so that the form is short.
16. As a job seeker, I want to search my skills and attach one with Enter, so that I don't scan a wall of toggles.
17. As a job seeker, I want to browse my skills by group when I don't remember a name, so that search isn't the only way in.
18. As a job seeker, I want a row of skills this role's bullets mention but it isn't linked to, so that missed links are one click away.

### Resumes

19. As a job seeker, I want my base resume to show one labelled line per group, so that a reader can skim it.
20. As a job seeker, I want a tailored resume to lead with the groups that suit the posting, so that the relevant ones are read first.
21. As a job seeker, I want tailoring to leave out skills and whole groups that don't help, so that the section stays short.
22. As a job seeker, I want to edit the skills section as plain text, so that I keep the final say.
23. As a job seeker, I want resumes tailored before this change to look the same, so that nothing shifts underneath me.

### Other names

24. As a job seeker, I want a skill to have other spellings ("Postgres", "GCP"), so that tailoring can use the posting's word without inventing anything.
25. As a job seeker, I want a skill or group to have a name per resume language, so that an English resume reads in English.

### Sorting with AI

26. As a job seeker with many skills, I want the AI to propose groups and fields, so that I don't start from nothing.
27. As a job seeker, I want to review that proposal before it applies, so that the AI never restructures my profile by itself.
28. As a job seeker importing a resume with its own skill headings, I want those to become groups, so that my structure carries over.

### Connector and backups

29. As a job seeker using the Claude connector, I want get_profile to show each skill's group, so that Claude-written drafts can use them.
30. As a job seeker, I want groups and fields in a data export and restored by an import, and older exports to keep loading, so that a backup is complete.

## Implementation Decisions

**Domain terms.** A **skill group** is a named set of skills, printed as a label on resumes. A **field** is a label on a skill group, used only to filter. In code a field is a `SkillTrack`, because `ProfileField` and form fields already use that word; user-facing copy says "field".

**One group, one field.** A skill has at most one group and a group at most one field. Tags were considered and turned down: the person using this finds several tags per skill hard to manage, and a resume prints each skill in one place anyway. The cost is that a skill useful in two directions lives under one of them. Tailoring still picks it for either kind of job, because it reads names and not fields.

**No soft/hard field, and no levels.** Soft skills get a group of their own if the person wants one. Levels aren't stored. The screen shows evidence that already exists instead: the role count, and later the most recent year used, worked out from the links.

**Schema.** New models, separate from `EntryGroup`, because a skill group has a field and prints as an inline label where an entry group prints as a heading:

- `SkillGroup`: `name`, `sort`, optional `trackId` (`onDelete: SetNull`), `createdAt`, `updatedAt`
- `SkillTrack`: `name`, `sort`, `createdAt`, `updatedAt`
- `Skill` gains an optional `groupId` (`onDelete: SetNull`), so removing a group leaves its skills ungrouped

**Profile data.** The profile type gains `skillGroups` and `skillTracks` in `sort` order, and each skill gains `groupId`. Profile strength doesn't change.

**Skills card.** With groups: collapsible blocks in group order with "Not in a group" last. The add input stays, with a choice of group. With at least one field, filter chips appear at the top ("All", then each field). Ungrouped skills and groups with no field show only under "All". Organizing is a separate mode: skills are ticked and moved together with a select, which works from the keyboard and needs no dragging. Group names, fields, order and Remove live there, so the everyday view stays quiet.

**Skills used.** `SkillsUsed` shows attached skills as removable chips, then a search box over the profile's skills, then "Mentioned in this role's bullets". A "Browse all" disclosure opens the skills by group. The mentioned row is pure text matching with no AI, using whole-name matching so "Go" isn't found in "Google". It lives in `src/lib/mentioned-skills.ts`. In the search, Enter attaches an exact name and adds a name nothing matches; a partial match only moves focus to the matches, so "Go" can't quietly attach "Google Workspace".

**Resume text.** The skills unit stays plain text, one line per group: `Backend: TypeScript · NestJS`, with ungrouped skills on a line with no label, last. A flat old unit is simply one line with no label, so existing documents need no migration. The base resume builds these lines in `resumeContent()`, and `resume-document.tsx` renders one line per row instead of one `<p>`. On sidebar layouts the lines stack.

**Places that read the skills line.** Each of these assumes one flat line today and needs care:

- `off-resume.ts` matches names whole against the line. A group label must not count as a skill being present: a skill "Cloud" must not be found in the label of `Cloud: Docker`. Strip labels before matching.
- `addToResume()` should add a skill to its group's line, creating the line if it's missing.
- The fact guard's `claimSources` must accept group names, or strict mode flags the labels.
- The Refine chat and `regenerate-unit` must keep the line format.
- `page-limit` should still fit the section, which may now be several lines.

**Tailoring.** The tailor answer keeps `skills` and gains `skillGroupOrder`: group ids, most relevant first. The prompt lists each skill with its group. `resumeUnits` still drops names that aren't the profile's own, then writes the lines; unknown ids are ignored and groups left out follow in profile order. Empty groups disappear. Skills stay inside their own group, and the model can't rename one. Bump `TAILOR_RESUME_VERSION`. Fields aren't sent to the AI.

**Other names.** `Skill` and `SkillGroup` gain `names` (a map from a "Write documents in" language to that language's name, as planned for entry groups), and `Skill` gains `aliases`. Strict mode treats all of them as the person's own words. `match-requirements`, `off-resume` and `claimSources` all learn to recognise them. This is its own slice, and the only one that changes `sameName` matching.

**AI sorting.** A new task on the model of `review-profile`: it answers with group names and skill ids and can't write a skill, so nothing new can get in. The person reviews and edits the proposal before it applies. New AI tasks need a fake answer in `e2e/fake-ai.mts`.

**Connector.** get_profile adds each skill's group name and leaves fields out. save_application keeps taking a flat `skills` list and may add `skillGroupOrder`. update_profile adds skills ungrouped.

**Other paths.** `profile-changes` and imports add skills ungrouped until the import slice. A profile-review skill merge keeps the kept skill's group. Delete everything and full-replace imports clear groups and fields. The data export gains both, and data import treats them as optional so older exports load.

**Seed.** Jane Doe stays ungrouped, so e2e keeps covering the default look. A db fixture covers a grouped profile.

**Docs.** DEVELOPMENT.md and README.md describe groups and fields.

## Testing Decisions

Test behaviour you can see from outside, at the highest existing seam.

- **Profile actions (db).** Create, rename, reorder and remove groups and fields; removal leaves skills and groups in place, ungrouped, and undo restores them. Prior art: `profile/actions.db.test.ts`.
- **Skills card (component).** No groups looks as it does today, skills show under their groups, the filter only appears with fields, and it hides the right cards. Prior art: `skills-section.test.tsx`.
- **Skills used (component).** Only attached skills show, search attaches with Enter, and a mentioned skill attaches in one click. Prior art: `experience-section.test.tsx`.
- **Mentioned skills (pure).** Whole-name matching, case, and "Go" against "Google".
- **Resume content (pure).** Lines in group order, ungrouped last, and a flat old unit renders as before. Prior art: `resume-content.test.ts`.
- **Off-resume (pure).** A skill named like a group's label still counts as missing.
- **Tailoring.** `skillGroupOrder` orders the lines, unknown ids are dropped, and names outside the profile stay out. Prior art: the tailor-resume task tests.
- **Fact guard.** A group label isn't flagged in strict mode.
- **Data export/import (db).** A round trip keeps groups and fields, and an old export without them still imports.
- **Accessibility.** `e2e/accessibility.spec.ts` covers the profile screen with the new controls.

## Out of Scope

- Several groups or several fields per item.
- Fields on resumes, or fields steering tailoring.
- Stored skill levels, ratings or bars.
- Importing an outside taxonomy such as ESCO or Lightcast.
- A multi-column skills layout. It could later be a theme switch, like the ones for courses and degrees.

## Further Notes

Research behind these choices: advice from career sites mostly favours a few labelled groups over a flat list and warns against graphical skill ratings, but it comes from vendors and there's little outcome data, so nothing here depends on a specific number. ESCO's preferred and non-preferred terms per language are the model for other names.
