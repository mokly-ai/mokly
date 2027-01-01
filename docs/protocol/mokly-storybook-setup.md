# Storybook Story Setup

Status: The changes of a `beforeAll` hook that returns no cleanup, that throws after it made them, or whose cleanup throws partway stay in the renders of other folders of the same sidecar. The setup failure process item (`plans/follow-ups/storybook-setup-failure-process-replacement.md`) decides how the sidecar drops them. The sidecar also composes the stories of a file for `describe` without the setup of its folder yet, so the saved props of a story can miss the changes of its setup, or hold the changes of another setup that the sidecar left active. The setup before describe item (`plans/follow-ups/storybook-setup-before-describe.md`) decides when the setup runs. The `storybook-parameter-ignored` warning names a component entry with the `entry` subject, not the `component` subject that the warning record gives. The warning subject item (`plans/follow-ups/warning-subject-type-picked-by-hand.md`) changes it.

This page continues the [Storybook stories contract](./mokly-storybook.md). It
defines how the sidecar sets up each story render, and the globals that each
view gives a story.

## Setup Before Render

Before each story render, the sidecar runs the story's loaders and
`beforeEach` hooks, as Storybook's portable stories do. The render receives
the loaded data. Loaders and `beforeEach` hooks get the same args as
[the render](./mokly-storybook.md#the-entry-and-its-variants). A data arg that the render request
leaves out is not in their args. A change that a loader or a hook makes to the
args reaches the decorators and the render, as in Storybook's own preview.

Decision: loaders, `beforeEach` hooks, and the render get the same args, so
that loaded data and hook state match the props of the render. Running loaders
and hooks with saved args was rejected, because an edited or unset prop then
keeps its saved value in what they prepare.

Storybook starts the loaders of one level together. When one of them throws, the
story fails at once, and another loader can still run. No later story, screen,
component, or page renders beside that loader. When it still runs at the next
render, a fresh sidecar makes that render, and the earlier sidecar runs no part
of it. The fresh sidecar runs the setup again, and it does not have the module
state that earlier stories left. A loader that ended before the next render
needs no fresh sidecar, so a change that it made stays, as the change of any
other loader does. Mokly follows a loader that returns a plain promise, as each
`async` function does. It does not follow another object with a `then` method, a
promise of a subclass, or the loaders of a story object with an accessor or a
class, because that can change how Storybook reads them.

Decision: the failed story does not wait, and only work that is left costs a
process. Waiting for each loader was rejected, because a loader that waits for a
stopped server then stops the build at the
[render deadline](./mokly-sidecar-lifecycle.md#cancellation-and-timeouts) with
another error. A fresh sidecar after each failed loader was rejected, because
most of them leave no work. To run a story first and keep it only when it fails
for the same reason was rejected, because the story can then run two times.

Each story render runs the cleanups that its own `beforeEach` hooks return. The
sidecar runs them in the reverse order of their hooks, after the markup of the
render is complete. It runs them also when a loader, a `beforeEach` hook, or
the render throws. So when one hook throws, the cleanups of the hooks before it
still run. Each cleanup runs once, also when it or another cleanup throws.

A `beforeEach` cleanup that throws fails its own render. When the render already
failed, it keeps its own error. No `beforeEach` cleanup runs in a later render.
So its error and the state that it undoes stay in its own render.

Decision: each story render runs its own `beforeEach` cleanups. A cleanup
before the next story loads, as in Storybook's own preview, was rejected, also
with one coordinator that orders `beforeEach` and `beforeAll` cleanups. When
such a late cleanup throws, it fails the render of the wrong story. Until it
runs, the state that it undoes stays in later screen and component renders.
Without the coordinator, such a cleanup can also undo a newer `beforeAll` setup.

Each sidecar keeps at most one active setup from a preview's `beforeAll` hook.
A setup belongs to one generation and one
[Storybook folder](./mokly-storybook.md#storybook-folders). Before the sidecar
composes a story, it makes the setup of the story's generation and folder
active, so the composition, the view globals, and `load()` see the setup. When
the active setup belongs to another generation or another folder, the sidecar
runs its cleanup first. Then it runs the `beforeAll` hook of the story's
preview, and that setup becomes the active one. So a sidecar runs the hook of
each folder once for each generation, and again only after the setup of
another generation or folder replaced it. The setup runs each `beforeAll` hook
that Storybook composes for the preview, in Storybook's order, and it keeps the
cleanup that each hook returns. The cleanup of a setup runs these cleanups in
reverse order, each once, also when one of them throws. When a hook throws,
the cleanups of the hooks before it run in the same way. The release of a
generation runs no cleanup. The last setup gets no cleanup when the sidecar
exits. A loader, a hook, a cleanup, or a render that throws fails the render
under the [story failure rules](./mokly-storybook-failures.md#failed-views).
When a `beforeAll` hook throws, it does not run again for that generation and
folder. Each later
story render of that generation and folder fails with its error, and the
active setup stays active. The stories of other folders still render. Mokly
runs no `play` function and no `afterEach` hook.

Decision: Mokly also runs the preview's `beforeAll` hook, as Storybook's test
runners do. Running only the loaders and the `beforeEach` hooks was rejected.
Decision: one setup at a time is active in a sidecar, across generations and
Storybook folders, as in Storybook's own preview after a reload, because a
setup changes globals that the whole process shares. A cleanup when the
sidecar releases a generation was rejected, because two loaded generations
would then keep two setups. One active setup for each folder was rejected,
because the setups of two folders would then share the process globals.

## Globals For Views

Each story render gets the view's viewport, `mobile` or `desktop`, as the
global `moklyViewport`. It gets the view's colour scheme, `light` or `dark`,
as the global `moklyColorScheme`.

A story can have a `mokly` parameter with the fields `colorSchemes`,
`viewports`, and `contentSlots`. `colorSchemes` maps a colour scheme name,
`light` or `dark`, to an object of Storybook globals. `viewports` maps a
viewport name, `mobile` or `desktop`, to an object of Storybook globals. Mokly
reads these two fields from the composed parameters of each story, so the
preview, the meta, and the story can each set or override them. For each view,
Mokly applies these globals over the composed story's globals, the story's own
`globals` included. Before the loaders, the `beforeEach` hooks, and the render
run, it applies them in this order, so that a later item wins:

1. The mapped globals of the view's viewport.
2. The mapped globals of the view's colour scheme.
3. `moklyViewport` and `moklyColorScheme`.

Decision: a `mokly` parameter maps the views to Storybook globals, because
Storybook merges parameters for each story, as Chromatic's modes do.
Documentation alone, detection of `addon-themes`, and a map in
`mokly.config.json` were rejected. One view combines one viewport and one
colour scheme, so both maps apply to it. The mapped globals win over the
story's own `globals`, as the globals of a Chromatic mode do.

`contentSlots` is a boolean, and it is `true` by default. With `false`, each
use that is an instance of the entry gets no implicit slots, under the
[story component use rules](./mokly-story-component-uses.md#content-without-slots).
Mokly then puts no element around the content of such a use. Those rules also
name the Mokly elements that the switch does not remove.
Mokly reads `contentSlots` from the composed parameters of the first included
story, which the parent page renders. So the preview, the meta, and that story
set it for the whole entry, and a value that only another story sets changes
nothing. Decision: one value holds for the whole entry, because a use names
its component, not one story. The other settings of an entry, such as its
tags, also come from the first included story.

Mokly ignores each of these malformed values on its own and uses the valid rest:

| Malformed value                                                    | Path                                      | Reason                  |
| ------------------------------------------------------------------ | ----------------------------------------- | ----------------------- |
| A `mokly` parameter that is not a plain object, such as an array   | `mokly`                                   | `not an object`         |
| A field other than `colorSchemes`, `viewports`, and `contentSlots` | such as `mokly.colourSchemes`             | `unknown field`         |
| A `colorSchemes` or `viewports` value that is not a plain object   | `mokly.colorSchemes` or `mokly.viewports` | `not an object`         |
| A name other than `light` and `dark` in `colorSchemes`             | such as `mokly.colorSchemes.sepia`        | `unknown colour scheme` |
| A name other than `mobile` and `desktop` in `viewports`            | such as `mokly.viewports.tablet`          | `unknown viewport`      |
| A mapped value that is not a plain object                          | such as `mokly.colorSchemes.dark`         | `not an object`         |
| A `contentSlots` value that is not a boolean                       | `mokly.contentSlots`                      | `not a boolean`         |

A `mokly` parameter that is absent or `undefined` is not malformed. An ignored
`contentSlots` value leaves the default `true`. Mokly does not check the
globals inside a mapped object. Each malformed value gives one
`storybook-parameter-ignored` build warning on each story page whose composed
parameters hold it, so a value in the preview gives a warning on each story
page that does not override it. Its subject is the entry of that page, with
the kind that the [warning record](./mokly-build-warnings.md#record) gives its
entry type. Its path is the parent path for the first included story, and the
variant path for each other story. Its message is
`parameter <JSON-quoted-path> is ignored: <reason>`, such as
`parameter "mokly.viewports.tablet" is ignored: unknown viewport`.

Decision: Mokly ignores a malformed value with a warning, because the views
still render, and the parameter belongs to Mokly. A silent ignore was
rejected, because a typo then shows only as a wrong theme or layout. A failed
render was rejected, because a typo then stops the build. A `MoklyParameter`
type alone was rejected, because Storybook's parameter type accepts any key,
so it helps only files that apply it. An `invalid-field` failure at describe
time was rejected, because one typo then fails the whole build.

## Related Docs

- [Storybook stories](./mokly-storybook.md)
- [Storybook story failures](./mokly-storybook-failures.md)
- [Render sidecar](./mokly-sidecar.md)
- [Build warnings](./mokly-build-warnings.md)
- [Sidecar definition transport](./mokly-sidecar-definitions.md)
