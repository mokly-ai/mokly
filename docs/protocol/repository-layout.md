# Repository Layout

Status: These parts are not built yet: the dry run of the split and the public root manifests of the copy (Milestone 7 (`plans/cloud-backend-closed-source.md#milestone-7-dry-run-of-the-split`)), and the two repositories with the pin (the cut (`plans/cloud-backend-closed-source.md#post-merge-follow-up-non-blocking`)).

Mokly is the open-source toolkit: the Rust core, the `mokly` command, and the
npm packages that build, serve, and view mockup catalogues. Mokly Cloud is its
hosted companion. It publishes the catalogue of each branch, posts a GitHub
check, and hosts the viewer. This contract defines the two repositories, the
paths of each, the catalogue that holds the mockups, the crate names, the
license of each path, and the dependency boundary. The
[package and consumer boundary](../architecture/package-boundary.md) defines
the boundary between Mokly and every consumer, the cloud included.

## Repositories

- Until the cut, one public repository, `mokly-ai/mokly`, holds every path.
  This page calls it the shared repository.
- The private repository `mokly-ai/mokly-cloud` holds the private paths. At
  the cut, the shared repository becomes private and takes this name.
- The public repository holds the public paths. It is a new repository that
  takes the name `mokly-ai/mokly` at the cut. It starts with none of the
  history of the shared repository.

Decision: the whole backend is private, so that competitors cannot see the
server code. Closing only the operations, with or without the vendor adapters,
and no change were rejected. Decision: code flows only from the public
repository to the private repository. A private monorepo with a public export
was rejected. Decision: the public repository starts without the history of
the shared repository. Keeping the shared repository public and rewriting its
history in place were rejected. Decision: the cloud frontends and the API
contract are public, so that the desktop app stays open source and Rust stays
the one source of the API types. All frontends private, the app private with
the site public, and a hand-written API document were rejected.

## Directories

| Path                      | Repository | Owns                                                                                                                  |
| ------------------------- | ---------- | --------------------------------------------------------------------------------------------------------------------- |
| `crates/mokly-*/`         | Public     | The Mokly Rust core, one crate in each directory                                                                      |
| `crates/mkc-*/`           | Both       | The cloud Rust crates: the API contract, the API, the catalogue server, the stores, and their adapters                |
| `xtask/`                  | Public     | The task runner and its public suites; `cargo xtask check` is the public gate                                         |
| `packages/`               | Public     | The Mokly packages `mokly`, `viewer`, `ui`, `model`, `frame`, the native targets, and three cloud projects            |
| `packages/app/`           | Public     | The Expo app: account entry, onboarding, settings, and the hosted viewer                                              |
| `packages/desktop/`       | Public     | The Electron desktop shell that serves the web export of the app                                                      |
| `packages/tokens/`        | Public     | `@mokly-cloud/tokens`, the design tokens of the cloud projects                                                        |
| `apps/site/`              | Public     | The static Astro marketing, documentation, and legal site                                                             |
| `apps/worker/`            | Private    | The Cloudflare Worker that routes the shared public origin                                                            |
| `apps/mockups/`           | Public     | The scripts that build the root catalogue and test the cloud mockups                                                  |
| `apps/app-browser-tests/` | Private    | The app browser specs and their server helpers                                                                        |
| `examples/`               | Public     | The Mokly example catalogues: the demo screens that Mokly's product tests use                                         |
| `tests/`                  | Public     | The Mokly tooling tests and browser specs                                                                             |
| `docs/guides/`            | Public     | The Mokly user guides, which ship with `@mokly/mokly`                                                                 |
| `docs/protocol/`          | Public     | The Mokly protocol docs and this contract                                                                             |
| `docs/protocol/cloud/`    | Both       | The cloud protocol docs                                                                                               |
| `docs/architecture/`      | Both       | The architecture docs; `cloud.md` describes the cloud                                                                 |
| `docs/development/`       | Both       | The developer guide                                                                                                   |
| `docs/api/`               | Public     | The OpenAPI document that the public API contract crate writes, and its guide                                         |
| `docs/assets/`            | Public     | The images that the root `README.md` shows                                                                            |
| `docs/design/`            | Public     | The Mokly design mockups of the Browse shell, with their styles and shared design components                          |
| `docs/mockups/`           | Public     | The source, styles, and assets of the cloud mockups, and the email definitions                                        |
| `docs/ops/`               | Private    | The cloud operations runbooks                                                                                         |
| `infra/`                  | Private    | Terraform, the workload images, Helm, the deployment scripts, and their tests                                         |
| `scripts/`                | Public     | The Mokly developer, verification, and release scripts                                                                |
| `scripts/cloud/`          | Private    | The cloud developer and smoke scripts                                                                                 |
| `rules/`                  | Public     | The ast-grep rules and their cases, `sgconfig.yml`, which configures them, and the ESLint rules of the cloud projects |
| `fixtures/`               | Public     | The shared inputs of the cloud tests and smokes, which public tests read                                              |
| `plans/`                  | Private    | The plans and follow-up items                                                                                         |
| `.github/`                | Public     | The actions and the workflows, except the private workflows                                                           |
| `mokly.config.json`       | Public     | The catalogue of every product design: the cloud mockups and the Mokly design mockups                                 |
| `diesel.toml`             | Private    | The Diesel configuration of the cloud migrations                                                                      |
| `docker-compose.yml`      | Private    | The local Postgres and mail services of cloud development                                                             |

