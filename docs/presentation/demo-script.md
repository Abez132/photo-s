# Live demo script

Four and a half minutes on stage, eight steps, no optional add-on. Every step
uses the running system; nothing is a slide pretending to be a screenshot.

- **Demo driver:** Speaker B (mouse and keyboard).
- **Narrator:** Speaker A (keeps the story and the clock).
- **Core path:** steps 1–8, 4:30.
- **Short on time?** In step 7 stop after the chip turns **Premium** (skip
  re-creating the 11th album); in step 8 skip the role change and just point at
  the all-owners album table.

The story: an owner creates a private wedding album, uploads photos and shares
it; a guest comments; a signed-in viewer follows the album through its
invitation link and gets an in-app alert when the owner adds another photo; a
Free-tier account hits the 11th-album cap (HTTP 402), upgrades to Premium on
`/account` through the sandbox checkout, and the same album now succeeds; an
admin reads the filtered report, exports PDF and Excel, and sees every owner.

## One-time setup (do this before the room)

The backup album and the Free-limit account are created through the public
REST contracts, not through the UI, so they also prove the API works without a
browser.

```powershell
# 1. Infrastructure is up and healthy
docker ps --format "{{.Names}}  {{.Status}}"

# 2. The seven services and the web app answer
4010..4016 | ForEach-Object { "$_ " + (Invoke-WebRequest "http://localhost:$_/health" -UseBasicParsing).StatusCode }
(Invoke-WebRequest "http://localhost:3000/" -UseBasicParsing).StatusCode

# 3. Seed the three accounts and three albums (safe to run repeatedly)
npm run db:seed

# 4. Create the backup album, upload the three synthetic photos, wait for the
#    worker, create a seven-day link and pre-render the exports
npm run demo:seed
```

Then prepare the Free-limit account used in step 7. It resets
`free-demo@gallery.local` to the Free tier, deletes any albums it already has
and creates exactly nine filler albums, so the 10th album succeeds and the 11th
returns 402. It is safe to run before every rehearsal.

```powershell
# 5. Prepare the Free-limit demo account: 9 albums on the FREE tier
$authUrl = 'http://localhost:4010'; $albumUrl = 'http://localhost:4011'
$cred = @{ email = 'free-demo@gallery.local'; password = 'Password123!' } | ConvertTo-Json
$reg  = @{ name = 'Free Demo'; email = 'free-demo@gallery.local'; password = 'Password123!'; role = 'OWNER' } | ConvertTo-Json
try { $session = Invoke-RestMethod "$authUrl/auth/register" -Method Post -ContentType 'application/json' -Body $reg }
catch { $session = Invoke-RestMethod "$authUrl/auth/login" -Method Post -ContentType 'application/json' -Body $cred }
$userHeaders = @{ Authorization = "Bearer $($session.token)" }
$null = Invoke-RestMethod "$authUrl/internal/users/$($session.user.id)/tier" -Method Patch -Headers @{ 'x-internal-key' = 'local-internal-key' } -ContentType 'application/json' -Body '{"tier":"FREE"}'
$existing = Invoke-RestMethod "$albumUrl/albums" -Headers $userHeaders
$existing | ForEach-Object { $null = Invoke-RestMethod "$albumUrl/albums/$($_.id)" -Method Delete -Headers $userHeaders }
1..9 | ForEach-Object {
  $null = Invoke-RestMethod "$albumUrl/albums" -Method Post -Headers $userHeaders -ContentType 'application/json' -Body (@{ title = "Free Limit Filler $_"; purpose = 'GROUP'; visibility = 'PRIVATE' } | ConvertTo-Json)
}
$prepared = Invoke-RestMethod "$albumUrl/albums" -Headers $userHeaders
$usage = Invoke-RestMethod "$albumUrl/albums/usage" -Headers $userHeaders
$me = Invoke-RestMethod "$authUrl/auth/me" -Headers $userHeaders
Write-Output "user=$($me.email) tier=$($me.tier) albums=$($prepared.Count) usage.albums=$($usage.albums)"
```

Expected last lines:

```
Backup album is ready:
  Owner login   meron@gallery.local / Password123!
  Owner URL     http://localhost:3000/albums/<id>
  Guest URL     http://localhost:3000/s/<token>
  Photos        3 READY
  Exports       docs/demo/exports/

user=free-demo@gallery.local tier=FREE albums=9 usage.albums=9
```

