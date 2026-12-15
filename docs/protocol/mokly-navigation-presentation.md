# Catalogue Navigation Presentation

This continues the [navigation contract](./mokly-navigation.md). It defines
how composed documents keep portable links, and how the Browse shell presents
the marked links of a trusted document.

## Portable And Comparison Output

Composed documents are served and written under
`static/mokly-generated/<route>` and keep relative `href` values to other
documents and to authored closure files. They stay navigable when a document
of the static output is opened directly or copied with its closure, without
the Browse shell. Comparison generations hold the same documents under their
`snapshots/` trees and do not promote links into Browse routes; the pane guard
cancels activation and
[reveals same-document anchors](./mokly-comparison-scrolling.md#anchors).

## Browse Presentation

The core writes the marker and the derived target metadata while it composes
a document; Serve and `build` deliver those bytes unchanged, and no adapter
rewrites a document on delivery. The trusted document set is exactly every
current screen view of the index, including dark views, plus every current
page and document. When a marked native link from a trusted document is
presented beneath `/static/mokly-generated/`, the shell authenticates its
marker for parent enhancement while keeping the portable `href` and the live
`target`. It authenticates a marker only in an immediate, same-origin frame
whose document the frame adapter mounted for a trusted route under its
assigned-resource authentication; the plain marker does not authenticate its
document, and a document the frame reached by its own navigation gets no
enhancement. The parent resolves the marker's path through the index to the
canonical `/view/<path>/` or `/view/<path>/?fragment=<encoded-fragment>`
destination; it never trusts the portable URL as entry identity. It
recomputes the expected portable `href` of the marker's destination for the
frame's view and declines a marked link whose `href` differs, and it reparses
the derived target metadata under the
[target grammar](./mokly-navigation.md#link-targets) and declines an
invalid or context-inappropriate state. A `download` link is not promoted, and
`data-nav-href` without an eligible logical `href` stays portable metadata. A
composed document that carries an authored reserved attribute, a duplicate
reserved attribute, a malformed marker, or `<base href>` beside an
activatable marker fails its render, so Serve never serves it and `build`
fails. Neither delivery promotes an unmarked relative link or rewrites a live
`href`, `target`, `formtarget`, or `<base target>`.

Default same-origin Browse grants a frame access only so trusted parent code
can inspect its immediate document. It never grants `allow-top-navigation`,
`allow-top-navigation-by-user-activation`, `allow-popups`, `allow-forms`,
`allow-scripts`, or `allow-downloads`. The top-navigation restriction stays
active for the composed document and is inherited by every descendant
browsing context it creates, including `srcdoc`, local, and cross-origin child
frames. Consumer-authored `_top`, `_parent`, named, `<base target>`, and
`formtarget` values therefore cannot replace the shell even when they live in
nested content the parent cannot inspect. Trusted parent code is the only
outer-navigation authority. Portable and comparison documents keep their
original bytes; viewer-owned, script-disabled comparison panes cancel
navigation.

`/view/<path>/?fragment=<encoded-fragment>` carries the optional `fragment`
query in every delivery. Serve returns the same stub for every shell route and
renders no query-dependent HTML, so the shell reads at most one `fragment`
value from the URL, decodes it once, validates the
[fragment grammar](./mokly-navigation.md#fragments), and renders
the encoded hash into the source of every current screen frame and its light
and dark documents; on a use-case page it applies it only to the first step,
matching the portable fallback. An invalid or repeated value is not injected.
Authored links already carry the core's cross-view anchor proof, and updating
every swap source preserves the anchor through light and dark changes; a
direct URL whose syntactically valid fragment names no anchor stays at the
top of that frame. Without parent enhancement, links keep their portable
in-frame behaviour; no delivery promises outer page navigation or
logical-fragment transport from a click. A top-level `#fragment` is never
logical-fragment transport because URL hashes are not sent in an HTTP request.

## Related Docs

- [Catalogue navigation](./mokly-navigation.md)
- [Logical link composition](./mokly-logical-links.md)
- [Frame link navigation](./mokly-frame-link-navigation.md)
- [Static delivery](./mokly-export-delivery.md)
- [Comparison scrolling](./mokly-comparison-scrolling.md)
- [Viewer frame adapter](./mokly-frame-adapter.md)
