# Serve the web app from Cloudflare

Status: Active. On branch `calummoore/gcp-project-cost-v2-3foo`, no pull request yet. The pull request that completes the work deletes this plan, as the `plans` skill says.

The Mokly Cloud web app is the static Expo web export of `packages/app`. Today
a Node file server in its own GKE workload, `app`, serves it: two pods in each
stable environment and one in each PR preview. Each pod requests the Autopilot
minimum of 0.25 vCPU and 0.5 GiB, about 10 USD a month, so the four stable pods
cost about 40 USD a month. Every app request already passes through the
Cloudflare origin router Worker (`apps/worker`), which then proxies it to
`app-origin.<domain>`, the Google load balancer and the pod.

This change deploys each environment's build to Cloudflare Pages, on the
projects `mokly-app` and `mokly-app-preview`, beside the running `app` workload. A second branch, from
`plans/follow-ups/app-router-switch-to-pages.md`, then points the router at Pages and
deletes the `app` workload. The
browser behaviour stays the same: the same hosts, routes, Content Security
Policy, cache headers, `/_health` and `/_config`. The `api` and `catalogue`
workloads and the Google load balancer do not change. The change also stops
PR jobs from running PR code with the Pages token, for the site and the
Mokly preview as well as the app.

User decisions:

- 2026-11-25, Cal: move the app off GKE to Cloudflare ("cloudflare is a better
  platform for it if its just static files"). The alternative was to keep the
  GKE workload and cut replicas.
- 2026-11-25, Cal: decision 1, option E, a Pages project with a top-level
  `404.html`, with the PR deploy-job fix. The agent first recommended A, R2
  buckets read by the router; the user preferred Cloudflare's own branch
  previews and less router code.
- 2026-11-30, Cal: decision 2, option E, two pull requests with no fallback.
  This plan builds and deploys to Pages and leaves the router and the GKE app
  unchanged. The router switch and the deletion move to
  `plans/follow-ups/app-router-switch-to-pages.md`. The old way therefore stays on `main` after
  this plan completes, until that item merges.
- 2026-12-02, Cal: decision 3, option A, two Pages projects. `mokly-app`
  holds production on its production branch `production`;
  `mokly-app-preview` holds main-preview on its production branch
  `main-preview` and each PR preview on a preview branch `pr-N`. Both stable
  environments restore with the Pages rollback. A failed PR release keeps its
  new build: "it's fine for preview envs because we just push another update
  to fix the problem anyway". This replaces the agent design call of
  2026-12-01 that restored PR previews too. The options check had recommended
  E, a candidate branch switched after the smoke check.

Design calls (agent, 2026-11-25):

- Keep the repository variables `MKC_APP_CONFIG`, `MKC_MAIN_PREVIEW_APP_CONFIG`
  and `MKC_PRODUCTION_APP_CONFIG`. They carry the API's `github`, `billing` and
  `builds` settings as well as the app's origin assertions. `render-values.py`
  reads them outside the app workload. Reason: no operator change for a
  variable rename.
- The catalogue's preview `wait-for-api` init container runs on the app image
  today only because it needs Node. It moves to a digest-pinned
  `node:<NODE_VERSION>-bookworm-slim` image in the chart values, as the PR
  Postgres image is pinned. Reason: smallest change; the script stays.
- The revision check moves from pod startup to the release: a release deploys
  a build only when its `build-config.json` names the release revision, and
  the smoke check reads `/_config` and asserts the revision.
- `infra/docker/app-build-config.mjs` stays: the build and the desktop bundle
  both use it. It moves to `packages/app/scripts/`.
- An operator creates the Pages projects, as for `mokly-site`, through the
  REST API or the dashboard. Terraform owns no Pages project. Decision 3
  names the projects and their production branches. Reason: the site's
  model.
- The build writes the headers into Pages' `_headers` file and writes
  `_health`, `_config` and an empty `404.html` as files. Reason: Pages then
  serves every rule from the build, and the router only maps hosts and turns
  an extensionless 404 into the app document.

Contract owners:

- [Web application](../docs/protocol/cloud/web-app.md).
- [Origin router](../docs/protocol/cloud/origin-router.md).
- [PR previews](../docs/protocol/cloud/pr-preview-environments.md) and
  [preview scripts](../docs/protocol/cloud/preview-scripts.md).
- [Deployment smoke checks](../docs/protocol/cloud/deployment-smoke-checks.md).
- The [worker README](../apps/worker/README.md), the
  [chart README](../infra/helm/mokly-cloud/README.md), the
  [site README](../apps/site/README.md) and the
  [infra README](../infra/README.md).

Replaced ways:

- The `app` GKE workload, its image and its Node server → builds on the
  `mokly-app` and `mokly-app-preview` Pages projects that the router serves at the same public hosts.
  Consumers, each moved or deleted in the milestone named:
  - Chart: `Deployment/app`, `Service/app`, `BackendConfig/app`,
    `HorizontalPodAutoscaler/app`, `PodDisruptionBudget/app`,
    `ServiceAccount/app`, `NetworkPolicy/app`, the app ingress host, the GFE
    rule for the app port, `mkc.appEnv`, the `app.env` validation, the
    `app:` values, the `wait-for-api` image, the goldens and the Helm tests
    (`check.py`, `namespace_contract.py`, `network_contract.py`,
    `build_contract.py`, `runtime_settings.py`). The follow-up item.
  - Scripts: `build-app.sh`, `build-release.sh`, `push-images.sh`,
    `check-image.sh`, `smoke-images.py`, `render-values.py`,
    `environment.sh` (`MKC_INTERNAL_APP_HOST`), `rollout.sh` (app host
    `-checkhost` and the reset quiesce), `preview-deploy.sh`, `smoke.py`.
    Milestones 4, 5 and 6, and the follow-up item.
  - Workflows: `deploy.yml` (`build`, `publish`, `plan-*`,
    `release-*`), `preview.yml` (`build`, `release`), `ci.yml` (`images`).
    Milestones 4, 5 and 6.
  - Worker: the app-origin proxy, the unprovisioned-PR pass-through and their
    tests. The follow-up item.
  - Terraform: the `app` record in `modules/dns` and its test, `hosts.app` in
    `environment`, and their destructive approvals. The follow-up item.
  - Desktop: the CSP contract test and the export table that read
    `app-server.mjs`. Milestone 4.
  - Tests: `test_app_server.py`, `test_release.py`, `test_domain_layout.py`,
    `test_rollout.py`, `test_smoke.py`, `test_namespace_init.py`, and the
    `xtask` CLI tests that name the app image or `check-image.sh`.
    Milestones 4 to 6, and the follow-up item.
  - Docs: the pages under Milestone 1, and the runbooks in the follow-up item.
  - Old way: `infra/docker/app.Dockerfile`, its `.dockerignore` and
    `infra/docker/app-server.mjs`. Deleted by the follow-up item, after this
    plan, as decision 2 says.
- PR jobs that run PR code with the Pages token → a build job without the
  token and a deploy job that runs only base-branch code. Consumers: the
  `deploy-pr` jobs of `site.yml` and `preview.yml`, and the new app preview
  deploy. Milestone 3.

## Decisions

### 1. How Cloudflare holds each environment's build

Answered 2026-11-25 by Cal: E, with the PR deploy-job fix (Milestone 3). The
item stays as the record of the options.

- **Severity:** Medium. **Effort:** Medium.
- **Source:** Design.
- **Category:** Code structure.
- **Location:** `apps/worker/src/index.ts`, `.github/workflows/deploy.yml`,
  `.github/workflows/preview.yml`.
- **Terms:**
  - **Build:** the `dist` folder of `npm run build:web --workspace @mokly-cloud/app`
    plus `build-config.json`, which names the app origin, the API origin, the
    catalogue base domain and the revision.
  - **R2:** Cloudflare's object storage. A Worker reads it through a binding.
- **Background:** The API origin is baked into the browser bundle at build
  time, so production, main-preview and each labelled PR need their own
  build. Production and main-preview also switch builds at different times:
  main-preview at its release job, production after main-preview passes.
  Only `main` may deploy the router Worker, and PR workflows never deploy
  it. The marketing site already uses a Pages project, `mokly-site`, with
  `pr-N` branch aliases.
- **Problem:** One Worker version holds one set of static assets, so the
  router cannot simply bundle "the app" as Workers assets.
- **Impact if no action:** The app stays on GKE at about 40 USD a month for
  the stable pods, plus one pod for each open preview.
- **Root question:** Where does each environment's build live, and what
  serves it, so that each public host gets its environment's current build,
  each release switches its own environment and restores it when its rollout
  fails, and only trusted `main` jobs can write a stable build? (The options
  check replaced the first question, which left out the restore and the
  writers.)
- **Options:**
  - **A.** One R2 bucket for stable builds and one for preview builds. A
    release uploads its build under `<environment>/<revision>/` and then
    writes `<environment>/current` with the revision. The router reads the
    pointer and serves the object, with the SPA fallback, the 404 for a
    missing asset, the CSP that it computes from `build-config.json`, the
    cache headers and `/_health` and `/_config`. A closed PR deletes its
    prefix, and a failed release writes the old pointer back. Cost: the
    router gains about 150 lines that port `app-server.mjs`, with tests.
    Each request makes two R2 reads, with no edge cache, inside the free
    10 million reads a month. Uploads need an S3 client, because tokens
    scoped to one bucket work only with the S3 API. Old revision prefixes
    need pruning. Effort: Medium.
  - **B.** A Pages project, `mokly-app`, with a branch deployment per
    environment: production on the production branch, `main-preview` and
    `pr-N` as aliases. The router fetches `<alias>.mokly-app.pages.dev`. A
    generated `_headers` file sets the CSP and cache headers. Cost: without
    a top-level `404.html`, Pages serves `index.html` with status 200 for any
    missing path, so a missing hashed asset no longer returns 404, which
    changes a requirement of Web application. Each alias is also public at
    `pages.dev`. Effort: Medium.
  - **C.** One Worker with static assets per environment: `mkc-app-production`,
    `mkc-app-main-preview`, and `mkc-app-pr-N` created on label and deleted
    on close. The router reaches the stable ones through service bindings and
    the PR ones through their `workers.dev` URLs. Cost: a Worker per open PR,
    public `workers.dev` URLs, and preview workflows that create and delete
    Workers. Creating a Worker needs an account-level Workers Admin token,
    which can also replace the router. Effort: Medium.
  - **D.** Workers Static Assets with Previews (added by the options check).
    `mkc-app-production` and `mkc-app-main-preview` hold their builds as
    assets, with a small script (`run_worker_first: true`) that ports
    `app-server.mjs`. The router binds both. `publish` uploads a version,
    each release deploys it, and `wrangler rollback` restores. A third
    Worker, `mkc-app-preview`, holds each PR build as a Preview
    (`wrangler preview --name pr-N`), which the router fetches at
    `pr-N-mkc-app-preview.<subdomain>.workers.dev`. Cost: that fetch is
    unverified, because Cloudflare returns error 1042 for some
    Worker-to-Worker fetches. PR builds are public on `workers.dev`. Effort:
    Medium.
  - **E.** B with a top-level `404.html` (added by the options check). Pages
    then returns 404 for every missing path, and the router serves `/` when
    an extensionless path returns 404, so every Web application rule holds.
    Cost: Pages tokens have no project scope, and the existing PR deploy jobs
    run PR code with the Pages token, so PR code could replace the production
    app. Pages also deletes deployments older than 30 days outside the newest
    100, adds `Access-Control-Allow-Origin: *`, and makes production public at
    `mokly-app.pages.dev`. Effort: Medium.
- **Left out:**
  - One build for every environment, with origins read at run time from the
    host: it breaks the "baked origins" requirement of Web application.
  - Keep the app on GKE with fewer replicas: the user chose Cloudflare.
  - All builds as assets of the router under path prefixes: only `main`
    deploys the router, early in each run, so it can hold no PR build and
    would switch production before its release.
  - A Pages project behind a router service binding: service bindings reach
    only Workers.
  - A Workers for Platforms dispatch namespace: it costs 25 USD a month, most
    of the saving.
  - A Google Cloud Storage bucket that the router reads: the user chose
    Cloudflare.
- **Wider fix:** None. This chooses a hosting model; no defect class.
- **Previous examples:** `mokly-site` on Pages with `pr-N` aliases
  (`.github/workflows/site.yml`).
- **Recommendation:** A, at the time. The router reads every build through a
  binding, so no build has a public address, and each switch is one strongly
  consistent write. On 2026-11-25 the agent changed its view to E with the PR
  deploy-job fix, which needs less code and matches the site.
- **Action:** answered by the user: E.

### 2. How the release switches from GKE to Cloudflare

Answered 2026-11-30 by Cal: E. The item stays as the record of the options.

- **Severity:** Medium. **Effort:** Small.
- **Source:** Design.
- **Category:** Process.
- **Location:** `.github/workflows/deploy.yml`, `apps/worker/src/index.ts`.
- **Background:** One push to `main` deploys the router Worker early in the
  run, then main-preview, then production after main-preview passes. Each
  environment's Helm release replaces its pods.
- **Problem:** The new router meets production before the production build
  exists on Pages, because the `origin-router` job runs beside `publish`,
  before the releases. If the router has no fallback, production loses the
  app until `release-production` deploys its build.
- **Impact if no action:** Production serves no app for 10 to 20 minutes on
  the merge that ships this change. The last five Deploy runs took 11 to 18
  minutes from the router deploy to the end of `release-production`.
- **Root question:** How does each environment serve an app build that
  matches its released API at every step of the deploy that moves it, also
  when that release rolls back? (The options check replaced "keep serving",
  which admitted a version skew and left out the failure path.)
- **Options:**
  - **A.** One pull request. The router keeps the app-origin proxy as a
    fallback while an environment has no Pages deployment. Each release
    deploys its build before its Helm rollout removes the app pods. A
    follow-up item removes the fallback and the app-origin DNS records after
    production serves from Pages. Cost: the fallback stays on `main` until
    the follow-up merges. PR previews from before the merge and
    unprovisioned PRs still reach it, and the deletion step removes the DNS record
    that it needs 1 to 3 minutes before each release. Effort: Small.
  - **B.** Two pull requests. The first adds the Pages serving and switches
    each environment while the GKE app keeps running. The second deletes the
    GKE app, the fallback and the records. Cost: the pods run until the
    second merge, and the work needs a second workspace. Effort: Small.
  - **C.** One pull request with no fallback. The `publish` job deploys both
    builds, and `origin-router` waits for `publish`. Cost: production then
    runs the new app against the old API until `release-production`, about
    10 to 20 minutes, or until the next production release when main-preview
    fails. Effort: Small.
  - **D.** Seed the deployed builds first (added by the options check).
    `publish` reads each stable environment's revision from `/_config`,
    exports `dist` from its kept `app:release-<revision>-<environment>`
    image and deploys it to the environment's branch, and `origin-router`
    waits for `publish`. The router needs no fallback. Cost: the seed step
    stays on `main` until a follow-up deletes it. Effort: Medium.
  - **E.** Two pull requests with no fallback (added by the options check).
    The first adds the builds, the Pages deploys and the restore, and leaves
    the router and the GKE app unchanged. The second switches the router and
    deletes the GKE app, the proxy and the `app-origin` records, after a run
    of the first has released both stable environments. Cost: the GKE pods
    run until the second merge, and the work needs a second workspace.
    Effort: Small.
- **Left out:** A maintenance window with production promotion paused: it
  adds an operator step and still needs one of A to C for the order.
- **Wider fix:** None.
- **Previous examples:** None found.
- **Recommendation:** E. The router never reads a build that does not exist
  yet, so E needs no fallback, no seed and no version skew, and nothing
  temporary stays on `main`. (The first pass recommended A, whose fallback
  the check found that real requests reach.)
- **Action:** answered by the user: E.

### 3. How a release keeps its app build and API together

Answered 2026-12-02 by Cal: A. The item stays as the record of the options.

- **Severity:** Medium. **Effort:** Medium.
- **Source:** Implementation.
- **Category:** Code structure.
- **Location:** Milestones 5 and 6; `infra/scripts/rollout.sh`,
  `.github/workflows/deploy.yml`, `.github/workflows/preview.yml`.
- **Terms:**
  - **Production branch:** the one branch of a Pages project that serves its
    `<project>.pages.dev` address. Every other branch is a preview branch.
- **Background:** When a release's Helm upgrade or smoke check fails,
  `rollout.sh` restores the previous Helm release. Today that also restores
  the app, because the app is part of the Helm release. Milestone 1 wrote the
  requirement that a failed release also restores its app build, for stable
  releases and PR previews. Milestone 2 found that Pages rolls back only a
  project's production branch: a preview branch cannot roll back (code
  8000040), and a direct upload cannot be retried (code 8000055). In one
  `mokly-app` project, `production` is the production branch, and
  `main-preview` and `pr-N` are preview branches.
