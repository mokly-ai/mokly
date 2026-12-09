# Runtime Sidecar Pool

This page supplements the [runtime contract](./mokly-runtime.md) with the
rules of its sidecar pool.

## Sidecar Pool

A sidecar starts when the catalogue uses any of these inputs:

- A JavaScript entry or registered JavaScript component.
- A Storybook stories file.
- A [read of `main.*` before discovery](./mokly-storybook-main.md#reads-before-discovery).
- The renderer module of a [part](./mokly-configuration-parts.md).
- A stylesheet that the PostCSS module of a part processes.
- A local stylesheet under the
  [Vite adapter](./mokly-vite-adapter-styles.md#catalogues-without-javascript).

HTML, YAML, and Markdown alone start no sidecar. The
[sidecar contract](./mokly-sidecar.md) defines pool size, deadlines, recycling,
and failure codes. The core selects renders, cache keys, invalidation, and
document composition. A sidecar failure fails only the request that needs it,
with its typed code. Other routes and shutdown stay available.
