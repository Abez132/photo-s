# Speaker notes — 15-minute run of show

Companion to `docs/presentation/index.html` (17 slides) and `docs/presentation/slides.pdf`.
The clock includes the live demo. The deck is dense on purpose: most slides are
evidence for questions, not a script to read out loud.

- Slide control: `←` / `→`, `Space` for next.
- `N` toggles the speaker notes that are already embedded in the deck.
- `P` opens the print dialog; `F` toggles fullscreen.
- Two people on stage: **Speaker A** drives the argument and slides, **Speaker B**
  drives the demo and the clock. Swap only at the demo handoff.

## Before the room opens

1. Fill the placeholders: member names, GitHub organisation and presentation
   date on slides 1 and 17; section and instructor on the report cover. Do not
   leave `[Member 1]` on screen.
2. Open the deck fullscreen on the projector and check the 16:9 fit.
3. Complete the pre-demo checklist in `docs/presentation/demo-script.md`.
4. Open these tabs in this order: app (`http://localhost:3000`), MailHog
   (`http://localhost:8025`), reports, and a blank tab for the share link.
5. Put the phone away and mute desktop notifications. The demo has no undo for a
   stray pop-up.

## Run of show

| # | Slide | Start | Length | Job of the slide |
|---|---|---|---:|---|
| 1 | Cover | 0:00 | 0:30 | Who we are and what we built |
| 2 | Photos are everywhere | 0:30 | 0:55 | The problem and the four required features |
| 3 | Four features + extensions | 1:25 | 1:10 | What exists, in product terms |
| 4 | What you will see | 2:35 | 0:30 | Hand over to the demo |
| — | **Live demo** | **3:05** | **4:30** | Upload → share → comment → follow → Premium → report |
| 5 | Eight deployables | 7:35 | 1:00 | The UML component diagram |
| 6 | Seven components | 8:35 | 1:00 | Responsibility and data ownership |
| 7 | Contracts | 9:35 | 0:50 | OpenAPI + AsyncAPI are enforced |
| 8 | One upload, two boundaries | 10:25 | 0:45 | Sync request, async work |
| 9 | Authentication | 11:10 | 0:40 | Three roles, tiers and two guards |
| 10 | Notification and report | 11:50 | 0:40 | Shared features are components too |
| 11 | Payment | 12:30 | 0:30 | Premium subscription through a port with two adapters |
| 12 | Five tools | 13:00 | 0:30 | Deliverable 3, all outputs committed |
| 13 | Reuse | 13:30 | 0:30 | Chapter 5 criteria and composition style |
| 14 | Tests | 14:00 | 0:25 | 70 + 15 + 45 |
| 15 | Data analysis | 14:25 | 0:15 | One chart, three findings |
| 16 | What we would do next | 14:40 | 0:12 | Limitations, stated openly |
| 17 | Thank you | 14:52 | 0:08 | Stop talking at 15:00 |

If the demo runs long, cut slides 12 and 13 to one sentence each. Never cut the
demo short to finish a slide; the demo is the part the audience remembers.

---

## Slide by slide

### Slide 1 — Cover (0:00–0:30)

**Say:** "Good morning. We are [names], and this is the Photo Gallery System for
P11. It is a component-based gallery for exhibitions, weddings, friends,
individual and group photos. Seven backend components, one web client, published
contracts, and a live demo in a few minutes."

**Do:** Leave the cover up while people settle. Do not read the project code or
the repository URL aloud.

**Transition:** "Start with the problem we were asked to solve."

### Slide 2 — Photos are everywhere. Control is not. (0:30–1:25)

**Say:** "Photos live in phones, group chats and drives. The owner resends the
same originals to every guest. A messaging link cannot be private, cannot expire
and cannot be revoked. And the owner has no evidence: no view count, no download
count, no storage figure. P11 turns that into four features: upload by purpose
with automatic thumbnails, public/private/expiring links with QR, notifications
for photos, shares and comments, and a gallery report. We built all four, plus
the three mandatory shared features: authentication with three roles,
notification, report management with PDF and Excel export. We added two
extensions: every account starts on the Free tier with 10 albums and 500 photos
per album, and a Premium subscription removes both limits; signed-in users can
also follow an album and get an in-app alert when a photo is added. Payment is
optional for P11; we used it for Premium as a second replaceable adapter."

**Point at:** the `8 deployables`, `6 + 1` and `4 shared features` counters.

**Transition:** "Here is what each feature actually does."

### Slide 3 — Four features, delivered end to end (1:25–2:35)

