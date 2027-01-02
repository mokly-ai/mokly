# mokly-watch

`mokly-watch` observes catalogue inputs for watched Serve. The CLI combines
its events with manual rebuild requests. `mokly-graph` owns render keys and
`mokly-server` owns atomic publication. Build and publish create no observer.

## Responsibilities

- Compile source, stylesheet, PostCSS, resource, and user-rule inputs.
- Preserve exact required files below denied directory names.
- Prune broad traversal without following directory symlinks.
- Keep the latest event for each path and the strongest action for a burst.
- Attach native watches before consumer modules run.
- Close every watch at shutdown.

## What This Crate Does

`Plan` classifies events and exposes effective targets. Source roots and
PostCSS directory recipes observe additions and removals. Required file
ancestors keep atomic saves and missing resources observable. The deepest
explicit root defines the denial boundary. Below it, the plan also leaves
out the reservation folder of a build at any depth. The configuration file and each
local Storybook configuration input of `ResolvedConfig::storybook_inputs` are
exact inputs with the `config` action. A root from `main.*` matches only
stories files.
An ancestor move schedules the strongest action of its required descendants.
A move of a module resolution directory, or of its ancestor, schedules a
rebuild. `Plan::moved` gives the action of a folder that was made, removed, or
renamed at a root or above one. The platform names only that folder, so Serve
takes this action when it is stronger than the one of `classify`.
`Plan::only_leads_to` says whether a folder event matters only for exact inputs
that the caller knows.
`Plan::link_rules` takes the real folder of each rule folder behind a link and
makes it a root with the action of the rule. `Plan::behind_link` gives the match
of the rules for the written path of an event in such a folder, or for a move of
it. Serve finds the real folders, because the plan reads no disk.
`Plan::same_roots` ignores these real folders. A new target of a rule link then
keeps the observer, and Serve does not prepare twice. `Plan::only_linked` names
a directory that only such a link watches, where an unmatched file is no input.
`Plan::targets` names each exact input that the scan of a root does not reach,
such as one in the output directory.
The native observer watches each confined ancestor so repaired directories
remain observable.

`NativeObserver` implements `dyn Observer` over the platform `notify`
backend. It attaches one watch for each directory after a confined walk.
A directory can appear after the walk and before the registration of its
parent, and then no event names it. So the observer looks again below each
directory that it registered, for the roots and for each exact input, until
nothing is new. An exact input whose parent directory existed needs no second
look.
A link can replace a directory in the same time, and the registration follows
the link. So the observer checks the real path of each directory that it
registered. It keeps a directory only when its path leads through no link, or
when it is a root or lies below one and each link is above that root. The real
path of such a root must be in the repository. Only a PostCSS directory can lie
outside it. A batch of its own removes each other watch, and the observer then
drops the pending events that only this watch reported. It keeps them when an
earlier watch of the directory can have reported them.
It replaces the native observer only when effective roots change.
`covers` reports whether its registrations already hold every directory that
the roots of a plan need. Serve uses it to decide whether a candidate with
changed roots must prepare again. `observes` reports whether one directory is
registered, so Serve checks exact files and `Plan::resolution_directories` for
missed changes only where no event could arrive. Exact inputs extend registrations without repeating
the root walk.
`Plan::resolution` adds the resolution files of stylesheets, and the files and
directories of modules. An input outside the repository needs the dependency
folder that admits it, outside the cache locations.
`Plan::block` watches the place of a file that blocks the way to a folder. No
event there has an action. `Plan::replaced` names the blocking files that an
event can have replaced, and Serve then looks for a directory or a link there.

`dyn WatchFactory` and `dyn DirectoryWatch` own native handle creation and
batched updates. Existing paths remain attached. The observer renews replaced
directories: one batch removes the watch and then adds it again.
`NotifyFactory` is the platform `notify` adapter. Its handles send each
batch to `update_paths` in one call. When an operation fails, `notify`
returns that operation and the operations that it did not try. The handle
then sends the untried operations in a new call. A failed removal whose
watch or path is gone counts as removed. A failed addition is skipped when
its directory vanished. The error kind or a recheck of source projection
shows that the directory vanished. At the end of the batch, the handle checks
each skipped directory again, and adds it one more time when it is back. For
any other failure, the handle keeps the first error and returns it after the
rest of the batch, together with the additions that have a watch and the
removals that still have one. A failure outside the repository is only a
warning, so the observer keeps those directories. When `notify` names no
failed operation, the handle cannot tell which operations of that call
succeeded. It then tries none of them again and keeps its attachment state
from before that call. It returns the first error, and a later update can try
those operations again.

FSEvents reports a whole tree for each path that it watches, keeps one watch
for each real path, and fails when a process watches some hundred paths. So on
macOS, `NotifyFactory` registers the real path of each directory with a
recursive watch. `notify` then gives FSEvents only the paths that no other
watch covers. The handle reports each event under every attached path of its
directory. It drops the events of the other directories, such as pruned ones,
but no rescan notice. FSEvents names only the highest directory of a move, so
the handle adds each attached directory below it. The results are then the
same as with one watch for each directory. When a link changes during a
registration, the handle registers its new target one time. A removal follows
a link at its path. So the handle keeps an unused watch while its path leads
through a link.