- **Problem:** The plan cannot restore `main-preview` or `pr-N` with a
  Pages rollback.
- **Impact if no action:** After a failed main-preview or PR release, the
  branch serves the new app against the restored old API until the next
  release.
- **Root question:** How does a release switch an environment's app build
  and API so that a failure at any step leaves the previous pair serving
  together, in production, main-preview and each PR preview? (The options
  check replaced "how does each environment get back its build", which
  assumed the build goes live before the rollout and needs a restore.)
- **Options:**
  - **A.** Two projects. `mokly-app` holds production on its production
    branch. `mokly-app-preview` holds main-preview on its production branch,
    `main-preview`, and the PR previews on preview branches `pr-N`. Both
    stable environments restore with the Pages rollback API. A failed PR
    release keeps its new build until the next push, and the PR comment says
    so. Cost: a second project; PR previews lose the restore that the
    2026-12-01 design call gave them. Effort: Small.
  - **B.** One project. Each release uploads its Pages build as a GitHub
    Actions artifact. A failed release downloads the artifact of the last
    successful release of that environment and deploys it again. Cost:
    finding that run and its artifact, the artifact retention (90 days by
    default), and a restore step that can fail on its own. Effort: Medium.
  - **C.** A, and PR previews also restore by B's artifact redeploy. Cost:
    the artifact plumbing of B for PR previews only. Effort: Medium.
  - **D.** One project per environment, PR previews included: each PR
    project's production branch can roll back. Cost: a project per open PR,
    created and deleted by the preview workflow through the REST API.
    Effort: Medium.
  - **E.** Switch after the release passes, in one project (added by the
    options check). Each release first deploys its build to a candidate
    branch that no router host maps to: `production-next`,
    `main-preview-next` or `pr-N-next`. The smoke check reads the candidate.
    After the smoke check passes, the release deploys the same files to the
    serving branch; Pages skips files it already holds. A failure at any
    earlier step never touches the serving branch, so no environment needs a
    restore. When the serving branch has no deployment yet, the release
    deploys there directly. Cost: two deployments per release, against the
    100-newest retention and the build limit that Milestone 2 could not
    settle; a promote that fails after the smoke check leaves the new API
    with the old app until the next release; destroy deletes two branches
    per PR. Effort: Medium.
  - **F.** Rebuild the previous revision (added by the options check). The
    release reads the live revision from the branch's `/_config` first, and
    after a failure rebuilds and deploys it. Cost: a full app build in the
    failure path; for a PR the rebuild runs PR code in its own job without
    the token. Effort: Medium.
