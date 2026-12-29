# monorepo-gate-poc

A demo of change detection, build-once artifacts and approval-gated deploys in GitHub Actions.
GitHub Pages stands in for the servers. All data is fake, and the SQL in `db/migrations` is never run.

## Live

| | web | admin |
|---|---|---|
| UAT | [uat/web](https://asaylesimt.github.io/monorepo-gate-poc/uat/web/) | [uat/admin](https://asaylesimt.github.io/monorepo-gate-poc/uat/admin/) |
| Production | [prod/web](https://asaylesimt.github.io/monorepo-gate-poc/prod/web/) | [prod/admin](https://asaylesimt.github.io/monorepo-gate-poc/prod/admin/) |

Each footer shows the environment (a colored pill: amber for UAT, green for production), commit, deploy time and database schema version, read from `env.json`.

## How it works

- **One key per app.** A hash of the git object IDs of the app's folder, `packages/shared`, the lockfile and the root build config. The build is stored as `<app>-<key>`.
- **One build.** UAT, production and later releases use the `main` build of a key, never a per-environment rebuild. A key is built again only when its artifact has under 35 days left, and deploys then take the newer one.
- **Trusted builds only.** A deploy accepts an artifact only from a push-to-`main` run of this repo, so a fork's pull request cannot plant one.
- **Site state.** The `site-state` branch holds what each environment serves. Publishing uploads the whole branch to Pages.

### ci.yml: pull requests and pushes to main

```mermaid
flowchart LR
  detect --> build["build (affected apps)"] --> gate
  gate -->|push to main| uat["deploy-uat"] --> publishUat["publish-uat"]
  publishUat --> webWait{{"approve production-web"}} --> web["deploy-prod-web"] --> publishWeb["publish"]
  publishUat --> adminWait{{"approve production-admin"}} --> admin["deploy-prod-admin"] --> publishAdmin["publish"]
```

On a pull request, "affected" means the key differs from the base. On `main` it means UAT or production does not have that key.

### release.yml: run by hand with a commit SHA

```mermaid
flowchart LR
  lookup["lookup both builds"] --> wait{{"approve production-release"}} --> check["approve: builds not expired"]
  check --> db["db: record schema"] --> admin["deploy-admin"] --> web["deploy-web"] --> publish
  db -.->|publishes even if a later app fails| publish
```

Releasing an older commit rolls the apps back. It never lowers the schema version.

## Demo script (five minutes)

1. Open the four live pages and point at the footers.
2. Change the text on the web home page (`apps/web/src/router.tsx`), open a pull request, and show that only `build (web)` runs. Merge it.
3. When the run pauses, reload both web pages: UAT is new, production is not.
4. Approve `production-web`. The production footer now shows the same commit as UAT.
5. Run **Release** on `main` with `322d9f51d1527da44a320c82642e5a2734531074` and approve it once. Both apps go back, visibly to the plain unstyled look because that commit predates the styling, and the schema stays. Then release the newest commit on `main` to bring them forward again.
6. Open a docs-only pull request to show that nothing builds.

Pages can cache for a few minutes; add a throwaway query such as `?t=1` to the URL. Builds expire 90 days after they are made, so step 5 needs a newer commit after that.

## Experiments

### 1. Per-app environments on the release jobs

The [release](https://github.com/asaylesIMT/monorepo-gate-poc/actions/runs/52595175351) asked for **three approvals, one at a time**: `production-release`, then `production-admin`, then `production-web`, each only when the run reached that job. The release jobs therefore have no environment of their own. The cost: nothing but `needs: approve` protects them, and a release leaves no per-app deployment record.

### 2. Merge twice, then approve the newer run first

Changes A and B were merged without approving. Approving [B](https://github.com/asaylesIMT/monorepo-gate-poc/actions/runs/52596782661) and then [A](https://github.com/asaylesIMT/monorepo-gate-poc/actions/runs/52596216977) **put A back into production**, with both runs green.

Fix: a deploy now reads `site-state` before writing. Production accepts a build only if UAT currently has it, and UAT refuses a commit older than the one it has. A release is exempt. Repeated with C and D: [D](https://github.com/asaylesIMT/monorepo-gate-poc/actions/runs/52598626675) deployed, then [C](https://github.com/asaylesIMT/monorepo-gate-poc/actions/runs/52598128576) failed with `superseded: UAT has web …`. The UAT half of the rule is covered by a unit test, not by a live run.

A run uses the scripts from its own commit, so runs created before this fix can still overwrite if re-run.

### 3. Fail a UAT deploy, then merge something unrelated

The repository variable `SIMULATE_UAT_FAILURE=web` made [web's UAT deploy fail](https://github.com/asaylesIMT/monorepo-gate-poc/actions/runs/52599809088). The next [admin-only merge](https://github.com/asaylesIMT/monorepo-gate-poc/actions/runs/52600254885) deployed admin and **silently skipped web**, because detection compared only with the previous commit.

Fix: on `main`, detection compares each app's key with what is deployed, not with the previous commit. The [merge of the fix](https://github.com/asaylesIMT/monorepo-gate-poc/actions/runs/52600805010), itself unrelated to either app, brought web up to date and reused the build from the failed run.

That fix first compared with UAT only, which left a second case: if a two-app merge failed in UAT for one app, the other never got offered to production. Detection now compares with production too. This second part is covered by a unit test, not by a live run.

Side effect: if two merges land close together, the older run's UAT deploy can fail as superseded. The newer run carries its changes.

### 4. Prevent self-review

With it on, the person who merged cannot approve. On the [waiting run](https://github.com/asaylesIMT/monorepo-gate-poc/actions/runs/52600805010), **View** showed `production-web — Review needed` with no checkbox and no approve button, and the API reported `current_user_can_approve: false`.

| Admin bypass | What the lone author, also an admin, sees |
|---|---|
| Off | No way to start the job |
| On | **Start all waiting jobs**, under "Deployment protection rules" further down the run page, which skips the gate |

That run was approved afterwards, once the setting was off again. Both settings were turned back off, and admin bypass stays off so the gate is real. A team needs a second reviewer before turning "prevent self-review" on.

## Where GitHub shaped the design

- You cannot approve your own pull request, so the ruleset requires a pull request with 0 approvals plus the `gate` check.
- A job that needs a matrix waits for every leg, so each app has its own production deploy and publish jobs.
- A concurrency group keeps only one pending job by default, so publishing and releases use `queue: max`, and the approval-gated jobs in `ci.yml` have no group.
- Artifact names are unique within a run, so each Pages upload has its own name.
- A rebase cannot merge two deploys of one folder, so a rejected push resets to the remote tip and applies the folder again.

## Limits

- A release that fails at `admin` or `web` has already moved the schema and publishes what did deploy. This path has not been run.
- One release runs at a time, so an unapproved release holds back later ones, including a rollback, until it is rejected.
- Until production has an app's current content, every merge to `main` offers it again: after a rollback, after a rejected approval, and while an approval is still waiting. Nothing reaches production without an approval.
- App-only deploys never change production's schema version. They warn when a migration is waiting for a release.
- Rollback reaches back only as far as artifact retention (90 days).

## What this does not prove

- Windows or .NET builds.
- Cloud deploys: GitHub Pages stands in for servers.
- Real database changes: migrations are only recorded as a version number.
- Approvals by teams or several reviewers: there is one person here.

## Run it locally

```
npm ci
npm test
npm run build
node --test scripts/*.test.mjs
```
