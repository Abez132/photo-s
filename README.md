# Photo Gallery System (P11)

Component-based photo gallery for exhibitions, weddings, friends, and individual or group photos.
Album owners upload photos, the system generates thumbnails automatically, albums are shared publicly, privately or through expiring links and QR codes, visitors can follow an album through an invitation link or a public album page, subscribers receive notifications when new photos are added, and every view and download is counted in a gallery report. Accounts are on a **Free tier** (up to 10 albums and 500 photos per album); a **Premium subscription** (mock or sandbox payment only) lifts both caps.

**Course:** SWEG5107 — Software Component Design · 5th Year Software Engineering · Addis Ababa Science and Technology University
**Deadline:** 18 December 2026 · **Project option:** P11 · **Assigned mark weight:** 30

| Deliverable | Where |
| --- | --- |
| 1. Documentation (5 sections) | [`docs/Project-Report.pdf`](docs/Project-Report.pdf) · [`docs/Project-Report.md`](docs/Project-Report.md) |
| 2. GitHub repository (code, compose, tests, Actions) | this repository · [`.github/workflows/ci.yml`](.github/workflows/ci.yml) |
| 3. Tool plan and tool outputs | [Section: Tools and tool outputs](#tools-and-tool-outputs) · [`docs/tools/`](docs/tools/) |
| 4. Presentation and live demo | [`docs/presentation/index.html`](docs/presentation/index.html) · [`docs/presentation/speaker-notes.md`](docs/presentation/speaker-notes.md) · [`docs/presentation/demo-script.md`](docs/presentation/demo-script.md) |

> **Before submission:** replace the placeholders `[Member 1]`…`[Member 5]`, `[GitHub organisation]` and `[presentation date]` with the real details, and rewrite the git commit authors to the real students (see [Team](#team) and [Git history](#git-history)).

---

## Table of contents

1. [What the system does](#what-the-system-does)
2. [Architecture](#architecture)
3. [Components and interfaces](#components-and-interfaces)
4. [Quick start — Docker Compose](#quick-start--docker-compose)
5. [Local development](#local-development)
6. [Configuration](#configuration)
7. [Tests and contracts](#tests-and-contracts)
8. [Continuous integration](#continuous-integration)
9. [Scripts](#scripts)
10. [Project structure](#project-structure)
11. [Tools and tool outputs](#tools-and-tool-outputs)
12. [Presentation and live demo](#presentation-and-live-demo)
13. [Security notes and limitations](#security-notes-and-limitations)
14. [Team](#team)

---

## What the system does

P11 has four key features; each is implemented end to end and traced to components and tests.

| # | P11 key feature | How it works | Main components |
| --- | --- | --- | --- |
| 1 | Upload photos into albums by purpose (exhibition, wedding, friends, individual, group) with automatic thumbnails | Owner creates an album with a purpose and visibility, uploads up to 10 images per request (JPEG/PNG/WebP/GIF/AVIF, ≤ 15 MB each). The original is stored in object storage, the photo row is saved as `PENDING`, and a `gallery.photo.uploaded` event triggers the image worker, which produces a 480 px thumbnail and a 1280 px medium WebP. | Album & Sharing, Upload & Storage Facade, Image Worker, Object Storage, Event Bus |
| 2 | Share albums as public, private or expiring links and QR codes | Albums are `PUBLIC` (listed publicly) or `PRIVATE` (owner and administrators only). The owner creates share links with optional expiry and revocation, downloads a QR code PNG, and can e-mail invitations. Guests open `/s/<token>` without an account. Invitation links can also be pasted into the home, dashboard or Following page to open the album. | Album & Sharing |
| 3 | Notifications for new photos, shares and comments | Domain events (`photo.processed`, `photo.failed`, `album.shared`, `comment.created`, `payment.succeeded`) are consumed by the notification component, which writes in-app notifications and sends e-mail when an address is known. When a photo becomes `READY`, every follower of the album gets an in-app `album.new_photo` notification pointing to `/following` (the owner gets `photo.ready` instead). | Notification, Event Bus, E-mail Adapter, Album & Sharing |
| 4 | Gallery report: views, downloads and storage used | Public views and downloads are recorded as `VIEW` / `DOWNLOAD` events. The report component aggregates them with album facts and photo storage facts, filtered by date range, purpose and album, and exports PDF and Excel files. | Report Management, Album & Sharing, Upload & Storage Facade |
| 5 | Premium subscription, account page and Free-tier limits | Every account has a `tier` (`FREE` default, `PREMIUM`) shown in the account chip and on `/account` with usage and upgrade link. The 11th album and any photo batch that would exceed 500 photos in one album are refused with HTTP 402 `PREMIUM_REQUIRED` (`details.upgrade = /account`). `/checkout/<id>` completes a mock/sandbox Premium payment, after which the payment component upgrades the account through auth's internal tier route. | Auth, Album & Sharing, Upload & Storage Facade, Payment Adapter, Notification |
| 6 | Following albums | Signed-in users follow a `PUBLIC` album directly, or a `PRIVATE` album only through one of its invitation links (`/public/share-links/:token/follow`). The follow stores the invitation token so the private album stays reachable from `/following`; unfollowing is always available. | Album & Sharing, Notification |

Shared features required for every project are separate components: **Notification**, **Report Management**, **Payment Adapter** (Premium subscription checkout, mock provider by default with a Chapa sandbox adapter; no real money or card data) and **Auth** (login with three roles: `ADMIN`, `OWNER`, `VIEWER`).

## Architecture

![UML component diagram](docs/diagrams/component-diagram.svg)

*Editable source: [`docs/diagrams/component-diagram.drawio`](docs/diagrams/component-diagram.drawio) · PNG: [`docs/diagrams/png/component-diagram.png`](docs/diagrams/png/component-diagram.png). All six design figures are generated by `npm run diagrams` (see [`docs/diagrams/README.md`](docs/diagrams/README.md)).*

- **Seven deployable backend components** (Node.js 22, TypeScript, Express) plus a **Next.js 15 web client**.
- **One PostgreSQL 16 database**, but **each table has exactly one owning component**. No component reads another component's tables; cross-component data travels through the published interfaces (REST and events).
- **Mediated event-driven integration** through a reused event bus (Redis 7 + BullMQ) with an explicit routing table in [`packages/common/src/events.ts`](packages/common/src/events.ts).
- **Ports and adapters** for the replaceable third-party dependencies: `StoragePort` (`s3` → MinIO or `local` filesystem), `PaymentPort` (`mock` or `chapa` sandbox), `EmailPort` (`console` or `smtp` → MailHog).
- **Composition style:** hierarchical (orchestration of reads such as album details via `IAlbumFacts`/`IPhotoFacts`) combined with event-driven side effects. **Integration pattern:** mediated, loose coupling for asynchronous flows and direct synchronous calls only for queries that must answer the current request.
- Full reasoning, trade-offs and Chapter 5 reuse evaluation: [`docs/Project-Report.pdf`](docs/Project-Report.pdf) Sections 3 and 5.

## Components and interfaces

Every interface pair is named in the component diagram and specified in a machine-readable contract in [`packages/contracts/`](packages/contracts/).

| Component | Port | Owns (tables) | Provides | Requires |
| --- | --- | --- | --- | --- |
| **Auth** `services/auth` | 4010 | `User` | `IAuth` — register, login, current session, list users, change role · `IUserDir` (internal) — user lookup and Premium tier upgrades for other components | PostgreSQL only; depends on no other component |
| **Album & Sharing** `services/album` | 4011 | `Album`, `ShareLink`, `Comment`, `AlbumFollow` | `IAlbums` — albums (enforcing the Free 10-album cap), cover, share links, public listing/share page, QR PNG, comments, follow/unfollow, following list, account usage · `IAlbumFacts` (internal) — ownership, album facts, owner tier, follower list | `IPhotoFacts` (summaries, purge on delete) · `IUserDir` · `IEventBus` (`album.shared`, `comment.created`) |
| **Upload & Storage Facade** `services/upload` | 4012 | `Photo` | `IUploads` — photo upload (enforcing the Free 500-photo-per-album cap), photo delete, capability-key file delivery · `IPhotoFacts` (internal) — summaries, single photo, processed/failed callbacks | `IAlbumFacts` (ownership check and owner tier) · `IObjectStore` · `IEventBus` (`photo.uploaded`) |
| **Image Worker** `services/worker` | 4013 | none | consumes `IPhotoJobs` (`gallery.photo.uploaded`), emits `gallery.photo.processed` | `IPhotoFacts` (PATCH processed photo) · `IObjectStore` · `IEventBus` |
| **Notification** `services/notification` | 4014 | `Notification` | `INotifications` — inbox, unread count, stats, mark read / read all | `IEventBus` (5 channels) · `IEmail` · `IAlbumFacts` (album title and followers for new-photo notifications) |
| **Report Management** `services/report` | 4015 | `ActivityEvent` | `IReports` — record view/download event, filtered gallery report, PDF and Excel export, filter options | `IAlbumFacts` · `IPhotoFacts` |
| **Payment Adapter** `services/payment` | 4016 | `Payment` | `IPayments` — Premium plan, create subscription checkout, confirm checkout, list/detail | `IUserDir` (account and tier upgrade after payment) · `IPayProvider` · `IEventBus` (`payment.succeeded`) |
| **Web Application** `apps/web` | 3000 | — | browser UI for owners, followers, guests and administrators, including `/account`, `/following`, invitation-link entry and Premium `/checkout/<id>` | `IAuth`, `IAlbums`, `IUploads`, `INotifications`, `IReports`, `IPayments` |

**Reused third-party components**

| Reused component | Interface it provides | Why it was selected |
| --- | --- | --- |
| sharp / libvips | image decode, resize, WebP encode (inside the worker) | Native libvips speed and low memory; handles EXIF orientation and many input formats; actively maintained; MIT/Apache-2.0. |
| MinIO (S3 API) | `IObjectStore` through the AWS S3 SDK | De-facto self-hosted S3; the same adapter works against AWS S3; keeps large binaries out of PostgreSQL. |
| Redis + BullMQ | `IEventBus` (mediated publish/subscribe with per-consumer queues) | Durable per-consumer queues, retries with exponential backoff, delayed jobs and a small operational footprint; already needed for caching-style low-latency messaging. Trade-off vs RabbitMQ/Kafka documented in the report. |
| Express, Prisma, Zod, pdfkit, ExcelJS, qrcode, bcryptjs, jsonwebtoken, multer, Nodemailer, Next.js, React | web framework, ORM, validation, PDF, XLSX, QR, hashing, JWT, upload parsing, SMTP, UI | Mature, well-documented libraries with permissive licences and large communities; each sits behind a small adapter so it can be replaced. |

**Published contracts**

| Contract | File | Contents |
| --- | --- | --- |
| Auth | [`packages/contracts/openapi/auth.openapi.yaml`](packages/contracts/openapi/auth.openapi.yaml) | 10 paths |
| Album & Sharing | [`packages/contracts/openapi/album.openapi.yaml`](packages/contracts/openapi/album.openapi.yaml) | 19 paths |
| Upload | [`packages/contracts/openapi/upload.openapi.yaml`](packages/contracts/openapi/upload.openapi.yaml) | 7 paths |
| Notification | [`packages/contracts/openapi/notification.openapi.yaml`](packages/contracts/openapi/notification.openapi.yaml) | 6 paths |
| Report | [`packages/contracts/openapi/report.openapi.yaml`](packages/contracts/openapi/report.openapi.yaml) | 5 paths |
| Payment | [`packages/contracts/openapi/payment.openapi.yaml`](packages/contracts/openapi/payment.openapi.yaml) | 5 paths |
| Events | [`packages/contracts/asyncapi/gallery-events.asyncapi.yaml`](packages/contracts/asyncapi/gallery-events.asyncapi.yaml) | 5 channels: `gallery.photo.uploaded`, `gallery.photo.processed`, `gallery.album.shared`, `gallery.comment.created`, `gallery.payment.succeeded` |

The six OpenAPI files declare **52 paths** in total (including `/health` and the `/internal/*` interfaces) and share the error envelope used for `402 PREMIUM_REQUIRED`.

## Quick start — Docker Compose

**Prerequisites:** Docker Desktop or Docker Engine with Compose v2, 4 GB free RAM, 8 GB free disk, and ports `3000`, `4010–4016`, `5432`, `6379`, `9000`, `9001`, `1025`, `8025` free.

```bash
# 1. get the code
git clone https://github.com/[GitHub organisation]/photo-gallery-system.git
cd photo-gallery-system

# 2. build the eight images and start everything (migration runs automatically)
docker compose up --build -d

# 3. optional: load the demo accounts and three demo albums
docker compose --profile seed run --rm seed
```

| URL | What |
| --- | --- |
| http://localhost:3000 | Web application (owners, guests, administrators) |
| http://localhost:8025 | MailHog inbox — every e-mail the notification component sends |
| http://localhost:9001 | MinIO console (user `minioadmin`, password `minioadmin`) |
| http://localhost:4010/health … http://localhost:4016/health | Health of each component |

**Demo accounts** (created by `npm run db:seed`; all use password `Password123!`):

| Role | E-mail | What the account can do |
| --- | --- | --- |
| `ADMIN` | `admin@gallery.local` | Everything an owner can do, plus list all users, change roles, read every album and report, manage any album; starts on the Free tier |
| `OWNER` | `meron@gallery.local` | Owns three seeded albums (wedding, exhibition, friends); starts on the **Free** tier (10 albums / 500 photos per album), can upgrade to Premium on `/account`, uploads, shares, comments, follows albums, reports |
| `VIEWER` | `viewer@gallery.local` | Read-only account on the Free tier: cannot create albums or upload, but can open public albums, follow public albums or private albums through an invitation link, and receive `album.new_photo` notifications |

Check the deployment:

```bash
node scripts/smoke.mjs      # 45 live checks against the seven components and the web app
docker compose ps           # all containers healthy / exited 0 for migrate
docker compose down         # stop; add -v to also drop the pgdata and miniodata volumes
```

If you changed `NEXT_PUBLIC_*` URLs or want to rebuild a single component:

```bash
docker compose build --no-cache web
docker compose up -d web
```

## Local development

For working on the code without rebuilding containers (the way the project was developed):

```bash
# 1. install all npm workspaces and generate the Prisma client
npm install
npm run db:generate

# 2. start only the infrastructure containers
docker compose up -d postgres redis minio mailhog

# 3. copy the environment file (defaults match the compose ports)
copy .env.example .env          # macOS / Linux: cp .env.example .env
#    set STORAGE_DRIVER=local if you prefer the filesystem adapter over MinIO,
#    and MAIL_TRANSPORT=console to print e-mails to the terminal

# 4. create the schema and seed demo data
npx prisma migrate deploy --schema packages/db/prisma/schema.prisma
npm run db:seed

# 5. start the seven components (each prints its own port and PID)
npm run dev
#    or a subset: node scripts/dev.mjs auth album upload worker notify report payment

# 6. in a second terminal, start the Next.js web app
npm run dev -w @gallery/web     # http://localhost:3000
```

| Port | Service | URL |
| --- | --- | --- |
| 4010 | auth | http://localhost:4010/health |
| 4011 | album | http://localhost:4011/health |
| 4012 | upload | http://localhost:4012/health |
| 4013 | worker | http://localhost:4013/health |
| 4014 | notification | http://localhost:4014/health |
| 4015 | report | http://localhost:4015/health |
| 4016 | payment | http://localhost:4016/health |
| 3000 | web | http://localhost:3000 |

## Configuration

All settings have safe local defaults; copy `.env.example` to `.env` to change them (the file is git-ignored). The compose stack sets production-style values directly in `docker-compose.yml`.

| Variable | Default | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | `postgresql://gallery:gallery@localhost:5432/gallery?schema=public` | PostgreSQL connection used by every component for its own tables |
| `REDIS_URL` | `redis://localhost:6379` | Redis connection for the event bus (BullMQ) |
| `JWT_SECRET` | local placeholder | Shared HMAC secret used to sign and verify session tokens — **change before any real deployment** |
| `JWT_EXPIRES_IN` | `7d` | Session lifetime |
| `INTERNAL_API_KEY` | `local-internal-key` | Sent by components in `x-internal-key` on every `/internal/*` call; guards interfaces that are not meant for browsers |
| `*_SERVICE_URL` | `http://localhost:40xx` | Addresses used for component-to-component calls |
| `PUBLIC_WEB_URL`, `PUBLIC_ALBUM_URL`, `PUBLIC_UPLOAD_URL`, `PUBLIC_REPORT_URL` | `http://localhost:3000/4011/4012/4015` | Base URLs placed in e-mails, checkout links and image links |
| `STORAGE_DRIVER` | `s3` | `s3` for MinIO or any S3-compatible store; `local` for the filesystem fallback |
| `S3_ENDPOINT`, `S3_REGION`, `S3_BUCKET`, `S3_ACCESS_KEY`, `S3_SECRET_KEY`, `S3_FORCE_PATH_STYLE` | MinIO defaults | Object storage adapter; the bucket is created on first use |
| `LOCAL_STORAGE_DIR` | `./data/uploads` | Directory used when `STORAGE_DRIVER=local` |
| `MAIL_TRANSPORT` | `console` | `console` prints e-mails to stdout; `smtp` sends them through `SMTP_URL` (MailHog in compose) |
| `PAYMENT_PROVIDER` | `mock` | `mock` completes the Premium checkout locally with no network; `chapa` calls the Chapa **sandbox** with `CHAPA_SECRET_KEY` (never real money) |
| `FREE_ALBUM_LIMIT`, `FREE_PHOTOS_PER_ALBUM` | `10`, `500` | Free-tier caps enforced by the album component (10 albums per owner) and the upload component (500 photos per album); Premium lifts both |
| `PREMIUM_PRICE_CENTS`, `PREMIUM_PRICE_CURRENCY` | `25000`, `ETB` | Server-side Premium subscription price returned by `GET /payments/plan` and copied onto every `Payment` |
| `NEXT_PUBLIC_AUTH_URL` … `NEXT_PUBLIC_PAYMENT_URL` | `http://localhost:40xx` | Component addresses inlined into the browser bundle at build time |
| `PORT`, `LOG_LEVEL`, `NODE_ENV` | per service | Runtime settings |

## Tests and contracts

| Command | What it runs | Current result |
| --- | --- | --- |
| `npm run typecheck` | `tsc --noEmit` in all workspaces (strict) | clean |
| `npm run validate:contracts` | Parses the 6 OpenAPI 3.0.3 files and the AsyncAPI 2.6.0 file, resolves every `$ref`, checks required fields | 6 OpenAPI + 1 AsyncAPI valid, 252 internal references resolved |
| `npm test` | Unit tests with Vitest across 8 workspaces (9 files) | 70 tests passed |
| `npm run test:integration` | 15 end-to-end and contract tests against seven running components, PostgreSQL and Redis | 15 passed |
| `node scripts/smoke.mjs` | Live checks over six HTTP components: health, auth/RBAC, albums, upload, worker, thumbnails, sharing, QR, comments, invitation following, notifications, reports (PDF/XLSX), Premium plan/402 cap/checkout/upgrade/409, admin | 45 checks passed |

Unit tests (pure logic, no Docker required):

| Workspace | File | Tests | What is covered |
| --- | --- | --- | --- |
| `packages/common` | `src/limits.test.ts` | 9 | Free-tier 10-album and 500-photo limits, remaining slots, Premium bypass, 402 `premiumRequired` details |
| `packages/common` | `src/password.test.ts` | 6 | bcrypt hashing, salting, verification |
| `services/auth` | `src/schemas.test.ts` | 8 | registration/login/role-change validation rules |
| `services/album` | `src/mapping.test.ts` | 9 | album, share-link and comment mapping, share state, ownership rules |
| `services/upload` | `src/mapping.test.ts` | 4 | photo mapping and summary aggregation |
| `services/worker` | `src/processor.test.ts` | 5 | thumbnail sizing, WebP encoding, invalid-image handling |
| `services/notification` | `src/messages.test.ts` | 12 | templates for every notification type, including follower `album.new_photo` and Premium receipts |
| `services/report` | `src/report.test.ts` | 12 | filtering, aggregation, date boundaries, CSV/XLSX/PDF totals |
| `services/payment` | `src/pricing.test.ts` | 5 | Premium price rules and validation |

Evidence logs from the last local run are stored in [`docs/evidence/`](docs/evidence/).

**Integration and contract tests** (`tests/integration/gallery.integration.test.ts`) exercise the real system: a scripted scenario registers accounts, uploads an image, waits for the worker to produce a thumbnail, shares the album through a link, posts a guest comment, follows the private album through its invitation link, receives an `album.new_photo` notification and unfollows, records views and downloads, exports the report as PDF and Excel, completes a mock Premium payment (plan → checkout → confirm → tier `PREMIUM` → receipt notification → duplicate 409), fills the Free 10-album allowance and checks the 402 `PREMIUM_REQUIRED` response, then fills a second owner's album to 500 photos, checks that batch 501 is rejected whole, and confirms Premium lifts the cap. Every HTTP response is validated against the OpenAPI schema of the route that produced it, and the AsyncAPI file is checked statically for channel names, payload types and the mapping between event types and consumers.

```bash
# integration tests need PostgreSQL, Redis, the local storage (or MinIO) and the seven components:
docker compose up -d postgres redis minio mailhog
npx prisma migrate deploy --schema packages/db/prisma/schema.prisma
npm run db:seed
node scripts/dev.mjs auth album upload worker notify report payment   # terminal 1
npm run test:integration                                               # terminal 2
```

## Continuous integration

[`.github/workflows/ci.yml`](.github/workflows/ci.yml) runs on every push to `main`, every pull request and on manual dispatch, with `concurrency` cancelling superseded runs. Three jobs:

| Job | Needs | What it does |
| --- | --- | --- |
| `quality` | — | `actions/checkout`, Node 22 with npm cache, `npm ci`, `prisma generate`, `npm run typecheck`, `npm run validate:contracts`, `npm test`, `docker compose config --quiet`. |
| `integration` | `quality` | Starts `postgres:16-alpine` and `redis:7-alpine` as service containers with health checks, applies migrations, seeds demo data, boots all seven components with `scripts/dev.mjs`, polls `/health` on 4010–4016, runs `npm run test:integration`, prints the component log if the job fails. |
| `docker` | `quality` | Matrix of 8 (`fail-fast: false`): seven services built from `docker/Dockerfile` with `SERVICE=services/<name>`, plus `web` from `apps/web/Dockerfile`; Buildx with GitHub Actions cache; `push: false` so packaging is verified without publishing. |

Workflow figure: [`docs/diagrams/workflow-4-deployment-cicd.svg`](docs/diagrams/workflow-4-deployment-cicd.svg). CI status has not yet been observed on GitHub because the repository has not been pushed; after pushing, add a badge with `![CI](https://github.com/[GitHub organisation]/photo-gallery-system/actions/workflows/ci.yml/badge.svg)`.

## Scripts

Run from the repository root:

| Script | Description |
| --- | --- |
| `npm run dev` | Start all seven components locally with `tsx` (pass names to start a subset: `npm run dev -- auth album`) |
| `npm run dev -w @gallery/web` | Start the Next.js dev server on port 3000 |
| `npm run build -w @gallery/web` | Production build of the web app |
| `npm run typecheck` | TypeScript check in every workspace |
| `npm test` | Unit tests in every workspace |
| `npm run test:integration` | Live integration and contract tests |
| `npm run validate:contracts` | Validate OpenAPI and AsyncAPI files and resolve all `$ref`s |
| `npm run db:generate` / `db:migrate` / `db:seed` / `db:push` | Prisma client, migrations, demo seed |
| `npm run diagrams` | Regenerate all six diagrams (SVG + draw.io + PNG) from `scripts/diagrams/` |
| `node scripts/smoke.mjs` | Live smoke test against the running services (includes a temporary Free-tier owner that hits the 10-album cap, upgrades to Premium and is cleaned up) |
| `node scripts/data.mjs` | Regenerate the synthetic analytics dataset used by the Colab notebook |
| `npm run demo:photos` | Regenerate the three synthetic demo photos |
| `npm run demo:seed` | Create the backup demo album through the REST API and pre-render the report exports |

## Project structure

```text
.
├── .github/workflows/ci.yml        # quality, integration and docker jobs
├── apps/web/                       # Next.js 15 client (App Router, TypeScript)
│   ├── app/                        # pages: /, /login, /register, /dashboard, /albums/*, /s/[token], /account, /following, /checkout/[id], /reports, /notifications, /admin
│   ├── components/                 # account chip, InvitationEntry, FollowButton, upload panel, gallery views
│   ├── lib/                        # typed API client and session helpers
│   └── Dockerfile                  # web container image
├── docker/Dockerfile               # one parameterised Dockerfile for the seven services (ARG SERVICE)
├── docker-compose.yml              # full stack: 4 infrastructure + migrate + seed + 7 components + web
├── docs/                           # report, diagrams, tool outputs, demo assets, evidence, presentation
├── packages/
│   ├── common/                     # env, auth/JWT, guards, event bus, storage port, payment port, mail adapter, service client
│   ├── contracts/                  # TypeScript DTOs and event payloads, 6 OpenAPI files, AsyncAPI file
│   └── db/                         # Prisma schema, migration, client wrapper, seed
├── scripts/                        # dev runner, smoke test, contract validator, diagram and dataset generators, demo setup
├── services/
│   ├── auth/                       # 4010  IAuth, IUserDir
│   ├── album/                      # 4011  IAlbums, IAlbumFacts
│   ├── upload/                     # 4012  IUploads, IPhotoFacts
│   ├── worker/                     # 4013  image worker
│   ├── notification/               # 4014  INotifications
│   ├── report/                     # 4015  IReports
│   └── payment/                    # 4016  IPayments
└── tests/integration/              # live integration + contract tests
```

## Tools and tool outputs

The project uses **five** tools from the assignment list (the requirement is at least two). The tool plan, rationale and the list of tools not chosen are in [`docs/Project-Report.pdf`](docs/Project-Report.pdf) Section 2.

| Tool (assignment area) | Why it was chosen | Output in this repository |
| --- | --- | --- |
| **GitHub** (repositories) | Single home for code, conventions and review; every workspace and contract is versioned together in one monorepo. | This repository: full source, README, `.gitignore`, contracts and CI configuration. |
| **GitHub Actions** (repositories) | Runs the same npm commands on every push and proves the container builds without a local Docker daemon. | [`.github/workflows/ci.yml`](.github/workflows/ci.yml), Workflow 4 figure. |
| **draw.io / diagrams.net** — used in place of Microsoft Visio (design) | Free, browser- and desktop-based, opens `.drawio` XML; the diagrams are generated from code and also editable in draw.io. Visio itself is proprietary and was not available to the team. | Four workflows required by Section 4: [`workflow-1-business-process.svg`](docs/diagrams/workflow-1-business-process.svg), [`workflow-2-component-interaction.svg`](docs/diagrams/workflow-2-component-interaction.svg), [`workflow-3-data-flow.svg`](docs/diagrams/workflow-3-data-flow.svg), [`workflow-4-deployment-cicd.svg`](docs/diagrams/workflow-4-deployment-cicd.svg); plus the UML component diagram and UML deployment diagram. `.drawio`, `.svg` and PNG for each. |
| **Python with pandas / NumPy in Google Colab** (data analysis) | The gallery report dashboard suggested for P11 is “album views, downloads and storage by album type”; pandas/NumPy in a notebook produce reproducible tables and charts from a synthetic dataset that mirrors the live schema. | [`docs/tools/colab/Gallery_Report_Analysis.ipynb`](docs/tools/colab/Gallery_Report_Analysis.ipynb) (executed notebook with charts), dataset CSVs, generator `scripts/data.mjs`; findings summarised in the report. |
| **Trello** (collaboration) | Lightweight visual board for a 5-person team; the board export documents planning across three sprints with the To do / Doing / Review / Done lists. | [`docs/tools/trello/board.html`](docs/tools/trello/board.html) (visual export), `board.json`, `board.csv` with 3 sprints and task ownership. |

Additional engineering practices not required by the tool table: Prisma migrations, OpenAPI/AsyncAPI validation script, synthetic-data generator with a fixed seed, and a one-command smoke test.

## Presentation and live demo

- Slides (open in a browser, arrow keys to navigate): [`docs/presentation/index.html`](docs/presentation/index.html) · PDF export: [`docs/presentation/slides.pdf`](docs/presentation/slides.pdf) (exported from the slide deck; press `P` to print to PDF from the browser if you change it)
- Speaker notes with timings for the 15-minute slot: [`docs/presentation/speaker-notes.md`](docs/presentation/speaker-notes.md)
- Step-by-step live demo script: [`docs/presentation/demo-script.md`](docs/presentation/demo-script.md)

## Security notes and limitations

- Passwords are hashed with bcrypt; sessions are 7-day HMAC-SHA256 JWTs verified locally by every component. **JWT verification uses a shared secret**, so any component can mint tokens — acceptable for a single-operator course deployment, not for a multi-tenant production system (would move to RS256/EdDSA with per-issuer keys or an identity provider such as Keycloak).
- `/internal/*` interfaces are guarded by the shared `x-internal-key` header and are not meant for browsers; the component ports are published in compose only so the demo is easy to inspect. A production deployment would keep internal ports on the Docker network and expose only the web app.
- Payment uses the `mock` provider by default; the `chapa` adapter targets the Chapa **sandbox** only. No real money, no real card data, and the Premium price and tier upgrade happen server-side (the browser only receives the checkout URL). Subscriptions do not renew or expire in this prototype: a successful payment sets `tier = PREMIUM` and `premiumSince` permanently until changed by an administrator.
- Free-tier limits (10 albums per owner, 500 photos per album) are enforced inside the album and upload components on every request; the UI only reacts to the `402 PREMIUM_REQUIRED` error and links to `/account`. A `PREMIUM` album or photo count cannot be bypassed by calling the API directly.
- The seeded demo accounts use a published password (`Password123!`) and must not be reused.
- Uploads are validated by MIME type and count/size limits; the worker decodes every image with sharp (libvips) and marks undecodable files `FAILED`. There is no virus scanning.
- The report component trusts view/download events sent by the browser (no bot filtering).
- The web app keeps the JWT in `localStorage` (simple and demo-friendly; an httpOnly cookie with CSRF protection would be the next hardening step).
- Object storage and the database use default credentials in compose (`gallery`, `minioadmin`); these are local demo values.

## Team

> Replace the placeholders with the real names, student IDs, GitHub handles and commit authorship before submission. Each member owns at least one component and should appear in the commit history of that component.

| Member | Student ID | Component ownership | Other responsibilities |
| --- | --- | --- | --- |
| [Member 1] — [GitHub handle] | [ID] | Auth (`services/auth`), Payment (`services/payment`) | Security review, report Section 4 (authentication, payment) |
| [Member 2] — [GitHub handle] | [ID] | Album & Sharing (`services/album`) | Share-link and QR demo, report Section 3 |
| [Member 3] — [GitHub handle] | [ID] | Upload & Storage Facade (`services/upload`), Image Worker (`services/worker`) | Object storage adapter, thumbnails, demo upload flow |
| [Member 4] — [GitHub handle] | [ID] | Notification (`services/notification`), Report Management (`services/report`) | Mail adapter, PDF/Excel exports, Colab analysis |
| [Member 5] — [GitHub handle] | [ID] | Web app (`apps/web`), contracts (`packages/contracts`), integration tests | CI, diagrams, slides and live demo |

**Git history**

Commits are organised as one logical commit per step (scaffold, contracts and common package, each service, web app, tests and CI, documentation, tool outputs, presentation). The initial commit identifies the author as a neutral placeholder identity because the real GitHub accounts were not available at commit time. Before pushing:

```bash
# 1. set your own author identity (repeat per member for commits they own, or rewrite with git filter-branch / git rebase)
git config user.name "Your Name"
git config user.email "your.email@example.com"

# 2. if needed, re-author the existing commits (example rewrites all commits; adjust to your team's real history)
git rebase -r --root --exec 'git commit --amend --no-edit --reset-author'

# 3. add the remote and push
git remote add origin https://github.com/[GitHub organisation]/photo-gallery-system.git
git branch -M main
git push -u origin main
```