- **Left out:** A new revision-named branch for each release, switched after
  the smoke check: E's fixed candidate branch is better on every point, with
  no new alias that waits for its certificate and nothing per release to
  delete. No restore in any environment: it fails the goal for production. A
  router pointer to a deployment-specific
  `<hash>.<project>.pages.dev` address: it is the pointer store of decision 1
  option A, which the user did not choose.
- **Wider fix:** E. The serving branch changes only after every check
  passes, so a failure of any kind before the switch leaves the old pair
  serving. A to D and F must each hook every failure path after the deploy:
  today a failure between the Pages deploy and `helm upgrade` (in
  `rollout.sh`, the PR `release` job or `preview-deploy.sh`) runs no Helm
  rollback. A's separate production project is also no credential boundary,
  because the Pages token has account scope.
- **Previous examples:** None found.
- **Recommendation:** E. It keeps the previous build and API together after
  a failure at any step, in every environment, with no restore code, and it
  keeps the one project that this branch's pages and the router follow-up
  describe. After the router switch, users also get the new app after the new
  API passes, not up to 15 minutes before it. (The first pass recommended A,
  which drops the PR pairing and still has to hook every failure path.)
- **Action:** answered by the user: A.

## Milestone 1: Documentation and protocol

Depends on: none

State the new hosting requirements. Each page that describes behaviour that
a later milestone builds gets a status line that links that milestone. The
router switch and the GKE deletion are built by `plans/follow-ups/app-router-switch-to-pages.md`,
so the pages that describe them link that item.