Unspecified directory writes and new metadata of a directory are discarded before
classification. Unknown
platform create and remove kinds use node lookup. An event with the rescan
flag, or with no path, queues a repository-root change and reports one
warning per observer. `close` prevents later attachment. The observer inbox
keeps one latest descriptor per path. When a later change of a path hides a move
of a folder there, `Event::moved` keeps the move, and the next registration renews
the watches of the moved folders. `Kind::Metadata` stays apart from an unspecified
write, because the platform names a new mode, owner, or time of a required folder.
An atomic save also moves its path, so `take` clears the mark where no folder is or was
watched. `Observer::recover` scans for such a hidden move. `Event::source` is `Recovered` for
an event that no watch would give without this recovery. `DirectoryWatch::current` tells
whether a watch still tells of the directory at its path. Access notifications never
schedule work. `Batch` retains every accepted candidate and selects `reload`,
`rebuild`, or `config` in increasing impact order.

The CLI owns debounce, serialized preparation, last-good recovery, and
publication. Changes can observe generation replacement through the shared
server publication boundary. No event grants permission to serve its file.

## Quick Start

Build the packages first, because the `mokly` shim loads the built runtime.
Then run the tests and a watched Serve of the example catalogue:

```bash
npm run build
cargo test -p mokly-watch
npm run dev -- --port 0
```

Construct `NativeObserver` with the initial resolved `Plan` before catalogue
preparation. Call `replace` with validated source and stylesheet inventories.
Call `rescan` after a directory event. Drain events with `take` after `changed`
settles. Stop the action queue before calling `close`.

## Development

```bash
cargo clippy -p mokly-watch --all-targets -- -D warnings
```

Tests use pure plans and captured events. Integration tests use an isolated
directory and assert file changes without elapsed-time assertions.

The [manifest](./Cargo.toml) requires `notify` 9.0.0 or a later 9.x release.
The observer must know about each event that the operating system drops.
Otherwise, Serve misses the change of that event. `notify` 8.2 did not report
two kinds of event loss. On macOS, it dropped a "must scan subdirectories"
event whose path was neither a watched directory nor its child. FSEvents can
report that event at an ancestor of the watched directories. On Windows, it
ignored an overflowed read, which reports zero bytes. On
`ERROR_NOTIFY_ENUM_DIR`, it unwatched the directory and only logged the
error. `notify` 9.0.0 reports both losses as events with the rescan flag. The
observer turns each such event into a repository-root change.

The rescan events are the behaviour of a third-party watcher, so Mokly's
tests do not check them. A read of the source and the tests of `notify` 9.0.0
checked them once. On macOS, its test
`callback_impl_delivers_rescan_for_ancestor_recovery_paths` covers the first
loss. On Windows, its test `lost_change_details_produce_a_pathless_rescan_event`
covers the second. Read these tests again when `Cargo.lock` moves `notify` to
a later release.

### Key Code

- [`src/plan.rs`](./src/plan.rs) defines `Plan`, which compiles the watch
  inputs, applies the denial rules, and classifies each event into an action.
  [`src/plan/setup.rs`](./src/plan/setup.rs) holds `Plan::new`, which
  compiles the source roots, the exact configuration inputs, and the watch
  rules of one resolved configuration.
  [`src/plan/authored.rs`](./src/plan/authored.rs) holds the actions that the
  source roots and the rules give by themselves.
  [`src/plan/moves.rs`](./src/plan/moves.rs) holds the rules for moved folders
  and blocking files, and [`src/plan/links.rs`](./src/plan/links.rs) holds
  those for rule folders behind a link.
  [`src/plan/templates.rs`](./src/plan/templates.rs) holds the folders that
  template imports read. `Plan::matched_anew` finds an event after which a
  lookup matches other files. A failed watch of such a folder only warns.
  [`src/plan/template_ways.rs`](./src/plan/template_ways.rs) holds the links that
  lead to these folders and to the files in them, the links that lead nowhere, and
  those to a folder that a plugin reported, with the same kind of watch. `Limit` names
  what counts the changes of a way. A way with `Limit::Place` ends at a place that
  needs a file. `Plan::limits` finds such a place, which then is no ancestor of the
  exact inputs below it.
- [`src/observer.rs`](./src/observer.rs) defines `Observer`, the boundary that
  callers use to replace plans, rescan, wait, drain events, and close.
- [`src/native.rs`](./src/native.rs) defines `NativeObserver`, the `Observer`
  implementation over the platform `notify` backend.
  [`src/native/events.rs`](./src/native/events.rs) looks at the path of each raw
  event. [`src/native/moves.rs`](./src/native/moves.rs) renews the watches of
  moved folders, and notes which of them need the recovery of a hidden move.
  [`src/native/registration.rs`](./src/native/registration.rs) gives the watcher
  the directories of a plan, and those that only template imports need last.
- [`src/backend.rs`](./src/backend.rs) defines `WatchFactory` and
  `DirectoryWatch`, which own native handle creation and batched updates,
  and their platform `notify` adapter `NotifyFactory`.
- [`src/event.rs`](./src/event.rs) defines `Event`, `Action`, and `Batch`,
  which keep the latest event per path and the strongest queued action.

### Related Docs

- [Watch inputs](../../docs/protocol/mokly-watch.md).
- [Watch runtime](../../docs/protocol/mokly-watch-runtime.md).
- [Render graph](../../docs/architecture/rust-core.md#render-graph).
