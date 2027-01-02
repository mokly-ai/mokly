# mokly-git

`mokly-git` runs bounded Git commands for the Mokly core. `Runner` runs one
bounded Git command. `Repository` supplies path queries. `Repositories::open`
returns that interface.

`mokly-platform` supplies process groups, Windows job objects, and the lookup
of the `git` program.
`mokly-compare` reads base sources through this crate. `mokly-publish` checks
the checkout with it.

## Responsibilities

- Run Git with an explicit argument vector and checkout directory.
- Bound captured output on both streams.
- Split path arguments into ordered, bounded batches.
- Preserve binary input, output, and typed process failures.
- Validate the checkout root before resolving a merge base.
- Read changed paths, tree metadata, raw link targets, and checkout-converted source files.
- Extract exact commit sources with the pinned commit's checkout attributes.
- Identify the effective checkout settings of a commit for source cache keys
  and base freshness checks.

## What This Crate Does

`SystemRunner` starts Git without a shell. It finds `git` with
`mokly_platform::programs::find` on the absolute entries of the `PATH` that the
Git child gets, and a missing program fails the start. It removes repository-redirection
environment variables and captures stdout and stderr concurrently. The
[Git command runtime](../../docs/protocol/mokly-git.md) sets the bound of each
stream. A request can set smaller bounds. `stream` passes standard output to a
writer without a bound, and the writer bounds what it keeps. An excessive request fails with
`InvalidOutputLimit` before process setup. Exceeding the selected bound kills
the process tree before returning `OutputLimit`. `run_cancellable` accepts an
explicit cancellation boundary. The runner terminates the process tree,
escalates to a forceful kill, reaps the child, and drains both pipes. Only an
operation that acted on cancellation returns `Cancelled`. Other typed failures
keep their own category.

Each `Request` selects a typed `ProcessMode`. Its default is `FullTree`.
Audited helper-free calls select `PlainGroup`: `rev-parse`, `merge-base`,
`rev-list` with lazy fetch disabled, read-only `config`, `check-attr`,
`ls-tree`, `cat-file blob` for link targets, and the `ls-files` listings. The
tree, link, and file listings select it in repositories without promisor remotes.