- [x] `docs/protocol/cloud/web-app.md`: a Pages project serves the export at
      `/` with the same fallback, 404, health, config and cache rules; the
      revision check moves to the release.
- [x] `docs/protocol/cloud/origin-router.md`: the router serves app paths from
      the environment's `mokly-app` branch in place of the app-origin proxy,
      and an unprovisioned PR gets the router's no-store 404.
- [x] `docs/protocol/cloud/viewer.md`: the CSP header comes from the build's
      `_headers` file, not the static server.
- [x] `docs/protocol/cloud/marketing-site.md`, `pr-preview-environments.md`,
      `preview-scripts.md`, `deployment-smoke-checks.md`,
      `repository-verification.md`: drop the app workload, the internal app
      host and the app image.
- [x] `docs/protocol/cloud/desktop-app.md`, `desktop-bundle.md`,
      `desktop-distribution.md`: name the build configuration writer and the
      Pages-served `/_config` in place of the app image.
- [x] `docs/architecture/cloud.md`: the app row.
- [x] Run `npm run format:check` and `npm test -- tests/markdown_links.test.ts`.

## Milestone 2: Verify Pages behaviour

Depends on: none

Settle the open points of option E before the build and the router depend on
them. This needs a Cloudflare Pages token, so the user or an operator runs
the deploys, or grants a temporary secret. Save the results under
`.context/app-on-cloudflare/`.

