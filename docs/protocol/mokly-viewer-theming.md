# Viewer Theming And Ownership

Status: Inspect does not show the [Props section](./mokly-component-inspector-sections.md#props-section) for now, so no reader can edit props. The Props section item (`plans/follow-ups/show-props-section-in-inspect.md`) shows it again.

This continues the [embeddable viewer contract](./mokly-viewer.md#theming-and-ownership)
with its theme, its stylesheet and the space that the host gives it.

## Theming And Ownership

`theme` selects an embedded root's interface appearance as `"auto"`, `"light"`
or `"dark"`; omission means Auto. `selection.colorScheme` independently
selects the preview colour scheme that the
[appearance contract](./mokly-viewer-appearance.md#interface-appearance-and-frame-schemes)
defines, so either preview scheme can sit inside either interface appearance.
Changing `theme` updates only the root and preserves frame sessions,
selection, temporary props, inspection and host slots. Standalone Browse
instead renders one Appearance selector, and the
[standalone appearance control](./mokly-viewer-appearance-standalone.md#choosing-a-value)
defines what a choice changes.

Import `@mokly/viewer/styles.css` once. Its public custom properties, the
accent and the top-bar insets, and its internal ownership follow the
[shell design](./mokly-shell-design.md#consumer-tunable-custom-properties) and
[brand contract](./mokly-shell-brand.md).

Every rule of `styles.css` comes from the
[shared UI package](./mokly-ui-package.md#stylesheets), apart from the
`@font-face` rules of the shell fonts. The rules are unlayered, so a host rule
competes with them by specificity and order. Decision: unlayered rules, not a
cascade layer, because a host reset or a host layer declared later would
otherwise restyle the package components, and one cascade then serves hosts,
direct users of the package, and the design mockups.

The rules exclude the host page and slot content without an `@scope` rule,
under the [theme rules](./mokly-ui-package.md#theme-and-host-pages) of the
package. Decision: no `@scope` rule, because a browser without `@scope`
support drops the whole block and shows an unstyled viewer. Do not inject host
CSS into frames.

The host must give the viewer's containing element a definite height. The
viewer fills that height, clips its outer shell and owns scrolling within the
stage and other bounded shell regions; the embedding document must not be the
stage scroll container.