If the stack is not running, start it the way you rehearsed:

```powershell
# Local development (seven Node processes + Next.js)
docker compose up -d postgres redis minio mailhog
npm run db:generate
npx prisma migrate deploy --schema packages/db/prisma/schema.prisma
npm run db:seed
npm run dev

# Or the containerised stack
docker compose up --build -d
docker compose --profile seed run --rm seed
```

Do not switch modes five minutes before the presentation. Pick one and rehearse
it.

## Seeded and prepared accounts

All use password `Password123!`.

| Role | E-mail | Use in the demo |
|---|---|---|
| Owner (FREE) | `meron@gallery.local` | Steps 1–6: create album, upload, share, comment notification; backup album |
| Viewer (FREE) | `viewer@gallery.local` | Step 6: sign in in the incognito window, follow through the invitation link, receive `album.new_photo`, unfollow |
| Admin (FREE) | `admin@gallery.local` | Step 8: report across all owners, exports, role change |
| Owner (FREE, prepared) | `free-demo@gallery.local` | Step 7: ninth→tenth album succeeds, eleventh returns 402, upgrade to Premium |

All data is synthetic. There are no real names, e-mail addresses or photographs.

## Pre-demo checklist (T-30 / T-10 / T-2)

**T-30 — environment**

- [ ] Docker Desktop is running; `postgres`, `redis`, `minio` and `mailhog` are
      healthy.
- [ ] `.env` has `MAIL_TRANSPORT=smtp` (MailHog), `PAYMENT_PROVIDER=mock`,
      `FREE_ALBUM_LIMIT=10`, `FREE_PHOTOS_PER_ALBUM=500`. `GET :4014/health`
      reports `"mail":"smtp"`; `GET :4016/health` reports `"provider":"mock"`.
- [ ] Ports 4010–4016 and 3000 are free of stale processes.
- [ ] `npm run demo:seed` completed and printed `3 READY`.
- [ ] Preparation block 5 completed and printed
      `user=free-demo@gallery.local tier=FREE albums=9 usage.albums=9`.
- [ ] `docs/demo/photos/` contains the three JPEGs.
- [ ] `docs/demo/exports/` contains the sample PDF and XLSX.

**T-10 — browser**

- [ ] Tab 1: `http://localhost:3000` (logged out).
- [ ] Tab 2: `http://localhost:8025` (MailHog).
- [ ] One incognito window ready for the guest step; it becomes the viewer
      window in step 6.
- [ ] Zoom at 100% or 110%; the album grid should show three columns.
- [ ] Bookmarks bar hidden, notifications muted, personal tabs closed.
- [ ] MailHog cleared: `docker restart photo-gallery-mailhog-1` (in-memory
      mailbox) and wait three seconds.
- [ ] As `meron@gallery.local`, any previous `Live Demo Wedding` album deleted
      from **My albums** so the dashboard does not fill with duplicates.
- [ ] As `viewer@gallery.local`, **Following** has no `Live Demo Wedding` card
      (unfollow it if a rehearsal left one).

**T-2 — state**

- [ ] Sign in once as Meron to confirm the password, then sign out.
- [ ] Sign in once as `free-demo@gallery.local`; `/account` shows the **Free**
      tier with `Albums owned 9 / 10`. Sign out.
- [ ] Open the backup guest URL once to confirm it renders.
- [ ] Confirm `/reports` loads for `admin@gallery.local`; sign out.
- [ ] Put `docs/presentation/speaker-notes.md` on the second screen or print it.

## Run of show

| Time | Step | What the audience sees |
|---:|---|---|
| 0:00 | 1. Sign in | Owner dashboard; account chip `Meron Tesfaye` + `Free` |
| 0:20 | 2. Create album | Purpose and visibility are first-class fields |
| 0:45 | 3. Upload three photos | `PENDING` → `READY`, thumbnails, 1280 px medium |
| 1:25 | 4. Share + QR | 7-day capability URL and QR PNG; guest opens it in incognito |
| 1:55 | 5. Guest comment | No account; owner inbox + MailHog e-mail |
| 2:25 | 6. Follow + new photo | Viewer follows via invitation link; owner adds a photo; viewer gets `album.new_photo`; unfollow |
| 3:05 | 7. Free cap → Premium | 10th album OK, 11th returns 402; upgrade on `/account`; chip Premium; 11th succeeds |
| 3:50 | 8. Report + admin | Filter by purpose, export PDF + Excel; admin sees every owner and changes a role |