**Say:** "Feature one: five purposes, up to ten files per request, fifteen
megabytes each. The worker writes a 480-pixel thumbnail and a 1280-pixel medium
WebP, so the grid never downloads an original. Feature two: public albums are
listed, private albums are owner-or-admin, and a share token can expire or be
revoked. The same token renders a QR PNG and can e-mail an invitation. Feature
three: photo, share, comment and payment events feed a separate notification
component, in-app plus e-mail; when a photo becomes ready, album followers also
get an in-app alert that links to `/following`. Feature four: the report records
views and downloads and reports storage by album and by purpose, with PDF and
Excel exports. On top of the four, every account starts on the Free tier (10
albums, 500 photos per album); the 11th album or an overflow batch returns 402
and the account page handles the mock/sandbox Premium upgrade. Everything is
implemented; nothing on this slide is a mock-up."

**Do not** read every bullet. Let the audience scan; say the two or three
numbers that matter.

**Transition:** "Rather than describe it, let me show you."

### Slide 4 — What you will see in the demo (2:35–3:05)

**Say:** "The demo follows one owner and one guest. Meron signs in, creates a
private wedding album, uploads three photos. The worker turns them into
thumbnails. She creates an expiring share link, shows the QR, and we open it as a
guest. The guest comments without an account, and Meron gets an in-app
notification and an e-mail in MailHog. Then the report: filter by purpose, export
PDF and Excel. If time allows, we finish with the viewer following the private
album through its invitation link and receiving a new-photo alert, the Free-tier
402 and Premium upgrade on the account page, and the admin role change."

**Cue:** switch the projector to the browser. Speaker B takes the mouse.

**Transition:** "The accounts are seeded and the passwords are all
`Password123!`."

### Live demo (3:05–7:35)

Use `docs/presentation/demo-script.md`. Speak only at the handoffs:

- After login: "Three roles are seeded: owner, viewer, admin."
- After upload: "The response is `201` with status `PENDING`; the browser is not
  waiting for sharp. The grid polls and the thumbnail appears when the worker
  finishes."
- After share: "This URL is a capability. It expires in seven days and can be
  revoked from the same panel."
- After comment: "No account, no session. The album owner gets an in-app row and
  an e-mail; the notification component consumed the event."
- After follow: "The viewer is signed in as a different user, pasted the same
  invitation link into Following and pressed Follow. The follow stored the token
  so the private album stays reachable. When the owner adds a photo, the worker
  marks it ready and the follower gets an in-app `album.new_photo`; the owner
  does not get a follower alert."
- After upgrade: "The account chip said Free. The 11th album returned 402
  `PREMIUM_REQUIRED`; `/account` showed usage and started a mock checkout. A
  confirmed payment called the internal tier route in Auth before marking the
  payment SUCCEEDED, so the same chip now says Premium and the 11th album succeeds."
- After report: "The report reads only events and facts; it does not read another
  component's tables."

**If a step fails:** say "The integration suite rehearses this exact path; here
is the log," open `docs/evidence/integration-tests.log`, and move to the next
step. Do not debug live for more than twenty seconds.

**Transition back:** "That is the product. The rest is how it is put together."

### Slide 5 — Eight deployables, one contract-first system (7:35–8:35)

**Say:** "This is the UML component diagram. Balls are provided interfaces,
sockets are required interfaces. Seven backend components and one web client.
Purple is the mediated event bus; amber boxes are replaceable adapters. The
important part is not the number of boxes, it is that every arrow is either a
published REST contract or a named event channel. The full-size SVG, the editable
draw.io file and a 2× PNG are in `docs/diagrams/`."

**Point at:** Auth as the only component that owns users, roles and tiers; Album
as the only owner of albums, share links and follows; Upload as the only owner
of photo bytes. Payment reaches Auth through `IUserDir` to read and upgrade the
tier; Notification reads the album title and follower list through `IAlbumFacts`.

**Transition:** "One line per component."

### Slide 6 — Seven components, one thin client (8:35–9:35)

**Say:** "Auth on 4010 owns identity, roles and subscription tiers. Album on 4011
owns lifecycle, visibility, share tokens, QR, comments and follows. Upload on
4012 owns bytes, photo metadata and the 500-photo-per-album cap. Worker on 4013
owns no table: it consumes uploads and writes variants. Notification on 4014 owns
the inbox and fans new photos out to followers. Report on 4015 owns activity
events. Payment on 4016 owns Premium subscriptions and delegates checkout to a
provider port. The web client is thin: it renders `/account`, `/following`,
invitation entry and `/checkout/<id>` and calls the contracts; it contains no
business rules."