The Repository column names the repository of each path after the cut. These
`mkc-` crates are public: `mkc-api-contract`, `mkc-domain`,
`mkc-email-templates`, `mkc-live-interface`, `mkc-mokly-contract`,
`mkc-upload-memory`, and `mkc-upload-memory-interface`. Every other `mkc-`
crate is private, such as `mkc-api`, `mkc-catalogue-server`, `mkc-db`, and
`mkc-xtask`. The other root files and dot folders are public. `apps/README.md`,
`apps/tsconfig.json`, and `apps/_tests_/` are public AGPL paths. Every mockup
is public. `docs/README.md` and `docs/product-direction.md` are public, and
`docs/private-docs.md` and `docs/protocol/ci-workflow-cloud.md` are private.

The private workflows are the deploy and foundation workflows, `cloud-ci.yml`,
`site-deploy.yml` with the production site deploy, `preview.yml` with the cloud
preview environments, and the private Testbox. The site source, the site pull
request previews of `site.yml`, the previews of the root mockup catalogue in
the Pages project `mokabook`, under
[repository preview deployments](./npm-preview-deployments.md), and their
trusted deploys in `pr-previews.yml` are public.

`scripts/split/public-paths.txt` is the exact list of the public paths, one
glob a line in the glob form of git pathspecs. It names each public page of the
folders that the table sorts as both, and each public workflow. A path that no
glob matches is private, also inside a public row, so a new public file needs a
glob. Decision: a committed glob list with every other path private, so that a
missing entry fails the checks of the public copy instead of publishing a file.
Markers in the pages and the follow-up items, a list of the pages of the mixed
folders only, and private pages in private folders were rejected.

A public file names a plan, a follow-up item, or a private page in plain text:
its path in a code span, with its anchor. Each doc goes with the code that it
describes. Decision: a doc about a public part is public, and a doc about the
server, storage, billing internals, builds, previews, or operations is private.
All docs private and all docs public were rejected. Decision: the origin router
is private, because it is operations, not a frontend.

Decision: the cloud protocol docs live under `docs/protocol/cloud/`, not beside
the Mokly docs, because names such as `viewer.md` are ambiguous there.
Decision: the app and the desktop shell live under `packages/`, not under
`apps/`. The desktop app bundles them with the viewer, UI, model, frame, and
token packages. Release Please gives a release component one folder, so only
one folder that holds all of them lets one component watch the whole bundle.

## Mockup Catalogues

The root `mokly.config.json` is the one catalogue of every product design, and
`examples/basic/` holds the demo screens that Mokly's product tests use.
[Mockup catalogues](./repository-mockup-catalogues.md) defines both catalogues,
their parts, their tests, and the decisions on them.

## Workspaces

Each repository has one Cargo workspace and one npm workspace at its root.
Until the cut, the shared repository has one of each for every path. The Cargo
workspace uses resolver 3. `rust-toolchain.toml` pins Rust 1.98.1, and 1.98.1
is the `rust-version` of every crate. No crate is published to crates.io, so
the minimum Rust version can rise without a cost to a consumer.

The npm workspace has one lockfile, `package-lock.json`. The `packageManager`
field pins npm 11.21.0. One React version serves the viewer, the UI package,
and the cloud app, so that the app bundle holds one React instance. Expo and
React Native set the upper bound of that version.

## Crate Names

