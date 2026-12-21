# Base Dependencies

Status: In Serve, a `node_modules` directory that an earlier head state used still counts as used until Serve restarts. Examples are the former discovery directory of a root that now reads `main.*` only for its links, and the directory of a removed package import. The Serve dependency usage item (`plans/follow-ups/serve-keeps-stale-dependency-usage.md`) owns both cases.

This page defines dependency preparation for the [comparison sides](./mokly-comparison.md#sides).
[Base preparation](./mokly-base-preparation.md) owns sources and cancellation.
The [base cache](./mokly-base-cache.md) owns cache bounds, leases, and
completion. [Base install processes](./mokly-base-install-processes.md) owns
the environment, the executables, the bounds, and the stops of each manager.

## Dependency Identity

For JavaScript, the base input set contains every tracked repository package
manifest and lockfile from blobs, including workspace manifests. With pnpm or Yarn lockfiles,
additional manager configuration inputs include `pnpm-workspace.yaml`, `.yarnrc.yml`, `.yarnrc`, and `.npmrc`.
With a Bun lockfile, they include the `bunfig.toml` and `.npmrc` beside it,
in any ASCII letter case,
because Bun reads both from the root that it selects, and a Bun install runs
only in a root that Bun selects as itself.
Npm-only repositories keep manifest and lockfile identity. The working input set
comes from `git ls-files -z --cached --others --exclude-standard`. It does
not walk ignored trees, nested clones or submodules. Dependency trees under
`node_modules` are excluded on both sides. The
[HTML dependency policy](./mokly-comparison.md#html-package-styles) uses exact
governing paths. There is no application-specific list of excluded build
directories.

Each working input must be a confined regular file. A working input whose
bytes equal the base blob bytes has the base identity. Mokly compares the Git
clean identity of every other working input with the corresponding base blob
id. That comparison writes no Git objects. The clean identity applies line
ending and clean-filter conversion. Equal identities use the converted base bytes in the
input set. A changed file or path set differs. Clean normalization is for
dependency identity. Checkout conversion supplies the base render and
resource bytes before dependency selection.

The [repository mapping](./mokly-sidecar-modules.md#source-and-dependency-files)
applies to workspace and local directory packages in every dependency tier.
It applies to repository packages for npm, pnpm, Yarn and Bun. Nested
`node_modules` directories retain the selected third-party dependencies.

Equal dependency identities reuse working third-party dependencies without
install validation, including for outside `file:` packages. Importer lookup
uses the matching directory in the selected dependency repository.
Different inputs install each supported lockfile root selected by configuration
ancestors and `moduleResolution.packageRoots`, including their ancestors. The
repository root is the first candidate. A nested app with no root lockfile is
valid. [Cloud builds](./cloud/cloud-build-runner.md#steps) install the same
roots.
An independent configured lockfile gets its own install. A root's
`packageManager` selects its manager when present, and `bun@` selects Bun.
Otherwise its lockfile selects the manager, and a Bun lockfile selects Bun
only when the root has no npm, pnpm, or Yarn lockfile. The Yarn Plug'n'Play
and Berry configuration checks apply only to a root whose manager is Yarn, so
they do not apply to a Yarn lockfile that a migration keeps beside another
pin. Prefer
`npm-shrinkwrap.json` over `package-lock.json` for npm, and `bun.lock` over
`bun.lockb` for Bun. Support npm, pnpm 10 through 12, Yarn Classic 1, Yarn
Berry 4 with `nodeLinker: node-modules`, and Bun 1.2.0 and later. Yarn
Classic uses a v1 lockfile. Berry uses the lockfile metadata and
`.yarnrc.yml`. Berry's default or explicit Plug'n'Play linker uses tier three
because the sidecar has no Plug'n'Play resolver. A root whose only Bun
lockfile is the binary `bun.lockb` keeps tier three with the
`package manager or lockfile unavailable` reason, because Mokly cannot check
the local paths of a binary lockfile. Missing lockfiles and unsupported
versions keep tier three. Equal identities need no manager validation.
Decision: Mokly installs Bun bases in tier two, and Mokly Cloud builds install
Bun repositories. Rejected: Mokly only, because cloud builds would still fail,
and cloud only, because comparisons would still fall back.

Bun can move from a nested package to the enclosing workspace root that lists
it, and then reads the lockfile and the configuration of that root. Before
each Bun install, Mokly asks the selected Bun which root it selects, with the
environment and the bounds of the install. A Bun root that Bun selects as
itself installs. A Bun root that Bun moves to another Bun root starts no
install, and the base keeps tier two only when that other root installs as
itself, because its install covers the moved root. Any other root, and an
answer that names no root, keep tier three with the
`package manager or lockfile unavailable` reason, because Mokly checked
neither the lockfile nor the configuration of that root. Decision: Bun names
its own root. Rejected: a copy of Bun's workspace rule in Mokly, because the
copy can differ from the Bun release that installs.

For pnpm and Yarn, an exact `packageManager` version must match the executable.
An optional Corepack integrity suffix does not change the version comparison.
A pnpm or Yarn prerelease is an unsupported version. Bun accepts any
executable at 1.2.0 or later and does not compare it with the
`packageManager` version, because Bun ignores its own pin and a newer Bun
reads older lockfiles. Bun versions compare in semantic-version order. A
prerelease comes before its release, so `1.3.0-canary.5` installs and
`1.2.0-canary.5` falls back. A `+` build suffix does not count. Decision:
semantic-version order for Bun. Rejected: refusing every Bun prerelease,
because a prerelease of a later release reads the lockfiles of 1.2.0. A
lockfile that this Bun cannot read falls back with `installation failed`.
Mokly does not download or update package-manager executables. A PATH-installed
manager or Corepack shim must already supply the selected version. Corepack
network access, remote version refresh, automatic pinning, and project
environment files are disabled.

The install key includes all manifest and lockfile paths and bytes, the
manager families and actual versions, manager configuration inputs, and the
selected install roots, plus the scripts mode. When scripts run, the key also
includes the Node version, operating system, and processor architecture used
for the install. Local package paths, archives, overrides and
workspaces also add the immutable source identity. pnpm, Yarn, and Bun
installs always include it, because their lockfiles and configurations can
select local archives, patches, and workspace sources.

Recognize `file:`, `link:`, Yarn `portal:` and patch paths, pnpm overrides and
workspace paths, Bun `patchedDependencies` paths, bare relative and absolute
paths, home paths and local `.tgz`, `.tar.gz` and `.tar` specifications. The
manifest checks also cover the Bun `catalog` and `catalogs` values at the top
level and under `workspaces`.
Normalize relative paths from the declaring manifest. A workspace pattern
falls back when any of its brace expansions leaves the repository, with `**` counted as zero folders. Yarn
Classic rewrites `file:` and `link:` dependency values from their manifest
folder, so those normalize from the declaring manifest. Classic resolves every
other local value from its lockfile folder, so those normalize from that
folder. A manifest follows these Yarn rules and the Berry Git and GitHub
fallback for each Yarn project that reads it. A folder reads a lockfile unless
its `packageManager` names another manager, and a folder that reads a
`yarn.lock` is a Yarn project. A Yarn project reads its root manifest, each
manifest that a `workspaces` pattern of the root lists, the workspaces that
those manifests list, and each other manifest below the root with no read
lockfile in its own folder or in a folder between it and the root. Mokly can
match a pattern to more folders than Yarn does, but never to fewer. Decision:
a manifest gets the rules of each manager that reads it. Rejected: the rules
of its nearest lockfile folder only, because a listed workspace with its own
lockfile would lose rules that Yarn still needs.

Normalize each lockfile value from the folder that its manager reads it from:
pnpm importer specifiers and `link:` versions from their importer, other pnpm
values and all Yarn Classic values from the lockfile folder, Yarn Berry
values from the workspace that their locator names, and `bun.lock` workspace
dependency values from their workspace, with every other `bun.lock` value from
the lockfile folder. A Bun `link:` value that names a package registered with
`bun link` is a local path outside the repository. A pnpm value whose
position an alias, a merge key, or a complex key can change normalizes from
the repository root. Equal text in another position gets no exemption, because
the manager reads that position from another folder. npm `packages` keys, link
targets, `resolved` values, and v1 `version` values use the lockfile folder. A
lockfile that does not parse uses the `invalid dependency input` fallback.
Only a lockfile that its folder reads gets these checks. Decision: a lockfile
that the pinned manager of its folder does not read gets no checks. Rejected:
checks of every lockfile, because a lockfile that a migration keeps would hold
a pinned project in tier three, although no install reads it.

Yarn patch references validate each patch and its source. Their `~/` prefix is
relative to the Yarn project, not the home directory. Built-in patches need no
local path. A local path outside the repository, including a home or absolute
path, uses a typed fallback reason when an install is needed. No install reads
it.

## Installation And Bundle Settings

Configuration ancestors use Node's order, from the configuration directory
through the repository root. Every ancestor `node_modules` maps to the same
relative directory under the selected dependency installation. JavaScript
`nodePaths` and CSS use this order before explicit package roots. Tiers one
and three use working directories; tier two uses the directories created by
its base install. If the head used a repository `node_modules` directory,
ancestor or nested, that tier two lacks, select tier three with a
`base-dependencies` warning naming that directory. An unused directory does
not cause a warning.

A head read of a file in a repository `node_modules` directory uses that
directory when the read selects, compiles, or styles what the head renders.
JavaScript, stylesheet, and PostCSS package reads do so. So do the reads of a
load of `main.*` that selects the directories of a root or that does the
[framework lookup](./mokly-storybook-main.md#the-framework-lookup) of a
compile. The reads of a load that only supplies published metadata use no
directory, such as a
[link-only read](./mokly-storybook-main.md#reads-before-discovery) of
`main.*`. Decision: usage follows the purpose of a read. Counting every read
of `main.*` before discovery was rejected, because a directory that only a
link-only read uses would then select tier three, although no rendered view
depends on it.

Tracked base files supply their converted bytes before installed copies. Other bare
imports start at the matching importer directory in the selected installation,
before configuration and explicit package-root fallback. Source aliases and
tsconfig paths use base files. Working tsconfig paths cannot remap base package imports.
An unmappable lookup selects tier three with a `base-dependencies` warning. Each fallback emits its typed trace reason.

The comparison base is the merge base of `HEAD` and `review.base`, so it is
an ancestor of the current commit, and its dependency files are ones that the
project merged and installed before. A base install therefore trusts the base
commit as the project's own install of that commit does. Mokly adds no
hardening beyond that install, such as a minimum Yarn version, removed
unscoped Yarn credentials, or a Git block for npm, because the remaining risks
are small: a package version that was later found harmful and that the branch
removed, old configuration that is no longer safe, and a machine that never
ran that install.

Copy the base sources into the private dependency entry. Install without a
shell. Lifecycle scripts do not run by default, including workspace scripts and
scripts that dependency metadata would otherwise enable. The working-tree
`review.baseInstallScripts` setting or its command-line override enables them
for one invocation. Enabled scripts run as children of the manager and receive
the same [allowed environment](./mokly-base-install-processes.md#environment)
as the manager. Installs do not read or change the working installation or a
shared package store.

Every manager may download packages from the registry that the base and user
configuration select, as npm does. Installs use registry access rather than
offline mode, because offline installs reached tier two only when a repository
committed its archives or offline data. pnpm, Yarn, and Bun installs turn Git
transports off, so they clone no Git repository, and Yarn Berry Git and GitHub
sources use the fallback tier, because Berry packs them with their own scripts.
An npm install applies the base commit's `.npmrc` as the project's own install
does, including its `git` setting, so it can fetch a Git dependency. Corepack network access
stays off, and Mokly never downloads or updates a package-manager executable.
The time, byte, and cache bounds also bound downloads. A failed download uses
tier three.

[Base manager configuration](./mokly-base-manager-configuration.md) defines
the configuration and the credentials that each manager reads, its locked
install command, and the settings that Mokly fixes.

Base package roots name the configuration ancestors, then the explicit package
roots, all inside the selected tier, in Node's order. Repository roots include
the working repository root in every tier and the copied base repository root
inside a tier-two install. Other module resolution settings keep their values.
Cancellation stops preparation and never becomes a fallback warning.

A fallback returns a configuration-subject `base-dependencies` warning. Use
the first differing lockfile in lexical order, or the selected base lockfile
at the first selected install root for a manifest-only change. Prefer
`npm-shrinkwrap.json` there. Ignore unrelated lockfiles. With no selected
lockfile omit the location clause:

```text
base dependencies at "<lockfile>" could not be installed (time limit); using working-tree dependencies
base dependencies could not be installed (package manager or lockfile unavailable); using working-tree dependencies
base dependencies at "<lockfile>" lack "<directory>"; using working-tree dependencies
base dependency lookup cannot preserve "<directory>"; using working-tree dependencies (configure moduleResolution.packageRoots)
```

Other typed reasons are `installation failed`, `cache size limit`,
`local package outside the repository`, `invalid dependency input` and
`cache unavailable`, `package manager version unsupported`, and
`Yarn Plug'n'Play is unsupported`. The [build warning contract](./mokly-build-warnings.md)
owns strict mode and terminal presentation. Warnings never enter documents
or catalogue JSON.
