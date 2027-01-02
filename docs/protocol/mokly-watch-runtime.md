# Watch Runtime And Recovery

Status: Under the Vite adapter, a new file at the `exports` target of the Storybook framework package starts no fresh attempt during a failed build, until the framework target item (`plans/follow-ups/vite-framework-export-target-not-watched.md`) adds its watch. On Linux and macOS, a child process that started its own session can survive the clean exit of its sidecar, until the detached child item (`plans/follow-ups/detached-child-survives-clean-sidecar-exit.md`) decides how Mokly ends it.

Continuation of [Watched Catalogue Development](./mokly-watch.md).

## Actions And Coalescing

Watch actions execute serially through one queue. Notifications are debounced by `watch.debounceMs`
of the [configuration contract](./mokly-configuration.md), and the changes that arrive during an
active action are coalesced by impact before the next action starts, so two rebuilds cannot race to
replace the catalogue model. The actions are, from least to most impact, `reload`, `rebuild`, and
`config`; a burst takes the strongest action and keeps every observed candidate path for the
terminal line. Access-only notifications schedule no action. Values above one day for
`watch.debounceMs` use a one-day delay without panicking. Negative values use zero. The `r` shortcut
of the [terminal output contract](./mokly-terminal-output.md#interactive-controls) enqueues a
`rebuild` through the same queue. Shutdown stops the queue first.

## Rebuilds

A rebuild recomputes the graph nodes whose keys moved, re-runs discovery when the file set changed,
and validates the candidate catalogue model. A valid candidate is adopted in one step with its
documents: the model, the route set, and the cache entries of the moved nodes replace the old ones
together, and one revision is published. A failed candidate keeps the last-good model, route set,
cache, and comparison evidence serving; the error is reported through the watch failure line and the
[build state](./mokly-serve-build-state.md#rebuilds) of Serve. After a failed attempt, a
regular-file event in any watched, non-denied directory starts a fresh attempt. This includes a
newly created import target that the accepted inventory does not name.

After these failures, Serve also watches the files that the failed step read or
looked for:

- The JavaScript bundle fails, or its modules fail to evaluate. The files are the
  modules of the bundle and each path that can give a missing import a target.
  Under the Vite adapter, they are the files that the setup and the modules read
  and those that a plugin reported.
- A later step rejects a good bundle, such as the validation of the catalogue or a page
  whose renderer did not compile. The files are those of the bundle, also each path that
  can give a missing import of that renderer a target, and those of the failed step.
- A stylesheet import or asset finds no file, or a stylesheet fails to transform.
  The files are those of the compile of that stylesheet. Under the Vite adapter,
  they include the files that the setup read.
- The PostCSS module fails to load, a plugin fails, or a later step rejects its result.
  The files are the repository modules of the plugins, the files that the plugins read or
  reported, and the missing file that a failed read names. When the bytes of such a file changed
  after a plugin read them, or the file is gone, the change counts as one during the failed attempt. Serve also
  watches each existing folder that the plugins reported, with the pattern of the report.
- A [required read of `main.*`](./mokly-storybook-main.md#failures) or a framework lookup fails. The files are the [inputs](./mokly-storybook-main.md#inputs) of that read.
- A setting names a file, a package root, or its `package.json`, and nothing exists
  at that path. The file is that path, and its real path behind a linked folder. The target of a [link that leads nowhere](./mokly-watch-denial.md#links-without-a-target) counts too.

So a new target starts a fresh attempt also in a folder that did not exist, in an unwatched
folder, and in a package that was not installed, and so does a repair of a file that no good
candidate used, or a new file that the pattern of a reported folder takes. In a folder that only
these files bring into the watch, another file starts no attempt, because a failed plugin can write
there. The [watch denial rules](./mokly-watch-denial.md) apply to these files as to every exact
input. The files and folders of a later failure of this list replace them, another
failure keeps them, and the next adopted candidate ends their watch. When a
Vite bundle or a Vite stylesheet finds no file for an import of a path, Serve
watches the paths that Vite can use for it, with the extensions and the aliases of
the Vite setup. The same rule holds for a file that Vite selects and that does not exist, such as the
target of a package export. Serve does not watch the paths for a package that is not
installed, a `#` import, or a target of a project plugin.
Decision: a file that a failed plugin run also writes gets a watch too, because Serve
cannot tell the write from a correction that a person saves during the attempt. The
limits below end the attempts that such writes start. Rejected: no watch for a file that
changed during the attempt, because Serve then misses that correction and each later one.

A failed attempt can also write files itself, in a plugin or a module. An
[expected write](#changes-during-a-vite-request) starts no attempt. Any other input of
the last good candidate always starts the next attempt, and so does a file that
changes after the failure. Another file or folder that changed during the failed attempt
starts one attempt. It starts no second one while the text of the failure stays the same and
no other change starts an attempt. So Serve stops after the same failure twice. When
the same failure creates a file with a new name each time, and does not name it, Serve stops
after the third failure. When the text of the failure or the file that it names is new each
time, Serve stops after the tenth failure. An input of the last good candidate, and a file that
changes after the failure, start these counts again. A plugin can set the modification
time of a file. So Serve reads the change time on Linux and macOS. Windows gives only the
modification time. There Serve counts each change that it sees in its first look after an
attempt as one of the attempt.
Decision: a file that a person saves during a failed attempt starts an attempt too,
because Serve cannot tell it from a file that the project writes. The other choice,
to ignore each such file, misses the repair.
Decision: the watch ends with the next good candidate, because the inputs of that candidate
name each file that its imports use. Rejected: a permanent watch, which grows with every misspelled import.

Warning scopes follow the [watched Serve generations](./mokly-build-warnings.md#watched-serve-generations) rule: an attempt starts a new scope, a failed attempt flushes only its own
warnings before its failure line, and late warnings of a superseded attempt
are dropped.

## Moved Folders

A folder that appears, disappears, or gets another name at a watch root or above
one starts the action of that root, also when no input lies below it. The watch
roots are the source roots, the PostCSS directories, and the folders of the watch
rules. A new mode, owner, or time of a folder starts no action. When it follows a move
of the same folder in one burst, the move still counts.

A symbolic link inside the repository can lead to the folder of a watch rule. Serve
then watches the real folder too, also when that folder appears later. A change in it, or
a move of it or of a folder above it, starts the action of the rule. The rule matches the
written path, and the terminal line names that path. A rule never watches the default
output directory `mokly-static` through a link.

A plugin can move such a folder in each compile, and a person can move it while a rebuild runs.
Serve cannot tell the two apart. So the first move of a folder during a rebuild starts the next
rebuild. A later move of the same folder during a rebuild starts none, unless the platform also
reports a change of the root itself. A move outside a rebuild always starts one. The same limit
holds for three other changes during a rebuild. The first is a move that a new mode, owner, or time
of the folder hides, for each watch root. The second is a change that Serve sees only at the real
folder of a rule, for each rule folder. The third is a write in a folder that Serve sees only
because it found one of these moves, for each watch root. The third limit ends when the platform
names a later move of the folder or of one above it. For a new folder, it also ends with the next
named change of any watched folder. The first limit does not hold for a folder above a used file
when the platform names the new mode, owner, or time. Each kind of change counts by itself. The
times that a plugin gives to its files do not matter for these three, but a file time ahead of the
clock always counts as one during a rebuild. After a failed attempt, the rules of
[Rebuilds](#rebuilds) apply too, and a file beside the real folder of a rule starts no attempt.
A failed attempt can report a folder that had no watch. When another folder or link takes the place
of that folder, or of one above it, during the attempt, Serve starts one more attempt. A later one
at the same place starts none, because a plugin can replace its folder in each run. Serve compares
the change time of the new folder and the modification time of its parent with the attempt. Windows
gives only the second time, so there another change of the names beside the folder counts too.
Decision: the first move counts as an edit. Rejected: each move counts as an edit,
because such a plugin then starts rebuilds without end when Serve cannot reuse its
stylesheet. Rejected: no move during a rebuild counts, because Serve then misses the
move of a person.

## Changes During A Vite Request

Vite and its plugins keep four kinds of file in memory: a file that a plugin transforms with
`transformRequest`, with the files that the plugins report for it, a file whose compiler options
an imported workspace package uses, a [file that a plugin loads through
Node](./mokly-vite-adapter-setups.md#files-that-a-plugin-loads-through-node), and a [file that a
setup finds](./mokly-vite-adapter-setups.md#files-that-a-setup-finds-with-requireresolve). Such a
file can change while a `bundle` or `transformViteCss` request runs. A person can save it, or a
plugin can write it each time. Mokly cannot see who did it, so the earlier requests decide.

- The first change counts as an edit. The request reports the state that it read, so Serve builds
  again. A new process answers the next request in place of one that keeps the earlier state.
- A change is an expected write when the last `bundle` request, or the last request for the same
  stylesheet, also changed the file. It is one too when the last request of another kind made an
  expected write to the file. The file then takes its state at the end of the request. No rebuild
  follows, and the process stays. Vite reads a file of `transformRequest` again for the next
  request. Another process that keeps an earlier state takes the state that the write left. When a
  module of the last bundle also uses the file, a write in a stylesheet request changes an input
  of that bundle. So Serve builds again in a new process.
- Two requests of one build can each make an expected write to one file. The kept result of a
  stylesheet that makes such writes then takes the state that a later expected write left, and the
  stylesheet does not compile again. After any other change to the file, such as a save, it
  compiles again. So does a stylesheet that only reads the file.
- A failed request follows the same rule. An expected write starts no next attempt, because each
  attempt would write the file and fail again.
- A plugin's own write to a file that it reported before for a module of `transformRequest` is no
  edit. The request leaves the file out of its inputs, and no rebuild starts.

The [`expectedWrites`](../../packages/mokly/src/generated/sidecar/ExpectedWrites.ts) field of a
request names these files, and `changedLayouts` of its reply gives each changed file with its
state at the end. A side that Serve does not watch sends no `expectedWrites`, and each file takes
its state at the end, because no rebuild follows.

The second save of a person who saves the same file during two equal requests in a row counts as
an expected write too. For a file of `transformRequest`, the save shows with the next edit of the
stylesheet, and Serve sees no later save of the file until then. For a compiler option, Vite keeps
the earlier option until the next save of its file. For another file that decides the layout of a
workspace package, each stylesheet that writes the file shows the save with its next edit. A
plugin that keeps text in memory can also show the earlier text then.

Decision: the earlier requests decide. Rejected: each change counts as an edit, because a plugin
that writes the file then starts a new process and a rebuild without end. Rejected: each change
counts as a write of a plugin, because Serve then does not show a save.

## Configuration Changes

A configuration change is a change of the configuration file or of an
[input](./mokly-storybook-main.md#inputs) of a read of `main.*` before
discovery. A [write of `main.*` itself](./mokly-storybook-main.md#files-that-a-load-changes) has its
own limits. On a configuration change, Serve loads and validates the candidate
configuration, runs each read of `main.*` before discovery again,
re-runs discovery, builds a replacement watcher over the new watch set and
waits for its readiness, and validates the candidate catalogue model. It then
adopts the configuration, the watcher, and the model in one step, closes the
old watcher, and publishes a revision. A load, readiness, or
validation failure keeps the old configuration, watcher, and model. A changed
renderer module or module resolution setting produces a new bundle
generation; the old generation is disposed after adoption. An explicit CLI
`--base` stays pinned across reloads; without one, the adopted
configuration's `review.base` applies. The port never changes. `repoRoot`
belongs to the running pool. A candidate that changes it fails with a typed
restart diagnostic before evaluating modules. Sidecar count and timeout are
process options fixed at startup; they are not configuration fields. The accepted
configuration, observer, and model continue serving until Serve restarts.

## Resource Watches

The referenced closure of every composed document feeds the resource watch
set. A rendered document adds its closure as soon as it renders, even when
the background pass has not finished, and a replaced catalogue state replaces
the whole set. Missing or invalid paths and their
last-known descendants stay observable until repaired or unreferenced; a
repaired dangling alias restores later edits. A changed resource clears the
resource evidence of the documents that reference it and recomputes them; it
never blocks a rebuild or comparison invalidation.

## Git Observation

Watched Serve polls the resolved `HEAD` and base commits once per second;
Git resolves symbolic refs, worktrees, and packed refs. When either tip moves, Serve resolves their merge base again.
An equal merge base keeps the published Changes state. A moved merge base
releases the kept base of the
[base lifetime rule](./mokly-base-preparation.md#serve-base-lifetime), clears the Changes evidence, reclassifies
from the render cache without re-rendering the head side, renders the base
views whose commit changed, and publishes the result as a revision; the
terminal reports `comparing again`. Replacement and shutdown cancel active
ref reads and discard their results. Git commands follow the cancellation and
output bounds of the [Git runtime](./mokly-git.md). A late result cannot
publish a stale classification: every terminal status uses the same sequence
check as the result, including a background render failure.

## Publication And Adoption

Each completed action publishes one state under the
[Serve update rules](./mokly-shell-delivery.md#updates-in-serve). Browser
state such as search, filter, disclosure, scroll, and temporary prop edits
survives every publication of the same server process. A publication marks the comparison
generations of the superseded state stale before the event is sent, and an
open comparison returns to Current; the next explicit selection captures a
new generation. A filesystem edit made of several operations can publish an
intermediate state; a higher revision proves one completed action, not the
completion of every operation a caller groups into one edit.

## Shutdown

Shutdown follows the [runtime order](./mokly-runtime.md#shutdown), including
before readiness. A stopped process never reports readiness. The active observer
closes in the watcher step. An unadopted candidate drops when cancellation drains its
preparation in the work step. The listener stays reserved until the sidecars end. No later
action starts. No orphan process survives normal shutdown, failed startup, or interruption,
and the port is reusable afterwards.

## Terminal Presentation

In rich mode the [terminal reporter](./mokly-terminal-output.md#serve-layout)
presents the catalogue-ready, Changes, rebuild, reload, configuration, Git
refresh, and failure boundaries as lifecycle or change lines. The presentation
adds no watch action. Candidate paths accumulate across a coalesced burst and
the completed line names up to three.

See [the catalogue runtime](./mokly-runtime.md) and [Changes](./mokly-changes.md).
