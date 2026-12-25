# Same-Origin Frame Documents

This continues the [viewer frame adapter contract](./mokly-frame-adapter.md).
It defines how `sameOriginAdapter` authenticates, reuses and replaces the
documents of a frame on the viewer's origin, and which viewer-owned documents
bypass it.

## Document Authentication

A loaded document must retain the exact origin, query and decoded resource
path. A provider may canonicalize a final `.html` suffix to the otherwise
identical extensionless path; no other path redirect is accepted. The URL
fragment is client-only positioning rather than resource identity, so the
adapter authenticates the document first and then applies a missing or changed
validated fragment. An authenticated document reload renews every
document-scoped listener and observer without replacing the outer frame
session. Range authentication, including a component page's markerless root
region, follows the [range markers](./mokly-frame-probe.md#range-markers);
ownership, clipping, pick handling, scroll restoration and logical-link
classification match the frame probe. Ready usage is required for instance
inspection; absent usage does not disable valid navigation.

While a same-origin replacement loads, valid marked activations in the
still-visible document stay host-owned only when a previous same-origin mount
authenticated that exact document for the frame. A document that no mount
authenticated, including one the frame reached through its own native
navigation, keeps portable native-link behavior until the replacement
authenticates. Document identity, not URL equality, decides this transfer:
scripts are disabled, so a document cannot change its resource identity, and
every frame navigation commits a new document.

Only the first same-origin mount of a frame may authenticate an already
rendered starting document whose resource exactly matches the assignment: the
document that the frame's initial `src` started loading. On every later mount,
a starting document that no earlier mount authenticated never passes
assigned-resource authentication, even when its URL exactly equals the new
assignment. Only a different replacement document may then pass the resource
check. A rejected starting document must trigger a fresh history-replacing
navigation even when both its URL and the iframe's `src` equal the assignment;
URL equality alone cannot justify reuse or waiting for a load that is not in
progress. This decision is independent of document readiness: rejected starting
documents and different assigned resources are replaced while loading or
interactive as well as after completion. Changing the assigned resource also
cancels any earlier navigation, even when the still-visible authenticated
document already matches the new choice. A delayed superseded response must
never overwrite the latest preview selection.

Authenticated matching documents and the matching document of the initial
`src` are reused without reloading; incomplete accepted documents wait only
for their own load completion. Only the first mount may wait for a
startup-assigned recorded fragment that has not committed yet.

The adapter authenticates the exact origin, decoded resource path and query of
the new immediate document as soon as that document becomes
same-origin-accessible. Host-owned navigation of the new document starts then,
so slower subresources that delay the iframe `load` event cannot delay it. A
previously authenticated identity never lets a transferred document satisfy a
new mount. Readiness installs inspection and geometry over the authenticated
document. Unsubscribing or disposing removes the receiver, so an unenhanced
document continues to use its portable native links.

After a mount settles, each completed load of the frame keeps the mount or
ends it, under the [later load rules](./mokly-frame-mount-lifecycle.md#later-loads).
A load of the assigned resource keeps the mount, and the runtime of the new
document takes the mount's [Inspect state](./mokly-frame-inspect-state.md#state).
A load of any other document ends the mount, also while the frame's `src`
still names the assignment, such as after a native link.

Before the mount settles, a load of another document does not end it when the
mount navigated the frame itself. A first mount that did not navigate keeps
waiting only while the frame's `src` still names the assignment. The mount's
own navigation decides, not `src`, because a frame that stays between two
screens keeps the `src` of its first page. Such a frame can still finish an
earlier navigation after the mount navigated it, such as the page that the
browser restores at Back. At the first such load, the mount navigates to its
assignment once more, with a history-replacing navigation. After that, a load
of another document starts the five-second wait for an accepted document, so
a redirect or a login page cannot loop.

Decision on 2026-12-24: one more navigation, because the restored page
and the mount's navigation race on one element, and the later navigation wins.
Rejected: a new element at Back, which shows an empty frame where the page can
stay, and more than one navigation, which can loop on a redirect.

## Sandbox And Viewer-Owned Documents

The sandbox remains exactly `allow-same-origin`; consumer scripts stay disabled.
Historical [removed previews](./mokly-removed-previews.md) and
[comparison panes](./mokly-comparison-panes.md) bypass this adapter as guarded,
viewer-origin `srcdoc`; panes add only their documented scrolling behavior.
Local memory previews use their authenticated private transport.
No frame probe handshake, extra badge, pick control, or visible affordance
appears locally. Panes gain no inspection, geometry, markers, or navigation messages.

## Related Docs

- [Viewer frame adapter](./mokly-frame-adapter.md)
- [Frame probe](./mokly-frame-probe.md)
- [Frame link navigation](./mokly-frame-link-navigation.md)
- [Catalogue navigation](./mokly-navigation.md)
