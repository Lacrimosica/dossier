# 02 — Make and keep a cutout in Basics

Status: done

Blocked by: 01

Spec: `../spec.md` ("Storage", "Actions", "Photo field UI", "Export / import").

## What

- `photo.ts`: `PHOTO_CUTOUT_KEY`; `ProfilePhoto.cutout`; `photoFromFields` reads it, and only alongside a photo.
- Actions: `saveCutout` (null drops it); `savePhoto` drops the cutout unless it's given one (Undo); `removePhoto` clears it.
- `photo-field.tsx`: "Remove background" / "Use original" (with Undo). A dialog with progress, original beside cutout (on a checkerboard), "Keep cutout" / "Cancel". The thumbnail shows the cutout on white. `data-private="solid"` throughout.

## Done when

- `photo.test.ts`, `actions.db.test.ts` and `photo-field.test.tsx` cases from the spec's Testing Decisions.
- A data export → import round trip keeps the cutout (db test).
