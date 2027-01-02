# Consumer PostCSS Contexts And Evidence

## Contexts

`processCss` runs consumer PostCSS in an owned child process with `sourceRoot` as its working directory.
The core selects `repositoryRoots` and `moduleResolution` for each context.
`sourcePath` is a logical repository or dependency path. The child resolves
it against `sourceRoot` or the selected dependency root before setting PostCSS
`from`. Request labels keep the logical path. Each context and module pair has
isolated plugin state. The core sends the same source root, repository roots,
and resolution settings in every request of one context. `disposeContext`
kills and reaps only the processes of that context. Bundle creation and generation
disposal do not reset a context that a `processCss` request used.
[Used Contexts](#used-contexts) defines when such a context ends.
CSS-only catalogues need no bundle. The result
contains transformed text, resolved packages, and plugin dependencies for watching.
Class-map changes and restored JavaScript generations follow the
[bundling contract](./mokly-sidecar.md#bundling). Expected PostCSS errors carry a typed
`postcss` failure in the error envelope. The core selects its exact code and text
from [stylesheet diagnostics](./mokly-imported-styles-errors.md).
Child startup errors, exit, IPC disconnection, and failed request writes settle
affected requests without waiting for the request deadline. Errors raised before
request attachment remain failures of that request. A failed child cannot accept
later work; a later request starts a new child for the context and its module.
The core sends one request of a context at a time. An effective input whose
request failed fails again with the same diagnostic for the rest of its
context, without another request. When a request times out or its child exits
on both attempts, every request of that context that already waits for its
turn fails with the same diagnostic. A request that arrives later starts a new
child. Decision: a failure stays with its input and reaches the waiting
requests, so a hung plugin delays a failed preparation by one deadline pair.
Failing every later request of the context after a timeout was rejected,
because one transient fault would then fail every new stylesheet of a live
generation until the next rebuild.
When a PostCSS request reaches its deadline, the timeout diagnostic includes
deterministic timings for child spawn, configuration load, plugin construction,
and the latest stylesheet run. Each phase reports its elapsed milliseconds or
its running state. A running timeout also names the last module URL observed by
the child. The diagnostic does not include authored CSS text.

## Used Contexts

A used context is a context that a `processCss` request used. In Serve, each
head graph preparation, at startup or after an edit, uses its own context. That
context ends when its graph preparation succeeds, if the graph kept every
stylesheet bundle that it compiled or reused. The graph keeps these bundles
under the existing 64 MiB stylesheet cache bound and keeps no bundle beyond it.
A later request of the graph receives its unchanged
[kept text](./mokly-imported-styles-assets.md#kept-stylesheet-text) or kept bundle before any compile,
also after the [render cache](./mokly-runtime.md#render-graph-and-cache) drops its bytes. So
the end changes no published byte, dependency, read evidence, or failure. It
changes only when the child processes end.

When that bound drops a kept bundle or refuses an oversize bundle, the context
stays live until the final graph or request that holds it releases it. Every
other used context keeps the same graph lifetime. This covers the base side,
`build`, `publish`, other commands, and a failed or cancelled graph
preparation. So when each graph preparation succeeds and keeps its bundles, a
Serve head holds no PostCSS child while it waits for a change, and only the
children of one context while it rebuilds.

Decision: a used head context ends with its graph preparation when no later
request can reach it. The lifetime of the retained graph was rejected, because
the next graph preparation would then hold the idle old child beside its new
child. An end without the kept-bundle condition was rejected, because a compile
after the bound drops a bundle needs the plugin state of the old context, and a
new child can give other bytes.

## Read Evidence

Each result returns `readEvidence` separately from its dependency declarations.
Its coverage is always `incomplete`. Its `reads` contain `whole-file` and `byte-range` records,
with the absolute child-side path and the SHA-256 digest of the raw delivered
bytes. Its `modules` identify known module inputs, including files without
an observed read. A declaration or a module path alone is not a read witness.
Runtime builtins use runtime identity and have no invented file digest.
Each byte range retains its offset, its delivered length, and the length that the
read asked for. A read of the rest of the file has no such length. A check of a
range repeats the same request and compares the bytes. So bytes that appear after
the end of the file change the result of a read that asked for more than it got.
When Mokly cannot tell what a read asked for, it uses the delivered length.
Never compare a range digest with a whole-file digest or infer unread bytes.
When available, each witness retains the native identity of the descriptor
that supplied its bytes. Keep a resolved name only when its metadata matches
that open descriptor. Equal bytes cannot hide a changed target.

A digest covers the raw bytes before BOM handling and text decoding.
Observation preserves the encodings, errors, cancellation, and return values
of the observed reads. It does not raise the supported Node minimum.

A result returns its observations with the transformed CSS. It keeps every
distinct witnessed version of the current generation, including configuration
reads of earlier stylesheet requests in that generation. A new generation
drops the witnesses of earlier generations. A reused result keeps its
witnesses, also after its worker is replaced or disposed. Conflicting versions
use the static build's [input-change outcome](./mokly-export-fingerprint.md).

The core keeps each observed read that maps through the side's source root or
selected dependency roots, including a read that no plugin declares as a
dependency. It retains the read as private stylesheet evidence. A read alone
does not add a file to the catalogue source inventory or to plugin public-file
protection. Known readable inputs retain an explicitly late digest beside their
witnesses. A late digest cannot overwrite an observed digest. A byte-range
witness keeps its range and is checked against that late whole-file baseline
without claiming an observed whole-file read.

`absent` lists the candidates of
[path requests](./mokly-imported-styles-postcss.md#path-requests-of-synchronous-requires)
that gave no file, when Node's own lookup found none. It names the candidates
before the selected source, those of Node included, or every candidate when
none is a file. The core keeps them as private stylesheet evidence and as exact
Serve watch inputs. A stylesheet bundle is not reused when one of them is a
file, also through a link. They never enter the catalogue source inventory. Other lookups send no
absent candidate.

The core maps module evidence through the selected source and dependency roots
for each side. Base source witnesses compare with the pinned Git bytes. They
never use a head source baseline. A difference gives the
[outcome of a changed base file](./mokly-base-file-changes.md#outcome). The base can also read a file of a workspace
package through a link of the selected installation, such as the manifest that
Node reads to resolve a computed `require`, or a data file that a plugin reads.
It can also load an [ignored file or an unchanged build](./mokly-imported-styles-postcss.md#repository-files-that-node-loads-on-a-base)
of the working tree.
The resolved name of that witness is a file of the installation's repository,
not of the extracted base. The core keeps the witness, also when only the base
reads the file, and checks it at the path of the read. When that path is not
below the canonical root of a repository, it checks the resolved name instead,
which does not see a changed link. So a change of the file or of the link during
the build gives the input-change outcome, and a difference from the base copy
does not. A kept base stylesheet that used such a data file is reused until the
file or the link changes.

Module evidence does not add installed packages to the catalogue or to plugin
public-file protection. Unread declarations and directory matches remain
declarations, not read records.

Read evidence counts toward the 64 MiB PostCSS and stylesheet cache bounds and
the frame bound. The stylesheet cache keeps one copy of a context's private
evidence for all bundles of that context and counts it once.

## Incomplete Coverage

Native addons, helper processes, and uninstrumented workers remain compatible.
Their reads can escape observation, even when they report a dependency
correctly. A read that Mokly cannot observe keeps its native behavior and gets
no guessed or invented witness. Known inputs retain their late opaque
baseline, which detects only edits after capture. One JavaScript read does not
prove that an opaque reader used the same bytes. No file, plugin, or context
becomes complete because a witness exists.

File modules supplied by consumer module hooks retain their resolved paths,
including when a hook supplies a module without delegating. Their bytes remain
opaque without raw provenance. Modules that Node loads in its asynchronous
loader thread, such as the modules that define asynchronous hooks, have no
module path. They have no late baseline unless another input report names
their paths. Decision: Mokly observes module paths only on the main thread. A
loader-thread observer was rejected, because main-thread observation already
reports every module that PostCSS code loads, and a loader-thread observer adds
work to each module resolution.

Decision: Mokly keeps native plugins compatible. It records a read witness
only for the reads that it observes, and it reports its coverage as
`incomplete`. Enforced immutable inputs were rejected because they need a
separate isolation and input-domain contract.

## Related Docs

- [Sidecar transport and lifecycle](./mokly-sidecar.md).
- [Prepared contexts](./mokly-sidecar-postcss-preparation.md).
- [Static build fingerprints](./mokly-export-fingerprint.md).
