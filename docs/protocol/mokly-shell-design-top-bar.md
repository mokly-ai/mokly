# Shell Top Bar Design

This continues the [shell design contract](./mokly-shell-design.md#layout). It
fixes the top bar of the shell: its columns and host slots, the Mokly mark, the
end control, and the search field with its keys. The
[tag picker design](./mokly-shell-design-tag-picker.md) fixes the tag picker at
the end of the search field.

## Columns And Slots

The top bar is one 48px row, surface background, hairline bottom border, in
three columns. The outer two share the room that the middle one leaves, so
the middle column sits in the centre of the bar. The start column holds the
[Mokly mark](./mokly-shell-brand.md), then an embedded host's start slot,
which fills the rest of the column. The middle column holds an embedded
host's centre slot. The end column holds the search field, then the end
control, then an embedded host's end slot. The end control is the
Auto/Light/Dark Appearance control in the standalone shell. An embedded root
has no end control. An empty slot takes no room. A centre slot beside an empty
start slot takes the free room after the mark instead, as the
[viewer contract](./mokly-viewer.md#rendered-features-and-slots) says.
Decision: the Canvas order, the mark first and a compact search at the end,
not a wide search field after the brand, so that a host's centre slot can
hold the middle of the bar. The standalone bar draws the mark with the
wordmark, and an embedded bar draws the mark alone, because the host's start
slot follows it. Decision: the bar has no menu button, because the dock's
Catalogue opens the catalogue sheet within thumb reach in the
[compact layout](./mokly-shell-device-chrome.md#compact-layout).

The standalone bar carries no preview mode switch; Appearance is the one
setting that belongs there. Decision: the standalone shell keeps Appearance in
its top bar, not in an account menu, because it has no account menu.

## Search Field

The search field is compact: about 180px on the muted field surface, led by a
15px stroked magnifier icon and ended by the tag picker control. It gives way
when its column runs short. In the standalone bar it keeps at least 150px down
to a 320px window, and an embedded root switches to its
[compact search](./mokly-viewer.md#rendered-features-and-slots) instead.
Search uses `Search catalogue` as its accessible name and `Search` as its
placeholder in both viewport sizes, covering screens, pages, and flows.
Matching uses the single [search rule](./mokly-folders.md#titles). Filtering
hides empty groups and opens retained groups, and composes with the
All/Changes filter.

## Search Keys

`⌘K` and Ctrl+K move focus to the search field from anywhere in the shell, a
text field of the shell included, and from a canvas frame
[outside its text fields](./mokly-frame-canvas-input.md#keys). `/` does the
same while focus is not in a text field. Each search key cancels its default
action. The [shell keys](./mokly-shell-keys.md) give the scope, the key
matching, the text-field rule, and the off switch, which turns `/` off and
keeps `⌘K` and Ctrl+K. At or above 900px, a key hint before the tag picker
names `⌘K` on Apple's platforms and `Ctrl K` elsewhere. Assistive technology
skips the hint, and the field names its keys to it.

An embedded viewer whose host passes
[`onSearchKey`](./mokly-viewer-api.md) gives the same keys to the host in
place of the field. The field then shows no key hint and names no keys.

## Related Docs

- [Shell design contract](./mokly-shell-design.md)
- [Shell tag picker design](./mokly-shell-design-tag-picker.md)
- [Mokly shell brand](./mokly-shell-brand.md)
- [Embeddable Mokly viewer](./mokly-viewer.md)
- [Shell canvas frames, preview scheme and compact layout](./mokly-shell-device-chrome.md)
- [Frame canvas input](./mokly-frame-canvas-input.md)
- [Shell keys](./mokly-shell-keys.md)
