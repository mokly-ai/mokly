# Static Build Safety And Public Files

This document supplements the [static build contract](./mokly-export.md)
with output confinement and ownership reservations.

## Output Ownership And Confinement

The output that `--out` names must be a strict descendant of the repository
root. Both the lexical path and the real path, including the real location of
directories that do not exist yet, must satisfy the confinement rules of this
page. Validate them before creating directories and again before replacing
anything. Reject symlink output entries and escapes through symlink ancestors. A symlinked
ancestor is supported only when its resolved location still satisfies all
repository and source protections. Retargeting that ancestor during the build
cannot redirect installation. `publish` builds into its own private directory
outside the repository; every other rule on this page applies to that
directory too.

Output must neither contain nor be contained by a root directory: the `dir`
of a configured root or the directory of a
[root from `main.*`](./mokly-root-discovery.md#roots-from-main). It must
not contain any resolved entry module or document,
or the directory holding one. It must not contain [inventoried](./mokly-source-protection.md#complete-source-inventory) authoring inputs, the
config, a renderer module, or a consumer package's `package.json`. Reject
repository root, Git metadata, dependency directories, and package runtime
directories as targets. These checks also apply when the requested directory
does not yet exist.

Only `main.*` gives the directories of a root from `main.*`. A build that
[reads `main.*` before discovery](./mokly-storybook-main.md#reads-before-discovery)
first validates everything else and refuses a reserved output, without a write.
Then it runs `main.*`, and it validates the complete boundary before the first
write. An output that changed or moved since its first check fails. So a refusal, a
failed `main.*`, or a cancellation before the reservation leaves no new directory. Two
builds can both run `main.*` before one of them reserves the output. A build
fails when the reservation is held or the output changed. Decision: `main.*` runs
before the reservation, because a reservation writes beside the output, which
can be inside a root that only `main.*` names.

Every regular file path, whether rendered by the build, copied from consumer
public files, or written as metadata, must satisfy the
[single portable-path rule](./mokly-export-ownership.md#file-contract) before it
can enter the inventory. No producer can defer that check to marker writing or
publication.

Accept a missing destination or an empty real directory. A nonempty directory
must have a regular `.mokly-export-artifact` ownership file using the current
[public schema](./mokly-export-ownership.md) and its file inventory.
Reject missing/malformed markers, unexpected files outside the inventory,
unsafe inventory paths, symlink entries, and unsupported versions, including
older marker versions. A regular marker that fails parsing uses
`[mokly/export-invalid] Invalid export ownership inventory: <output>.` This includes
unsupported versions and over-limit marker data. Missing ownership and unsafe
filesystem entries keep their separate errors; no old marker grants adoption.

Treat the marker as public-safe metadata: no absolute checkout paths,
credentials, or timestamps. Never use its strings as unchecked deletion
targets. `build` owns replacement of its recorded output files.

Serialize writers to the same resolved output with an exclusive reservation;
a competing process fails clearly. An abandoned reservation is never silently
stolen. An actionable error identifies it for explicit recovery. Transaction
paths are exact, operation-owned paths, never a broad glob or consumer directory.

Reservations use `.mokly-export-reservations/locks/<output-basename>` beside
the resolved output. Two output paths that the filesystem treats as one
location, through a case or symlink alias, share one reservation. Builds into
distinct destinations never conflict. The internal namespace has a
regular `.owner` containing `mokly-export-reservations-v1` plus a newline and
stays after `build` cleanup. Never put authored files or output directories inside it.
No other build can see a new namespace before it has its `.owner`. A build that
stops while it makes the namespace can leave one directory beside it,
`.mokly-export-reservations-<number>-<number>/`, with at most the same `.owner`
in it. No build uses that directory, so it is safe to delete it. Decision: make the
namespace complete before it gets its name. The adoption of an empty directory of
that name was rejected, because the user can own that directory.
After successful publication, `publish` removes its private directory as a
unit, including this reservation namespace and its lock directory.
Unowned namespaces and symlinked namespace/lock directories are rejected.
The `.mokly-export-transaction` marker records `schemaVersion: 2` and the
output basename, where U+FFFD replaces bytes that are not UTF-8; `stage/` and
`backup/` live inside that reservation.
Only the current reservation namespace participates in writer admission.
An unrelated sibling file cannot claim a build lock. For an abandoned current
reservation, confirm no writer is active and inspect the retained backup before
explicit recovery. `build` and `publish` use the same current ownership marker.
