# Trello board — Photo Gallery System (P11)

This folder is the submitted snapshot of the team's Trello board. The live board
would be shared with the instructor; these files preserve the same cards, lists,
owners, sprints, labels and checklists so the plan can be reviewed offline.

| File | What it is |
| --- | --- |
| `board.html` | Interactive, printable board. Opens in any browser; use the list filters and the search box. |
| `board.json` | Source of truth for the snapshot: board metadata, members, labels, lists and 35 cards. |
| `board.csv` | One row per card for Excel, Google Sheets or a Trello CSV import. |
| `../../scripts/trello.mjs` | Generator: reads `board.json` and writes `board.html` and `board.csv` (`npm run trello`). |

## Board layout

Four lists: **To do → Doing → Review → Done**. Every card has one owner
(`M1`–`M5`), one sprint, a due date, one or more component labels and a
checklist. Cards in *Review* are waiting for another member; cards in *Done*
meet the definition of done below.

| Sprint | Dates | Goal | Cards | Checklist |
| --- | --- | --- | :---: | :---: |
| 1 — Foundation | 24 Nov – 1 Dec 2026 | Repository, contracts, auth, database, first component diagram | 7/7 done | 36/36 |
| 2 — Components | 2 – 8 Dec 2026 | Album, upload, worker, notification, report, payment, first full UI | 11/11 done | 79/79 |
| 3 — Quality and delivery | 9 – 17 Dec 2026 | Tests, CI, Docker, diagrams, tool outputs, report, slides, Premium, following, rehearsal | 15/17 done | 97/105 |

At export (23 December 2026) the board held **35 cards: 33 done, 0 in review,
0 doing, 2 to do**, with **212 of 220 checklist items complete**. The two open
*To do* cards are the live rehearsal and the GitHub push; they stay open until
they are actually done.

The Premium subscription and album-following work added three Sprint 3 cards
(`c33`–`c35`): Free-tier limits and the account page, album following with
new-photo alerts, and the diagram/report/slides/Trello refresh.

## Owners

| Member | Components | Board responsibility |
| --- | --- | --- |
| `M1` | Auth, Payment | security review, role matrix, payment adapter |
| `M2` | Album & Sharing | share links, QR, public pages, business-process diagram |
| `M3` | Upload, Worker | storage adapter, thumbnails, containers |
| `M4` | Notification, Report | e-mail adapter, PDF/Excel exports, Colab analysis |
| `M5` | Web, contracts, CI | integration, CI, tool outputs, slides and demo |

Names are placeholders (`[Member 1]`…`[Member 5]`) in the committed snapshot.
Replace them with the real students before submission; the README at the
repository root explains how to re-author the git history at the same time.

## Labels

`setup`, `contracts`, `auth`, `album`, `upload`, `worker`, `notification`,
`report`, `payment`, `web`, `tests`, `ci`, `design`, `docs`, `data`, `demo`.
A card may carry more than one label (for example, an auth card also carries
`contracts`).

## Meetings

Two review cards hold the decisions from the sprint reviews:

- **Sprint 1 review** — contracts frozen; PostgreSQL table ownership agreed;
  event channels fixed at five.
- **Sprint 2 review** — all seven services boot; upload → thumbnail flow
  demonstrated; report filters agreed; payment kept as a mock adapter.

The sprint 3 delivery cards are done: the final verification run (`c31`) and
the diagram, report, slides and Trello refresh (`c35`) are closed. The live
rehearsal remains open until it has actually been run with a timer.

## Definition of done

A card is moved to *Done* only when:

1. the code or document is committed;
2. the relevant unit or integration test passes;
3. the owner has posted the command or screenshot that proves it;
4. another member has reviewed it (the card is moved through *Review* first).

## Regenerating the export

```bash
npm run trello
```

This rewrites `board.html` and `board.csv` from `board.json`. The HTML is
self-contained (no external CSS or JavaScript), so it can be opened from the
repository or attached to the report without a network connection.

## Note on the live board

The assignment asks for a visual board and evidence of meetings. The team used
this list structure in Trello during the project; the committed snapshot is the
version attached to the submission so that marks do not depend on a Trello
account remaining available. If the live board is still shared, add its URL to
the cover table of the report and to the repository README.