---

## Step 1 — Sign in as the owner (0:00–0:20)

1. Open `http://localhost:3000/login`.
2. E-mail `meron@gallery.local`, password `Password123!`.
3. Click **Sign in**.

**Expect:** `/dashboard`, heading **My albums**, 4 albums (three seeded plus
the backup). The account chip shows `Meron Tesfaye` and a **Free** badge; the
nav reads **Browse, My albums, Following, Reports, Notifications**. Below the
heading is the compact **Have an invitation link?** form.

**Say:** "Three roles are seeded: owner, viewer and admin. Every account starts
on the Free tier: 10 albums and up to 500 photos per album. The chip shows the
tier and opens the account page. We start as Meron."

**If it fails:** a 401 means the database was reseeded with a different
password. Run `npm run db:seed` and retry once. If it still fails, sign in as
`admin@gallery.local` and open the backup album from **My albums**.

## Step 2 — Create a private wedding album (0:20–0:45)

1. Click **New album**.
2. Title: `Live Demo Wedding`.
3. Description: `Synthetic wedding album for the SWEG5107 demo.`
4. Purpose: **Wedding**.
5. Visibility: **Private**.
6. Click **Create album**.

**Expect:** the album page opens at `/albums/<id>`. The **Album facts** panel
shows `Purpose: Wedding`, `Visibility: Only you and share links` (private),
`Photos: 0`; the upload and share actions are visible, and no Follow button is
offered on your own album.

**Say:** "Purpose is not a tag added afterwards; it is stored on the album and
drives every report group-by. Private means it is not on the browse page; only
the owner, an admin, or a share link can open it."

**If it fails:** open the backup album from **My albums**
(`Live Demo Backup - Wedding`). Continue at step 3; the flow is the same.

## Step 3 — Upload three photos (0:45–1:25)

1. Click **Add photos**.
2. Choose all three files from `docs/demo/photos/`:
   `01-golden-hour.jpg`, `02-candlelit-table.jpg`, `03-evening-dance.jpg`.
3. Click **Upload 3**.

**Expect:** a green message `3 photos uploaded. Thumbnails are being
generated.`; the grid shows three `PENDING` badges; within about five seconds
the badges turn `READY` and the thumbnails appear. Open the first photo; the
lightbox uses the 1280 px medium WebP, not the original.

**Say:** "The HTTP response was `201` with status `PENDING`; the browser did
not wait for image processing. Upload wrote the originals and published one
event per photo. The worker consumed them, wrote a 480-pixel thumbnail and a
1280-pixel medium variant, and marked the rows `READY`. Three retries, then
`FAILED`; the grid polls while anything is pending. When a photo is ready, the
owner gets a `photo.ready` notification and followers get `album.new_photo`."

**Do not** open the network tab. It is noise on a projector.

**If it fails:** if the photos stay `PENDING` for more than ten seconds, check
`http://localhost:4013/health`, then open the backup album (already `READY`)
and continue at step 4. Say: "The integration suite covers this path; the
failure is in the local worker, not in the contract."

## Step 4 — Share link and QR (1:25–1:55)

1. Click **Share**.
2. Leave **Link expires** at **In 7 days**.
3. Optionally fill **E-mail a recipient (optional)**: `guest@example.com`.
4. Click **Create link**.
5. Click **Show QR**. Point at the QR for two seconds.
6. Click **Copy**, then paste the URL into the incognito window.

**Expect:** a row with an `ACTIVE` badge, `Expires <date>`, **Copy**,
**Show QR** and **Revoke**. The QR opens a PNG with a valid finder pattern. The
incognito window shows the album with the shared-link banner, the expiry, the
same three photos and a **Scan to open** QR panel. The nav shows **Sign in**,
and the album header shows **Sign in to follow** (the follower hook for step
6), not a Follow button.

**Say:** "The URL is a capability: unguessable, expiring and revocable. The QR
is the same token rendered as a PNG by the album component, not a third-party
shortener. The guest has no account and no session."

