# Mokly Node Support

This page continues the [package contract](./mokly-package.md). It gives the
Node versions on which the `mokly` shim and the render sidecar run.

## Supported Range

The supported range is `>=22.15.0 <23.0.0 || >=24.0.0 <24.14.0 || >=24.19.0`.
Node 23 is unsupported. The shim rejects it before package lookup or native
execution, so accepted runtimes retain the PostCSS dependency evidence hooks.
The floor is 22.15.0. Node 24.14.0 through 24.18.x are also unsupported.
The [CI workflow contract](./ci-workflow.md#runtime-profiles) defines the tested representatives.

Node 24.14.0 through 24.18.x can abort concurrent ESM-to-CommonJS loading before
JavaScript can handle an error. The upstream
[`cjs_lexer::Parse` empty-`MaybeLocal` fix](https://github.com/nodejs/node/pull/63885)
shipped in Node 24.19.0. The shim and sidecar run on the consumer's Node, so
the shim rejects affected versions before it resolves the binary.

The published `engines` range is `>=22.14.0`, the lowest floor of any earlier
release. The shim's rejection names the Node version to install. The exact
range is rejected for `engines`: npm installs the newest release whose `engines`
accept the running Node, so it would install an older Mokly without an error.
