# mokly-platform

`mokly-platform` isolates operating-system primitives for the Mokly core.
Use its traits for output transactions, cache locks, child-tree ownership, and
local volume enumeration, and its `programs` module to find a program that
Mokly starts by name.
`mokly-git`, `mokly-sidecar`, `mokly-compare`, `mokly-cli`, and `mokly-mcp`
own child processes through it. `mokly-git`, `mokly-sidecar`,
`mokly-compare`, and `mokly-cli` find each program that they start by name
through it. `mokly-git` and `mokly-cli` create their private temporary
directories through it. `mokly-static` moves output with its exclusive rename,
and keeps scratch data in its unnamed files.
`mokly-sidecar` lists the local volumes for its capture hint through it.
`mokly-compare` reads the free space of its cache volume through it.
`mokly-cli` turns off transparent huge pages for its process through it. It
depends on no other workspace crate.

## Responsibilities

- Rename files and directories atomically without replacing a destination.
- Acquire nonblocking shared and exclusive file locks with handle-scoped release.
- Create a temporary directory that only the current user can read on Unix.
- Create a scratch file that the system removes with its last handle.
- Own child process trees or plain groups for helper-free commands. On Unix,
  reach descendants through parent links, also in a new session. On Windows,
  own a kill-on-close job object in both modes.
- Find a program by name only on the absolute entries of a search path, with
  the execute check of each platform and the Windows `.exe` and `PATHEXT`
  forms.
- Turn off Linux transparent huge pages for the process, and give a child the
  host setting back when the process turned them off itself.
- Give a Unix child inherited descriptors at fixed numbers, such as the
  DevTools pipes of a browser.
- Flush cache data with a filesystem barrier or plain file synchronization.
- List the local APFS and HFS+ volumes of macOS and the fixed NTFS and ReFS
  volumes of Windows, at most 64, without a write.
- Read the free bytes of the volume that holds a path.
- Tell a Windows junction from a symbolic link.
- Expose typed errors that callers can handle without string matching.

## What This Crate Does

`Rename` uses Linux `renameat2(RENAME_NOREPLACE)`, macOS
`renamex_np(RENAME_EXCL)`, or Windows `MoveFileExW` without replacement flags.
`Locks` uses the standard library's OS-backed shared and exclusive locks.
Shared leases coexist. Exclusive mutation and eviction fail while a lease
is held. Dropping its
guard releases the lock and leaves the lock file intact. The guard unlocks
before it closes the file, so a child process that another thread starts at
that moment cannot keep the lock until its exec.

`ProcessGroups` configures a child before spawn. Immediately after spawn,
`attach` takes the child, creates its ownership guard, and returns a
`ProcessTree` that owns both. The caller takes the pipes before `attach`. A
failed attachment returns an `AttachFailure`, which holds the child and the
cause. No guard exists then. The only way to the child is
`AttachFailure::stop`: it first stops the whole tree with `kill_unattached`,
and then returns an `Unattached` value with the child, the cause, and the
result of the stop. The caller then kills and reaps the child. So no caller
can reap the child of a failed attachment while its descendants still run.
`configure` starts a new Unix session, so the child leads its own group.
On Linux, it also becomes a subreaper, so an orphan inside the owned tree
keeps a parent link to it while it runs. `configure_plain` uses
`Command::process_group(0)` without a `pre_exec` hook for helper-free commands.
The child keeps the parent's session. This permits the standard library's
`posix_spawn` path on macOS and Linux with glibc 2.29 or newer, including a
checkout directory. Both modes use the same `attach` guard.

The guard records the child's identity, its PID and start time, before the
child can be reaped. A reused PID therefore never receives a signal. The
guard records this identity also when the child has already exited. The Linux
and macOS readers of the process table keep an exited process readable until
its parent reaps it.