**If it fails:** the backup link printed by `demo:seed` is already active; open
it and continue. The point of the step is the guest experience, not the click.

## Step 5 — Guest comment, notification and e-mail (1:55–2:25)

In the incognito window:

1. In **Comments**, fill the name field with `Guest Reviewer` and the comment
   with `Beautiful set — the thumbnails load fast.`
2. Click **Post comment**.

**Expect:** the comment appears immediately; the count beside **Comments**
changes from 0 to 1.

Switch to the owner window:

3. Click **Notifications** in the nav, then **Refresh** if needed.
4. Expect a row with the badge **New comment**: **New comment on "Live Demo
   Wedding"**, with an **Open album** link.
5. Switch to MailHog (`http://localhost:8025`). Expect an e-mail to
   `meron@gallery.local` with the same subject. If you entered
   `guest@example.com` in step 4, there is also the invitation e-mail
   `"Live Demo Wedding" shared with you`.

**Say:** "The album component published `comment.created`; the notification
component consumed it and wrote an in-app row plus an e-mail. The album
component does not know that notification exists. The bus is at-least-once, so
templates and job ids are written to tolerate a retry."

**If the in-app row is missing:** click **Refresh** once. If MailHog is empty,
check notification health (`:4014`) and show the share e-mail instead. Do not
restart the stack on stage.

## Step 6 — Follow the album and receive a new-photo alert (2:25–3:05)

The incognito window is still the guest view of the shared album.

1. Click **Sign in** in the incognito window's nav.
2. E-mail `viewer@gallery.local`, password `Password123!`, click **Sign in**.
   The login lands on `/dashboard` as **Viewer** (the account chip shows a
   **Free** badge).
3. Click **Following** in the nav.
4. Paste the invitation link from step 4 into **Have an invitation link?** and
   click **Open album**. (A bare token or `/s/<token>` path also works.)
5. On the shared album page, click **Follow** in the album header. It changes
   to **Following** and the follower count shows `1 follower`.
6. Click **Following** in the nav. Expect a card for `Live Demo Wedding` with
   its purpose, photo count, owner, **Private invitation link**, **Open album**
   and **Unfollow**.

Now switch to the owner window, still on `Live Demo Wedding`:

7. Click **Add photos**, choose one file (`03-evening-dance.jpg`), click
   **Upload 1**, and wait for the new row to show `READY`.
8. Switch back to the incognito window. Click **Notifications** in the nav and
   click **Refresh** if needed.
9. Expect a row with the badge **Album you follow**: **New photo in "Live Demo
   Wedding"** with an **Open following** link. There is no e-mail for follower
   alerts — they are in-app only.
10. Click **Following**, then **Unfollow** on the card. The list returns to its
    empty state.

**Expect:** the owner's inbox shows the badge **Photos ready** (**A photo is
ready**), not **Album you follow**; the follower receives exactly the in-app
`album.new_photo` row. Unfollowing removes the card and stops future alerts.

**Say:** "Public albums can be followed directly; this album is private, so the
viewer came in through its invitation link. The follow row stores that token,
which is why `/following` can offer a working **Open album** link. When the
worker marks a photo `READY`, notification asks Album through `IAlbumFacts` for
the title and the follower list, then writes an in-app `album.new_photo` row
for every follower except the owner. Notification never reads Album's table."

**If it fails:** if **Follow** returns a 403, re-open the album through the
invitation link (the token is what authorises a private follow). If the
viewer's alert is missing, wait five seconds and click **Refresh** once; check
`:4013/health` if the owner's photo stayed `PENDING`. Then say the integration
suite asserts this exact fan-out and continue to step 7. If there is no time to
upload again, still show the **Following** card and skip to **Unfollow**.

## Step 7 — Free cap, 402 and the Premium upgrade (3:05–3:50)

In the owner window:

1. Click **Sign out**, then sign in as `free-demo@gallery.local` with
   `Password123!`.
2. **Expect:** **My albums** lists nine `Free Limit Filler` albums; the account
   chip shows `Free Demo` + **Free**.
3. Click **New album**, title `Tenth Album`, purpose **Group**, visibility
   **Private**, click **Create album**. It succeeds: the album page opens.