- [x] Create a scratch Pages project. Deploy one real build with `404.html`,
      `_headers`, `_health` and `_config` to its production branch and to a
      `pr-1` branch.
- [x] Record, for both aliases: the status and body for a missing asset, a
      missing extensionless path and `/index.html`; every header that Pages
      adds; whether `_headers` sets the CSP, the cache headers and the JSON
      type of `_health` and `_config`; whether Pages adds `noindex` to branch
      aliases.
- [x] Record whether a branch alias can roll back to an earlier deployment,
      whether direct uploads count against the plan's deploy limit, and the
      export's file count against the 20,000-file limit.
- [x] Delete the scratch project.
- [x] Update this plan for each result that differs from its design.

Results (2026-12-01): `.context/app-on-cloudflare/pages-findings.md`. Every
serving rule holds through `_headers` and `404.html`. Pages adds
`Access-Control-Allow-Origin: *` and `Referrer-Policy` to every response, and
`X-Robots-Tag: noindex` on preview-branch aliases; `/index.html` returns 308
to `/`. Only a project's production branch can roll back; a preview branch
cannot, and a direct upload cannot be retried, which decision 3 answers. A
new branch alias fails TLS for about two minutes. Wrangler 4.164
`pages project create` delegates to Workers, so projects are created through
the REST API or the dashboard. Whether direct uploads count against the
500-builds limit is not documented.