A Mokly crate is named `mokly-<area>`, and a cloud crate is named
`mkc-<area>`. Every cloud crate has the `mkc-` prefix, the mail crates and
`mkc-xtask` included. The task runner is `xtask` and has no prefix. The prefix
decides the Mokly boundary rule of a crate. The Directories section decides
its repository, and the License Scope section decides its license. The suffix
rules of the public cloud crates, such as `-interface`, are in the
[repository Cargo workspace](./cloud/repository-cargo-workspace.md#cargo-workspace).

## License Scope

The root `LICENSE` holds the MIT License and names the AGPL paths. The GNU
Affero General Public License, version 3 only, covers these public paths:
`packages/app/`, `packages/desktop/`, `apps/site/`, `apps/mockups/`,
`apps/README.md`, `apps/tsconfig.json`, `apps/_tests_/`, and `docs/mockups/`
outside `docs/mockups/src/emails/`.

The MIT License covers every other public path: the Mokly crates and
packages, `xtask`, the public cloud crates, `packages/tokens/`, the email
definitions under `docs/mockups/src/emails/`, the design mockups under
`docs/design/`, and the other public docs.

`LICENSES/AGPL-3.0-only.txt` holds the AGPL-3.0 text once for every AGPL
path. Each Cargo and npm manifest under an AGPL path sets its license to
`AGPL-3.0-only`. A third-party file that names its own license, such as a
notice under an AGPL path, keeps that license. Until the cut, the private
`mkc-` crates, the private apps under `apps/`, `infra/`, and `scripts/cloud/`
stay AGPL paths. The split takes back no license: each copy of a path made
before the cut stays usable under the license that the copy carries. Every
merge before the cut is public, so sensitive backend work waits until the
cut. An app store target of the app or the desktop app needs its own license
decision first, because store terms conflict with the AGPL.

Decision: MIT for the public cloud crates, the email definitions, and the
tokens, because the private server links or embeds them, and an outside AGPL
contribution would oblige it to publish its source. AGPL with a contributor
license agreement, AGPL with no outside contributions, AGPL with a linking
permission, and AGPL with MIT contributions through a sign-off were rejected.
Decision: the cloud mockups are an AGPL path, because they import the app
modules, and MIT code never depends on AGPL code. The email definitions import
only the tokens and React, so they keep that rule.
Decision: the design mockups live in `docs/design/`, an MIT path beside the
cloud mockups. One mockups home under `docs/mockups/` was rejected while that
path is AGPL, because the AGPL would then cover the Mokly design mockups.
Decision: AGPL-3.0 for the public cloud frontends and MIT for the rest, so
that a competing host of the frontends must publish its changes. MIT for
everything, MIT with a trademark policy, a source-available license, and
AGPL-3.0 for the whole repository were rejected. Decision: the `-only` form,
not `-or-later`, so that the terms stay under the control of the public
repository. Decision: one shared AGPL text, not a copy in each AGPL path,
because the `mkc-` crates alone would need many copies.

## Boundary

Mokly is app-independent, and it never depends on the cloud:

- No `mokly-*` crate depends on an `mkc-` crate, as a normal, dev, or build
  dependency.
- No Mokly package imports a cloud npm project. The cloud npm projects are
  every project under `apps/`, and `packages/app/`, `packages/desktop/`, and
  `packages/tokens/`.

The cloud may depend on Mokly. A check in the Repository suite of
[CI verification](./ci-verification.md#gate-ownership) enforces both rules.

The public paths never depend on the private paths:

- No public path depends on, imports, builds from, or reads a private path.
- The served app bundle and the frame probe build from public paths only.
- The public repository builds and tests from its public paths alone.

The private paths may use any public path. After the cut, they use it only
through the pin. A dry run proves the split before the cut: it copies the
public paths into a temporary folder and runs the public gate there.
Decision: a dry run, not a new gate in `cargo xtask check`.

### Workspace Use And The Pin

Until the cut, the cloud uses the workspace `@mokly/*` packages and `mokly-*`
crates directly, not published npm releases, and the public cloud frontends
keep that use after it. A Mokly change therefore reaches the cloud without a
release. While the cutover switch of the private workflows (Forks and
protection, `docs/protocol/ci-workflow-cloud.md#forks-and-protection`) is on,
the cloud deploys unreleased Mokly code from `main`.

After the cut, the private repository stores one public commit ID, the pin.
Its Rust crates use Cargo git dependencies at that commit. Its CI and its
Dockerfiles check out that commit, and build the app image and the frame probe
from it. The private CI deploys the production site from that commit, with the
Worker and the API. A bot opens a pull request that moves the pin after each
public push.

Decision: the production site deploy is private and runs at the pin, because a
new site route must reach the Worker and the reserved workspace names before
its release, as the origin router
(`docs/protocol/cloud/origin-router.md#routes-and-ownership`) requires. A
public site deploy was rejected, because it would release the route first.

Decision: a pinned dependency, not a git submodule, because a normal
dependency is simpler. Decision: one pinned commit, so that a change across
both parts needs no release and no version bump. Stable releases only, npm
snapshots, and public CI that publishes images were rejected.

`cargo xtask mokly-fixtures` regenerates the cloud contract fixtures from the
workspace CLI build and a frozen viewer client, not from installed npm
releases. The drift check of the gate fails when the committed fixtures differ
from that output.

## Related Docs

- [Package and consumer boundary](../architecture/package-boundary.md)
- [Configuration parts](./mokly-configuration-parts.md)
- [Mockup tooling](./cloud/mockup-tooling.md)
- [CI verification](./ci-verification.md)
- [CI workflow graph](./ci-workflow.md)
- [Developer test commands](./developer-test-commands.md)
