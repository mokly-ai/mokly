# @mokly/mokly

Status: The parts do not have their own renderer, PostCSS module, and Vite setup yet. [Milestone 6 of the configuration parts plan](../../plans/config-parts.md#milestone-6-renderer-of-each-part-in-the-request-and-on-the-esbuild-path) and [Milestone 7 of the configuration parts plan](../../plans/config-parts.md#milestone-7-renderer-of-each-part-in-vite-graphs) build the renderer of each part, [Milestone 9 of the configuration parts plan](../../plans/config-parts.md#milestone-9-postcss-module-of-each-part) builds the PostCSS module of each part, and [Milestone 10 of the configuration parts plan](../../plans/config-parts.md#milestone-10-each-parts-own-vite-setup) gives each part its own Vite setup, selects React with the setup of the first part, and calls the optional setup file with `setupFolder`.

`@mokly/mokly` is the Mokly command-line tool and authoring API. Mokly turns
product screens into a searchable static catalogue. A screen is an HTML file
with YAML front matter, a React component, or a Storybook story. Mokly renders
every screen at mobile and desktop sizes, in light and dark, and shows which
screens changed between two Git commits.

The package holds the `mokly` command, the JavaScript authoring API, and the
render sidecar, the Node process that runs your JavaScript. A Rust binary does
the catalogue work. npm installs that binary from the `@mokly/native-<target>`
package that matches your system. The catalogue viewer comes from
[`@mokly/viewer`](https://www.npmjs.com/package/@mokly/viewer), at the exact
version that this package depends on.

## Install

Mokly needs Node.js `>=22.15.0 <23.0.0 || >=24.0.0 <24.14.0 || >=24.19.0`:
22.15 or newer, excluding Node 23 and Node 24.14 through 24.18. The binary
ships for Linux x64 and arm64 with glibc, macOS x64 and arm64, and Windows x64.

```bash
npm install --save-dev @mokly/mokly
```

The binary comes from an optional dependency, so keep optional dependencies
enabled when you install. React and React DOM 19 or newer are optional peer
dependencies. Install them only when screens or components are written in
React. A catalogue of HTML files needs neither package. Vite is an optional
peer dependency with no version range. Install Vite 8.1.6 or a later Vite 8
release for the [Vite adapter](../../docs/guides/authoring/vite.md). Under the
adapter, the Storybook folder of each part, named by the part's `storybook`
field or the default `.storybook` folder in the part's base folder, gives the
Vite setup of the part's stories and mockups. Each such folder needs a
Storybook framework that builds with Vite, such as `@storybook/react-vite`,
unless an optional setup file selects the app setup.

## Configure

Create `mokly.config.json` in your repository root:

```json
{
  "$schema": "./node_modules/@mokly/mokly/config.schema.json",
  "colorSchemes": ["light", "dark"],
  "roots": [
    { "dir": "specs" },
    { "dir": "packages/ui/src", "path": "components" }
  ]
}
```

Mokly searches upward for `mokly.config.json`, or reads the file that
`--config` names. A configuration with one product keeps this flat shape. A
configuration with several products lists them under `parts`, each with its
own base folder `dir`, roots, renderer, PostCSS module, stylesheet rules, and
Storybook folder. The other fields stay at the top level and serve every part.
Filesystem paths of a part, such as each root's `dir`, resolve from the part's
base folder, which is the configuration file's directory in the flat shape.
`repoRoot`, `parts[].dir`, `compiler.config`, and
`moduleResolution.packageRoots` resolve from the configuration file. Each
root's `files` globs resolve from that root, and `watch.rules` paths resolve
from the repository root. Without `roots`, Mokly reads the `specs` directory
in the part's base folder. `$schema` gives your editor validation and
completion from the schema that this package ships. The
[configuration guide](../../docs/guides/authoring/config.md) describes every
field.

Under the Vite adapter, `compiler.config` can name an optional setup file. Its
default export comes from `defineMoklyVite` of the `@mokly/mokly/vite` entry
point. Mokly calls it once for each setup of the parts, with the
`storybookFolder` and the `setupFolder` of that setup. It returns the setup to
use, for example the app setup from `app()` or the Storybook setup from
`storybook()`. The
[optional file rules](../../docs/protocol/mokly-vite-adapter-storybook.md#the-optional-file)
give the details.

## Add a Screen

Create `specs/account/invoice.mockup.tsx`:

```tsx
import { defineScreen } from "@mokly/mokly";

export default defineScreen({
  title: "Invoice",
  description: "A paid invoice.",
  relatedDocs: [],
  props: { state: "paid" },
  render: (props) => <main>{props.state}</main>,
  variants: [
    { slug: "overdue", title: "Overdue", props: { state: "overdue" } },
  ],
});
```

With the default `specs` root, the screen's path is `account/invoice`, and
`account/invoice/overdue` is its variant. An HTML screen needs no JavaScript:
it is a `.screen.html` file with YAML front matter.

The package also exports `defineComponent`, `definePage`, `defineUseCase`,
`defineFolder`, `MockLink`, `mockLink`, `ReviewIgnore`, `ReviewIgnoreScope`,
`reviewMaterialKey`, and the input, definition, configuration, and renderer
types.

## Commands

Run the installed executable with `npx --no-install mokly`. Options follow the
command, for example `npx --no-install mokly serve --port 0`.

| Command           | What it does                                                     |
| ----------------- | ---------------------------------------------------------------- |
| `mokly serve`     | Serve the catalogue, render on demand, and watch for changes     |
| `mokly build`     | Validate, render every view, and write the static site           |
| `mokly publish`   | Build into a private directory and upload to a catalogue service |
| `mokly --help`    | Show every command and option                                    |
| `mokly --version` | Show the installed package version                               |

`mokly` without a command runs `serve`. `serve --open` opens the catalogue in
a browser, and `serve --no-watch` serves one snapshot without watching.
`build` writes `mokly-static/` at the repository root, or the directory that
`--out` names, and keeps a `.mokly-export-reservations/` directory beside it.
Git must ignore both. `publish` needs a clean Git checkout, and it reads the
receiver's endpoint and token from `MOKLY_ENDPOINT` and `MOKLY_TOKEN`. The
[options and exit status guide](../../docs/guides/cli/options-and-exit-status.md)
lists every option.

## How Mokly Runs Your Code

The Rust binary reads the configuration, composes HTML screens and Markdown
documents, assembles every document, serves the catalogue, and writes the
static site. JavaScript runs only in the render sidecar. The sidecar bundles
your entry modules and the renderer module of each part with your module
resolution and your own React. Each part's renderer wraps the React screens
and components of that part. The sidecar also runs the PostCSS module of each
part on the local stylesheets of that part. Under the Vite adapter, it
compiles JavaScript and transforms local stylesheets through your Vite setups
instead. Each part has one setup: the merged Storybook setup of its Storybook
folder, also for its mockups, or else the app setup from the Vite config of
its base folder. Parts with the same setup share it. The setup of the first
part, in configuration order, whose files compile selects React for every
setup. The optional setup file can select either setup for each Storybook
folder. The
[sidecar start rules](../../docs/protocol/mokly-sidecar-pool.md#sidecar-pool)
say when a catalogue starts the sidecar.

Each merged Storybook setup applies the `sb.mock()` calls of its folder's
preview file to the stories and to the mockups that import a mocked module
and compile with that setup. A mock does not reach the stories of another
folder.
Without the Vite adapter, these calls have no effect, and Mokly gives one
`storybook-mock-without-vite` warning for each preview file with a call. The
[mock rules](../../docs/protocol/mokly-vite-adapter-storybook.md#mocks) give
the details.

The sidecar turns supported image, font, and media imports into closed
`mokly-asset:[logical/path]` tokens. CSS imports stay on the stylesheet route.
On the esbuild path, a `json`, `text`, or `bytes` import attribute wins over
other loaders, and a consumer `file` loader also delivers the default asset
types and `.txt`. Without a loader or import attribute, `.txt` imports give
the file's text. Under the Vite adapter, an asset import gives a token only
without a query or with the `url` and `no-inline` flags, and the Vite setup
handles every other query and every import attribute, as the
[asset import contract](../../docs/protocol/mokly-imported-assets.md#imported-types)
says. The sidecar marks each asset load with `importedAsset` in its module record
and uses the original bytes for its digest. The core delivers these files
under the shared generated asset routes.

When module lookup selects a built file from a workspace package, Mokly
looks for the matching source in each render's own tree.
See [workspace package sources](../../docs/protocol/mokly-comparison-packages.md#workspace-package-sources).
For one package, `moduleResolution.sourcePackages` overrides the folders that
Mokly detects: an entry maps its build folders to its source folders, or
keeps its built files with `false`. The
[layout order](../../docs/protocol/mokly-comparison-packages.md#layout-order)
says how each render applies the entries, and the
[configuration guide](../../docs/guides/authoring/config.md#workspace-packages)
gives examples.

The [render sidecar contract](../../docs/protocol/mokly-sidecar.md), the
[module sources contract](../../docs/protocol/mokly-sidecar-modules.md), and
the [PostCSS contract](../../docs/protocol/mokly-imported-styles-postcss.md)
define this boundary.

## Documentation

The package ships the guides and the protocol documents as Markdown.

- Get started: [install](../../docs/guides/start/install.md),
  [configure](../../docs/guides/start/configure.md), and
  [your first screen](../../docs/guides/start/your-first-screen.md)
- Author the catalogue: [screens](../../docs/guides/authoring/screens.md),
  [components](../../docs/guides/authoring/components.md),
  [Storybook stories](../../docs/guides/authoring/storybook.md),
  [pages and documents](../../docs/guides/authoring/pages.md),
  [use-case flows](../../docs/guides/authoring/use-case-flows.md), and
  [styles](../../docs/guides/authoring/styles.md)
- Use the catalogue: [browse](../../docs/guides/catalogue/browse.md),
  [Changes](../../docs/guides/catalogue/changes.md), and
  [build and host](../../docs/guides/catalogue/export-and-host.md)
- Run the commands: [`serve`](../../docs/guides/cli/serve.md),
  [`build`](../../docs/guides/cli/build.md), and
  [`publish`](../../docs/guides/cli/publish.md)
- Publish from CI: [the guide](../../docs/guides/ci/publish-from-ci.md) and
  the [GitHub Action](../../.github/actions/publish/README.md)
- Read the specifications: the
  [protocol index](../../docs/protocol/README.md) and the
  [package contract](../../docs/protocol/mokly-package.md)

## Development

From the repository root:

```bash
npm run build
node --import tsx --test tests/sidecar_methods.test.ts
cargo test -p mokly-sidecar
```

`npm run build` builds the host native binary, the UI package, the viewer, and
this package. The [release contract](../../docs/protocol/npm-release.md) defines
the packed contents of the package.

### Key Code

- [`bin/mokly.mjs`](./bin/mokly.mjs) is the `mokly` executable, which runs the
  shim and reports a startup failure on standard error.
- [`src/shim.mjs`](./src/shim.mjs) holds `runShim`, which checks the Node
  version, selects the platform package, and requires its exact version.
- [`src/runtime.mjs`](./src/runtime.mjs) holds `systemRuntime`, which passes
  the package root, the Node executable, and the viewer build to the binary.
- [`src/execution.mjs`](./src/execution.mjs) holds `executeNative`, which runs
  the binary with inherited standard streams and handles interrupt signals.
- [`src/index.ts`](./src/index.ts) is the public authoring API.
- [`src/vite.ts`](./src/vite.ts) is the `@mokly/mokly/vite` entry point. It
  holds `defineMoklyVite` and the `MoklyViteLoaders` type of the optional Vite
  setup file.
- [`src/authoring/definitions.ts`](./src/authoring/definitions.ts) holds the
  `define*` helpers that turn authored input into catalogue definitions.
- [`config.schema.json`](./config.schema.json) is the configuration schema,
  which the binary embeds and enforces.
- The [render sidecar README](./src/sidecar/README.md#key-code) names the key
  code of the Node process that compiles catalogue modules with esbuild or
  Vite, describes and renders them, and processes styles.
- [`scripts/build.mjs`](./scripts/build.mjs) builds `dist/` and copies the
  guides, the protocol documents, and the root changelog into the package.

## License

Mokly is available under the [MIT License](./LICENSE).
