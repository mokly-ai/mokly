# Mokly Cloud: Public Projects

This guide covers the public projects of Mokly Cloud, the hosted companion to
the open-source `@mokly/mokly` CLI: the app, the desktop app, the site, the
design tokens, the cloud mockups with the email definitions, and the public
crates. The [Mokly developer guide](./README.md) gives the tools and the
commands of the repository.
[Architecture: public components](../architecture/cloud-public-components.md)
describes the public components and their boundaries.

## Key Features

- **Per-branch published catalogues.** `mokly publish` from CI sends only the
  files the project has not stored yet; every publication gets a permanent URL
  and each branch an alias to its latest publication.
- **Cloud builds.** With the GitHub App installed, Mokly Cloud schedules
  default-branch and same-repository pull request builds. Each build runs the
  repository's own `mokly publish` in a one-shot sandbox and posts its build
  check. Its upload exchange commits a ready publication with the build
  association. In the viewer, members publish a branch or pull request with
  one press, watch its build's steps and live output, cancel or retry it, and
  see builds in history and the switcher; administrators turn Automatic builds
  on or off in the project pane. The contract is
  [Cloud builds](../protocol/cloud/cloud-builds.md). Builds require the Mokly
  version that the
  [CLI floor](../protocol/cloud/cloud-build-runner.md#steps) of the runner
  names or later, a `mokly.config.json` configuration and a clean checkout.
- **Changes check on the pull request.** A `Mokly` check reports how many
  entries changed, were added, or removed, with links straight into the
  hosted Changes view. Installation-linked projects receive the check from
  Mokly Cloud. Publication Re-run delivers the same result. Build Re-run retries
  an eligible current head after a failure, timeout or cancellation.
- **Hosted viewer.** The app hosts the viewer surface with branch and pull
  request switching, publication history and sharing in its cloud chrome.
- **Standalone workspace.** Sign up, connect a GitHub organization, and browse
  any project's branches and pull requests without arriving from a link.
- **Desktop app.** An Electron app for macOS and Linux opens the same product
  from its bundled web export, also without the network.

## Relationship To The Open-Source Package

The cloud uses the workspace `@mokly/mokly`, `@mokly/viewer` and `@mokly/ui`
packages of this repository directly, not published npm releases, as
[Repository layout](../protocol/repository-layout.md#boundary) defines. It uses
only their documented exports and the documented file artifacts they produce:
the build output, its ownership marker, the catalogue index and entry details,
and the upload envelope and exchange used by `mokly publish`.
The cloud never imports Mokly internals. A field that the cloud needs lands
first in the Mokly protocol docs.

## Using Mokly Cloud

- **Publish.** In the project's API keys pane, create a project API key with
  the `publish` scope. Store it as the `MOKLY_TOKEN` CI secret and run
  `mokly publish` from a clean checkout.
  The CLI builds the catalogue, sends the plan, uploads only the files the
  project has not stored yet, and completes the upload; the branch alias then
  points at the ready publication.
  Publication upload (`docs/protocol/cloud/publication-upload.md`) defines the receiver.
- **Cloud builds.** With the GitHub App installed and Automatic builds on, a
  push to the default branch or a same-repository pull request builds and
  publishes in a one-shot sandbox, and the viewer can publish a branch or pull
  request by hand. [Cloud builds](../protocol/cloud/cloud-builds.md) defines the
  lifecycle and [Cloud build API](../protocol/cloud/cloud-build-api.md) the
  build operations.
- **Changes check.** A `Mokly` check run on the pull request reports the
  Changes count of each ready publication, and its details link opens the
  publication with Changes selected. With GitHub configured, the API delivers
  it for installation-linked projects.
  [Changes check](../protocol/cloud/changes-check.md) defines the result.
- **Hosted viewer.** `/<workspace>/<project>` opens the default branch's
  latest ready publication, branch and pull request routes resolve to theirs,
  and `/<workspace>/<project>/publications/<id>` is the permanent address
  that a share link pins. [Product navigation](../protocol/cloud/product-navigation.md)
  defines the routes and [Viewer](../protocol/cloud/viewer.md) the viewer.
- **Desktop app.** The Electron shell for macOS and Linux serves the bundled
  web export from its own origin, so the product opens without the network,
  and opens the OAuth approval page in the browser to sign in. The
  `mokly` scheme returns the code to the desktop app, which exchanges it for
  OAuth tokens. The
  [desktop release workflow](../../.github/workflows/desktop-release.yml)
  packages previews without release signing. A merged desktop release pull
  request starts a release that signs and notarizes the macOS packages. The
  Linux `AppImage` and `deb` are unsigned. Both platforms fill one draft,
  which becomes the latest release only after the check of all its assets.
  [Desktop application](../protocol/cloud/desktop-app.md) defines the shell and
  [Desktop distribution](../protocol/cloud/desktop-distribution.md) its releases.
- **REST API.** The API serves `/v1` on the API origin. The web app uses a
  session cookie. The desktop app and `mokly login` use OAuth. CI can use a
  scoped project API key. [REST API](../protocol/cloud/rest-api.md) defines the
  running boundary. The [API reference](../api/README.md) describes the OpenAPI
  document that the Rust contract generates.

## Domain Layout

Production shares one public origin between the static site and the product.
[Three origins](../architecture/cloud-public-components.md#three-origins)
gives the hosts of each origin in production and in previews, and
[Site routes](../protocol/cloud/site.md#routes) lists the paths that the site
owns. Product addresses are
`/<workspace>/<project>`, with `/dashboard` reopening the last-used project
and `/sign-in` and `/sign-up` for account entry. Workspace actions use
`/<workspace>/-/…`. UUID permalinks and retired slugs resolve to the
current address and keep the viewer selection.

The origin router, a Cloudflare Worker, handles the public origin and the
preview hosts. It passes site paths through to Pages on the production
host and sends product paths to the app.
[Builds and serving](../protocol/cloud/web-app.md#builds-and-serving) gives
the serving rules of the app and the format of its static build. Published
catalogues are served only from their own sandbox origin, one host per
publication. See the
origin router (`docs/protocol/cloud/origin-router.md`),
[product navigation](../protocol/cloud/product-navigation.md) and the
environment inventory (`docs/ops/environment.md`).

## Developer Get Started

### Desktop Tests

The `cloud-desktop` suite needs Electron's GTK 3, NSS and ALSA libraries,
`xvfb-run`, `dbus-run-session` and GNOME Keyring on Linux. See the
[desktop development guide](../../packages/desktop/README.md#development).

### API Contract

Rust owns every API boundary type. After a change to one, run
`cargo xtask openapi` to regenerate `docs/api/openapi.json` and the app's
generated client; `cargo xtask openapi --check` reports drift, as the
`cloud-openapi` suite of the gate does. The
[API reference](../api/README.md) gives the conventions.

### Mockups And Emails

`npm run mockups:serve` browses the dogfood catalogue. Build before disk
inspection or tests with `npm run mockups:build`, which writes the ignored
`mokly-static/`. Then run `npm run mockups:check`, a strict build
into an ignored `.context` directory, `npm run mockups:test` and
`npm run mockups:typecheck`. Commit the authored source, styles and assets.
These builds write nothing else into the repository, and Mokly keeps its caches
outside it. [No Writes](../protocol/mokly-runtime.md#no-writes) lists the files
that each command writes.
The tests compare two independent builds. Changes render the
`origin/main` merge base from its sources, so they need trusted history and
registry access; [Mockup comparison base](../protocol/cloud/mockup-baselines.md)
defines the base. The [mockup catalogue guide](../mockups/README.md)
explains how to add or change a screen.

The sign-in and invitation emails are authored in the same catalogue.
`npm run emails:build` generates the committed templates and
`npm run emails:check` reports drift. See
[Email](../protocol/cloud/email.md),
[Email authoring](../protocol/cloud/email-authoring.md) and
Postmark sync (`docs/protocol/cloud/email-postmark-sync.md`).

## Key Code

### Rust Workspace

| Crate                                                                             | Owns                                                                                                         |
| --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| [mkc-api-contract](../../crates/mkc-api-contract/README.md)                       | The public API contract: the route stubs, the data types, the error reasons, and the OpenAPI document writer |
| [mkc-domain](../../crates/mkc-domain/README.md)                                   | Pure identity, permission and validation types with no runtime dependency                                    |
| [mkc-live-interface](../../crates/mkc-live-interface/README.md)                   | Live channel messages and the relay contract                                                                 |
| [mkc-mokly-contract](../../crates/mkc-mokly-contract/README.md)                   | Validation of the Mokly upload artifacts within fixed limits                                                 |
| [mkc-upload-memory-interface](../../crates/mkc-upload-memory-interface/README.md) | The upload-memory admission contract shared by every upload body                                             |
| [mkc-upload-memory](../../crates/mkc-upload-memory/README.md)                     | The process-wide upload byte budget that implements it                                                       |
| [mkc-email-templates](../../crates/mkc-email-templates/README.md)                 | The committed sign-in and invitation templates generated from the mockups                                    |
| [xtask](../../xtask/README.md)                                                    | The verification binary behind `cargo xtask check` and `cargo xtask openapi`                                 |

### TypeScript And Mockups

The [cloud npm projects README](../../apps/README.md) describes the cloud
projects of the root npm workspace and their shared scripts.

| Area                                                 | Owns                                                                                    |
| ---------------------------------------------------- | --------------------------------------------------------------------------------------- |
| [packages/app](../../packages/app/README.md)         | The Expo application: account entry, onboarding, settings and the hosted viewer         |
| [packages/desktop](../../packages/desktop/README.md) | The Electron desktop shell: the bundled web export, the sign-in handoff and the updater |
| [apps/mockups](../../apps/mockups/README.md)         | The workspace Mokly packages and the scripts that build and verify the catalogue        |
| [apps/site](../../apps/site/README.md)               | The static Astro marketing, documentation, changelog and legal site                     |
| [packages/tokens](../../packages/tokens/README.md)   | The design tokens, surface families, CSS custom properties and control theme            |
| [docs/mockups](../mockups/README.md)                 | The design specification: the dogfood catalogue of design material and screens          |

## Related Docs

- [Protocol docs](../protocol/cloud/README.md) — the requirements and the
  decisions in force that the code must meet.
- [Docs index](../README.md) — the doc areas and where content lives.
- [Product direction](../product-direction.md) — the phases beyond the
  initial scope and what it must not preclude.
- [Agent rules](../../AGENTS.md) — the repository rules and the shared skills.
