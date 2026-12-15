# Shell Top Bar In A Desktop Window

This continues the
[shell design contract](./mokly-shell-design.md#consumer-tunable-custom-properties).
It fixes how the top bar behaves in a desktop window without a title bar.

## Moving The Window

In a desktop window without a title bar, the top bar moves the window when
the reader drags it, as a title bar does. A drag moves the window from every
part of the bar that takes no click: the free room between the bar's parts,
the bar's padding, and the room beside a host's window controls. Each control
in the bar takes its press and does not move the window. The whole search
field takes its press, its icon, its key hint and its tag picker included.
Each host slot takes its presses. A part of a host's slot content moves the
window only where the host marks it so.

While the focused skip link shows over the bar, the bar's own room moves no
window, so that the link takes the press. A host's slot content keeps the
region that its host gives it. Where a package surface, such as the focused
skip link or the open compact search, covers host content that the host marks
to move the window, the host turns that mark off. A browser, and a desktop
window that keeps its own title bar, move no window from the bar.

Decision: the package marks the drag area of its own bar, not each host,
because only the package knows which parts of its bar take a click, and its
selectors are not an extension API. A host slot takes its presses by default,
rather than moving the window, because the package does not style host
content, so a host control in a slot would otherwise lose its clicks.