**Say the rule:** "One table has one owning component. Cross-component reads go
through a fact interface, never through a join."

**Transition:** "A contract that is not enforced is a comment."

### Slide 7 — Contracts are executable, not decorative (9:35–10:25)

**Say:** "Six OpenAPI 3.0.3 files and one AsyncAPI 2.6.0 file. Fifty-two REST
paths in total. `npm run validate:contracts` parses all seven documents, resolves
252 references and checks required fields. The integration suite validates live
responses against the same schemas, including 401, 402, 403, 409 and 404. The
AsyncAPI file is compared with the routing table in
`packages/common/src/events.ts`, so a channel cannot be renamed in code without
failing the check. Zero broken references."

**If asked why it matters:** "A renamed field is a build failure, not a runtime
surprise during the demo."

**Transition:** "The clearest example is one upload, which crosses two
boundaries."

### Slide 8 — One upload, two boundaries (10:25–11:10)

**Say:** "The browser sends multipart and a JWT. Upload validates the file,
checks album ownership and the owner's tier through `IAlbumFacts`, refuses a
batch that would pass 500 photos on the Free tier with 402 before storing
anything, writes the original to S3. On an accepted upload it inserts a `PENDING`
row and returns `201` immediately. That is the synchronous boundary. Then it
publishes `gallery.photo.uploaded`; BullMQ routes it to the image queue; the
worker writes a 480-pixel thumbnail and a 1280-pixel medium WebP, updates the
row to `READY`, and publishes `gallery.photo.processed`. That event becomes the
owner's `photo.ready` and an in-app `album.new_photo` for each follower.
Three attempts with backoff; a decode error becomes `FAILED` plus a
`photo.failed` event. The job id is deterministic, so a retry does not create a
second notification."

**Transition:** "The same contract discipline applies to the shared features."

### Slide 9 — Authentication is one component, three roles (11:10–11:50)

**Say:** "One component, three roles: viewer, owner, admin. A guest can open a
public or shared album and comment. A viewer can do that, follow albums and
upgrade to Premium, and nothing else. An owner can create, upload, share and
read their own report. An admin can do it across all owners and manage roles.
Every account starts on the Free tier: 10 albums and 500 photos per album. The
11th album or an overflow photo batch returns 402 `PREMIUM_REQUIRED`. The session
is a seven-day HS256 JWT with `sub`, `email` and `role`; every service verifies
it locally. The tier lives in Auth and only the payment component can change it,
through the internal tier route. Internal calls use `x-internal-key` and are not
exposed to the browser. The trade-off is honest: a shared secret means any
holder can mint a token. Production would use asymmetric keys or an identity
provider."

**Transition:** "Notification and report are separate components, not modules
inside album."

### Slide 10 — Notification and report are separate components (11:50–12:30)

**Say:** "Notification consumes five channels and has two delivery paths:
in-app rows and e-mail through the `IEmail` port. The templates are pure
functions with twelve unit tests. A recipient without an account still gets an
e-mail; follower alerts are in-app only and read the follower list from
`IAlbumFacts`. Report owns only `ActivityEvent`; it records cheaply with `202
Accepted`, then aggregates on read. Album titles come from `IAlbumFacts`, photo
storage from `IPhotoFacts`. Filters are date range, purpose and album; invalid
filters return 400 before any lookup. PDF and Excel are generated in-process, no
headless browser."

**Transition:** "Payment is the optional feature: it is how the Free tier becomes Premium."

### Slide 11 — Payment is a port, not a dependency (12:30–13:00)

**Say:** "Payment is a port with two adapters, used for the Premium
subscription. `GET /payments/plan` returns the plan and Free limits from the
server environment: 25,000 cents ETB, 10 albums and 500 photos per album. Album
creation checks the 10-album cap; Upload checks the 500-photo cap; both use the
same pure limit functions in the common package and return 402
`PREMIUM_REQUIRED` with a link to `/account`. The account page shows usage and
starts checkout. Payment records a `PENDING` payment and calls `IPayProvider`.
The mock adapter returns a local checkout URL and confirms immediately, so the
demo and tests need no network. Confirmation first calls Auth's internal tier
route to set PREMIUM and `premiumSince`, then marks the payment SUCCEEDED and
publishes `payment.succeeded`; a repeat confirm is idempotent and a second
purchase returns 409. The Chapa adapter maps a real sandbox response into the
same `PaymentDto`; it is selected with one environment variable. No card data is
stored, and subscriptions do not renew or expire in this prototype."

**Transition:** "That is the system. The evidence is in the repository."