The listings find working-path candidates, untracked changed paths, index
membership, and working path statuses. They pass `-c core.fsmonitor=false`, so Git starts no
file system monitor hook or daemon for them. They share a request builder
that selects the override and process mode. The
[file listing rule](../../docs/protocol/mokly-git.md#file-listings) gives the
reason and the Git source evidence.

The runner sets `GIT_OPTIONAL_LOCKS=0` for every command, so `git status` does
not write the index. It sets `GIT_NO_LAZY_FETCH=1` for ordinary commands.
Promisor base reads first list metadata without blob sizes. They fetch missing
requested blobs and attribute files before listing sizes. A Git build that
ignores the lazy-fetch control can still fetch a missing tree during a tree
query or sparse-index listing. So `ls-tree` and the listings keep `FullTree`
when the repository has a promisor remote. `GitRepositories::open` reads
`remote.*.promisor` and `extensions.partialClone` with one plain `config`
command. The opened repository keeps the promisor remotes for its tree reads,
its listings, and its object fetches.

On Unix, the plain group avoids the exec hook that forces a fork of the core.
Every other call keeps the session and Linux subreaper setup, including
filters, fetches, diffs, working-file hashes, and listings in a repository with
a promisor remote. Windows uses the same job setup for both modes. The runner
selects setup from the field without parsing arguments. Both modes keep the
same ownership guard and supervision.

Path batching uses default budgets of 128 path arguments and 16 KiB of
conservative encoded argument cost. A path too large
for one batch fails before any command runs. Empty path input issues no
command. A failed batch stops the sequence. Tree, blob, and source archive
operations build on this boundary.

`GitRepositories::open` compares canonical filesystem identities with Git's
checkout root. `SystemDisk` resolves these identities with `dunce`, so on
Windows they use the plain drive form without `\\?\` when that form can name
the location. The `Repository` trait resolves the configured ref to a commit
before `merge-base`. Changed paths include committed, staged, unstaged, and
untracked paths. Rename records keep Git's previous path and similarity.
Untracked additions never infer a rename.

`Repository::working_path_statuses` classifies a batch of `RepoPath`s, with
one `ClassifiedPath` per input in order. Its `name` is the same for each
spelling that loads one file. Its `status` reports exact tracked files,
untracked and unignored files, ignored files, the directory of an unignored
nested checkout, or the directory of a tracked submodule. It checks the
index for exact entries and gitlinks. It uses bounded `ls-files` queries to
check Git's standard excludes and nested checkout boundaries. A written
path through a symbolic link uses the first link's status. Pass the target
as a separate path to check it. A Windows junction counts as a folder.
Empty input starts no Git command. The index
listing goes through `Runner::stream`, which has no output bound, and the
reader keeps only the records of the requested paths. With `core.ignoreCase`
on, a path without a record costs a second listing, which finds a record in
another case. A path matches in its loaded spelling and in the
[spelling of Git](../../docs/protocol/mokly-git.md#file-listings).

Tree queries use literal pathspecs and NUL records. Requested files and their
ancestor attribute files share a missing-object preflight with lazy fetch
disabled. One serialized `fetch --stdin` request retrieves each missing set
before conversion. Failed fetches name the remote and a recovery command. Tree
listings retain directory and link modes. Regular files and all metadata nodes
have independent count bounds.
`Repository::read_link` reads the raw target of a listed link entry within the
requested byte bound.

Byte reads, extraction, and digests share a commit-pinned `cat-file --filters`
context in the real repository. `--attr-source` selects the base attributes,
also when the caller exports a different `GIT_ATTR_SOURCE`. Relative smudge
commands and relative file reads keep their normal repository context. The
real index and working files stay intact.

A batch of two or more files within 48 MiB converts in one
`cat-file --batch --filters -Z` process. Each input line names a blob and its
path, and a sentinel name follows each file. Git prints the raw blob size in
each header, not the converted size, so the decoder ends each converted file
at the sentinel's `missing` record. The sentinel is random for each batch, so
no file content can predict it. The decoder validates the blob id, the NUL
framing, and the batch byte bound. A read keeps the converted files in memory
within its byte bound. The extraction streams each file into a private
directory beside its destination, and removes that directory after each batch.
On Unix, it asks for mode 0700 for that directory. The converted and the placed
files stay within the byte bound of the extraction together. The caller keeps
the destination outside the repository. A path that starts with a space or a
tab converts alone, because Git strips that whitespace from a batch line. A
single file also converts alone with `--filters`. Every file of a call above
48 MiB streams alone: effective attributes and `core.autocrlf` select raw
`cat-file blob` for a path without conversion and `--filters` for the others.
The byte bound stops the process before more data is written. When a batch
reaches its deadline, its converted files are discarded. Each of its files then
converts again alone with its own deadline, and a failure names its file. A file whose own conversion reaches
its deadline fails at once in each later call of the same repository session.
A store write failure keeps its typed error. A batch that fails or exceeds a bound
returns a typed `Conversion` error, and the extraction and the prefetch
convert its files again one at a time. A deadline and process-tree
cancellation supervise every conversion. Failed optional filters return typed
`Conversion` errors instead of raw fallback bytes. Conversion includes line
endings, encodings, filters, and LFS downloads.

`Repository::source_key` and `Repository::checkout_identity` hash the
effective checkout settings of one commit: the commit, the effective Git
configuration, and the effective attributes of each regular file of the
commit. `source_key` is the source cache key. When a file has a `filter`
attribute, it adds a new salt in each call, so each preparation gets its own
converted files. `checkout_identity` returns a `CheckoutIdentity` without
that salt, so two samples stay equal while the settings stay equal. Without a
`filter` attribute, its `digest` equals the source key. Its `filtered` field
is true when a file has a `filter` attribute. Equal samples of such a commit
do not prove equal bytes, because an external filter can give other bytes
later. A configuration write that converts no file differently, such as a new
upstream, also changes the digest. The
[base cache contract](../../docs/protocol/mokly-base-cache.md#converted-source-identity)
owns the source identity and the filter rule.

The settings read of `source_key` and `checkout_identity` lists the whole tree
with blob sizes. Git prints a size only for a blob that the object store
holds, and `BAD` for a missing blob. So when each blob record has a decimal
size, the read skips the missing-object preflight, because the preflight
could find nothing missing. Any other size runs the preflight, as
`Repository::list` does.

`Repository::fingerprint_extracted` records a `Fingerprint` of each confined
regular file of an extraction: its size, its times, and on Unix its change
time and inode. `Repository::read_extracted` and
`Repository::digest_extracted` read the converted files back with the count
and byte checks and the error kinds of a Git read. A file reads from the
extraction only while it matches its fingerprint before and after the read. A
file that the extraction does not hold, that changed, or that it cannot
read, reads through Git.

Opaque digests stream converted stdout into SHA-256 without a temporary spool.
Working dependency inputs retain Git clean normalization through
`hash-object --stdin-paths`. Extraction moves regular converted files into place in
bounded batches and preserves executable mode. It omits links and submodules.
It checks cancellation before each move. Unsupported host names and
non-UTF-8 candidates are traced and skipped. Archive-only attributes never
change source bytes. A destination must be fresh. A failed extraction removes
its partial directory. Recoverable conversion failures omit individual files
and retain warnings.

The runner writes and closes stdin concurrently with both output readers. It
waits for the child and every pipe before it returns, and it disposes
remaining helpers.

## Quick Start

Construct the runner at the composition root and open a checkout:

```rust
use std::path::Path;
use std::sync::Arc;

use mokly_git::command::Runner;
use mokly_git::control::{SystemClock, Token};
use mokly_git::disk::SystemDisk;
use mokly_git::error::Result;
use mokly_git::identity::ObjectId;
use mokly_git::repository::{GitRepositories, Repositories};
use mokly_git::system::SystemRunner;
use mokly_platform::processes::SystemProcessGroups;

fn merge_base(checkout: &Path) -> Result<ObjectId> {
    let runner: Arc<dyn Runner> = Arc::new(SystemRunner {
        groups: Arc::new(SystemProcessGroups),
        cancellation: Arc::new(Token::default()),
        clock: Arc::new(SystemClock::default()),
    });
    let repositories: &dyn Repositories = &GitRepositories {
        runner,
        disk: Arc::new(SystemDisk),
    };
    repositories.open(checkout)?.merge_base("origin/main")
}
```

Pass the runner as `Arc<dyn Runner>` to consumers. Tests use `unimock` at
this boundary.

## Development

```bash
cargo test -p mokly-git
cargo clippy -p mokly-git --all-targets -- -D warnings
```

Consumers enable the `mock` feature to use every public trait with unimock.
Unit tests assert argument order, budgets, and command counts. Integration
tests execute Git and verify output limits, failed exit statuses, and partial
extraction cleanup after cancellation between two moved files.

### Key Code

- [`src/command.rs`](./src/command.rs) defines `Request`, its `ProcessMode`,
  `Output`, and `Runner`, the boundary for one bounded Git invocation.
- [`src/system.rs`](./src/system.rs) defines `SystemRunner`, the host runner
  that owns the process tree, the cancellation, and the clock.
  [`src/system_command.rs`](./src/system_command.rs) defines `git_command`,
  which finds `git` and builds its command with the child environment.
- [`src/control.rs`](./src/control.rs) defines the `Cancellation` and `Clock`
  traits and their host types `Token` and `SystemClock`.
- [`src/batches.rs`](./src/batches.rs) provides `split`, which splits path
  arguments into ordered, bounded batches.
- [`src/repository.rs`](./src/repository.rs) defines `Repositories`,
  `GitRepositories`, `Repository`, and `WorkingPathStatus`. They validate a
  checkout and read merge bases, changed paths, path statuses, trees, blobs,
  and archives.
  [`src/repository_access.rs`](./src/repository_access.rs) implements
  `Repository` for the checkout that `GitRepositories::open` returns.
- The private [`src/working_path_status.rs`](./src/working_path_status.rs)
  gives each path its status. [`src/path_spellings.rs`](./src/path_spellings.rs)
  finds the spellings of each path, with the stored names of
  [`src/stored_names.rs`](./src/stored_names.rs) and the composed names of
  [`src/composed_names.rs`](./src/composed_names.rs).
  [`src/index_paths.rs`](./src/index_paths.rs) filters the index records, and
  [`src/index_case.rs`](./src/index_case.rs) finds the only record that differs
  from a path in case.
- [`src/source_key.rs`](./src/source_key.rs) defines `CheckoutIdentity`, and
  derives the source key and the checkout identity from one hash of the
  checkout settings.
- [`src/disk.rs`](./src/disk.rs) defines `Disk`, its host type `SystemDisk`,
  and `Archive`, the filesystem boundary for the checkout root, working reads,
  confined digests, and extraction.
- [`src/extracted.rs`](./src/extracted.rs) defines `ExtractedFiles` and reads
  and hashes the converted files of an extraction, with Git for the files
  that it lacks, that changed, or that it cannot read.
  [`src/fingerprint.rs`](./src/fingerprint.rs) defines `Fingerprint` and the
  checked reads.
- [`src/checkout.rs`](./src/checkout.rs) defines `Checkout`, the converted
  files of one batch. [`src/checkout_batch.rs`](./src/checkout_batch.rs) builds
  the filtered batch request, [`src/nonce.rs`](./src/nonce.rs) makes its random
  sentinel and the salt of the source key, and
  [`src/checkout_output.rs`](./src/checkout_output.rs) defines `BatchSink`,
  the decoder that splits its output at the sentinel records.
  [`src/checkout_files.rs`](./src/checkout_files.rs) defines `BatchFiles`, with
  `MemoryFiles` for reads and `DirectoryFiles` for the extraction.
- [`src/tree.rs`](./src/tree.rs) and [`src/changes.rs`](./src/changes.rs)
  define the tree `Entry` and `Limits` records and the changed-path `Change`
  records.
- [`src/error.rs`](./src/error.rs) defines `Error`, the typed failure of every
  Git operation.

### Related Docs

- [Git command runtime](../../docs/protocol/mokly-git.md).
- [Program lookup](../../docs/protocol/mokly-program-lookup.md).
- [Runtime](../../docs/protocol/mokly-runtime.md).
- [Comparison](../../docs/protocol/mokly-comparison.md).
- [Base preparation](../../docs/protocol/mokly-base-preparation.md).
- [Base cache](../../docs/protocol/mokly-base-cache.md).
- [Rust core architecture](../../docs/architecture/rust-core.md).