## Milestone 2a: Two Pages projects in the docs

Depends on: 2

Decision 3 replaced the one `mokly-app` project of Milestone 1 with two
projects and dropped the PR restore.

- [x] Update the pages that name the one project or its branches:
      `docs/protocol/cloud/web-app.md` (the hosting section and its decision),
      `origin-router.md`, `marketing-site.md`, `pr-preview-environments.md`,
      `deployment-smoke-checks.md`, `preview-scripts.md`,
      `infrastructure-promotion.md`, `docs/architecture/cloud.md` and
      `cloud-data-flows.md`: production on `mokly-app` at
      `mokly-app.pages.dev`, main-preview on the production branch of
      `mokly-app-preview` at `mokly-app-preview.pages.dev`, and PR previews at
      `pr-N.mokly-app-preview.pages.dev`.
- [x] State the restore rules: a failed stable release, at any step after its
      Pages deploy, rolls the environment's project back to the production
      deployment that was live before the release; a failed PR release keeps
      its new build until the next push.
- [x] Update the host map of `plans/follow-ups/app-router-switch-to-pages.md`.
- [x] Run `npm run format:check`, `npm test -- tests/markdown_links.test.ts`
      and `cargo xtask source-file-length-lint`.

## Milestone 3: PR Pages deploys run no PR code with the token