### Slide 12 — Five tools, every output committed (13:00–13:30)

**Say:** "GitHub and Actions run quality, integration and a Docker matrix on
every push. draw.io is our Visio substitute: four workflows and two UML diagrams,
with editable `.drawio`, SVG and 2× PNG. Trello has three sprints, 35 cards and
212 of 220 checklist items done. Colab runs pandas and NumPy over 3,290 synthetic
events and commits the executed notebook. All five outputs are in the repo. We
considered Visio, Power BI, Jira and Figma and documented why they were not
chosen."

**Transition:** "Reuse was a design decision, not a shortcut."

### Slide 13 — Reuse is a design decision, not a shortcut (13:30–14:00)

**Say:** "We scored reused components against functional fit, quality
attributes, licence and cost, maturity, integration effort and replaceability.
sharp/libvips for images, MinIO for S3-compatible storage, Redis and BullMQ for
the bus, Express, Zod and Prisma for HTTP, validation and data, pdfkit and
ExcelJS for exports, and commodity helpers such as qrcode, bcrypt and JWT. The
composition style is hierarchical reads and event-driven writes. Reads assemble a
response through fact interfaces; writes publish events and do not know their
consumers. The integration pattern is a mediated event bus, not a shared database
or direct calls between every pair."

**Transition:** "Quality is measured, not claimed."

### Slide 14 — Tests follow the component boundaries (14:00–14:25)

**Say:** "Seventy unit tests across eight workspaces, fifteen integration and
contract tests against the live stack, forty-five smoke checks, 252 contract
references resolved. CI runs quality, then integration and the Docker matrix in
parallel. The integration suite is scenario-based: upload, thumbnail, share,
comment, follow through an invitation link, follower alert, Premium checkout and
tier upgrade, the Free 10-album and 500-photo caps, report exports and access
control. A green run is a rehearsal of the demo."

**Do not** read the list of assertions. One number, one sentence.

**Transition:** "The synthetic dataset answers the owner's question."

### Slide 15 — The data analysis answers the owner's question (14:25–14:40)

**Say:** "Six albums, 176 photos, 3,290 events over 60 days, seed 42. 2,704 views,
586 downloads, 662 megabytes of ready originals. Exhibition is the most active
purpose at 1,006 views; the wedding album is the most-viewed single album at 970.
Average original is 3.8 megabytes, which is why mandatory thumbnails matter. The
report filters mirror these group-bys."

**Transition:** "We know what is missing."

### Slide 16 — What we would do next (14:40–14:52)

**Say:** "Payment is sandbox only, and Premium neither renews nor expires. The
JWT secret is shared. The web client keeps the token in `localStorage`. One
PostgreSQL instance, no circuit breaker yet. Next: an identity provider with
httpOnly cookies, managed Postgres and storage lifecycle rules, traces across
REST and queue jobs, an audit consumer added only to the routing table, and
signed download URLs. No half-implemented features; the limitations are in
Sections 1.4 and 5.5 of the report."

**Transition:** "Thank you."

### Slide 17 — Thank you (14:52–15:00)

**Say:** "Thank you. The report, the slides and the evidence logs are linked on
this slide. We are happy to take questions, and the demo is still running if you
want to see a specific step."

**Do:** Stop at 15:00. Leave the slide up; do not advance past it.

---

## Q&A preparation

Answer in two sentences, then stop. The report has the longer version.

**"Why seven services for a course project?"**
Because the assignment requires at least five components with explicit
interfaces, and each of our seven has a distinct reason to change. Auth, album,
upload, worker, notification, report and payment fail independently and are
tested independently.

**"Is this microservices or a modular monolith?"**
It is a set of independently deployable services with one database instance. We
call it a distributed component system, not a microservice platform: the
deployment is small, but the boundaries and contracts are real.

**"Why one database if you claim component ownership?"**
It keeps the course deployment to four infrastructure containers. Ownership is
enforced by convention and by interfaces: only one component writes each table,
and cross-component reads go through REST fact interfaces. A production split
would be one schema per component.

**"How do you stop contracts drifting from code?"**
Three checks: `validate:contracts` parses the documents and resolves every
reference, the integration suite validates live responses against the schemas,
and the AsyncAPI channels are compared with the routing table. A rename fails CI.

**"What happens if Redis is down?"**
Synchronous requests still work: upload stores the original and returns
`PENDING`. The worker cannot consume, so thumbnails stay pending and the grid
keeps polling. That is a deliberate degradation; the UI does not pretend the
photo is ready.

