# Protocol

These documents are Mokly's specification. They define the intended behaviour
of the product: the Rust core, the render sidecar, the Browse shell, and the
release and verification tooling around them. A page that describes behaviour
which is not implemented yet starts with a status line. Every other page
describes implemented behaviour, by the [repository rules](../../AGENTS.md#repository-rules).

The [path contract](./mokly-paths.md) defines the path-based model: every entry
is identified by a path derived from its file, Markdown files are documents,
and moves are paired with their previous path.

## Graceful Handling

For duplicate CSS, configured-link placement or overlap, and stylesheet owners,
continue with safe, unambiguous output and warn when an authored input is
discarded. Confinement and source protection still apply. `build --strict` and `publish --strict` fail before installation or upload on [a counted warning](./mokly-build-warnings.md#strict-mode). Serve refuses strict mode.

## Supported Formats

The [format inventory](./mokly-format-versions.md) lists the catalogue index,
entry detail, and upload versions, the versions of the in-memory review result
and change snapshot, and the rule for an unsupported version.

## Authoring

How a catalogue is written: paths and roots, entry modules, HTML screens and components, props and variants, pages, documents, configuration, links, and the guides.

- [Component Instance Identity](./mokly-instances.md) and the [recorded props of story component uses](./mokly-story-component-recorded-props.md)
- [Component Prop Schema](./mokly-component-props.md)
- [Component Stylesheets](./mokly-component-stylesheets.md)
- [Entry Modules](./mokly-entry-modules.md)
- [Entry Props And Variants](./mokly-entry-props.md)
- [Final Logical Link Validation](./mokly-link-validation.md)
- [Folders](./mokly-folders.md)
- [Front Matter YAML](./mokly-front-matter-yaml.md)
- [HTML Components](./mokly-html-components.md)
- [HTML Screens, Pages, And Use Cases](./mokly-html-screens.md)
- [Imported CSS Configuration](./mokly-configuration-imported-styles.md)
- [Markdown Documents](./mokly-documents.md)
- [Mokly Configuration Contract](./mokly-configuration.md)
- [Mokly Guides Contract](./mokly-guides.md)
- [Mokly Package And Authoring Contract](./mokly-package.md)
- [Mokly Public Authoring Contract](./mokly-authoring.md)
- [Pages In The Catalogue](./mokly-pages.md)
- [Paths, Roots, And Identity](./mokly-paths.md)
- [Registered Components](./mokly-components.md)
- [Root Discovery And Source Membership](./mokly-root-discovery.md)
- [Storybook Stories](./mokly-storybook.md)
- [Styled Catalogue Link Controls](./mokly-link-controls.md)
- [Variants](./mokly-variants.md)

## Rendering

How the Rust core and the sidecar turn sources into documents: the sidecar protocol, document assembly and safety, stylesheets, the asset closure, source protection, warnings, and artifact paths.

- [Build Warnings](./mokly-build-warnings.md)
- [Catalogue Source Protection](./mokly-source-protection.md)
- [Document Rendering Safety](./mokly-document-safety.md)
- [Imported Stylesheet Assets And Delivery](./mokly-imported-styles-assets.md)
- [Imported Stylesheet CSS Modules](./mokly-imported-styles-modules.md)
- [Imported Stylesheet Delivery](./mokly-imported-styles.md)
- [Imported Stylesheet Diagnostics](./mokly-imported-styles-errors.md)
- [Imported Stylesheet PostCSS And Dependency Inventory](./mokly-imported-styles-postcss.md)
- [Path-Derived Artifact Paths](./mokly-artifact-paths.md)
- [Public File Policy And Referenced Closure](./mokly-public-closure.md)
- [Render Sidecar](./mokly-sidecar.md)
- [Sidecar Definition Transport](./mokly-sidecar-definitions.md)
- [Sidecar Module Sources](./mokly-sidecar-modules.md)
- [Rendering And Document Assembly](./mokly-rendering.md)
- [Vite Adapter](./mokly-vite-adapter.md)

## Comparison And Changes

How two commits are compared: tree comparison, CSS attribution, component evidence, moves, removed entries, and the comparison routes.

- [Base Source And Dependency Preparation](./mokly-base-preparation.md)
- [Base Dependency Installation](./mokly-base-dependencies.md)
- [Base Manager Configuration](./mokly-base-manager-configuration.md)
- [Base Install Processes](./mokly-base-install-processes.md)
- [Branch-Point Entry Lookup](./mokly-branch-point-lookup.md)
- [Catalogue Change Metadata And Removed Pages](./mokly-catalogue-changes.md)
- [Catalogue Entry Records](./mokly-component-manifest.md)
- [Changes and screen comparisons](./mokly-changes.md)
- [Changes Serving And Comparison](./mokly-changes-serving.md)
- [Comparison Generation And Serving](./mokly-comparison-serving.md), with its [Base And Head Capture](./mokly-comparison-capture.md) and its [Build View Pass](./mokly-build-pass.md)
- [Comparison Region Pairing](./mokly-comparison-region-pairing.md)
- [Component Change Attribution](./mokly-component-changes.md)
- [Component Comparison Records](./mokly-component-comparison-records.md)
- [Component Comparison Schema](./mokly-component-review.md)
- [Component Review Validation](./mokly-component-review-validation.md)
- [Component Usage Records](./mokly-component-usage-records.md)
- [CSS Attribution Membership](./mokly-css-attribution-membership.md)
- [CSS Change Attribution](./mokly-css-attribution.md)
- [CSS Rule Membership And Identity](./mokly-css-attribution-rules.md)
- [CSS Token Tracing](./mokly-css-token-tracing.md)
- [Moves](./mokly-moves.md)
- [Removed Content Previews](./mokly-removed-previews.md)
- [Selected live comparisons](./mokly-selected-comparisons.md)
- [Tree Comparison And Changes](./mokly-comparison.md)
- [Comparison Tree Model](./mokly-comparison-tree.md)
- [Comparison Package Selection](./mokly-comparison-packages.md)
- [Git Command Runtime](./mokly-git.md)

## Read Model And Delivery

What the shell reads: the catalogue index and entry detail, their routes, identity and versions, live capabilities, and the viewer namespace.

- [Catalogue Projection And Delivery](./mokly-catalogue-delivery.md)
- [Catalogue Serialization, Identity And Versions](./mokly-catalogue-serialization.md)
- [Catalogue Tree](./mokly-catalogue-tree.md)
- [Combined Path And Output Format Versions](./mokly-format-versions.md)
- [Entry Details](./mokly-entry-details.md)
- [Live catalogue evidence updates](./mokly-live-evidence.md)
- [Model Package](./mokly-model-package.md)
- [Portable Viewer Namespace And Version Gates](./mokly-viewer-namespace.md)
- [Public Catalogue Read Model](./mokly-catalogue.md)
- [Shell Delivery And Read Model Routes](./mokly-shell-delivery.md)
- [Shell Fetch And Fences](./mokly-shell-fences.md)
- [Variant Navigation And Changes](./mokly-variant-navigation.md)

## Serve, Watch, And The CLI

The development server, on-demand rendering, the watcher, live controls, terminal output, and diagnostics.

- [CLI Terminal Compatibility And Errors](./mokly-terminal-errors.md) and [Printed Paths](./mokly-terminal-paths.md)
- [CLI Terminal Output](./mokly-terminal-output.md) and [CLI Progress](./mokly-terminal-progress.md)
- [CLI Comparison Steps](./mokly-terminal-steps.md)
- [CLI Help And Version Bytes](./mokly-terminal-help.md)
- [Mokly Skills Installation](./mokly-skills-install.md)
- [Component Control Requests](./mokly-component-control-requests.md) and [Component Instance Edits](./mokly-component-instance-edits.md)
- [Component Controls](./mokly-component-controls.md)
- [Mokly Build And Browse Runtime](./mokly-runtime.md) and its [program lookup](./mokly-program-lookup.md)
- [Mokly Connect](./mokly-connect.md), its [link protocol](./mokly-connect-link.md) with its [closes](./mokly-connect-link-closes.md), its [agents](./mokly-connect-agents.md), its [output](./mokly-connect-output.md) and its [MCP server](./mokly-mcp.md) with its [pictures](./mokly-mcp-pictures.md) and its [entries](./mokly-mcp-entries.md)
- [On-demand Serve](./mokly-on-demand.md), its [background pass](./mokly-on-demand-background.md), its [host origin](./mokly-serve-host.md), its [reporter](./mokly-serve-reporter.md), its [live port](./mokly-serve-live-port.md) and its [build state](./mokly-serve-build-state.md)
- [Startup Diagnostics And Scale Fixtures](./mokly-timings.md)
- [Watch Runtime And Recovery](./mokly-watch-runtime.md)
- [Watched Catalogue Development](./mokly-watch.md) and its [denial rules](./mokly-watch-denial.md)

## Static Build And Publish

The static output of `build`, its safety and ownership rules, publication, and the upload exchange.

- [Catalogue Upload Exchange v1](./mokly-upload-exchange.md)
- [Catalogue Upload v3](./mokly-upload.md), its [identity and manifest](./mokly-upload-manifest.md) and the [CLI login](./mokly-login.md)
- [Catalogue Upload Validation v3](./mokly-upload-validation.md)
- [Export Ownership v3](./mokly-export-ownership.md)
- [Optional Changes In Published Catalogues](./mokly-publication.md)
- [Static Build](./mokly-export.md)
- [Static Build Browser And Identity](./mokly-export-browser.md)
- [Static Build Input Fingerprint](./mokly-export-fingerprint.md)
- [Static Build Public Files And Package Boundary](./mokly-export-public-files.md)
- [Static Build Recovery](./mokly-export-recovery.md)
- [Static Build Safety And Public Files](./mokly-export-safety.md)
- [Static Delivery](./mokly-export-delivery.md)

## Viewer

The Browse shell: the embeddable viewer, appearance, navigation, frames, inspection, comparison panes, and evidence presentation.

- [Active Catalogue Visibility](./mokly-viewer-catalogue-visibility.md)
- [Canvas Selection](./mokly-viewer-selection-canvas.md)
- [Canvas Selection Presentation](./mokly-viewer-selection-presentation.md)
- [Catalogue Navigation Presentation](./mokly-navigation-presentation.md)
- [Changes Screen Controls](./mokly-changes-controls.md)
- [Comparison Pane Presentation](./mokly-comparison-panes.md)
- [Comparison Scroll Together](./mokly-comparison-scroll-together.md)
- [Comparison Scrolling](./mokly-comparison-scrolling.md)
- [Component Inspection Boundary](./mokly-component-inspection-boundary.md)
- [Component Page Comparisons And Links](./mokly-component-page-comparisons.md)
- [Component Pages And Screen Inspection](./mokly-component-explorer.md)
- [Cross-Origin Frame Adapter](./mokly-frame-adapter-cross-origin.md)
- [CSS Evidence In The Shell](./mokly-css-evidence-shell.md)
- [CSS Evidence Presentation](./mokly-css-evidence-presentation.md)
- [Element Host Features](./mokly-viewer-element-host-features.md)
- [Element References](./mokly-element-references.md)
- [Element Selection](./mokly-viewer-element-selection.md)
- [Embeddable Mokly Viewer](./mokly-viewer.md) and its [theming and ownership](./mokly-viewer-theming.md)
- [Embeddable Viewer API](./mokly-viewer-api.md), its [live sources](./mokly-viewer-live.md) and its [host keys](./mokly-viewer-api-host-keys.md)
- [Frame Box Model](./mokly-frame-box-model.md)
- [Frame Canvas Input](./mokly-frame-canvas-input.md) and its [pointer and focus reports](./mokly-frame-canvas-pointer-focus.md)
- [Frame Content Box](./mokly-frame-content-box.md)
- [Frame Elements](./mokly-frame-elements.md)
- [Frame Inspect State](./mokly-frame-inspect-state.md)
- [Frame Link Navigation](./mokly-frame-link-navigation.md)
- [Frame Mount Lifecycle](./mokly-frame-mount-lifecycle.md)
- [Frame Package](./mokly-frame-package.md)
- [Frame Probe](./mokly-frame-probe.md), and [Live Screens](./mokly-live-screens.md) with their [frames](./mokly-live-screens-frame.md) and [builds](./mokly-live-screens-build.md)
- [Frame Probe Handshake And Wire Protocol](./mokly-frame-probe-wire.md)
- [Frame Probe Wire Protocol v6](./mokly-frame-probe-wire-v6.md) and [Frame Probe Wire Protocol v7](./mokly-frame-probe-wire-v7.md), [v8](./mokly-frame-probe-wire-v8.md), [v9](./mokly-frame-probe-wire-v9.md), [v10](./mokly-frame-probe-wire-v10.md) and [v11](./mokly-frame-probe-wire-v11.md)
- [Frame Probes Of Earlier Releases](./mokly-frame-probe-wire-earlier.md)
- [Frame Usage](./mokly-frame-usage.md)
- [Instance Copies](./mokly-viewer-instance-copies.md)
- [Layers Tree](./mokly-viewer-layers.md)
- [Layers Tree Layout](./mokly-viewer-layers-layout.md)
- [Logical Link Composition](./mokly-logical-links.md)
- [Mokly Catalogue Navigation Contract](./mokly-navigation.md)
- [Mokly Shell Brand](./mokly-shell-brand.md)
- [Navigation Disclosure Persistence](./mokly-disclosure-persistence.md)
- [Same-Origin Frame Documents](./mokly-frame-adapter-same-origin.md)
- [Shared UI Package](./mokly-ui-package.md)
- [Shell Canvas Frames And Compact Layout](./mokly-shell-device-chrome.md), its [Shell Standby](./mokly-shell-standby.md), and [Shell Preview Scheme](./mokly-shell-preview-scheme.md)
- [Shell Destination Queries](./mokly-shell-destinations.md)
- [Shell Keys](./mokly-shell-keys.md), their [commands](./mokly-shell-key-commands.md) and the [key sheet](./mokly-shell-key-sheet.md)
- [Standalone Appearance Control](./mokly-viewer-appearance-standalone.md)
- [Viewer Appearance](./mokly-viewer-appearance.md)
- [Viewer Frame Adapter](./mokly-frame-adapter.md)
- [Viewer Markers And Multi-Instance Highlights](./mokly-viewer-markers.md)
- [Viewer Preview Palette](./mokly-viewer-palette-preview.md)
- [Viewer Selection, Events And Imperative Use](./mokly-viewer-selection.md)
- [Viewer Semantic Palette](./mokly-viewer-palette.md)
- [Viewer Shell Tree And State](./mokly-viewer-shell-state.md)

## Design Mockups

The design catalogue that depicts the shell, its inventories, and the shared design components.

- [Canvas Design Inventory](./mokly-shell-canvas-inventory.md) and its [keyboard shortcuts](./mokly-shell-canvas-inventory-keys.md)
- [Canvas Loading, Search And Evidence Inventory](./mokly-shell-canvas-inventory-states.md)
- [Canvas Viewer Parts Of The Design Library](./mokly-design-component-library-canvas.md)
- [Comparison Pane Design References](./mokly-comparison-pane-designs.md)
- [Component Controls Design](./mokly-component-controls-design.md)
- [Component Design Inventory](./mokly-component-design-inventory.md)
- [Component Explorer Design](./mokly-component-design.md)
- [Component Inspector Design](./mokly-component-inspector-design.md)
- [Component Inspector Mockups](./mokly-component-inspector-mockups.md)
- [Component Inspector Sections](./mokly-component-inspector-sections.md)
- [Component Workspace Design](./mokly-component-workspace-design.md)
- [Depicted Design Catalogue](./mokly-shell-design-catalogue.md)
- [Design Mockup Navigation Links](./mokly-design-links-navigation.md)
- [Design Mockup Scheme, Comparison, And Tag Links](./mokly-design-links-comparisons.md)
- [Mokly Design Component Library Inventory](./mokly-design-component-library.md)
- [Mokly Design Mockup Links](./mokly-design-links.md)
- [Mokly Shell Design Contract](./mokly-shell-design.md)
- [Registered Components In Mokly's Design Catalogue](./mokly-design-components.md)
- [Shell Canvas Active Frame](./mokly-shell-canvas-active-frame.md)
- [Shell Canvas Stage](./mokly-shell-canvas-stage.md)
- [Shell Canvas Use Case](./mokly-shell-canvas-use-case.md)
- [Shell Catalogue Search Design](./mokly-shell-design-search.md)
- [Shell Design Inventory](./mokly-shell-design-inventory.md)
- [Shell Navigation Design](./mokly-shell-design-navigation.md)
- [Shell Tag Picker Design](./mokly-shell-design-tag-picker.md)
- [Shell Top Bar Design](./mokly-shell-design-top-bar.md)
- [Viewer Appearance Mockups](./mokly-viewer-appearance-mockups.md)

## CI, Verification, And Release

The repository gate, remote verification, dependency audits, test rules, and the npm release contracts.

The [CI, verification, and release index](./ci-and-release.md) lists their pages.