A Unix stop first sends `SIGSTOP` to the group. It then follows parent links
from the child and from the descendants that an earlier stop found, and stops
each new descendant at once. It sends the requested signal to the group and
to each found descendant, also one in a new session. After `SIGTERM`, it sends
`SIGCONT`, so that their handlers run. The guard keeps the found identities,
so a later `SIGKILL` reaches a descendant whose parent died after the
`SIGTERM`.

macOS can accept a `SIGKILL` directly after the `SIGSTOP` of a process that
just started, and leave the process alive with the signal pending. So each
`SIGKILL` stop on macOS, also the one of `kill_unattached`, then reads the
group members and the found descendants. While one of them lives, the stop
pauses and sends `SIGKILL` to it again by its identity. The first pause lasts
0.1 ms, and each later pause is twice as long. A process that has begun to
exit, a zombie, and a process with a reused PID do not count as alive. After
14 pauses, 1.6 seconds in total, a process that still lives makes the stop
return an error. macOS hides the start time of a process with another
effective user, such as a setuid program. The stop waits for the end of such a
group member, but it cannot repeat the signal to it. The check reaps no
process. Linux ends each process that accepts a `SIGKILL`, so a stop there
makes no check. A `SIGTERM` stop makes no check on any platform, because a
process can handle that signal and run on.

`attach` is the only way to get a host guard, and it never gives the child
back with one. So no caller can reap the root while its guard can still
signal. Callers keep the `ProcessTree` until their last signal. Its `wait` blocks until the child exits and leaves the child
unreaped; on Unix it uses `waitid` with `WNOWAIT`. macOS also reports a
stopped child to that wait, so a stop report leads to a short pause and a new
wait. The unreaped child keeps
its PID, so no new process can take that PID or the group number while the
guard can still signal. The tree reaps the child only when it drops, after
the guard. A child that still runs at that point is reaped on its own thread
when it exits. `kill_root` and `kill_unattached` reach the owned child
directly.

A stop of a reaped child with no kept descendants signals only the group. A
tree that keeps changing ends the search after 64 complete passes, and the
stop then returns an error after it signals what it found. When the process
table cannot be read, the stop still signals the group, and then returns the
error. A missing group or process is already stopped. On macOS, a permission
result counts as stopped only after enumeration confirms no live member. An
unreadable member status keeps the original signal error.

The Windows
implementation starts the child suspended in both modes, attaches a kill-on-close job, and
resumes its primary thread. This keeps descendants inside the job from their
first instruction. It requests a console break for
graceful termination, and terminates the job for forceful cancellation.
`kill_unattached` stops a configured child's tree before its first reap when
attachment fails. On Unix, the unreaped child reserves its PID, so cleanup can
follow its descendants without reading the root identity. On Windows, the
unattached child is suspended and cannot have descendants. The caller owns
shutdown deadlines and pipe draining, and the tree owns the reap.

`huge_pages::turn_off_for_process` turns off transparent huge pages for the
process with the Linux `PR_SET_THP_DISABLE` flag. Call it once at startup,
before any thread starts. It keeps an inherited flag, and it returns and
records whether its own call set the flag.

When that call set the flag, the `configure` hook clears it in the child before
`exec`. The child then starts with the transparent huge page setting of the
host. `keep_host_setting` adds the same reset to a command outside the process
groups, such as a browser. `configure_plain` adds no hook, so a plain-group
child keeps the flag. On other platforms, these functions change nothing.

`descriptors::pass_descriptors` gives a Unix child each descriptor at its
target number, such as the read end of a pipe at 3 and the write end of another
at 4. It first moves each source to a number above every target, with
close-on-exec set, and closes the source. Its `pre_exec` hook then duplicates
each moved copy onto its target. So no duplication replaces a source that a
later one still reads, and a source that already holds its target number still
loses close-on-exec in the child. It refuses a negative or a shared target. The
command owns the moved copies, so the caller drops the command right after the
spawn. The parent then holds no copy of the child's ends, and it reads the end
of a pipe that the child writes when the child exits.
`programs::find` returns the first program of a name on an absolute entry of a
search path, in the order of the entries. It skips each relative or empty
entry, because such an entry resolves in the current folder of the process or
of the child. On Unix, the program is a regular file that the process may
execute, which it checks with `access` through `rustix`. On Windows, it adds
`.exe` to a name with no extension. `programs::resolve` keeps an absolute
path, resolves a relative path with a folder part against a given current
folder, and gives a bare name to `find`. On Windows, `programs::find_launcher`
returns the first `{name}{extension}` file for the extensions of `PATHEXT`, in
their order. Each function returns the error of a missing program when it
finds nothing, so a caller reports it as a failed start. The
[program lookup rule](../../docs/protocol/mokly-program-lookup.md) gives the
requirement.

