# Portable Viewer Namespace And Version Gates

Status: No receiver rejects `usage` or `resourceEvidence` in an index yet. The [receiver read-model validation item](../../plans/follow-ups/receiver-read-model-validation.md) adds that check to Mokly Cloud.

## Paths And Single Ownership

`mokly-viewer/` is the root of every package-owned public and Serve route.
`@mokly/viewer/data` exports the directory names and the `mokly-generated`
document prefix, generated from the same definition that the binary uses.
Identifiers, DOM attributes, and protocol names that contain `mokly` are
fixed.

| Path below `mokly-viewer/`                                   | Purpose                                                         | Where         |
| ------------------------------------------------------------ | --------------------------------------------------------------- | ------------- |
| `index.json`                                                 | the catalogue index v10                                         | Serve, output |
| `deployment.json`                                            | the deployment file v1                                          | output only   |
| `entries/<entry path>.json`                                  | one entry detail v4 per current entry                           | Serve, output |
| `elements/<document key>.json`                               | the element map v1 of one screen or component view              | Serve, output |
| `diffs/generations/<generation>/entries/<entry path>.json`   | the entry detail v4 of a removed entry                          | Serve, output |
| `diffs/generations/<generation>/snapshots/**`, `previews/**` | snapshot documents and resources, removed page preview metadata | Serve, output |
| `diffs/generations/<generation>/`                            | the generation root, which renews a retained generation         | Serve only    |
| `client/**`, `shell.css`, `fonts/**`                         | the shell bundle, the frame probe, styles, and fonts            | Serve, output |
| `live.json`                                                  | the live descriptor v3                                          | Serve only    |
| `build.json`                                                 | the build state v1                                              | Serve only    |
| `events`                                                     | the event stream, one message per publication                   | Serve only    |
| `diffs/selection`                                            | the on-demand selected comparison endpoint                      | Serve only    |
| `components/**`                                              | live controls and transient component renders                   | Serve only    |

