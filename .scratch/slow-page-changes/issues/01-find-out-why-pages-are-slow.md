# Find out why changing pages is slow

Status: needs-triage

Moving between sections of the menu sometimes lags. A progress bar now shows that a page is on its way, but the wait itself is unexplained. Momo suspects the pages are heavy and asked to look into it later.

## Where to start

- Measure the development server and a production build separately. Development builds each page on its first visit and doesn't prefetch links, and the local app runs under `docker compose up`, so part of the lag may never happen in a production build.
- For each section: time to the server's first byte, time to the last, size of the page's data and of its JavaScript.
- `src/app/(app)/inbox/` has no `loading.tsx`, unlike the other sections, so the old screen stays up until the inbox is ready.
- On an Apple silicon Mac, check whether `compose.override.yml` still pins the app to `linux/amd64`, which runs it under emulation.
