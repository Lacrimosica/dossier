# 03 — "Photo background" theme setting

Status: done

Blocked by: 02

Spec: `../spec.md` ("Theme setting", "Rendering").

## What

- `PhotoBackground { ORIGINAL WHITE TINT }`, `Theme.photoBackground @default(ORIGINAL)`, migration.
- Added the way `educationColumns` was (57d3122): `THEME_FIELDS`, `ThemeData`, `THEME_STYLE_DEFAULTS`, `PHOTO_BACKGROUNDS`, `resolveTheme()`, `theme-file.ts` version 7, the theme builder (with the "Needs a cutout" hint).
- `resume-content.ts` passes `photoCutout`; `ResumePhoto` draws the cutout on white or the accent tint.
- e2e: make a cutout with the real model, pick White, see it on the resume and in the PDF.
- DEVELOPMENT.md (photo, CSP, the model script) and README.md (feature list).

## Done when

- `themes.test.ts`, `theme-file.test.ts`, `theme-builder.test.tsx`, `resume-document.test.tsx` cases from the spec.
- `e2e/photo.spec.ts` and `accessibility.spec.ts` pass against a production build.
