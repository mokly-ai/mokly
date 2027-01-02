# Git Command Runtime

Status: On Windows, the catalogue does not validate the matched source names below a configured root or `main.*` stories directory of a base commit whose Git name has a part with a drive prefix, such as `specs/c:archive`, yet: the base fails with `config-invalid` before discovery runs. The Windows base names item (`plans/follow-ups/windows-base-names-bypass-the-walk.md`) validates them.

Mokly runs Git with an explicit checkout directory and argument vector. It
starts no shell. It finds the Git program by the
[program lookup rule](./mokly-program-lookup.md), in the `PATH` that the Git
child gets. Standard output and standard error have independent capture
bounds of at most 64 MiB each. Standard error has a 1 MiB bound by default,
even for a small standard output read. An output-limit failure terminates the
owned process tree.

## Child Environment

Ordinary Git commands remove repository and history selection variables:

- `GIT_DIR`, `GIT_WORK_TREE`, `GIT_INDEX_FILE`, and `GIT_COMMON_DIR`;
- `GIT_OBJECT_DIRECTORY` and `GIT_ALTERNATE_OBJECT_DIRECTORIES`;
- `GIT_NAMESPACE` and `GIT_PREFIX`;
- `GIT_SHALLOW_FILE`, `GIT_GRAFT_FILE`, and `GIT_REPLACE_REF_BASE`;
- `GIT_NO_REPLACE_OBJECTS` and `GIT_IMPLICIT_WORK_TREE`.

A command therefore reads the requested checkout and its history even when
Mokly starts inside a Git hook. `GIT_CONFIG_*` variables stay inherited.
This preserves CI overrides such as `safe.directory`. Other environment
values stay inherited. Checkout conversion preserves the user's repository
working-directory context for filters. Converted output stays in memory or in
the staged entry of the [source cache](./mokly-base-cache.md), which is outside
the repository. Mokly converts a batch in a temporary directory of that entry and
then moves each file to its place. On Unix, Mokly creates that directory with mode
0700, so that only its owner can read a batch while it converts. A volume that
ignores Unix modes applies its own mode. Git and LFS downloads retain their normal
object stores. An inherited attribute source cannot replace
the pinned commit's attributes.

## Cancellation And Fetch

Helper-free Git commands own a separate process group. Each request selects
this mode explicitly. Every other command owns the full process tree,
including helpers that start another session. Windows uses an owned job for
both modes. Decision: only helper-free commands use a plain group. Rejected:
one plain group for every command, because a helper can leave its group.

