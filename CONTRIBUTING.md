# Team contribution workflow (5 members)

This repository is already a **monorepo**: every component has its own npm
workspace, its own folder, and its own test command. That is the safest structure
for five people to work in parallel. Do not move component files into per-person
folders — moving workspaces would break package names, Docker builds and imports.

The rule is simple: **one branch per member/task, one component scope per PR, CI
green before merge, and `main` always deployable.**

## 1. Ownership map

| Member | Owns (commit only inside these paths unless agreed) | Workspace commands |
| --- | --- | --- |
| Member 1 | `services/auth/`, `services/payment/` | `npm run typecheck -w @gallery/auth-service`, `npm test -w @gallery/auth-service` (same for `@gallery/payment-service`) |
| Member 2 | `services/album/` | `npm run typecheck -w @gallery/album-service`, `npm test -w @gallery/album-service` |
| Member 3 | `services/upload/`, `services/worker/` | `npm run typecheck -w @gallery/upload-service`, `npm test -w @gallery/upload-service` (same for `@gallery/worker-service`) |
| Member 4 | `services/notification/`, `services/report/` | `npm run typecheck -w @gallery/notification-service`, `npm test -w @gallery/notification-service` (same for `@gallery/report-service`) |
| Member 5 | `apps/web/`, `packages/contracts/`, `tests/integration/`, `docs/`, `.github/` | `npm run typecheck -w @gallery/web`, `npm run validate:contracts`, `npm run test:integration` |

Shared packages (`packages/common/`, `packages/db/`, `packages/contracts/`,
root config, `docker-compose.yml`, `scripts/`) affect the whole system. Changes
there need a dedicated PR owned by Member 5 and reviewed by at least one service
owner. Never mix a shared-package change into another member's component PR.

## 2. Branch and PR flow

Every member works from an up-to-date `main`:

```bash
git switch main
git pull origin main
git switch -c feat/m2-album-<short-task>
# edit only inside your component folders
git add <your-files>
git commit -m "feat(album): <short description>"
git push -u origin feat/m2-album-<short-task>
```

Then open a Pull Request on GitHub and wait for CI before merging. Suggested
branch prefixes:

- `feat/m1-auth-...`, `fix/m1-payment-...`
- `feat/m2-album-...`
- `feat/m3-upload-...`, `fix/m3-worker-...`
- `feat/m4-notify-...`, `fix/m4-report-...`
- `feat/m5-web-...`, `chore/m5-contracts-...`

Always rebase on `main` before pushing if your branch is behind:

```bash
git fetch origin
git switch main
git pull origin main
git switch <your-branch>
git rebase origin/main
# resolve conflicts in your own files, then:
git push --force-with-lease origin <your-branch>
```

Never use plain `git push --force` and never commit `.env`.

## 3. What every member checks before opening a PR

At minimum run your own workspace checks from the table above, then the full
quality gate locally (requires Docker for the integration/docker checks):

```bash
npm run typecheck
npm run validate:contracts
npm test
```

If you touched contracts, shared packages, compose, Docker or the web client,
also run:

```bash
npm run test:integration
```

CI (`.github/workflows/ci.yml`) runs `quality`, `integration` and `docker` on
every PR; a red check blocks merging.

## 4. Avoiding breakage between members

1. **Contracts first.** If a component endpoint or event payload changes, Member 5
   updates `packages/contracts/` in a small PR and asks the affected owner to
   review it. Merge the contract PR before the service implementation PRs.
2. **No cross-component edits.** If Album needs a different field from Auth,
   request it from Member 1 instead of editing `services/auth/` yourself.
3. **Stable interfaces.** Services talk over REST/events through the shared
   contracts — never import another service's private `src/` files.
4. **Keep `package-lock.json` quiet.** If you add a dependency, add it in your
   own workspace PR and mention it in the PR description so others can rebase.
5. **Small commits.** Commit one logical change per commit using a scope such as
   `feat(auth): ...`, `fix(album): ...`, `test(worker): ...`, `docs: ...`.
6. **Merge order for a cross-cutting feature:** contracts PR → backend service
   PRs → web PR → docs. Each PR must keep existing tests passing.

## 5. New repository setup (if starting from this code)

Push this monorepo as the initial `main` commit first so the app is never left
half-assembled on the main branch:

```bash
# one-time: point this repo at the new GitHub repository
git remote set-url origin https://github.com/<org>/<new-repo>.git
git push -u origin main
```

Then in GitHub **Settings → Branches** protect `main`:

- require a pull request before merging (at least 1 approval);
- require status checks `quality`, `integration`, `docker` to pass;
- disallow direct pushes / force pushes to `main`.

Add the five teammates under **Settings → Collaborators** with Write access.
Each teammate clones the new repo and follows section 2. If each member must
appear in the commit history of their component, have each member make a real
small commit in their owned workspace (for example a component README, test or
fix) through their own branch and PR — avoid empty commits. Replace the
placeholders in the README team table with real names/handles/IDs.

### Optional: enforce ownership with `CODEOWNERS`

Copy [`docs/team/CODEOWNERS.template`](docs/team/CODEOWNERS.template) to
`.github/CODEOWNERS`, replace the `@member-1-github` … `@member-5-github`
placeholders with real GitHub usernames, and enable
**Settings → Branches → Require review from Code Owners**. GitHub will then
automatically request the owning member on each PR.
