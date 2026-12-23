# Demo assets

Everything here is synthetic. No real people, events or photographs are used.

## `photos/`

Three 1600×1067 JPEGs generated from SVG gradients and bokeh circles by
`scripts/demo-photos.mjs`. They are deliberately abstract: the demo needs files
with real dimensions and EXIF-free content, not pictures of people.

| File | Use |
|---|---|
| `01-golden-hour.jpg` | First upload, warm tones |
| `02-candlelit-table.jpg` | Second upload, dark tones |
| `03-evening-dance.jpg` | Third upload, cool tones |

Regenerate them byte-for-byte:

```bash
npm run demo:photos
```

## Backup album

`npm run demo:seed` signs in as the seeded owner through the public REST
contracts, creates (or reuses) a private wedding album called
`Live Demo Backup - Wedding`, uploads the three photos, waits for the worker and
creates a seven-day share link. It prints the owner URL and the guest URL.

Use it once before the presentation as the fallback if the live upload step
fails. The main demo still creates its own album from the UI; do not pre-create
that one.

The seeded owner starts on the **Free** tier (10 albums, 500 photos per album),
so the backup album and the live album both fit. The Premium upgrade is shown
in step 7 of `docs/presentation/demo-script.md` with a separate Free-limit
account (`free-demo@gallery.local`) prepared over the REST contracts with nine
albums; that preparation snippet resets the account and is safe to rerun before
each rehearsal.

Requirements: the stack is running on ports 4010–4012 and the database has been
seeded (`npm run db:seed`).

The images are committed so the demo works on a machine that has never run the
generator. The generator is committed so the images can be audited.