`Flush` uses one Linux `syncfs` for a filesystem. Its per-file fallback uses
plain Unix `fsync`, which avoids a macOS drive-cache barrier for each data
file. Windows flushes individual files. The `mokly-compare` cache coordinator
publishes its completion receipt only after data synchronization.

`CaptureVolumes::local` lists the volumes whose directory change stamps can
verify a sidecar capture. On macOS, it reads at most 64 mounts with
`getfsstat` and `MNT_NOWAIT`. It keeps each `MNT_LOCAL` mount of type `apfs` or
`hfs`, with the device number of its mount point and its file system type
number. On Windows, it reads at most 64 volumes with `FindFirstVolumeW`. It
keeps each `DRIVE_FIXED` NTFS or ReFS volume, with its serial number and its
mount roots. On Linux, the list is empty, because the sidecar classifies Linux
volumes itself. A failed call leaves a volume out and never fails a compile.

`volumes::free_bytes` makes one system call: `statvfs` on Linux, `statfs` on
macOS, and `GetDiskFreeSpaceExW` on Windows. A write lowers the number by the
space that the volume allocates. So a compressed, a sparse, or a cloned file
lowers it by less than its length. APFS, NTFS, ext4, XFS, tmpfs, and overlayfs
lower it with the write. Btrfs can lower it many seconds later.

`links::is_junction` reads the reparse tag of a path. The standard library calls
a junction a symbolic link, but Git for Windows reads it as a folder. The result
is always false on other platforms.

The FFI is isolated in the Unix modules, the Windows module, the flush module,
the huge page module, the descriptor module, and the volume modules. The
program lookup uses no `unsafe`. Each unsafe call documents its pointer,
handle, process-identity, or thread requirements.

## Quick Start

```rust
use std::path::Path;

use mokly_platform::error::Result;
use mokly_platform::locks::{FileLock, Locks, SystemLocks};

fn hold_lock(path: &Path) -> Result<Box<dyn FileLock>> {
    let locks: &dyn Locks = &SystemLocks;
    locks.try_lock(path)
}
```

The lock stays held until the caller drops the returned guard.

## Development

```bash
cargo test -p mokly-platform
cargo clippy -p mokly-platform --all-targets -- -D warnings
```

Real OS tests live in `tests/` and use isolated temporary directories. On
Linux, `tests/huge_pages_tests.rs` starts real children that read their own
flag from `/proc/self/status`. It checks an inherited flag, a flag that the
process set, a `keep_host_setting` command, and a plain group. The
process-tree tests start real helper processes. They treat a zombie process as
gone. The tests of escaped sessions re-run the test binary as a helper that
calls `setsid()`, because macOS has no `setsid` command. The attachment test
observes the exit of `sh -c 'exit 23'` with `waitid` and `WNOWAIT`, then
attaches to the unreaped child and stops it. The `ProcessTree` tests check that
the root stays unreaped through `wait` and `kill`, and that the drop reaps it.
The `AttachFailure` tests check that `stop` calls `kill_unattached` once and
nothing else, and that the host stop ends a running child before `stop` gives
it back.
`tests/descriptor_tests.rs` passes two pipes to a real `bash` child at two
target numbers. It holds the sources above both targets, on their own
targets, and on each other's target, with close-on-exec set as the standard
library sets it. The test takes each target number from the kernel with one
`fcntl(F_DUPFD_CLOEXEC, 3)` call and then holds it, because a test process can
hold a low number that it did not open. So the targets are 3 and 4 in a
process with only its standard descriptors, and higher in another one, which
`bash` can name. The file has one test, because the test places descriptors
on low numbers of its own process.
`tests/private_directory_tests.rs` runs on each host. It checks the default
temporary folder, a checkout that is that folder, and a checkout that is the
root of the file system and so holds every folder.
`tests/scratch_file_tests.rs` runs on each host. It reads records in another order
than their writes, and checks that the directory lists no entry after the drop.
On Unix, it lists none before the drop too.
`tests/programs_tests.rs` checks the program lookup against real files in
temporary folders, with relative and empty entries in the search path.
Consumers enable the `mock` feature to use every public trait with unimock.
The feature also adds `ProcessTree::into_parts`, which gives back the child and
the guard. Test doubles use it to wrap the host guard, and the guard tests use
it to control the child. Production builds do not enable the feature, so they
cannot call it. The integration tests of this crate enable it through a
dev-dependency on the crate itself.

