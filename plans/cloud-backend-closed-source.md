# Cloud backend closed source

Status: Active. On branch `calummoore/cloud-logic-closed-source-ku4i`, no
pull request yet. The pull request that completes the work deletes this plan,
as the `plans` skill says. Cal asked to check this plan before the
implementation starts, so no milestone starts before his answer.

Mokly Cloud's backend becomes closed source. This repository becomes the
private repository `mokly-ai/mokly-cloud`. A new public repository
`mokly-ai/mokly` starts with no history. It holds Mokly, the cloud
frontends, and the public API contract. Code flows only from public to
private: the private repository depends on one pinned public commit. This
plan prepares the split in this repository, so that the public paths build
and test alone. The cut itself, and the work in the two new repositories
after it, are in the post-merge section, because they happen after this pull
request merges.

The change does not cover code that is public now. Each copy of it made
before the cut stays usable under AGPL-3.0.

Contract owners:

- [Repository layout](../docs/protocol/repository-layout.md).
- [Package and consumer boundary](../docs/architecture/package-boundary.md).
- The [API contract guide](../docs/api/README.md).
- [Repository cutover](../docs/ops/repository-cutover.md), the runbook that
  the split runbook follows.

Replaced ways:

- One public repository with workspace use of Mokly → two repositories, with
  the private side on one pinned public commit. Consumers: the root Cargo and
  npm workspaces, `xtask`, `ci.yml`, the deploy, foundation, and preview
  workflows, the Dockerfiles under `infra/docker`, the dev stack, and the app
  browser specs. Moved in Milestones 3 to 5. Deleted in the post-merge cut.
- The API contract inside `mkc-api` → the public contract crate. Consumers:
  `mkc-api`, `cargo xtask openapi`, and the app type generation. Moved and
  deleted in Milestone 2.

## Decisions

User decisions of 2026-12-09 and 2026-12-10, from the brainstorm in this
workspace. The notes are in `.context/cloud-closed-source/brainstorm.md`.

- **Goal and scope (item 1, C):** the whole backend goes private. Rejected:
  operations only, operations and the vendor adapters, and no change.
- **No reverse flow (2026-12-09):** no code moves from private to public.
  Rejected: a private monorepo with a public export.
- **Dependency form (item 2):** a pinned dependency, not a git submodule.
- **Frontends (item 3, E):** the app, the desktop app, the tokens, the site,
  and the cloud mockups stay public. A public contract crate writes
  `openapi.json`. The app browser specs move to the private repository.
  Rejected: all private, app private with site public, a hand-owned API
  document with a fake API, and a hand-owned document with private specs.
  Reason: the desktop app stays open source, and Rust stays the one source of
  the API types.
- **Frame probe (2026-12-09):** its source stays public. The private catalogue
  server takes it from the pinned public commit.
- **Pin (item 5, C):** the private repository stores one public commit ID.
  Rust uses Cargo git dependencies at that commit. The private CI builds the
  app image and the frame probe from the same commit. A bot opens a PR that
  moves the pin after each public push. Rejected: stable releases only, npm
  snapshots, and public CI that publishes images.
- **History (item 4, B, 2026-12-10):** this repository becomes private and
  takes the name `mokly-ai/mokly-cloud`. Cal deletes the archived repository
  of that name first. The new public `mokly-ai/mokly` starts with no history,
  from one import commit. Rejected: this repository stays public, and a
  history rewrite in place.
- **Docs (item 6, A):** each doc goes with the code that it describes. Pages
  about the public parts stay public. Pages about the server, storage,
  billing internals, builds, previews, and operations go private. Rejected:
  all docs private, and all docs public.
- **Licence of the linked public code (item 7, A, 2026-12-10):** MIT for
  `mkc-api-contract`, `mkc-domain`, `mkc-live-interface`,
  `mkc-mokly-contract`, `mkc-upload-memory`, `mkc-upload-memory-interface`,
  the email definitions under `docs/mockups/src/emails`, and
  `packages/tokens`. The private server links or embeds them, and an
  outside AGPL contribution would oblige it to publish its source. Rejected:
  AGPL with a contributor licence agreement, AGPL with no outside
  contributions, AGPL with a linking permission, and AGPL with MIT
  contributions through a sign-off. The options check report is
  `.context/cloud-backend-closed-source/options-check-item-7.md`.

## Design calls

Calls of 2026-12-10, by the agent:

- The contract crate is `mkc-api-contract`. It holds the route stubs, the
  data types, the error reasons, and the document writer. The error mapping
  from internal errors stays in `mkc-api`.
