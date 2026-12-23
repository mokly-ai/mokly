# Repository Checks

This page holds the rules of the cloud suites of `cargo xtask check` that
public code meets. [CI verification](../ci-verification.md#cloud-suites)
defines the cloud suites and the checks that each suite requires. The
[cloud frontend jobs](../ci-workflow-cloud-frontends.md) run the public
suites. The [xtask guide](../../../xtask/README.md) gives the commands and
the tools that each suite needs.

## Suite Rules

The cloud suites need no cloud credential.

- `cloud-desktop` runs the logic tests of `@mokly-cloud/desktop` and builds
  the web export that the shell bundles. Then it runs the Electron launch
  smoke test against that export, with no API and no database. Linux runs the
  smoke test under `xvfb-run`. The private desktop proof against the real API
  is in Repository verification
  (`docs/protocol/cloud/repository-verification.md`).
- `cloud-app` runs the app logic tests and builds the web export, with no
  database. The app browser specs are private.
- The [mockup verification contract](./mockup-verification.md) owns the build
  determinism of `cloud-mockups`. The
  [site delivery contract](./site-delivery.md#checks) owns the order of the
  `cloud-site` checks. The [API contract guide](../../api/README.md) owns the
  drift and reason rules of `cloud-openapi` and `cloud-openapi-lint`.

### Cloud Markdown Links

The Markdown link check also covers the Markdown files under `apps/`,
`packages/app/`, `packages/desktop/`, and `crates/mkc-*/`, not only `docs/`
and each `README.md`. Under `apps/site/src/content/legal/`, a root route of one segment
resolves to its sibling Markdown source, as `/privacy/` resolves to
`privacy.md`. The source and the published destination of each legal link
thus both stay explicit. A `#fragment` on a link to a Markdown document names
a heading anchor of that document, as GitHub derives it from the heading text.

## Mockup and Site Shards

CI runs the `cloud-mockups` suite as five jobs, Mockup checks 1/5 to 5/5, and
the `cloud-site` suite as one job without a shard, Site checks. The site
browser suite takes about three minutes, so a second site job would not
shorten CI. Each job builds the workspace and the catalogue or the site
itself. No job depends on the
output of another job, and together the jobs of a suite run every check of
the unsharded suite once.

With `N` shards, where `N` is at least 3 for the mockups and at least 2 for
the site, the shards hold these checks:

| Shard                     | Checks                                             |
| ------------------------- | -------------------------------------------------- |
| Mockup 1                  | Determinism and policy tests, without a browser    |
| Mockup 2                  | The served browser suite                           |
| Mockup `n`, from 3 to `N` | Shard `n - 2` of `N - 2` of the disk browser suite |
| Site 1                    | Unit tests, links, and browser shard 1 of `N`      |
| Site `n`, from 2 to `N`   | Browser shard `n` of `N`                           |

With two mockup shards, shard 1 runs the checks without a browser and shard 2
runs both browser suites. One shard runs the complete suite. The mockup and
site browser suites run their tests in parallel mode, so a browser shard is
Playwright's even split by test count.

Decision: the policy tests run beside the determinism check, because beside the
served suite they made Mockup 2 the longest job of CI.

## CI Jobs

The [CI workflow contract](../ci-workflow.md#job-execution) owns Electron
download isolation. The [cloud workflow contract](../ci-workflow-cloud-frontends.md#forks-and-protection)
owns the fork and cutover guards.

Workflow contract tests check the desktop release workflow: its triggers,
platforms, permissions, action pins, tag and version check, release
environment, update flag, and deployment-owned origins. The `cloud-site` suite includes the actions of that
workflow in its reviewed action allowlist.
[Desktop distribution](./desktop-distribution.md) defines the workflow, its
packaged launch smoke, and its artifacts.

## Related Docs

- [CI verification](../ci-verification.md#cloud-suites)
- [CI workflow: cloud frontend jobs](../ci-workflow-cloud-frontends.md)
- [Repository directories](./repository-directories.md)
- [Repository generated files](./repository-generated-files.md)
- [xtask guide](../../../xtask/README.md)