Depends on: none

Design call (agent, 2026-12-01): `site.yml` and the Mokly preview deploy of
`preview.yml` run their PR deploys on `pull_request`. For a same-repository
pull request, GitHub runs the workflow file of the PR and gives it the
repository secrets, so a PR that edits the workflow can read the Pages token
whatever the job layout. Splitting the job inside that workflow (option A of
`plans/follow-ups/pr-jobs-hold-account-pages-token.md`) therefore fails the
goal of the user's decision. Only a deploy job whose definition comes from
`main`, with the token in a GitHub environment that only `main` may use,
meets it. The app preview of `preview.yml` already uses this model:
`pull_request_target` with a `prepare` job that checks out `main` and a
`release` job in the `preview` environment.

- [x] Move the PR deploys of `site.yml` and of the Mokly preview in
      `preview.yml` to `pull_request_target` jobs. A build job checks out
      the PR head, builds without any secret and without a dependency cache,
      and uploads the build as an artifact. A deploy job in a GitHub
      environment, `cloudflare-pages`, checks out `main`, downloads the
      artifact, and runs `main`'s pinned
      `wrangler pages deploy --branch pr-N`. Keep the fork and release-please
      guards, the PR comments and the close cleanup.
- [x] Every job that reads the Pages token runs in the `cloudflare-pages`
      environment and reads the token as an environment secret. No workflow
      reads `CLOUDFLARE_PAGES_API_TOKEN` or `CLOUDFLARE_API_TOKEN` as a
      repository secret.
- [x] Keep production branch deploys in `main` push jobs only.
- [x] Document the operator steps in `docs/ops/secrets.md`: create the
      `cloudflare-pages` environment with a deployment branch rule for `main`
      only, move the token into it, and delete the repository secrets.
      Update the site README and the `xtask` workflow tests.
- [x] Delete `plans/follow-ups/pr-jobs-hold-account-pages-token.md`, whose
      wider fix this milestone applies, and drop its link from
      `plans/follow-ups/origin-router-token-ref-wording.md` if any.

## Milestone 4: Pages build in place of the app image

Depends on: 1 and 2

Build each environment's app as a Pages-ready folder, not a container image.

- [x] Move `infra/docker/app-build-config.mjs` to `packages/app/scripts/` and
      update `packages/desktop/scripts/build.mjs` and the
      `desktop-release.yml` path filter.
- [x] Add, beside `infra/scripts/build-app.sh`, a build that writes
      `.context/app/<environment>/`: the export, `build-config.json`,
      `_config`, `_health`, an empty `404.html`, and a `_headers` file with
      the CSP from `build-config.json`, `X-Content-Type-Options` and
      `no-cache` on `/*`, then one exact rule per hashed file that detaches
      `Cache-Control` with `! Cache-Control` and sets `immutable`, and
      `no-store` with `application/json` for `_health` and `_config`. `build-release.sh` builds one per environment.
- [x] Add tests of the new build and its generated `_headers`. Keep
      `infra/tests/test_app_server.py` and the app archive cases of
      `test_release.py` while the app image stays.
- [x] Give the `_headers` generator and `infra/docker/app-server.mjs` one
      shared CSP function, so the desktop CSP contract test covers both.
