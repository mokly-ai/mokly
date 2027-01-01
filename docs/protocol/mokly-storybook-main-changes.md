# Changes By Storybook Main Files

Status: When a load removes the folder that holds a file at the limit, Serve forgets the count of the file, so the file can start up to ten more rebuilds when it comes back, until the removed folder item (`plans/follow-ups/serve-loses-the-limit-of-a-file-below-a-removed-folder.md`) keeps the count.

This page continues the [main file contract](./mokly-storybook-main.md). Its
rules for [files that a load changes](./mokly-storybook-main.md#files-that-a-load-changes)
tell a write of a load from an edit. This page says which changes a load of
`main.*` names for these rules, and what a write is for a folder and for a
link.

## Files

Mokly sees the files that the thread of the load changes through Node's `fs`
module. When the load runs a process or another thread, each input that changed
since the start of the load counts as changed by the load. For a call that
takes a path, Mokly takes the state of the file directly after the call. For a
change of a folder, it takes the state of each file below it that the load read
before, and of another file there when the load first reads it. So a save of a
person after that call is an edit. For a stream, a file descriptor, a process,
or another thread, Mokly takes the state at the end of the load. So a save
after such a write and before the end of the load counts as a write of the
load. Below the limit of ten, it still starts the next rebuild. A process that
writes after the end of its load makes an edit.

## Folders And Links

A load can also remove a folder, make it again, and write into it. So each load
names each folder that it made or moved, with the names that it left there, and
each path that it removed. An event of such a folder is a write of the load
while the folder holds exactly these names and each path below it is as the load
left it. The rules for files hold for the folder as a whole, so one that changes
in each load starts no rebuild after ten. After a failed rebuild, it starts one
more. Each other change below it is an edit.

A load can make a link to a folder again, or a link that leads nowhere. It
names the target of the link and the folder behind it. An event of the link is
a write of the load while the link has that target and leads to that folder.
The next load can make the folder behind the link again too, and then the new
folder is no edit. The rules for files hold for the target of the link in place
of the content of a file.

Decision: the names in a folder and the paths below it tell a write of the load
from an edit. Rejected: a folder event starts nothing while each known file
below the folder is unchanged, because Serve then misses a new file and a moved
folder. Rejected: a link is the same while its target is, because Serve then
misses a new folder behind it.

## Removed Paths

Serve remembers what a load left at each path that it changed. It forgets a path
that a load removed when the loads of ten rebuilds in a row neither read nor
changed it and its [count](./mokly-storybook-main.md#files-that-a-load-changes)
is zero. So a path at the limit stays there when it comes back. A later event of
a forgotten path follows the rules for a path that no load changed. Rejected:
Serve forgets the path at once, because the events of the removal come after the
load.

## Processes And Threads

Mokly sees no call of a process or another thread that the load starts. In
Serve, it compares the folders of the source roots directly before the first
start with those at the end of the load. So the load also names these changes
there, also when it read none of the paths:

- A folder that was made again, with each path below it. This includes a folder
  that holds a source root.
- A path that appeared, left, or got another file in its place.
- A link on the way to a source root.

A path that came and went during the load starts no rebuild, unless something
else than a load changed the names in its folder before the load. Then it
starts the next rebuild, up to the limit of ten. After a failed rebuild, it
starts one more.

A process or a thread can also write into a file and leave the file in its
place, or change a path outside the source roots, such as a file of a watch rule
or an imported file. The load sees such a change at a path that it read and at
each path that changed lately. So Serve takes the first such change as an edit
and names its path for the next loads. Each of these loads compares the path
with its state directly before the first process or thread, and the change is
then a write of the load. The rules for files, folders, and links hold for it.
Serve names the path until ten rebuilds in a row left it alone.

- For a file, the load compares its place, its state, and its change time. A
  file with an equal state and change time did not change.
- For a folder, it compares the folder and the names in it. A folder that was
  made again gives each path below it.
- For each such path outside the source roots, it also compares the folder that
  holds the path: a name that appeared, left, or came and went there, but not a
  new folder.

A save of a person after the end of the load leaves another state than the load
left, so it is an edit. A save before the load is an edit too, unless the
process writes over it. The rebuild of that load then already shows what the
process made of it. The rule compares no time with a clock. So a clock that
jumps, a file system with coarse times, and a process that outlives its load
hide no save. A program that writes a text of equal length and sets each time of
the file back hides its own write only on Windows, where a program can set the
change time too. Serve then takes the change as an edit.

The load looks at no folder outside the repository, also not behind a link. When
a load changed more paths than one message to the core can hold, Serve takes
each of its changes as an edit.

Decision: a load compares folders and their names. Rejected: it compares the
state of each file in the source roots, because this takes more than a tenth of
the time of a rebuild with 20,000 files. Rejected: a load waits for a process
that outlives it, because the process can run for as long as Serve does.

Decision: Serve names the paths that had an event. Rejected: each change whose
time lies between the start and the end of a load is a write of the load,
because a clock can jump, a network folder can keep whole seconds, and Windows
gives no change time that a program cannot set.

## Related Docs

- [Storybook main files](./mokly-storybook-main.md)
- [Watch runtime and recovery](./mokly-watch-runtime.md)
- [Render sidecar](./mokly-sidecar.md)
