# Repository Directories

This page holds the rules of the cloud repository layout that the public paths
meet: where their code lives, which of their toolchains are pinned, and where
the cloud suites of `cargo xtask check` are defined. The repository of each
path is in [Repository layout](../repository-layout.md#directories). The
[Cargo workspace](./repository-cargo-workspace.md), the
[TypeScript layout](./repository-typescript.md), the
[generated files](./repository-generated-files.md), and the
[repository checks](./repository-checks.md) hold the other public rules.

## Directories

| Path                       | Owns                                                                                    |
| -------------------------- | --------------------------------------------------------------------------------------- |
| `AGENTS.md`                | Repository agent rules and the shared skills they name; `CLAUDE.md` links to it         |
| `crates/`                  | Rust workspace crates, one directory per crate, each with a `README.md`                 |
| `crates/mkc-api-contract/` | The public API contract crate: the operation contracts and the OpenAPI document root    |
| `xtask/`                   | Cargo workspace automation binary; `cargo xtask check` is the single verification entry |
| `packages/app/`            | Expo app: sign-in, sign-up and the logged-in product on the web                         |
| `packages/desktop/`        | Electron desktop shell serving the bundled web export                                   |
| `packages/tokens/`         | `@mokly-cloud/tokens`: token tables, palettes, token CSS and the Firna theme            |
| `apps/mockups/`            | Workspace `@mokly/mokly` dependency, React peers, Playwright, and the mockup scripts    |
| `apps/site/`               | Static Astro marketing, docs, changelog and legal site                                  |
| `docs/`                    | Docs index, protocol docs, and mockups                                                  |
| `docs/protocol/cloud/`     | Protocol docs: the requirements and the decisions in force for each area                |
| `docs/mockups/`            | Source, styles and assets of the cloud part of the dogfood catalogue; no build output   |
| `docs/api/`                | Committed `openapi.json` generated from the Rust API contract, and the API guide        |
| `fixtures/`                | Shared test inputs of the cloud tests and smokes, with their consumers in their README  |
| `rules/`                   | The ast-grep rules that `sgconfig.yml` names, their cases, and the cloud ESLint rules   |
| `.github/workflows/`       | CI, release, and preview workflows                                                      |
| `.context/`                | Git-ignored scratch space for agents, review output, and local build artifacts          |
| `mokly-static/`            | Git-ignored output of `npm run mockups:build`, the static dogfood catalogue             |
| `mokly.config.json`        | Data-only Mokly configuration of the dogfood catalogue, with one part for each product  |

## TypeScript npm Workspace

The npm workspace, its packages and their pins, the generated API
client, the app layout, and the formatting, lint and import rules are in
[Repository TypeScript layout](./repository-typescript.md).

## Pinned Toolchains

The API contract pins are `utoipa` 6.0.0 in the Cargo workspace,
`openapi-typescript` 7.13.0 and `openapi-fetch` 0.17.0 in the app npm workspace.
The [API contract guide](../../api/README.md) documents regeneration.

| Tool     | Version | Pin                                                                      |
| -------- | ------- | ------------------------------------------------------------------------ |
| Chromium | —       | Installed once at the Playwright version pinned by the root npm lockfile |
| Electron | 44.11.3 | `packages/desktop/package.json`; bundles Node 24.22.2 and Chromium 152   |

Chromium is installed at the Playwright version the lockfile pins before the
mockup, site and app suites run; the
get started guide (`docs/development/cloud.md#developer-get-started`) gives the
commands, and CI installs the browser's operating-system libraries too.

### Build Toolchain Checks

The unsupported-version message in the viewer contract, app and mockups must
name the [CLI floor](./cloud-build-runner.md#steps) of the runner. The private
`cloud-toolchain-pins` suite rejects any difference, as Policies
(`crates/mkc-xtask/README.md#policies`) describes.

## Verification: `cargo xtask check`

The cloud checks run as the `cloud-*` suites of the repository gate, which
[CI verification](../ci-verification.md#cloud-suites) defines.