Cancellation requests SIGTERM for the owned process tree, then SIGKILL after
one second if it remains. A command settles after
the process and its pipes close. A Git helper process never outlives its
command. The
[runtime shutdown contract](./mokly-runtime.md#shutdown) owns shutdown order.
Base reads disable Git's lazy fetch while they check object presence. A
promisor remote fetches every missing base object in one bounded request before
the converted read starts. A failed fetch names a recovery `git fetch`
command. Missing objects without a promisor remote retain a typed fetch error.

## File Listings

Mokly lists working-tree files with `git ls-files` for the
[working dependency inputs](./mokly-base-dependencies.md#dependency-identity)
and for the untracked [changed paths](#repository-and-history). It also uses
these listings to check the Git status of working files for
[ignored modules](./mokly-comparison-packages.md#ignored-modules). Under the
[Vite adapter](./mokly-vite-adapter-inputs.md#the-base-side), Mokly lists env
candidates and possible link targets that the index tracks with
`git ls-files --cached`. These listings run with `core.fsmonitor=false`, so
Git starts no file system monitor hook or daemon for them. Other Git commands
keep their monitor setting.

The PostCSS process of a base asks Git itself whether a commit can have a working
tree [file that the base lacks](./mokly-imported-styles-postcss.md#repository-files-that-node-loads-on-a-base).
It runs `git ls-files` and `git rev-parse` without the monitor, a helper, or
a lazy fetch. Each command waits for its result, and the process that starts it
owns it. It removes the variables that the
[child environment](#child-environment) names.

With the monitor disabled and without a promisor remote, a listing starts no
helper and owns a plain group. With a promisor remote, a listing keeps the full
process tree. A listing can read the trees of a sparse index. Mokly disables
lazy fetch for a listing. A Git build that ignores that setting can still fetch
a missing tree.

The status check reads the whole index, but it filters the records while Git
writes them. It keeps only the requested files and the submodules above them.
So the 64 MiB capture bound does not apply to that listing, and an index of
any size gives each status.

Git can spell a file differently from the load. The status check compares
these spellings:

- With `core.precomposeUnicode` on macOS, Git joins each letter with its
  combining marks, in its arguments and in the names that it reads from disk.
  The check matches a record in the stored or in that composed spelling. On
  other systems, or with the setting off, it composes no name.
- A load through a symbolic link can keep a name that differs in case from the
  link on disk. Git applies an ignore rule to the name in its argument, so the
  check asks for the loaded name first and then for the stored name.
- After a rename that changes only the case, the index can keep the old name.
  With `core.ignoreCase` on, a file without a record of its own takes the
  status of the only record that differs from it in case. The same rule holds
  for the submodules above the file. It applies only when the disk opens the
  file by the name of that record. In the last part of a name, Git for Windows
  ignores the case of ASCII letters only, so other letters must match there.

Git for Windows reads a junction as a folder. So a file below a junction has
its own status there. Below a symbolic link, a file has the status of the first
link.

Each status comes with one name for the file, in the spelling of Git. The
`ignored-module` warnings group the loads by that name, so two spellings of one
file give one warning. It shows a loaded spelling, and the spelling of Git when
a load has it.

Two files whose names differ only in case or composition keep their own
status.

The monitor saves these listings no work. Disabling it also makes the plain
group available without a promisor remote, which avoids a fork on Unix.
Commands that attach the untracked cache, such as `git status`, use the
monitor to skip directory reads.

Evidence from the Git 2.49.0 source:

- `ls-files` [starts its directory walk from `DIR_INIT`](https://github.com/git/git/blob/v2.49.0/builtin/ls-files.c#L574).
  [`DIR_INIT` is all zeros](https://github.com/git/git/blob/v2.49.0/dir.h#L360),
  so the walk has no untracked cache.
- `ls-files` [calls `fill_directory`](https://github.com/git/git/blob/v2.49.0/builtin/ls-files.c#L405)
  and never attaches the untracked cache of the index to the walk.
- [`validate_untracked_cache` returns no cache](https://github.com/git/git/blob/v2.49.0/dir.c#L2930-L2931)
  for such a walk. The walk then reads every directory, with or without the
  monitor.
- [`git status` attaches the cache](https://github.com/git/git/blob/v2.49.0/wt-status.c#L801).
  With the cache, the monitor lets Git skip reads of unchanged directories.

A one-time Linux check with Git 2.49.0 used 100,000 untracked files in 1,000
directories, a warmed untracked cache, and a monitor hook. With and without the
monitor, the listing read the same 1,002 directories with 2,004 `getdents64`
calls. Both returned the same 2,700,012 bytes. Over six pairs, the mean time
was 77.84 ms with the monitor and 73.77 ms without it, with a broad spread.
`git status` with the same cache and hook read no directory.

## Repository And History

Before other reads, the configured repository directory must be the Git
checkout root. Both paths are compared in canonical form, so a symlink alias of
the same root is valid. A mismatch keeps both paths in the root error. No Git
command refreshes the index through optional locks.

The comparison base is the merge base of `HEAD` and the commit that
`review.base` names. Mokly pins that object id for the comparison. A
`review.base` value is never read as a Git option. Missing refs retain their
Git failure. Unrelated or shallow histories that cannot prove a common
ancestor return the history failure. Do not use a reflog fork point as a
substitute.

Changed paths compare the pinned base with the working tree, with Git rename
detection. They include committed, indexed and unindexed tracked edits, and
untracked paths that the standard Git ignore rules do not exclude. A rename
keeps its old and new paths and Git's similarity. If only one rename path is
UTF-8, Mokly keeps it as an addition for the destination or a deletion for the
source, and traces the other. An untracked addition never forms a rename.
Changed paths are unique and in lexical POSIX order. Candidate paths retain
nonportable filename characters; they grant no source-read permission.
External diff drivers and textconv filters never run. An indexed deletion
that is also an untracked working file is a modification, because the working
side retains it. Entry move pairing remains under the
[move contract](./mokly-moves.md).

## Tree, Blob, And Source Archive Reads

Repository paths preserve spelling and case. They are UTF-8 POSIX paths
without an absolute prefix, empty or dot segments, or NUL. Colons and literal
backslashes remain ordinary Git name characters; the catalogue validates
matched source names. Untracked directory records and non-UTF-8 candidates
are skipped with a trace diagnostic.
All tree pathspecs are literal. Tree reads are bounded by the command limit
and by independent bounds of 100,000 regular files and 1,000,000 metadata
nodes.

A base file read requires exact regular-file mode in the pinned commit's
tree. A missing path and a nonregular path have distinct errors. Symbolic
links are not followed. Git checkout conversion applies the pinned commit's
attributes with the user's Git configuration, including line endings, built-in
encodings, custom smudge filters, and Git LFS downloads. Conversion may use
the network within its time and byte bounds. The working file
is never compared with the raw pointer blob. Converted bytes stay within the
selected file and batch bounds. Raw source admission also keeps those bounds.
Opaque public resources instead use a streamed SHA-256 digest of their
converted bytes, so the file bound does not apply to them. Standard error
keeps its capture bound. The digest keeps process-tree ownership,
cancellation, and exit validation.
A comparison budget failure makes Changes unavailable with its limit and
requested path; it does not fail the current build.

One Git process converts each bounded batch of base files. A batch returns
the same bytes as the conversion of each file alone. A file larger than the
batch byte bound converts alone. Decision: one process converts a whole batch.
Rejected: one process for each converted file, because process start-up
dominated base preparation.

A source archive contains checkout-converted regular files from the commit.
Extraction checks leaf count and total converted bytes before file writes.
The total converted bytes are a disk bound, which base extraction sets from
the source cache capacity. Extraction preserves executable files and omits links and
submodules. It does not apply archive-only substitutions. If a conversion
filter fails, reaches its time limit, or exceeds a byte bound, that resource is
unavailable with a `base-conversion` warning and independent resources continue.
Each conversion process has a 120-second time limit. When a batch
conversion fails, reaches that limit, or exceeds a byte bound, each of its
files converts again alone, so a file is unavailable only when its own
conversion fails. A file whose own conversion reached the time limit stays
unavailable for the rest of that base preparation, without another attempt. Optional
filter failures also make the resource unavailable; raw fallback bytes are not
valid comparison evidence. Partial archives retain these warnings and do not
become reusable cache entries.
The destination must not exist. A partial extraction is removed on failure.
Git metadata directories are never extracted. A name unsupported by the host
is skipped with a trace: Windows cannot store colon or backslash names,
reserved device names, or names with trailing dots or spaces.

The [base dotenv lookup](./mokly-vite-adapter-inputs.md#the-base-side) and the
[stylesheet lookup](./mokly-imported-styles.md#roots-collection-and-deduplication) of the base side
read committed link targets separately from extraction. A link target comes from
the raw blob of the selected Git tree entry, without checkout conversion. The
stylesheet lookup follows the links as a checkout of the commit does. A link
that leads outside the repository gives no file. A link loop, and a chain with
more links than the host follows, fail as in the working tree.

The [base preparation contract](./mokly-base-preparation.md) owns base source
reads and extraction. The [base cache](./mokly-base-cache.md) owns leases, and
the [dependency contract](./mokly-base-dependencies.md) owns installations.
