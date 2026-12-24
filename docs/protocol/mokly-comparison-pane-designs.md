# Comparison Pane Design References

## Depicted States

The `app/viewer/**` family depicts the pane contract with the
[Changes section](./mokly-changes-controls.md) of the right panel's Browse, in
both viewports and both schemes. Each compare mode applies to every frame of
a [compared row](./mokly-selected-comparisons.md), except Side by side, which
compares the frame that the chips choose; a row that does not compare keeps
its current frames. Links inside every compared frame are inert.

| Entry                                        | State                                                                              |
| -------------------------------------------- | ---------------------------------------------------------------------------------- |
| `app/viewer/changes/current`                 | Current, with the change stepper, the modes and the closed comparison details      |
| `app/viewer/changes/side-by-side`            | Side by side on the frame that the chips choose, two Mobile frames on phones       |
| `app/viewer/changes/overlay`                 | Overlay on every frame                                                             |
| `app/viewer/changes/difference`              | Difference on every frame                                                          |
| `app/viewer/changes/swipe`                   | Swipe, with one divider at the same place on every frame                           |
| `app/viewer/outcomes/added`                  | An added screen, with the change stepper and no Changes section                    |
| `app/viewer/outcomes/moved`                  | A moved screen in Overlay on its Light frames, against its previous path           |
| `app/viewer/flows/tour`                      | A use case, whose Changes section links each changed step and has no compare modes |
| `app/viewer/components/compare`              | A changed component in Overlay on every frame of its variant set                   |
| `app/viewer/components/compare/side-by-side` | Side by side on one frame of the variant set, with a chip for each frame           |
| `app/viewer/components/compare/difference`   | Difference on every frame of the variant set                                       |
| `app/viewer/components/removed/side-by-side` | A removed variant in Side by side, with a message for its missing current side     |
| `app/viewer/components/affected`             | An unmodified screen that a changed component affects, in Side by side             |

Each compared frame shows its documents from their start. A frame scrolls its
own document, so no design draws a scroll position. See
[the shell design](./mokly-shell-design.md#in-place-comparisons) and
[the component design](./mokly-component-design.md) for the complete tables.