- The public crates are `mkc-api-contract`, `mkc-domain`,
  `mkc-email-templates`, `mkc-live-interface`, `mkc-mokly-contract`,
  `mkc-upload-memory`, and `mkc-upload-memory-interface`. Each of them uses
  only the others. The other 24 `mkc-` crates go private.
- Every mockup stays public: `examples/basic`, `docs/mockups` with its
  email definitions, `apps/mockups`, and `mokly.config.json`.
- `mkc-email-templates` goes public under MIT with the email definitions
  that generate it, as item 7 applies to the embedded email HTML. The
  mockup generator writes it, and a mockup spec reads it.
- `apps/worker`, the origin router, goes private. It is operations, not a
  frontend.
- The desktop release and site workflows stay public, because they build only
  public code. Their secrets move to protected environments of the new public
  repository. The deploy, foundation, and preview workflows go private.
- The cloud `xtask` suites move into a new crate `mkc-xtask`, which uses the
  public `xtask` library. After the cut, it uses the pinned public commit.
- The app browser specs and their helpers move into a new package,
  `apps/app-browser-tests`. It reads the app from the workspace now, and from
  the pinned public checkout after the cut.
- A dry run proves the split before the cut. It copies the public paths into
  a temporary folder and runs the public gate there. This adds no gate to
  `cargo xtask check`.
- The scripts that build the served app bundle stay public. The private
  Dockerfile only copies their output, so the public app keeps its full
  build source public under the AGPL.
- An app store target for the app or the desktop app needs its own licence
  decision first, because store terms conflict with the AGPL.
- Backend work that merges before the cut is public. Hold sensitive backend
  features until the cut.
- The Google Cloud trust already has a second entry for the name
  `mokly-ai/mokly-cloud`. Setting it to the ID of this repository trusts both
  names, so the deploys go on through the rename.
- Hold the task of `plans/follow-ups/repository-cutover-after-merge.md` that
  removes the legacy repository input of the Google Cloud trust. The cut
  reuses that input, so the task waits until the split ends.
- The archived `mokly-ai/mokly-cloud` is deleted on the day of the cut, after
  a mirror backup. Until then, GitHub can still restore it.
- The public repository starts under the temporary name
  `mokly-ai/mokly-public-temp` and takes the name `mokly-ai/mokly` at the
  switch, as Cal proposed on 2026-12-11. Its CI and settings are proven
  before the switch, and the npm trusted publisher keeps working because it
  names the repository `mokly-ai/mokly`. Its history may hold more than one
  copy commit.

## Milestone 1: Documentation and protocol

Depends on: none

State the two-repository layout, the boundary, and the pin as the
requirements in force, with status lines that link the milestones below.

- [ ] Rewrite `docs/protocol/repository-layout.md`: the public and private
      path lists, the licence scope, the boundary in both directions, and the
      pin in place of workspace use.
- [ ] Update `docs/architecture/package-boundary.md` and
      `docs/architecture/cloud.md` for the pin and the contract crate.
- [ ] Update `docs/api/README.md`: `mkc-api-contract` writes the document.
- [ ] Update `docs/product-direction.md`, whose repository and licensing line
      is out of date.
- [ ] Write the split runbook `docs/ops/repository-split.md`. It holds the
      operator steps of the post-merge section, with a check for each step.
- [ ] Update `README.md`, `AGENTS.md`, and `CLAUDE.md` for the coming layout.

## Milestone 2: Public API contract crate

Depends on: 1

Move the API contract out of `mkc-api` into `mkc-api-contract`. The document
and the server behaviour do not change.

- [ ] Split the mixed files. Their data types move, and their logic stays:
      `error.rs`, `upload.rs`, `upload_plan.rs`, `configuration.rs`, and
      `viewer/publication_state.rs` of `mkc-api`.
- [ ] Move `src/contract/` and the `views`, `input`, `payload`, `operation`,
      and `error_data` types, with the view and input types of `builds`,
      `github`, `billing`, and `viewer`.
- [ ] Move `PublicationState` out of `mkc-store-interface`, because the
      contract uses it (`contract/scalars.rs:4`).
- [ ] Give the document the licence of the contract crate in place of
      "Proprietary" (`contract/metadata.rs:19`).
- [ ] `mkc-api` uses the crate. `route_contract.rs` still checks the routes
      against the document at start-up.
- [ ] `cargo xtask openapi --check` writes the same `openapi.json` bytes.
- [ ] Move the contract tests with every assertion.

## Milestone 3: Public paths read no private file

Depends on: 1

- [ ] Move `infra/docker/app-build-config.mjs` and
      `infra/docker/app-server.mjs` into `packages/app` or
      `packages/desktop`, and the preview verifier fixture into the app
      tests.
