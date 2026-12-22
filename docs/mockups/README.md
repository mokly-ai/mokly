# Mockup Catalogue

This is Mokly Cloud's design specification, authored with the workspace
`@mokly/mokly` package. Review these screens before implementing product UI.

## Responsibilities

- Hold every product, site and email screen as TSX source, with the fixtures,
  styles and registered base components they draw.
- Generate the catalogue through the workspace `@mokly/mokly`, and draw the
  viewer family's ready canvas from the parts of the workspace `@mokly/ui`.
- Verify the catalogue with the policy, determinism and browser tests under
  `src/_tests_/`, which read the protocol docs and the application source.
- Keep the product app, the public site and the emails aligned with these
  drawings: the app copies the stylesheets and components the catalogue owns.

## What This Catalogue Does

The account, recovery and settings screens use Folio, the design system that
[Design tokens](../protocol/cloud/design-tokens.md) defines: self-hosted Geist
and Geist Mono, a 13px application-chrome type ramp, a designed three-level
surface system in both schemes, record rows with status and commit metadata, a
settings dialog, and one restrained accent. The account family is one raised
440px panel on a dotted canvas with the wordmark inside it and a progress strip
on the three setup steps. The public site and the cloud's own parts of the
viewer family draw in Canvas, the palette that `@mokly/ui/palette` exports: a
dot-grid canvas, floating surfaces, self-hosted Geist and Geist Mono, and one
signal green. The viewer family draws a ready publication as a static depiction
of `@mokly/ui` parts, which keep the package's own look, with the cloud controls
in its three top-bar slots and a sample screen in each frame of its canvas.
Its full bar holds the project switcher, the publication pill with New
branch's + joined to it, History, Share and the reader's avatar, which opens
the account menu with Theme, Settings, Docs, Changelog and Sign out. Its
compact bar keeps the pill with its + and groups the rest under More. The presence drawings add the people who have the project open
before History and More. A pull request's drawing shows
the Mokly check in the right panel's Changes tab. The viewer family opens the registered `panel` frame as a desktop modal
or a mobile bottom sheet, and a reference with no ready publication shows what
the [reference stage
order](../protocol/cloud/viewer-builds.md#references-without-a-ready-publication)
chooses: a member's view sandbox, with its setup steps and then its live
screens, or a card. [Folio
chrome](../protocol/cloud/folio-chrome.md) specifies the compositions, and no
screen adds a layout rule of its own.

The public site has nine screens and a Design tour: the home, the
documentation, the changelog, pricing, the desktop download and the four
approved legal pages.
Their entry paths are `marketing-site/*`; the home's `marketing-site/home/menu`
state draws the open mobile menu, and the documentation's `first-screen` and
`layers` states draw the HTML sample fence and the mobile tree sheet. The
home draws a fictional demo app, `acme/storefront`, as static parts. The two
delivered emails are Design screens too, drawn from the source under
`src/emails/` that also generates the templates the API sends. The settings
panes are drawn here over a blank stage, in the desktop dialog and the mobile
layer, which take the same Canvas look as the settings dialog over the viewer.
Every plan line that offers an owner a way to Team draws the same Upgrade: the
setup forms, the Project pane's visibility question, the Workspace pane, the
viewer's Team card and build card, and the Agent tab's Team card. Upgrade
leads to the Checkout landing over its own page, where the Billing pane
confirms the plan. The landing over a setup form is drawn over that form. A
viewer page's landing has a drawing for each page, which its Close and its
phone back control return to. The landing of a settings pane closes to the
viewer, and on a phone its back control returns to the pane. The
`app/flows/private-project` journey walks the repository step's Upgrade
through its landing to the private project. In the desktop app's window,
Upgrade leads to the repository step in the window once the plan reads Team,
because the window stays on the step.

The authoring and generated output paths are:

| Path                                       | Responsibility                                                     |
| ------------------------------------------ | ------------------------------------------------------------------ |
| `mokly.config.json` at the repository root | Data-only package configuration; this catalogue is its cloud part  |
| `docs/mockups/src/entries/`                | `*.mockup.tsx` modules, each default-exporting one definition      |
| `docs/mockups/src/components/`             | Typed registration inputs and reusable base-component TSX          |
| `docs/mockups/src/screens/`                | Named product, site and email screen components                    |
| `docs/mockups/src/emails/`                 | Email definitions: typed content, styles, document and bodies      |
| `docs/mockups/src/fixtures/*.ts`           | Explicit mockup data and copy                                      |
| `docs/mockups/src/render.tsx`              | The renderer: one wrapper with the palette, theme and styles       |
| `packages/tokens/src/`                     | Shared token values, palettes, token CSS and the control theme     |
| `docs/mockups/styles/`                     | Public CSS using shared token variables; app/site parity checks    |
| `docs/mockups/src/_tests_/`                | Catalogue policy and browser smoke tests                           |
| `apps/mockups/`                            | Package dependencies, React peers, scripts, and test configuration |
| `mokly-static/` at the repository root     | Ignored build output: documents, catalogue index and entry details |

The root configuration has the
[parts shape](../protocol/mokly-configuration-parts.md#shapes). This catalogue
is the part whose base folder, `dir`, is `docs/mockups`, and every path of the
part resolves from that folder. Its root is
`{ dir: "src/entries", files: ["**/*.mockup.{ts,tsx}"] }`. The build output
also holds the entries of the design part, the
[Mokly design mockups](../design/README.md) under `docs/design`, which have no
content tests. [Mockup tooling](../protocol/cloud/mockup-tooling.md#output-and-check-ownership)
defines the scope of the content and determinism checks.
Directory and file names derive paths such as `app/settings/project-keys`.
A directory owner uses `project-keys/index.mockup.tsx`, not
`project-keys/project-keys.mockup.tsx`,
and has a direct sibling entry module. Canonical entries never author `path`;
the directory and filename define identity. Source policy tests reject
repeated owner names and lone index files. Other screens keep ordinary file
slugs. No `_folder.json` record is needed; slug-derived titles and default
order suffice. An index screen supplies its folder title.
Variants use required slugs such as `empty` and `primary`.
See [hierarchy and folder choices](../protocol/cloud/mockups.md#catalogue-hierarchy).

`npm run mockups:build` writes the static catalogue to `mokly-static/`, and
no output lives under `docs/mockups`. Rendered documents mirror entry paths
below `mokly-static/static/mokly-generated/`, such as
`app/settings/project-keys/index.desktop.html` and
`app/settings/project-keys/empty/index.desktop.dark.html`. The catalogue index is
`mokly-static/mokly-viewer/index.json`. A parent entry and its variants share
one detail file, `mokly-static/mokly-viewer/entries/<parent path>.json`. The
[version inventory](../protocol/mokly-format-versions.md#version-inventory)
gives the version of each file. Git ignores
the output and the `.mokly-export-reservations/` directory beside it; the
configuration names no output directory.
[Repository generated files](../protocol/cloud/repository-generated-files.md)
owns the ignore rules.

## Quick Start

Run from the repository root. Build before the other commands.

```sh
npm ci
npm exec --workspace @mokly-cloud/mockups -- playwright install chromium
npm run mockups:build
npm run mockups:check
npm run mockups:test
npm run mockups:typecheck
npm run lint
npm run mockups:serve
```

`mockups:serve` prints the Browse URL and keeps its documents in memory. A
built screen document opens directly from disk, for example
`mokly-static/static/mokly-generated/product/settings/project-keys/index.desktop.html`.
From disk, its request for Mokly's frame probe script fails, because Mokly links
that script from the site root.

## Development

Author against the workspace `@mokly/mokly` README and its public
declarations; the catalogue uses only the package's exports and its
documented output artifacts. Mokly changes follow the
[artifact compatibility procedure](../protocol/cloud/mokly-artifact-compatibility.md#mokly-changes).

Stylesheet rules of the cloud part match entry routes `<path>/index.html` and
name paths relative to `docs/mockups`: the site rule links only the Geist and
Instrument Serif font sheets, Account, Recovery, Settings and Viewer take the
Folio stylesheets, the email rule links only the base stylesheet and the inbox
frame, and everything else takes the Design stylesheets. Each site screen
module imports the site stylesheets through the style modules of
`src/screens/design/site/styles/`: the shared module first, then the module of
its own area, before its other imports. Mokly bundles them into the entry's own
stylesheet after the font sheets, in that order, so a site page loads no sheet
of another area. Add a new site sheet to the shared module when it styles
parts of more than one area, and otherwise to the module of its area, not to
the site rule.
Add a new product family's directory to the Folio pattern,
because an unmatched path silently receives Design styles; scheme-only CSS
uses `lightStylesheets` or `darkStylesheets`. No rule links a Canvas sheet of
its own. `styles/product/viewer.css`, which the Folio stylesheets reach through
`inventory.css` and which the application links, imports the Canvas sheets of
the cloud's stage, the panels that the slots open, New branch's + and the
dialog that it opens, the settings dialog and its layer, the open account and
More menus, and the Mokly check in the Changes tab, so every product drawing
and the application draw those surfaces from the same rules. A Canvas sheet that only
the drawings need is imported by the drawing module that needs it, so Mokly
bundles it into that entry's own stylesheet after the Folio sheets, and the
application never loads it. [Mockup tooling](../protocol/cloud/mockup-tooling.md)
defines the rules.

### Add Or Change A Screen

See [Add or change a screen](./add-or-change-a-screen.md) for the authoring
steps, the entry shape and how a variant inherits from its screen.

### Add Or Change A Registered Component

1. Keep the typed input in `src/components/<name>.tsx`, built with
   `componentInput` and `componentMetadata`. Register it in
   `src/entries/app/<name>.mockup.tsx`: the default export is
   `defineComponent(<name>Input)`, and a named export is its `Component`
   wrapper, which screens render.
2. Declare a closed JSON Schema `propSchema`: `additionalProperties: false`
   on every object and no `default`. Props are plain JSON data. React content
   is a declared slot, and a saved variant supplies it in its `slots` map.
3. Give the component its own `props`, which its page renders first and
   without slot content. Keep only the keys that every saved variant sets,
   because a variant replaces top-level keys and cannot remove one.
4. Keep at most five saved variants, each with a required `slug`. Read the
   viewport from the render's `context`. A component inside a screen takes
   that screen's palette and control theme from the renderer.
5. Omit an optional prop that has no value when you render a wrapper. Mokly
   refuses an `undefined` prop value.

### Commands

| Command                     | Outcome                                                                     |
| --------------------------- | --------------------------------------------------------------------------- |
| `npm ci`                    | Install the single npm workspace lockfile                                   |
| `npm run mockups:build`     | Build the catalogue into `mokly-static/` with `build --strict --no-changes` |
| `npm run mockups:check`     | Validate with the same strict build into `.context/mockups-check`           |
| `npm run mockups:test`      | Check build determinism, policy and all Chromium smoke tests                |
| `npm run mockups:typecheck` | Typecheck the renderer, components, entries, scripts and tests              |
| `npm run mockups:serve`     | Run the workspace package's `mokly serve` and open its printed URL          |

The root forwards each command into the `@mokly-cloud/mockups` npm workspace,
whose [README](../../apps/mockups/README.md) explains the test harness. Build
and check pass `--strict`. Tests require the build output and fail with the
root Build command when it is absent; they first compare every path and byte
with an independent strict build, and a mismatch lists the sorted missing,
extra and changed paths.

The browser suites write every full-page capture under `.context/mockups-smoke`,
mirroring the output path, with the served journeys under `served/`. The disk
suite captures the views it opens only when `MKC_MOCKUP_CAPTURES=1`.
It opens every light view of the cloud part and the dark views that cannot
share the light view's check. [Mockup tooling](../protocol/cloud/mockup-tooling.md#output-and-check-ownership)
defines the scope of each check, and
[Mockup verification](../protocol/cloud/mockup-verification.md#disk-and-http-smoke)
gives the comparison rules. Mobile
journey captures come from the served fragment at 390px in both themes, so
they include content below Browse's iframe viewport; compose journey sheets
from those ordered captures. Stop an interactive Serve session before the
browser suites, and run the disk and served suites one after the other. The
served suite starts Serve over a base ref that does not exist, so Changes stay
unavailable and no base is prepared;
[Mockup baselines](../protocol/cloud/mockup-baselines.md) explains why. Mokly keeps
base sources and installs in its cache under the operating system's cache
directory, never in the repository, and deleting that cache is safe.

### Review Policy

- Screens show product copy and decisions, with notes in entry descriptions,
  related docs, or catalogue-only sections outside the artboard.
- Every screen has mobile and desktop views in light and dark. A screen draws
  its canonical representation and carries at most four variants, so five
  semantic states at most; viewport/theme combinations do not count as
  additional states. Flows reuse existing screens and are exempt from that
  limit.
- Folders group screens; they are not screens. A screen with sibling screens
  takes a folder named after it, and the entry tree mirrors the folders.
- Fixture data is allowed here. Keep it in mockup fixtures or explicit component
  variants; never carry fictional counts, customers, testimonials, or activity
  into the product app. Avoid invented claims about Mokly anywhere in the
  catalogue. The site screens' demo app, `acme/storefront`, and the people of
  the design file, Maya and Sam, are fiction and stay after go-live, as
  [Public site](../protocol/cloud/site.md#boundary) allows. Until go-live, the
  site screens may also depict features that the product does not have yet:
  comments, approvals, agent sessions and presence. Presence inside a depicted
  Mokly screen counts as such a feature, and so does each named agent, Claude
  and Codex. Each mockup drawing of such a feature carries the
  `status: "ahead"` mark of its site drawing. The go-live removal of a drawing
  whose feature did not ship changes these mockups first, because they are the
  visual source of truth, and then the site.
- The parity owners of the agents panel and the New branch dialog name the
  application files that write their words. New branch's + in the viewer's
  bars is an icon-only control, whose name the label comparison does not
  read.
- A fresh screen needs meaningful empty, loading, or error variants when its
  owning spec calls for them. Add new owning screen entries before adding them
  to a flow.
- Inspect copy at both widths, keyboard focus, contrast, overflow, all links,
  and light/dark output. Check the onboarding journey end to end and every
  settings pane from the viewer slots.

### Key Code

- `src/screens/design/site/` — the nine site screens: `home_screen.tsx`, `docs_screen.tsx`, `changelog_screen.tsx`, `pricing_screen.tsx`, `download_screen.tsx` and `policy_screens.tsx` (the four legal documents), each drawn as a part of a design file on the dot-grid canvas.
- `src/screens/design/site/styles/` — the site's style modules, which hold only side-effect imports of the sheets under `styles/site/`, in cascade order: `shared.ts`, the sheets that every site screen shares, from `base.css` to `footer.css`, and one module for each area, `home.ts`, `docs.ts`, `changelog.ts`, `pricing.ts`, `download.ts` and `legal.ts`, which holds `policy.css`.
- [src/screens/design/site/parts/](./src/screens/design/site/parts/) — the shared site mockup parts: `links.ts` (catalogue paths, application links and current-page marking), `metadata.ts` (the related documents that every site entry records), `brand.tsx` (mark and wordmark), `chrome.tsx` (`SiteLayout`: the skip link, the tool bar with the file title and the people in the file, the open menu and the footer), `menu.tsx` (the mobile menu control and the open menu), `footer.tsx` (the footer frame with the scheme control of `scheme-control.tsx` and the status bar), `actions.tsx` (the action pair), `icons.tsx` (`SiteIcon`, the Canvas icon set, drawn from `icon-drawings.tsx` and `icon-drawings-pages.tsx`), `labels.tsx` (kickers, chips and section boxes), `frame-label.tsx` (a frame's label and size), `selection.tsx` (the selection box, the size tag and the spacing redline), `panel.tsx` (the floating panel), `page-frame.tsx` (a document page as a selected frame), `people.tsx` (the depicted people, their presence and their cursors), `trail.tsx` (the location trail), `legal-documents.tsx` (the approved legal text) and `version.ts` (the depicted package version).
- The documentation parts in the same folder: `docs_data.ts` (the documentation architecture), `docs-pages.ts` (the model of a drawn guide), `docs-install.tsx` and `docs-first-screen.tsx` with `docs-first-screen-code.ts` (the two guides drawn word for word), `docs_navigation.tsx` (the Layers panel with search and the version), `docs-inspect.tsx` (the Inspect panel), `docs-page.tsx` (the guide as a page frame), `docs-sheet.tsx` (the mobile sub-bar and the tree sheet), `docs-sample.tsx` (the HTML sample fence) with `docs-sample-frames.tsx` (its Mobile and Desktop frames) and `code_panel.tsx` (the code panel, dark in both schemes: a file tab's name ends in an ellipsis where the tab bar cannot hold it, and the tab's text keeps the whole name).
- The changelog and pricing parts in the same folder: `releases.ts` with `release.ts`, `native-releases.ts`, `catalogue-releases.ts` and `early-releases.ts` (the depicted releases), `changelog-facts.ts` (the anchors, dates and counts derived from them), the `changelog-*.tsx` parts (Version history, the timeline, the filter, the release frames with their notes and upgrade notes, and Earlier releases), `pricing-data.ts` and `pricing-questions-data.ts` (the plan facts and the resolved questions), and the `pricing-*.tsx` parts (the plan frames, the comparison and the questions). A release whose heading has no link shows no Read release details and no compare range, as on the site. `download-installers.tsx` draws the Mac and Linux boxes of the download screen, with one frame for each installer of the latest desktop release. `system-marks.tsx` holds the one-colour Apple and Tux marks of their tags, from Simple Icons (CC0).
- `src/screens/design/site/home/` — the home's parts: the hero, the spread of the fictional `acme/storefront` app with the artboards and components of `home/acme/`, the workspace with the Specs panel, the Browse, Review and Edit frames with their depicted viewer, comment thread and agent, and the open foundation with its steps.
- `src/render.tsx` — the Mokly renderer. Mokly calls it around each screen render and each component page render, never around a registered component inside a screen, and it returns one `MockupDocument` wrapper.
- `src/document.tsx` — `MockupDocument`, the one wrapper node of every document: `lang`, `data-color-scheme`, `data-viewport` and the palette scope class, whose scheme and palette the styles read instead of `html`; Firna's `domBackendCss` and the token custom properties, with the Canvas scope's roles and fonts in a Canvas document, as `style` elements, which Mokly moves into the head before the configured stylesheets; the static control theme; and on a component page the paper preview host, a `main` with the entry's own title as its heading.
- `src/document-palette.ts` — `documentPalette`, the palette from the entry's kind and path, because Mokly passes the renderer no tags: paper on a component page, Canvas under `app/viewer/` and `marketing-site/`, Folio elsewhere under `app/` and under `email/`, and the base palette elsewhere.
- `src/render-context.tsx` — `useMockupRenderContext`, the document that a render draws: its scheme, its viewport and the entry's effective path, which the renderer's wrapper provides.
- `src/resource-root.tsx` — `useRepositoryFile`, which addresses a repository file, delivered at `static/{repository path}`, from the current document, by the depth of its entry path.
- `src/entries/{content,forms,illustrations,layout,settings,status}/*.mockup.tsx` and `src/components/` — the registered components, in the groups at the top of the Components section: each entry's default export is the `defineComponent` definition of the typed input in `src/components/<name>.tsx`, which `componentInput` and `componentMetadata` in `src/components/metadata.ts` build, and each entry exports the wrapper that screens render. The generated catalogue's Components view lists each component's props, slots and saved variants. `src/components/button.tsx` declares the registered Button's one slot, `content`: the parts that it draws inside itself in place of its label, which the label names. `src/components/button-parts.tsx` holds the registered Button's lead label and the holder that gives an icon-only Button its tooltip, which a catalogue link around the control takes over through `HeldTooltip`.
- `src/components/panel.tsx`, `src/components/settings-dialog.tsx`, `src/components/settings-layer.tsx` and `src/components/write-failure.tsx` — the registered frames `layout/panel`, `settings/settings-dialog` and `settings/settings-layer`, the static overlay exception, and the `status/write-failure` fragment, the one drawing of a refused write.
- `src/components/multi-select.tsx` — `forms/multi-select`, Firna's `ComboboxMultiSelect`, a labelled field that holds each chosen value as a chip with a search input for the rest. The personal key form draws its Project access with it.
- `src/components/selector.tsx` — `forms/selector`, the closed `DropdownSelector` the account steps draw at the input's viewport density, its choices flat or in titled sections, and its waiting form while its choices load; `src/components/options-list.tsx` is `forms/options-list`, the surface it opens, which the repository step's open drawing anchors beneath the field in the package's surface chrome. The list can hold the text typed in its search, an active row apart from the chosen one, a line in its header region announced as an alert, and its waiting form, one placeholder row under the search inside a waiting region of its own while a read of its rows runs, as the New branch dialog's Start from list draws them. Its search is the combobox of the list: from the one active value that draws the ring, it names the list's stable id, which comes from the list's label, and the active row's id, so assistive technology hears the row that the ring shows. `options-list-parts.tsx` holds its rows, its search, its surface, its waiting row and its header line.
- `src/components/skeleton.tsx` — `status/skeleton`, whose saved variants draw the placeholder forms inside their waiting region: a project's heading and facts, the fields, the controls, the list and table rows, and the state card.
- `src/components/responsive-menu.tsx` — `layout/responsive-menu`, a row's three-dot menu, or a history behind its clock, such as the agents panel's session history: the package's `PopoverSurface`, `DropdownList` and `useDropdownSurfaceStyles` on a pointer viewport and the registered panel sheet, `MenuSheet`, on a touch one, because the live `ResponsiveMenu` portals from an effect and renders nothing in static markup, with `RowMenuContent` as the menu data that the trigger and the sheet share.
- `src/components/error-details.tsx` — `ErrorDetails`, one closed disclosure for a state's optional diagnostics and request reference; the application carries the same component.
- `src/components/catalogue-links.tsx` — `CatalogueLinks`, the navigation of catalogue-only links below an artboard, styled by `.catalogue-links` in `styles/base.css`.
- `src/components/layer-beneath.tsx` — `LayerBeneath`, the one drawing of a layer beneath an open layer: the desktop settings page backdrop, the settings frame beneath a confirmation modal or a mobile row menu's sheet, and the viewer beneath an open panel. It always sets `inert` and `aria-hidden` together. With a class name it is the drawn backdrop, and without one it draws no box, so a registered frame keeps its place in the parent's layout.
- `src/components/review-illustration.tsx` — `illustrations/review-illustration`, whose `detail` prop selects the scene or an inline motif; its helpers live under `src/components/illustrations/`.
- `src/components/window-controls.tsx` and `src/screens/product/mac-window.tsx` — `illustrations/window-controls`, the native macOS window buttons as illustration material, and the parts a Mac app drawing composes: `macWindowClass` on its screen root, `MacWindowControls` over the start of the window and `MacWindowLinks` below the screen. `styles/illustrations/window-controls.css`, which only the illustration's module imports, draws the buttons and the drawn window's inset.
- `src/screens/product/shell.tsx` — `ViewerStage`, the cloud stage with its fallback cards and the blank stage behind the settings dialog.
- `src/screens/product/viewer/stage.tsx`, `stage-card.tsx` and `stage-access.tsx` — the stage's cards: `stageBody` and the cards for failures; `StageCard`, the one card the cloud fallback owns; `StageWait`, the stage's waiting card, which every stage read draws with the read named in its title; and the three answers of a publication's own host for private access, whose refusal card also draws the session host's refusal of an agent branch's live screens. `bar.tsx` is the fallback top bar, in the Canvas composition of the ready bar around the cloud's own mark, which draws its controls' waiting forms while the route reads the project, and `wait-screens.tsx` holds the viewer's waits that are screens of their own: the project read, the read of a publication's address, whose pill waits with a placeholder for its reference, the workspace read that decides the Team card and a publication that CI still uploads. While the route reads the project, `chrome.tsx` draws the whole frame as one waiting region: its heading holds the read's name for screen readers, so the stage's waiting card draws its title as a bar. Every viewer drawing renders that chrome, so its module imports the Canvas sheet of the bar. The dot-grid stage comes through `viewer.css`.
- `src/screens/product/page-parts.tsx` — `Section`, `StateMessage`, `Pending`, `Facts`, `Action`, `BackLink` and the link parts every product screen composes; the application carries the same parts. `Pending` is the waiting region of a read: it draws the layout that the read waits for, sets `aria-busy` and names the operation once, in a text place its layout gives it or for screen readers only. For a part that takes the operation's name as its own text, such as the Agent tab's state part, which takes its title as a string, `labelMode="part-text"` hands the caller the name to pass, and the region draws no name of its own. `passThrough` draws the region with no box of its own, so a part that another package lays out, such as the Agent tab's state part in the tab's body, keeps its layout, while the region still sets `aria-busy`. `Action`, which `src/screens/product/action.tsx` holds, takes `busy`, the operation its running write names: the registered button's busy spinner and working word, with a screen-reader status and nothing inserted. It also takes `lead`, the muted text that the registered button draws before its label, such as the workspace before the project, and `iconOnly`, which draws the icon alone; a linked icon-only control gets its tooltip from a holder around its link. `content` passes the parts that the registered button draws inside itself to its `content` slot. `AddressPreview`, the address under a slug field, holds a bar or a read's name in place of the address while that read runs.
- `src/screens/product/checkout-upgrade.tsx` — `CheckoutUpgrade`, the one Upgrade that every plan line draws for an owner, as the application's `components/checkout-upgrade.tsx` does: the setup forms, the Project pane's visibility question, the Workspace pane, the viewer's Team card and build card, and the Agent tab's Team card. Each caller gives the control's instance, tone and size, where its page runs, and the Checkout landing over that page, which Upgrade leads to. It draws its write, Opening… with the busy spinner, its refusal while Mokly is busy, with Try again, the notice that billing opens soon where the deployment has no billing, above Upgrade disabled, and the external glyph in the desktop app's window.
- `src/screens/product/placeholders.tsx` and `placeholder-rows.tsx` — the placeholder forms of the [Wait](../protocol/cloud/folio-chrome.md#compositions) composition, each in its part's own frame: `TextBar` for a text the answer supplies, `ControlPlaceholder`, `GlyphPlaceholder`, the State composition's glyph tile, which `StatePlaceholder` and the Agent tab's state part hold, `StatePlaceholder`, `factPlaceholder`, the member, note and content-list rows, and `DropdownRowPlaceholder`, one row of Firna's dropdown list in the item's frame, which `controls.css` states; `WaitRegion` is the region that `Pending` draws; its pass-through form, `passThrough`, draws no box of its own (`display: contents`) and keeps `aria-busy`, so the Agent tab's state part lays out in the tab's body as it does at rest. The registered input, selector and switch draw their own waiting forms, and a waiting input's label can keep its known words beside a bar for a name the answer supplies (`labelWaits`); the content list and table draw a row's waiting form from its `waiting` flag; a waiting list row keeps a title or detail its caller already knows as text and draws an empty one as a bar. `StatePlaceholder` takes the size its surface gives a State card's action, `WaitingDot` is a status dot whose tone the answer supplies, and the pill's `WaitingMark` in `viewer/pill.tsx` is a state mark's placeholder at the mark's own size. No drawing and no application screen draws a generic block of bars, and the stylesheets hold none. A wait's name keeps the `fo-pending-label` class, which the parity checks and the document policies read.
- `src/screens/product/navigation.tsx` — `Brand`, `SiteBrand`, `Account` and `SectionHeading`, the wordmark and identity controls of the product chrome, and `AccountPlaceholder`, the identity's placeholder while the session read runs. A section heading that only a non-empty list shows takes `{ bar }` while that list is read, and `Section` passes it through.
- `src/screens/product/settings/surface.tsx` — `SettingsSurface`, which renders a pane in the registered dialog on desktop and the registered layer on mobile. Its rail draws each pane whose address the surface does not know yet disabled, with no link, and leaves out each pane that the scope does not give, such as the Project panes over a page with no project, or Billing for a member or reviewer. A pane drawn over the page that opened it takes that page beneath the dialog in place of the blank stage, and its Close returns to that page. On mobile, the layer's bar goes back from a pane to the settings index, labelled Settings, or, for a pane opened over a page or a Checkout landing over the page that its Checkout left from, to that page, labelled with a setup form's title, a viewer page's project name or a settings pane's title.
- `src/screens/product/host.ts` — whether a screen is drawn in the browser or in the desktop app's window, and the glyph each GitHub and Stripe action carries there. `account/desktop-entry.tsx` draws the window's entry screen, whose action opens the approval page for the desktop app in the browser.
- `src/screens/product/account/oauth-authorize-screen.tsx` and `oauth-authorize-parts.tsx` — the approval page, `/oauth/authorize`, for the two known clients, the Mokly CLI and the Mokly app: the browser's account, what the client asks for as one access line per area, Allow, Use another account and a quiet Cancel, with its invalid, write and session-wait drawings and the desktop app's done page. After Allow or Cancel, the CLI's loopback listener answers with a page of its own, which the catalogue does not draw. `oauth-code-screen.tsx` is the code page, `/oauth/code`, which holds the one-use code for a CLI on another computer, with Copy code.
- `src/screens/product/account/account-shell.tsx` — `AccountShell`, the one account panel with its header identity and legal footer. Its `wait` makes the heading, the body and the line below one waiting region, which names the read in the line under the title, in the body or for screen readers only; a heading the answer decides draws a bar and holds the read's name for screen readers, so it stays the screen's one heading. `setup-progress.tsx` holds its progress strip, which claims only the steps a reader has done, `entry-layout.tsx` the shared sign-in and sign-up field stack, and `preview-password.tsx` the password section that sign in adds under the email form where the configuration answer names a shared account.
- `src/screens/product/account/repository-field.tsx` — `RepositoryField`, the repository step's select, flat for one GitHub account and grouped by account for several, with its manage line, its open list and its waiting form; `config-path-field.tsx` is `ConfigPathField`, the step's Config path select, which holds the read's name while the chosen repository's configurations are read, then lists every path found and Custom path, and holds the first path found, or Custom path with its field beneath when none was found; `choose-repository-form.tsx` is the step's form, which its loaded drawings, its wait and its write all draw, and `cli-link.tsx` is the line to the CLI form that the install and repository steps draw, as text with no link while the workspace is read. `visibility-choice.tsx` is `VisibilityChoice`, the Visibility field that the step and the CLI form draw above Create project. It takes the form that draws it, and it draws the registered segmented control at the plan's default with the line that says who can open the publications, and, for Private on the free plan, the plan consequence with an owner's `CheckoutUpgrade`, which leads to the Checkout landing over that form, or in the desktop app's window to the step in the window once the plan reads Team, or the line that asks an owner. The form and where it runs come as one `SetupSurface`, so only the repository step can draw the choice in the window. `choose-repository-private.tsx` and `cli-form-private.tsx` draw each form with Private chosen, from the page that `choose-repository-screen.tsx` and `cli-form-screen.tsx` export. `AccountShell`'s `beneath` draws a form beneath the settings dialog of that landing, with no landmark or heading of its own, and `src/screens/product/settings/billing-step.tsx` draws the landing, the Billing pane confirming the plan, over either form, with the page beneath, Close, the mobile bar's way back and the rail without the Project panes all taken from the one form it names.
- `src/screens/product/setup-destinations.ts` — where each setup control leads: the setup step, the CLI form, the finished project, with one drawing for each pair of the new project's builds and visibility, and the Checkout landing that each setup form's Upgrade leads to in a browser tab, with the form that its Close and its mobile way back return to, that way back named by the form's title, or, in the desktop app's window, the repository step in the window once the plan reads Team, each chosen from the workspace's installation, the new project's builds and visibility, or the setup form and where it runs, which every caller names.
- `src/screens/product/viewer/billing-destinations.ts` — where a viewer page's Upgrade leads: the Checkout landing over the page that its plan line is on, a branch's or a pull request's Team card, a refused build's card or the Agent tab's Team card, with that page as the one that its Close and its mobile way back return to, that way back named by the project's name. The Team card of `unpublished-stage.tsx` takes its page from its caller, and the refused build's card is drawn only on the build's own page. `src/screens/product/settings/billing-viewer.tsx` draws that landing, the Billing pane confirming the plan, over the blank stage, with Close and the way back taken from the one page it names.
- `src/screens/product/settings/billing-destinations.ts` — where a settings pane's Upgrade leads: the Checkout landing of the Project pane's visibility question or of the Workspace pane's plan line, whose mobile way back returns to that pane as the owner finds it again, named by the pane's title. `billing-panes.tsx` draws that landing, the Billing pane confirming the plan in the dialog over the blank stage, whose Close returns to the viewer, as the confirming Billing pane's variants.
- `src/screens/product/settings/github-pane.tsx`, `github-accounts.tsx` and `github-remove.tsx` — the GitHub accounts pane: its account rows with their row menu and the section's Add GitHub account, which the pane, its wait and that control's write all draw, the reader's role and the remove modal.
- `src/screens/product/settings/key-list.tsx` and `key-modals.tsx` — the parts the two API key panes share: a key's row with its access lines and row menu, the list with its waiting form, its empty and failed states, and the create, reveal and revoke modals. The create modal asks one choice for each area, from no access to reading and writing it, within the scopes that kind of key may hold. `project-keys-*.tsx` draw the Project API keys pane, which replaced the publishing tokens pane, with a member's reading of it that draws no control, also on a project with no key, `personal-keys-*.tsx` the Personal API keys pane, and `signed-in-apps-*.tsx` the Signed-in apps pane, each sign-in the reader allowed with its row menu and its revoke confirmation. In the desktop app's window, the app's own sign-in says This app, and its revoke confirmation warns that the reader signs out of this app.
- `src/screens/product/settings/members-rows.tsx` — the members pane's one list: everyone in the workspace, then each pending invitation, each row with its role and its three-dot menu, and the list's placeholder row; `members-pane.tsx` draws the pane, its open row menu and the pane asked for by its address while the settings scope loads, `members-forms.tsx` the invite and role modals with their writes, and `members-remove.tsx` and `members-revoke.tsx` the two confirmations. The Account, Workspace, Project and Delete project panes read nothing of their own, so each draws that scope wait from its own layout: `account-pane.tsx`, `workspace-form.tsx` with `workspace-pane.tsx` and `workspace-projects.tsx`, `project-form.tsx` with `project-pane.tsx`, and `danger-pane.tsx`, with each text the scope supplies as a bar and each control in its waiting form. `account-pane.tsx`, with its GitHub section in `account-github.tsx`, also draws the Account pane while the session loads, with the session's texts in their placeholder forms, and `billing-waits.tsx` the Billing pane asked for by its address while the session and the scope load, and its durable route on a wide surface until it hands over to the dialog, with the Project panes disabled in the rail. `row-placeholders.tsx` holds a settings row's three-dot trigger and status badge in placeholder form, and the trigger's empty place on a row that offers no action. Each pane draws its read's wait from its own layout, inside `Pending`, and each write holds its control busy through `Action`; `billing-writes.tsx` draws the Billing pane's three writes.
- `src/screens/product/viewer/published-viewer.tsx` — `PublishedViewer`, a ready publication as a static depiction of `@mokly/ui` parts: the embedded layout with the cloud controls of `published-slots.tsx` in its top-bar slots, the package's search field, which shows the package's `⌘K` hint before its tag picker, the catalogue navigation of `published-navigation.ts`, which floats over the canvas with its sheet closed, the workspace of `published-workspace.tsx`, and the compact layout's dock, which the layout draws, as the app's layout does. A branch's drawing opens the right panel on Browse, as a full page load does, and its dock names Browse. A pull request's drawing opens the right panel on Changes and passes `ChangesCheck` of `check-panel.tsx`, the cloud's Mokly check card, as the tab's `changesStart`, as the app fills the package's slot. `published-bar.ts` serves the published and the fallback drawings: it says which compositions a slot draws and gives the compact name of a reference, and it gives each published slot its classes. A phone draws the compact bar, and a desktop drawing draws both bars for the switch in `viewer-bar.css` to show one. Both bars draw their pill in the centre slot. A phone leaves the start slot empty, so the package starts its pill right after the mark; a desktop drawing's start slot keeps the full bar's hidden switcher, so its compact pill stays in the middle. `published-workspace.tsx` draws the workspace on the package's canvas: the current screen's section, the zoom pill and the right panel of `published-panel.tsx`, with Browse, Inspect, Changes and, for a reader who has it, the Agent tab, which shows the Browse tab of `published-browse.tsx` on a branch and Changes on a pull request, and on a phone the compact layout's entry bar and one frame. The Agent tab is the one host tab of the right panel, by its id `agent`: `published-panel.tsx` lists it last in the package's tab strip and draws its body in the package's host tab body, whose `hostTab` slot holds the agents panel, the tab keeps the panel's width, and `PublishedViewer` gives the dock the tab's glyph and label while that tab shows, as the app gives the viewer the Agent tab in its list of host tabs. `published-frames.ts` gives the screen's frames from its view records, as the viewer lays them out: Desktop beside Mobile and Light above Dark, or a phone's one frame of the document's scheme, with the status of the shown frames and the frame picker's list. `published-canvas.ts` gives the view that the canvas keeps, which the package's Fit gives on the stage of a document of Mokly's frame size, because a static document cannot measure its stage. `published-frame.tsx` draws each frame, which holds the sample screen of `sample-screen.tsx`, painted in the Canvas palette of the frame's scheme from the shared tokens. The workspace's `overlay` draws a cover over the preview pane, such as the note over an agent branch's dimmed start screens.
- `src/screens/product/viewer/agent-page.tsx` and the other `agent-*.tsx` modules — the agents panel. For a reader who can start a branch, every ready viewer drawing joins New branch's + of `new-branch-trigger.tsx` to the right of the pill in both bar compositions and lists the Agent tab last in the right panel's strip; the `access` of `PublishedViewer` leaves out the + for a reviewer and on a private project on Free, and the + and the tab for a member with no connected GitHub account. The cloud's own bar joins the + to its pill too, where the + opens the dialog's drawing, and the same `access` of `StandalonePage`, `PullRequestPage` and `BuildPage` leaves it out. `AgentPage` opens the ready viewer's right panel on the Agent tab, over the stage that its one `stage` value names, the live screens, the start, or a publication whose screens hold the session's edit or not, so no drawing names one publication and shows another: `AgentPanel` of `agent-panel.tsx` draws the tab's content in the right panel of `published-panel.tsx`, over the canvas on desktop and in the panel's `FloatingPanel` sheet on a phone, whose closed sheet leaves the dock naming the tab. The tab draws the `@mokly/ui` Agent tab parts with the panel's words and glyphs, and each registered control in a slot of a part: `AgentPanel` puts the package's tab column in the host slot, and `agent-under.tsx` types what stands under the log by its kind, the reader's composer, a notice in its place, the limit refusal around it, the line that names another member's session or nothing, from which `expandsSheet` decides that a phone's sheet opens at its expanded height only for a notice or a refusal. On an agent branch, `agent-tabs.tsx` draws the tab row for one reader, `TabReader`, whether the reader can start, the sessions that the reader hid and the drawing of that reader's open history, which every reader names, with the session history of `agent-history.tsx`, whose clock leads to that drawing and whose open list marks the reader's hidden sessions, and the branch line, whose start branch name wraps rather than shortens and whose Open pull request shows its working word while its request runs, the pill names the branch and no state, and `agent-stage.tsx` adds the note over the start branch's dimmed screens while the sandbox starts, and nothing to the stage's tag row. `agent-log.tsx` and `agent-turns.tsx` draw the log, `agent-subagent.tsx` a turn whose work started a subagent, with the subagent's read-only thread under the step that started it, `agent-files.tsx` a finished turn's foot with a chip for each changed file and the diff that the pressed chip opens under the turn, with its lines, its read's wait, a line in their place or a failed read, `agent-composer.tsx` the composer's shared frame and controls, with the attach clip and its popover, which says Coming soon, and the model menu, whose open menu `agent-model-menu.tsx` draws with the models and then the efforts, `agent-session-composer.tsx` the reader's own composer with Stop and Send, which a refusal that the same send can pass names Try again, and which waits disabled beside a blank field in the drawings that `sendFollowsText` marks: the draft on the default branch, the start and a diff's read, because the mockup check refuses a disabled action on every other drawing at rest, `agent-notices.tsx` the credit line, the line of a turn that skipped a refused login, with Replace on the starter's own login only, the line that names a session's starter, and the refusal at the workspace's limit around the composer, in the package's refusal frame, through the write-failure fragment, `agent-stop-notices.tsx` the notices that stop the next message, `agent-pull-request.tsx` the branch line after the route refuses Open pull request, with the cause above it and Details beneath it through the write-failure fragment, or with the cause alone that links Sign in with GitHub on a refused sign-in, `agent-branch-panel.tsx` the same fragment around the tab row after a refused hide, and `agent-new-branch.tsx` the New branch dialog, whose top row and Start from list `agent-new-branch-top.tsx` draws, with their waiting forms and the list's failed read, and whose field and foot `agent-new-branch-message.tsx` draws, with Create waiting disabled, busy while its write runs, and inside the limit refusal of `agent-notices.tsx`, which the dialog shares with the Agent tab, with the spent notice in place of its field and its foot on a spent pool, and the sign-in notice there while Mokly cannot use the reader's GitHub token; `agent-diff-screens.tsx` draws the diff's answers beside its open lines, `agent-subagent-screens.tsx` the subagent's thread folded, open, with no description and while it runs, `agent-read-screens.tsx` the tab's read of the branch, its state part in its placeholder form inside the waiting region, and its failed read, and `agent-row-screens.tsx` a refused hide and the row of a reader who hid every tab, with that reader's open history; `agent-branch-panel.tsx` holds the tab of an agent branch, the `agent-*-panels.tsx` modules compose each state of the panel, and the `agent-*-screens.tsx` modules draw each screen. The flow `src/entries/app/flows/agent.mockup.tsx` steps from the ready viewer through the New branch dialog, the start and a working turn to a finished turn.
- `src/screens/product/agent-icons.tsx` — the agents panel's glyphs, which stay out of `icons.tsx`, whose map the application carries name for name, until the panel ships. The registered Button draws `send`, `stop` and `attach` from it.
- `src/screens/product/viewer/local-viewer.tsx`, `local-bar.tsx` and `local-pill.tsx` — local mode of the Mac app, drawn ahead of the application: `LocalViewer`, the ready viewer with local mode's content in the package's top-bar slots, which `PublishedViewer` takes through its `bar` prop; `LocalViewerPage` and `LocalStagePage`, a checkout's live screens and a checkout whose screens are not live in the Mac app's window; `LocalLinks`, the links below each local drawing; the bar's repository control and Sign in; and `CheckoutPill`, the pill with the checkout's branch and its Local mark, Starting or Stopped.
- `src/screens/product/viewer/local-switcher-screens.tsx`, `local-switcher-cloud.tsx`, `local-repository-screens.tsx`, `local-more-screens.tsx`, `local-first-run-screens.tsx`, `local-first-run-folder-screens.tsx` and `local-host-screens.tsx` — the switcher's Local group, with the matched project's branches or what stands in their place, which `local-switcher-cloud.tsx` draws: Sign in, the offline line, Create project and the cloud switcher's failure, the Repositories panel, local mode's open More, whose repository row takes the place of the cloud's project row through the `rows` of `MorePopover` and `MoreSheetRows`, the first run, which picks a configuration in the Config path select of the create-project step and adds Add repository to `ProjectsPage` of `projects-screen.tsx` while signed in, the folders that do not add, which `local-first-run-folder-screens.tsx` draws in the account panel of an add, and the host's start, failure and CLI states. The first run's entries share the folder `src/entries/app/viewer/local/first-run/`: `index.mockup.tsx` draws the first run and the steps of an add, and `folder.mockup.tsx` a folder in no Git repository, a folder that the app could not read, and a refused add. `ViewerPanelScreen` of `screen.tsx` takes the local viewer as `beneath` and draws the Mac window with `macApp`, and `panel-keys.tsx` holds the keys that a panel names below its rows.
- `src/screens/product/viewer/local-agent-panel.tsx`, `local-agent-screens.tsx`, `local-start-picker.tsx`, `local-start-screens.tsx` and `local-start-cloud-screens.tsx` — the local Agent tab: its session tabs, the line of the Claude login and the panel; a running turn, and `claude` signed out or missing; the start place picker under a draft's composer, with Cloud disabled by its access and one line for each reason, which `localCopy.start.cloudOff` holds; and a new worktree's setup and its failure.
- `src/screens/product/local-icons.tsx` and `src/fixtures/local-mode.ts` — local mode's glyphs, which stay out of `icons.tsx` until local mode ships, and its repositories, checkouts, new worktree, versions and words.
- `src/screens/product/settings/agents-pane.tsx` with `agents-rows.tsx`, `agents-screens.tsx`, `agents-connect.tsx`, `agents-connect-screens.tsx` and `agents-remove.tsx` — the two Agents panes, a member's own login for Claude in the You section and the workspace's in the Workspace section, which a member or a reviewer reads with no actions, the row of a login that the provider refused, with Stopped working beside the agent and Replace before its menu, or under its kind on a phone, which a member or a reviewer reads with the badge alone, the Connect modal over each, with the kinds of login that the pane offers, and over the member's pane Connect's write, busy and refused, the question that Remove asks over each pane's login, with its write, and each pane on a deployment without the key that seals logins, which says that logins open soon. `billing-pool.tsx` draws the agent pool that the plans of `billing-plans.tsx` and their wait hold under the plan, with the line under the overage limit when the period accepts no overage, `billing-overage.tsx` the pane of a Team workspace on overage and at its limit, `billing-on-hold.tsx` the pane of a Team workspace whose overage is on hold, with the line under the limit that says why, and `billing-limit.tsx` the pane while Save limit's write runs and after Mokly refused it.
- `src/fixtures/agent-session.ts`, `agent-subagent.ts`, `agent-image-turn.ts`, `agent-footer-turn.ts`, `agent-markdown-turn.ts`, `agent-files.ts`, `agent-copy.ts`, `agent-logins.ts` and `agent-usage.ts` — the agent branch, which the switcher lists, its sessions and their turns, the Start from list and the branches that run turns at the workspace's limit; the first turn as it runs with a subagent, a later turn whose two files are binary, a later turn whose footer's diff has two hunks and whose script's change has no lines, and a question that Claude answers in Markdown with no tool call; the files that the turns changed, with their diffs; the words of the panel and of the New branch dialog; the kinds of login each Agents pane offers, with the words of the panes and their writes and the token that the Connect write's drawings keep; and the pool amounts, which the Billing pane, the credit notices and the pricing page read from one object.
- `src/screens/product/viewer/standalone-page.tsx`, `pull-request-page.tsx` and `slots.tsx` — `StandalonePage` and `PullRequestPage`, the two viewer entries whose chrome names the branch or pull request and whose stage holds its publication or one card, and the trigger slots both fill. `BranchSlot` and `PullRequestSlot` draw the publication pill of `reference-trigger.tsx` once for each composition of the drawing's bar, with New branch's + joined to it where the reader can start a branch. The version screen draws `BranchSlot` too. While nothing names the reference, `BranchSlot` draws one waiting pill of `pill.tsx`, which holds no control, with one placeholder in the reference's own frame, which both compositions share, and the + in its waiting form, and `StandalonePage` names the project alone in its heading. While the project read runs, `SlotPlaceholder` draws the reference placeholder with a text bar in the SHA's place. It also draws the waiting +.
- `src/screens/product/viewer/reference-trigger.tsx` — `ReferenceTrigger`, the publication pill of one bar composition, which the fallback slots and the published slots share: the quiet registered Button through `Action`, which fills the pill's frame and draws the pill's parts as its `content`, so the whole pill is one control. The full pill draws the glyph, the whole reference, the short SHA of the commit that the stage shows and the chevron, and the compact pill the glyph, the compact name and the chevron, each reference on one line that truncates. Neither names a state. The whole reference and the short SHA are the Button's name and the frame's tooltip. Each composition keeps its own instance key.
- `src/screens/product/viewer/project-trigger.tsx` and `bar-actions.tsx` — the bar's controls that the fallback bar and the published slots share, each taking the catalogue entry it opens, which a published slot leaves out. `ProjectTrigger` is the full bar's workspace and project switcher: the quiet registered Button through `Action`, labelled with the project, with the workspace as its muted `lead` and the switcher's chevron, and the whole `workspace / project` as the Button's accessible name and its wrapper's tooltip. `HistoryTrigger`, `ShareTrigger` and `MoreTrigger` are History with the `history` icon, Share in the tone that the caller chooses, and More with its chevron. A full bar draws History twice, labelled and as its clock alone, each with its own instance key, for the label rule in `viewer-bar.css` to show one.
- `src/screens/product/viewer/account-trigger.tsx`, `account-menu.tsx` and `account-menu-screen.tsx` — `AccountTrigger`, the full bar's avatar that opens the account menu, with `AccountLabel`, what the bar calls the reader; `AccountMenu` and `MorePopover`, the open menus, whose account rows hold who is signed in, Theme, Settings, Docs, Changelog and Sign out, as popovers on a pointer viewport and in the registered panel's bottom sheet on a phone; and the screen that opens them over the ready viewer. `menu-rows.tsx` draws each menu's rows as the application does, one menu for each group of rows: Docs and Changelog link the site's pages, every other row leads to the drawing of what it opens, and a row whose outcome no drawing shows keeps its look and the mark of a popover's opening row, leads nowhere, draws no role and takes the default cursor, not a control's pointer. `settings-screen.tsx` draws the settings dialog that the menu's Settings opens over the viewer, in Canvas.
- `src/screens/product/viewer/pill.tsx`, `panel-rows.tsx`, `share-link.tsx` and `glyphs.tsx` — `Pill` is the publication pill's frame, with its glyph, `PillReference` for the reference in its face, `PillState` for the short SHA and the chevron, and `pillName` gives the pill's name and tooltip. The other modules provide the Canvas `PanelList` for the switcher, whose `rows.tsx` lists each reference with its short SHA and each agent branch with no detail line, History, Share and the projects panel, `ShareLink` for Share's link with Copy link, and the glyphs that the product icon set has no name for. In `PanelList`, the row the reader is on takes the neutral fill. The row that a search's keys are on draws the row focus outline. The application carries the same list for History, Share, the projects panel and the switcher's waiting rows. It draws the switcher's loaded rows as the options of a listbox, from the same row parts. The drawn switcher keeps the list and link roles of the package's list, because [a drawing's screen source](../protocol/cloud/shared-control-registrations.md#registered-wrapper-contract) gives no plain element an interactive role.
- `src/screens/product/viewer/palette-frame.tsx`, `palette-screen.tsx`, `palette-groups.tsx` and `palette-rows.tsx`, with `src/fixtures/command-palette.ts` — the command palette of `app/viewer/menus/command-palette`, which `packages/app/src/viewer/panels/command-palette.tsx` renders in the app. `PaletteScreen` draws the panel frame near the top of the window over the inert viewer, with one search field, the tabs All, Branches, History, Screens and Actions, each a link to its own drawing, the scrolling results and the key strip of `screen.tsx`. `PaletteTabScreen` draws each tab in its situations. `palette-groups.tsx` draws a group's label over its rows and the switcher's branch groups. `palette-rows.tsx` gives the screen and action rows. `styles/product/viewer-command-palette.css`, which `styles/product/viewer.css` imports for the drawings and the app alike, gives the frame its width, its fixed height and its tabs.
- `src/screens/product/viewer/unpublished-stage.tsx` — the Team card of a branch or a pull request with nothing published, and its reader form.
- `src/screens/product/viewer/view-sandbox-stage.tsx` and `view-sandbox-screens.tsx` — the stage of a reference with no ready publication: a project reader's view sandbox while it starts, with its setup steps from `@mokly/ui`'s `AgentStartSteps`, its refused and failed starts, and the one line where no view sandbox can run; and the drawings of a branch's and a pull request's view sandbox, over their live screens. `src/fixtures/view-sandbox.ts` holds their words and references.
- `src/screens/product/viewer/presence-screen.tsx` and `presence-menu-screen.tsx` — the presence drawings beside the standalone viewer: two people, many people, following and a reconnect, and a person's open menu with the list of people and the menu that a row of the list opens in the list's place. `presence-destinations.ts` holds their paths and where each person's row, Go to and Follow lead: a drawing of the same person, or nowhere when no drawing shows that person's outcome. `presence-stack.tsx` draws the people in the bar's end slot, which `published-slots.tsx` places before History and before More: each avatar laid over the registered Button that is its control, the overflow and the compact control, each of which says that it opens a menu, and the retry glyph of a reconnect. A menu drawing draws the control under which its menu stands open. `presence-follow.tsx` draws whom the reader follows, beside the pill on the full bar and in place of the people on the compact bar, `presence-menu.tsx` the person's menu with Go to and Follow and the list of people, from the popover of `account-menu.tsx` and the rows of `menu-rows.tsx`, and `presence-person.tsx` a person's avatar and their place as the reader sees it. `src/fixtures/presence.ts` holds the people, and `styles/product/viewer-canvas-presence.css`, which `viewer.css` imports, their look, which the application shares. `styles/product/viewer-canvas-presence-menu.css`, which only the menu drawings import, stands each open menu under its open control.
- `src/screens/product/viewer/build-screen.tsx` and `build-card.tsx` — `BuildPage`, one build's details in the viewer, and the build card it holds: the reference with the fixture's elapsed time, the three steps and the output, with the `BuildReader` whose role decides the card's action.
- `src/screens/product/viewer/build-stage.tsx` and `build-controls.tsx` — the build card's one action, and its request controls Cancel and Try again: at rest, busy while their request runs, and refused through the write-failure fragment, where Cancel keeps its label.
- `src/screens/product/viewer/control-guide.tsx` — `ControlWithGuide`, the Control with guide fragment: a write control and its optional guide in one wrapping row.
- `src/screens/product/viewer/pull-request-stage.tsx` — the cards a pull request with nothing published shows in place of a view sandbox: closed or merged, and from a fork.
- `src/screens/product/settings/project-builds.tsx` — `AutomaticBuilds`, the project pane's Automatic builds switch, or the sentence that stands in its place when the project cannot build. While the switch's own write runs, the registered switch's `working` word stands beside its label and the switch is disabled; while the settings scope loads, the switch waits as a placeholder of its track beside its label.
- `src/screens/product/icons.tsx` — the product chrome's icon vocabulary and its `Icon` component; the application carries the same map.
- `src/fixtures/scopes.ts` — every scope a credential holds, the areas they read and change, the words of each area's level and `accessLines`, which says what a credential holds area by area. `src/fixtures/api-keys.ts` holds the project and personal keys, the signed-in apps, the clients and device labels, and the nonfunctional key secret and sign-in code.
- `src/fixtures/site.ts` — `siteOrigin`, the one site origin from which every external `href` in the account, viewer and site fixtures derives.
- `src/fixtures/publications.ts` — the viewer family's refs, publications, history and share link, one SHA per publication.
- `src/fixtures/viewer-catalogue.ts` — the catalogue that the ready drawing browses: the publication's screens that Share also offers, which of them changed, the views that each one was drawn in and whether each view changed, the screen the reader is on and the sample screen it draws.
- `src/fixtures/builds.ts` — the build fixtures, one build per card state and drawn cause, with `build-copy.ts` (each cause's sentence), `build-history.ts` (a branch history with its builds), `build-output.ts` (the build logs) and `build-publish-output.ts` (the publish step of the build logs).
- `src/_tests_/catalogue-paths.ts` and `src/_tests_/catalogue-index.ts` — the one place that names the paths of the build output under `mokly-static/`, and the reader of the catalogue index and the entry details through the viewer's own readers; `load-catalogue.ts` gives each entry module's default definition and its saved variants to the source policies.
- `src/_tests_/definition-policy.ts` — the authoring rules that the loaded definitions show: one default definition per entry module, no dependency lists, one render per screen that draws one named screen component and that its variants share, and registered components with closed prop schemas, their own props and declared slots. `catalogue-reads.ts` gives the selection policies the module that owns each index record and the palette of each rendered document, and `wrapper-markup.ts` draws a node inside the renderer's wrapper for the control tests.
- `src/_tests_/deterministic-source-policy.ts` — the [source policy](../protocol/cloud/mockup-source-policy.md) over every drawing, with its rules in the other `deterministic-*.ts` modules; `deterministic-source-parser.ts` builds the drawings' TypeScript program from the workspace's `tsconfig.json` with React's types only, and `drawings-typecheck.test.ts` type-checks every drawing in that program.
- `src/_tests_/product-situations.ts` — the product inventory declarations: `productSituations` and `repeatedStates` with the reason each spare state repeats its canonical drawing. `product-families.ts` holds `productFamilies`, and `callback-landings.ts` holds `callbackLandingPages` with every callback state.
- `src/_tests_/drawn-page.ts` — one generated page read back as markup for the policy tests of the workspace and account drawings: `workspaces-account.test.ts`, `workspaces-settings.test.ts`, `workspaces-viewer.test.ts`, `workspaces-reads.test.ts`, `cli-form.test.ts`, `visibility-choice.test.ts` and `setup-upgrade.test.ts` with the readers of the Visibility choice and Create project that they share in `visibility-reads.ts`, `setup-destinations.test.ts`, `account-writes.test.ts`, `onboarding-waits.test.ts`, `settings-waits.test.ts`, `settings-scope-waits.test.ts` with its cases in `settings-scope-wait-cases.ts`, `settings-session-waits.test.ts`, `settings-writes.test.ts` with its cases in `settings-write-cases.ts`, `viewer-writes.test.ts`, `agent-notices.test.ts`, `viewer-waits.test.ts`, `viewer-panel-waits.test.ts`, `viewer-reference-wait.test.ts`, `build-plan-cards.test.ts`, `callback.test.ts` and `product-pages.test.ts`, with the readers of a drawn wait: its region, its section headings, its buttons and whether each is disabled or busy, its links, its placeholder rows and the settings rail's current pane; `workspace-overlays.ts` measures the open select and the GitHub row menu in Chromium.
- `src/_tests_/product-inventory.ts` — derives from those declarations which situations are variants, which are sibling screens, and the folder of each; `product.test.ts` asserts the inventory's size.
- `src/_tests_/app-owners.ts` — names the application file that answers for each drawn screen region in the app-parity check.
- `src/_tests_/app-parity.ts` — holds the two-direction label comparison and the pending-label visibility check.
- `src/_tests_/app-parity-reads.ts` — reads each drawn region and each application source, and matches a label to the source that writes it.
- `src/_tests_/app-pending-labels.ts` — reads each `Pending` an application file renders, with its name and whether it shows; `app-state-titles.ts` reads the titles its states announce.
- `src/_tests_/app-parity-owners.ts` — checks that the owner table and the announcer map of `app-state-titles.ts` still describe the application.
- `src/_tests_/app-parity-sentences.ts` — checks the declared and dropped sentences in the drawings and the owning source.
- `src/_tests_/app-parity-allowances.ts` — holds the allowlists of the app-parity check. Each line names the follow-up item that removes it, and the private App browser tests (`apps/app-browser-tests/README.md`) check that the item exists.
- `src/_tests_/build-drawings.ts`, `stage-drawings.ts` and `stage-card-pages.ts` — what each build drawing and each unresolved build address must draw, read from the viewer builds contract, and the drawn pages the stage card policy tests read.
- `src/_tests_/drawn-refusals.ts` — every page that draws a refused write, with its cause, its way back and its reference, which `product-refusals.spec.ts` checks in Chromium.
- `src/_tests_/focus-policy.ts` and `src/_tests_/focus.spec.ts` — the catalogue focus policy: every element that takes focus through `tabindex` draws the token focus outline from the shared rule in `styles/base.css`.
- `src/_tests_/disk-views.ts` and `src/_tests_/disk-views.test.ts` — select the documents that Chromium opens and check every light and dark pair from the build.
- `src/_tests_/disk-overlay-policy.ts` — `checkDiskOverlay`, the Tab guard that the disk test runs before its capture on each page with an open viewer panel: it requires the `inert` viewer backdrop, then presses Tab once for each panel control from the top of the page and requires each stop inside the panel.
- `src/_tests_/overlay.spec.ts` — the overlay focus checks in Chromium: the regressions that a built settings confirmation page and an open mobile row menu keep focus out of the frame beneath them, and the rejection and acceptance fixtures of the hidden-subtree focus rule in `document-policy.ts`, the inert viewer backdrop and `checkDiskOverlay`.
- `src/_tests_/viewer-builds.spec.ts`, `viewer-panels.spec.ts`, `viewer-ready-stage.spec.ts`, `viewer-recovery.spec.ts` and `viewer-narrowing.spec.ts` — the Chromium checks of the build and publishing pages, the four slot panels, the ready canvas with its frames, its right panel and its compact layout, the stage's recovery cards, and what the full bar gives up as it narrows, with the in-page measures in `viewer-measures.ts`.
- `src/_tests_/imported-stylesheets.ts` — `importedStylesheets`, the stylesheets that a module reaches through its relative imports, read from the authored sources in the order in which Mokly bundles them: each sheet at its first reach, depth first, in import order.
- `src/_tests_/site-stylesheets.ts` — `siteScreens` and `siteStylesheets`, the CSS of the site mockups read from the sources with no catalogue build: the font sheets of the site rule, then the sheets that one site screen imports, or without a screen those of every site screen. `siteStyles` in `design-site-test-helpers.ts` and the focus glow test of `apps/site` read it. A test of one site page passes its screen, so that it reads only the CSS of that page.
- `src/emails/content.ts` — the typed content of each email, the placeholder names and the formatted lifetime.
- `src/emails/styles.ts` — the literal style table per scheme and viewport and the dark and mobile override groups derived from it.
- `src/emails/document.tsx` — `EmailBody`, the table subtree both compositions render, and `EmailDocument`, the delivered shell around it; each takes `brandRoot` beside the content.
- `src/emails/sign-in.tsx` and `src/emails/invitation.tsx` — one definition per kind: the subject, preheader, text body and `Body`.
- `src/fixtures/emails.ts` — the fixture content the catalogue screens draw.
- `src/screens/design/email/` — the two email screens; `parts/metadata.ts` holds `EMAIL_STYLE_FILES`, the stylesheet list that the cloud part of the root `mokly.config.json` repeats for `email/**/index.html`, and `EMAIL_BRAND_ROOT`, the logo folder that `parts/frame.tsx` addresses with `useRepositoryFile`.
- `styles/email/` — the inbox frame stylesheet and the catalogue's byte-identical copies of the published logos.
- `src/_tests_/emails.test.ts`, `emails-policy.test.ts` and `email-styles.test.ts`, with their shared message fixtures in `email-messages.ts`, `src/_tests_/emails-policy.ts` and `src/_tests_/emails.spec.ts` — the email policy checks and the Chromium checks of the generated templates.
- `../../apps/mockups/scripts/emails.ts` — the generator behind `npm run emails:build` and `npm run emails:check`.
- `styles/fonts/` — the self-hosted Geist and Geist Mono faces with their SIL Open Font License, whose one declaration `geist.css` holds. `styles/base.css` imports `geist.css`, and the site rule, whose documents do not link the base stylesheet, links it directly. The drawn `@mokly/ui` parts name the same faces. Each document declares each face once.
- `styles/site/` — the site's Canvas stylesheets, which the site screens import through the style modules of `src/screens/design/site/styles/`: the shared sheets first, then one group for each of the home, the documentation, the changelog, pricing, the download page and the legal pages, as the header of `base.css` describes. Every colour comes from the `--mk-*` roles. `styles/site/fonts/` holds Instrument Serif 400, the face of the drawn demo app, with its license; the site rule links its sheet beside `styles/fonts/geist.css`.
- `styles/product/viewer-canvas.css` and the other `viewer-canvas-*.css` sheets — the Canvas look of the cloud's parts of the viewer: `viewer-canvas.css` the inline end of the bar's two compositions, which the open menus share, `viewer-canvas-stage.css` the dot-grid stage and its floating cards, `viewer-canvas-depth.css` the shade, the radius and the shadows of a floating surface, `viewer-canvas-panels.css` the panels that the slots open, `viewer-canvas-keys.css` the key strip that ends a panel whose search moves through its rows, `viewer-canvas-menu.css` the open account and More menus, `viewer-canvas-check.css` the Mokly check in the Changes tab, `viewer-canvas-settings.css` the settings dialog and its layer, `viewer-canvas-presence.css` the people in the bar, whom the reader follows and the menus that the people open, and `viewer-canvas-presence-menu.css` where a drawing stands those menus. `viewer.css`, which the application links, imports the stage, panel, settings, menu, check and presence sheets, so every product drawing and the application draw those surfaces from the same rules. The stage, panel and settings sheets import the depth sheet, and the panel sheet also imports the keys sheet. Each remaining sheet loads only in the drawings whose modules import it. Every rule is scoped to the element that carries `data-color-scheme`, the renderer's wrapper in a drawing and the document root in the application, and leaves each `@mokly/ui` part in the package's own look. The application's panel and dialog cards are the package modal, which takes the depth sheet's radius and deep shadow through its public surface style.
- `styles/base.css` — the import of the self-hosted Geist faces of `styles/fonts/geist.css`, the document defaults, the local link rules and the shared focus rule for every element that takes focus through `tabindex`.
- `styles/components.css` — the registered settings dialog and layer frames, the write-failure fragment, the Control with guide row and the error-details disclosure, plus the import of `styles/overlays.css` (the panel frame and the row menu); the application copies these stylesheets, so each composition is declared once.
- `styles/product/` — the Folio product stylesheets, one per family: `shared.css` the document defaults, the Mac window's insets, the parts of each top bar that move its window and the rule that keeps them at the top of the Mac window while the page scrolls, `folio.css` the stage, `account.css` the account entry, `viewer.css` the stage cards and what a panel holds, `viewer-bar.css`, which `viewer.css` imports, the viewer root as the bar's container with the window insets that it gives the package bar, both compositions of the top bar, the centre's caps, the widths at which the pill drops its parts, the one switch width between the full and the compact composition, the label rule of History and the application's probes of the switch and of the label, `viewer-controls.css`, which `viewer.css` imports too, the publication pill, the reader's avatar and the account control that the application and the drawings both draw, the Canvas stage, panel and settings sheets above, which `viewer.css` imports as well, `viewer-depiction.css` the drawing's sample screen and the cover over its preview pane, which only the drawing's module imports, so the application never loads it, `viewer-new-branch.css` New branch's + joined to the pill, `agents-new-branch.css` the New branch dialog that it opens, `agents-refusals.css` the refusals that the cloud places in the Agent tab, under the classes `fo-agent-head-failure` and `fo-agent-send-failure`, `agents-stage.css` what the live stage adds, the cover over the start branch's dimmed screens, and `agents-waits.css` the Agent tab's failed read, under the class `fo-agent-tab-failure`, the turn of its running glyph, under the class `fo-agent-spinner`, and the dialog's wait, which `viewer.css` imports too, so the application and the drawings draw them from the same rules, `inventory.css` the sections, forms, states and the `.fo-notice` line beside a control, `builds.css` the build card with its steps and output; the [composition guide](./composition.md) lists which file draws which composition.

### Related Docs

- [Mockup catalogue contract](../protocol/cloud/mockups.md), with
  [tooling](../protocol/cloud/mockup-tooling.md),
  [verification](../protocol/cloud/mockup-verification.md) and
  [baselines](../protocol/cloud/mockup-baselines.md).
- [Product mockups](../protocol/cloud/product-mockups.md) and its
  [account](../protocol/cloud/product-mockups-account.md),
  [desktop app](../protocol/cloud/product-mockups-account-desktop.md),
  [settings](../protocol/cloud/product-mockups-settings.md) and
  [viewer](../protocol/cloud/product-mockups-viewer.md) inventories.
- [Design tokens](../protocol/cloud/design-tokens.md) with its
  [color tables](../protocol/cloud/design-tokens-color.md), the
  [viewer palette](../protocol/mokly-viewer-palette.md) for the Canvas palette,
  [Folio chrome](../protocol/cloud/folio-chrome.md) with its
  [viewer compositions](../protocol/cloud/folio-viewer.md) and
  [account entry](../protocol/cloud/folio-chrome-account.md) pages, and
  [Shared controls](../protocol/cloud/shared-controls.md) with the
  [static overlay exception](../protocol/cloud/shared-control-overlays.md#static-product-overlays).
- [Settings dialog](../protocol/cloud/settings-dialog.md),
  [Viewer host](../protocol/cloud/viewer-host.md) for the hosted package the viewer
  family draws, [Viewer chrome](../protocol/cloud/viewer-chrome.md) and its
  [account menu](../protocol/cloud/viewer-chrome-account.md) for its bar and
  account menu, [Viewer builds](../protocol/cloud/viewer-builds.md) and
  [Viewer build navigation](../protocol/cloud/viewer-build-navigation.md) for the
  build cards it draws, [View sandboxes](../protocol/cloud/view-sandboxes.md)
  for the live stage of a reference with nothing published, and
  [Product copy](../protocol/cloud/product-copy.md) for the text inside screens.
- [Site design](../protocol/cloud/site-design.md) with its
  [components](../protocol/cloud/site-design-components.md) and
  [pages](../protocol/cloud/site-design-pages.md),
  [Site mockups](../protocol/cloud/site-mockups.md) for the site screens,
  [Marketing site](../protocol/cloud/marketing-site.md) for the links between the
  site and the app, [Email](../protocol/cloud/email.md) and the
  [architecture doc](../architecture/cloud-public-components.md#design-system-and-mockups).
