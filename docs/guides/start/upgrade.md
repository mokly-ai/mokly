---
title: "Upgrade to the Rust core"
description: "Change your commands, configuration, authoring, and viewer imports for the Rust core release."
section: "start"
order: 6
---

## Before you upgrade

The Rust core release is a breaking release. Mokly reads no configuration,
authoring module, generated output, or cache from an earlier release, and it
has no converter for them. Plan to rebuild every catalogue that you publish.

Install `@mokly/mokly` as the [install guide](/docs/start/install/) shows. npm
selects the matching viewer and native packages. Keep optional dependencies
enabled during installation, because the `mokly` command is a native binary
with no JavaScript fallback.

## Update your commands

- Use `serve` to browse. It watches your sources by default.
- Use `build` to validate the catalogue, render every view, and write a static
  site. Replace `export --out` with `build --out`.
- Use `publish` to build a private site and upload it. `publish` has no
  `--out`, and it requires a clean, committed checkout.
- `check`, `export`, and `review` are removed. To validate, run
  `mokly build --strict --out {directory}`. Use a directory inside the
  repository that Git ignores, because `build` writes only inside the
  repository.
- The `--watch` option of `build` and the `--build` option of `serve` are
  removed. Use `serve` for development.
- `serve`, `build`, and `publish` accept `--base`. `build` and `publish`
  accept `--no-changes`.

## Update your configuration

- Move your configuration into the data-only `mokly.config.json`. TypeScript
  and JavaScript configuration and `defineConfig` are removed. `--config`
  names another JSON file.
- Point `$schema` at the shipped `config.schema.json` for editor checks.
- Write filesystem paths, such as root directories and the renderer, relative
  to the configuration file, or to the part's base folder in a configuration
  with `parts`. Write root `files` globs relative to their root, and
  `watch.rules` paths relative to the repository root.
- Replace the `componentStylesheets` export with the `$componentStylesheets`
  token in the `stylesheets` list.
- Replace extglob stylesheet matches such as `@(a|b)` with brace alternatives
  such as `{a,b}`. An extglob match raises the `stylesheet-extglob` warning.
- Replace flat generated-file matches with entry routes such as
  `product/**/index.html`.
- Remove `.css: "text"` loader overrides. Import CSS normally, so that Mokly
  delivers the stylesheet and the assets that it references.
