# Static Build Assembly And Installation

Continuation of the [Output Transaction](./mokly-export.md#output-transaction)
of [Static Build](./mokly-export.md).

Every route and resource enters one collision-checked inventory. Each path
must pass the marker's
[portable-path rule](./mokly-export-ownership.md#file-contract) when it
enters. A regular file over 64 MiB fails the build with `export-invalid`. The
[deployment identity](./mokly-export-browser.md#deployment-identity) covers
every file except the marker and the publication metadata that `publish`
declares. The marker hashes the exact final bytes of every file. Before
installation, `build` verifies internal references, ownership, every route
and directory-prefix collision including the marker path, and the complete
local dependency closure. The sidecars stop before installation. Installation
replaces the owned output with rollback protection.

Failure, SIGINT, or SIGTERM before installation restores the captured earlier
output when recovery is safe. A destination recreated during the operation is
preserved beside the retained backup instead of being overwritten. A
post-installation cleanup failure keeps the installed site and names the
remaining recovery paths. The [recovery contract](./mokly-export-recovery.md)
defines captured-backup validation, the commit point, bounded deletion,
restoration conflicts, and the precedence of primary and cleanup errors.
There is no cross-process atomicity guarantee for arbitrary edits to the
repository or to the private reservation namespace.

A non-portable candidate fails with this exact message, where `<path>` is the
path written as a JSON string so that invisible characters are visible and no
file content is exposed:

```text
[mokly/export-invalid] The output path "<path>" is not portable. Rename that file or folder, then build again.
```

JSON permits DEL and the C1 controls as literal characters, so any category
Cc character still present in that string is written as lowercase `\uXXXX`
before it reaches the terminal.
