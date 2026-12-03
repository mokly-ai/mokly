# Imported Stylesheet Diagnostics

Status: Mokly does not accept `parts` yet, so no message names a part, and the path message of `postcss` still says `config-relative`. [Milestone 3 of the configuration parts plan](../../plans/config-parts.md#milestone-3-parts-shape-and-path-bases) builds the parts shape and the base folder of each part, names the part in the path messages of `postcss`, and words the path message for the base folder. One PostCSS module still loads for every part, so no load message of a module names a part. [Milestone 9 of the configuration parts plan](../../plans/config-parts.md#milestone-9-postcss-module-of-each-part) loads the module of each part and names its part in the load messages.

Every failure in this catalogue names the authored file, delivery root, or
module. A message never shows a virtual module, a sidecar path, or a working
directory. `{stylesheet}`, `{root}`, `{module}`, `{file}`, `{directory}`, and
`{importer}`, the importing stylesheet or module, are repository-relative POSIX
paths. `{line}` and `{column}` refer to the CSS that the scoper or the bundler
received, after PostCSS, never to a source-map origin. Under the
[Vite adapter](./mokly-vite-adapter-styles.md#stylesheet-transforms), the
setup's transform takes the place of PostCSS in this rule. `{config-path}` is
the `postcss` value of the part as the configuration spells it, relative to
the [base folder](./mokly-configuration-parts.md#paths) of the part. The base
folder of the flat shape is the configuration directory. `{package}` is the
`package.json` `name` of the workspace package that holds the target. Only
`{detail}` may carry raw tool text.

## Configuration (`config-invalid`)

| Failure                                                              | Exact message                                                                                                                             |
| -------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Consumer `.css` or `.module.css` loader other than `empty`           | `moduleResolution.loaders[{extension}] is package-owned; only "empty" is allowed to opt out of imported CSS delivery`                     |
| Consumer `css` loader on another extension                           | `moduleResolution.loaders[{extension}] cannot use "css"; rename the stylesheet to .css or use a JavaScript-safe loader`                   |
| `postcss` empty, non-string, or escaping path                        | `postcss must name a base-folder-relative module inside repoRoot: {config-path}; choose an existing .ts, .mts, .js, .mjs or .cjs file`    |
| `postcss` missing, non-file, or unsupported suffix, default compiler | `postcss module must be an existing regular .ts, .mts, .js, .mjs or .cjs file inside repoRoot: {config-path}`                             |
| `postcss` module load or default export failure                      | `could not load postcss module {module}: {detail}; default-export an object with plugins`                                                 |
| Unsupported module object key                                        | `postcss configuration has unsupported key: {key}; only plugins and map are supported`                                                    |
| Invalid or missing `plugins`                                         | `postcss plugins must be an array of plugin instances or an object mapping package names to option objects`                               |
| Invalid plugin array element                                         | `postcss plugins[{index}] is not a PostCSS 8 plugin: {detail}; use a plugin instance, creator, function or object with a postcss factory` |
| Invalid plugin options                                               | `postcss plugins[{plugin}] must be a plain option object`                                                                                 |
| Plugin name resolution or factory failure                            | `could not load PostCSS plugin {plugin} from {module}: {detail}; install and configure it in the consumer repository`                     |

`{index}` is zero-based. Configuration validation checks the module suffix,
path, and file before any sidecar starts. Under the
[Vite adapter](./mokly-vite-adapter.md#replaced-settings), validation keeps
only the empty, text, and lexical path checks of `postcss`: a lexical escape
gives the escaping-path row, and the real-path, suffix, and file checks do not
apply, because the setup replaces the module. Other configuration errors keep their messages under the
[configuration contract](./mokly-configuration.md).

In the parts shape, each message of this table that names the `postcss`
setting writes `parts[{p}].postcss` in place of `postcss`, where `{p}` is the
zero-based index of the part. These are the messages that start with
`postcss`, and the message that starts with `could not load postcss module`.
A flat configuration keeps the messages of the table, under the
[setting names](./mokly-configuration-parts.md#checks-and-messages).

## Build (`build-invalid`)

For a PostCSS `CssSyntaxError`, `{stylesheet}` includes its one-based line
and column, and `{detail}` is its reason. The diagnostic uses the logical
stylesheet path, without PostCSS's physical-path or plugin framing.

Under the [Vite adapter](./mokly-vite-adapter-styles.md#css-modules), Mokly's
scoper does not run, so the CSS Modules rows do not apply. The setup's
transform also takes the place of the `processCss` step. So the row for a
PostCSS plugin that throws does not apply. Under the
[import rule of the adapter](./mokly-vite-adapter-styles.md#imports-inside-stylesheets),
the row for a nested renderer-owned import does not apply either. Under the
[inventory rule of the adapter](./mokly-vite-adapter-styles.md#stylesheet-transforms),
the rows for a malformed plugin dependency message and for a missing explicit
plugin dependency do not apply. The row for a missing plugin directory
dependency does not apply either. The adapter applies the same
[plugin report rules](./mokly-vite-adapter-inputs.md#inputs-and-serve) to
JavaScript and stylesheets.

Under the adapter, a stylesheet that the setup cannot transform fails with the
Vite setup row. This also holds for a CSS Module and for a syntax error. Under
the [suffix rule of the adapter](./mokly-vite-adapter-styles.md#stylesheet-transforms),
a configured or declared stylesheet whose suffix is not lowercase, such as
`Action.CSS`, also fails with the Vite setup row. When no plugin reports the
failure, `{plugin}` of the Vite setup row is `vite`.

The plugin that fails a transform can report a location. Then `{stylesheet}`
of the Vite setup row names the authored file of that location, as a
repository-relative path. It includes the one-based line and column of the
location, as for a PostCSS `CssSyntaxError`. That file can be a partial that
the stylesheet imports. Without a location, `{stylesheet}` is the logical path
of the stylesheet. A location in a virtual module, or in a file outside the
source root, counts as no location.

Decision: the Vite setup row names the file and the position of the failure,
as the PostCSS `CssSyntaxError` rule does on the esbuild path. Always naming
the logical path of the stylesheet was rejected, because a failure in a
partial then loses its file and its position. A location that no message can
show counts as no location, because no message shows an absolute path or a
virtual module. Keeping its line and column beside the stylesheet path was
rejected, because they belong to another file.

| Failure                                                      | Exact message                                                                                                                                                                                                             |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Root stylesheet route not portable                           | `cannot deliver imported CSS for {module}: the module path is not URL-safe; rename its file or directories (an entry path override does not change stylesheet routes)`                                                    |
| Two roots at one route                                       | `stylesheet route collision: {route}; rename one of the files whose stylesheets share this route`                                                                                                                         |
| Shared asset route has different bytes                       | `CSS asset bytes disagree at {route}; keep shared asset inputs stable during the build`                                                                                                                                   |
| Plain CSS transform failure                                  | `could not transform CSS {stylesheet}: {detail}; fix the stylesheet and rebuild`                                                                                                                                          |
| CSS Modules parse or scoping failure                         | `could not transform CSS {stylesheet}:{line}:{column}: {reason}; fix the stylesheet and rebuild`                                                                                                                          |
| CSS Modules forward or missing composition                   | `CSS Modules composition refers to a class not yet defined in {stylesheet}:{line}:{column}: {name}; define the composed class before this rule`                                                                           |
| CSS Modules composition on a non-local selector              | `CSS Modules composition requires a single local class in {stylesheet}:{line}:{column}; compose from a local class selector`                                                                                              |
| Authored CSS Modules ICSS rule                               | `CSS Modules authored ICSS rule is unsupported in {stylesheet}:{line}:{column}: {selector}; use local class exports or ordinary CSS`                                                                                      |
| Authored CSS Modules `@value`                                | `CSS Modules @value is unsupported in {stylesheet}:{line}:{column}; use a CSS custom property or JavaScript constant`                                                                                                     |
| CSS Modules transform changes more than local names          | `CSS Modules scoping would change more than local names in {stylesheet}:{line}:{column}; move this CSS to a plain stylesheet`                                                                                             |
| Empty CSS Modules selector wrapper                           | `CSS Modules {wrapper} has no selector in {stylesheet}:{line}:{column}; add a selector inside it or remove it` where `{wrapper}` is `:global()` or `:local()`                                                             |
| Empty CSS Modules keyframes name wrapper                     | `CSS Modules {wrapper} has no keyframes name in {stylesheet}:{line}:{column}; add the name inside it or remove it` where `{wrapper}` is `:global()` or `:local()`                                                         |
| CSS Modules identity collision                               | `CSS Modules generated name collision: {name} in {first} and {second}; rename one local name or file`                                                                                                                     |
| Cross-file CSS Modules composition                           | `CSS Modules cross-file composes is unsupported in {stylesheet}: {specifier}; compose within this file or use a global name`                                                                                              |
| Consumer `file` loader on a type that Mokly does not deliver | `file loader cannot deliver {file}; use a binary or text loader for this type`                                                                                                                                            |
| JavaScript reaches CSS outside the side's allowed roots      | `module {logical-module} is outside sourceRoot and selected dependency roots`, at the importing source location                                                                                                           |
| Missing mapped repository source                             | `module {logical-module} has no source in this side`, at the importing source location                                                                                                                                    |
| Missing mapped source eligible for the workspace hint        | `module {logical-module} has no source in this side; set moduleResolution.sourcePackages for {package}`, at the importing source location                                                                                 |
| Late local CSS `@import`                                     | `CSS @import must come before style rules in {stylesheet}: {specifier}; move the import before other rules`                                                                                                               |
| Quoted local string URL in `image-set()`                     | `image-set() string URL is unsupported in {stylesheet}: {url}; wrap the URL in url() so Mokly can validate and deliver the asset`                                                                                         |
| Root-absolute CSS URL                                        | `root-absolute CSS url() is not portable in {stylesheet}: {url}; use a path relative to the stylesheet`                                                                                                                   |
| Relative CSS URL missing, non-file, or escaping              | `CSS asset is not a regular file inside repoRoot in {stylesheet}: {url}; move it inside the repository or fix the relative path`                                                                                          |
| Relative CSS URL with an unsupported extension               | `unsupported CSS asset extension in {stylesheet}: {url}; use .avif, .bmp, .gif, .ico, .jpeg, .jpg, .png, .svg, .webp, .eot, .otf, .ttf, .woff or .woff2`                                                                  |
| Non-portable asset route                                     | `CSS asset route is not portable: {file}; rename every path segment to be URL-safe (letters, digits, dot, underscore, tilde or hyphen; @scope only after node_modules; no spaces or device names)`                        |
| Non-portable JavaScript asset route                          | `asset route is not portable: {file}, imported by {module}; rename every path segment to be URL-safe (letters, digits, dot, underscore, tilde or hyphen; @scope only after node_modules; no spaces or device names)`      |
| Missing or invalid local CSS `@import`                       | `could not resolve CSS @import in {stylesheet}: {specifier}; use an existing stylesheet inside repoRoot`                                                                                                                  |
| Missing CSS `@import` eligible for the workspace hint        | `could not resolve CSS @import in {stylesheet}: {specifier}; set moduleResolution.sourcePackages for {package}`                                                                                                           |
| `lightningcss` bundle failure                                | `could not bundle CSS {root}: {detail}; fix the stylesheet and rebuild`                                                                                                                                                   |
| PostCSS plugin throws                                        | `PostCSS plugin {plugin} failed for {stylesheet}: {detail}; fix the plugin configuration or stylesheet`                                                                                                                   |
| The Vite setup cannot transform a stylesheet                 | `Vite plugin {plugin} failed for {stylesheet}: {detail}; fix the Vite setup or the stylesheet`                                                                                                                            |
| Plugin reports a nested renderer-owned import                | `PostCSS plugin {plugin} reached renderer-owned CSS in {stylesheet}: {excluded} via {intermediate}; import it only from the renderer, import it directly so Mokly can prune it, or use Tailwind @reference`               |
| Malformed plugin dependency message                          | `PostCSS plugin {plugin} reported an invalid dependency for {stylesheet}; report a file or directory path and optional glob`                                                                                              |
| Missing or non-file explicit plugin dependency               | `PostCSS plugin {plugin} reported a missing dependency for {stylesheet}: {file}; make it a regular file or correct the plugin`                                                                                            |
| Missing or non-directory plugin directory dependency         | `PostCSS plugin {plugin} reported a missing directory dependency for {stylesheet}: {directory}; create the directory or correct the plugin`                                                                               |
| Document references a plugin-reported dependency             | `protected target {reference}: PostCSS plugin {plugin} reported it as a dependency of {stylesheet}; exclude it from the plugin's sources (Tailwind: @source not "{relative-file}" or source(none) with explicit @source)` |
| Document references a file that the Vite setup reported      | `protected target {reference}: the Vite setup reported it as a dependency of {stylesheet}; exclude it from the plugin's sources (Tailwind: @source not "{relative-file}")`                                                |
| Document references an imported stylesheet or asset          | `protected target {reference}: imported by {importer}; reference the delivered route under static/mokly-generated/ or keep a separate public copy`                                                                        |

An import is eligible for the workspace hint when lookup by package name
reaches a target below a subfolder of the package root. An entry of `false`
suppresses the hint when lookup reaches it.

The three protected-target rows are `<reason>` texts of the document-link
diagnostic below; the policy denial names the lister so the author can act
on it. `{relative-file}` is the path from the offending stylesheet's
directory to the referenced file, prefixed with `./` when neither `.` nor
`..` starts it, with POSIX separators. A missing directory is reported after
a missing explicit file, and a directory error names the reported logical
path. Reports outside the repository or physically under `node_modules` are
ignored, never errors.

Under the [Vite adapter](./mokly-vite-adapter-styles.md#stylesheet-transforms),
the imported stylesheet row also applies when a document references a file
that only a `composes` of a CSS Module reads. Then `{importer}` is that CSS
Module.

A link or a `url()` that names a bundled route absent from the current
generation never reads a stale file. It fails with the document-link
diagnostic of the [referenced closure](./mokly-public-closure.md):
`document links and resources are invalid:\n- {source-route}: missing target {reference}`.

A sidecar failure while `processCss` runs, that is a crash, a timeout, or a
protocol error, uses the [fail-closed codes](./mokly-sidecar.md#fail-closed-rules)
of the sidecar contract. Under the Vite adapter, the same rule holds for a
sidecar failure while the setup transforms a stylesheet. These stylesheet
processing diagnostics are errors under the
[build warning contract](./mokly-build-warnings.md).

Changes can report a Git-ignored stylesheet with
[`ignored-module`](./mokly-comparison-packages.md#ignored-modules).