**"Are notifications exactly once?"**
No; they are at-least-once with idempotent handling. Job ids are deterministic
and a `READY` photo is skipped, so a retry does not duplicate the common paths.
The report is explicit about this trade-off.

**"How is authorization enforced?"**
Every service verifies the JWT locally and applies `requireAuth` or
`optionalAuth`. Ownership is checked in the owning component, for example Upload
asks Album through `IAlbumFacts`. Internal endpoints require `x-internal-key` and
are not called by the browser.

**"Why is a shared JWT secret a problem?"**
Any service that holds the secret can mint a token for any role. For the course
that is acceptable because all services are ours; production would use
asymmetric keys or an identity provider so only Auth can sign.

**"How do you know the worker produced the right image?"**
The integration test checks the WebP magic bytes, decodes the thumbnail with
sharp and asserts width at most 480, and confirms the medium variant exists.
The unit tests cover the skip and failure paths.

**"Why is payment optional and still included?"**
P11 does not require payment, but we use it for the Premium subscription, which
gives the Free-tier limits a real upgrade path and is also the cleanest second
example of a replaceable adapter and event consumer. The mock adapter keeps the
demo offline; Chapa is the same port on sandbox only.

**"How are the Free limits enforced, and can they be bypassed?"**
Both components that own the resources enforce them: Album checks the caller's
tier and owned-album count before creating the 11th album; Upload checks the
owner tier and existing photo count before accepting a batch past 500. Both use
the same pure functions in `packages/common/src/limits.ts` and return 402
`PREMIUM_REQUIRED`. The browser only reacts to the error and links to
`/account`. Only the payment component can upgrade the tier, through Auth's
internal route with `x-internal-key`.

**"How does following work for a private album?"**
A public album can be followed directly; a private album returns 403 unless the
request carries one of its valid invitation tokens. The follow row stores that
token, so `/albums/following` can hand the follower a working view URL (or tell
them to ask for a new link if it was revoked). When a photo becomes `READY`,
Notification asks Album for the follower list and writes an in-app
`album.new_photo` row for every follower except the owner.

**"What is reused and what did you build?"**
Reused: sharp, MinIO, Redis and BullMQ, Express, Zod, Prisma, pdfkit, ExcelJS,
qrcode, bcrypt and JWT. Built: the seven components, the contracts, the event
routing, the report aggregation and the web client. Chapter 5 criteria and the
licences are in the report.

**"Which part was hardest?"**
The upload boundary: keeping the HTTP response fast while the worker owns image
processing, and making retries idempotent. The second was keeping the report
from reading another component's tables.

**"Why draw.io instead of Visio?"**
Visio was not available to the team. draw.io is the closest equivalent for UML
component diagrams and is scriptable, so the editable source, SVG and PNG are
generated together and cannot drift. The report states the substitution.

**"How did you divide the work?"**
Each member owned at least one component end to end: contract, implementation,
tests and the corresponding report section. Fill in the real names before the
presentation; the repository uses placeholders.

**"What is in the 12-page report?"**
Exactly five sections: scope, architecture and composition, shared features,
tools and evidence, and evaluation. It includes the component diagram, the
business process and two analysis charts; the other diagrams are referenced by
path to stay within the page limit.

---

## Delivery notes

- **Numbers are the argument.** 7 components, 8 deployables, 5 channels, 52
  paths, 252 references, 70 unit tests, 15 integration tests, 45 smoke checks.
  Say them once, slowly.
- **Do not read the slide.** The audience can read faster than you. Say what the
  slide does not show: why the boundary is there and what it costs.
- **Handoff at slide 4 is choreographed.** Speaker A says the last sentence,
  Speaker B already has the browser focused. No fumbling with windows.
- **The demo is the proof.** If a feature is not demoed, point to the integration
  test that covers it, not to a promise.
- **Finish at 15:00.** A tight 14:40 with time for one question is better than a
  rushed 15:30.
- **Placeholders must be gone before the recording.** Search the deck and the
  report for `[Member`, `[organisation]`, `[Section]`, `[Instructor]` and
  `[date]`.

## Placeholders to replace

| Where | Placeholder | Replace with |
|---|---|---|
| Slide 1, slide 17 | `[Member 1]` … `[Member 5]` | Real names, in the order you present |
| Slide 1, slide 17 | `github.com/[organisation]/photo-gallery-system` | Real repository URL |
| Cover / footer | `[presentation date]` | Actual presentation date |
| Report cover | `[Section]`, `[Instructor]` | Course section and instructor |
| README team table | `[Member 1]` … | Names, student IDs, component ownership |