- Move the `storybook` field of each root to its part. A root `storybook`
  field fails with `unknown configuration field: storybook`. In a flat
  configuration, set `storybook` once at the top level. If roots named
  different Storybook folders, list one part for each folder under `parts`,
  each with its own `dir`, its roots, and its `storybook`. See
  [Parts](/docs/authoring/config/#parts).
- Check the default Storybook folder. A part without `storybook` uses
  `.storybook` in its base folder, not in the repository root. When
  `mokly.config.json` is not in the repository root, name the folder in
  `storybook`.
- Replace `vite` with `compiler`. Replace `"vite": true` and `"vite": {}` with
  `"compiler": "vite"`. Replace `"vite": { "config": "{file}" }` with
  `"compiler": { "name": "vite", "config": "{file}" }`. Remove
  `"vite": false`.
- Rename the configuration file, or a directory above it, when its path in
  the repository has a backslash (`\`). On Linux and macOS, `publish` now
  fails with `export-invalid` for such a path after it renders the catalogue.
  Then give the new path to `--config` and to the configuration path of your
  receiver project, such as a Mokly Cloud project.

## Stop committing generated output

Remove committed `mokly-generated/` output and `.mokly-cache` from Git.
`build` writes to `mokly-static/` by default, and Git must ignore that
directory. Serve and Changes render in memory, and their caches live in the
operating system's cache directory.

## Update your authoring

- Give each screen and component its own props and optional variants. A
  variant replaces top-level prop keys. Supply valid parent props as well as
  variant props.
- Write `defineScreen` and `defineComponent` with
  `render(props, context)`. The `context` holds `viewport` and
  `colorScheme`.
- Export one definition from each export. An array export fails. Replace uses
  of a registration's `.entries` with its definition.
- Move saved React slot content into each variant's `slots` field.
- A Storybook file is one component. Its stories are variants, and their args
  are props. `argTypes` gives control hints only.
- `definePage` returns one complete document.
- Write prop schemas in the strict JSON Schema profile of
  [props and variants](/docs/authoring/props-and-variants/). Close each object
  schema with `additionalProperties: false`.
- When you render a component's `Component` wrapper, omit each optional data
  prop that has no value, also inside nested objects. Do not pass `undefined`.
- Keep instance names separate from entry paths. `moklyInstance` uses
  lowercase kebab-case and has no path separators.
- In screens, components, and pages, rewrite each relative URL to an authored
  file, such as an image, so that it resolves from the rendered document's
  route to `static/{repository path}`.
- Keep fixture data in your own source tree. Do not import fixture files from
  the installed package.
- Move each useful reason from the removed `rationale` field into the
  description, and delete the field. On an entry or a screen variant, Mokly
  ignores a remaining `rationale` and gives a `removed-field` warning, so
  `mokly build --strict` fails until you delete it. On a component variant,
  the build fails with `unknown field rationale`.
- Delete the removed `relatedDocs` field from each entry and each screen
  variant. Details no longer shows a Related docs row. Mokly ignores a remaining
  `relatedDocs` and gives a `removed-field` warning, so `mokly build --strict`
  fails until you delete it. In TypeScript, the definition types no longer have
  the field.
- Remove each backslash (`\`) and each colon (`:`) from the repository paths
  of your sources. Rename the file or the directory that has one. The build
  fails with `invalid-source-path` for each file that a root matches, also a
  file that a folder record excludes. It also fails for each module that calls
  a definition function, such as `defineScreen`, also a module outside every
  root. When you rename the directory of a root, change its `dir` in
  `mokly.config.json` too.
- Commit these renames on your base branch before you upgrade. Changes is
  unavailable while the base commit of a comparison has such a path.

## Update your renderer

A renderer module returns a React node or `{ node, resources }`. Its input has
`props` and an entry address with `kind`, `path`, and `title`. It no longer
receives `id`, `navPath`, or `variantOf`. Mokly assembles the document and the
stylesheet links. Put theme attributes and `lang` on the renderer's wrapper
element, and update CSS selectors that depend on attributes of `html` or
`body`. Each component render sets up its own providers, so pass values such
as a palette through declared component props.

## Update Changes

Both sides of a comparison render from their sources with the installed
Mokly version. A committed baseline is no longer used. An entry's path comes
from its file. Declare `movedFrom` when you move an entry and change its
content in the same commit. A base whose sources fail validation shows Changes
as unavailable with the diagnostics.

## Update viewer imports

- Use the `@mokly/viewer` root, `@mokly/viewer/browser`,
  `@mokly/viewer/data`, and `@mokly/viewer/styles.css`. The `server` and
  `runtime` entries are removed.
- `@mokly/viewer/browser` mounts the standalone shell. `hydrateMoklyShell` is
  removed.
- Give `MoklyViewer` an `index` source and a `detail` source. `MoklyViewer`
  has no `viewerId`. Read the sources with `readCatalogueIndex` and
  `readEntryDetail`, which replace `readCatalogue`.
- Type the sources with `IndexSource` and `DetailSource`, and the result of a
  detail source with `DetailResult`. These `@mokly/viewer` types replace
  `CatalogueSource` and `CatalogueFetcher`.
- Use the `PropSchema` type from `@mokly/viewer` and `validatePropSchema` from
  `@mokly/viewer/data`. They replace `ObjectPropSchema`, `DataPropSchema`,
  `DataPropField`, `InferProp`, and `ControlFor`.
- Import `resolveInstance` and `InstanceResolution` from `@mokly/viewer`, not
  from `@mokly/mokly`.
- Import `ColorScheme`, `Viewport`, and `MoklyVersionError` from
  `@mokly/viewer`.
- Import `ComponentControl`, `ComponentControlLabel`,
  `ComponentInstanceRecord`, `ComponentPropsData`,
  `ComponentResourceOwnership`, `ComponentSourceLocation`,
  `ComponentStyleOwnership`, `InsertedComponentStylesheet`, `PropPrimitive`,
  and `PropValue` from `@mokly/viewer`.
- Remove `relatedDocs` from each `ManifestComponent` and
  `ManifestComponentVariant` value, and each read of it. The types no longer
  have the field.
- `@mokly/viewer/data` exports only the path functions, the directory names,
  the path and link grammar, and the prop schema validators. Its other
  removed exports have no public replacement.

The [changelog](/changelog/) entry of the Rust core release lists every export
that the release removes.

## Update @mokly/ui imports

The canvas parts, such as `@mokly/ui/canvas-stage` and
`@mokly/ui/canvas-frame`, and the right panel replace the one-frame stage
with its device chrome and its inspector. Remove each import of these
subpaths and exports:

- The subpaths `@mokly/ui/browser-bar`, `@mokly/ui/comparison-toolbar`,
  `@mokly/ui/details-panel`, `@mokly/ui/device-frame`, `@mokly/ui/flow-step`,
  `@mokly/ui/inspector`, `@mokly/ui/previous-version`,
  `@mokly/ui/scheme-fallback`, `@mokly/ui/screen-header`,
  `@mokly/ui/segmented-control`, `@mokly/ui/stage`, `@mokly/ui/variant-bar`,
  and `@mokly/ui/view-controls`.
- `PreviewFrame`, `DocumentFrame`, `FramePlacement`, and `FrameViewport` of
  `@mokly/ui/preview-frame`. `PreviewIframe` stays.
- `PreviewLoading` and `PreviewUnavailable` of `@mokly/ui/preview-state`.
- `StageLoading` of `@mokly/ui/preview-state`. The stage shows the section
  at once while the details load, and a slow frame shows its own `Loading…`
  note through the `late` prop of `CanvasFrame` in `@mokly/ui/canvas-frame`.
  `StageFailure` stays.
- `IconSelect`, `IconSwitch`, and `IconSelectOption` of
  `@mokly/ui/icon-control`. `IconButton` stays.
- `ComparisonStage`, `ComparisonSection`, and `ComparisonUnavailable` of
  `@mokly/ui/comparison-stage`. `ComparisonPanes` and `ComparisonFailure`
  stay.
- `CopyIcon`, `ExpandIcon`, and `CollapseIcon` of `@mokly/ui/icons`, and the
  `WorkspaceIcon` names `details`, `props`, `usage`, `viewport`, and `close`.
  `WorkspaceIcon` keeps `components`, `highlight`, and `scheme`.
- `WorkspaceLayout` no longer takes `header`, `variantBar`, `inspector`, or
  `panesRef`.
- The `ShellResizing` value `inspector` of `@mokly/ui/shell-layout`.
  `ShellResizing` keeps `navigation`.
- `SavedPropsPanel` of `@mokly/ui/controls-panel` no longer takes `current`,
  `currentHref`, or `onCurrent`, and it draws no Switch to Current action.
- `ControlsPanel` of `@mokly/ui/controls-panel` no longer takes `title`, and
  its `wording` no longer takes `saved`. Its `edited` wording is the count of
  the edited props, such as `2 props edited`.
- The `wording` of `PropField` and `PropFieldFrame` of `@mokly/ui/prop-field`
  no longer takes `optional`. It needs `setAction`, such as `Set`, and `undo`,
  such as `Undo label`.
- `NavigationList` of `@mokly/ui/catalogue-tree`. A `NavigationLeaf` no longer
  takes `list`, because the catalogue tree lists no variants. The
  Browse tab's Variants list opens them.
- The subpath `@mokly/ui/instance-tree`, with `InstanceTree`, `InstanceNode`,
  `InstanceViewport`, and `InstanceTreeUsage`. Inspect lists a frame's
  component instances in the Layers tree of `@mokly/ui/layers-tree` instead.
- `InspectRationale` of `@mokly/ui/inspect-panel`, because entries have no
  rationale.
- `AgentPopoverStatus` of `@mokly/ui/agent-composer`, and the `popover` prop
  of `AgentComposer`. The attach clip opens the file picker of the host.
- `AgentStartStep` and `AgentStepState` of `@mokly/ui/agent-start-steps`.
  Import `Step` and `StepState` of `@mokly/ui/step-list` instead.
  `AgentStartSteps` now needs `words`, the word of each state, such as
  `{ done: "Done", running: "Running", waiting: "Waiting" }`. Assistive
  technology reads the word after the step.
- `SearchShortcut` and `TopBarHandle` of `@mokly/ui/top-bar`. The search now
  stands in the catalogue, so `TopBar` no longer takes `onSearch`, `query`,
  `ref`, `searchId`, `searchShortcut`, `searchKeys`, or `tagPicker`. Pass a `search` record to
  `CatalogueNavigation` of `@mokly/ui/catalogue-navigation`, which also
  exports `SearchShortcut`.

A `UsageRow` of `@mokly/ui/usage-list` takes the `kind` of its consumer, and
it holds `direct` and `instances` in `use`. It no longer takes `views`.
`UsageList` and `UsageStatus` draw their own section and heading, so show them
outside a fold, at the end of the Browse tab.

`PanelTab` of `@mokly/ui/panel-tabs` and `CanvasDockTab` of
`@mokly/ui/canvas-dock` are `"browse"` or `"inspect"`. Handle the new value
`"browse"`, and remove `"changes"`, in each `switch` or `Record` that covers
every tab.

The comparison is a section of the Browse tab, and the change stepper stands on
the canvas:

- Use `ChangesSection` of `@mokly/ui/changes-section` in place of
  `ChangesPanel` of `@mokly/ui/changes-panel`. It takes `slot`, `slotRef`,
  `modes`, and `details`. Put the details in its `ComparisonDetails` fold.
- Remove each import of `@mokly/ui/compared-rail`.
- Render `ChangeStepper` of `@mokly/ui/change-stepper` over the canvas, and
  remove its `keyHints` and each import of `ChangeStepperControl`.
- Remove `comparable`, `frame`, `frames`, `frameHref`, and `onFrame` from
  `CompareModes` of `@mokly/ui/compare-modes`, and each import of
  `CompareFrame`. Render the modes only for an entry that offers a comparison.
  Side by side shows a pair for every shown frame, so it needs no frame choice.
- Remove `base` and `hidden` from `ComparisonEvidence` of
  `@mokly/ui/comparison-evidence`. It draws no heading.

## Republish hosted catalogues

Rebuild and republish every hosted catalogue with the matching viewer and
receiver. A hosted service that stores catalogues from an earlier release
must reset them. The upload exchange is unchanged.

## Update the frame probe

A frame wire upgrade changes the frame probe that each published page loads.
Where a page gets its probe depends on the host:

- Mokly Cloud serves the frame probe of its own deploy to every publication.
  You do not need to republish.
- A static host serves the probe from the build output. Rebuild the catalogue
  with this release and deploy the output again.
- An embedding application shows pages through `@mokly/viewer`. A page
  answers only a viewer of its own wire version or a later one. Upgrade
  `@mokly/viewer` before, or together with, each catalogue that it shows.
  Otherwise its frames show no preview.

## Update host picks and canvas views

A host highlight now ends an active pick. Picks and markers can name an
element as well as an instance. In the Browse tab, a host highlight only
draws. `CanvasView` of `@mokly/ui/canvas-stage` names who placed the view in
one field.

- Expect `onPickEnd({ reason: "cancelled" })` when you highlight during an
  active instance pick. Before, an instance pick stayed active under a host
  highlight. Each call of `highlightInstance`, `highlightInstances`, or
  `highlightElements` ends an active pick of either target once, also a call
  that clears with `null` or an empty list.
- Expect the same end when the reader turns on the Highlight components switch
  of the Frames filter.
- Do not wait for the highlight promise to see the end. The end comes during
  the highlight call, before its promise settles. A highlight call that rejects
  before it takes over, such as one whose reference matches no mounted frame,
  keeps the pick.
- Expect a `startPick` promise to reject with the `disposed` code when a
  highlight or the Highlight components switch takes over before
  `onPickStart` runs. The pick then never starts, and no start or end event
  fires.
- Check `"instance" in end` before you read `end.instance` of a `PickEnd`
  with `reason: "selected"`. After `startPick("element")`, that end carries
  `element` in place of `instance`.
- Check `"instance" in marker` before you read `marker.instance` of a
  `ViewerMarker`. `ViewerMarker` is now a union of an instance marker and an
  element marker. Replace an interface that extends `ViewerMarker` with one
  that extends `Extract<ViewerMarker, { instance: unknown }>`.
- Filter `onInstanceHover` and `onInstanceClick` by the instances that you
  highlight. The viewer opens the Browse tab first. In that tab, a host
  instance highlight only draws its masks and labels. Hover and click report
  any instance, and a click on a link in a highlighted instance follows the
  link. In Inspect, a host instance highlight still limits hover
  and click to the highlighted instances.
- Replace each read of `view.fitted` with `view.placedBy === "fit"`.
  `CanvasView`, which `onViewChange` of `CanvasStage` gives and
  `CanvasKeptView` holds, no longer has `fitted`.
- Write the required field `placedBy` in each `CanvasView` that you create. It
  is `"fit"` when Fit placed the view, and `"reader"` after a pan or a zoom of
  the reader. It is `"host"` after your own move, such as
  `panBy(dx, dy, "host")`, of a view that Fit or the host placed.
- Keep `placedBy` when you keep a view and give it back.

## Update host slot maps and viewer handles

`HostSlotName` of `@mokly/ui/embedded-layout` names two new host slots, and
`MoklyViewerHandle` of `@mokly/viewer` has new methods. Code that covers
every slot name, or that implements the viewer handle itself, needs a change
before it compiles.

- Handle the new values `"hostTab"` and `"statusEnd"` of `HostSlotName` in
  each `switch` or `Record` that covers every slot. `hostTab` holds the
  content of each host tab in the right panel. `statusEnd` holds your content
  after the change status of the shown entry.
- Add `showPanel()` to each object that you write as a `MoklyViewerHandle`,
  such as a test double or a proxy. The handle that `MoklyViewer` gives
  through `ref` has it already. The method shows the right panel on its
  current tab. A proxy calls the method of the viewer's handle, and a test
  double can do nothing.
- Add `hidePanel()` to the same objects, in the same way. The method closes
  the right panel's sheet on a narrow screen.
- Add `showFrame()` to the same objects, in the same way. The method shows one
  frame of the shown entry that the reader's Frames filter hides.
- Add `showMarker()` to the same objects, in the same way. The method moves the
  stage to the part of one of your markers, by the marker's id.

`panelTab` and `onPanelTabChange` of `MoklyViewer` name a tab as `"browse"`,
`"inspect"`, or the `id` of a host tab. Replace each `"changes"` with
`"browse"`, because the Browse tab holds the comparison. Your `changesStart`
content stands in the Changes section of that tab, which shows only for an
entry with something to compare or to name.

## Update element references

`ElementRef` of `@mokly/viewer` has no `position`. Code that reads the field,
or that writes it, needs a change before it compiles. The viewer now
describes an element without its place on the page.

- Remove each read of `position` from an `ElementRef`.
- Remove `position` from each `ElementRef` that you write, such as a test
  double.
- Keep the references that you stored. The viewer ignores their `position`
  and matches them by the rules of this release.
- Expect the same description of an element after a scroll, or when other
  content covers the element. The viewer gave a different description in
  these cases before.
- Expect fewer guesses among equal siblings, such as the rows of a list. A
  guess scores only the element's details and its path. An element whose own
  text changed can match no element among such siblings, and the state of its
  marker is then `unavailable`. An earlier release gave a guess in this case.

## Update keyboard integrations

Use these steps when upgrading to frame wire version 10. The viewer can
then choose which shortcuts a frame forwards.

- Remove imports of `canvasKeyCommand` and `CanvasKeyEvent` from
  `@mokly/ui/canvas-stage`. The viewer handles canvas shortcuts. A host that
  handles its own keys can call `CanvasStageHandle.run()` for a zoom command.
- Add `zoomToBox()`, `holdHand()` and `releaseHand()` to each object that
  you write as a `CanvasStageHandle`, such as a proxy or test double.
  `CanvasStage` supplies these methods through its ref. A proxy calls the
  methods of that handle. A test double can leave zoom and release empty
  and return `false` from `holdHand()`.
- Update listeners for the `canvas-key` event of `@mokly/frame`. Check for
  `"code" in event` before you read the keydown fields. A current frame gives
  the typed `key`, the physical `code`, the `shift` and `repeat` flags,
  and `mod` with value `"ctrl"`, `"meta"` or `null`. A session in version 9
  or earlier gives one of the six fixed values in `key`.
- A version 10 probe also answers a version 9 and a version 8 `hello`. A
  custom adapter can keep sending its version and get the six fixed key
  values. Use version 10 to set the forwarded keys with `canvas-keys`. To
  support earlier probes too, send the version 10 `hello` first, and then the
  version 9 and version 8 `hello` with the same nonce. Use the version of the
  `ready` for every later message, as `postMessageAdapter` does.
  [Update the frame probe](/docs/start/upgrade/#update-the-frame-probe) says
  where each host gets the probe.
- Press `g` to switch the catalogue between All and Changes. `c` no longer
  opens Changes.
- Move a key of your application from `g` to another key, such as `c`. The
  viewer now keeps `g` for that switch and leaves out an entry of `hostKeys` that
  names it.

## Update the Layers tree and the Selection section

`LayersTree` of `@mokly/ui/layers-tree` lists the frames of the canvas, not
the page of one frame. `InspectSelection` of `@mokly/ui/inspect-selection` has
the icon tabs Detail and Props. Code that draws either component needs a change
before it compiles.

- Pass `count`, such as `4 frames`, to `LayersTree` in place of `frame`.
- Give each frame a row of the new layer kind `frame` at depth 0, and give the
  rows of its page from depth 1.
- Write `usage` of a `LayersTreeHead` as `"waiting"` or `"unavailable"`, and
  leave it out for a frame with ready usage. The type `LayersUsageLine` is
  removed, because the head draws no count line and no empty line.
- Give a selected frame of `InspectSelection` its `entry` and its `frame`
  label, in place of its `variant` and its `scheme`.
- Hold the shown tab in your state. Pass it as `tab`, and change it in
  `onTab`.
- Pass the content of Props for a selected frame or instance as `props`. For
  an instance, it replaces the list of its supplied props and slots, so leave
  it out to keep that list.

## Upgrade to frame wire version 7

Frame wire version 7 lets each preview report its own HTML elements. Mokly
no longer writes element maps, and element inspection needs no extra file.

- Upgrade `@mokly/viewer` in each application that embeds it, together with
  the CLI.
- A catalogue on its own origin needs no new probe. There, `MoklyViewer`
  reads each page with its own code, so element inspection works with the
  pages of an earlier build too.
- A catalogue on a separate origin, which the viewer opens through
  `postMessageAdapter`, needs a page with a version 7 probe for element
  inspection. A page with an earlier probe keeps component inspection only.
  [Update the frame probe](/docs/start/upgrade/#update-the-frame-probe) says where each host gets
  the probe.
- Mokly Cloud serves the new probe to existing publications when it deploys.
  You do not need to republish for element inspection. Reload an open browser
  tab to get the viewer for the new probe. A desktop app with a version 6
  adapter shows a frame error until it updates.
- On another host, rebuild and deploy the catalogue with this release.
- You can stop serving `mokly-viewer/elements/**`. `build`, `publish`, and
  Serve no longer write or answer these paths. A host `transport` gets no
  read of the kind `"element-map"`, and `ViewerRead` no longer names it.
- A custom frame adapter gives element inspection through `listElements`,
  which lists the element layers of its page. `MountedFrame` has no
  `checkElements`, and `@mokly/viewer` no longer exports `ElementCheck`.
  `@mokly/model` no longer exports `MAX_ELEMENT_COUNT`, `tagDigest`,
  `extendTagChecksum`, and `FNV1A_OFFSET_BASIS`, which only the element maps
  used. It also no longer exports the element map types `ElementMapV1`,
  `ElementRow`, `ElementRegion`, `ElementRegionKind`, `ElementPlace`, and
  `ElementSource`.
- If you wrote a custom adapter that sends messages directly to the frame
  probe, use version 7. The frame probe of this release ignores version 6
  messages. Send `list-layers` for the element layers, and name each element
  of a later request by its session id from that list. Join the parts of an
  `element-layers` reply as
  [version 6](/docs/start/upgrade/#upgrade-to-frame-wire-version-6) joins a
  list reply: first the layers of each part in order, then the places. A part
  can hold only layers or only places.
- An `ElementRef` now describes its element: its owner, its path in the
  owner, its tag, its `id`, its `class`, and a digest of its own text. It no
  longer holds `documentKey` and `element`. Store the references that the
  viewer gives you again. A reference from an earlier release matches no
  element.
- The viewer finds a described element exactly or by a guess. The state of a
  visible or hidden element marker gives `match`, `"exact"` or `"guess"`.
  Show a guess to your readers as a guess.

## Upgrade to frame wire version 6

Frame wire version 6 lets Mokly inspect individual HTML elements in previews
hosted on a separate origin. The viewer still opens a preview that serves a
version 5 probe with component inspection and canvas scrolling. The frame
probe of this release accepts only version 6, so an earlier viewer cannot open
a preview of this release through `postMessageAdapter`.

Version 6 also reports a click on a link to another website. The viewer opens
that site in a new browser tab with no opener and no referrer, after a recent
click of the reader. Before, the site loaded inside the frame, and most sites
refuse that. A page that a version 5 or 4 probe serves still loads its
external links in the frame.

- Mokly Cloud serves the new probe to existing publications when it deploys.
  A desktop app with a version 5 adapter shows a frame error until it updates.
  Reload an open browser tab to get the viewer for the new probe.
- Upgrade `@mokly/viewer` in each application that embeds it and opens
  catalogues on a separate origin. Do it before you publish catalogues that
  this release builds. Do it also before the application embeds
  `mokly serve --host-origin` of this release.
- To inspect elements in a Mokly Cloud catalogue, publish a build with
  element maps. Publish a new commit if the old commit already has a
  publication. Existing publication links keep opening the previous build.
- On another host, rebuild and publish the catalogue with a Mokly CLI that
  writes element maps and a version 6 probe.
- Copy and serve the new element maps with the rest of the output. `build`
  and `publish` write at most one map for each current screen and component
  view, at `mokly-viewer/elements/{documentKey}.json`. Serve answers the same
  paths. A host that serves only listed paths serves `mokly-viewer/elements/**`
  too.
- If the catalogue and the embedding application use different origins, send
  the CORS headers of `mokly-viewer/entries/**` on the element maps under
  `mokly-viewer/elements/**` too. Use `X-Content-Type-Options: nosniff` and
  `Content-Type: application/json`. Without these headers, the viewer shows
  no element details. See
  [static delivery](/docs/reference/export-delivery/#headers-caching-and-revalidation).
- Count the output files of a large catalogue before you publish it. Each
  element map is one more file to upload. `publish` fails with
  `upload-too-large` when the output holds more than 60,000 files, the
  ownership marker included. A receiver can set a lower limit.
- Update the frame probe of each hosted catalogue, as
  [Update the frame probe](/docs/start/upgrade/#update-the-frame-probe) says.
- A host that handles `FrameEvent` itself gets the new `external-link` event.
  The Mokly viewer opens its URL in a new tab.
- If you wrote a custom adapter that sends messages directly to the frame
  probe, use version 6 for the new previews. Join the parts of a list reply,
  such as `boundaries`. Each part except the last carries `more: true`, and a
  boundary of one key can continue in the next part.
- Type the `key` of a `click` event of `FrameEvent` as `string | null`. A
  click with `key: null` names an element outside every instance in its
  `element` field.
- If you use `sameOriginAdapter` directly, expect a load of another document
  in the frame to end its mount. The mount sends no event, and each later
  call rejects with the `disposed` code. Before, the mount stayed and took the
  assigned page again. Mount the frame again when you need it, such as after
  the reader goes back to the assigned page. `MoklyViewer` mounts its frames
  again itself.

## Upgrade to frame wire version 5

The frame probe can now forward the plain wheel and each press of a page to
the host, so the wheel over a frame that the reader has not clicked pans the
canvas. These changes move its wire version from 4 to 5. Version 5 adds the
`canvas-scroll` and `canvas-press` events, and a subscription holds at most 12
names. `postMessageAdapter` still shows pages that the previous release built.
Their frames always scroll their own page, because those pages cannot forward
the plain wheel.

- Update the frame probe of each hosted catalogue, as
  [Update the frame probe](/docs/start/upgrade/#update-the-frame-probe) says.
- Update each custom frame adapter that sends wire messages to the frame
  probe. Use version 5.
- `FrameMount.canvasScroll` and `MountedFrame.canvasScroll(forward)` are new
  and optional. A custom adapter without them keeps the plain wheel in the
  page.

## Upgrade to frame wire version 4

The frame probe can now measure the box model of one instance and the content
box of a document. It can also forward canvas input and focus to the host.
These changes move its wire version from 3 to 4. Version 4 adds the
`measure` and `measure-content` requests, the `box-model` and `content-box`
replies, and the `canvas-wheel`, `canvas-pinch`, `canvas-key`, `canvas-focus`
and `canvas-blur` events. Through `postMessageAdapter`, which Mokly Cloud
uses, pages that an earlier release built and the viewer of this release
reject one another.

- Rebuild and republish every hosted catalogue with this release. Upgrade
  `@mokly/viewer` in each embedding application to the same release at the
  same time.
- Update each custom frame adapter that sends wire messages to the frame
  probe. Use version 4.

## Upgrade to the frame probe

The script that `build` and `publish` add to their pages for
`postMessageAdapter` is now the frame probe. Its published names change, and
Mokly has no converter for the earlier names:

- The script moves from `/mokly-viewer/client/inspector.js` to
  `/mokly-viewer/client/frame-probe.js`.
- The message channel changes from `mokly-inspector` to `mokly-frame-probe`,
  and the wire version changes from 2 to 3.
- The page markers change from `template[data-mokly-inspector]` and
  `data-mokly-inspector-link` to `template[data-mokly-frame-probe]` and
  `data-mokly-frame-probe-link`.

Pages that an earlier release built and the viewer of this release reject one
another. In such a page, `postMessageAdapter` cannot inspect instances or
report catalogue links.

- Rebuild and republish every hosted catalogue with this release. Upgrade
  `@mokly/viewer` in each embedding application to the same release at the
  same time.
- Replace the earlier script path in each host rule that names it, such as a
  file allowlist or a content security policy.
- Update each custom frame adapter that sends wire messages to the script. Use
  the channel `mokly-frame-probe` and version 4.
- Remove `data-mokly-frame-probe` and `data-mokly-frame-probe-link` attributes
  from your markup. The build reserves both and fails when your markup uses
  one.

## Upgrade to comparisons without `review.json`

A comparison generation no longer contains `review.json`. The catalogue index
and the entry details carry every public comparison fact.

- Read the catalogue index version 8. It adds `baseCommit`, the merge base
  that Changes pinned, while Changes is ready. Its `comparisonUrl` names the
  root of the comparison generation, which ends with `/`, instead of a file.
- Read each view's comparison `state` and `ignoredIds` from the entry detail,
  beside its `resourceEvidence`. A ready current screen or component also
  carries `before`, the address of its base side. These are optional fields of
  the entry detail.
- In Serve, request `/mokly-viewer/diffs/selection?path={path}` instead of
  `/mokly-viewer/diffs/review.json?path={path}`. It redirects to the root of
  the selected generation.
- A receiver of `mokly publish` reads upload envelope version 3, which has no
  `comparisonPath`, and reads Changes from the `mokly-viewer/index.json` that
  the Plan request carries. Mokly Cloud must accept upload version 3 and index
  version 8 before it stores a publication of this release.
- `MoklyVersionError` no longer reports a `review` boundary.

## Upgrade entry detail version 3

Entry detail version 3 omits `usedBy` and `affected` from current component
variants. Their pages request the parent detail and read both lists there.
Rename `EntryDetailV2` to `EntryDetailV3` in viewer integrations.

## Upgrade to content-addressed details

The catalogue index version 9 lists a `detailId` in each entry record and keeps
`deploymentId`. Current and removed entry details use detail version 4. A
current detail carries `detailId` and `revision`. A removed detail carries
`detailId` and `snapshotId`. Details no longer carry `deploymentId` or
`generation`.

Static builds also write `mokly-viewer/deployment.json` with schema version 1.
The standalone shell and an embedded viewer use this file to detect a replaced
static deployment. Serve does not write or answer this file. A missing or
unreadable file does not change viewer state.

- Rename `EntryDetailV3` to `EntryDetailV4` in viewer integrations.
  `readCatalogueIndex` reads index version 9 only, and `readEntryDetail` reads
  detail version 4 only.
- Update the viewer and each receiver that validates catalogue versions before
  you deploy a catalogue with these shapes. Mokly Cloud must accept index
  version 9 before it stores a publication of this release.

## Upgrade to catalogue index 10

An earlier release introduced index version 10. A folder with its own page stays a folder row, also when that page is a
screen or component. When a screen or component is its folder's own page and
the folder's only member, its row takes the folder's place, unless a folder
record names the folder. A folder record can set `title` for such a folder.
The catalogue tree lists no variants. Open a variant from the Browse tab's
Variants list.

- In that release, `readCatalogueIndex` reads index version 10 only. In the index tree, an
  entry node holds only its variants. It never holds a folder member, `hidden`,
  or `order`. A folder's own page is that folder node's first child.
- `NavigationList` of `@mokly/ui/catalogue-tree` is removed, as the section
  on `@mokly/ui` imports above says.
- Update each receiver that validates catalogue versions before you deploy a
  catalogue built with that release. The receiver for that release accepts index version 10 only.
- Rebuild and republish hosted catalogues that use an earlier index version.
  A published index 9 catalogue cannot open in the index 10 viewer.

## Upgrade to comparisons that reuse current pages

With Changes enabled, `mokly build` and `mokly publish` omit after snapshots
from `mokly-viewer/diffs/generations/{generation}/`. The after pane fetches the
current page under `static/mokly-generated/`.

A generation that holds files stores before snapshots for documents that
other before documents or public files embed. It also stores them for moved,
renamed, and removed entries. For other views, pages, and Markdown documents,
Mokly omits the before snapshot when both sides render the same document
bytes. Such a generation holds all before stylesheets, assets, and public
files. The section on index version 11 and entry detail version 5 says when a
generation holds no file.

This layout first shipped with index version 10 and entry detail version 4. A view with
`sameDocument: true` has matching document bytes.

A viewer of an earlier release that reads index version 10 requests an after
snapshot for every view except a removed one. This release omits after
snapshots, so that viewer shows "The comparison could not be loaded.". Its
comparisons of removed components and variants still load. They read only the
before snapshots of removed entries, which the generation keeps. A viewer that
reads only index version 9 cannot open the catalogue, as the section above
says.

- When you upgrade the CLI, upgrade `@mokly/viewer` in each embedding
  application to the same release.
- If the catalogue and the embedding application use different origins,
  follow the cross-origin rule in the section on index version 11 and entry
  detail version 5. That rule covers the HTML under `static/mokly-generated/`.
- If your integration shows comparisons from entry details, read each view's
  optional `sameDocument` field. When it is `true`, load the current page for
  the before pane. Use the before snapshot path as the base for its resources.
- You can keep publications that already use index version 10 and entry
  detail version 4 when your viewer still reads those versions.

## Upgrade to index version 11 and entry detail version 5

This release makes the catalogue index and the entry details smaller. A family
is a parent entry and its variants. An entry without variants is a family of
one.

- Use a CLI that writes index version 11 and entry detail version 5. Upgrade
  your viewer to read both. Republish catalogues that an earlier release built
  to open them in this viewer. Update receivers that check the index version
  before you upload.
- A current family has one file at `mokly-viewer/entries/{parent path}.json`.
  The index record of a current variant carries no `detailId`. A removed entry
  keeps its own file in its comparison generation.
- If you read the index, read the moved fields from the detail file of the
  entry: the file of its family, or the historical file of a removed entry.
  Index records no longer carry `propSchema`, `props`, `controls`,
  or `details.description`.
  Views and pages no longer carry `documentKey`, and documents no longer carry `documentKeys`.
- Index records no longer carry `details.relatedDocs`. Entry detail version 6
  removes the field, so remove each read of it.
- Remove reads of `details.rationale`. Use the entry description to show the
  design reason.
- A folder node of `tree` has no `order`, and the index has no top-level
  `treeOrder`. Take the folder order from `tree`: the top-level nodes and the
  children of each folder node come in their authored order. The folder record
  in `_folder.json` or `defineFolder` keeps its `order`.
- Import `EntryDetailV5` in place of `EntryDetailV4`. The new type describes a
  family file, `FamilyDetailFile`, or a historical file, `HistoricalDetailFile`.
  Use `EntryDetail` for one decoded entry.
  Use `decodeEntryDetail` from `@mokly/viewer` to expand a file into its
  entries.
- The viewer calls the `detail` source with the path of the family parent. For
  a removed entry, it calls the source with the path of the entry and its
  `snapshotId`. Return the file of that family or of that removed entry.
- Replace `UsageLink` with `UsageRow` in imports from `@mokly/model` or
  `@mokly/viewer`. In entry details, `usedBy` and `affected` hold one row per
  consumer group. Each row counts distinct instances and views and opens the
  view and instance of the first use.
- In a detail file, the records of `records.instances`, `records.slots`, and
  `records.ranges` name an instance or a slot by its zero-based position in
  `records.instances` or `records.slots`. Each view names its records by their
  positions. The records hold no `key`, `propsKey`, `order`, or `source`.
  `decodeEntryDetail` computes each key, each `propsKey`, and each `order`. A
  decoded instance record carries no `source`.
- `@mokly/model` exports the encoded record types `DetailInstanceRecord`,
  `DetailSlotRecord`, `DetailRangeRecord`, `DetailInputOwner`, and
  `DetailRangeTarget`, and the position types `InstancePosition`,
  `SlotPosition`, and `RangePosition`. `@mokly/viewer` does not re-export
  them. Each record position has the type of its table. This covers the owner
  instance and the receiving slot of a record, the receiving instance and the
  source slot of a slot record, the target of a range, and the `instances`,
  `slots`, and `ranges` lists of a ready view. In the file, a position is a
  JSON number. Its brand exists only in the types. Code that writes a plain
  number as a position, or uses a position of one table in place of another,
  no longer compiles. Read positions from a file, for example through
  `readEntryDetail` of `@mokly/viewer`.
- When a detail file holds a position that names no record, or records name
  each other in a cycle, `decodeEntryDetail` throws. The viewer shows that
  entry as unavailable, as it does when the fetch of the file fails. The rest
  of the catalogue stays open.
- `@mokly/model` exports the record types `CatalogueScreenParent`,
  `CatalogueScreenVariant`, `CatalogueComponentParent`,
  `CatalogueComponentVariant`, `RemovedCatalogueScreen`,
  `RemovedCatalogueComponent`, and `RemovedCatalogueRecord`. `@mokly/viewer`
  re-exports them. `CatalogueScreen`, `CatalogueComponent`, and
  `CatalogueRecord` name only current records. The `entry` of a `RemovedEntry`
  is a `RemovedCatalogueRecord`. `CatalogueScreenParent` and
  `CatalogueComponentParent` have the field `variantOf?: never`.
  `CatalogueScreenVariant` and `CatalogueComponentVariant` have the field
  `detailId?: never`. A value typed `CatalogueScreen` or `CatalogueComponent`
  that sets both `detailId` and `variantOf` no longer compiles. The JSON does
  not change, because these fields are never present.
- The parent and the variant types now both declare `detailId` and
  `variantOf`, so an `in` check no longer tells a parent from a variant. Code
  that uses the record as a parent or a variant after such a check no longer
  compiles, with or without `exactOptionalPropertyTypes`. Check the value of
  the field instead:
  - For a `CatalogueScreen` or a `CatalogueComponent`, replace
    `"variantOf" in record` with `record.variantOf !== undefined`, and
    `"detailId" in record` with `record.detailId !== undefined`.
  - In a `filter` or `find` callback, use the same checks, so that the result
    keeps the variant or the parent type.
  - For a `CatalogueRecord`, which also holds pages, documents, and use cases,
    check `"variantOf" in record && record.variantOf !== undefined`.
  - Replace the read
    `"variantOf" in record ? record.variantOf : record.detailId` with
    `record.variantOf !== undefined ? record.variantOf : record.detailId`.
    The `in` form gives a `string` only with `exactOptionalPropertyTypes`.
- A `RemovedCatalogueRecord` no longer passes as a `CatalogueRecord`. A
  `RemovedCatalogueScreen` or a `RemovedCatalogueComponent` no longer passes
  as a `CatalogueScreen` or a `CatalogueComponent`. Give a parameter that
  takes a removed record the removed type, or
  `CatalogueRecord | RemovedCatalogueRecord` when it takes both.
- `CatalogueComponentVariant` from `@mokly/viewer` is now the generated type.
  The viewer type `CatalogueEntry` has no `detailId`.
- A family file must fit in 64 MiB. `mokly build` and `mokly publish` fail
  with `export-invalid` when a family file is larger. The error names the
  family. Move variants to another entry, or pass less nested data. The upload
  and the receiver apply the same 64 MiB limit to each file. `mokly serve`
  warns and still delivers a larger file. `build`, `publish`, and `serve` give
  the `detail-size` warning when a family file is larger than 32 MiB.
- With Changes enabled, the Changes row of a current screen or component
  compares when its entry detail has `workspace.comparisonEligible: true`. It
  also compares when the index gives its component record, or one of its
  views, a ready `comparison` with `eligible: true`. When no row compares and
  no entry is removed, `mokly build` and `mokly publish` write no file into the
  comparison generation. The index still names the generation in
  `comparisonUrl`.
- In the index, a ready `comparison` has `eligible: true` only when a reader
  can select the comparison. A view is eligible when its `comparison.kind` is
  `changed`, or `removed` for a component, and the viewer shows the view. The
  viewer shows every view of a screen, but only the Desktop views of a
  component, so the Mobile view of a component is never eligible. A ready
  component record is eligible exactly when one of its views is eligible. Its
  `comparison.kind` gives the rendered change of its views, so it aggregates
  the review states of all its views, including the views that an edit
  removed, while its `changes.kind` gives the change of the entry. When the
  only change of a component removes its Dark scheme, the record's
  `comparison.kind` reads `changed`, while the `comparison.kind` of each view
  that the record lists reads `unmodified`. A component record can read
  `comparison.kind: "changed"` with `comparison.eligible: false`. A change
  only in a component's Mobile view, or a new Dark view beside Unmodified
  Light views, no longer makes the component's flags true on its own, in the
  index or in `workspace.comparisonEligible` of its detail. Such a component
  does not make its own row compare, so it alone writes no file into the
  comparison generation. A changed component that an entry uses only in an
  Added view, or only in another entry's view, for example with the props
  that a screen passes to the entry, no longer makes
  `workspace.comparisonEligible` of that entry true. If your code reads
  `comparison.eligible` to learn whether an entry changed, read
  `changes.kind` for the change of the entry, and `changes.included` while
  `changes.status` is `ready` for its membership in Changes.
- If the catalogue and the embedding application use different origins, serve
  the catalogue from its own origin. Send these headers on every response of
  that origin, GET, HEAD, and error responses included: the correct
  `Content-Type`, `Access-Control-Allow-Origin` with the exact application
  origin, `Vary: Origin`, and `X-Content-Type-Options: nosniff`. These
  headers now cover the whole origin, not a list of paths, so a file that a
  later release adds needs no host change. Do not use wildcard CORS, cookies,
  authorization headers, or credentials. See
  [static delivery](/docs/reference/export-delivery/#headers-caching-and-revalidation).

## Upgrade to entry detail version 6

This release removes the related docs of each entry. The index stays at version
11, so a receiver that checks only the index version accepts the new files.

- Use a CLI that writes entry detail version 6, and upgrade `@mokly/viewer` to
  the same release. The viewer reads version 6 only. It shows a version error
  for an entry detail of version 5, so build and deploy again each catalogue
  that an earlier release built. In Mokly Cloud, publish a new commit, because
  a second publication of the same commit returns the old one.
- Upgrade each CLI that serves a live catalogue to Mokly Cloud, and
  `@mokly/mokly` in each checkout that installs it. Mokly Cloud cannot open the
  details of a live entry from an older CLI.
- Remove reads of `details.relatedDocs`. The `details` of an entry hold only
  the `description`.
- Import `EntryDetailV6` in place of `EntryDetailV5`. The type still describes a
  `FamilyDetailFile` or a `HistoricalDetailFile`.
- Remove `relatedDocs` from each `DetailMetadata`, `EntryMetadata`, and
  `EntryRecord` value. These types of `@mokly/model` no longer have the field.
