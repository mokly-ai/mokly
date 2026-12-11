# Product Mockups: Viewer Presence

This inventory is part of [Product mockups: viewer](./product-mockups-viewer.md).
It lists the drawings of the people who have the project open: their avatars
in the bar, whom the reader follows, a reconnect of the
[live channel](./live-channel.md), and the menus that the people open. Its
paths match the current source and generated catalogue. The parts of presence
on the canvas, the remote cursors, the remote selections and the readers of
each catalogue row, are in the
[Canvas presence inventory](../mokly-shell-canvas-inventory-presence.md#presence).

## Presence

| Path                                              | State                                                              |
| ------------------------------------------------- | ------------------------------------------------------------------ |
| `product/viewer/standalone/presence`              | Two people: Maya Chen has the same screen open                     |
| `product/viewer/standalone/presence/many`         | Seven others: more people than the full bar's stack draws          |
| `product/viewer/standalone/presence/following`    | The reader follows Alex onto pull request #1                       |
| `product/viewer/standalone/presence/reconnecting` | The live channel reconnects                                        |
| `product/viewer/standalone/person-menu`           | Alex's menu with Go to and Follow, open under Alex's avatar        |
| `product/viewer/standalone/person-menu/people`    | The list of people, open under the overflow or the compact control |
| `product/viewer/standalone/person-menu/from-list` | Jordan Lee's menu, which their row opens in the list's place       |

The modules of these screens live under `src/screens/product/viewer/`, and
their entries are `src/entries/product/viewer/standalone/presence.mockup.tsx`
and `person-menu.mockup.tsx`. Each draws the ready viewer, and each is a
screen beside `product/viewer/standalone` with its states as its variants.

The bar shows the other signed-in members who have the project open. A reader
alone, and a reader who is not signed in, sees no people, as
`product/viewer/standalone` draws its bar. A person with many tabs is one
avatar. A person's colour is one of the eight people colours of the Canvas
palette, from their user ID, so two people can share a colour. The drawing of
many people gives its seven others the seven colours that the reader's own
avatar does not use, so the drawings show all eight in both schemes.

The full bar draws the people in its end slot before History, in the order in
which they arrived: three avatars at most, each overlapping the one before it,
and then the count of the rest. An avatar is the person's initials on a circle
of their colour. Its control is named by the person and their place, the
screen and, when it is not the reader's, the reference, such as
`Alex, Home · #1`. The bar keeps its centre in the middle, so the stack takes
twice its width from the centre. While people show, History therefore draws
its clock alone on a bar narrower than 86rem, and a 1280px bar keeps the
pill's reference whole. The compact bar draws one control before More: the
first avatar and the count of the rest, so that a phone's pill keeps its room.

A person's avatar opens their menu: the avatar, the name and the place, then
Go to and Follow. Go to opens the person's place once, and Follow keeps the
reader with the person.
[Live presence](./live-presence.md#go-to-and-follow) says what each does to
the reader's view. The overflow opens the list of the people that the stack
has no room for, and the compact control the list of everyone. With one other
person, the compact control is named by that person and their place, and
opens their menu. A row of the list names a person and their place, and opens
that person's menu in the list's place, under the control that opened the
list. A desktop opens each as a non-modal popover under its control, and draws
that control open. A phone opens each as the panel's bottom sheet, titled with
the person and their place or with People here, whose rows are 44px touch
targets.

While the reader follows somebody, the full bar draws Following and the name,
with Stop, beside the publication pill, after the pill's badges. Decision: the
chip stands beside the pill, not in the end slot, because following moved the
reader to that publication, and because a part in the end slot takes twice its
width from the centre. The compact bar draws one control in place of the
people's control: the avatar in a ring of the person's colour and the close
glyph, with Following between them on a compact bar of at least 30rem. Its
name is Stop following and the person's name. The followed person's avatar in
the stack carries a ring in their colour.
[Live presence](./live-presence.md#go-to-and-follow) says what else stops
following.

While the live channel reconnects, the bar keeps the people that it last knew,
faded and disabled, after the retry glyph, which Reconnecting titles and
assistive technology reads as a status. The bar spends no room on the word,
because a reconnect is brief. Cursors and selections hide meanwhile.
[Live presence](./live-presence.md#reconnect) says when the reconnect shows
and how long the bar keeps the people.

Catalogue-only links below each artboard lead to the menus, to the canonical
viewer that draws the reader alone, and from a menu to what Go to and Follow
open. A row of the list, and Go to and Follow in a person's menu, lead to a
drawing of the same person, or nowhere when no drawing shows that person's
outcome.