- [x] Add the Pages build to the `cloud-infrastructure` suite. Keep the app
      image in `check-image.sh` and the suite: decision 2 keeps the GKE app
      until `plans/follow-ups/app-router-switch-to-pages.md` removes it.

## Milestone 5: Stable releases deploy to Pages

Depends on: 2, 2a and 4

The router and the GKE app do not change yet.

On 2026-12-07 the agent created both projects through the REST API, at the user's request: `mokly-app` (production branch `production`, `mokly-app.pages.dev`) and `mokly-app-preview` (production branch `main-preview`, `mokly-app-preview.pages.dev`). Both hold no deployment yet. The runbook step below still documents how to create them.

- [x] Document the operator step in `docs/ops/deploy.md`: create the
      Pages projects that decision 3 names, through the REST API or the
      dashboard, because Wrangler 4.164 `pages project create` delegates to
      Workers.
- [x] `deploy.yml`: `release-main-preview` deploys the main-preview build to
      the production branch `main-preview` of `mokly-app-preview`, and
      `release-production` deploys the production build to the production
      branch `production` of `mokly-app`, each before its Helm rollout, in the
      `cloudflare-pages` environment. Only these `main` jobs hold the token.
- [x] Before the deploy, record the ID of the live production deployment of
      the project, because a Pages rollback adds no deployment. When the
      release fails at any later step, including a failure before
      `helm upgrade`, roll the project back to that ID with
      `POST .../deployments/{id}/rollback`. A release with no earlier
      deployment has nothing to restore.
- [x] `render-values.py` reads `MKC_*APP_CONFIG` for the API settings outside
      the app loop.
- [x] `smoke.py`: the environment's Pages alias answers `/_config` with the
      release revision and passes the app-served and boot-asset checks. It
      sends a browser user agent, because Cloudflare's bot check answers
      error 1010 to the default Python one (check whether the current
      `User-Agent: mkc-smoke` passes, and update
      `deployment-smoke-checks.md` if it changes), and retries a new alias's TLS
      failures for up to three minutes. Update `test_smoke.py`.

## Milestone 6: PR previews deploy to Pages

Depends on: 2a, 3 and 4

- [x] `preview.yml`: the token-free build job builds the `pr-N` app build,
      and the deploy job of Milestone 3 deploys it to branch `pr-N` of
      `mokly-app-preview` before the Helm release.
- [x] A failed PR release keeps its new build, as decision 3 says. The PR
      comment says that the app build is newer than the API until the next
      push. Add that line to the comment texts in
      `docs/protocol/cloud/preview-seed.md`.
- [x] Preview destroy deletes the branch's deployments, as
      `scripts/cloud/site/cleanup.sh` does for the site.
- [x] Update `test_lifecycle.py` and the preview workflow `xtask` tests.

Design calls (agent, 2026-12-08): the `app-pages` job checks the build's
`build-config.json` against the preview's origins and revision before it
deploys, as Web application requires of every release; and
`app-pages-cleanup` runs before the namespace deletion, because the app build
holds no preview data. Report: `.context/app-on-cloudflare/m6-report.md`.

## Milestone 7: Verification, commit, review, and pull request

Depends on: every other milestone

Merge decisions of `origin/main` (f5964a93a): `.context/app-on-cloudflare/merge-justifications.md`.

- [ ] Run the targeted tests and the complete gate named in `AGENTS.md`.
- [ ] Commit with Conventional Commits and push the branch.
- [ ] Review the complete local diff against `origin/main` with the
      `implementation-review` skill after the push. Report the findings,
      then apply the fix rule: fix the `fix now` findings, record
      follow-up items under `plans/follow-ups/` for the rest, re-review
      once, and report.
- [ ] Delete this plan when the `plans` skill says, under "Deleting the
      plan".
- [ ] Open the pull request. Its description gives the decisions and the
      design calls of this plan with their dates, a permalink to this plan,
      and the follow-up items that the change adds, with
      `plans/follow-ups/app-router-switch-to-pages.md` first.

## Post-merge follow-up (non-blocking)

- [ ] After a Deploy run releases main-preview and production to Pages,
      start the second branch from `plans/follow-ups/app-router-switch-to-pages.md`.
