# Design Mockups

This folder holds the design mockups of Mokly's Browse shell: the approved
designs of the Canvas viewer and its Changes views, and the shared design
components that the designs render. The product screens live in
`packages/viewer/src/shell`, and every element and every stylesheet of the
shell lives in `@mokly/ui` under `packages/ui/src`. The folder holds no
application code and no tests.

The folder is an AGPL path, under the
[license scope](../protocol/repository-layout.md#license-scope), as the cloud
mockups under `docs/mockups` are. The shell designs show the top bar that a
reader of a published branch sees in Mokly Cloud: the package bar with the
cloud's controls in its host slots and no appearance selector.
`specs/parts/cloud_bar.tsx` renders those controls with the parts of the cloud
mockups, so the shell designs and the cloud's drawings draw one bar. A design
that stands in `TopBarHostScope` with `serve` draws the npm package's own bar
instead, with the appearance selector, as the designs of `specs/canvas/serve/`
do.

## What the folder holds

| Path                                   | Holds                                          | Catalogue paths       |
| -------------------------------------- | ---------------------------------------------- | --------------------- |
| `specs/canvas/`                        | The Canvas viewer family                       | `app/viewer/**`       |
| `specs/canvas/serve/`                  | Shell designs with the npm package's own bar   | `app/viewer/serve/**` |
| `specs/library/`                       | The viewer components                          | `viewer/**`           |
| `specs/parts/` and `specs/components/` | The parts that the designs share               | None                  |
| `renderer.tsx`                         | The renderer of the design part                | None                  |
| `postcss.config.mjs`                   | CSS fallbacks and Safari 14 prefixes           | None                  |
| `design*.css`                          | The shared, layout, and global design styles   | None                  |
| `design-library/`                      | The own styles of each shared design component | None                  |
| `design-fonts/`                        | The self-hosted Geist faces                    | None                  |

## The catalogue

The design mockups are the design part of the root `mokly.config.json`, the
one catalogue of every product design. Its other part holds the cloud mockups
under `docs/mockups`. The
[repository layout](../protocol/repository-layout.md#mockup-catalogues) gives
the role of each part, and
[mockup tooling](../protocol/cloud/mockup-tooling.md) gives the configuration.
Every path of the design part resolves from this folder. Its root
`specs/canvas/` takes the path prefix `app/viewer`, and its root
`specs/library/` takes `viewer`. So the shell designs, such as
`app/viewer/overview`, sit in the catalogue's App › Viewer folder beside the
cloud's Branch, Pull request and Menus folders. The components sit in the
Components section's Viewer folder, beside the cloud's component groups, and
each component group, such as `viewer/chrome`, sits directly in that folder.
The library README and its Canvas parts page declare the paths
`app/viewer/component-library` and `app/viewer/canvas-parts`, so they stay
beside the shell designs. The design part has its own renderer and its own
stylesheet rules, and its rules apply only to its own entries.

`renderer.tsx` gives each render the scheme that Mokly requested, and
`useRenderedAppearance()` reads that scheme. The renderer places each design
library component in `LibraryHost`, which gives the standalone sample its
frame. A sample fills the window, and a screen keeps the full width.

## Serve and check

From the repository root:

```bash
npm run build
npm run mockups:serve
```

`npm run mockups:serve` serves the root catalogue, with the design mockups and
the cloud mockups, and prints its Browse URL. Use it for design work.
`npm run dev` serves the example catalogue, which holds no design mockups.

After you change a design mockup, its styles, or a `@mokly/ui` component that
it renders, run these commands from the repository root:

```bash
npm run build
npm run mockups:check
npm run mockups:typecheck
```

`npm run mockups:check` builds the root configuration with `--strict` into an
ignored directory under `.context/`. It renders every library sample and every
design screen, and it fails on any error or
[counted warning](../protocol/mokly-build-warnings.md#strict-mode). Then open the changed
pages through `npm run mockups:serve` in both viewports. Check the saved
variants. Check the inspection in the static build. Never commit an output
directory.

The design mockups have no tests. A test checks a component that a mockup
renders, with its package: the `@mokly/ui` tests under `packages/ui/tests`, or
the browser harness of the package components when the check needs layout.
[Mockup tooling](../protocol/cloud/mockup-tooling.md#output-and-check-ownership)
gives the scope of each cloud check.

## The designs

The design screens use the [viewer component library](./specs/library/README.md).
The [design catalogue notes](./notes.md) describe their navigation and states.
Each shared component's own styles live in `design-library/`, and
the shared, layout, and global design styles stay in the `design*.css` files.
The stylesheet rules of the design part link those styles by route.
`$componentStylesheets` marks where each document links the styles that its
rendered components declare.

For a shared component that `@mokly/ui` provides, the view imports the package
component. The sheet imports the package stylesheets of the component and of
each package component that it renders. Each import names its repository path
under `packages/ui/src`, so each side of a comparison renders its own package
files.

Each design screen is one `defineScreen` definition per export, and each
folder's `index.mockup.ts` re-exports the definitions from its helper modules.
A design screen draws a separate artboard for each viewport: `artboards()` in
`specs/parts/artboards.ts` selects the artboard from the render context's
viewport. `artboardStates()` makes one screen whose variants show other
states: a `state` prop names the state, and each variant sets it. The helper
adapts design artboards, each a different tree. A product screen derives its
states from real props instead. `specs/components/controls/parts/copy.ts`
holds the settled copy of the controls on the Props tab.

`specs/canvas/` holds the Canvas viewer family: 64 screens and 118 saved
variants in eighteen folders, which the
[Canvas inventory](../protocol/mokly-shell-canvas-inventory.md) lists. A
screen opens as four frames on a dot-grid canvas, between the floating
catalogue and the right panel. The tabs of the right panel, Browse
and Inspect, set what a click on a frame does: Browse shows the entry with
its Changes section, and Inspect shows the Layers tree above the selection's
Detail and Props tabs. A pill on the canvas steps through the branch's
changes. The `browse/` folder draws what Browse alone shows, and the `layers/` folder draws the
states of the Layers tree. A use case opens as one row of step frames, and a
removed entry as the frames of its previous version. Each mobile view draws
the compact layout: one frame and the dock. Only the startup views of
`specs/canvas/loading/` draw no chrome, because the shell draws none before
the catalogue arrives.

The family's shared scaffolds, instance records, and destinations live in
`specs/canvas/parts/`, and each folder keeps the parts of its own states in its
own `parts/` directory. The
[Canvas viewer parts](./specs/library/canvas-parts.md)
page lists the shared parts and explains which ones render `@mokly/ui`
components. The Presence folder shows other readers' pointers, selections,
and avatars on catalogue rows. `specs/parts/canvas_palette.ts` maps the Canvas
palette of `@mokly/ui`, imported by repository path, to the custom properties
of a Canvas root. The `app/viewer/**` rule links the Canvas sheets, and
`design.css` imports Geist from `design-fonts/` on every design route. The
[design library stylesheets README](./design-library/README.md)
gives their order.

## Related docs

The [shell design](../protocol/mokly-shell-design.md),
[canvas stage](../protocol/mokly-shell-canvas-stage.md),
[canvas frames](../protocol/mokly-shell-device-chrome.md),
[design inventory](../protocol/mokly-shell-design-inventory.md),
[Canvas inventory](../protocol/mokly-shell-canvas-inventory.md),
[depicted catalogue](../protocol/mokly-shell-design-catalogue.md),
[design links](../protocol/mokly-design-links.md),
[design components](../protocol/mokly-design-components.md),
[component library](../protocol/mokly-design-component-library.md),
[Canvas library parts](../protocol/mokly-design-component-library-canvas.md),
[component design](../protocol/mokly-component-design.md),
[inspector design](../protocol/mokly-component-inspector-design.md),
[comparison panes](../protocol/mokly-comparison-panes.md),
[palette](../protocol/mokly-viewer-palette.md), and
[appearance](../protocol/mokly-viewer-appearance.md) contracts own the details
of these designs.