### Key Code

- [`src/rename.rs`](./src/rename.rs) defines `Rename` and `SystemRename`,
  which move a file or directory only when the destination is absent.
- [`src/locks.rs`](./src/locks.rs) defines `Locks` and `SystemLocks`, which
  acquire nonblocking shared and exclusive `FileLock` guards.
- [`src/private_directory.rs`](./src/private_directory.rs) defines `create`,
  which makes a temporary directory with a new name and, on Unix, mode 0700.
  `create_outside` makes one outside a checkout: in the default temporary
  folder, or on Unix in `/tmp` or `/var/tmp` when that folder is inside the
  checkout. Its `Outside` also gives the temporary folder, for the `TMPDIR` of
  a child program.
- [`src/scratch_file.rs`](./src/scratch_file.rs) defines `ScratchFile`, one file
  of `tempfile_in` that is written and read at given positions, so threads can
  read it at the same time. On Unix, the file has no name. On Windows, it has a
  random name until the value drops.
- [`src/processes.rs`](./src/processes.rs) defines `ProcessGroups` and
  `SystemProcessGroups`. They configure a child before spawn and attach it to
  a `ProcessTree` whose `ProcessGroup` guard terminates or kills the whole
  tree.
- [`src/processes/failure.rs`](./src/processes/failure.rs) defines
  `AttachFailure` and `Unattached`. A failed attachment gives back its child
  only through `stop`, after `kill_unattached`.
- [`src/processes/tree.rs`](./src/processes/tree.rs) defines `ProcessTree`,
  which owns a child and its guard, waits for the exit without a reap, and
  reaps the child after the guard drops. Its `root_killed` tells
  whether a kill of the guard ended the child, and not an exit of its own.
- [`src/programs.rs`](./src/programs.rs) defines `find`, `resolve`, and the
  Windows `find_launcher`, which find a program only on the absolute entries
  of a search path.
- [`src/huge_pages.rs`](./src/huge_pages.rs) defines `turn_off_for_process`,
  which turns off Linux transparent huge pages for the process and records
  whether its call set the flag. Its `keep_host_setting` adds the child reset
  to a command, and the crate-private `reset_in_child` clears that flag in a
  child before `exec`.
- [`src/links.rs`](./src/links.rs) defines `is_junction`.
- [`src/descriptors.rs`](./src/descriptors.rs) defines `pass_descriptors`,
  which moves each source above every target and adds the hook that duplicates
  it onto its target in the child. Its two FFI calls are `fcntl` with
  `F_DUPFD_CLOEXEC` and `dup2`.
- [`src/flush.rs`](./src/flush.rs) defines `Flush` and `SystemFlush`, which
  flush a filesystem, a file, or a directory before a cache entry is published.
