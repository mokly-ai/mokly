# Render Sidecar

Status: The Vite and Storybook compiles of `bundleLive` wait for Milestone 4 of the live screens plan (`plans/live-screens.md#milestone-4-browser-compile-with-vite-and-storybook`).

## Purpose And Boundary

The sidecar runs JavaScript bundles, React, page and Storybook renders, and
consumer PostCSS. It returns HTML, CSS, module and definition inventories,
and diagnostics. It never reads the catalogue or writes files. It keeps loaded
generations, explicit PostCSS contexts, and bounded export-name data. The binary
owns catalogue decisions, caching, invalidation, comparison, and output.

## Lifecycle

- The binary spawns `node <mokly package>/dist/sidecar.js` with input/output
  pipes and the [source worker environment](./mokly-sidecar-modules.md#source-root-workers).
  Its directory stays at `sourceRoot`. Another root replaces it before replay.
  When the source directory is missing, `sidecar-unavailable` names it. Standard error goes to the terminal reporter as diagnostics, except the consumer output that a [quiet call](./mokly-sidecar-return-warmup.md#warm-up-steps) drops.
- The default pool size is the machine's core count, and a default pool grows
  under the [memory admission rules](./mokly-sidecar-memory.md#default-admission).
  `--sidecars <n>` and `MOKLY_SIDECARS` accept any positive integer and set an
  exact size without memory admission. The option takes precedence over the
  variable.
- The first request is `hello`; the sidecar's first frame is its matching hello
  response with the package version. Reject a mismatch with `sidecar-version`
  before other traffic.
  When the binary keeps a [bundle cache](./mokly-base-cache.md#stable-capture),
  `hello` carries the private `capture` hint. It lists at most 64 supported
  local macOS and Windows volumes in 64 KiB. Without it, no evidence is stable.
- Recycle over 1 GiB of resident memory across the sidecar and its Node
  descendants, and in Serve also after 500 renders, under the
  [memory sampling](./mokly-sidecar-memory.md) rules. Finish in-flight work
  before recycling. Reload generations on demand.
- `shutdown` drains in-flight work; the binary kills survivors after two seconds.

A sidecar never outlives its binary, on every platform. Pipe closure or parent
death terminates even a blocked render. PostCSS children use the same
protection, including on the historical side.

## Transport

Frames are newline-delimited UTF-8 JSON, with at most 64 MiB of JSON bytes
per frame, excluding its LF delimiter. A request has `id`, `method`, and
`params`, and a [warm-up](./mokly-sidecar-return-warmup.md#warm-up-steps) call also has `quiet: true`; a method without parameters uses `{}`. A response repeats `id` with
exactly one of `result` or `error`; a method without a return value uses
`result: null`. An event has `event` and `params` and no `id`. A `mainLoad` event names the [files and folders that a load of `main.*` read and changed](./mokly-storybook-main.md#files-that-a-load-changes). Requests on one
sidecar run in order; the pool spreads independent requests across sidecars. A request waiting for its affine slot does not block the first later request that can use another slot.
The `error` of a `bundle`, `processCss`, or `transformViteCss` request can hold `lookups`: the logical name of each file that the request read or did not find, with the
state of the file before its read as `device:file:length:modified`, or `null` when the file is absent or changed after its read. A file that a PostCSS plugin read and that is gone at the failure has the state `gone`, so its removal counts as a change. The `error` of a `processCss` request can also hold `folders`, the directory dependencies that the plugins reported before the failure. No message shows them. They serve the [repair watch](./mokly-watch-runtime.md#rebuilds) of Serve. A failed Vite request can also give [`changedLayouts`](./mokly-watch-runtime.md#changes-during-a-vite-request). A Vite request also sends a `mainLoad` event when a [state file of the installation](./mokly-vite-adapter-packages.md#a-plugin-that-writes-a-state-file) changed while it ran.

Decision: each side trusts the frames that the other side of the same version
writes, and checks only author data. JSON decoding, the hello and version
check, and the frame size limit still apply. Checks of every frame field on
both sides were rejected, because the copies drift and increase the code size.

```json
{"id":12,"method":"renderComponent","params":{"generation":"3f9c…","handle":"specs/ui/button.mockup.tsx#Button","entry":{"path":"ui/button","title":"Button"},"props":{"label":"Save"},"slots":{},"viewport":"mobile","colorScheme":"light","ignoreScope":"enabled"}}
{"id":12,"result":{"html":"<!--mokly-output:start id=\"r-1\"--><button class=\"css-1x2\">Save</button><!--mokly-output:end id=\"r-1\"-->","styles":[{"css":".css-1x2{color:red}","owners":["ui/button"]}],"markers":[{"id":"r-1","payload":{"kind":"output"}}],"resources":[],"instances":[],"slots":[]}}
{"event":"diagnostic","params":{"message":"…"}}
```

## Methods

| Method              | Params                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | Result                                                                                                                                                                            |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `hello`             | optional `timings` boolean, default `false`, and optional `capture` hint                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | `{ version }`                                                                                                                                                                     |
| `readStorybook`     | [`ReadStorybookParams`](../../packages/mokly/src/generated/sidecar/ReadStorybookParams.ts): the side's settings, the [Storybook folder](./mokly-storybook.md#storybook-folders), the optional form of a [link-only read](./mokly-storybook-main.md#reads-before-discovery), and the request-only [`mainFolders`](./mokly-storybook-main-changes.md#processes-and-threads)                                                                                                                                                                                                                                                                                                                                                  | [`ReadStorybookResult`](../../packages/mokly/src/generated/sidecar/ReadStorybookResult.ts) or a `ReadStorybookFailure`                                                            |
| `bundle`            | [`BundleRequest`](../../packages/mokly/src/generated/sidecar/BundleRequest.ts): the settings of a side with its [parts](./mokly-configuration-parts.md#membership-and-order), their [Storybook folders](./mokly-storybook.md#storybook-folders), and [`viteInputs`](./mokly-vite-adapter-inputs.md), and the request-only [`capture`](./mokly-sidecar-recipes.md#capture-modes), [`plan`](./mokly-sidecar-plans.md), [`preparation`](./mokly-sidecar-postcss-preparation.md#prepared-contexts), [`endService`](./mokly-sidecar-kept-context.md#idle-service-end), [`expectedWrites`](./mokly-watch-runtime.md#changes-during-a-vite-request), and [`mainFolders`](./mokly-storybook-main-changes.md#processes-and-threads) | [`BundleReply`](../../packages/mokly/src/generated/sidecar/BundleReply.ts): the full result or a [short result](./mokly-sidecar-recipes.md#restored-reuse)                        |
| `bundleLive`        | [`BundleLiveParams`](../../packages/mokly/src/generated/sidecar/BundleLiveParams.ts): head generation and selected part indices                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | [`BundleLiveResult`](../../packages/mokly/src/generated/sidecar/BundleLiveResult.ts): the files and definition modules, or a diagnostic, for each selected part                   |
| `restoreGeneration` | generation, original bundle params, module graph, immutable compiled recipe                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | nothing                                                                                                                                                                           |
| `describe`          | [`DescribeParams`](../../packages/mokly/src/generated/sidecar/DescribeParams.ts). The stories files of each folder in `storybookEntries` get [Storybook ids](./mokly-storybook-links.md#storybook-ids) with that folder's list as the `stories` entries, also when the list is empty. The stories files of a folder outside it get none                                                                                                                                                                                                                                                                                                                                                                                    | `{ screens, pages, useCases, folders, components, stories, diagnostics }`                                                                                                         |
| `renderScreen`      | generation, handle, effective entry, props, viewport, colour scheme, optional [instance edits](./mokly-component-instance-edits.md#render)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | render result                                                                                                                                                                     |
| `renderComponent`   | generation, handle, effective entry, props, tagged slots, viewport, colour scheme, enclosing ignore scope, optional [instance edits](./mokly-component-instance-edits.md#render)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | render result                                                                                                                                                                     |
| `renderStory`       | generation, story id, props, viewport, colour scheme, optional [instance edits](./mokly-component-instance-edits.md#render)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | render result or [story failure](./mokly-storybook-failures.md#failed-views)                                                                                                      |
| `renderPage`        | generation, handle                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | `{ html, resources }`                                                                                                                                                             |
| `processCss`        | context, source root, repository roots, resolution settings, the PostCSS module of the [owner part](./mokly-configuration-imported-styles.md#stylesheet-inputs) of its delivery root, source path, text                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `{ text, dependencies, readEvidence }`                                                                                                                                            |
| `transformViteCss`  | [`TransformViteCssParams`](../../packages/mokly/src/generated/sidecar/TransformViteCssParams.ts): the side's `bundle` settings with empty entry and stories file lists, the logical stylesheet path, the selected physical file, and the setup of its graph or, for a stylesheet that no graph imports, of its [owner part](./mokly-configuration-imported-styles.md#stylesheet-inputs), and the request-only `expectedWrites`                                                                                                                                                                                                                                                                                             | [`ViteCssResult`](../../packages/mokly/src/generated/sidecar/ViteCssResult.ts), with `importedBy` for the [`composes` rule](./mokly-vite-adapter-styles.md#stylesheet-transforms) |
| `bindings`          | generation, handle-to-path-and-title table                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | nothing                                                                                                                                                                           |
| `disposeContext`    | PostCSS context                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | nothing                                                                                                                                                                           |
| `prepareContext`    | PostCSS context, the PostCSS module of a part, source root, repository roots, and resolution settings                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | nothing                                                                                                                                                                           |
| `cssModules`        | [`CssModulesParams`](../../packages/mokly/src/generated/sidecar/CssModulesParams.ts): generation, class maps by stylesheet path, and the optional `namedExports` of the [Vite adapter](./mokly-vite-adapter-styles.md#css-modules)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | nothing                                                                                                                                                                           |
| `dispose`           | generation                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | nothing                                                                                                                                                                           |
| `shutdown`          | none                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | nothing                                                                                                                                                                           |

The [render records contract](./mokly-sidecar-render-records.md) defines the
render result, bindings, entry context, usage drafts, and slot inputs. Page results follow the [pages contract](./mokly-pages.md).

## Definitions

`describe` returns every exported definition with its handle and a
`diagnostics` list. The [definition transport](./mokly-sidecar-definitions.md)
defines typed metadata, raw authored schemas, and source-attributed authoring
errors. These errors keep their own codes and do not invalidate the transport.
The core validates schemas with its single schema validator before it
registers definitions or starts a render.

## Bundling

`bundle` compiles an unevaluated in-memory generation with esbuild or the [Vite adapter](./mokly-vite-adapter.md) and returns its id. A
change to any input that can change the compiled code or its evaluation gives
a new id. Equal head and base sources have separate generations, class maps, and
bindings. The [render input keys](./mokly-watch.md#invalidation-through-the-render-graph)
exclude the generation id. The [whole-bundle key](./mokly-watch.md#invalidation-through-the-render-graph) differs on each side.
The selected dependency installation is part of the render input key, so a
base with its own installation shares no JavaScript render. Under the
[one-way sharing rule and its decision](./mokly-runtime.md#render-graph-and-cache),
the base may reuse a head render under an equal key in every command. The
head reads only head renders. If the base renders first, the head renders
when it needs that key. On a cache miss, each side renders with its own
generation.
[Compiled recipes](./mokly-sidecar-recipes.md) define replay and release.

`reused` in a full result is `true` when the sidecar answered from an earlier
compilation, and `false` when it compiled. A short result is always a reuse. The
core takes the [`cache` value](./mokly-timings.md#core-spans) from this outcome.
Decision: the sidecar states the outcome. A count of the operation events was
rejected, because a compile without an event then reads as a reuse.

The module graph reports the digest of each module's consumed bytes, sources,
and dependencies with imports, including re-exports, dynamic imports, and
stylesheets. The import order follows the compile path: the
[esbuild order](./mokly-sidecar-modules.md#source-and-dependency-files) or the
[Vite order](./mokly-vite-adapter.md#module-graph). The graph marks each module
that gives an [asset token](./mokly-imported-assets.md#asset-tokens). It lists
[stylesheet values](./mokly-vite-adapter-styles.md#stylesheet-values) apart from
the imports of a module. A file inside
a selected dependency root, a `node_modules` directory, is a dependency on
both sides. JavaScript and CSS imports from it are allowed and use stable
logical names relative to that root, such as `node_modules/pkg/style.css`.
The binary reads them from that dependency root and excludes them from the
catalogue source inventory.

The [module sources contract](./mokly-sidecar-modules.md#source-and-dependency-files)
defines repository mapping for `bundle` and `processCss`, including PostCSS
configuration, plugins, and presets. A mapping failure returns `bundle-failed`
with the logical module path and the importing file's location.

The head source root is the working repository. The base source root is the
extracted base commit. Resolution settings select each side's dependency
installation under the [comparison tiers](./mokly-comparison.md#sides).
React and React DOM resolve from that side's configuration directory through
its settings, with one React runtime. The JSX development shim forwards to
the consumer runtime, under the [compiled JSX rules](./mokly-story-component-uses.md#compiled-jsx-only).

The `bundle` request of a side lists every
[part](./mokly-configuration-parts.md) of its configuration and gives the part
of each entry module and stories file. A screen or component render runs
inside the renderer of the part of the entry module that its handle names,
when that part names a renderer. Decision: one `bundle` request carries every
part, so that a side keeps one generation and one React runtime. A request for
each part was rejected, because a screen of one part can render a component of
another part, and one render needs one React runtime.

`bundle` evaluates no module of the generation, and `describe` evaluates it.
`cssModules` must install all maps before `describe` evaluates the generation.
`bundle` can run the project configuration that its compile loads. The current
cases are the [Vite setup](./mokly-vite-adapter-setups.md#the-setup-of-each-part) and the `main.*`
that Mokly reads when `@storybook/react` resolves only through the
[framework package](./mokly-storybook-main.md#the-framework-lookup). A bundle or
evaluation failure returns `bundle-failed` with its source and diagnostic.

After `cssModules`, `describe`, and `bindings`, `bundleLive` compiles each
selected part independently, without evaluating its browser modules. The
result keeps input order and gives files, per-definition diagnostics, or
a part error. The core warns with `live-unavailable`, not `build-invalid`.

## Style Collection

A render keeps style delivery separate from comparison ownership under the
[render records contract](./mokly-sidecar-render-records.md#results). Emotion
and styled-components retain one render-local server extraction. Their rules
name the registered component that used them, in component and screen renders.
Slot content keeps its supplier. The sidecar also collects `<style>` elements
in the fragment. For a persistent registry, such as the React Native Web sheet
from `AppRegistry.getApplication` or the font CSS of
[`next/font`](./mokly-vite-adapter-storybook.md#nextjs-fonts), it returns only
rules whose class selectors match the fragment's class tokens, their required
at-rules and keyframes, and the registry's element-level resets. An inline
`font-family` declaration in the fragment requires the `@font-face` rules of
each `next/font` family that it names. Unused rules and rules used only by
earlier renders are excluded. Results are independent of render order. Rules keep first-appearance
order. The binary deduplicates rules by identity across fragments and places
them in the document head before configured stylesheets. Unknown styling
libraries contribute only the `<style>` elements in the fragment. Comparison
applies the shared [style ownership](./mokly-comparison.md#style-ownership)
rules to those owners and emits the shared per-rule evidence, including one
excluded record when no changed rule is kept.

## Fragment Markers And Slots

The [fragment markers and slots rules](./mokly-sidecar-fragments.md) define
the comment markers that a fragment carries and the slot placeholders that
the sidecar renders for HTML screens.

## Storybook

The [Storybook stories contract](./mokly-storybook.md) defines how the
sidecar reads stories files, which stories `describe` lists, and how
`renderStory` prepares and renders a story. It gives a
[failed view](./mokly-storybook-failures.md#failed-views) as a story failure
with the story id, the story name, and the reason, and the core writes the
error document and the warning. Decision: the failure is a result, not an
error reply, because the sidecar knows the story names and the roots of the
reason's paths, and the core owns documents, usage, and warnings.

`readStorybook` loads one folder's `main.*` under the
[sidecar read rules](./mokly-storybook-main.md#the-sidecar-read).

## Consumer PostCSS

The [PostCSS context and evidence contract](./mokly-sidecar-postcss.md) defines
consumer processing, context lifetime, read witnesses, and incomplete coverage.
The [prepared context contract](./mokly-sidecar-postcss-preparation.md)
defines context preparation.

## Cancellation And Timeouts

The [cancellation rules](./mokly-sidecar-lifecycle.md#cancellation-and-timeouts)
define deadlines, process replacement, and shutdown grace.

## Fail-Closed Rules

| Code                  | Condition                                                                                       | Presentation                                                                   |
| --------------------- | ----------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| `sidecar-unavailable` | Node or the sidecar entry cannot be started, or a required PostCSS context worker is out of use | `build-invalid` naming what is missing                                         |
| `sidecar-version`     | the sidecar version differs from the CLI version                                                | `build-invalid` with both versions                                             |
| `sidecar-protocol`    | a malformed frame or a frame over the size limit                                                | `build-invalid`; the sidecar is replaced                                       |
| `sidecar-crashed`     | the process exits during a request                                                              | the request's own code after one retry                                         |
| `bundle-failed`       | bundling or evaluation fails                                                                    | `build-invalid` with the module and diagnostic                                 |
| `render-failed`       | a render throws or returns a non-string, unless it gives a failed story view                    | `build-invalid` with the entry and, for a view render, the viewport and scheme |
| `render-timeout`      | a deadline passed twice                                                                         | `build-invalid` with the entry and the deadline                                |

The error document of a [failed story view](./mokly-storybook-failures.md#failed-views)
is the only fallback render or partial output. When `readStorybook` gives `mainError`, the configuration fails under the
[`main.*` failure rules](./mokly-storybook-main.md#failures). Every other
`readStorybook` failure keeps its code and presentation from the table. A diagnostic
reads `Unknown error` for a thrown value that has no text, the name of an error without a message, and U+FFFD for a lone surrogate.

Commands that need neither JavaScript, PostCSS, nor a
[Vite stylesheet transform](./mokly-vite-adapter-styles.md#catalogues-without-javascript)
never start a sidecar or fail for these reasons. Each
[read of `main.*` before discovery](./mokly-storybook-main.md#reads-before-discovery)
counts as JavaScript.

## Related Docs

- [Sidecar security](./mokly-sidecar-security.md), [Sidecar head bundle affinity](./mokly-sidecar-head-bundle-affinity.md)
- [Sidecar restored reuse](./mokly-sidecar-restored-reuse.md), [Path evidence](./mokly-sidecar-path-evidence.md), [Extended configurations](./mokly-sidecar-extends.md), [Template import reuse](./mokly-sidecar-template-imports.md)
- [Entry props and variants](./mokly-entry-props.md), [Rust core architecture](../architecture/rust-core.md)
- [HTML screens](./mokly-html-screens.md), [Rendering and document assembly](./mokly-rendering.md)