4. Click **My albums**, then **New album**, title `Eleventh Album`, purpose
   **Group**, visibility **Private**, click **Create album**.
5. **Expect:** the form stays on the page with a red alert: `The Free plan
   includes 10 albums. Upgrade to Premium to create more.` and a button
   **View Premium upgrade**.
6. Click **View Premium upgrade**. You land on `/account` (the account chip
   also opens this page).
7. Point at **Account details** (tier badge **Free tier**) and **Usage and
   plan**: `Albums owned 10 / 10`, `Largest album 0 / 500`. The **Upgrade to
   Premium** panel shows the server-side price and the button
   **Upgrade for 250.00 ETB**.
8. Click **Upgrade for 250.00 ETB**. You land on `/checkout/<paymentId>`:
   heading **Premium subscription**, amount `250.00 ETB`, status badge
   `PENDING`, plan **Premium — unlimited albums and photos per album**, and a
   button **Pay 250.00 ETB and activate Premium (sandbox)**.
9. Click that button. **Expect:** the status badge turns `SUCCEEDED` and the
   green alert reads: `Payment confirmed. Your account is on the Premium tier —
   album and per-album photo limits are removed. A receipt notification is in
   your inbox.` The account chip now shows `Free Demo` + **Premium**.
10. Click **View account details** (or **Notifications** → the **Premium
    payment** row **Premium plan active**). **Expect:** the badge **Premium
    tier**, a **Premium tier is on** message, usage bars showing `∞`, and no
    upgrade panel.
11. Click **My albums** → **New album** → title `Eleventh Album`, purpose
    **Group**, visibility **Private**, **Create album**. It now succeeds.
    *(Short on time? Stop after step 10; the chip and `/account` already prove
    the upgrade.)*

**Say:** "The Free tier allows 10 albums and 500 photos per album. The 11th
album returned 402 `PREMIUM_REQUIRED` with the limit and a link to `/account`;
Upload enforces the 500-photo cap the same way using the same pure limit
functions. The price comes from the server, never from the browser. The
payment component recorded the payment, and on confirmation it first upgraded
the tier in Auth through the internal `IUserDir` route, then marked the payment
`SUCCEEDED` and published `payment.succeeded`. This is the mock adapter — no
network, no real money; the Chapa adapter maps the same port on sandbox. A
second purchase returns 409, and subscriptions do not renew or expire in this
prototype."

**If it fails:** if the **Create album** step 3 fails with 402, the account is
still at the cap from a rehearsal; the preparation block resets it to nine Free
albums (run it before the next run, not on stage). If the **Upgrade** button
errors, click **Refresh** on `/account` and try once more; if checkout still
fails, show the usage bars and 402 alert and continue to step 8, noting the
15-test integration suite and 45 smoke checks cover the upgrade.

## Step 8 — Report, exports and admin (3:50–4:30)

1. Click **Sign out**, then sign in as `admin@gallery.local` /
   `Password123!`.
2. Click **Reports** in the nav. **Expect:** **Gallery report**, filters
   (**From**, **To**, **Purpose**, **Album**), **Apply filters**, showing
   activity; for an admin the API scopes the report to every owner's albums.
3. Set **Purpose** to **Wedding** and click **Apply filters**.
4. Point at the KPIs, the **Views by purpose** / **Activity by day** charts,
   and the **Per album** table, which includes `Live Demo Wedding` (and the
   backup wedding album).
5. Click **Export PDF**; wait for `gallery-report-YYYY-MM-DD.pdf` to download.
6. Click **Export Excel**; wait for the `.xlsx` with four sheets: `Summary`,
   `By album`, `By purpose`, `By day`.
7. Click **Admin** in the nav. **Expect:** **People and albums** with KPIs for
   accounts, owners, admins, albums and photos, the **Accounts** table and
   **All albums** listing every owner's albums.
8. Change `viewer@gallery.local` from **VIEWER** to **OWNER**, then back to
   **VIEWER**. (The role is embedded in the JWT, so it applies at the viewer's
   next sign-in.)

**Say:** "The report owns only activity events. It records a view when the
guest opens the share link and a download when someone downloads an original.
Album titles and storage come through fact interfaces. Filters are date range,
purpose and album; invalid filters return 400 before any lookup. Exports are
generated in-process with pdfkit and ExcelJS — no headless browser. Admin is
the only role that reads across owners or changes roles."

