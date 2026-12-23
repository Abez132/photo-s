<div class="cover">

<p class="cover-uni">Addis Ababa Science and Technology University<br><span>Department of Software Engineering</span></p>

<p class="cover-course">SWEG5107 — Software Component Design · Group Project Report</p>

<h1 class="cover-title">Photo Gallery System</h1>
<p class="cover-subtitle">Project P11 · Component-based photo gallery for exhibitions, weddings, friends, individual and group photos</p>

<table class="cover-meta">
<tr><th>Team</th><td>[Member 1] · [Member 2] · [Member 3] · [Member 4] · [Member 5]</td></tr>
<tr><th>Student IDs</th><td>[ID 1] · [ID 2] · [ID 3] · [ID 4] · [ID 5]</td></tr>
<tr><th>Section</th><td>[Section]</td></tr>
<tr><th>Instructor</th><td>[Instructor name]</td></tr>
<tr><th>Repository</th><td>https://github.com/[GitHub organisation]/photo-gallery-system</td></tr>
<tr><th>Submitted</th><td>18 December 2026</td></tr>
</table>

<p class="cover-note">Deliverable 1 — project documentation. The repository contains the source code, the Compose file, the tests, the GitHub Actions workflow, the tool outputs and the presentation.</p>

</div>

## Contents