- [ ] Move the preview verifier call of `scripts/cloud/dev-api.sh` into a
      script that stays with the dev stack.
- [ ] Move the 72 app browser specs and their server helpers into
      `apps/app-browser-tests`. The 30 logic tests stay in `packages/app`.
- [ ] Move the smoke fixture `scripts/cloud/fixtures/publication-smoke-v0.14`
      that `docs/mockups/src/_tests_/output-tracking.test.ts` reads, or give
      the test its own copy.
- [ ] Find each other public file that reads a private path, and move it.

## Milestone 4: Split xtask and CI

Depends on: 2, 3

- [ ] Create `mkc-xtask` with the cloud suites that need private crates: the
      cloud Rust, migrations, database, images, preview, and smoke suites.
- [ ] Keep the public cloud suites in `xtask`: the contract crate, OpenAPI,
      app logic tests, desktop, site, tokens, and cloud mockups.
- [ ] Split `ci.yml` into the public jobs and a `cloud-ci.yml` with the
      private jobs. The required job keeps every job until the cut.
- [ ] Sort the ast-grep rules, `fixtures/`, `docker-compose.yml`, and
      `diesel.toml` into the public and private lists.

## Milestone 5: Docs split

Depends on: 1

- [ ] Sort each page of `docs/protocol/cloud`, `docs/architecture`,
      `docs/development`, and `docs/ops` into the public or the private list.
      Save the list under `.context/cloud-backend-closed-source/`.
- [ ] Each public page that links a private page names it in plain text.
- [ ] Sort the cloud follow-up items under `plans/follow-ups/` by the code
      that each names.

## Milestone 6: Licences

Depends on: 2

- [ ] Set MIT on the code that item 7 names: the manifests, `LICENSE`, and
      the licence scope of the layout page.

## Milestone 7: Dry run of the split

Depends on: 4, 5, 6

- [ ] Copy the public paths into a temporary folder and run the public gate
      there. Save the result under `.context/cloud-backend-closed-source/`.
- [ ] Build the private remainder against that copy through a local Cargo
      git dependency and a local checkout.

## Milestone 8: Verification, commit, review, and pull request

Depends on: every other milestone

- [ ] Run the targeted tests and the complete gate named in `AGENTS.md`.
- [ ] Commit with Conventional Commits and push the branch.
- [ ] Review the complete local diff against `origin/main` with the
      `implementation-review` skill after the push. Report the findings,
      then apply the fix rule: fix the `fix now` findings, record
      follow-up items under `plans/follow-ups/` for the rest, re-review
      once, and report.
- [ ] Delete this plan when the `plans` skill says, under "Deleting the
      plan".
- [ ] Open the pull request as the `finish-work` skill says. Its
      description into `main` starts with the
      `Needs an answer before merge` section. It also gives the decisions and the design calls of
      this plan with their dates, a permalink to this plan, and the
      follow-up items that the change adds.

## Post-merge follow-up (non-blocking)

The split runbook of Milestone 1 gives each step with its check. Do the steps
in this order. The public repository is set up under a temporary name first,
so that the switch itself is three quick steps. From the final copy to the
last rename, no Mokly change merges anywhere, so that no code flows from
private to public.

- [ ] Create the public `mokly-ai/mokly-public-temp`. Copy the public paths
      into it with the split script of Milestone 7, as one commit.
- [ ] Set it up: the `npm`, `desktop-release`, and site environments and
      secrets, the branch protection, the labels, and Release Please with a
      bootstrap commit. Leave the npm release job off until the switch.
- [ ] Run its CI on GitHub and fix each failure in this repository. Then
      copy again.
- [ ] Set `MKC_LEGACY_REPOSITORY_ID` to the ID of this repository and apply
      the trust change, so that Google Cloud trusts both names.
- [ ] Cal deletes the archived `mokly-ai/mokly-cloud`, after a mirror
      backup.
- [ ] Freeze Mokly merges. Copy the public paths a last time.
- [ ] Make this repository private, and rename it to `mokly-ai/mokly-cloud`.
- [ ] Rename `mokly-ai/mokly-public-temp` to `mokly-ai/mokly`. Check that the
      npm trusted publisher, which names `mokly-ai/mokly`, `release.yml`, and
      the `npm` environment, publishes from it. Turn on the release job.
- [ ] In the private repository, delete the public paths, add the pin, the
      Cargo git dependencies, the checkout of the pinned commit in CI and in
      the Dockerfiles, and the pin bot.
- [ ] Watch the first private deploy and the first public release.
- [ ] Remove the old name from the trust, as
      `docs/ops/repository-retirement.md` did after the last move.