**If the export is slow or blocked by the browser:** open the pre-rendered
`docs/demo/exports/gallery-report-sample.pdf` and `.xlsx`. Say the live route
is the same one the integration test asserts.

**If the demo is behind:** skip the role change and point at the all-owners
album table: "admin reads across owners; owners read only their own."

---

## Success checklist

At the end of the demo, these must all be true:

- [ ] Three photos are `READY`, with a 480 px thumbnail and a 1280 px medium
      variant.
- [ ] The share link is `ACTIVE`, has an expiry date, renders a QR PNG and opens
      as a guest without a session.
- [ ] The guest comment is visible; the owner has an in-app row and an e-mail.
- [ ] The viewer followed through the invitation link, saw the **Private
      invitation link** card in **Following**, received an in-app
      `album.new_photo` row after a new photo, and unfollowed. The owner's inbox
      showed `photo.ready`, not the follower alert.
- [ ] `free-demo@gallery.local` created a 10th album, was refused the 11th with
      402 `PREMIUM_REQUIRED`, upgraded through the sandbox checkout, showed
      **Premium** on the chip and `/account` with `∞` limits, and could create
      the 11th album.
- [ ] The report is filtered by **Wedding** and both exports are non-empty.
- [ ] The admin sees every owner's albums and the role change saves.

## Recovery matrix

| Symptom | First action | Continue with |
|---|---|---|
| Login 401 | `npm run db:seed`, retry once | Backup album as admin |
| Album create 500 | Open **My albums**, open the backup album | Step 3 |
| Upload 500 | Check upload `:4012` and MinIO health | Backup album (3 READY) |
| Photos stuck `PENDING` | Check worker `:4013`; wait 5 s | Backup album |
| Share create fails | Use the backup guest URL from `demo:seed` | Step 5 |
| Comment fails | Check album `:4011`; retry once | Show existing notification |
| Follow returns 403 / button missing | Re-open via the invitation link (signed in as viewer) | Step 6 upload |
| No `album.new_photo` | Wait 5 s, click **Refresh** on Notifications | Show integration log |
| 11th album is not refused | Prep block was not run; on stage show `/account` usage `10 / 10` | Step 7 upgrade |
| Upgrade or checkout error | Refresh `/account`, click Upgrade once | Show usage + 402, go to Step 8 |
| Report empty | Check filters; clear and **Apply filters** as admin | Colab chart |
| Export fails | Open `docs/demo/exports/` | Step 8 Admin |
| Admin page empty | Sign in again as `admin@gallery.local` (JWT role) | Step 8 |
| Browser freezes | Switch to the second prepared browser profile | Any step |

Never spend more than twenty seconds debugging on stage. The backup album, the
prepared Free-limit account and the pre-rendered exports exist so the story
continues.

## Post-demo cleanup

- Reset the Free-limit account before the next rehearsal by running the
  preparation block again; it deletes `free-demo`'s albums, sets the tier back
  to **FREE** and recreates the nine fillers.
- Delete `Live Demo Wedding` from Meron's **My albums** if you will rehearse
  again; keep `Live Demo Backup - Wedding` for the next run.
- Sign out of the admin, owner and free-demo sessions.
- Close the incognito window.
- `docker restart photo-gallery-mailhog-1` to clear the mailbox before the next
  rehearsal.
- Leave the stack running if Q&A may ask for another step.

## Evidence if the live demo is not possible

Open these files in order; they are committed and dated:

1. `docs/evidence/integration-tests.log` — the same 15-test path, including
   upload, thumbnail, share, comment, owner/follower notifications, invitation
   following, Free caps, Premium checkout and tier upgrade, report exports and
   access control.
2. `docs/evidence/unit-tests.log` — 70 tests across eight workspaces.
3. `docs/evidence/smoke.log` — 45 checks against the running stack.
4. `docs/evidence/validate-contracts.log` — six OpenAPI + one AsyncAPI documents,
   52 REST paths, 252 references resolved.
5. `docs/demo/exports/gallery-report-sample.pdf` — a real report export.
6. `docs/tools/colab/Gallery_Report_Analysis.ipynb` — the executed analysis.

Say: "The demo is a rehearsal of the integration suite, not a separate path."