- [`src/volumes/mod.rs`](./src/volumes/mod.rs) defines `CaptureVolumes`,
  `SystemCaptureVolumes`, and `LocalVolume`, the bounded list of local volumes
  for the sidecar capture hint, and `free_bytes`.
  [`macos.rs`](./src/volumes/macos.rs) calls `getfsstat` and `statfs`, and
  [`windows.rs`](./src/volumes/windows.rs) enumerates the fixed volumes and
  reads the free space of one volume.
- [`src/error.rs`](./src/error.rs) defines `Error`, the typed failure that
  every trait returns.
- [`src/unix.rs`](./src/unix.rs) starts a Unix session and Linux subreaper in
  `configure`, whose Linux hook also calls `reset_in_child`. It selects a plain
  group in `configure_plain`, and records the child identity in `attach`.
  [`src/windows.rs`](./src/windows.rs) holds the Windows FFI calls.
- [`src/unix_process_tree/group.rs`](./src/unix_process_tree/group.rs)
  defines `UnixGroup`, the Unix `ProcessGroup`. It stops the group, finds the
  descendants, signals them, and keeps their identities for the next stop.
- [`src/unix_process_tree/confirm.rs`](./src/unix_process_tree/confirm.rs)
  defines `confirm_kill`, which repeats a `SIGKILL` while a process lives.
  `FIRST_PAUSE` and `MAX_PAUSES` bound its time.
- [`src/unix_process_tree/walk.rs`](./src/unix_process_tree/walk.rs) defines
  `descendants`, the queue walk. Each pass scans every new descendant in the
  same pass, and `MAX_PASSES` bounds the complete passes at 64.
- [`src/unix_process_table/mod.rs`](./src/unix_process_table/mod.rs) defines
  `ProcessTable`, the boundary that reads a `ProcessIdentity` of PID and start
  time, lists direct children, and signals a confirmed identity.
  [`linux.rs`](./src/unix_process_table/linux.rs) reads
  `/proc/{pid}/task/{tid}/children`, scans `/proc/*/stat` when those files are
  absent, and signals through a pidfd with a `kill` fallback.
  [`macos.rs`](./src/unix_process_table/macos.rs) uses libproc.
- [`src/unix_group_members.rs`](./src/unix_group_members.rs) reads the members
  of a macOS group after a group signal fails with a permission result. With no
  member left, the group counts as stopped. Members that are only exiting need
  no signal. Each other live member is reported with the identity from the
  same process-table read that showed its membership. `classify` turns a failed
  group signal into a `GroupOutcome` from that read. `survivors` reads the
  processes that a `SIGKILL` left alive.
- [`src/unix_process_tree/outcome.rs`](./src/unix_process_tree/outcome.rs)
  defines `GroupOutcome` and `send`, which every group signal goes through.
  macOS refuses a group signal while each member is exiting or still in a
  fork, so `send` signals each reported member by that identity, and a process
  that later reuses the ID gets nothing. `send` skips the members when another
  process now holds the root ID, because the group number may then name a new
  group. A `ProcessTree` keeps the root unreaped, so for its guard no other
  process can hold the root ID. A member that refuses its own signal
  keeps the error, and the other members still get the signal.
- [`tests/process_tree/fixture.rs`](./tests/process_tree/fixture.rs) defines
  `Tree`, which starts a helper process tree for a test and cleans it up.
  [`unix_helpers.rs`](./tests/process_tree/unix_helpers.rs) holds the helper
  roles, and [`unix_status.rs`](./tests/process_tree/unix_status.rs) reads
  process state and treats a zombie as gone.

### Related Docs

- [Rust architecture](../../docs/architecture/rust-core.md).
- [Runtime shutdown](../../docs/protocol/mokly-runtime.md#shutdown).
- [Program lookup](../../docs/protocol/mokly-program-lookup.md).
- [Base install bounds and stops](../../docs/protocol/mokly-base-install-processes.md#bounds-and-stops).
- [Stable capture of the bundle cache](../../docs/protocol/mokly-base-cache.md#stable-capture).
- [Static output recovery](../../docs/protocol/mokly-export-recovery.md).
