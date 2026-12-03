# Consumer PostCSS Prepared Contexts

Status: A preparation still starts the child of one PostCSS module. [Milestone 9 of the configuration parts plan](../../plans/config-parts.md#milestone-9-postcss-module-of-each-part) prepares a child for each PostCSS module of the parts.

This page continues the
[consumer PostCSS context contract](./mokly-sidecar-postcss.md). It defines
when the core prepares a PostCSS context, how the sidecar starts it, and when
a prepared context ends.

## Prepared Contexts

A `bundle` request can carry an optional PostCSS `preparation`. It names one
`context` and each distinct PostCSS module of the parts. The context gets one
prepared child for each module. Each prepared child takes the source root,
repository roots, and resolution settings of the `bundle` request. Like
[`capture`](./mokly-sidecar-recipes.md#capture-modes), the preparation is a
request-only value and not a bundle setting. No settings comparison,
compilation identity, generation id, recipe, `restoreGeneration` request, or
bundle cache entry contains it. A preparation changes neither the `capture`
value of its request nor the reuse evidence that the request records.
Decision: the preparation stays outside the bundle settings. A preparation
inside them was rejected, because each preparation names a new context, so no
recipe, cache entry, or generation id would match an earlier one.

Decision: the PostCSS modules of all parts share one context, and the
preparation starts a child for each module, so that each module starts warm. A
preparation of one module only was rejected, because the first stylesheets of
the other modules then wait for their children to start.

An attempt is one graph preparation of Serve. A head attempt prepares the head
graph in either [capture mode](./mokly-sidecar-recipes.md#capture-modes). A base
attempt prepares the base graph of a Changes classification. A startup attempt
is a head attempt that starts before Serve publishes its first state. Every
other head attempt is a later attempt. The core adds a preparation only for the
context of an attempt whose configuration names a PostCSS module. The head of a
later attempt must also keep a PostCSS stylesheet bundle that the attempt cannot
reuse under the
[dependency retention rules](./mokly-imported-styles-postcss.md#dependency-retention).
Startup and base attempts need no such bundle. Only one `bundle` request of the
attempt carries the preparation, and only when no `processCss` request of the
context came before it. For a head attempt, no older used head context of the
same configuration may still be live under the [used context rules](./mokly-sidecar-postcss.md#used-contexts).
`build`, `publish`, and a return warm-up prepare no context. A context without a
preparation starts the child of each module at the first `processCss` request
of that module.
Decision: a later attempt prepares a context only when its head keeps a stale
PostCSS stylesheet bundle. A preparation in every later attempt was rejected,
because an attempt whose stylesheets all stay reusable would start a child
that no request uses. Startup and base attempts need no stale bundle, because
neither starts with a stylesheet bundle that it can reuse. A check for a PostCSS
stylesheet root before the bundle was rejected, because the module graph that
names the roots comes with the `bundle` result. So a prepared child ends unused
when no stylesheet of its startup or base attempt needs a `processCss` request
of its module.
Decision: a base attempt with a `bundle` request prepares its context. A start at
its first `processCss` request was rejected, because that request waits for the child.
Decision: a head attempt prepares no context while an older used head context of
its configuration stays live. A preparation beside that context was rejected,
because the attempt would then hold two children of each module during its
bundle.

For a `bundle` request with a preparation, the pool first sends one
`prepareContext` request for each module of the preparation to the sidecar of
the `bundle` request. These requests come before the bundle cache read and any
seed, so a new sidecar receives them directly after `hello`. The sidecar
starts the preparation of each module then and answers at once. No other
request starts it. After a failed `prepareContext`, the first `processCss`
request of its module starts the child. Each prepared child loads its PostCSS
module and constructs its plugins. It processes no stylesheet before the first
`processCss` request of its context and module. Neither request waits for that
load. A preparation failure never changes the result or the error of the
`bundle` request.
Decision: the child starts before the bundle cache read and runs no stylesheet
early. Processing the stylesheet roots during the bundle was rejected, because
it needs speculative roots and later evidence checks. A start at the `bundle`
request was rejected, because the child then starts after the bundle cache read.

A prepared context gives each `processCss` request the text, dependencies,
read evidence, and failure that a context without preparation gives. Its read
evidence includes the reads of its configuration load. A PostCSS module that
fails to load fails the first `processCss` request of its context and module
with its typed `postcss` failure. Preparation changes no published byte. It
changes no deadline, retry, or failure rule of the
[context rules](./mokly-sidecar-postcss.md#contexts), and it moves or reorders
no `processCss` request.

When a prepared child fails or exits before the first `processCss` request of
its context and module, that request fails with the failure of the child. The
sidecar starts no replacement child for that request. Later requests of the
context and module follow the failed-child rule in
[Contexts](./mokly-sidecar-postcss.md#contexts).
Decision: the first request receives the failure of its prepared child. A
silent replacement child was rejected, because it could hide a failure that a
child started by the request reports.

Each attempt prepares a new context. Each child loads the consumer modules only
after its attempt starts, in the fresh isolated module context of the
[PostCSS module rules](./mokly-imported-styles-postcss.md#postcss-module). No
module, plugin instance, or plugin state passes to another context or attempt.
A newer attempt never uses the prepared context of an older attempt. A change
to the PostCSS module, a plugin, a dependency, or the toolchain reaches each
later attempt as it does without preparation.
Decision: every attempt loads the consumer modules again. Processors or module
instances kept across edits were rejected, because Tailwind keeps removed
candidates in module-level state. A load before the edit also cannot prove
that opaque native load-time inputs stayed unchanged.

No process keeps a stylesheet bundle or a PostCSS result for a later process.
So the startup attempt of each Serve process processes every stylesheet root
that it needs from the current inputs.
Decision: stylesheet processing results stay inside their process. A store
for later processes was rejected, because no result has complete and stable
evidence, so a later process cannot check every input of a result. Reuse under
an age limit and reuse that compiles again after readiness were rejected,
because stale styles or wrong Changes could then reach the user.

A prepared context is live from its `prepareContext` request. The
[source root workers](./mokly-sidecar-modules.md#source-root-workers) place it.
It is unused until its first `processCss` request. The core releases an unused
prepared context at once when its `bundle` request fails, when its attempt is
cancelled, or when a newer attempt replaces its attempt. An unused prepared
context also ends when its attempt ends, also when the attempt succeeds and
its graph stays retained. A used context follows the
[used context rules](./mokly-sidecar-postcss.md#used-contexts). When a release
comes before a child starts, the preparation does not start that child. A later
`processCss` request of a released context starts a new child. A prepared child counts toward its sidecar under the
[memory sampling rules](./mokly-sidecar-memory.md#sampling-and-recycling).
Decision: an unused prepared context ends with its attempt. The lifetime of the
retained graph was rejected, because the unused child would then stay idle
after its edit.

## Related Docs

- [Consumer PostCSS contexts and evidence](./mokly-sidecar-postcss.md)
- [Imported stylesheet PostCSS](./mokly-imported-styles-postcss.md)
- [Sidecar transport and lifecycle](./mokly-sidecar.md)
- [Sidecar memory](./mokly-sidecar-memory.md)
