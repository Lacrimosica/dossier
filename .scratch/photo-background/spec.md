# A photo on a clean background

Status: done

Tickets: `issues/01` to `issues/03`.

## Problem Statement

The profile photo (#224) is printed on every resume exactly as it was taken: a kitchen, an office corridor, a bit of a holiday. Many hiring conventions (German and Italian CVs in particular) expect a passport-style portrait on a plain background, and a busy backdrop clashes with a calm resume theme. Today the only way to get one is to edit the photo in another app before uploading it. Uploading a photo to a free online "background remover" sends a picture of your face to a stranger's server, which is just what Dossier promises not to do.

## Solution

Two parts that work together:

1. **A cutout of the photo, made in the browser.** Profile → Basics gets "Remove background". A segmentation model runs on the user's own device. Its files are served by Dossier, never fetched from a third party. The result is a copy of the photo with a transparent background. The user sees it before keeping it, and the original stays, so they can always go back.
2. **A theme setting for what goes behind it.** Themes get "Photo background": *As taken* (the original photo), *White*, or *Accent tint* (a pale wash of the theme's accent). With a cutout, the resume draws it over that colour. Without one, it draws the original photo whatever the theme says.

The cutout belongs to the photo because making one is slow. The colour belongs to the theme because it's a matter of style. One cutout then serves every theme, and switching themes is instant.

## User Stories

1. As a job seeker, I want to remove my photo's background inside Dossier, so that I don't upload my face to an online tool.
2. As a job seeker, I want to see the cutout before I keep it, so that a bad cut (lost hair, a missing shoulder) never reaches a resume.
3. As a job seeker, I want my original photo kept, so that I can go back to it, or try the cutout again.
4. As a job seeker, I want a theme to put my photo on white, so that the resume looks like a passport-style CV.
5. As a job seeker, I want a theme to put it on a pale tint of its accent, so that the photo matches the theme's colour.
6. As a job seeker, I want themes that say *As taken* to keep showing my original photo, so that nothing changes until I choose to.
7. As a job seeker, I want a new crop or a new photo to drop the old cutout, so that a resume never shows a cutout of a different crop.
8. As a job seeker, I want Undo after removing my photo to bring the cutout back too.
9. As a job seeker, I want the cutout in my data export and my backups, and gone after Delete everything, like the rest of my profile.
10. As a job seeker, I want the theme builder to tell me when a background setting needs a cutout I haven't made.
11. As a self-hoster, I want the model served by my own server, so that nothing calls out to a CDN.

## Implementation Decisions

- **Model.** `@imgly/background-removal` (AGPL-3.0, like Dossier). It runs ONNX in the browser through `onnxruntime-web` (its peer dependency, pinned to the version it asks for). We use the `isnet_quint8` model (44 MB) on the CPU (`device: "cpu"`, so the 23 MB WebGPU runtime isn't needed). That's about 56 MB in all, downloaded only when someone clicks "Remove background", and cached by the browser after that. The fp16 model (88 MB) cuts a little better; we can switch if quint8's edges look rough on paper.
- **Serving the model.** The data package isn't on npm. `scripts/fetch-photo-model.mjs` downloads `resources.json` for the pinned version from `staticimgly.com/@imgly/background-removal-data/<version>/dist/`, plus only the chunks for `/models/isnet_quint8` and `/onnxruntime-web/ort-wasm-simd-threaded.{wasm,mjs}`. Each chunk is named after its sha256, so the script checks every download against its name. Everything goes into `public/photo-model/`, which is gitignored. The script runs in the Dockerfile's build stage (before `yarn build`) and in the dev `CMD` (it skips files it already has). It has a `--check` mode for CI. The library gets `publicPath: "/photo-model/"`.
- **CSP and the worker.** The library runs in a Web Worker (`src/lib/photo-cutout.worker.ts`). Its `ndarray` dependency builds functions with `new Function`, which the pages' CSP forbids; the e2e found this, because the dev server allows eval. A worker loaded from `/_next/static/` gets its policy from its own response, which has none because the proxy leaves static files alone. So the pages' policy only gains `worker-src 'self'` (without it, `'strict-dynamic'` refuses even same-origin workers) and still forbids eval. The worker also keeps the page responsive while the model runs, and closing the dialog terminates it.
- **Threads.** Dossier doesn't send COEP, so there's no `SharedArrayBuffer` and the model runs single-threaded inside its worker. That takes a few seconds for a 480×640 image. Fine for something done once, and not worth cross-origin isolation, which would break other things.
- **Storage.** A new `ProfileField` key `photoCutout` (`PHOTO_CUTOUT_KEY` in `photo.ts`) holds a WebP data URL with transparency (`output: { format: "image/webp", quality: 0.85 }`). Safari can't encode WebP and falls back to PNG. If that comes out over `PHOTO_MAX_LENGTH`, it's encoded again at a lower quality, and if it still doesn't fit, the user gets a friendly error. `isPhotoDataUrl` already accepts both formats. `ProfilePhoto` gets `cutout: string | null`. `photoFromFields` reads it, and only when there's also a usable photo.
- **Actions** (`profile/actions.ts`): `saveCutout({ src })` keeps a cutout, and `src: null` drops it ("Use original" and its Undo). It refuses a cutout when the photo is gone. `savePhoto` drops the cutout, because a new crop invalidates it. Undo for removing the photo passes the cutout back, so `savePhoto` takes an optional `cutout`. `removePhoto` deletes all three keys.
- **Photo field UI.** With a photo: "Remove background" (or "Use original" once there's a cutout, with Undo). Clicking it opens a dialog that loads the model and shows progress ("Getting the background remover ready… 34%" on the first run, then "Removing the background…"). It shows the original and the cutout side by side, the cutout on a checkerboard, with "Keep cutout" and "Cancel". The thumbnail in Basics shows the cutout on white when there is one. The library is loaded with a dynamic `import()` inside the click handler, so its JS isn't in the profile page's bundle. Everything showing the photo keeps `data-private="solid"`.
- **Theme setting.** A new enum `PhotoBackground { ORIGINAL WHITE TINT }`, column `Theme.photoBackground @default(ORIGINAL)`. It's added the way `educationColumns` was (57d3122): migration, `THEME_FIELDS`, `ThemeData`, `THEME_STYLE_DEFAULTS`, a `PHOTO_BACKGROUNDS` label map ("As taken", "White", "Accent tint"), `resolveTheme()` → `photo.background`, `theme-file.ts` (version 7, older files read with `ORIGINAL`), and the theme builder radio group under "Photo position", with the hint "Needs a cutout: Profile → Basics → Remove background." while the profile has none. No built-in theme changes: they all stay *As taken*.
- **Rendering.** `resume-content.ts` gets `photoCutout: string | null` next to `photo`. `ResumePhoto` draws the cutout when the theme's background isn't `ORIGINAL` and there's a cutout, on `background-color: #fff` or, for the tint, `color-mix(in srgb, var(--accent) 12%, white)`. Otherwise it draws the photo as it does today. Headless Chromium prints transparency and CSS backgrounds fine (print CSS already sets `print-color-adjust: exact`; ticket 03 confirms the PDF).
- **Export / import.** `ProfileField` rows already go through both, and Delete everything already clears them. A db test confirms the cutout makes the round trip.

## Testing Decisions

- `photo.test.ts`: `photoFromFields` with and without a cutout, and a cutout without a photo (ignored).
- `profile/actions.db.test.ts`: `saveCutout` validates and stores; `savePhoto` drops the cutout; `savePhoto` with `cutout` restores it; `removePhoto` clears all three.
- `photo-field.test.tsx`: the background remover is mocked (`vi.mock` of the small wrapper `src/lib/photo-cutout.ts`, which holds the library call and the size fallback). It covers progress, keep, cancel, "Use original" with Undo, and an error toast when the model fails or the result is too big.
- `themes.test.ts`, `theme-file.test.ts` (version 6 files read *As taken*), `theme-builder.test.tsx` (the radio group and the hint), `resume-document.test.tsx` (cutout and background used only when both are set).
- `e2e/photo.spec.ts` runs the **real** model on the synthetic portrait. That's the only test of the CSP, the self-hosted files and the WebAssembly path, and it asserts the flow, not the cut's quality. It takes a few seconds on CPU, so its timeout is raised. `accessibility.spec.ts` covers the new dialog.

## Out of Scope

- Colours other than white and the accent tint (a picker on the theme). Easy to add later as more enum values.
- Touching up the cutout (brush, edge feather).
- Doing it on the server, or with an AI provider.
- Changing the photo's shape or crop based on the cutout.

## Further Notes

- The image grows by about 56 MB, all of it in `public/photo-model/`.
- Bumping `@imgly/background-removal` means bumping the pinned data version in the script. The script reads the version from the installed package's `package.json`, so the two can't drift.
