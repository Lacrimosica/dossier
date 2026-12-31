# Compare two resumes and merge one into the other

Status: ready-for-human

## Problem

Each application has its own tailored resume, and a good summary or bullet written for one job often suits another. Until now the only way to reuse it was to open both applications and copy the text by hand, with no way to see what the two share.

## Solution

**⋯ → Compare resumes…** on an application opens `/applications/<id>/compare`. Pick another application, and the two resumes show side by side, part by part: the same, different, only on this one, or only on the other. Words, bullets and skills only one of them has are marked. The other resume's parts come over in three sizes:

1. **One thing:** a single bullet, skill, language or interest is added to what's there, or one whole part replaces this resume's.
2. **Some:** the ticked parts.
3. **All:** Select all.

Swap turns the direction round.

## Decisions

- Both resumes come from one profile, so parts line up by unit id. No text matching.
- Merging is one way, and the resume taken from never changes.
- Merging never takes off a part that only this resume has.
- A single skill goes on the line of the group the other resume has it under, or else its group in the profile. Skills that arrive in groups turn the Skill categories switch on, as over there.
- The resume as it was is saved as a version first, so Undo and History both bring it back.
- In strict mode, text that only the other posting backed (its company's name in the summary, say) gets a "check this" hint. Text the person had vouched for there keeps no hint.
- No AI. Parts aren't translated; two resumes in different languages get a warning.

## Out of scope

- Theme and the Resume tab's switches (photo, locations, footer), the order of parts, and cover letters.
- Trimming the merged resume to its page limit.
