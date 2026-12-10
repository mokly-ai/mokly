# Sidecar Kept Build Context

This page expands the [guarded attempts](./mokly-sidecar-plans.md#guarded-attempts)
of the [Serve edit plans](./mokly-sidecar-plans.md). It also defines when a
sidecar process ends its idle esbuild service.

## Kept Build Context

A sidecar process keeps at most one esbuild build context. Only a guarded
attempt uses the kept context. The hook list of a compile is its plugins in
order, with the kind, filter, and namespace of each hook. A guarded attempt
rebuilds the kept context of its process when its build options and its
hook list equal those of the context. Otherwise the process disposes of the
kept context and creates a new one for the attempt. Each rebuild runs the
hooks of the current request. After each rebuild, the kept context holds no
callback or data of the request that ran it.

A guarded attempt whose compile fails disposes of the kept context. A
failed proof keeps the context, and the planned attempt that follows
compiles without it. The kept context ends at `shutdown` and with its
process.

A rebuild fails exactly when a fresh compile of the same attempt fails. A
rebuild that succeeds gives the code, modules, inputs, sources, peers, and
warnings of that fresh compile. Each compile keeps its fresh identity.

Decision: a guarded attempt rebuilds the kept context of its process,
because esbuild then reuses its parse of unchanged files. On mokly-cloud
each warm edit after the first compiled about 100 ms faster.

Decision: no pool rule pins the context. Rejected: a context that the pool
pins to one process, because the head bundle rank sends each edit to the
idle process that compiled last, and a pin needs a routing rule and a
request field.

Decision: only the guarded attempt keeps a context. Rejected: contexts for
the other attempts, because they run only when a plan check or a proof
fails, or once for each root.

Decision: the first edit of a process creates the context. Rejected: a
warm-up compile before the first edit, because a session without edits
would then keep an esbuild service that it never needs.

Decision: the service of a kept context uses the default Go garbage
collector. Rejected: a lower collector target, because the first build of a
process then took about 120 ms longer and the warm edits gained nothing.

## Idle Service End

The esbuild service of a sidecar process is the helper process that esbuild
starts at the first esbuild call of that process. The kept build context of
the process lives in that service.

A `bundle` request carries the optional request-only `endService` boolean.
The request omits the value when it is `false`. Like
[`capture`](./mokly-sidecar-recipes.md#capture-modes), the value is not a
bundle setting. No settings comparison, compilation identity, restore, or
recipe contains it.

The core sets `endService` on each `bundle` request of `build` and `publish`,
on the head and on the base. Serve sets it on no request.

After a `bundle` request with `endService` on the esbuild path, a process that
keeps no build context ends its esbuild service. This holds also when the
compile fails. A process that keeps a build context keeps its service. A
request on the [Vite adapter](./mokly-vite-adapter.md) path ends no service.
The rule ends no service that a child process or a worker thread of the
sidecar starts. The next esbuild call of the process starts a new service. A
compile in the new service gives the same result as in the old service.

Decision: `build` and `publish` end the idle service after each bundle.
Rejected: a service that lives as long as its process, because no later
request of a one-shot command needs it. After its compile, an idle service
kept its build peak of 270 to 365 MiB for about 2 minutes, and
40 to 210 MiB after that. In a build with Changes, the head and the base
sidecar each compile once and then render for minutes. In a large build, their
two idle services held 307 to 370 MiB at the lowest free memory.

Decision: the core marks the requests whose process can end its service.
Rejected: a sidecar that decides alone, because a `build` compile and the
startup compile of a Serve head use the same `full` capture mode. So the
sidecar cannot tell them apart.

Decision: a request on the Vite adapter path ends no service. Rejected: the
same end on that path, because Vite can share the esbuild service of the
sidecar, and no measurement shows the memory of that service yet.

Decision: Serve keeps the esbuild service of each process. Rejected: an end
after each bundle in every process, because it ends the kept build context.
On a large catalogue, each cold edit then took 60 ms longer, and the mean of 3
warm edits 28 ms longer. The peak of a cold session of 10 edits fell only
6.9%. Rejected: an end after each bundle in a process that keeps no build
context, because a first edit on the startup head process then compiles in a
new service, 91 to 134 ms longer.
