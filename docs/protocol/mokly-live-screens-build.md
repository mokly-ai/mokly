# Live Screen Builds

Status: The `live` setting waits for a naming decision in Milestone 3 of the live screens plan (`plans/live-screens.md#milestone-3-browser-compile`).

This continues the [live screens contract](./mokly-live-screens.md). It
defines the browser compile of a part, the files that it gives, and the
warning of a part that stays static.

## The Browser Compile

The browser compile of a part compiles, for the browser, the entry modules
and the stories files of the part that hold a live view, and every module that
they import, also a module of another part. Each part with `live` on has its
own compile. A part with `live` off has no compile, but its modules can ship
in the compile of a part that imports them. Decision: one compile for each
part, because a compile that fails then leaves only the views of its own part
static.

The browser compile uses the inputs and the rules of the server compile of
the same side:

- the same compiler, under the
  [compiler configuration](./mokly-configuration-compiler.md): esbuild or the
  [Vite adapter](./mokly-vite-adapter.md);
- the same import rules and dependency installation, with browser package
  resolution for both compilers, including for React and React DOM;
- the same class maps of the CSS Modules, so the classes of the live render
  match the collected styles;
- the same [asset addresses](./mokly-imported-assets.md#asset-tokens), so an
  imported asset loads from the file that the static build writes;
- the same renderer module for screens and components, and the same preview
  annotations and mocks for stories;
- the same defined values, such as `process.env.NODE_ENV`, and the same public
  environment values that the server compile gives.

The esbuild browser compile selects the `browser` export condition in place of
`node`. Its default package field order is `browser`, `module`, then `main`.
It applies browser field maps. It keeps the authored conditions, field order,
aliases, TypeScript paths, extensions, and loaders. All parts of a view share
the React runtime selected from the configuration directory.

The Vite adapter uses the part's plugins with Vite's client build. It keeps
the files in memory and returns only JavaScript modules. The browser needs
neither a Vite server nor a Storybook server.

A stylesheet import gives no browser code, because the document already holds
the collected styles. In the browser, `@mokly/mokly` resolves to a browser
runtime with the exports of the authoring runtime. `MockLink` and `mockLink`
render the [live links](./mokly-live-screens-frame.md#links-in-a-live-document),
`ReviewIgnore` and `ReviewIgnoreScope` render their children, and no export
writes a region marker.

The output holds no source map, no absolute path, no source inventory, and no
Node module. Each file name holds a digest of its content.

Decision: no source map, because a source map holds the source text.

A definition that reaches a Node built-in through a direct or transitive
import stays static with all its variants. The browser compile omits those
definitions and returns a source diagnostic for each one in `unavailable`.
A browser field map can replace or disable the import before this rule
applies. Other compile errors still fail the part.

When a part's compiler or source kind has no browser compile, `bundleLive`
gives an unsupported result. It does not use a different compiler.

The module of a screen or component exports `start`. Its `data` follows
[`LiveRenderData`](../../packages/mokly/src/generated/sidecar/LiveRenderData.ts).
The `variant` is the authored variant slug, if one applies. The module uses
it to select the saved React slots from its definition. `linkBase` is the
folder for relative logical paths. `linkTable` is the document-relative URL
of the [link table](./mokly-live-screens-frame.md#the-link-table) for the view's
viewport and colour scheme.

## The Output

`build` and `publish` write the browser output of each part beneath
`static/mokly-generated/mokly.live/`. The segment `mokly.live` holds a dot,
and no [entry path segment](./mokly-paths.md#segment-grammar) does, so the
route cannot collide with an entry. Decision: a dotted segment, because a new
reserved word would break the catalogues that already use it as a folder.

Only the head side compiles. The browser compile starts when the head graph
is ready and can run on an available sidecar while the document renders run.
A build with a live view also writes one shared link table for each viewport
and colour scheme in that folder. The static composer selects the table's
routes, including the fallback colour scheme and the first screen for a use
case. A build without a live view writes no `mokly.live` folder. The files enter the
[output inventory](./mokly-export-public-files.md#output-inventory), the
[ownership marker](./mokly-export-ownership.md), and the upload, as every
other file under `static/mokly-generated/` does. Byte-identical files of two
parts are one file. The upload limits of the
[upload exchange](./mokly-upload-exchange.md) count them.

The static build writes the [live nodes](./mokly-live-screens-frame.md#the-live-map)
into the current document of each live view, with the frame probe and its map.
Serve writes them only into the documents of its
[live port](./mokly-serve-live-port.md#what-it-serves) and, with a
[host origin](./mokly-serve-host.md#frame-probe), of its main port.

## Storybook Stories

The browser compile of a stories file composes each included story as the
[live stories rule](./mokly-storybook.md#live-stories) says. The module
exports `start` for the parent definition. The `variant` is the story's export
name. With no `variant`, the module starts the first included story. The Vite
adapter keeps the Storybook plugins that the composition needs, and applies
each `sb.mock()` that the server compile applies.

## Serve

Serve assigns each eligible definition a module address in the current
generation before it compiles. The first request for one of these modules
starts the browser compile of its part. Concurrent requests share the
result. Requests for the shared link tables do not start a compile. This
keeps compilation off the startup path.

Serve uses its live port or, with a host origin, its main port. The module
address answers with the bytes of the compiled entry file from the same
directory as its imports. A new generation uses new addresses when its
inputs change and compiles on the next module request. Serve does not serve
the replaced generation's addresses. The sidecar compiles under the
[`bundleLive` method](./mokly-sidecar.md#methods) and returns the files in its
reply. A part whose output exceeds the [frame limit](./mokly-sidecar.md#transport)
stays static with the warning.

Serve keeps a failed compile result until a replacement installs. It reports
the causes once, refuses unavailable modules, and publishes the affected
index views without their live markers. The detail files stay unchanged.
Subsequent renders omit those live maps.

## The Warning

`live-unavailable` is a [build warning](./mokly-build-warnings.md). A build
reports one warning per part with views that stay static for these causes:

- The browser compile of the part fails, is unsupported, or gives no module
  for a view.
- A view reaches a Node built-in.
- The live map of a view is too large.

The warning starts with the [setting name](./mokly-configuration-parts.md#checks-and-messages):
`live` or `parts[{index}].live`. For each cause it gives the number of views
and up to three document routes in route order. Each route gives the entry,
viewport, and colour scheme. The warning also gives the first available
diagnostic for each cause, with its logical source path when known.

Each view that a cause names stays static, and its index record carries no
live marker. The static render and every other output stay unchanged.
[Strict mode](./mokly-build-warnings.md#strict-mode) prints the warning but
does not count it. Decision: live screens are on by default, and a correct
static fallback must not make an existing strict build fail after an update.

## Related Docs

- [Live screens](./mokly-live-screens.md)
- [Live screen frames](./mokly-live-screens-frame.md)
- [Render sidecar](./mokly-sidecar.md)
- [Static build](./mokly-export.md)
- [Build warnings](./mokly-build-warnings.md)