The [shell delivery contract](./mokly-shell-delivery.md#routes) owns the
first three rows and the stub routes `/`, `/view/<route>`, and `/404.html`; the
[element map routes](./mokly-element-map-routes.md),
[comparison serving](./mokly-comparison-serving.md),
[removed previews](./mokly-removed-previews.md),
[on-demand](./mokly-on-demand.md),
[component controls](./mokly-component-controls.md), and
[build state](./mokly-serve-build-state.md) contracts own the others,
with their authentication, retention, and generation identity rules. Per-view
usage, resource evidence, and the workspace lists travel in the entry
details, and the navigation tree and the Changes marks in the index; no route
exists for them beside those two. `<generation>` is 64 lowercase hex
characters for a complete generation; the nested segment is `generations`,
and no deployed segment that Mokly chooses starts with `_`. Snapshot and
preview names come from the
[artifact path contract](./mokly-artifact-paths.md).

The static output, the ownership inventory, the upload metadata, Plan
archives, and Blob reconstruction use these exact paths without a leading
slash; HTTP URLs prepend `/`:

```text
mokly-viewer/index.json
mokly-viewer/deployment.json
mokly-viewer/entries/<entry path>.json
mokly-viewer/elements/<document key>.json
mokly-viewer/diffs/generations/<64 lowercase hex>/entries/<entry path>.json
static/mokly-generated/<document route>
static/<catalogue-relative authored closure file>
```

The static output never contains `live.json`, `build.json`, `events`,
`diffs/selection`, `components/**`, or any other live capability, and no
comparison generation contains a review file. The upload Plan contains only `mokly-upload.json`,
`.mokly-export-artifact`, and `mokly-viewer/index.json`, without a
full-artifact upload; Blob digest, size, and snapshot
accounting follow the [upload exchange](./mokly-upload-exchange.md).
Catalogue references, frame URLs, the frame probe, geometry and navigation
checks, CORS allowlists, deployment hashing, receiver fixtures, archive
assertions, and provider adapters all use these exact paths. `/view/` and
`/static/` keep their meanings. No other file or alias
exists under `mokly-viewer/`, and a host does not rewrite another path to the
index.

## Public Paths

The public paths of a catalogue are `mokly-viewer/index.json`,
`mokly-viewer/deployment.json`,
`mokly-viewer/entries/**`, `mokly-viewer/elements/**`, `static/**`,
`mokly-viewer/client/**`,
`mokly-viewer/shell.css`, `mokly-viewer/fonts/**`, and the immutable
generations under `mokly-viewer/diffs/generations/**`. Serve answers
`live.json`, `events`, `diffs/selection`, and `components/**` to the
same-origin shell only, outside the public paths. Serve also answers
`build.json` outside the public paths. The public paths keep ordinary path
confinement and grant no access to sources, controls, or the watcher.

## Version Gates

Versions identify meaning before a reader interprets any path. The
[format inventory](./mokly-format-versions.md) lists the supported version of
every boundary and the reader of each. Unknown versions fail closed. An
unreadable deployment file, including one with another version, changes
nothing. The deployment file requires schema version 1 and is static-only;
Serve never writes or answers it. No other envelope exists. The layout of a
comparison generation has no version of its own, under the
[layout rule](./mokly-format-versions.md#comparison-generation-layout). A
viewer that does not know a layout can request a pane document that the layout
omits. It then shows the comparison failure, not the
[version failure](#compatibility-failure).

Index v10 carries identity-only entries: no layout prefix, per-entry route,
`documentPath`, or `fragmentPath`. A reader derives every file from the
entry's path, viewport, and scheme through the artifact path contract. The
index carries no `usage` and no `resourceEvidence`. The detail carries them.
A receiver's [upload check](./mokly-upload-validation.md#catalogue-content)
rejects an index that carries either field anywhere. Ownership v3 uses the
`{ path, sha256, size }` inventory with its limits, collision rules,
classification precedence, content-delta semantics, and duplicate-JSON-key
checks. Upload v3 requires the strict field list, limits, metadata identity,
the `mokly-viewer/` namespace, and the null-without-comparisons rule, even for
a current-only output; an output without a comparison does not bypass the
gate.

## Compatibility Failure

A receiver that does not support ownership v3 or upload v3 rejects the upload
with HTTP 426 before it validates paths or creates a publication, after
bounded archive parsing, authentication, and upload-limit checks. The CLI
maps 426 to `upload-unsupported-version` with this exact message:

```text
The catalogue service does not support this Mokly version. Update the service and try again.
```

It does not retry, send Blobs, call Complete, downgrade, or expose a response
body. For local output replacement, a marker with an unsupported version
fails before mutation with
`[mokly/export-invalid] Invalid export ownership inventory: <output>.`
Missing ownership and unsafe filesystem entries have separate errors. The
marker is required for upload and local replacement.

A viewer given an index, a detail, or a live descriptor with another version
rejects it before it derives a `/static/` URL or reads an entry field. The
viewer exposes a typed version failure that a host can distinguish from
malformed data; its diagnostic is
`Unsupported Mokly <boundary> version <version>; this viewer supports version <supported>.`
with boundary `catalogue`, `detail`, or `live` and the supported version of
the format inventory. A malformed document of the supported version is not a
version failure. It shows the error and retry state of the
[embeddable viewer contract](./mokly-viewer.md#package-and-props). No reader
infers a version from file existence or falls back to another URL.

Every host shows one headline for a version failure:
`This catalogue needs a compatible viewer`. The standalone shell shows it in its
mount element with one `Reload` action, because Serve and the static build ship
the viewer that matches their catalogue; it logs the diagnostic separately and
renders no navigation and no frame after a rejected index or detail. The
embedded viewer shows the headline without an action, because only its host can
update the viewer, and reports `onError` with `code: "version"`, the headline as
`message`, and `details` with the typed diagnostic. `ViewerError` is:

```ts
interface ViewerError {
  code:
    "catalogue" | "version" | "selection" | "frame" | "comparison" | "markers";
  message: string;
  details?: string;
}
```

One build ships its own matching browser bundle, so a host must not
substitute a cached, independently versioned client. An existing static
output keeps its own bundled viewer at its own deployment; running `build`
again updates both. Mokly Cloud implements upload validation, stored path
lookup, index and detail fetch URLs, and the embedded viewer's version error
for these versions; a receiver that does not rejects publication with 426.
Receiver deployment is independent of a local build.

## Deployed Names

Fixed deployed names that Mokly chooses must not start with `.`, `_`, `#`, or
`~`. This applies to the viewer namespace, `entries`, `generations`,
`snapshots`, `previews`, `mokly-generated`, and every other fixed segment
Mokly writes. It adds no validation rule for authored closure names, entry
paths, or the repository paths in routes below `styles/` and `assets/`; those
user-chosen names keep their path validation and diagnostics, and this policy
rejects or renames no accepted authored path. Authored closure names keep
their hidden-segment rejection. A route below `styles/` or `assets/` follows
the [route rules](./mokly-imported-styles.md#routes-and-ownership) of the
imported stylesheet contract, so no segment of it starts with a dot.

Plain Mokly directory names do not make every consumer path portable to every
host. GitHub Pages with Jekyll, for example, omits a user-chosen name that
starts with `_`. Consumers configure their host or choose compatible authored
names; `build` adds no error for this caveat.

The root `.mokly-export-artifact` is the optional deployment marker: a static
host may omit it because the viewer never reads it, while upload and local
output replacement require it. Other dot-prefixed fixed names belong to the
static build's output transaction; they are local state and are never
deployed. Provider metadata is optional host configuration and never a
visitor dependency.