1. [Project and scope](#1-project-and-scope)
2. [Tools used and why](#2-tools-used-and-why)
3. [Components and interfaces](#3-components-and-interfaces)
4. [Common features](#4-common-features)
5. [How the Section 5 requirements are met](#5-how-the-section-5-requirements-are-met)

[References](#references)

---

<div class="pagebreak"></div>

# 1. Project and scope

## 1.1 The problem

Photographers, event organisers and groups of friends accumulate large numbers of digital photos and need a simple way to publish them per occasion. Messaging apps waste storage and bandwidth, give no control over who can see an album, and produce no evidence of how many people viewed or downloaded the pictures.

The Photo Gallery System (assignment option P11) is a component-based web application that solves this for five album purposes: **exhibition, wedding, friends, individual and group**. An owner creates an album, uploads photos, and the system generates web-sized versions automatically. The owner shares the album through a public listing, a private setting or an expiring link with a QR code, and receives notifications and a report of views, downloads and storage. Visitors can follow an album through its invitation link or public page and are notified in-app when a new photo is added. Accounts start on a **Free tier** (10 albums, up to 500 photos per album); a **Premium subscription**, paid through a mock or sandbox adapter only, removes both limits and is managed from the account page.

## 1.2 The four key features and the shared features

| P11 key feature | Delivered behaviour |
| --- | --- |
| **1. Upload by purpose with automatic thumbnails** | Albums carry a purpose and visibility. Up to 10 images per request (JPEG, PNG, WebP, GIF, AVIF; ≤ 15 MB each) are validated, stored as originals, recorded as `PENDING` and processed asynchronously into a 480 px thumbnail and a 1280 px medium WebP. The grid only downloads the small variant. |
| **2. Public, private, expiring links and QR codes** | Albums are `PUBLIC` (listed publicly) or `PRIVATE` (owner and administrators). Share links add a token, optional expiry and revocation, a QR PNG and an optional e-mail invitation. Guests open `/s/<token>` without an account. |
| **3. Notifications for photos, shares and comments** | A separate notification component consumes domain events and writes an in-app inbox and e-mail: photos ready or failed, album shared, new guest comment, Premium payment receipt. When a photo becomes `READY`, every follower (except the owner) also receives an in-app `album.new_photo` notification that links to `/following`. |
| **4. Gallery report: views, downloads and storage** | Guest views and downloads are recorded as activity events. The report component aggregates them with album and photo facts, filters by date, purpose and album, and exports PDF and Excel. |
| **5. Premium subscription, account page and limits** | Each account has a `tier` (`FREE` default, `PREMIUM`) and `premiumSince`, shown in the account chip and on `/account` with usage. The 10-album and 500-photo-per-album limits return `402 PREMIUM_REQUIRED` pointing at `/account`; `/checkout/<id>` completes the mock/sandbox payment and upgrades the tier. |
| **6. Following albums** | Signed-in users follow public albums directly or private albums through an invitation link, see them on `/following` with a working view URL, and unfollow at any time. |
| **Shared features** | Notification, report management, payment (Premium subscription checkout, mock/sandbox only) and authentication with three roles are separate, reusable components with published interfaces. |

Figure 1 shows the end-to-end business process: owner actions (blue), component behaviour (grey), guest actions (green) and administrator capabilities (amber). The administrator lane is independent of the owner flow, which lets the two roles be tested separately.

## 1.3 Users, roles and permissions

The authentication component issues three roles. Guests are unauthenticated visitors who hold a public album link or share token.

| Capability | Guest | `VIEWER` | `OWNER` | `ADMIN` |
| --- | :---: | :---: | :---: | :---: |
| Browse public albums and valid share links | yes | yes | yes | yes |
| Comment on a public or shared album | yes | yes | yes | yes |
| Create albums and upload photos | no | no | own albums (Free: 10 albums, 500 photos/album) | any album |
| Create, revoke and QR-share links | no | no | own albums | any album |
| Follow public albums or private albums through an invitation link | no | yes | yes | yes |
| View `/account` and upgrade to Premium (mock/sandbox) | no | yes | yes | yes |
| Read the gallery report | no | no | own albums | all albums |
| List users and change roles | no | no | no | yes |
| Delete any album or comment | no | no | own albums | any album |

Self-service registration can only create `OWNER` or `VIEWER`; `ADMIN` is assigned by an existing administrator through `PATCH /users/{id}`. Ownership is enforced inside each component with a shared `canAccess` rule; administrator access is an explicit override, not a bypass of authentication.

<figure class="diagram">
<img src="diagrams/workflow-1-business-process.svg" alt="Business process swimlane for publishing an album, guest interaction and reporting">
<figcaption><b>Figure 1.</b> Workflow 1 — business process swimlane. The numbered path is the demo scenario: create album, upload, wait for thumbnails, share, guest comment, receive notifications, export the report.</figcaption>
</figure>

## 1.4 Scope and architecture

**In scope:** the four key P11 features, a Premium subscription with Free-tier limits and an account page, following albums with new-photo notifications, the four shared components, a mock/sandbox payment provider, an administrator area, six OpenAPI contracts and one AsyncAPI contract, container images, a Compose stack, unit and integration tests, and CI. **Out of scope (deliberately):** AI face grouping, real payments and recurring billing, native mobile apps, video upload, real-time chat, multi-region deployment and bot detection. These are listed as limitations rather than half-implemented features, which keeps the project small in features and strong in technical quality as the assignment asks.

The system is a TypeScript npm-workspaces monorepo with **eight deployable applications**: seven backend components and one Next.js web client. Each backend component is an Express service with its own port, Docker image and database tables that **no other component writes to**. Integration happens in two ways only: synchronous REST calls to published interfaces, and asynchronous domain events through a mediated event bus. The stack is Node.js 22 and strict TypeScript 5.7, Next.js 15/React 19, Express 4 with Zod 3, PostgreSQL 16 with Prisma 5, Redis 7 with BullMQ 5, and MinIO behind an S3-compatible port.

<figure class="diagram">
<img src="diagrams/component-diagram.svg" alt="UML component diagram with provided and required interfaces">
<figcaption><b>Figure 2.</b> UML component diagram. Balls are provided interfaces, sockets are required interfaces. The purple band is the reused event bus; the three amber boxes are reused adapters (object storage, e-mail, payment provider). The top row is the web client; the seven components below it are separate deployables.</figcaption>
</figure>

## 1.5 Team responsibilities

| Member | Owned components | Also responsible for |
| --- | --- | --- |
| [Member 1] | Auth, Payment | Security review, common-feature sections of this report |
| [Member 2] | Album & Sharing | Sharing and QR demo, component and business-process diagrams |
| [Member 3] | Upload & Storage Facade, Image Worker | Object-storage adapter, containers and final verification |
| [Member 4] | Notification, Report Management | Mail adapter, PDF/Excel exports, Colab analysis |
| [Member 5] | Web app, contracts, integration tests | CI, tool outputs, slides and live demo |

Every member owns at least one component and appears in the commit history of that component. Commit authors are rewritten to the real students before the repository is pushed (the README documents the command).

---

# 2. Tools used and why

The assignment requires at least two tools from its list, with a short tool plan. The project uses **five**: GitHub, GitHub Actions, draw.io, Trello and Python/pandas/NumPy in Google Colab.

## 2.1 Tool plan

| Tool (assignment area) | Why this tool | Output in the submission |
| --- | --- | --- |
| **GitHub** (repositories) | One organisation and repository for the whole team; a monorepo keeps the contracts, services, web client and tests in step. Branch-per-feature and pull requests match the collaboration requirement. | Repository, README with set-up steps, `.gitignore`, commit history, contract files. |
| **GitHub Actions** (repositories) | Builds and tests on every push with the same npm commands a developer runs, needs no extra server, and starts PostgreSQL and Redis as service containers. | `.github/workflows/ci.yml` with `quality`, `integration` and `docker` jobs; pipeline diagram in `docs/diagrams/`. |
| **draw.io / diagrams.net**, in place of Microsoft Visio (design) | Visio is proprietary and unavailable. draw.io is free, runs in browser and desktop, and stores editable XML. The four required workflows plus two UML diagrams are produced. | Six diagrams, each with an editable `.drawio`, SVG and 2× PNG. |
| **Python with pandas / NumPy in Google Colab** (data analysis) | P11's dashboard is "album views, downloads and storage by album type", a tabular analysis. pandas performs joins and group-bys, NumPy supplies percentiles, and matplotlib renders four charts in a re-runnable notebook. | `docs/tools/colab/Gallery_Report_Analysis.ipynb` (executed), dataset and aggregate CSVs, four PNG charts, generator `scripts/data.mjs`. |
| **Trello** (collaboration) | A visual board fits a five-person team. Three sprints, four lists and one owner per card run the project, and the board doubles as a meeting record. | `docs/tools/trello/board.html`, `board.json`, `board.csv`; 35 cards, 33 done, 212/220 checklist items at export. |

## 2.2 Tools considered and not chosen

Jira was not chosen because Trello's four lists cover the same planning need without workflow configuration; Visio was unavailable, so draw.io provides the same four workflow types with editable sources. Power BI would need Windows licences and a desktop client, while Colab reproduces the same visuals. A separate Figma prototype would duplicate work the live Next.js application already demonstrates. Google Cloud Storage/BigQuery was unnecessary for a 3,290-row dataset that fits in CSV.

## 2.3 Design artefacts

All six diagrams are generated by `npm run diagrams` from `scripts/diagrams/`. The same coordinates produce the SVG used in this report, the `.drawio` file that opens in diagrams.net, and a 2× PNG for Word or PowerPoint. The sources are `workflow-1-business-process`, `component-diagram`, `workflow-2-component-interaction`, `workflow-3-data-flow`, `workflow-4-deployment-cicd` and `deployment-diagram`, all under `docs/diagrams/`. Regenerating them is one command, so a design change never leaves the report and the editable file out of step.

## 2.4 Data analysis with Python in Colab

The analysis uses a **synthetic dataset** generated by `scripts/data.mjs` with seed 42: six albums across the five purposes, 176 photos and 3,290 activity events over 60 days. Columns mirror the live Prisma models and the `ActivityEvent` rows, so the notebook analyses the same shapes the system produces. No personal photos, accounts or people are involved.

The executed notebook checks unique IDs, foreign keys, photo counts and events on failed photos, merges events to albums and photos, and produces four charts: activity by day, activity by purpose, storage by purpose, and most-viewed albums. Key results:

| Finding | Value |
| --- | --- |
| Views / downloads | 2,704 / 586 (21.7% download rate) |
| Busiest day | 18 October 2026, 77 views (median 44/day) |
| Most-viewed album | "Meron & Daniel Wedding", 970 views, 23.7% downloaded |
| Most active purpose | exhibition, 1,006 views across two albums |
| Storage (ready originals) | 662.2 MB; exhibition 222 MB (34%), wedding 178.7 MB (27%) |
| Photo sizes | 173 ready photos, 3.8 MB average, which justifies the 480 px and 1280 px variants |

<figure class="figure-grid">
<div><img src="tools/colab/figures/views-and-downloads-by-day.png" alt="Views and downloads by day"><figcaption><b>Figure 3a.</b> Daily views and downloads over the 60-day window.</figcaption></div>
<div><img src="tools/colab/figures/activity-by-purpose.png" alt="Activity by album purpose"><figcaption><b>Figure 3b.</b> Views and downloads per album purpose.</figcaption></div>
</figure>

The notebook, the aggregate CSVs and the other two charts are committed with the repository, and the README links to them. The analysis informs two design decisions: the report filters match the group-bys owners need, and thumbnails are mandatory because originals average 3.8 MB.

## 2.5 Collaboration

The Trello board has three sprints: Sprint 1 foundation (7/7 cards done), Sprint 2 components (11/11), and Sprint 3 quality and delivery (15/17 done at export, with rehearsal and the GitHub push remaining). Cards carry an owner, sprint, due date, component label and checklist; meeting cards record each review. Git follows the same plan: one logical commit per step (scaffold; contracts and common package; each service; web app; tests and CI; documentation; tool outputs; presentation).

---

# 3. Components and interfaces

## 3.1 Interface conventions

Each component publishes one or more **named interfaces**. A provided interface is a REST resource group (OpenAPI) or, for the worker, a consumed event channel (AsyncAPI); a required interface is another component's published interface. Names are stable and appear in the component diagram, this report and the code comments:

`IAuth`, `IUserDir`, `IAlbums`, `IAlbumFacts`, `IUploads`, `IPhotoFacts`, `INotifications`, `IReports`, `IPayments`, `IEventBus`, `IObjectStore`, `IEmail`, `IPayProvider`.

Rules that apply to every interface:

- JSON over HTTP; errors use one envelope `{ error: { code, message, details? } }`.
- User-facing routes require `Authorization: Bearer <JWT>`; guests may call public album and share routes through `optionalAuth`.
- Routes under `/internal/*` are for other components only: they require `x-internal-key: $INTERNAL_API_KEY` and are excluded from the browser client.
- Request bodies, responses and event payloads are typed once in `packages/contracts` and described in OpenAPI/AsyncAPI. The integration suite validates live responses against those schemas.
- A component owns its tables. `IAlbumFacts` and `IPhotoFacts` exist so that other components never read `Album` or `Photo` rows directly.

## 3.2 Component catalogue

| Component (port) | Responsibility and owned table | Provides | Requires |
| --- | --- | --- | --- |
| **Auth** (`:4010`) | Registers and authenticates users, issues and verifies sessions, exposes the user directory, changes roles, owns each account's `tier` (`FREE`/`PREMIUM`) and `premiumSince`, and applies tier upgrades for the payment component. Owns `User`. | `IAuth` (`/auth/*`, `/users`), `IUserDir` (`/internal/users/*`, including `PATCH /internal/users/{id}/tier`) | PostgreSQL only; root of the dependency graph |
| **Album & Sharing** (`:4011`) | Album lifecycle, share links, guest comments and album following; authority on album metadata, visibility, the Free 10-album cap and follower lists. Owns `Album`, `ShareLink`, `Comment`, `AlbumFollow`. | `IAlbums` (`/albums/*` including `/albums/following`, `/albums/usage`, `/albums/{id}/follow`, public listing, QR PNG, comments), `IAlbumFacts` (`/internal/albums/*`, including followers and owner tier) | `IPhotoFacts`, `IUserDir`, `IEventBus` |
| **Upload & Storage Facade** (`:4012`) | Accepts photo bytes, validates them, enforces the Free 500-photo-per-album cap using the owner tier, stores originals through the storage port, keeps photo metadata and serves files by capability key. Owns `Photo`. | `IUploads` (`POST /albums/{id}/photos`, `DELETE /photos/{id}`, `GET /files/{key}`), `IPhotoFacts` | `IAlbumFacts` (ownership and owner tier), `IObjectStore`, `IEventBus` |
| **Image Worker** (`:4013`) | Turns an uploaded original into a 480 px thumbnail and a 1280 px medium WebP without blocking the upload. Owns no table. | Consumer of `IPhotoJobs` (`gallery.photo.uploaded`); publishes `gallery.photo.processed`; `GET /health` | `IPhotoFacts`, `IObjectStore`, `IEventBus` |
| **Notification** (`:4014`) | Converts domain events into a per-user in-app inbox and, when an address is known, an e-mail; fans `photo.processed` out to album followers. Owns `Notification`. | `INotifications` (`/notifications/*`) | `IEventBus`, `IEmail`, `IAlbumFacts` (album title and followers) |
| **Report Management** (`:4015`) | Records views and downloads, produces the filtered gallery report and PDF/Excel exports. Owns `ActivityEvent`. | `IReports` (`POST /events`, `/reports/gallery`, `/reports/gallery/export`, `/reports/gallery/options`) | `IAlbumFacts`, `IPhotoFacts` |
| **Payment Adapter** (`:4016`) | Publishes the Premium plan price and limits, records subscription payments and delegates checkout to a provider behind a port; upgrades the account tier on success. Owns `Payment`. | `IPayments` (`/payments/plan`, `/payments`, `/payments/{id}`, `/payments/{id}/confirm`) | `IUserDir` (account and tier upgrade), `IPayProvider`, `IEventBus` |
| **Web Application** (`:3000`) | Owner, follower, guest and administrator UI, including `/account`, `/following`, invitation-link entry and `/checkout/<id>`. Holds the JWT in `localStorage` and calls the public interfaces directly. Owns no data. | No API; a component in the deployment view | `IAuth`, `IAlbums`, `IUploads`, `INotifications`, `IReports`, `IPayments` |

The catalogue is deliberately compact; every route, schema and error code is in the six OpenAPI files, and the full consumer/provider matrix is in the README. Two design rules are worth stating. First, the web client is thin: the same interfaces serve it, the integration tests and any future client. Second, the worker has no table and no synchronous API beyond health, so its only contract is the two event channels it consumes and publishes.

## 3.3 Events

Events use an envelope with `id`, `type`, `version: 1`, `occurredAt` and a typed payload. `packages/contracts` defines the payloads; `packages/common/src/events.ts` holds the routing table and the BullMQ implementation.

| Channel (all prefixed `gallery.`) | Producer | Consumers | Payload (essential fields) | Effect |
| --- | --- | --- | --- | --- |
| `photo.uploaded` | Upload | Image worker | `photoId`, `albumId`, `ownerId`, `storageKey`, `originalName`, `mimeType` | decode, resize, write variants, mark `READY` |
| `photo.processed` | Worker | Notification | `photoId`, `albumId`, `ownerId`, `status`, `width`, `height` | "photos ready" or "processing failed" to the owner; on `READY`, `album.new_photo` to every follower except the owner |
| `album.shared` | Album | Notification | `albumId`, `ownerId`, `recipientEmail?`, `token`, `expiresAt?` | notify owner; e-mail the recipient if given |
| `comment.created` | Album | Notification | `albumId`, `ownerId`, `authorName`, `body` | notify the album owner |
| `payment.succeeded` | Payment | Notification | `paymentId`, `userId`, `plan`, `amountCents`, `currency` | Premium receipt to the subscriber |

The upload → thumbnail → notification scenario is shown in the workflow-2 diagram (`docs/diagrams/workflow-2-component-interaction.svg`, `.drawio` and PNG). It makes the synchronous/asynchronous boundary explicit: the upload returns 201 with `PENDING` before any thumbnail exists, and the browser later receives the thumbnail URL. The same sequence names the HTTP calls and queue names used by the integration tests.

## 3.4 Contracts in the repository

The repository publishes **six OpenAPI 3.0.3** documents (Auth 10 paths, Album 19, Upload 7, Notification 6, Report 5, Payment 5 — 52 paths in total) and **one AsyncAPI 2.6.0** document (5 channels, 2 queues, 5 messages). Shared schemas cover DTOs, the error envelope (including the `402 PREMIUM_REQUIRED` details), roles and pagination. `npm run validate:contracts` parses all seven files, resolves every `$ref` and checks required fields; the last run reported **6 OpenAPI + 1 AsyncAPI valid, 252 internal references resolved**. The integration suite goes further and validates each live response against the OpenAPI schema for the route that produced it, including error responses, so a contract cannot drift from the implementation silently.

---

# 4. Common features

The four shared features are separate components with their own interfaces, tables and tests. This section describes the behaviour every project must include and points to the evidence.

## 4.1 Notification component

The notification component subscribes to the mediated event bus with its own queue, `gallery.queue.notification`. `CONSUMERS` and `ROUTING` in `packages/common/src/events.ts` make the subscription explicit: `photo.processed`, `album.shared`, `comment.created` and `payment.succeeded` route to the notification queue, while `photo.uploaded` routes to the image queue. Publishing uses a deterministic job id per queue (`<event id>::<consumer>`), so a retried publish does not duplicate a job.

Each event is rendered by a pure template in `services/notification/src/messages.ts` into an in-app row (type, title, body, metadata, `readAt = null`) and, when an e-mail address is known, into an e-mail. The inbox is served by `INotifications`: unread count, paged list, per-notification read and read-all. `MAIL_TRANSPORT` selects `console` for tests or `smtp` for MailHog (`:8025`) in Compose. A share invitation to a person without an account becomes an e-mail-only notification keyed by address, which is why `userId` is optional.

**Follow notifications.** When a `photo.processed` event carries `status: READY`, the handler asks `IAlbumFacts` for `GET /internal/albums/{id}/followers` and writes an in-app-only `album.new_photo` row (`email: null`, metadata `{ albumId, albumTitle, photoId, follow: true }`) for every follower except the owner. The owner still receives the normal `photo.ready` row. The web inbox turns `album.new_photo` into a link to `/following`, where the follower can reopen the album using the stored invitation token for private albums. No follower e-mails are sent, so an album owner's follower list is never exposed to other users.

**Templates covered:** `photo.ready`, `photo.failed`, `album.shared` (owner and recipient), `comment.created`, `payment.succeeded` (Premium receipt) and `album.new_photo` (follower). The photo templates resolve the album title through `IAlbumFacts`, so the album component never pushes notification content itself. **Evidence:** 12 unit tests on templates, integration tests for owner/admin notifications after upload, follower notification on a new photo in a followed private album, and the notification page in the demo.

## 4.2 Report management component

The web client posts a `VIEW` event when a public album page is opened and a `DOWNLOAD` event when a file is saved. `POST /events` returns **202 Accepted**: recording must not slow the guest experience, and the write is a single insert into `ActivityEvent`. The type is validated against `VIEW`/`DOWNLOAD`, and the album is checked through `IAlbumFacts` before the row is stored.

`GET /reports/gallery` accepts `from`, `to`, `purpose` and `albumId`. The component loads its own events, asks album for matching album facts and upload for photo counts and storage bytes, then aggregates totals, by album, by purpose and by day. Filters are validated before any lookup (`from > to` → 400), and an unknown album id → 404. `GET /reports/gallery/options` returns the albums and purposes available to the current user so the UI can build the filters without guessing. The `/reports` page shows the filter bar, four totals, per-album rows and two export buttons; administrators see every owner's albums, owners see their own.

`GET /reports/gallery/export?format=pdf|xlsx` renders the same filtered report with pdfkit or ExcelJS. The PDF is a print-ready summary with the filter line, totals and per-album table; the workbook contains the summary and one row per album. Both are generated in memory and streamed with a filename, so no temporary files need cleaning up. **Evidence:** 12 unit tests for filtering and aggregation, integration checks for the JSON report, both exports and the 400/404 rules.

## 4.3 Payment integration (optional for P11)

P11 lists payment as optional (originally photo prints); the project uses the payment component for the **Premium subscription** instead, which gives the Free-tier limits a real upgrade path and exercises a second replaceable adapter and a second event consumer. It is a **sandbox/mock only** component; no real money moves and no card data is collected.

`GET /payments/plan` is public and returns `{ plan: 'PREMIUM', priceCents, currency, limits: { freeAlbums: 10, freePhotosPerAlbum: 500 } }`, all read from server-side environment variables (`PREMIUM_PRICE_CENTS`, `PREMIUM_PRICE_CURRENCY`, `FREE_ALBUM_LIMIT`, `FREE_PHOTOS_PER_ALBUM`). A signed-in owner on the Free tier opens `/account`, sees usage from `GET /albums/usage` and starts an upgrade. `POST /payments` (body `{ plan: 'PREMIUM' }` or empty, defaulting to Premium) checks the account through `IUserDir`, refuses with **409 Conflict** if it is already Premium, records the amount from configuration and asks the configured provider for a checkout URL. The payment is stored as `PENDING`, and the browser is sent to `/checkout/<paymentId>` on the web app.

`POST /payments/{id}/confirm` is idempotent: a `PENDING` payment is confirmed with the provider, the payment component first calls `PATCH /internal/users/{ownerId}/tier` to set `PREMIUM` and `premiumSince` in the auth component, marks the payment `SUCCEEDED` with `paidAt`, and publishes `gallery.payment.succeeded` with `{ paymentId, userId, plan, amountCents, currency }`. A repeated confirm returns the same `SUCCEEDED` payment without charging again or re-upgrading. The notification component turns the event into a "Premium plan active" in-app receipt; `GET /payments` and `GET /payments/{id}` expose only the caller's own payments (another user's id returns 403).

`PAYMENT_PROVIDER=mock` (default) returns a local checkout URL and confirms immediately, so the demo and tests need no network. `PAYMENT_PROVIDER=chapa` uses the Chapa sandbox with `CHAPA_SECRET_KEY`; the adapter maps the provider response into the same `PaymentDto`, so the rest of the system is unchanged. Five unit tests cover the plan/pricing rules, and the integration suite exercises the mock checkout, confirmation, 409 duplicate purchase, receipt notification and the upgrade of `GET /auth/me` to `PREMIUM`.

The matching limit rules live in `packages/common/src/limits.ts` and are shared by the album and upload components: `canCreateAlbum(tier, ownedAlbums)` decides whether `POST /albums` may create another album (10 on Free), and `canUploadPhotos(tier, existingPhotos, incomingFiles)` decides whether a batch can be accepted (500 on Free). Both reject with HTTP **402 `PREMIUM_REQUIRED`** and `details: { resource, limit, tier: 'FREE', upgrade: '/account' }`; the upload component rejects the whole batch before storing any object, and the web UI renders an explicit "Upgrade to Premium" link to `/account`.

## 4.4 Authentication and roles

`POST /auth/register` accepts an e-mail, display name and password (minimum length enforced by Zod) and hashes the password with bcrypt; self-service registration can only create `OWNER` or `VIEWER`, never `ADMIN`. `POST /auth/login` verifies the hash and returns `{ token, user }`; `GET /auth/me` returns the current user, including `tier` (`FREE` by default) and `premiumSince`; `GET /auth/optional` lets a public album page personalise itself without failing for guests. `GET /users` and `PATCH /users/{id}` are administrator-only. `PATCH /internal/users/{id}/tier` is the service-to-service route the payment component calls after a confirmed Premium purchase; it requires `x-internal-key` and is the only way a tier changes in normal operation. JWTs are signed with HS256 using `JWT_SECRET`, expire after `JWT_EXPIRES_IN` (7 days by default) and carry `sub`, `email` and `role`. Every component verifies the token locally with `requireAuth`, so there is no session table and no per-request call to auth. `optionalAuth` attaches the user when a token is present and continues anonymously otherwise, which is how guests comment through a share token.

The roles are `ADMIN`, `OWNER` and `VIEWER`. Role checks are guards (`requireRole`) plus ownership checks inside the component that owns the resource. Upload asks `IAlbumFacts` whether the caller owns the album and which tier the owner has before accepting bytes; album creation asks `IUserDir` for the caller's tier and counts owned albums; report scopes the query to the caller's albums unless the role is `ADMIN`; the web `/admin` page is shown only to administrators. Authentication is isolated in one component, so the rest of the system does not repeat password or hashing logic, and `IUserDir` lets other components resolve a user id without exposing hashes. The account chip in the web header (name + `FREE`/`PREMIUM`) links to `/account`, which shows the plan, usage, limits and upgrade button.

**Trade-offs.** The shared secret means any holder can mint a token. For a course deployment this is acceptable and documented; production would use asymmetric signing or an identity provider. The web client stores the token in `localStorage`, which keeps the demo simple but is documented as a hardening point (httpOnly cookie plus CSRF in production). A subscription has no expiry or renewal in this prototype: `tier` stays `PREMIUM` once set.

## 4.5 Shared-feature checklist

| Requirement | Component | Interface | Demo |
| --- | --- | --- | --- |
| Notification by events (in-app and e-mail, follower new-photo alerts) | Notification | `INotifications` (5 event channels consumed) | upload, share, comment, pay → inbox; follow → new photo notification |
| Report with filters and PDF/Excel export | Report Management | `IReports` | `/reports` → filter → PDF/XLSX |
| Payment adapter with sandbox/mock | Payment Adapter | `IPayments` (`plan`, `payment.succeeded`) | `/account` → `/checkout/<id>` → confirm → tier `PREMIUM` |
| Authentication with three roles and subscription tier | Auth | `IAuth`, `IUserDir` (incl. tier update) | owner vs viewer vs admin; Free limits vs Premium |
| Following and invitation-link access | Album & Sharing | `IAlbums` (follow, following, usage) | invite link → follow → `/following` → unfollow |

---

# 5. How the Section 5 requirements are met

## 5.1 At least five components with responsibilities and interfaces

The system has **eight deployable applications**: seven backend components with clear responsibilities and provided/required interfaces (Section 3.2), plus the web client. The reused components (event bus, object storage, e-mail adapter, payment provider) appear in Figure 2 and are evaluated in 5.4. Every backend component owns at least one table or, for the worker, no table and one asynchronous responsibility; each has its own image and port (4010–4016, plus 3000), so the boundaries are deployment boundaries and not just folders.

## 5.2 UML component diagram with ball-and-socket notation

Figure 2 is the complete component diagram. A ball is a provided interface, a socket a required interface, and the ball-in-socket pairs name the interface. The shared platform note states that the database is shared as infrastructure but each table has one owner, and all cross-component data travels through the interfaces above. The diagram is generated from `scripts/diagrams/component.mjs` and exists as SVG, `.drawio` and PNG.

## 5.3 Interface contracts with a standard notation

All six REST components have an **OpenAPI 3.0.3** document with shared schemas for DTOs, errors, roles and pagination; all asynchronous interaction is in one **AsyncAPI 2.6.0** document with five channels, five message types and two Redis/BullMQ queues. The TypeScript DTOs in `packages/contracts` are the single source of truth for the services, web client and tests. Enforcement has three layers:

1. `npm run validate:contracts` parses the YAML, resolves every reference (252 on the last run) and fails on a broken `$ref` or missing required field.
2. The integration suite validates every live response against the schema of the route that produced it (`tests/integration/contract.ts`), including 401/403/402/409/404 responses.
3. The AsyncAPI file is checked against the routing table: channels, payload types and consumers must match `EVENT_CHANNELS` and `ROUTING`.

A renamed field or removed property therefore breaks the build instead of silently drifting from the documents.

## 5.4 Reuse and justification (Chapter 5 criteria)

The project integrates existing components and libraries rather than re-implementing them, evaluated with the Chapter 5 criteria: **functional fit, quality attributes, licensing and cost, maturity and community, integration effort, and replaceability**.

| Reused component | Role | Evaluation and justification |
| --- | --- | --- |
| **sharp / libvips** | Decode, resize, WebP encode in the worker | Exact functional fit (EXIF rotation, many formats, 480/1280 variants), much faster than pure-JS decoders when ten photos arrive at once. Apache-2.0, very active, native Linux prebuilds. Wrapped in `processor.ts`, so an image API can replace it. |
| **MinIO (S3 API)** | Object storage behind `IObjectStore` | Keeps binaries out of PostgreSQL and gives a standard API. The same adapter works with AWS S3 by changing `S3_ENDPOINT`; self-hosting costs nothing. The SDK is mature and path-style access is one flag. |
| **Redis 7 + BullMQ** | Mediated event bus and per-consumer queues | Durable queues, three attempts with exponential backoff, delayed jobs and independent consumer rates with a small footprint. It is a job queue, not a full broker: topic fan-out uses an explicit routing table, enough for two consumers and documented as a trade-off. RabbitMQ or Kafka would replace `publishEvent`/`createConsumer` without touching component code. |
| **Express, Zod, Prisma** | HTTP layer, validation, persistence | Minimal and well understood; Zod schemas are reused by unit tests, and Prisma provides typed queries and reviewable migrations. Prisma is confined to `packages/db`. |
| **pdfkit, ExcelJS** | PDF and Excel exports | Direct control over layout and cell types, no headless browser for PDFs, permissive licences. Wrapped in `export.ts` so the format can change without touching aggregation. |
| **qrcode, bcryptjs, jsonwebtoken, Nodemailer, multer, Next.js** | QR PNG, hashing, JWT, SMTP, multipart parsing, web UI | Each is the de-facto library for its task, small, and hidden behind a thin adapter. Re-implementing hashing or JWT would be a security risk, not a learning gain. |

Reuse reduces risk for commodity, security-sensitive or format-heavy work and keeps effort on component design, contracts and integration. The cost is dependency management and a few documented mismatches (BullMQ's routing model, the MinIO image), both accepted with a mitigation.

## 5.5 Composition style and integration pattern

**Composition style: hierarchical plus event-driven.** Read paths are hierarchical: the web calls one component, which may call another through a fact interface to assemble a response (album detail asks upload for photo summaries; the report asks album and upload for facts). Write side effects are event-driven: upload, album and payment publish domain events and do not know who consumes them.

**Integration pattern: mediated, loose coupling for events; direct synchronous calls only for queries that must answer the current request.** Producers publish to a channel, `ROUTING` decides which consumer queues receive it, and consumers subscribe to their own queue. A producer never holds a reference to a consumer, so adding a third consumer (for example an audit service) is a routing-table change, not a producer change.

| Interaction | Mechanism | Coupling |
| --- | --- | --- |
| Browser → components | REST/JSON with JWT | Contract coupling only (OpenAPI) |
| Component → component reads | REST through `/internal/*` fact interfaces | Interface coupling; no shared tables |
| Component → consumer side effects | Domain events through BullMQ | Loose: producer knows a channel name, not a consumer |
| Component → infrastructure | Ports (`IObjectStore`, `IEmail`, `IPayProvider`) | Replaceable adapters |
| Data ownership | One component per table | No cross-component SQL |

**Failure handling.** Publishing is best-effort on the synchronous path: the event is written after the record is persisted, with a 4-second cap so an upload never hangs; a lost event leaves the photo visibly `PENDING`. BullMQ retries a failed job three times with exponential backoff. The worker is idempotent (a `READY` photo is skipped), and deterministic job ids prevent duplicate notifications. A decode failure is terminal: the worker marks the photo `FAILED` and publishes `photo.failed`, which the inbox shows rather than retrying forever. For Premium purchase, the tier upgrade through auth happens before the payment is marked `SUCCEEDED`; a failed upgrade leaves the payment `PENDING` so the buyer can retry confirmation, and a repeated confirm returns the same success without charging twice. One PostgreSQL instance is simpler to run but is a single point of failure; a shared JWT secret means any component could mint a token. The `callService` helper has a timeout and maps downstream errors, but there is no circuit breaker yet. These are documented limitations, not hidden assumptions. The data flow is drawn in `docs/diagrams/workflow-3-data-flow.svg`.

## 5.6 Packaging and deployment

**One image per deployable component.** `docker/Dockerfile` is parameterised with `ARG SERVICE`: it copies the workspace manifests, runs `npm ci`, builds with TypeScript and starts `npx tsx $SERVICE/src/index.ts` on `PORT`. The CI matrix builds the seven services with different `SERVICE` values, so one Dockerfile produces eight images. `apps/web/Dockerfile` builds the Next.js app and starts `next start` on port 3000. Both images run on Alpine Node 22 and expose a healthcheck using busybox `wget`.

**One command runs the system.** `docker-compose.yml` defines four infrastructure containers (PostgreSQL 16, Redis 7, MinIO, MailHog), a one-shot `migrate` job that runs `prisma migrate deploy`, an optional `seed` job behind the `seed` profile, the seven components and the web app. Startup is gated by health checks on `postgres`, `redis`, `minio` and a successful migration. Named volumes `pgdata` and `miniodata` keep data across restarts. The deployment diagram (`docs/diagrams/deployment-diagram.svg`) shows the host, network, containers, ports and volumes.

**CI/CD.** On every push and pull request, `quality` runs typecheck, contract validation, 70 unit tests and a compose validation. `integration` then starts PostgreSQL and Redis service containers, applies migrations, seeds data, boots the seven components and runs the 15 integration and contract tests. In parallel, `docker` builds the eight images with Buildx and the GitHub Actions cache, without pushing them. A failing step blocks the merge, and the integration job prints the component log on failure. The pipeline is drawn in `docs/diagrams/workflow-4-deployment-cicd.svg`, and the deployment view in `docs/diagrams/deployment-diagram.svg`.

## 5.7 Testing

The test strategy follows the component boundaries: pure logic is unit-tested without infrastructure; integration tests run the real components against PostgreSQL and Redis; contract validation checks both the documents and the live responses.

| Level | Tool | Scope | Result |
| --- | --- | --- | --- |
| Unit | Vitest | Password hashing, Free-tier limits, schemas, mappings, templates, report aggregation, pricing, image processor | **70 tests in 9 files across 8 workspaces**, all passing |
| Contract documents | Custom validator + AJV | 6 OpenAPI files, 1 AsyncAPI file, all `$ref`s and required fields | **valid, 252 references resolved** |
| Integration / contract | Vitest + Supertest | Upload → thumbnail → share → comment → follow/invite → new-photo notification → unfollow → notifications → report exports → Premium plan/checkout/upgrade → 10-album and 500-photo cap → access control; every response validated against OpenAPI | **15 tests, all passing against seven live components** |
| Smoke | `scripts/smoke.mjs` | Live checks across six HTTP components, including invitation following and a temporary Free-tier owner that hits the 10-album cap, upgrades to Premium and is cleaned up | **45 checks passed** |
| Build | `npm run typecheck`, `npm run build -w @gallery/web` | Strict TypeScript in every workspace and the Next.js production build | clean |

**Traceability of the P11 features and extensions to tests:**

| Feature | Components exercised | Tests |
| --- | --- | --- |
| Upload by purpose with thumbnails | Album, Upload, Worker, Object storage, Event bus | upload validation, thumbnail magic bytes and width ≤ 480, medium variant, `READY` status, 415/413 limits |
| Public / private / expiring links and QR | Album | public listing, token access, expiry → 410, revocation, QR PNG signature, guest comment |
| Notifications | Notification, Event bus, Mail adapter | owner and admin notifications after upload, comment notification, follower `album.new_photo` for a new photo in a followed private album, owner exclusion, inbox read/read-all, unread count |
| Gallery report | Report, Album, Upload | filters (date/purpose/album), totals, PDF and XLSX content type and non-empty body, 400/404 rules, admin scope |
| Premium and Free limits | Auth, Album, Upload, Payment, Notification | plan endpoint and price, 402 `PREMIUM_REQUIRED` on the 11th album, 402 on batch 501 before storing anything, mock checkout, idempotent confirm, tier upgrade in `auth/me`, duplicate purchase 409, payment receipt notification, Premium lifts both caps, 403 on another user's payment |
| Following albums | Album, Notification | private album refuses direct follow (403), owner cannot follow own album (400), follow via invitation link (201), stored invitation URL in `/albums/following`, public album direct follow, new-photo notification, unfollow (204) |
| Shared features | Auth, Payment | register/login/me, viewer vs owner vs admin guards, role change, mock payment, Chapa adapter selection, pricing |

The integration suite is deliberately scenario-based: it performs the same flow a demonstrator performs, plus the limit and Premium flows, so a green run is also a rehearsal of the live demo.

---

# References

1. SWEG5107 Software Component Design lecture notes, Addis Ababa Science and Technology University, 2026, especially Chapter 5 (component reuse and evaluation criteria).
2. SWEG5107 Group Project Assignment, 5th Year Software Engineering, deadline 18 December 2026 (project option P11).
3. OpenAPI Specification 3.0.3, https://spec.openapis.org/oas/v3.0.3
4. AsyncAPI Specification 2.6.0, https://www.asyncapi.com/docs/reference/specification/v2.6.0
5. Docker Compose file reference, https://docs.docker.com/compose/compose-file/
6. GitHub Actions documentation, https://docs.github.com/actions
7. sharp (libvips) documentation, https://sharp.pixelplumbing.com/
8. MinIO object storage, https://min.io/docs/minio/linux/index.html
9. BullMQ documentation, https://docs.bullmq.io/
10. Prisma ORM documentation, https://www.prisma.io/docs
11. Next.js documentation, https://nextjs.org/docs
12. pandas documentation, https://pandas.pydata.org/docs/
13. NumPy documentation, https://numpy.org/doc/
14. matplotlib documentation, https://matplotlib.org/stable/
15. diagrams.net / draw.io, https://www.diagrams.net/
16. Trello guide, https://trello.com/guide
17. Chapa sandbox API documentation, https://developer.chapa.co/
