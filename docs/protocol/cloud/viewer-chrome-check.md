# Viewer Chrome: Check Slot

Status: The check card's moved line is not built yet. The check card's moved line item (`plans/follow-ups/check-card-moved-line.md`) builds it.

This is the check sub-contract of [Viewer chrome](./viewer-chrome.md#slot-inventory).

## Check Slot

The Changes section of the package's Browse tab holds one host slot,
`changesStart`, between its heading and the compare modes, as [Changes screen
controls](../mokly-changes-controls.md#changes-section) defines. The slot shows
only on an entry that has the section. Cloud fills it with the check card of a
pull request's publication: the Mokly check that [Changes
check](./changes-check.md#result) posts for that publication. A branch's
publication leaves the slot empty. The card shows the success glyph, the
check's name, Mokly, and the count lines of the check's summary, without its
View Changes link, because the card already stands with the changes of the
shown entry. Its foot links the pull request's checks on GitHub with the
number and title, and carries the external glyph, because it leaves the app; the
bar already links the pull request itself, and the card's look is in
[Composition](#composition). Decision: the check fills a host slot inside the
package's Changes section, not a cloud panel in `sidePanel`, because a cloud
panel beside the package's section would copy it, and the cloud never
reimplements Browse or Changes.

## Composition

The Mokly check in the Changes section's check slot: one card with a hairline
and the 10px medium radius. Its result row, padded 12px, sets the success
glyph, a tick in a circle filled with `signalFill` and the tick in
`onSignalFill`, level with the check's name, Mokly, in 13px semibold ink, with
the summary's count lines beneath it in 12px secondary ink. Its foot, under a
hairline, is the link to the pull request's checks on GitHub: a 44px row on
`surfaceMuted` holding the pull request glyph, the number and title on one line
cut with an ellipsis, and the external glyph, in 12px secondary ink that turns
to ink on hover.
