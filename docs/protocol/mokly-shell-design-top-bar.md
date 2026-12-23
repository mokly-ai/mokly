# Shell Top Bar Design

This continues the [shell design contract](./mokly-shell-design.md#layout). It
fixes the top bar of the shell: its columns and host slots, the Mokly mark,
and the end control. The bar holds no search. The [catalogue search
design](./mokly-shell-design-search.md) places it in the catalogue panel,
because it filters the catalogue.

## Columns And Slots

The top bar is one 48px row, surface background, hairline bottom border, in
three columns. The outer two share the room that the middle one leaves, so the
middle column sits in the centre of the bar. The start column holds the [Mokly
mark](./mokly-shell-brand.md), then an embedded host's start slot, which fills
the rest of the column. The middle column holds an embedded host's centre
slot. The end column holds the end control, then an embedded host's end slot.
The end control is the Auto/Light/Dark Appearance control in the standalone
shell. An embedded root has no end control. An empty slot takes no room. A
centre slot beside an empty start slot takes the free room after the mark
instead, as the [viewer
contract](./mokly-viewer.md#rendered-features-and-slots) says. Decision: the
Canvas order, with the mark first and nothing of the package after it, so that
a host's centre slot can hold the middle of the bar. The standalone bar draws
the mark with the wordmark, and an embedded bar draws the mark alone, because
the host's start slot follows it. Decision: the bar has no menu button,
because the dock's Catalogue opens the catalogue sheet within thumb reach in
the [compact layout](./mokly-shell-device-chrome.md#compact-layout).

The standalone bar carries no preview mode switch; Appearance is the one
setting that belongs there. Decision: the standalone shell keeps Appearance in
its top bar, not in an account menu, because it has no account menu.

## Related Docs

- [Shell design contract](./mokly-shell-design.md)
- [Shell catalogue search design](./mokly-shell-design-search.md)
- [Mokly shell brand](./mokly-shell-brand.md)
- [Embeddable Mokly viewer](./mokly-viewer.md)
- [Shell canvas frames, preview scheme and compact layout](./mokly-shell-device-chrome.md)
