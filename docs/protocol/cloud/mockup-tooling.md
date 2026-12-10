# Mockup Tooling

Status: The root configuration has only the cloud part. [Milestone 3 of the one mockup catalogue plan](../../../plans/one-mockup-catalogue.md#milestone-3-move-the-design-mockups) adds the design part.

This is the configuration and command sub-contract of [Mockups](./mockups.md).

## Configuration And Scripts

Keep the web aliases, conditions, JSX loader, extensions and public package
mappings in
[Shared control rendering](./shared-control-rendering.md#module-resolution)
together.
Canonical definitions live under `docs/mockups/src/entries`; shared TSX
components live under `docs/mockups/src/components`.
The root npm workspace supplies one shared React runtime. The configuration is the data-only
`mokly.config.json` at the repository root, the catalogue of every product
design. It has the [parts shape](../mokly-configuration-parts.md#shapes) with
two parts: the cloud part, whose base folder is `docs/mockups`, and the design
part, whose base folder is `docs/design` and which holds the Mokly design
mockups. The [repository layout](../repository-layout.md#mockup-catalogues)
gives the role of each part. The catalogue-wide fields and the cloud part have
the values in these tables.

| Catalogue-wide field            | Value               |
| ------------------------------- | ------------------- |
| `repoRoot`                      | `.`                 |
| `colorSchemes`                  | `["light", "dark"]` |
| `moduleResolution.packageRoots` | `["."]`             |
| `review.base`                   | `origin/main`       |

| Cloud part field | Value                                                           |
| ---------------- | --------------------------------------------------------------- |
| `dir`            | `docs/mockups`                                                  |
| `roots`          | `[{ "dir": "src/entries", "files": ["**/*.mockup.{ts,tsx}"] }]` |
| `renderer`       | `src/render.tsx`                                                |
| `stylesheets`    | The four entry-route rules below                                |

The configuration names no output directory, rebuild recipe or shared-impact
list, because Mokly has none of these fields.

Stylesheet rules match the entry route `<path>/index.html`, not the generated
view route. Use `design/site/**/index.html`, then
`design/email/**/index.html`, then
`product/{account,recovery,settings,viewer}/**/index.html`, then `**/*.html`.
The site rule links only the Geist and Instrument Serif font sheets; each site
screen imports its other sheets per
[Imported site styles](#imported-site-styles).
Email views link only the base and inbox-frame styles; their message body
uses inline styles per [Email](./email.md).
First match wins; an unmatched path receives Design styles. These rules
apply across viewports and schemes.
Configured links precede the renderer's bundled CSS, then the entry's bundled
CSS. Every path of the cloud part, stylesheet files included, is relative to
its base folder, `docs/mockups`. The rules apply only to the entries of the
cloud part.

The design part has its own root, renderer, and stylesheet rules, and its rules
apply only to its own entries. Its root takes the path prefix `design`, so its
entries keep paths such as `design/canvas/overview`.

Build and check pass `--strict`. Runtime and type mappings use documented
public entrypoints from the single installation.
The `cloud-mockups` suite runs build, then test. The build renders the entries
of both parts. The tests read only the entries of the cloud part, because the
design mockups have no tests. The `cloud-typecheck` suite type-checks the
cloud mockups.
In CI the suite runs as parallel
[mockup shards](./repository-verification.md#mockup-and-site-shards); each
shard builds the catalogue first, and the shards do not wait for one another.

## Imported Viewer Styles

Mokly owns CSS loading, and the configuration sets no CSS loader. The viewer
drawings import `@mokly/ui/styles.css`, the package's only stylesheet subpath,
with a side-effect import. Mokly bundles imported CSS into the
entry's stylesheet and links it after the configured sheets. No mockup imports
`@mokly/viewer/styles.css` or a component stylesheet of `@mokly/ui`.

The Canvas look of the cloud's own stage, of the panels that the viewer's slots
open and of the settings dialog and its layer comes from the product
stylesheets that the configured links reach and that the application copies,
not from a drawing's own import, so the catalogue and the application draw
these surfaces from one source.

The package stylesheet names Geist and Geist Mono, the faces of the
[Canvas palette](../mokly-viewer-palette.md#canvas-palette), and loads no font
file, so the viewer drawings use the catalogue's own self-hosted Geist and
Geist Mono. Mokly delivers each file that imported CSS references at
`static/mokly-generated/assets/<repository-relative source path>` in the build
output, with the path in the
[route form](../mokly-imported-styles.md#routes-and-ownership). The receiver
adopts these asset paths per
[hosting policy](./publication-upload-validation.md#hosting-policy).
[Repository generated files](./repository-generated-files.md) owns the ignore
rules.

## Imported Site Styles

Each site screen imports the site sheets that it draws with. Mokly bundles
them into the stylesheet of the screen's entry and links it after the font
sheets of the site rule. A screen imports the sheets that every site page
shares first, then the sheets of its own area: the home, the documentation,
the changelog, pricing or the legal pages. No site document loads a sheet of
another area. The Changes view names a changed site sheet by the bundle of
each site entry that imports it, as
[CSS evidence presentation](../mokly-css-evidence-presentation.md#page-evidence-copy-and-grouping)
requires.

Decision: the site screens import their sheets, the way that the pages of the
site load their CSS. A site rule that lists the site sheets, for every site
page or for each area, was rejected: it keeps the site's CSS routing in the
configuration, and one list for every page loads the sheets of every other
page.

## Output And Check Ownership

`npm run mockups:build` runs `build --strict --no-changes` and writes the
static catalogue to the ignored `mokly-static/` at the repository root.
The output holds the shell, the catalogue index at
`mokly-viewer/index.json`, one entry detail per entry under
`mokly-viewer/entries/`, and every view at
`static/mokly-generated/<path>/index.<viewport>[.dark].html` with its bundled
styles and assets. Decision: the local build runs without
Changes, not with a comparison, because its tests read
current content only. A comparison would make every build read
Git history and possibly install the base's dependencies.

`npm run mockups:check` runs `build --strict --no-changes --out` into an
ignored directory under `.context/`, so validation never replaces the output
that the tests read. Beyond the output and reservation
directories of its builds, Mokly writes nothing into the repository.
Serve keeps its documents in memory, Publish builds in a
private directory, and Mokly keeps its caches outside the repository.

Authored assets enter the output only through the referenced public closure.
Keep source and `.context` out of public resources. Never hand-edit output or
create another cloud inventory. Mokly owns its JSON, compiled CSS and HTML
bytes. Prettier reads the repository's root ignore files, and
[Repository generated files](./repository-generated-files.md) defines the
ignore rules.

Commit authored source, styles and assets; keep every output directory
untracked and ignored.
The contract golden files and generated OpenAPI client remain tracked; see
[Repository generated files](./repository-generated-files.md).

Build precedes check, test and typecheck. Run these commands from the root:

```sh
npm run mockups:build
npm run mockups:check
npm run mockups:test
npm run mockups:typecheck
```

The build output supplies the policy and browser tests.
The [determinism guard](./mockup-verification.md#build-determinism) of the
`cloud-mockups` suite
compares two independent builds byte for byte, including the catalogue index,
the entry details, the CSS and the binary assets.
The guard must fail and list every differing path; browser policy alone cannot
replace it.
The tracking guard in [Mockup verification](./mockup-verification.md#derived-output-regressions)
rejects committed output.

Publish requires a clean committed source checkout. It checks HEAD and status
before it builds and again before Plan, and a dirty checkout fails with
`git-uncommitted` before any receiver request. Publish builds from sources in
its own directory, so local output never changes the published bytes.
The served tests start Serve under the base rule of
[Mockup verification](./mockup-verification.md#disk-and-http-smoke).

## Comparison Base

[Mockup baselines](./mockup-baselines.md) defines the comparison base, its
dependency installs, the Serve and fixture rules, the cache and the trust
boundary. [Preview capture](./preview-capture.md) defines its comparison
requirement and publish deadline.

## Variant Slugs

A variant declares an explicit slug beneath its file-derived parent path.
`product/settings/workspace/slug-recovery/error` uses slug `error` beneath
`product/settings/workspace/slug-recovery`. Case and authored order are
preserved. These variants use the following authored slugs. Titles and
filename suffixes do not determine them.

| Parent path                                  | Slug             |
| -------------------------------------------- | ---------------- |
| `product/account/callback/email-invalid`     | `expired`        |
| `product/account/callback/email-invalid`     | `used`           |
| `product/account/callback/email-invalid`     | `failure`        |
| `product/settings/project/visibility`        | `plan`           |
| `product/settings/project/visibility`        | `plan-admin`     |
| `product/settings/tokens/create`             | `reveal`         |
| `product/settings/tokens/create`             | `copy`           |
| `product/settings/tokens/revoke`             | `menu`           |
| `product/viewer/standalone/build/failed`     | `timed-out`      |
| `product/viewer/standalone/build/failed`     | `infrastructure` |
| `product/viewer/standalone/build/failed`     | `plan`           |
| `product/viewer/standalone/build/failed`     | `version`        |
| `product/viewer/standalone/build/superseded` | `cancelled`      |
| `product/viewer/standalone/publish`          | `publishing`     |

Component saved variants use the same parent-path and slug rule. Policy tests
check each variant's parent, kind and complete path.
