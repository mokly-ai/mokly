# Repository Layout

Status: The design mockups still live in the example catalogue, and the root `mokly.config.json` has only the cloud part. [Milestone 3 of the one mockup catalogue plan](../../plans/one-mockup-catalogue.md#milestone-3-move-the-design-mockups) moves them to `docs/design/` and adds the design part.

This repository holds one product in two parts. Mokly is the open-source
toolkit: the Rust core, the `mokly` command, and the npm packages that build,
serve, and view mockup catalogues. Mokly Cloud is its hosted companion. It
publishes the catalogue of each branch, posts a GitHub check, and hosts the
viewer. This contract defines where each part lives, which catalogue holds the
mockups, how the cloud crates are named, which license covers each path, and
the dependency boundary between the two parts. The
[package and consumer boundary](../architecture/package-boundary.md) defines
the boundary between Mokly and every consumer, the cloud included.

## Directories

| Path                   | Owns                                                                                                       |
| ---------------------- | ---------------------------------------------------------------------------------------------------------- |
| `crates/mokly-*/`      | The Mokly Rust core, one crate in each directory                                                           |
| `crates/mkc-*/`        | The cloud Rust crates: the API, the catalogue server, the stores, and their adapters                       |
| `xtask/`               | The task runner of both parts; `cargo xtask check` is the complete gate                                    |
| `packages/`            | The Mokly packages `mokly`, `viewer`, `ui`, `model`, `frame`, the native targets, and three cloud projects |
| `packages/app/`        | The Expo app: account entry, onboarding, settings, and the hosted viewer                                   |
| `packages/desktop/`    | The Electron desktop shell that serves the web export of the app                                           |
| `packages/tokens/`     | `@mokly-cloud/tokens`, the private design tokens of the cloud projects                                     |
| `apps/site/`           | The static Astro marketing, documentation, and legal site                                                  |
| `apps/worker/`         | The Cloudflare Worker that routes the shared public origin                                                 |
| `apps/mockups/`        | The scripts that build the root catalogue and test the cloud mockups                                       |
| `examples/basic/`      | The Mokly example catalogue: the demo screens that Mokly's product tests use                               |
| `tests/`               | The Mokly tooling tests and browser specs                                                                  |
| `docs/guides/`         | The Mokly user guides, which ship with `@mokly/mokly`                                                      |
| `docs/protocol/`       | The Mokly protocol docs and this contract                                                                  |
| `docs/protocol/cloud/` | The cloud protocol docs                                                                                    |
| `docs/architecture/`   | The architecture docs; `cloud.md` describes the cloud                                                      |
| `docs/development/`    | The developer guide                                                                                        |
| `docs/api/`            | The OpenAPI document that the cloud API contract generates, and its guide                                  |
| `docs/design/`         | The Mokly design mockups of the Browse shell, with their styles and shared design components               |
| `docs/mockups/`        | The source, styles, and assets of the cloud mockups                                                        |
| `docs/ops/`            | The cloud operations runbooks                                                                              |
| `infra/`               | Terraform, the workload images, Helm, the deployment scripts, and their tests                              |
| `scripts/`             | The Mokly developer, verification, and release scripts                                                     |
| `scripts/cloud/`       | The cloud developer and smoke scripts                                                                      |
| `rules/`               | The ast-grep rules and their cases; `sgconfig.yml` configures them                                         |
| `fixtures/`            | The shared smoke inputs of the cloud API                                                                   |
| `plans/`               | The plans and follow-up items of both parts                                                                |
| `.github/workflows/`   | The CI, release, preview, and deploy workflows of both parts                                               |
| `mokly.config.json`    | The catalogue of every product design: the cloud mockups and the Mokly design mockups                      |
| `diesel.toml`          | The Diesel configuration of the cloud migrations                                                           |
| `docker-compose.yml`   | The local Postgres and mail services of cloud development                                                  |

Decision: the cloud protocol docs live under `docs/protocol/cloud/`, not beside
the Mokly docs, because names such as `viewer.md` are ambiguous there.
Decision: the app and the desktop shell live under `packages/`, not under
`apps/`. The desktop app bundles them with the viewer, UI, model, frame, and
token packages. Release Please gives a release component one folder, so only
one folder that holds all of them lets one component watch the whole bundle.

## Mockup Catalogues

The root `mokly.config.json` is the one catalogue of every product design. It
has two [parts](./mokly-configuration-parts.md): the cloud part, whose base
folder is `docs/mockups/`, and the design part, whose base folder is
`docs/design/`. The design part keeps the entry paths of the design mockups,
such as `design/canvas/overview`. [Mockup tooling](./cloud/mockup-tooling.md)
defines the configuration and its commands. `npm run mockups:serve` serves the
catalogue for design work.

The example catalogue under `examples/basic/` holds only the demo screens.
Mokly's product tests use the example catalogue, not the root configuration.
The design mockups have no tests. A component that a design mockup renders has
its tests with its package. The cloud mockups keep their tests, which build the
root configuration and read only the cloud part.

Decision: one catalogue with a part for each product, so that one Browse shows
every product design. [Configuration parts](./mokly-configuration-parts.md#shapes)
gives the rejected shapes. Decision: the design mockups have their own folder
and no configuration of their own. Keeping them in the example catalogue and
giving them their own configuration were rejected, because the root
configuration would then copy their setup. Decision: the root catalogue holds
only product designs, so the demo screens stay out of it. A third part for the
demo screens was rejected, because it would copy the example setup.

Decision: Mokly's product tests use the example catalogue, because the root
catalogue holds only product designs. One configuration with a flag that
selects a part for the tests was rejected. Decision: tests
check the components that a mockup uses, not the mockup, so the design mockups
have no tests. Tests that build the whole root configuration, a `--part` flag,
and a small test configuration that copies the design setup were rejected.
Decision: the cloud mockups keep their tests, because their app parity tests
keep the app in step with its mockups. Deleting their content tests, with or
without moving the app and component tests, and moving their content rules
into the `--strict` build were rejected.

## Workspaces

One Cargo workspace at the root holds `xtask` and every crate under `crates/`.
It uses resolver 3. `rust-toolchain.toml` pins Rust 1.98.1, and 1.98.1 is the
`rust-version` of every crate. No crate of the workspace is published to
crates.io, so the minimum Rust version can rise without a cost to a consumer.

One npm workspace at the root holds the Mokly packages and the cloud npm
projects, with one lockfile, `package-lock.json`. The
`packageManager` field pins npm 11.21.0. One React version serves the viewer,
the UI package, and the cloud app, so that the app bundle holds one React
instance. Expo and React Native set the upper bound of that version.

## Crate Names

A Mokly crate is named `mokly-<area>`, and a cloud crate is named
`mkc-<area>`. Every cloud crate has the `mkc-` prefix, the mail crates
`mkc-email-interface` and `mkc-email-postmark` included. The task runner is
`xtask` and has no prefix. The prefix decides the license and the boundary
rule of a crate. The suffix rules of the cloud crates, such as `-interface`
and `-store-pg`, are in `docs/protocol/cloud/repository-rust-workspace.md`.

## License Scope

The root `LICENSE` holds the MIT License and names the AGPL paths. The AGPL
paths hold Mokly Cloud:

- `apps/`;
- `packages/app/`, `packages/desktop/`, and `packages/tokens/`;
- every `mkc-` crate under `crates/`;
- `docs/mockups/`, the cloud mockup catalogue;
- `infra/`;
- `scripts/cloud/`.

The GNU Affero General Public License, version 3 only, covers the AGPL paths.
`LICENSES/AGPL-3.0-only.txt` holds the AGPL-3.0 text once for every AGPL
path. Each Cargo and
npm manifest under an AGPL path sets its license to `AGPL-3.0-only`. A new
`mkc-` crate and a new cloud npm project follow the same rules. A
third-party file that names its own license, such as a notice under an AGPL
path, keeps that license.

The MIT License covers every other path: the Mokly crates and packages,
`xtask`, the design mockups under `docs/design/`, the other docs, and the
plans.

Decision: the cloud mockups are an AGPL path, because they import the cloud
tokens and app modules, and MIT code never depends on AGPL code.
Decision: the design mockups live in `docs/design/`, an MIT path beside the
cloud mockups. One mockups home under `docs/mockups/` was rejected while that
path is AGPL, because the AGPL would then cover the Mokly design mockups.
Decision: AGPL-3.0 for the cloud paths and MIT for the rest, so that a
competing host of the cloud must publish its changes. MIT for everything, MIT
with a trademark policy, a source-available license for the cloud paths, and
AGPL-3.0 for the whole repository were rejected. Decision: the `-only` form,
not `-or-later`, so that the terms stay under the control of this repository.
Decision: one shared AGPL text, not a copy in each AGPL path, because the
`mkc-` crates alone would need many copies.

## Boundary

Mokly is app-independent, and it never depends on the cloud:

- No `mokly-*` crate depends on an `mkc-` crate, as a normal, dev, or build
  dependency.
- No Mokly package imports a cloud npm project. The cloud npm projects are
  every project under `apps/`, and `packages/app/`, `packages/desktop/`, and
  `packages/tokens/`.

The cloud may depend on Mokly. A check in the Repository suite of
[CI verification](./ci-verification.md#gate-ownership) enforces both rules.

The cloud uses the workspace `@mokly/*` packages and `mokly-*` crates
directly, not published npm releases. A Mokly change therefore reaches the
cloud without a release. While the
[cutover switch](./ci-workflow-cloud.md#forks-and-protection) is on, the cloud
deploys unreleased Mokly code from `main`. Decision: workspace use, not exact
pins on published releases, so that a change across both parts needs no
release and no version bump.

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
