# Render Sidecar

The render sidecar is the Node process that the Mokly binary starts to compile,
describe, and render catalogue modules. It uses esbuild by default and can use
Vite. The [render sidecar contract](../../../../docs/protocol/mokly-sidecar.md)
defines its requests and results. The
[package README](../../README.md#how-mokly-runs-your-code) explains how Mokly
runs authored code.

## Development

The [package README](../../README.md#development) gives the build and test
commands. The `tests/sidecar_*.test.ts` files at the repository root test the
sidecar. The `tests/sidecar_vite*.test.ts` files test the Vite compile path.

## Key Code

- [`src/sidecar.ts`](../sidecar.ts) is the sidecar process entry, which
  reads framed requests from the binary and writes one response for each. For
  a request with `quiet: true`, it silences consumer output until the reply.
- [`src/sidecar/process-end.ts`](./process-end.ts) holds `endIdleProcess`,
  which `src/sidecar.ts` calls when its request loop is over. It ends the
  process after half a second in which only message ports kept it alive, and
  leaves it alone while a file, a timer, a socket or a child of the consumer
  is active. Node does not report work in a worker thread or in its thread
  pool, so that work does not hold the end back. `drained` waits until a stream is written.
- [`src/sidecar/heap_growth.ts`](./heap_growth.ts) holds
  `configureHeapGrowth`, which `src/sidecar.ts` calls before it loads
  `Session`. When `MOKLY_HEAP_GROWTH_PERCENT` holds a whole percent from 1 to
  100, it runs the same Node once with `--heap-growing-percent` at that
  percent, an empty script, and no output. It sets that V8 flag only when this
  probe succeeds. A Node without the flag
  keeps V8's default heap growth, and the sidecar prints nothing. The
  [sidecar memory contract](../../../../docs/protocol/mokly-sidecar-memory.md#sampling-and-recycling)
  owns the rule.
- [`src/sidecar/preload-lookup.ts`](./preload-lookup.ts) is a program of its
  own. The core runs it to find the modules of `NODE_OPTIONS` for one side, and it
  writes the results of `preloadAnswers` in
  [`src/sidecar/preload-addresses.ts`](./preload-addresses.ts). That function
  asks Node for each module, first from the sources of the side and then from the
  working repository, by the
  [preload rules](../../../../docs/protocol/mokly-sidecar-preloads.md). It gives
  the address that a process of a base needs, the options with which such a process
  loads `base-preload.cjs`, the options with which a trial loads
  `preload-record.cjs`, and the path of each file of the repository.
  [`src/sidecar/preload-trial.ts`](./preload-trial.ts) is the program that the
  core starts before the first process of a side to try a value of `NODE_OPTIONS`. Its
  output tells that Node loaded each module of the value.
- [`src/sidecar/preload-record.ts`](./preload-record.ts) is the `--require` module of
  a trial, which the package holds as `preload-record.cjs`. It writes each file that the
  modules of `NODE_OPTIONS` load or read, for the render keys, through
  [`src/sidecar/preload-records.ts`](./preload-records.ts), and
  [`src/sidecar/node-programs.ts`](./node-programs.ts) tells which commands can start
  another Node process. For the thread of the
  asynchronous loaders,
  [`src/sidecar/preload-record-loader.ts`](./preload-record-loader.ts) does the same. The
  core marks the trial with the variable `MOKLY_PRELOAD_RECORDS`, which holds the working
  repository. The module removes it, so that child processes write nothing. The threads know
  the trial from the environment data of `node:worker_threads`, where the module also counts
  the threads that started without it and the threads that run.
  [`src/sidecar/trial-files.ts`](./trial-files.ts) removes the files that a module created
  with an exclusive flag at the end of the trial.
- [`src/sidecar/late-preload-loads.ts`](./late-preload-loads.ts) adds the repository
  files that Node loads later to each render, when the core sets `MOKLY_LATE_PRELOADS`.
  It observes from the start of the sidecar to the first request with Vite, which has its
  own records.
- [`src/sidecar/base-preload.ts`](./base-preload.ts) is the `--require` module that the
  core puts in front of the other modules of `NODE_OPTIONS`, when the first trial fails. The
  package holds it as one CommonJS file, `base-preload.cjs`. It answers a lookup of these
  modules from the installation when Node finds nothing, through
  [`src/sidecar/preload-packages.ts`](./preload-packages.ts), which follows the files that
  these modules load. It reads the two source folders and the first files from a
  `--disable-warning` option of `NODE_OPTIONS`, so a process that gets only this variable works too. Node looks up asynchronous loaders in a thread of their own, where
  [`src/sidecar/base-preload-loader.ts`](./base-preload-loader.ts) does the same.
- [`src/sidecar/timing-output.ts`](./timing-output.ts) holds `timingOutput`,
  which wraps standard error: timing records start on their own line and use
  the original writer, and its `quiet` control drops every other write.
- [`src/sidecar/session.ts`](./session.ts) holds `Session`, which
  dispatches each sidecar request to its method. It passes the params of a
  `prepareContext` request to `PostcssWorkers.prepare` and answers without
  waiting for the child. It splits each `bundle` request with
  `splitBundleRequest` and gives only the settings to the reuse check, the
  compile, the identity, and the restore. A
  `bundle` request starts no PostCSS child. When the bundle fails, the session disposes
  the context of its `preparation` before it returns the error. It gives a
  `CaptureDurability` only to a `full` esbuild request. It ignores a
  `restoreGeneration` request for an id that it already holds. It adds each
  generation that a `restoreGeneration` request installs to a `WeakSet`. Both
  reply forms of `bundle` follow the same checks of `reuse` and the same size
  check of `bundleResult`. A full reply says in `reused` whether `reuse` selected
  a generation, and each compile path answers `false`. The reply is a short
  `RestoredBundle` under the
  [restored reuse rules](../../../../docs/protocol/mokly-sidecar-recipes.md#restored-reuse)
  only when `reuse` selected a generation of that set, the size check kept the
  same reuse evidence, and the result has no plan. Every other `bundle` reply
  is the full result, such as after a fresh compile or after the reuse of a
  generation that a `bundle` request installed. A generation that a `bundle`
  request installs replaces the generation of an equal id, and it is never in
  that set.
  It keeps one `KeptContext` for the guarded compiles of its `serveEdit`
  requests, emits an `esbuild` operation for each of its rebuilds, and
  disposes of it at `shutdown`. After each `bundle` request with
  `endService` on Mokly's own compiler, also a failed one, it calls
  `KeptContext.endIdleService`. A `vite` bundle request never ends the
  service.
  It sends `vite` bundles and `transformViteCss` requests to `ViteCompiler`,
  and awaits `evaluateVite` before describing or rendering a Vite generation.
  It runs each Vite request inside `withViteRequestEnvironment`: a `bundle`
  request with `vite`, a `transformViteCss` request, a `restoreGeneration`
  request of a Vite recipe, and each request on a Vite generation. So each
  Vite request defaults `NODE_ENV` to `development`, also after a recipe
  restore, and an inherited value takes precedence.
- [`src/sidecar/bundle-request.ts`](./bundle-request.ts) holds
  `splitBundleRequest`, which splits a `bundle` request into its bundle
  settings and its request-only `capture`, `plan`, `preparation`, `endService`,
  `expectedWrites`, and `mainFolders` values. An omitted `capture` selects `full`. The type check
  fails when the request has a key that is neither a setting nor one of these
  values, so a new request-only value cannot reach the settings.
- [`src/sidecar/paths.ts`](./paths.ts) holds `consumerRequire`, which resolves
  the peers that Node loads. When the compile has no `conditions`, it runs the
  lookups in a nested esbuild build with an empty list, so that esbuild's
  default `module` condition does not select a peer. That build runs the
  evidence plugins of the compile, which record the lookups.
- [`src/sidecar/transport.ts`](./transport.ts) splits and decodes
  the binary's typed requests and limits the size of each response. Its
  `encodeResponse` encodes each response with `jsonText` from
  [`src/sidecar/json.ts`](./json.ts), which sorts object keys in UTF-16
  order and keeps negative zero.
- [`src/sidecar/describe.ts`](./describe.ts) holds `describe`, which
  evaluates the bundle and collects the definitions of the entry modules and
  the stories files. It registers each definition in the `RegistryBridge` with
  the graph of its entry module, inside `RegistryBridge.registerEntries`, so
  the registrations of one scan share one path walk of each graph. It checks
  the definition references and the links of each graph there. It walks each
  stories file once. After the stories files register their components, it
  adds the registration records of `StoryComponents` to the definitions as
  `storyRegistrations`. It adds the `repositoryLoads` of a Vite base. Its local
  `withSource` helper turns the error of one step into `bundle-failed` that names the
  failing source, else the entry and stories files.
- [`src/sidecar/export-order.ts`](./export-order.ts) holds `orderedExports`,
  which restores source order with parsed names from the `ExportNameCache` of
  [`src/sidecar/export-name-cache.ts`](./export-name-cache.ts) that its caller
  passes. `describe` keeps one bounded cache for the process and passes it to
  `orderedExports` and `describeStoryFile`. Each call reads the current
  namespace values.
- [`src/sidecar/story-reader.ts`](./story-reader.ts) holds
  `readStories`, which composes CSF 2, CSF 3, and CSF Factories. It takes the
  preview of the stories file's Storybook folder from the `previews` export of
  the virtual entry. It gives Storybook that whole preview module, so that
  Storybook reads each preview setting from the default export and then from
  the named exports, or the composed settings of a `definePreview` preview. It
  loads `@storybook/react` from the entry that `storybookReact` of the compiled
  recipe gives for the folder, else from the configuration directory. Before it
  composes a story, it lists the eligible exports in source order with
  Storybook's `includeStories` and `excludeStories` filters and the combined
  tags. It composes each eligible story on its own, for `describe` and again
  for each render. So it never composes an excluded story, and a render
  composes only its own story. It keeps Storybook names, tags, descriptions,
  the folder, and the `beforeAll` hooks that `previewSetupHooks` reads. It
  passes the cache from `describeStoryFile` to `orderedExports`. For a render,
  it wraps the `beforeEach` hooks of the project, the meta, and the story, so
  that each returned cleanup goes to the cleanup list of that render. It wraps
  the loaders of these levels with `followLoaders`. It also adds a first project
  loader that gives the render the context that `load()` prepares.
- [`src/sidecar/story-hooks.ts`](./story-hooks.ts) copies the annotations of a
  story for one render, with the wrapped hooks or loaders. It leaves the loaders
  of a story that a copy could change as they are. `readStories` puts the
  authored story back into the context that Storybook gives to each loader,
  hook, and decorator.
- [`src/sidecar/story-loaders.ts`](./story-loaders.ts) holds `followLoaders`,
  which collects the promises that the loaders of one render return, and changes
  no result. When the story fails, `countLateLoaders` counts them until they
  end. It keeps no promise, so the data of a failed view can go.
  `refuseLateLoaders` sends `fresh-worker-required` while one of them runs.
  `Session` calls it before `describe` and before each render.
- [`src/sidecar/story-ids.ts`](./story-ids.ts) caches published IDs from
  Storybook's source indexer and the first matching stories entry.
- [`src/sidecar/stories.ts`](./stories.ts) holds `describeStoryFile`,
  which collects one stories file. It makes the first included story the
  parent and the other stories its variants. It records each story's data
  args, control hints, and ignored `mokly` parameter values, and omits
  function and React element args without warnings.
  `withStorybookIds` adds published IDs to the `describe` reply using the
  compiled story sources and `DescribeParams.storybookEntries`. Later
  requests can apply new entries to the same evaluated definitions.
- [`src/sidecar/story-parameters.ts`](./story-parameters.ts) holds
  `readStoryParameters`, which reads a story's `mokly` parameter into the
  globals of each viewport and colour scheme, and into the ignored values with
  their paths and reasons. It reads no value under an unknown name.
- [`src/sidecar/story-parameter-merge.ts`](./story-parameter-merge.ts) holds
  `composeMoklyParameter`. Storybook's merge reads each value of the `mokly`
  parameter when two levels set it, also under an unknown name. When the
  project, the meta, or the story holds a getter under an unknown name, this
  function hides the parameter of the project and the meta from Storybook. It
  then merges the levels with Storybook's `combineParameters`, with `null` in
  place of each such getter, so that the name stays for the warning. Without
  such a getter, or with one level, the story gets what Storybook gives. The
  check reads property descriptors only. So it does not find a getter that
  another getter returns, or a getter inside the value of an unknown name. A
  story of a `definePreview` preview merges its parameters while its module
  loads, before this function runs.
- [`src/sidecar/story-setup.ts`](./story-setup.ts) holds
  `previewSetupHooks`, which reads `beforeAll` hooks from the core annotations
  first. For a `definePreview` preview, it then reads the addons and the
  preview settings. For a plain preview, it reads the default React renderer
  annotations and then the preview module. It also holds
  `setupStories`, which keeps one active `beforeAll` setup for the process,
  keyed by its generation and its Storybook folder. It runs the hooks in order
  and keeps each cleanup that a hook returns. When a hook throws, it runs the
  cleanups of the hooks before it. Before a story of another generation or
  folder sets up, it runs the cleanups of the active setup. `drainCleanups`
  runs a cleanup list in reverse order, runs each cleanup once also when one
  throws, and returns the first error. A `beforeAll` cleanup runs in the async
  context of its hook, so a Mokly helper in it finds the render session of the
  hook, also after a new compile. The active setup holds its
  generation through a `WeakRef`, so a released generation does not stay in
  memory because of a setup without a cleanup. It
  remembers each setup failure by its generation and folder, and it throws
  that failure again for each later story of that pair. It also holds a copy
  of what the nested React renders of the hooks recorded, such as their taken
  ids and their markers. `startFromSetup` in `story-render.ts` runs the hooks in
  a session of their own and starts each story from this copy, so the ids and
  the markers of a story do not depend on which view ran the hooks.
- [`src/sidecar/render.ts`](./render.ts) holds `render`, which
  renders screens and Mokly components inside the renderer that
  `handleRenderer` gives. It, `page-render.ts`, and `story-render.ts` run the
  author's render in `AuthoringRuntime.render`. It calls
  `failOnAuthoringErrors` of
  [`src/authoring/errors.ts`](../authoring/errors.ts), which fails the render
  with the first error of Mokly's own code, also when a `Suspense` boundary or
  the author's code caught that error. It keeps one record of the running render
  in a module variable, with the session and that error, because a render is
  synchronous and an `AsyncLocalStorage` is empty or out of date in a listener
  of another async context. `AuthoringRuntime.currentSession` reads this record
  first. Outside a render, such as in a loader of a story, it reads the
  `AsyncLocalStorage` that `withSession` fills. A helper
  reads its props outside `withAuthoringErrors`, so an error of an author's
  getter gets no mark.
- [`src/sidecar/page-render.ts`](./page-render.ts) holds `renderPage`, which
  runs the callback of a page definition and finishes its document.
- [`src/sidecar/part-renderers.ts`](./part-renderers.ts) holds
  `partOfFile`, the one rule that gives the part of an entry module or a
  stories file, `filedParts`, the parts of the entry modules and stories files
  of a request, `rendererFiles`, the renderer module of each part once, in
  part order, `graphRenderers`, the renderer modules that a Vite folder graph
  runs, and `handleRenderer`. On both compile paths, `handleRenderer` gives a
  screen or component render the renderer of the part of the module that its
  handle names, from the exports of the graph of that module.
- [`src/sidecar/render-markup.ts`](./render-markup.ts) holds `renderMarkup`,
  which renders React to static markup, collects styles, and checks the
  markup for invalid markers and reserved elements.
- [`src/sidecar/marker-tokens.ts`](./marker-tokens.ts) holds `markerToken`,
  which gives each boundary token of a marker its random value, and
  `checkMarkerTokens`, which checks the tokens of a render after the markup
  walk. A marker pair whose two tokens never reach the output passes. A pair
  that lost one token, and a recorded token anywhere else in the output, fail
  the render, also when numeric character references write the token, under the
  [marker rules](../../../../docs/protocol/mokly-sidecar-render-records.md#results).
- [`src/sidecar/render-usage.ts`](./render-usage.ts) holds `renderedUsage`,
  which `renderMarkup` calls. It keeps the instance records whose instance
  region reached the output, and the slot records of those instances. It
  drops the region ids of the slot placements that did not reach the output.
  It closes up the input order of each scope. It marks a displaced use as
  `numbered` only when a use that holds its id reached the output.
- [`src/sidecar/story-render.ts`](./story-render.ts) holds `renderStory`.
  It first awaits `setupStories`, so that the `beforeAll` setup of the story's
  generation and Storybook folder is active before it composes a fresh portable
  story. Then it puts the requested data props on the story's args, removes
  each data arg that the request leaves out, and sets the view globals from the
  story's `mokly` parameter and the view. It awaits `load()`, and renders the
  story's `unboundStoryFn` on the context that `load()` prepared, so that the
  loaders, the hooks, the decorators, and the markup share one context. A
  Storybook without that function keeps the portable story call. It runs the
  render's `beforeEach` cleanups in reverse order after markup or when story
  preparation or rendering fails.
  A story error result carries the export ID, display name, and reason in
  logical source space. Mokly's authoring errors, coded errors, and errors
  from its output checks fail the request.
- [`src/sidecar/storybook-folders.ts`](./storybook-folders.ts) holds
  `storybookFolder`, which gives the Storybook folder of a stories file from
  the part of the file, or none when the part names none, and
  `storybookFolders`, the sorted folders of the stories files.
  `storybookPeer` gives the Storybook React module selected for a folder.
  `storybookCandidates` gives the `main` or `preview` file names of a folder in
  Storybook's extension order. `probePreviews` makes the original preview
  selection of each folder before the compile: the first candidate that is a
  regular file, with its resolved file, and the names of the absent
  candidates. Its `PreviewProbe` also keeps the digests of the other present
  candidates and the link targets that the probe saw. `previewModules` gives
  the selected files, and `previewFiles` the paths that they have in their
  folders, which a failed evaluation names. `namePreviews` adds each logical name from the compiler's
  entry edges. `recordPreviewInputs` adds every candidate to the
  physical and metadata inputs, and `previewsCurrent` checks the selection
  again before a reuse.
- [`src/sidecar/storybook-main.ts`](./storybook-main.ts) holds
  `storybookFrameworks`, which the `loadStorybook` method of `consumerRequire`
  in [`src/sidecar/paths.ts`](./paths.ts) calls when the configuration
  directory does not resolve `@storybook/react`. The esbuild compile calls
  `loadStorybook` from its peer lookup with the `main.*` cache of the call.
  The Vite compile calls it after `ViteContext` opens the setup. The reuse
  probe and the Vite stylesheet transform do not call it. The compile loads
  the selected `main.*` for each folder and reads its `framework` setting.
  Only that load supplies input evidence for the framework lookup. It skips
  the `stories` setting, which the discovery or link read uses.
  Then it resolves `@storybook/react` from the framework package. A
  framework named by an absolute directory resolves through its
  `package.json`. When a step finds no file or package, it throws the error
  that the lookup of `@storybook/react` from the configuration directory gave.
  [`src/sidecar/load-storybook-main.ts`](./load-storybook-main.ts) runs the
  project's Storybook loader in a worker thread from
  [`src/sidecar/storybook-main-worker.ts`](./storybook-main-worker.ts), so
  that the TypeScript loader that Storybook registers and the module cache of
  `main.*` stay local to one read, also across edits in Serve. The worker
  resolves Node imports with the side's installation and repository mapping.
  It clears Mokly's aliases, conditions, main fields, extensions, and loaders.
  The worker sends each whole-file digest that it observes to its parent at once.
  `MainReads` in [`src/sidecar/storybook-main-reads.ts`](./storybook-main-reads.ts)
  keeps each distinct one, so `loadMain` gives the inputs also when `main.*` ends
  the worker without a reply. For such an end it leaves out the files that the load
  changed itself, which `observeWrites` in
  [`src/sidecar/storybook-main-writes.ts`](./storybook-main-writes.ts) reports.
  `MainChanges` in [`src/sidecar/storybook-main-changes.ts`](./storybook-main-changes.ts) takes
  what each such path held before the first call and directly after each one, with every path
  below a folder that the load made. A copy into a folder with files counts only for the files
  that it changed. Before the first process or thread of the load starts, the worker waits while
  the parent looks with `walkFolders` in
  [`src/sidecar/storybook-main-walk.ts`](./storybook-main-walk.ts) at the folders and paths
  that `watchMainFolders` took from the request. At the end of the load, `changedFolders` in
  [`src/sidecar/storybook-main-walk-changes.ts`](./storybook-main-walk-changes.ts)
  compares them with the disk. After each load,
  `MainReads.load` gives what the load read and these files and folders as the load left them, and
  `src/sidecar.ts` sends both as the `mainLoad` event of `mainLoadFrame` through `observeMainLoads`. The worker takes
  the digest of each repository file that the load opens for reading, from the descriptor
  before the caller reads, and it returns the resolved name of a read through
  a link beside the authored name. The request names the one field that the
  worker reads, `stories` or `framework`. Storybook selects the file once, and
  the worker checks, loads, and reports that file. A loader failure names it, the
  installed Storybook version, and the tested range. The result gives the
  `@storybook/react` entry of each folder, which the compiled recipe keeps as
  `storybookReact`, and the dependency directories that the loads used, which
  the recipe adds to `unmappedDependencyDirectories`. The same file holds
  `readStorybook`, which `Session` runs for a `readStorybook` request before
  discovery. It finds the `main.*` of one folder and resolves the `storybook`
  package from the configuration directory, else from the parent of the
  folder. The worker passes each `stories` entry to Storybook's
  `normalizeStoriesEntry`. The result keeps the ordered entries, title
  prefixes, and path matchers for discovery and story IDs.
  It reports dependency directories, file digests, and absent and unreadable
  candidates. A required read returns `mainError` with these files when the selected
  configuration cannot supply valid entries. An optional read can use empty entries in
  that case. [`src/sidecar/storybook-main-candidate.ts`](./storybook-main-candidate.ts)
  reads each candidate and records whether it is readable, a folder, absent, or
  unreadable. `evaluatedMain` gives the file that Storybook evaluates, which is
  the entry file for a folder, the files that decide it, and the paths that Node
  skips before it and Serve can watch. For a folder without an entry file, it gives
  the folder, so that the load fails with Storybook's own message.
- [`src/sidecar/storybook-inputs.ts`](./storybook-inputs.ts) holds
  `recordStorybookInputs`, which `bundleRecipe` and `viteMetadata` call. It
  records the fallback's reads and the direct lookup's `package.json`
  candidates, including absences, as physical inputs. Paths inside the source
  root or a selected dependency directory also become metadata inputs.
  Complete reuse evidence adds each file as an identity input. Conflicting
  observations of a file make the compilation ineligible for reuse.
- [`src/sidecar/storybook-load.ts`](./storybook-load.ts) holds
  `withStorybookIo`, the shared guard that every load of Storybook's modules
  goes through. `Session` runs each request inside it, and `readStories`,
  `loadStorybookVite`, and the `main.*` worker also call it. Its first call in
  a thread installs a Node resolve hook and a Node load hook, and wraps the
  `mkdir`, `rm`, and `writeFile` calls of `fs` and `fs.promises`. The wrapped
  calls drop each write under a `node_modules/.cache/storybook` folder or
  under the `storybook` folder of `CACHE_DIR`, so Storybook's file system
  cache writes no file. The resolve hook is `resolveStorybookNextIo`. The load
  hook gives each load of four modules, through `import`, `require()`, or
  `createRequire()`, one adapter module that re-exports the original module:

  - Storybook's telemetry module turns telemetry off, and its `telemetry`
    does nothing.
  - The `viteFinal` hook of the `@storybook/nextjs-vite` preset runs through
    `withNextPostcss`, also when another preset loads that preset.
  - The `env` hook of Storybook's common preset runs through
    `replaceStorybookEnv`.
  - The plugin factory of `vite-plugin-storybook-nextjs` gets its `dir` from
    `nextDirectory`. It first calls `refreshNextEnv`, and it passes its plugins
    through `withNextFonts`, both with that directory.

  `mixedLoadHooksSupported` in
  [`src/sidecar/postcss-loader-options.ts`](./postcss-loader-options.ts) tells
  the Node releases that load a CommonJS module for which an asynchronous loader
  gives no source: 22.22.3, 24.11.1, 25.1, later releases of each of these lines, and
  each newer line. In the other releases, the
  load hook reads the source of a CommonJS module that an asynchronous loader
  leaves empty, such as the one of Storybook. When a hook gives the source of an
  imported CommonJS module, Node can also look up its packages before any resolve
  hook runs: each release does so for a source that went through an asynchronous
  loader, and each one before 24.18 and 26.2 for the source of any hook.
  `nativeRequire` in [`src/sidecar/vite-node-files.ts`](./vite-node-files.ts) keeps
  Node's own `require` for such a module, which has no such fault. The hook
  applies it to each module whose source it reads, and on Node 22 to every
  load. The Vite hooks of `vite-node-peers.ts` and `vite-config-resolution.ts`
  apply it in the other affected releases only, so the two sides run the same
  loaders of a project. The hook of `vite-node-peers.ts` runs outside the hooks that a setup registers.
  Node's own `require` skips the asynchronous loaders of a project, so no other
  load gets it. It also needs a file, so a module that only a hook knows stays
  as it is. The guard changes no environment value, so presets and stories read
  the environment of the process.

### esbuild Compilation and Reuse

- [`src/sidecar/bundle.ts`](./bundle.ts) holds `bundle`, which
  compiles the catalogue modules. Each call shares its read bytes across
  attempts, while each attempt keeps its own consumed-file and CSS-module
  records. `startCapture` in
  [`src/sidecar/bundle-capture.ts`](./bundle-capture.ts) creates that shared
  state. It also keeps the `PreviewProbe` of the call and the `main.*` reads,
  so every attempt of a call uses the original preview selection and reads
  each `main.*` once. Each attempt takes its esbuild options and plugin order
  from `bundleOptions` in
  [`src/sidecar/bundle-options.ts`](./bundle-options.ts).
  A native compile treats a handled `require` failure as an error. Serve edit
  compiles retain diagnostics for `require` targets that can be unknown until
  evaluation. esbuild resolves most imports itself, and
  [`src/sidecar/native-plan.ts`](./native-plan.ts) classifies the
  result. It plans a second compile when esbuild's own resolution would change
  the bundle. Its `planNative` records each planned import through
  `PlanBuilder` and reports whether the native compile is exact. It also
  records selected native targets for the candidate collector of a captured
  compile. An uncaptured native Serve edit leaves relative imports to esbuild
  through a fixed filter. A skipped relative external edge makes its native
  result inexact, so its fresh plan drives the complete planned compile.
  Captured native attempts keep the broad consumer filter because the evidence
  callback already needs the Go/Node packet. A failed native compile compiles
  again with full resolution. The
  resolve callback of `consumerPlugins` in
  [`src/sidecar/plugins.ts`](./plugins.ts) applies the resolution
  mode of
  [`src/sidecar/native-resolution.ts`](./native-resolution.ts). Its load
  callback takes the esbuild loader of a file from
  [`src/sidecar/source-loaders.ts`](./source-loaders.ts), and sends each
  resolved `.css` file to `stylesheetLoader` in
  [`src/sidecar/stylesheet-loader.ts`](./stylesheet-loader.ts), so the file and
  not the written name makes an import a stylesheet import. The loader marks
  the code that it generates with a private `pluginData` value, and
  `generatedNamespace` lets only that code import Mokly's reserved modules. A
  complete planned compile resolves each import outside its plan with the full
  resolver. A `full` call keeps the native plan, also of an exact native
  compile. In a `full` call, one full capture owner and one preparation serve
  every attempt. A `serveEdit` call creates no full capture owner, no evidence
  plugin, and no durability check. It still records the consumed sources, the
  module graph, the metadata digests, and the directory lists.
  [`src/sidecar/bundle-entry.ts`](./bundle-entry.ts) builds the
  virtual entry module. Its `previews` export holds the selected preview of
  each Storybook folder, keyed by the folder. On esbuild, the entry loads each
  preview with `require`, so a CommonJS preview and an ES module preview give
  Storybook the same exports. On Vite, it imports each preview as a namespace.
  The entry imports the renderer of each part once, and its `renderers`
  export maps each part that names a renderer to its module. A Vite folder
  graph names the renderer modules that it defers. The entry then leaves them
  out of its imports and exports `loadRenderers`, a loader of each by its
  module, and `entryModule` returns the absolute path of each with its module.
  `configuredFiles` in
  [`src/sidecar/configured-files.ts`](./configured-files.ts), the
  first plugin of each attempt, resolves each of its imports to the canonical
  configured file or selected preview file, so TypeScript `paths` never apply
  to it. Without a captured probe, `entryModule` runs `probePreviews` itself.
  It returns the probe. The recipe records its selections and their compiler
  edge names as `storybookPreviews`. `rootModules` gives the edge name of each
  entry module, stories file, and renderer, which the recipe, or each folder
  graph, records in its own `rootModules`. `restore` adds the selected files to
  the configured files.
- For a `serveEdit` call with a plan, `bundle` runs no native compile. It
  starts with a guarded planned compile, in which esbuild itself resolves the
  selected safe relative specifiers of the plan. `PlannedRelative.create` in
  [`src/sidecar/planned-relative.ts`](./planned-relative.ts) classifies the
  relative specifiers of the plan on each request. A specifier is safe when
  none of its planned targets has distinct parse settings, such as a package
  `type` or `tsconfig.json` settings. Each of its targets must also keep its
  planned side-effect flag. `create` also counts the planned imports of each
  safe specifier. The resolve callback of `consumerPlugins` takes every
  specifier outside the selection. Its filters come from `specifierFilter` in
  [`src/sidecar/specifier-filter.ts`](./specifier-filter.ts). The selection
  comes from `selectSpecifiers` in
  [`src/sidecar/specifier-selection.ts`](./specifier-selection.ts). It sorts
  the safe specifiers once, by planned imports per character, highest first.
  In that order, it adds a specifier to a trie only when its new nodes keep
  the trie within 24,000 nodes. A specifier adds one node for each character
  after the prefix that it shares with the trie. A specifier that does not fit
  stays out, and a later specifier can still fit. So the selection prefers
  frequent, short safe specifiers within its node bound. `specifierPatterns` in
  [`src/sidecar/specifier-patterns.ts`](./specifier-patterns.ts) reuses that
  trie. It measures each distinct subtree once. It then emits the exact
  complement of the trie as disjoint patterns of bounded size, so no step
  builds one large pattern. Together the patterns match every specifier except
  the selected specifiers. When the patterns would pass their total bound,
  `specifierFilter` keeps no specifier. It caches one result, keyed by a
  digest of the freshly classified safe specifiers and their planned import
  counts. Every request still checks the target parse settings and side-effect
  flags. The cache keeps only that digest, the final patterns, and the
  selected specifiers. It keeps no trie, subtree sizes, import counts, plan,
  or filesystem facts. An unsafe specifier, a specifier outside the plan, and a
  safe specifier that the selection leaves out keep the callback. So an edit
  that adds a new specifier, such as `./new-file`, resolves it with the full
  resolver in the same compile. When `create` keeps no specifier, the compile
  is the complete planned compile. The callback records the importer,
  specifier, and kind key of each outer import that it answers, never of an
  inner resolution that a plugin requests. After the compile,
  `PlannedRelative.verify` checks each internal relative edge between physical
  files whose key the callback did not answer. When its key has a plan entry,
  its target must equal the planned path. When the selection holds its specifier,
  preparation already proved the parse settings and side-effect flag of that
  target. Every other edge, also one without a plan entry, needs
  `classifyNativeTarget`, which `planNative` also uses. Its target must map to
  itself, with no distinct parse settings and no module fallback, and a
  planned edge must keep its planned side-effect flag. So an omitted safe
  specifier can pass, while a target with distinct parse settings or another
  side-effect flag fails, even at the planned path. The metadata facts behind
  these checks must also stay unchanged from before preparation until the end
  of the proof. After its last metadata read, `MetadataProof` in
  [`src/sidecar/metadata-proof.ts`](./metadata-proof.ts) stats each
  `package.json`, `tsconfig.json`, and `jsconfig.json` that gave such a fact.
  It also checks the directories and links that locate those facts.
  Each must pass `mature`, the age guard of
  [`src/sidecar/capture-runtime.ts`](./capture-runtime.ts), against a start
  time. The sidecar takes that time before `PlannedRelative.create` reads any
  fact. So a change after that start fails the proof, also when a later write
  restores the old bytes. A change within the age guard before that start
  fails it too. The same rule proves a file or directory that only the proof
  reads, after the compile. A file or directory that the proof cannot stat
  also fails the proof. The whole proof needs no esbuild call and never waits.
  It creates no `CaptureDurability` and keeps no stamp after the request. A
  failed proof discards the guarded result. Each external edge
  whose specifier the selection holds also discards it, because such an edge has no
  target. Examples are a relative `require.resolve` and a failed relative
  `require` inside `try`. An external relative `require.resolve` or
  `require` edge that the callback did not answer discards it too. `verify`
  records the observations of the unanswered internal edges only after every
  edge passes. Their names are relative, and dependency usage records only bare
  names, so they add none.
  After a discarded result or a failed guarded compile, `bundle` runs the
  complete planned compile, in which the callback takes every import. That
  compile gives the result or the error. A guarded result that stands has the
  output, the evidence, the watch inputs, and the returned plan of the
  complete planned compile.
  The guarded compile rebuilds the kept context of the session; the complete
  planned compile is always a fresh build.
- [`src/sidecar/kept-context.ts`](./kept-context.ts) holds `KeptContext`, the
  one esbuild build context of a process under the
  [kept build context rules](../../../../docs/protocol/mokly-sidecar-kept-context.md).
  `bundle` uses it only as the compile function of a guarded attempt. Each
  request plugin sets up against a recorder, which lists its hooks. The setups
  follow the order of a fresh build: they run over a copy of the plugin list,
  `resolve` fails until every setup has ended, and the compile reads the build
  options after the setups, so an option that a setup assigns through
  `initialOptions` counts. The key of the context holds those build options
  without plugins, the plugin names, and the kind, filter, and namespace of
  each hook. An equal key rebuilds the context. Another key disposes of it and
  creates a new one, and a failed setup or rebuild disposes of it. The plugins
  of the context hold only those hook shapes and forward each call to the
  hooks of the current request, which the compile clears after its rebuild. A
  request's `onDispose` hooks run after its rebuild, as after a fresh build.
  `endIdleService` ends the esbuild service of the sidecar thread with
  esbuild's `stop` when the process keeps no context, and the next esbuild
  call starts a new service. Its doc comment names the reasons why no esbuild
  call is in flight then. Tests inject its `stop` function, as they inject its
  `context` function.
- [`src/sidecar/bundle-recipe.ts`](./bundle-recipe.ts) holds
  `bundleRecipe`, which turns one compile into its compiled recipe: the module
  graph with `importedAsset` flags, the input digests, the reuse evidence, the
  toolchain identity, and the compilation identity. A compile with a full
  capture owner hashes the asset flags into its identity. Without that owner,
  such as in a `serveEdit` compile, the compile hashes no module source into
  its identity, because its incomplete evidence adds the random runtime key.
  An incomplete recipe gets a fresh identity, also when `checkRecipeSize` in
  [`src/sidecar/recipe-size.ts`](./recipe-size.ts) drops its
  evidence to fit a frame. `checkRecipeSize` drops the optional plan and then
  the `readStates` of the result before it drops the evidence. For a new compile, `bundleRecipe`
  passes a request-local map through `bundleResult` in
  [`src/sidecar/compiled.ts`](./compiled.ts). The check then encodes the
  `compiled` and `modules` members once each with `jsonText` and counts the
  bytes of those texts. It keeps both texts when it drops the plan, and it
  encodes `compiled` again when it drops the evidence. A `serveEdit` compile
  gets incomplete evidence with the `uncaptured: "serveEdit"` marker, and its
  inputs hold its private folder and workspace lookup files. A compile without
  a toolchain identity gets no marker. A `serveEdit` compile also gets no
  marker when `ServeEditImports.record` returns no evidence, or when
  `skippedDigest` in [`src/sidecar/resolution-inputs.ts`](./resolution-inputs.ts)
  added a link to `loops` of the lookup record. Read each manifest or
  configuration that is only a record through `skippedDigest`. `bundleRecipe` calls `record` in
  the `sidecar.bundle.mapped-lookups` timing phase, before `resolutionInputs`.
- [`src/sidecar/asset-imports.ts`](./asset-imports.ts) holds the asset
  extension list, the longest consumer-loader lookup, the closed tokens, and
  the imported paths of each compile, keyed by its consumed-byte map.
- [`src/sidecar/recipe-encoding.ts`](./recipe-encoding.ts) keeps the texts
  of a new compile from its size check until its response. As its last
  step, `bundleRecipe` stores its request-local map with
  `prepareRecipeEncoding`, in a `WeakMap` keyed by the result object. When
  the check drops complete evidence, the recipe gets its fresh identity after
  the check, so `bundleRecipe` stores no texts. `encodeResponse` takes and
  removes the entry. `jsonText` then writes each saved text in place of its
  member object. A member object that code replaced after the check gets the
  normal encoding, and no text stays with a retained generation. The reuse
  branch of `Session` calls `bundleResult` with no map. Its check counts
  `JSON.stringify` texts, and its response gets the normal encoding.

### Resolution Evidence

- [`src/sidecar/serve-edit-imports.ts`](./serve-edit-imports.ts) holds
  `ServeEditImports`, which only a `serveEdit` compile creates. Its plugin
  clears `reusable` for an authored absolute specifier whose configuration it
  cannot read, or whose configuration has a `paths` key that matches it or
  contains `${configDir}`. It checks only specifiers that are written as
  absolute paths, so a bare alias with an absolute target goes to the next
  pass. While `reusable` stays set, its `record` calls `serveEditLookups` in
  [`src/sidecar/serve-edit-lookups.ts`](./serve-edit-lookups.ts). This
  coordinator walks the import edges once through `MetafileEdges.requests` in
  [`src/sidecar/metafile-edges.ts`](./metafile-edges.ts), which gives the
  effective request of each edge and flags its recorders, `ServeEditPaths` and
  `PackageFolderLookups`. Each recorder keeps its own inputs, limits, and
  staging: `accept` stages one request, and `finish` commits the checks. A
  request for both goes to `ServeEditPaths` first. From the first folder
  request that can depend on a configuration scope, such as a `#` request,
  the folder pass waits until `ServeEditPaths.finish` succeeds. A failure of
  either recorder withholds the marker, and so does an import with a dropped
  suffix. `moduleGraph` in
  [`src/sidecar/bundle-graph.ts`](./bundle-graph.ts) also uses `MetafileEdges`,
  which follows a style wrapper to its first import, the wrapped module. Mokly's own
  authoring, JSX, and entry modules need no lookup. For each authored bare
  import with a readable configuration chain, `ServeEditPaths` in
  [`src/sidecar/serve-edit-paths.ts`](./serve-edit-paths.ts) stages the
  folders and the `package.json` candidates of the targets that esbuild tried
  before its selection. Its `finish` adds them to `ModulePaths.lookups`,
  which `resolutionInputs` turns into live inputs. In
  [`src/sidecar/mapped-paths.ts`](./mapped-paths.ts), `mappedCandidates` gives
  the mapped targets, then the `baseUrl` candidate of a bare request. For an
  alias with an absolute target, it gives the written path after a matched
  target instead, with no `baseUrl` step. `mappedPaths` in the same file gives
  the targets of the selected key in order. `mappedSelection` in
  [`src/sidecar/mapped-selection.ts`](./mapped-selection.ts) compares each
  candidate with the selected module. A candidate file, one of its extension
  or TypeScript rewrite files, or an `index` file with a resolve extension
  directly inside the canonical candidate folder proves that candidate, and
  the pass stops at it. Any other module inside that folder is only
  contained, because an entry field of the folder's `package.json` or a later
  candidate can select it. The pass then adds that folder and its
  `package.json`, and it goes on with the remaining candidates, because it
  cannot tell which candidate selected the module. When no later candidate
  proves the module, the containing folder places it. So a compilation keeps
  its marker when a mapped package folder selects its module through an entry
  field. `ServeEditConfigs` in
  [`src/sidecar/serve-edit-configs.ts`](./serve-edit-configs.ts) reads each
  configuration scope of one edit once, and it lends the scopes to the
  absolute specifier check, to `ServeEditPaths`, and to the folder pass. A
  scope lists each possible mapping, and `accept` stages the lookups of every
  one. A chain that Mokly cannot read gives no scope, and such an import adds
  nothing, also for a local `paths` map. Its `marked` adds the base files of
  the chains to the private evidence. The constructor reads the chain of the
  configuration directory before the compile, and `marked` also checks that
  the configuration files that selected it did not change. For a base file that a later read
  adds, `marked` gives the path to `MetadataProof.usePath`, which proves that
  the file, or the highest absent path to it, did not change since the compile
  start. `useSkipped` proves the same for each skipped entry that `marked` keeps,
  and for each folder that `ServeEditPaths` finds in the place of a manifest. A
  configured selection without a physical file, a selection outside
  the dependencies that no candidate proves or contains, or staged paths above
  the 8 MiB `EVIDENCE_LIMIT` make `accept` return false.
- [`src/sidecar/resolution-plan.ts`](./resolution-plan.ts) holds
  `PlanBuilder`, which interns importer and target paths in one table, and
  `PlanLookup`, which indexes imports by importer position, specifier, and
  import kind. Planned resolution reads each target through the same table.
- [`src/sidecar/plan-candidates.ts`](./plan-candidates.ts) holds
  `PlanCandidates`, the bounded collector of plan-only candidate names for
  esbuild 0.28.2. It consumes the requests, paths, canonical mappings, and
  metadata bytes of the existing evidence capture. It adds no physical read.
  Matching absolute `paths` mappings and other unproved forms keep whole
  comparisons. Collector overflow keeps the plan without candidate names.
  [`src/sidecar/plan-candidate-names.ts`](./plan-candidate-names.ts)
  defines fixed-name charges, the name block test, and the upper bound on
  name charges.
  [`src/sidecar/plan-candidate-directories.ts`](./plan-candidate-directories.ts)
  merges lexical names into recorded canonical directories and adds their
  table positions. It skips each canonical directory that the evidence does
  not list as a directory. It adds new table rows only after every charge
  succeeds, so a failed charge keeps the original plan. Captured non-ASCII
  members and folded-name collisions keep whole comparisons. A selected native
  target absent from the merged names keeps its directory's whole comparison.
  [`src/sidecar/plan-candidate-metadata.ts`](./plan-candidate-metadata.ts)
  derives main-target names and checks export forms from already-read
  manifests. It reads them with `parsePackageJson`, so each repeated main
  field and `exports` value counts, in order. `bundleRecipe` attaches the
  names before the combined byte check.
  When the plan with names does not fit, it removes the names and their added
  table rows, and it checks the plan again.
- [`src/sidecar/captured-plan.ts`](./captured-plan.ts) holds
  `capturedPlan`, which gives the result of a `full` compile its native plan
  only with complete, durable, and unmarked evidence. The plan and the
  evidence must fit 8 MiB together. It counts their JSON bytes without
  building an oversized string.
- [`src/sidecar/compiled.ts`](./compiled.ts) holds `reuse`, which
  accepts an earlier compilation only while its settings, dependency roots,
  toolchain, input digests, and directory lists still match. For a request
  with stories files, `previewsCurrent` must also find the recorded
  `storybookPreviews` unchanged. For a Vite compilation,
  `storybookSetupsCurrent` must also find each recorded Storybook folder probe
  unchanged, and `storybookLinksCurrent` each link on the way to a folder. It tries the captured compilations first, and
  also checks their reuse evidence. Then a `serveEdit` request tries the
  marked compilations with these live checks, their private folder files, and
  their preview link targets and Vite setup selections. A `full` request never
  takes a marked compilation. `reuse` reads first the input that failed the last check of the
  process, then the inputs whose digests differ from another held generation of
  equal settings. The checks stop at the first difference, so this order changes
  no result. `reuse` gives the generation whose compilation passed these
  checks, and the file states of its modules, to its optional `selected`
  callback. `restore` installs a recipe without a compile. `bundleResult`
  builds the full result of a generation and runs the size check on it.
  `restoredResult` gives the short form of that result.
- [`src/sidecar/toolchain.ts`](./toolchain.ts) holds
  `toolchainIdentity`, which each sidecar process computes once from the
  package root, the Mokly, esbuild, and Node versions, and every `dist/` file.
  Its `contentInputs` gives the recipe the same identity without the package
  root, beside the manifest lookups of the compile.
  [`vite-toolchain.ts`](./vite-toolchain.ts) adds the Vite version and real
  package path to Vite compile and reuse checks.
- [`src/sidecar/resolution-evidence.ts`](./resolution-evidence.ts)
  holds `ResolutionEvidence`, the esbuild plugin that records the candidate
  directories, manifests, and configurations of each import before esbuild
  resolves it. A form that it cannot map makes the evidence incomplete. Its
  `paths` step records every target of each matching key from `mappedPaths`,
  also for an absolute import. Its package step records the main-field and
  package-map targets of the own, PnP, installed, linked, and configured
  packages through the shared package-map description below. Each folder
  target of an `exports` map also marks candidate narrowing unproved, and an
  exact key keeps its priority over a folder key. For the
  [single paths](../../../../docs/protocol/mokly-sidecar-path-evidence.md#single-paths),
  it calls `OrderedInputs`, but only for a style import that is written like a
  package, for each package import with a PnP state file, or when a named folder
  has a manifest. With a PnP state file, its
  `finish` lets `PnpInputs` check each native bare selection. Its
  `selections` step then compares each import of the metafile with
  `CapturedSelection`, and a contradiction makes the evidence incomplete.
  [`src/sidecar/captured-selection.ts`](./captured-selection.ts) holds
  `CapturedSelection`, which follows the
  [selected module rules](../../../../docs/protocol/mokly-sidecar-path-evidence.md#selected-module).
  Its `candidates` gives the paths of one lookup in the order of esbuild
  0.28.2, or `undefined` where the capture gives no order. Its `possible` tells
  whether the whole name of an import with a dropped suffix can find a file.
  [`src/sidecar/import-places.ts`](./import-places.ts) holds `ImportPlaces`,
  which gives the places of one import in that order to the capture and to this
  check. It gets the `paths` targets that esbuild uses from `usedPaths` in
  [`src/sidecar/mapped-paths.ts`](./mapped-paths.ts). Its `of` gives no package
  place with a PnP state file.
  [`src/sidecar/pnp-places.ts`](./pnp-places.ts) holds `PnpPlaces`, which then
  gives the places of each reachable PnP root with a folder on disk as one
  lookup each. It reads the folder of a virtual package from its location.
  When a named folder has a manifest, it adds one lookup of the `node_modules`
  packages. Only the capture uses it.
  [`src/sidecar/ordered-inputs.ts`](./ordered-inputs.ts) holds
  `OrderedInputs`. Its `record` follows the places of one import through the paths of
  `folder-candidate-order.ts` to the file that esbuild takes. It observes each
  path whose folder has no whole listing, and gives the name of every path to
  `PlanCandidates`. An absent path becomes a `noFile` input, which stays current
  when a folder appears there.
  [`src/sidecar/captured-files.ts`](./captured-files.ts) holds
  `CapturedFiles`, which reads the presence of a path from the recorded
  listings, the entries of `PathSpellings`, and the walked paths, not from the
  current files.
  [`src/sidecar/resolution-request.ts`](./resolution-request.ts)
  applies written plugin names and aliases before built-in filtering.
  [`src/sidecar/config-inputs.ts`](./config-inputs.ts) records
  each `tsconfig.json` or `jsconfig.json` and its `extends` chain.
  `ConfigChain` merges the chain, once for each possible base file, and
  `ExtendsBases` in [`src/sidecar/config-extends.ts`](./config-extends.ts)
  finds and records those files. It lists the members of a folder in the place of
  such a file, but not for a Vite config import, where only the folder counts.
  Its `extendsCandidates` lists what esbuild
  can select for an `extends` value and needs only a manifest reader. The
  workspace layout reader uses it too. Its
  `located` forms each name as esbuild does, and it throws for a form that
  Node can read in another way. Each value resolves from the canonical folder
  of the configuration that declares it. That folder is also the base for
  `baseUrl` and for `paths` targets without a `baseUrl`. `ConfigInputs`
  expands a
  `${configDir}` prefix from the folder of the top-level configuration, as
  found. [`src/sidecar/config-json.ts`](./config-json.ts) parses JSON
  with comments and trailing commas. Its `parseEsbuildConfig` reads a
  repeated key as esbuild does: the first value, and the joined targets of
  a repeated `paths` pattern. The workspace layout reader keeps the last
  value. `ConfigInputs` leaves out a `paths` pattern without targets, as
  esbuild does. Such a `paths` map still hides an inherited one, and its
  `pathKeys` keep each written key for `ServeEditImports`.
- [`src/sidecar/package-scope.ts`](./package-scope.ts) holds `PackageScope`,
  which gives the package `type`, the side-effect flag, and the parse options
  that esbuild applies to a file. It reads them with `parsePackageJson` and
  `parseEsbuildConfig`, so the first value of a repeated key counts.
  Its `moduleFallback` finds a selected index file by its own name and folder.
  [`src/sidecar/module-fallback.ts`](./module-fallback.ts) holds
  `ModuleFallback`, which also finds an index file that is a link. It follows
  an import through `ImportPlaces` and the `imports` of the own package, and
  compares the selected file with the real index files of each folder there. A
  lookup that it cannot follow counts as a fallback. The native plan uses it.
  The planned relative check also gives the files that it read to
  `MetadataProof`.
- [`src/sidecar/module-files.ts`](./module-files.ts) names each module of an
  esbuild compile by its file. esbuild adds the suffix of an import, such as
  `?a`, and the import attributes to the module name. The `moduleFiles` plugin
  takes the file of each edge from its specifier, and rewrites the metafile. It
  merges the modules of one file into one input. A message location, a JSX
  call site, and a module of a template import, such as
  ``import(`./${name}.json`)``, have no specifier, so `moduleFile` takes the
  longest name of a loaded file. An edge keeps the authored specifier in
  `written`, because the callbacks of esbuild receive that text. The plugin
  also records the lookup without the suffix in the reuse evidence, and leads
  `react?a` to the React peer.
  `callSiteFiles` gives the evaluator the file of a JSX call site.
- [`src/sidecar/template-imports.ts`](./template-imports.ts) gives the module
  graph the files of a template import, such as ``import(`./${name}.js`)``.
  esbuild reports one external edge with the pattern, such as `./**/*.js`, after
  the other imports of the module.
  [`src/sidecar/template-tables.ts`](./template-tables.ts) reads the names that
  the import can reach from the compiled code, where esbuild writes one table for
  each pattern of a module, inside a function for a module that loads later. It also
  reads the module of each name there. A later read of the disk can see other files.
  `matchedFiles` leads each name to its module, and keeps the names that go
  through a link for `linkedNames` of the graph. `compiledGraph` replaces the edge
  in the graph only, so the metafile keeps the pattern for the reuse evidence.
  Without one clear table, such as beside an author text of the same form,
  `matchedFiles` applies the pattern rules of esbuild to the paths of the loaded
  files, and reads the folders of the pattern for the links. The graph can then
  name a loaded file that this import does not reach, and it has no
  `linkedNames`. `tests/sidecar_template_tables.test.ts` fails when esbuild
  changes the form of a table.
  `matchedFiles` also gives each lookup to
  [`src/sidecar/template-evidence.ts`](./template-evidence.ts), which records its
  folder, its pattern, its bundled files, and the target of each linked one as
  `templateImports`. Its
  `templateStarts` hold the real path of each written start folder, also of one
  outside the roots. A reuse check calls `currentTemplates`, which follows each
  written folder again and repeats each lookup on the disk. The
  [template import rules](../../../../docs/protocol/mokly-sidecar-template-imports.md)
  say which files count.
- [`src/sidecar/base-copies.ts`](./base-copies.ts) finds the file that a base
  reads for a file of a template import, such as
  ``import(`./locale/${name}.js`)``. esbuild finds these files without a resolve
  callback, in the folder of the importer that it loaded. When Git tracks no
  copy of that importer, the folder belongs to the installation. A file that
  only the base tracks is then absent, and a file that only the installation has
  keeps its bytes. `BaseCopies` maps each found file by the rules of
  `ModulePaths` when `consumerPlugins` loads it. `moduleFiles` then names the module by the
  copy. `hasBaseCopy` makes a native compile with such a file inexact, because
  the native load keeps each path. `resolveBesideCopy` resolves an import of
  such a module from the found path first, and then from the folder of the copy.
- [`src/sidecar/module-paths.ts`](./module-paths.ts) holds `ModulePaths`,
  which maps resolved paths to the selected source tree. Its `resolve` and
  `resolveSync` add the `moduleResolution.sourcePackages` hint when lookup
  by package name reaches a missing target below a subfolder of the package
  root. An entry of `false` suppresses the hint when lookup reaches it.
  [`src/sidecar/module-path-errors.ts`](./module-path-errors.ts) builds that
  failure. A Vite call passes `mappedTargetHint`, so its hint takes the
  package from the mapped build target. `resolveSync` serves the requires
  that Node loads.
  `ConfiguredModuleFiles` in
  [`src/sidecar/module-configured-files.ts`](./module-configured-files.ts)
  holds the configured entry and stories files, the renderer of each part,
  the PostCSS file, and each
  added preview file. Its `has` matches the queried path directly or compares
  its real path with the configured files' real paths on the render side.
  `ModulePaths` skips the workspace package source rule for these files, so
  they keep their exact paths.
  [`src/sidecar/workspace-sources.ts`](./workspace-sources.ts) holds
  `WorkspaceSources`, which finds the source file of a workspace build target
  under the
  [workspace package source rule](../../../../docs/protocol/mokly-comparison-packages.md#workspace-package-sources).
  It takes the `sourcePackages` maps of the request in layout order. It tries
  the entry of each map for the package `name`, and then the detected layouts.
  The first value of a repeated `name` counts.
  `WorkspaceLayouts` in [`src/sidecar/workspace-layouts.ts`](./workspace-layouts.ts)
  reads `rootDir` and `outDir` for them with `ConfigChain` and
  `extendsCandidates`. It gives a second layout, without the shared
  configurations, for a chain that has some.
  [`src/sidecar/layout-facts.ts`](./layout-facts.ts) holds `LayoutFacts`, which
  `WorkspaceLayouts` returns with the layouts: each configuration file that it
  tried, each Yarn PnP file that it looked for, and the target of each link that
  led there. `WorkspaceSources` gives them to `LookupRecord` for each lookup,
  also when no layout matches. A native bundle reports the configuration files
  only when a layout or the convention matches.
  [`src/sidecar/workspace-files.ts`](./workspace-files.ts) holds
  `WorkspaceFiles`, which locates each configuration file on the side: in the
  sources, in the selected installation, or behind a link to a workspace
  package. The CSS reader in `crates/mokly-css` follows the same rules, and
  `tests/fixtures/workspace-sources.json` holds the cases of both.
  [`src/sidecar/workspace-lookups.ts`](./workspace-lookups.ts) holds
  `WorkspaceLookups`, which records the candidate files and directories that
  can change that choice. It records each `package.json` probe that
  `WorkspaceSources` uses to find the package root, including misses. It
  answers a repeated probe from memory, but records it for each lookup. Its
  `buildTarget` records the build target of each entry that `WorkspaceSources`
  tries. `marked` keeps the captured kind of each entry, which `mergedEvidence`
  in [`src/sidecar/workspace-evidence.ts`](./workspace-evidence.ts) adds to the
  evidence of the bundle. Presence checks keep
  paths. Manifests, layout files, and workspace files loaded by the restored
  Node require through resolved peers keep digests. Recorded workspace builds
  also keep digests when the emitted bundle leaves a `require` target unresolved,
  uses the free `require` outside a direct call, imports the Node `module`
  builtin, or references `getBuiltinModule`.
  [`src/sidecar/package-export-target.ts`](./package-export-target.ts) gives the
  one export target that a failed bundled lookup selects, for the recovery of
  `workspaceImport` in
  [`src/sidecar/workspace-imports.ts`](./workspace-imports.ts).
  `selectedExport` gives the same target to `CapturedSelection`, with the flag
  of an exact target, and `usedExports` leaves out a top-level `null`.
  `bundleSelection` holds the conditions of an esbuild import. A require that
  Node loads gives no conditions, so all declared targets must agree.
- [`src/sidecar/resolution-lookups.ts`](./resolution-lookups.ts) holds
  `LookupRecord`, the files, directories, absent candidates, manifest digests,
  and workspace layout facts that module lookups probed. `ModulePaths.lookups`
  is the record of one request. `recordLookups` also gives each lookup of a
  callback to a second record, which can outlive the request.

- [`src/sidecar/nearer-packages.ts`](./nearer-packages.ts) records where a
  nearer copy of a package can win its next lookup. `recordNearerPackages` adds
  the manifest candidate of the package in each `node_modules` folder up to the
  folder that supplied the selected file. `recordBundlePackages` calls it for
  each package import of an esbuild bundle. The Vite lookups call
  it for each import. [`src/sidecar/lookup-places.ts`](./lookup-places.ts) holds
  `recordLookupPlace`, which records one such place. An absent place goes to
  `LookupRecord.vacancies`, which keeps it absent for the request without a
  second read. An esbuild bundle records its places after the compile.
- [`src/sidecar/package-copies.ts`](./package-copies.ts) holds the copies of a
  package on the search of an import. `packageCopies` lists the files of each
  copy that can supply the import. `recordPassedCopies` records each absent one
  in the copies that the search passed, for the Vite lookups and for
  `recordBundlePackages`. A Vite lookup lists the copies before it runs. An
  esbuild bundle lists them after the compile, up to the copy that supplied the
  file, with one `BundleCopies` for all its lookups. That object holds the start
  time of the bundle. A file that came later counts as absent, and the next check
  finds it. It also stops the record at 8 MiB of paths, so that a bundle still
  fits the frame limit. Each linked folder on the way to an absent file goes to
  `LookupRecord.folders` with its real path. The recipe adds it to
  `templateStarts`, and to `passedFolders` when no template import starts there.
  Vite keeps its module graph only while each folder still leads there.
- [`src/sidecar/package-supplier.ts`](./package-supplier.ts) holds
  `recordSupplyingCopy`, which records the better absent files of the copy that
  supplied an import: those that the compiler tries before the selected file. It
  also finds the package that imports itself through its `exports`. The order
  comes from the caller, as a `LookupOrder`, and `MissingImports.copyOrders`
  gives it each place where the import can start in the copy.
  `recordBundlePackages` uses the esbuild order of `folder-candidate-order.ts`.
  The Vite lookups use `viteFileOrder` of
  [`src/sidecar/vite-file-order.ts`](./vite-file-order.ts). A selected file that
  the order does not hold, such as the choice of a plugin, records nothing. One
  request records at most 4 MiB of these paths.

### Package Folder and PnP Evidence

- [`src/sidecar/package-map.ts`](./package-map.ts) is the one package-map
  description that the full capture and the marked checks share.
  `packageMapTargets` gives the targets of the matching `exports` or `imports`
  keys, conditions, and arrays. It marks the folder-map targets and the key
  that esbuild selects, and its walk stops at a depth bound of 32 nested
  levels. `packageTarget` decodes a package-relative target as esbuild does,
  and `packageFolderCandidates` adds the main-field targets of a mapped
  folder. [`src/sidecar/package-json.ts`](./package-json.ts) holds
  `parsePackageJson`, which validates a manifest and returns a `PackageJson`.
  It keeps the order and every repeated key of the fields that resolution
  reads, because esbuild uses the first repeated key. Its `first` gives that
  value also when the first value of an entry field is no string. Its lazy
  `folderExportsPossible` tells conservatively whether the `exports` of a
  manifest can hold a folder key, by the shared `packageFolderKey` test.
  `PhysicalInputs.packageJson` parses each manifest of the package walkers
  with it. In [`src/sidecar/package-lookup.ts`](./package-lookup.ts),
  `nearestPackage` finds the own package, and `packageDirectories` gives the
  installed, linked, and configured package roots lazily, in their order.
  [`src/sidecar/package-folders.ts`](./package-folders.ts) holds
  `PackageFolders`, which takes the shared `PnpLocations` and a
  `ConfigInputs`. After a compile, its `lookup` places a native selection. It
  first tries the configured candidates of `mappedCandidates`, with a lent
  scope when one exists, and a candidate that `mappedSelection` proves needs
  no folder checks. Otherwise it tries a `PackageFolderLocation` for each PnP
  root, the own package with `exports`, and each installed, linked, or
  configured root. A reachable PnP root counts when it places or contains the
  selected module, another root only when it places it, and an unplaced root
  only serves as a fallback. For a matching folder root that is not
  reachable, it sets `registry`, so the caller keeps the PnP state file. A
  selection that no root accounts for still counts as placed when a
  configured candidate contains it or the configuration chain cannot be
  followed. Otherwise, with a PnP state file, the lookup throws, so each
  caller fails closed. In its read-only mode, it adds no package or link
  observation. An ordinary bare scan can reuse a negative directory fact, but
  it reads again before unseen metadata and before a possible folder map.
  [`src/sidecar/package-folder-maps.ts`](./package-folder-maps.ts) holds
  `PackageFolderMaps`, whose `describe` walks the map targets of one root
  without choosing native conditions or owners, and `mergeFolderSelections`,
  which joins the results. For an ordinary `exports` map without a possible
  folder key, it tests every literal placement before any physical probe. An
  `imports` walk, and a forced walk after an `imports` folder mapping, set
  `requireComplete`, so the depth bound makes each caller fail closed.
  [`src/sidecar/package-folder-location.ts`](./package-folder-location.ts)
  holds `PackageFolderLocation`. It keeps the written package folder and
  manifest, which set the base of each map target, apart from the canonical
  folder and manifest identity, which the observations and the `full` audit
  use. Its `matches` also compares the physical files of a folder candidate,
  so a linked index file still places the selection. Ordinary mapped
  selections keep `mappedSelection` alone. Its `describe` gives its one
  `FolderCandidates` from
  [`src/sidecar/folder-candidates.ts`](./folder-candidates.ts). For the folder
  recorder, that list reserves the eventual table rows of each candidate at
  `folderRowBytes`, the marked table's staging charge, within the same
  `EVIDENCE_LIMIT`, and it releases every path at overflow. For the `full`
  audit, it keeps no path and reserves nothing. Its `present` flag tells
  whether a candidate exists. Its `targets` gives each package target and
  whether it is exact. `collectFolderCandidates` adds the candidates
  of one mapped folder, and at overflow it throws for a placed or unknown
  selection, so each caller fails closed.
  [`src/sidecar/package-folder-lookups.ts`](./package-folder-lookups.ts) holds
  `PackageFolderLookups`. Its `accept` uses `PackageFolders`, with its own
  `PnpLocations` and the borrowed scopes, to find each import that a package
  folder mapping selects, and it stages the candidate folders and the written
  manifests. Its `PackageFolders` builds a non-strict `ConfigInputs` on the
  same `PhysicalInputs` budget, so an unreadable configuration chain adds no
  configured candidate, but a read failure makes the lookup incomplete.
  `accept` returns false for a known folder selection that stays unplaced,
  for candidates or staged paths past `EVIDENCE_LIMIT`, and for package
  metadata that it cannot read within the metadata bounds. Its `finish` also
  stages the PnP state files when a folder selection exists, or when
  `registry` reports a removed matching root. `markedFileEvidence` in
  [`src/sidecar/marked-file-evidence.ts`](./marked-file-evidence.ts) turns the
  folder files into the private evidence of the marked compilation: file,
  absent, `noFile`, and link entries beside the `uncaptured: "serveEdit"` marker.
  `finish` returns no evidence when the table passes `EVIDENCE_LIMIT`, holds
  another kind, or fails a fresh read. Otherwise it adds the candidate
  folders to the live lookup directories.
  [`src/sidecar/folder-order.ts`](./folder-order.ts) holds `FolderOrder`, which
  `ServeEditImports` gives to the folder recorder. `accept` calls its `place`
  for each target of a selection, and withholds the marker when neither a
  target nor an `exact` target outside the folder checks reaches the module.
  For a workspace source, `place` reads the built file from the `remapped` map
  of `WorkspaceSources`, so it records no new lookup.
  After `resolutionInputs`, `bundleRecipe` calls `ServeEditImports.ordered`.
  Its `FolderOrder.skippedLinks` reads the recorded listings under the paths
  that `resolutionInputs` gave to `listed`. `ordered` adds a link entry with
  its own path as target for each earlier candidate that is a skipped link. For
  any other earlier candidate it withholds the marker.
  [`src/sidecar/folder-candidate-order.ts`](./folder-candidate-order.ts) gives
  the candidate order and the name folding of esbuild 0.28.2.
- [`src/sidecar/pnp-locations.ts`](./pnp-locations.ts) holds `PnpLocations`,
  the shared catalogue of PnP package roots. On first use, it reads the
  present PnP state file through `PhysicalInputs` and parses it with `pnpJson`
  into one `PnpIndex` for that pinned state. Its `roots(name, directory)`
  gives the physical root candidates of a package name and its alias
  identifiers, each with a reachable flag. When the importer mapping can move
  the start of a second resolve, every root counts as reachable.
  [`src/sidecar/pnp-index.ts`](./pnp-index.ts) holds `PnpIndex`, which indexes
  the pinned registry once. Its `roots` walks the ancestors of the start
  folder and copies no PnP locator, fallback, or ignore rule.
  [`src/sidecar/pnp-inputs.ts`](./pnp-inputs.ts) holds `PnpInputs`, the PnP
  capture and audit owner of a `full` compile. It observes the state-file
  chain of the configuration folder first. Its `capture` records the
  folder maps of each reachable root after a fresh read confirms the pinned
  state file and manifest. `covered(pkg)` records the
  canonical manifest of a covered root. Its `finish` checks each native bare
  selection through a read-only `PackageFolders` that borrows the
  `ConfigInputs` of `ResolutionEvidence`. It makes the evidence incomplete for
  an uncovered folder map, a native selection that nothing accounts for, a
  metadata bound, or another lookup error.
  [`src/sidecar/pnp-json.ts`](./pnp-json.ts) reads `.pnp.data.json` and the
  state that `.pnp.cjs` or `.pnp.js` embeds, without running their code.
  `pnpFiles` in [`src/sidecar/pnp-files.ts`](./pnp-files.ts) gives the PnP
  state files that native discovery checks, up to the first present one.

### Reading and Verifying Evidence

- [`src/sidecar/physical-inputs.ts`](./physical-inputs.ts) holds
  `PhysicalInputs`, the one owner of the evidence reads. It reads each
  metadata file within 1 MiB and queues each unique resolution request once.
  `MetadataInputs` in [`src/sidecar/metadata-inputs.ts`](./metadata-inputs.ts)
  parses its configurations and package manifests from the same snapshots,
  within its one read budget, and caches each strict and tolerant parse by its
  file entry. Each queued capture uses synchronous filesystem reads before
  esbuild resolves the import. Its retained
  observations, metadata read bytes, visited paths, and request keys each stay
  within 8 MiB. Each charged visited path keeps its first-touch kind. Later
  presence and kind probes of the same capture use that kind, but metadata
  content and link targets are still read. `PhysicalPathInputs` in
  [`src/sidecar/physical-path-inputs.ts`](./physical-path-inputs.ts) gives it
  the path facts, on the same visited-path allowance. Its `canonicalFile` and
  `canonicalDirectory` have a bounded mode that observes nothing, and an
  inspected path keeps at most one negative directory fact. The protected
  filesystem operations of the same owner are in
  [`src/sidecar/physical-input-reader.ts`](./physical-input-reader.ts),
  which uses bounded reads and `realpathSync.native` for canonical paths. Its
  `currentEvidence` reads the evidence again for a reuse check, through a new
  `PhysicalInputReader` with no capture cache and no saved kind. Its
  `withoutFile` tells an absent path from an entry that esbuild skips, which
  becomes a `noFile` input. So `PhysicalInputs.file` gives `noFile` for a folder
  or a link that reaches nothing. Without `PathSpellings` it fails for a link to
  a folder, which `folderLink` finds.
  [`src/sidecar/skipped-files.ts`](./skipped-files.ts) tells whether esbuild skips
  a path, because it reaches a folder or nothing.
  `physicalEntry` in [`src/sidecar/physical-entry.ts`](./physical-entry.ts)
  gives the facts of a folder member. `PathSpellings` in
  [`src/sidecar/path-spellings.ts`](./path-spellings.ts) records the entries
  that share a name with a part of a visited path, for each folder without a
  whole listing. Only `ResolutionEvidence` uses it. The `pathKinds` map of the
  reader holds the first-touch kinds, of the `CaptureKind` type in
  [`src/sidecar/capture-kind.ts`](./capture-kind.ts).
  [`src/sidecar/file-digests.ts`](./file-digests.ts) hashes 64 KiB chunks.
  Four workers overlap first reads. Other reads are synchronous, with yields.
  `fileDigest` and `currentFileInputs` can also give the state of each file.
  `missingFile` tells an absent file from a read failure. `skippedMetadata` also
  accepts a link that leads back to itself, for the reads of a manifest or a
  configuration that decide no reuse.
- [`src/sidecar/file-states.ts`](./file-states.ts) holds `fileState` and
  `openedState`, the identity, length, and time of a file through a read-only
  handle. The module loads of an esbuild compile, `verifyViteInputs` in
  [`src/sidecar/vite-inputs.ts`](./vite-inputs.ts), and the input check of
  `reuse` take it before a read. The `bundle` reply returns the states of the
  read files in `readStates`.
- [`src/sidecar/capture-durability.ts`](./capture-durability.ts)
  holds `CaptureDurability`, which decides the `durable` flag of the reuse
  evidence when `hello` carries a `capture` hint. Before the first observation
  of a compile, it can wait once, until at most 50 ms after the compile starts.
  It records the stamps and the identity of each directory and metadata file
  at the first touch, and it reads them again after the last attempt. It never
  changes `complete`.
  [`src/sidecar/capture-paths.ts`](./capture-paths.ts) follows raw
  link targets and observes their parent directories within the same path bound.
  Through `CaptureDurability.sharePaths`, `CapturePaths.share` borrows the kinds
  that the physical owner already charged and witnessed. A repeat of a
  successful whole walk checks its recorded expansion charge again.
  `CaptureDurability.finish` still reads each witness afresh.
  [`src/sidecar/capture-runtime.ts`](./capture-runtime.ts) holds
  the stat and clock boundary and the age guard. On Windows, its
  `captureSnapshot` reads a witness through `handleStat`, a read-only handle
  stat, because some libuv versions report a wrong device for a path stat.
  `sameCaptureStat` compares a witness with its recheck.
  [`src/sidecar/capture-volumes.ts`](./capture-volumes.ts)
  classifies each volume by its Linux file system type or by the hint.

### Vite Compilation and Replay

- [`vite-compiler.ts`](./vite-compiler.ts) compiles `vite` requests into a
  `ViteRecipe` with incomplete reuse evidence that holds only the link targets
  of the preview probe and, for a marked compile, the `selections` of each
  `SetupRecord`. It keeps one `ViteContext` for each setup of the parts. `probeStorybookSetups` finds the Storybook folders of the parts that
  exist, and `partSetups` gives each part the setup of its folder, or the app
  setup of its base folder. It sends `fresh-worker-required` when the setups
  or a folder probe change. It also sends it when
  `storybookSetupsCurrent` finds a changed probe at the end of a compile. It
  compiles the graph of each setup, records the module fetches of that graph,
  and gives the probes to `viteRecipe`. It runs the `@storybook/react` framework
  fallback only after `ViteContext` admits the setup, so a request that needs
  a fresh worker stops before it loads `main.*`. It gives the fallback the
  `main.*` results that Storybook's setup loaded, so the fallback reuses them.
  [`vite-entries.ts`](./vite-entries.ts) holds `viteEntries`, which gives
  each setup a virtual entry, in the configuration order of the first part
  that uses the setup. With several setups, each entry module and stories
  file goes to the graph of the setup of its part. Each virtual entry then
  holds only the preview of its own Storybook folder, and the entry of an app
  setup holds none. With one setup, the one graph imports the renderer of
  each part. With several setups, each graph defers the renderer of each part
  whose entry modules or stories files compile in it, which `graphRenderers`
  gives, also when the graph has no entry module. The renderer of a part
  without such files goes to the graph of the setup of the part.
  [`vite-setups.ts`](./vite-setups.ts) holds `ViteGraphSetup`, the setup of
  one graph, and its name: the Storybook folder, or `./` and the base folder
  of an app setup. `partSetups` gives the setup of each part, `graphSetups`
  each setup once, `fileSetup` the setup of the part of a file,
  `stylesheetSetup` the setup of the owner of a `transformViteCss` request,
  and `reactSetup` the setup of the first part with an entry module or a
  stories file, which selects React. `namedSetup` and `appSetupFolder` read a
  name.
  [`vite-graph-compile.ts`](./vite-graph-compile.ts) holds `compileViteGraph`,
  which walks one graph and returns its fetches, its module graph, its
  metadata, its declaring exports, and its `ViteImportResolution` records:
  each importer, its written specifier, the module that the specifier selects
  with its query variant, and the file of that module. It also returns the
  `ViteRendererState` that `walkVite` gives for each deferred renderer import
  of the graph, by renderer module. When a renderer fails,
  [`vite-missing-places.ts`](./vite-missing-places.ts) gives the states of the
  paths that can give its missing imports a target. While a renderer fails, it
  keeps the earlier places too, because Vite looks for a missing import only
  once. The recipe of all graphs keeps them, and `withPlaces` adds them to the
  reuse evidence, or drops the marker when another input of the same path
  contradicts one. Its `pluginSources` name the present files that plugins
  loaded or reported for a module. The recipe keeps them, and the
  core adds them to the source inventory. It adds the file that supplies the code
  of a mocked module to the consumed files. Its setup digest adds the
  automock or spy mode of each module of the graph that a mock replaces
  without a `__mocks__` file. It also adds each `package.json`, `tsconfig.json` and
  Storybook preview file that a plugin reports, because the core can give such a
  file only to the documents that use a module below its folder or the preview.
  [`vite-contexts.ts`](./vite-contexts.ts) holds `ViteContexts`, the contexts
  of one side by setup. Its `open` collects the changes of every context,
  sends each watched event to every server, and opens the graph that
  `reactSetup` names first, so that every graph gets the React peers of that
  graph. When it opens two or more graphs, also with an app setup, it gives
  the `ViteLookup` of each graph one shared `ViteOwnerAliases`.
  [`vite-context.ts`](./vite-context.ts) defines `ViteContext`, which keeps one
  Vite server for the JavaScript and stylesheet requests of one setup of a
  side: Storybook's merged setup of a folder, or the app setup of a base
  folder. [`vite-setup-key.ts`](./vite-setup-key.ts) holds `setupKey`, the key of
  the setup. It takes only the bundle params that it classifies as setup inputs,
  so a change to any other field keeps the server. This classification is the one
  list of these fields.
  [Inputs And Serve](../../../../docs/protocol/mokly-vite-adapter-inputs.md#inputs-and-serve)
  gives the rule that a change to the entry files or the stories files keeps
  the setup. The setup stores whether the last `bundle` request had stories
  files. A `bundle` request that changes this value makes the server transform
  every module again, and a `transformViteCss` request keeps it. The setup
  also keeps its `ViteJsxSources`. The classification names every
  `BundleParams` field, so the type
  check fails until a new field is classified. It sends
  `fresh-worker-required` when a setup reload needs empty Node module caches.
  A stylesheet dependency edit can replace the server in the same process.
  Before replacement, the old server receives the watched events. The new
  setup keeps the config reads and the Storybook `.env` candidates of the old
  one, because the cached config and preset modules do not read them again.
  [`vite-setup.ts`](./vite-setup.ts) gets the config of the setup from
  `loadViteProjectConfig` and starts Vite without HTTP, file watching, hot
  reload, dependency pre-bundling, or pre-transform requests. Unless the
  config sets a root, its Vite root is the parent of its Storybook folder,
  else the base folder of its app setup. It adds the `.env` files of Storybook's
  setup to the env inputs.
  [`vite-setup-environment.ts`](./vite-setup-environment.ts) holds
  `withViteRequestEnvironment`, which sets `NODE_ENV` to `development` for
  one Vite request when the process has no value, and removes that value
  again after the request. An inherited value takes precedence.
  `viteSetupEnvironment` there holds the command and the mode of every setup,
  and `restoreEnvironment` puts back a saved `process.env`.
  [`vite-setup-record.ts`](./vite-setup-record.ts) holds `SetupRecord`, the one
  record of what a setup read. Each loader adds its observation at the read: the
  digest of a setup file, the digest of a manifest or a compiler setting, the
  real path and the kind of the entry at a lookup candidate, or the dotenv file of
  a candidate. Two different observations of one path fail the setup. When a native
  import finds a file that an earlier import missed, the setup asks for a fresh
  worker instead. A new loader must use this record. Its `selections` let the live
  reuse checks see a link that reaches another file with equal bytes, and a file
  or a link that takes the place of a folder or of an absent candidate.
  `loopedLink` in [`looped-links.ts`](./looped-links.ts) tells a link that leads back
  to itself, which counts as an absent file, from a chain that is only too long for
  the operating system, whose error stays. The mapped lookup of a config import
  stops at a looped setting and misses candidates. The record is then not
  `reusable`, and `ViteContext.open` asks for a fresh worker for each later request.
  [`vite-setup-snapshot.ts`](./vite-setup-snapshot.ts) derives the state of a
  setup from that record: the setup digest, the metadata inputs, and the stamp
  that decides the reuse. After the load, `recordedSetup` compares the record
  with the files. `verifySetup` does the same at the end of each request.
  [`vite-setup-outputs.ts`](./vite-setup-outputs.ts) holds `SetupOutputs`, the modules
  that a setup writes, loads, and then removes, such as those of `bundle-require`.
  They leave the record before the comparison. The digests of their texts and the
  sources of their inline source maps take their place.
  [`vite-import-probes.ts`](./vite-import-probes.ts) records each candidate that
  esbuild, Node, or Next.js tries before the file that it selects.
  For an import that `tsx` loads, `loaderImport` in `vite-node-files.ts` tells that the
  query of the name is no part of a file, and the TypeScript names count too. Since `tsx` 4.23.16,
  the importer of the first name is the module that calls the `require` of `tsx`. Then
  `loaderName` tells this name from a file name, because the code of `tsx` makes the request.
  `probeNextConfig` also samples the selected config before Next.js reads it,
  because Mokly cannot see that read in each Next.js version. For an import
  through a TypeScript configuration, it records each file of `ExtendsBases`,
  also a folder in the place of a base file. For a `#` import,
  [`package-import-target.ts`](./package-import-target.ts) gives the one file that
  the active conditions select. In the
  configuration directory and in the root of the setup, it records only the
  names that the config load can read, so an unrelated new file keeps the setup.
  [`vite-setup-input.ts`](./vite-setup-input.ts) digests a candidate, present or absent.
  A candidate for which `loopedLink` is true counts as absent.
  [`vite-postcss-lookup.ts`](./vite-postcss-lookup.ts) tracks the candidates of
  Vite's PostCSS config lookup inside the side's roots. It also waits for the end
  of the config load that Vite starts: `observeLoad` takes the promise from the
  private `WeakMap` where Vite keeps it. During that load,
  [`vite-setup-load.ts`](./vite-setup-load.ts) gives the imports of the config
  a record of their own. Then it joins that record to the record of the setup,
  without the files that changed during the load. That record also holds a repository
  file that an installed tool, such as Vite, imports by its path. The files that
  `tsx` loads for a setup outside that load get such a record too, until the end of
  the setup. So do
  the files that the hooks record for a `require.resolve`. `hookResolves` of
  [`hook-requests.ts`](./hook-requests.ts) tells that call from a `require` in a
  release where Node itself runs the hooks for both. The files of the call
  join [`ResolvedFiles`](./vite-resolved-files.ts), which holds them apart from the
  stamp of the setup, because the setup can write them. A change of such a file
  loads the setup again and fails no request. This also applies to a file that
  changed during the load, but that file is no part of the digest of the setup.
  [`vite-working-env.ts`](./vite-working-env.ts) serves one dotenv byte snapshot
  per candidate during setup. Its `ViteEnv.storybook` also serves these
  snapshots while the presets of a folder load, and it records the `.env`
  files that Storybook's setup can read.
  During `ViteEnv.storybookDotenv`, a dotenv read of Storybook's loader gives
  the file with the same name in the folder's working directory.
  [`vite-base-env.ts`](./vite-base-env.ts) selects
  its historical or working file and resolves committed links. Its
  `workingName` gives the repository path of a candidate that enters the
  working checkout from outside the extraction.
- [`vite-config.ts`](./vite-config.ts) loads the app's config in memory on both
  sides with Vite's default loader semantics. A function export receives `serve`
  and `development`. `loadViteConfig` resolves a named file, such as the file
  of the `viteConfigPath` builder option, from the directory of the setup.
  `loadOptionalViteConfig` loads the optional file the same way, inside the
  source root, and calls its default export, which must be a function, with a
  `MoklyViteLoaders` object. The object names the Storybook folder and the
  setup folder of the setup, whose Vite config `app()` loads.
  [`vite-config-bundle.ts`](./vite-config-bundle.ts) uses
  esbuild for the config and local imports without writing a file. It runs the
  result as ESM or CommonJS by config type. Installed JavaScript stays external
  and resolves through `ViteLookup`. The bundle includes resolved JSON files and
  records their bytes as setup inputs. `ConfigImportProbes` records each file that
  a relative import or a TypeScript path mapping tries, up to the selected one, so
  a new file that takes over an import changes the setup.
  For the optional file, `@mokly/mokly/vite` resolves to this package's own
  `vite.js`.
  [`vite-config-resolution.ts`](./vite-config-resolution.ts)
  routes native config imports through that lookup. Its resolve hook records
  each local file that Node resolves during setup, without the query that `tsx`
  adds to its name, and with the digest of the file bytes at that moment. It also
  records each candidate of a path import, so a file that was absent changes the
  setup when it appears, and the manifests above each module, which decide its
  format and its `#` imports. Under
  `recordStorybookSetup`, it also records each module that Node resolves in a dependency directory, such as a preset
  module. Its `load` hook only keeps Node's own `require`, as `storybook-load.ts`
  above describes. When a file that `tsx` loads with its `require` requires a package,
  [`vite-tsx-packages.ts`](./vite-tsx-packages.ts) first lets Node load it without the
  query that `tsx` adds to file names. When Node cannot load it, the file requires it again
  with the query, because this `require` compiles only files with its query. An error that
  the package throws itself goes to the file at once.
  [`vite-config-targets.ts`](./vite-config-targets.ts) selects a package for an import
  of a config. A module hook of the project can answer that request, also with a module
  that has no file, and its answer counts. Each hook gets the name that the author wrote,
  and first the importer of the author. For a `require`,
  [`vite-require-search.ts`](./vite-require-search.ts) puts the lookup of Mokly where Node
  looks for the file after the hooks. So a hook runs one time on each release of Node, and
  Mokly can still look from the installation and the package roots. For an `import`, Node
  has no such place, so a hook that runs before the one of Mokly also gets those importers
  when the first lookup gives no package of the side. When a hook answers without the hook
  of Mokly, `recordAnswer` of [`vite-hook-answers.ts`](./vite-hook-answers.ts) puts its file
  in the setup record. On a base, [`late-answers.ts`](./late-answers.ts) first selects the
  [file of the base](../../../../docs/protocol/mokly-base-repository-files.md#order) for an
  answer that names a repository file. The load hooks of the project then still get the
  address of the answer, because one of them can wait for exactly that address. The load
  hooks of Mokly run after them and read the file of the base.
  [`vite-config-hook-imports.ts`](./vite-config-hook-imports.ts) keeps a name without a path
  that the bundle cannot find, because a config can register a hook while it runs. A static
  import of an ES module stays only when a hook answers it before the config runs.
  [`vite-config-source.ts`](./vite-config-source.ts) records the bytes of each
  bundled file and sets each script's values for `__dirname`, `__filename`, and
  `import.meta`.
  [`vite-config-context.ts`](./vite-config-context.ts) resolves dynamic `require`
  and `import()` from their own module and binds `import.meta.resolve` to that
  module's URL. Node gets each such `import()` under a name of Mokly that holds the name and
  the importer of the author. The observer of `vite-late-loads.ts` gives both to the hooks
  of the project. An `import.meta.resolve` keeps its name there, as in Vite.
  [`vite-config-errors.ts`](./vite-config-errors.ts)
  finds a failing module of the setup from the id or the location of the error,
  its stack, or its esbuild location. It reads the stack once, in its order. A
  frame of a config bundle gives the import that the source map of the bundle
  names, and another frame gives its own file. `SetupRecord` holds the read files,
  and the bundles until the setup starts. Only a repository module that it read
  counts, or the source that a source map gives for one. A frame of
  the config loader ends the search, because the frames after it belong to the
  config that called the loader. Each loaded setup is a `LoadedSetup`, which keeps
  the file or folder that gave the setup. `loadViteProjectConfig` joins both in
  `failure`, and `vite-setup.ts` gives it each error of Vite's config resolution
  and server start.
- [`vite-resolution.ts`](./vite-resolution.ts) owns the shared `ViteLookup`.
  Setup loads, the Mokly plugin, runner fetches, stylesheet imports, React
  peers, and external imports use it on both sides. Its `withOwnerAlias`
  applies an owner alias first, when `ownerAliases` gives one. It then applies
  its own aliases, and tries each candidate of `viteSearchPlan` in
  [`vite-search-plan.ts`](./vite-search-plan.ts): the original path, its mapped
  installation path, then `node_modules` at each package root. On a side whose
  selected installation is not its source root, such as the base, the `keeps`
  rule of the first candidate checks a result of the original path, in the
  config, module, external, and stylesheet lookups alike. A repository importer
  keeps it only inside the source root. An installed importer keeps it only inside
  the roots that `ModulePaths.location` accepts: the source root, the
  repository mapping, and the selected dependency roots. Any other result
  counts as not found, so the lookup goes on to the next importer and the
  package roots. So a dependency that the package manager nests below an
  installed package wins over a hoisted copy. The result of a later importer
  always counts. So a package root supplies the package only when no earlier
  importer reaches the copy above the installation first. An earlier importer
  usually reaches it first. The core lists the installation root before each
  configured root that is not an ancestor of the configuration folder. The
  lookup from the installation root walks up through each parent
  `node_modules` folder, so it finds the copy above the installation. The
  boundary check of `ModulePaths.location` then rejects that copy. For a lookup
  that Vite starts at its root, the plan of such a side asks from the mapped
  Vite root before the importer, under the
  [copy rules](../../../../docs/protocol/mokly-vite-adapter-packages.md#the-copy-that-a-lookup-selects).
  The importer then keeps a file only when `yields` is false: a nearer copy gives
  its place to the root, and
  [`vite-own-packages.ts`](./vite-own-packages.ts) says when the own package of
  the importer does. `keepsResult` keeps a file that a plugin chose, and
  `customAlias` one that an alias chose. When the root then fails,
  `SearchFailures` lets the importer answer again.
  The `folders` of a plan give the order of its search to the record of its
  inputs. A plan also records the package root candidates. `nodeEntry` asks Vite's server environment for the
  file that Node will load, from an existing importer at or above each
  candidate, or through `viteRootedFetch` from the Vite root of the candidate.
  Vite keeps the files that it found in packages, so a setup of an earlier
  request can give a file that is gone. `VitePackageFiles` in
  [`vite-package-files.ts`](./vite-package-files.ts) finds such a file, and
  `ViteCompiler` then sends `fresh-worker-required`, also when a plugin handles
  the error. A file can also arrive during a request at a place that the last
  request missed, and Vite can still give its earlier answer. The lookup then
  records the file in `LookupRecord.passed`, `arrived` compares it with the last
  request, and `compileViteGraph` refuses the request in the same way. Config imports, React peers, and external resolution use it,
  including when `resolve` receives an external result without a file.
  `mockPackages` and `mockFiles` hold the packages and the files that the
  selected Storybook preview mocks. An import of one of them resolves to a
  module that Vite compiles, not to a Node external.
- [`vite-owner-aliases.ts`](./vite-owner-aliases.ts) holds
  `ViteOwnerAliases`, which maps the parent directory of each Storybook folder
  to the `ViteLookup` of its graph, under the
  [workspace package alias rules](../../../../docs/protocol/mokly-vite-adapter-folder-graphs.md#workspace-package-aliases).
  Two folders with one parent give that directory no owner. The graph of an
  app setup owns no package. It applies no owner alias to a file of the
  workspace package that holds its base folder. Its `resolve`
  reads the workspace package of a repository importer with
  `WorkspaceSources.package`. It walks from the package root up to the source
  root, and the first mapped directory gives the owner, or no owner on a tie.
  When the owner is another graph and
  one of its `resolve.alias` entries matches the specifier, it returns the
  owner's alias result. It returns nothing when the specifier names a
  package: the importer's own package when its manifest has `exports`, or a
  package directory with a `package.json` that Node lookup or a dependency
  root finds. Each package directory that it checks, and its parent, become
  lookup directories. It records the `package.json` that it probes in each
  such directory in `LookupRecord.manifests`, at the requested path
  and not at the target of a link. The record holds the digest of the file, or
  `null` when it is absent, at the time of the lookup. A later probe of the
  same path that reads another digest fails the request. `keepViteLookups`
  adds the lookups of a kept result to the record of the request, and fails
  the request when a manifest digest differs. `viteMetadata` adds each
  manifest to the metadata inputs of the request. Before a bundle builds its recipe,
  `verifyOwnerAliasManifests` reads each recorded path again. A stylesheet
  transform reads each metadata input again before it returns. A changed file
  fails the request with "changed during Vite compilation". The snapshots of
  the last bundle and of each stylesheet keep the records. At the start of
  each later request, `changedViteInputs` reads each recorded path again. So
  these checks see the removal of a package link also when its target stays. A
  manifest or a configuration that now links to itself counts as no file there.
- [`vite-peers.ts`](./vite-peers.ts) runs one esbuild peer lookup for Vite and
  peers other than React, then loads Vite and finds its real package path.
  The lookup itself loads no `main.*`, so the reuse probe and the stylesheet
  transform run no framework fallback.
  [`vite-node-peers.ts`](./vite-node-peers.ts) scopes Node's resolve hook to each
  request so dependencies of a Vite generation load one React runtime.
  It keeps the peer paths of evaluated generations. It also keeps the digests
  and directory membership of recorded inputs that the repository ownership rule
  treats as unowned. A conflict returns `fresh-worker-required` before evaluation.
  [`vite-setup-react.ts`](./vite-setup-react.ts) keeps the modules that Node loaded
  for a setup, and what each module got for each of its imports. When a generation
  imports such a module, and that module or one behind it holds another React than
  the generation selects, `checkSelectedReact` sends `fresh-worker-required`. A file
  that only passes the selected React on holds no other React. A lookup that loads
  nothing, such as `import.meta.resolve`, asks for no worker. `recordReactPath`
  keeps each React whose path an installed module asked for, so that a later load by
  that path in the same module counts as an import of React. `withSelectedReact`
  sends the code also when the page handles the error, and when a module that the
  page reached gets its React later in the request. Node runs no hook for a
  `require` of a folder and a name that it knows, so `requireWithReact` runs in the
  `require` of `compilePackages`.
  [`vite-install-state.ts`](./vite-install-state.ts) reads the
  [state files of the installation](../../../../docs/protocol/mokly-vite-adapter-packages.md)
  at the start of each Vite request and keeps their digests there too. It gives the state files to
  `viteMetadata`, `viteLookups`, and the setup digest, and it reports those that changed during the
  request through `reportMainLoad`.
  [`install-state-files.ts`](./install-state-files.ts) lists the files and tells which parts of
  them do not depend on the folder of the checkout.
  On a base, the same hook uses `resolveBaseFile` of
  [`base-modules.ts`](./base-modules.ts) for the other imports of installed
  packages and of the repository files that Node loads. It applies the
  [rule for repository files](../../../../docs/protocol/mokly-base-repository-files.md),
  which the PostCSS process shares. `selectNodeFile` of
  [`vite-node-files.ts`](./vite-node-files.ts) starts a package import of a mapped
  file at its folder in the installation, and `sideModule` maps the file that Node
  selects to the base sources. `loaderQuery`
  gives the query that `tsx` adds to the name of a file, and each mapped name
  keeps it. A module without a file, which only a hook of the project knows,
  stays as it is. So does a file that the base lacks and that this process wrote,
  because an installed package can make a module and load it.
  [`vite-written-files.ts`](./vite-written-files.ts) keeps the files that the
  `fs` calls of a process with a Vite setup write, with the state after the write,
  and the removals.
  [`vite-written-inputs.ts`](./vite-written-inputs.ts) names those
  that a stylesheet uses with the written text in `writtenInputs` of its result, and
  the core then does not compare them with the base commit.
  `moduleUrl` gives the URL of each answer of `require.resolve`,
  because a resolver of the project can answer with the name of a builtin module,
  or with another name without a file. The hook of
  [`vite-config-resolution.ts`](./vite-config-resolution.ts) maps through it
  too, because a page shares the packages that the setup loaded. `linkedFile`
  tells whether the working tree has a mapped file below `node_modules`, so that
  the file gets the selected React as it does there.
  Both hooks register through `registerSideHooks` of
  [`base-resolve-hooks.ts`](./base-resolve-hooks.ts). Node before 24.15 runs no
  hook for `require.resolve`. There, `answerResolve` replaces the internal
  `Module._resolveFilename` on both sides. A probe finds such a release.
  Node still answers first. When an installed file asks for a React module that the
  generation selects, `selectedFile` of [`hook-requests.ts`](./hook-requests.ts) gives
  the selected file, as a later release does. An error that does not say that Node found
  no file stays. A resolver that the project installed after Mokly can change the name of a
  request, so there, and for another request in the working tree, the answer of Node stays, and
  `recordFile` runs the hooks only to record the file. Without an answer, the hooks look
  for the package in the package roots.
  When they also find none, or when the project replaced the function later, they
  only record the names that Node tried, and the caller gets the error of Node. On a base, an answer inside the base stays. The
  resolve hooks map a repository file that the base has, and they find a package of
  the installation for an importer in the base sources. Another caller of
  `_resolveFilename`, such as an instrumentation of `require`, gets the answer of
  Node where Node finds a file.
  The early lookup of a module whose source a hook gives calls the function with only
  the request and its caller, on each release. When Node finds nothing for it on a
  base, or for a file of the base a package in a folder above the base, [`early-lookups.ts`](./early-lookups.ts) gives it the answer of
  `require.resolve`. A package that calls the function in this way, such as `resolve-from`
  or an instrumentation, gets the same.
  So the package is there whenever the project registered its hook,
  and the module keeps the format, the files, and the transforms that the hooks give.
  A later release runs the hooks for `require.resolve`, and it does not tell them
  the `paths` of the caller. There, `answerResolve` replaces the same function on
  both sides, through [`resolve-paths.ts`](./resolve-paths.ts). A hook that gets
  such a request passes it on first. When the replaced function then sees `paths`,
  the hook keeps its answer. Without `paths`, the hook selects the file as for a
  `require`. On each release, `searchPaths` searches the `paths` of a base, and a
  folder of the base also stands for the matching folder of the installation. A
  resolver of the project can drop `paths`, so a search of the installation also
  gives the caller the package folders of its matching file there. The selected React
  of a page does not depend on `paths`.
  [`vite-node-loads.ts`](./vite-node-loads.ts) records what each importer
  selected for the life of the process, because Node resolves an import once. It
  records a `require` under the folder of its importer, because Node shares that
  lookup in the folder. Its `repositoryLoads` gives the repository files behind
  each installed module of a generation. On both sides, it also keeps the digest
  of each repository file from the moment that Node loads it, because a later
  edit does not change the module. A load for a file that Node did not load, such
  as the path that a `createRequire` names, has no known caller, so `loadedFiles`
  adds it to each render.
  [`vite-render-loads.ts`](./vite-render-loads.ts) adds the files behind the
  modules of a render to its result. It follows the module graph from the module
  of the handle, its renderer, and its preview, and returns at once in a process
  that loaded no repository file.
  `baseRender` adds them to a failed story and to a thrown error of a base too, with each
  file in whose place the base got other code. `failReplay` does this for the evaluation of
  a base, which each new process repeats before it renders.
  [`vite-react-peers.ts`](./vite-react-peers.ts) builds that table after setup
  using the setup's aliases. A selected copy whose manifest links to itself gives
  `null` for the manifest and the known subpaths. Mokly's first resolver claims React imports and
  uses the table to serve them and the JSX development shim.
- [`vite-external.ts`](./vite-external.ts) uses `ViteLookup` to choose the package
  file Node loads, also for setup aliases. It uses the extension or nearest
  manifest `type` to choose ESM or CommonJS. [`vite-styles.ts`](./vite-styles.ts)
  wraps `styled-components`, `react-native-web`, and `@emotion/react` from the
  copy that resolves. It checks the external resolver first and keeps the
  [CommonJS default import rules](../../../../docs/protocol/mokly-sidecar-modules.md#authoring-and-evaluation).
- [`vite-graph.ts`](./vite-graph.ts) records every fetch from the virtual entry
  of a graph before evaluation and builds its module graph. `walkVite`
  records one fetch for each URL and importer, and whether each import is static
  or dynamic. `viteGraph` lists the static imports of a module first, also
  through virtual modules and query variants. It lists each stylesheet whose
  query gives a value in `valueImports`, apart from `imports`, with the files
  that Vite read into the value.
  [`vite-stylesheet-values.ts`](./vite-stylesheet-values.ts) holds these files.
  Its `refresh` transforms a value again after an edit to one of them, so the
  setup stays. `walkVite` walks each deferred
  renderer import of a folder graph after the other imports, one renderer at a
  time, with `walkRenderer`. `walkRenderer` stages the fetches and the edges of
  the branch of one renderer apart from the graph, and `walkVite` keeps them
  only when that renderer compiles. The `ViteRendererState` of each deferred
  renderer is ready, or failed with the `bundle-failed` message. A module whose
  code a `__mocks__` file supplies imports that file in the module graph, with
  the digest of its bytes.
  [`vite-recipe.ts`](./vite-recipe.ts) holds `viteRecipe`, which builds the
  compiled recipe. With several folders, the recipe keeps the fetches, the
  declaring exports, the import resolutions, the renderer states, the module
  graph, and the setup digest of each graph. The bundle result keeps the union
  of the module graphs, which drives watching. Every recipe keeps one list of
  Node built-ins for the side, the `storybookSetups` probes, and the
  `storybookLinks` of the probed folders. The `main.*`
  candidate names of each absent Storybook folder join its inputs as absent
  files.
  [`vite-declaring-exports.ts`](./vite-declaring-exports.ts) reads the
  exports that each module's own code binds, from its source, so a re-export
  has no declaring export. [`vite-fetch.ts`](./vite-fetch.ts)
  confines files and records their bytes and imports at the fetch boundary.
  [`vite-plugin.ts`](./vite-plugin.ts) resolves every import in its first
  ordered hook, before aliases and setup hooks, with the functions of
  [`vite-module-resolve.ts`](./vite-module-resolve.ts). That file holds
  `resolveViteLibrary`, which resolves the protected imports: the authoring
  facade, React through the peer table, and the style libraries. For an
  importer with a query variant, it gives the authoring facade the file and
  the file with its query, so each definition keeps the file as `source` and
  the variant as `definingModule`. Its `resolveViteModule` sends each other
  import through `ViteLookup`, which runs the setup's hooks, confines the
  selected file, and applies the workspace source step with the import name.
  It records the module that each authored specifier of an importer gives, by
  the module id of the importer, so that `RegistryBridge.split` can name a
  split. Both send a JSX runtime import of a repository module through
  `ViteJsxSources`. In the module runner, the fetch of `vite-fetch.ts` calls
  `resolveViteLibrary` and then `resolveViteJsxSource`, which gives the JSX
  shim of such an import. The `transform` hook of `moklyVitePlugin` runs
  `transformSource` and `placeJsx`, and its `load` hook serves the JSX shims.
  [`vite-resolve-dispatch.ts`](./vite-resolve-dispatch.ts) runs that lookup
  with the active hook's `this.resolve` and its request options, or with
  Vite's own skip history when no hook is active. It also serves the virtual modules and
  stylesheet stubs.
- [`vite-plugin-inputs.ts`](./vite-plugin-inputs.ts) captures `this.load` and
  `this.addWatchFile` in the contexts of load, transform, and resolve hooks.
  Its own first plugin tracks the resolve calls, also those that `ViteLookup`
  delegates. Resolve reports belong to the original importer. It retains each module's reports and
  load edges while Vite reuses its transform. JavaScript fetches and inline
  stylesheet transforms collect reports from the module and its nested loads.
  They keep reports for files that the module also imports. `keepLookups` gives
  the lookups of every load and transform hook of a module to the record of
  that module, whatever method of Vite starts them. `transformLookups` gives
  the record of the running transform to a stylesheet value. A later request
  that reuses the transform takes these lookups from `lookups`, so it reports
  them without a new lookup. Reports outside the selected roots or for existing
  non-file paths emit a diagnostic.
  A module of this folder that replaces a function of Vite passes each argument on,
  also one that it does not know, because a later Vite 8 release can add one.
- [`vite-nested-transforms.ts`](./vite-nested-transforms.ts) notes each module that
  a load, transform, or resolve hook transforms with `transformRequest`. A cached
  module can hold the text of such a module, and Vite knows no import between them.
  So `ViteContext` asks for a fresh worker after an edit of its file, also when the
  entry imports that file. The worker cannot see which module uses text that a plugin
  keeps in its own memory. `ViteContext.open` therefore gives the files of the last
  bundle to the next one, without the other files that a plugin reported itself.
  A plugin can also keep such text for a later stylesheet. So `stylesheetFiles` gives
  the files that the hooks of every stylesheet so far transformed.
  `recordNestedInputs` in [`vite-nested-inputs.ts`](./vite-nested-inputs.ts) reports
  each of them with the state that the stylesheet can use, without those that an
  expected write changed. `reported` keeps these states, and `nestedInputsChanged`
  compares them before the next request. After a failure, `keepLoadedInputs` keeps the
  states of the files that the request loaded first.
- [`vite-late-loads.ts`](./vite-late-loads.ts) records the repository
  [files that a plugin loads through Node](../../../../docs/protocol/mokly-vite-adapter-setups.md#files-that-a-plugin-loads-through-node).
  Node runs no resolve hook for a `require` that it answered before. So `startRequire`
  runs in the `require` of `compilePackages`, and it keeps what each request selected for
  the life of the process. `observeSelections` keeps a resolve hook before the hooks of
  the project, which run from the newest to the oldest. `placeFirst` of
  [`vite-first-hooks.ts`](./vite-first-hooks.ts) puts it there again after each hook that the
  project registers, also when that hook lives for one `import()` only. So the record has the module that
  Node loads, and not one that a hook of the project only looks up. `recordSelection`
  adds the lookups that Mokly made for it. When a hook gives the answer itself,
  `resolvesAddress` leaves out a native `import.meta.resolve`, which loads nothing.
  The record names a module by its full address.
  A `require` names only the file of its caller, so it counts for each query of the file.
  `recordUses` gives a hook of Vite the targets that its plugins use. The callbacks of
  the lightningcss transformer carry no async context, so `shareLateLoads` names the
  one transform that runs.
- [`vite-late-files.ts`](./vite-late-files.ts) gives the repository files of such a target
  with their first states, or the places where a lookup found no file. It also keeps the
  change time of each file at its first and its last use. So a file that the request wrote
  stays an output, also when the plugin removed it after the use.
- [`vite-late-choices.ts`](./vite-late-choices.ts) tells what made Node take a file for a path
  or a `#` name: the `package.json` whose `main` or `imports` names it, and each path through a
  link. It repeats the lookup, and only for a request that does not name the file itself. When a
  `#` name leads to a package, the target counts as one that a package name selected, and the
  `package.json` in the folder of the package is one of these files. Node
  keeps a `package.json` that it read. So when the repeated lookup gives another file,
  `firstManifest` of `vite-node-loads.ts` gives the bytes that the process saw first, and
  `lateInputs` asks for a fresh worker. Node can also read the file before Mokly does, such as
  for a page render. Then `lateInputs` asks when the file changed after the process started.
- [`vite-late-inputs.ts`](./vite-late-inputs.ts) decides which of these files are
  inputs of the request that runs. `startLateLoads` starts a request, and
  `recordLateLoads` runs each load and transform hook and puts the files in the lookups
  of its module. A bundle keeps those of its modules for the later bundles of the
  process, also those of other setups. `lateInputs` leaves out a file of a module that
  the request wrote again, and each expected write of a file that only stylesheets load.
  A page can load a module before a plugin uses it. When that file changed since then,
  `lateInputs` asks for a fresh worker. `recordLateInputs` adds the
  files to the metadata. `recordBundleInputs` does so for each graph after the last graph
  compiled, and it also adds them to the setup digest, because the core keeps the
  `package.json` of a module folder out of the inputs that all documents share.
  `lateInputs` of a stylesheet result names them. The core keeps them in the keys and leaves them out of
  the last input check of a build.
- [`vite-request-writes.ts`](./vite-request-writes.ts) holds `RequestWrites`, which
  applies the
  [rule for a change during a request](../../../../docs/protocol/mokly-watch-runtime.md#changes-during-a-vite-request)
  to the `expectedWrites` of a request. Its `start` lets each setup take the state
  that a repeated write left in a request of another worker. Its `settle` gives each
  file that changed during the request, and lets each setup take the state of an
  expected one with `ViteContext.settle`. A setup that keeps an earlier state of
  another file asks for a fresh worker at the next request.
- [`vite-inputs.ts`](./vite-inputs.ts) records consumed bytes, rejects inconsistent
  reads, and verifies the files again after compilation. [`vite-metadata.ts`](./vite-metadata.ts)
  builds digests for setup files, plugin inputs, React manifests, the preview
  candidates of the compile's `PreviewProbe`, Storybook framework fallback
  inputs, package
  and TypeScript config candidates, and consumed files outside the graph. It
  adds `ViteLookup.setupLookups`, the lookups of the config modules, to each
  request, because Node keeps those modules. Its `lookupDirectories` leave out
  the directories that only hold a consumed file.
  [`vite-layout-inputs.ts`](./vite-layout-inputs.ts) holds `layoutInputs`, the
  files of the `LayoutFacts` that the lookups of a request gave, and
  `settleLayouts`, which reports each of them with the state that a lookup read.
  It also gives the `changedLayouts` of the reply: each file that changed after
  its lookup, with its state at the end of the request. Each folder graph names
  the files that its own lookup read before. The core selects one of the two
  states. A link gives no digest, so a request does not report it. A Yarn
  PnP file that it cannot read still decides the layout, but is no input.
  [`vite-invalidation.ts`](./vite-invalidation.ts) compares the last input snapshot
  with the disk. It invalidates virtual, changed, and unsnapshotted modules, or
  all modules when a directory list changes.
  It checks each of the `LayoutFacts` of the last bundle and of the last request
  for each stylesheet, links included. A changed one invalidates all modules. A
  changed one of the setup needs a fresh worker.
  [`vite-compiler-options.ts`](./vite-compiler-options.ts) holds
  `ViteCompilerOptions`, the compiler settings of each layout file that a request of
  the setup read. Vite keeps the options that a `tsconfig.json` extends, so
  `ViteContext.open` asks for a fresh worker when an edit changes them. It ignores
  the format of the file, the order of its options, `outDir`, and `rootDir`. It keeps
  the settings of the text that the lookup read, so it also finds an edit during the
  request. Its `settle` takes the settings again after an expected write.
  [`vite-lookup-listings.ts`](./vite-lookup-listings.ts) holds
  `settleDirectories`, which reads the directories one time at the end of a
  stylesheet request, or of a bundle after its last graph. A lookup directory
  that changed during the request gets its first entries, in the reply and in the
  snapshot: those at the start for a kept transform, or those that
  `listLookupDirectory` read before the lookup. A directory that also changed
  during the last equal request gets its last entries, so a plugin that writes into it
  starts no rebuild loop. These entries leave out each winner of `lookupWinners` in
  [`lookup-winners.ts`](./lookup-winners.ts), one time for each name in a row of such requests.
  A winner is a new file at a path that a lookup of the request tries, and
  `LookupRecord.opened` records each such lookup. A stylesheet also reports its winners
  as absent inputs, because the core can replace the entries of a shared directory. The `changedDirectories` of the reply
  give the directories that changed with the names of these winners, and the `directories` of the next `expectedWrites`
  name them again. The core keeps them, because another worker can answer that request.
  [`vite-configured-targets.ts`](./vite-configured-targets.ts) records whether
  each workspace target of an importer was a configured file. `compileViteGraph`
  transforms an importer again when that answer changes for the request.
  [`vite-watch-events.ts`](./vite-watch-events.ts)
  passes each change to the setup's watcher listeners and to Vite's environment
  containers before transforms run again or the server is replaced in the
  same process.
- [`vite-evaluate.ts`](./vite-evaluate.ts) runs the generation once through Vite's
  module runner, or each folder graph once through its own runner and its own
  `AuthoringRuntime`. A restored recipe uses its recorded fetches and its
  recorded list of Node built-ins without reading current source files or
  running transforms. When a module of a graph finishes, the evaluator adds
  its live export object and its declaring export names to the map that it
  gave `RegistryBridge.useModules`, under its module name with its query
  variant. So a lookup also sees a module that a story loader imports later.
  `replayViteRenderers` of [`vite-renderer.ts`](./vite-renderer.ts) gives a
  folder graph the renderer of each part that it loads, by part. It loads the
  renderer of a part only when an entry of that part in the graph exports a
  screen or a component, through the `loadRenderers` export of the virtual
  entry. It throws the `bundle-failed` message of a failed renderer state
  when the graph needs that renderer: to render, or for its CSS when the
  graph renders a story of the part. [`vite-urls.ts`](./vite-urls.ts)
  converts URLs, IDs, query variants, and virtual names to files and logical
  names. `viteModuleName`
  keeps the query variant of a module on its logical name.
  [`vite-errors.ts`](./vite-errors.ts) reports load, transform, and resolve
  failures with the logical module, plugin, and, once loaded, the installed and
  tested Vite versions. For evaluation, it reports `bundle-failed` with the logical
  module that failed and the error text. A failure outside a module uses the
  label `Vite evaluation` and gives the installed version and tested range.
  The label of a module without a file is `virtual module` with the nearest file
  that imports it, which `ViteVirtualImporters` of `vite-urls.ts` finds. Only
  Mokly's virtual entry is the `entry module`. A load failure names the module
  that failed to load, and an import that does not resolve names its importer.
  Vite adds no plugin name to a load error, so the message then says `vite`.
  The formatters rewrite absolute paths to logical names with `viteDetail` of
  [`vite-diagnostics.ts`](./vite-diagnostics.ts), which also labels the ids of
  virtual modules. A quoted path keeps its spaces only where Node writes the path
  alone in its quotes, because other quotes can hold a sentence or a command.
  [`diagnostic-text.ts`](./diagnostic-text.ts) holds the parts that each
  diagnostic shares. `thrownText` gives the text of a thrown value and never
  throws. `detail` of [`errors.ts`](./errors.ts) and `storyReason` of
  [`story-reason.ts`](./story-reason.ts) call it. `replacePaths` finds each path
  of a text once, in linear time. Its `PathRules` give the paths that a caller
  accepts and the name that it writes, so a story reason writes `…` for a path
  outside the roots, and a Vite diagnostic writes the base name. `KnownRoots`
  of [`known-roots.ts`](./known-roots.ts) holds the folders whose names can hold a
  space.
  [`diagnostic-paths.ts`](./diagnostic-paths.ts) holds the patterns for the start
  and the end of a path and for a closing tag, which is no path. A name
  with other characters, such as `</motion.div>`, is a closing tag only when the
  text names its opening tag, because it can also be a file.
  A `ViteSetupError` already names its place, so a stylesheet request reports it
  unchanged. `viteStylesheetFailure` uses the requested stylesheet path instead. When the
  failure has a line and a column in a file inside the side's source root, it
  names that file with the line and the column. A location in a virtual module
  or outside the source root gives only the requested stylesheet path.

### Storybook's Vite Setup

- [`vite-project-config.ts`](./vite-project-config.ts) chooses the config of
  each setup of a side. `probeStorybookSetups` probes the Storybook folder of
  each part once, in configuration order. It gives the existing folders and
  one probe for each folder: the real directory of the folder, or `null` when
  the folder is absent. `storybookSetupsCurrent` probes the folders again and
  compares the results. [`storybook-links.ts`](./storybook-links.ts) follows
  the links that lead to each folder, one at a time. `storybookLinks` gives
  each link inside the source root with its written target. For a broken way it
  also gives, with `null`, the first path that must become a directory: nothing
  is there, or a file. The core watches these paths. `loadViteProjectConfig` gives the merged Storybook
  setup of one folder, or the app config of the setup folder of an app setup.
  With an optional file, it gives
  the result of the file's default export, which it calls with
  `storybookFolder`, `setupFolder`, and the lazy `app()` and `storybook()`
  loaders. `app()` loads the app config of the setup folder: the folder's
  parent, or the base folder of an app setup. `storybook()` throws without a
  folder.
- [`storybook-vite.ts`](./storybook-vite.ts) holds `loadStorybookVite`, which
  builds the merged setup of one folder as Storybook's Vite builder does. It
  names the folder's parent once, as the folder's Storybook working directory.
  A relative `viteConfigPath` and the directory of the Next.js project resolve
  from there.
  It finds `main.*` with Storybook's loader from the `storybook` package that
  the folder resolves. The setup starts from the app config of the working
  directory, or from the file that the `viteConfigPath` builder option names,
  resolved from there. It adds the `viteCorePlugins` presets, with Mokly's
  server mock plugins in place of Storybook's two mock plugins, and runs each
  `viteFinal` hook. The whole load runs inside `withStorybookPresets`, so the
  adapters of `storybook-load.ts` get the folder's `STORYBOOK_*` values and its
  PostCSS repair. Then it removes the browser-only plugins, passes each
  remaining plugin through `captureNextEnv`, and adds the server conditions.
  It restores `process.env` with `restoreEnvironment` after the presets load.
  Each failure is `bundle-failed` that names the folder, the Storybook
  version, the tested range, and `app()`.
- [`storybook-vite-presets.ts`](./storybook-vite-presets.ts) holds
  `storybookPresets`, which runs Storybook's `loadAllPresets` twice. The first
  pass loads the framework preset to find the builder, which must be
  `@storybook/builder-vite`. The second pass gives Storybook's common preset,
  the builder's core presets, the renderer, and the framework as core presets.
  Storybook then loads `main.*`, with its addons and its presets, and its
  override preset. `storybookResolve` resolves Storybook's modules from the
  folder. [`storybook-vite-postcss.ts`](./storybook-vite-postcss.ts) holds
  `repairNextPostcss`, which makes the PostCSS repair of
  `@storybook/nextjs-vite` in memory. Vite gets the repaired config as an
  inline `css.postcss`, and the config file stays a compile input.
- [`storybook-vite-adapters.ts`](./storybook-vite-adapters.ts) holds the
  functions that the adapter modules of `storybook-load.ts` call.
  `withStorybookPresets` keeps the setup of the loading folder in an
  `AsyncLocalStorage`, so each adapter acts only during that load.
  `replaceStorybookEnv` runs the `env` hook of Storybook's common preset under
  `ViteEnv.storybookDotenv`, so that Storybook's dotenv loader reads the files
  of the folder's working directory in place of those of the source root. It
  then gives the result the folder's `STORYBOOK_*` values. The `env` hooks of
  the framework, the addons, and `main.*` then run in Storybook's order.
  `withNextPostcss` hides
  the Vite root and the PostCSS config path from the `viteFinal` hook of the
  `@storybook/nextjs-vite` preset, so that hook repairs no PostCSS file on
  disk. It then adds the in-memory repair to the result of the hook.
  `nextDirectory` resolves the `dir` of the Next.js plugins from the folder's
  Storybook working directory, which is also its default.
  `refreshNextEnv` loads the Next.js dotenv files of that directory into each
  copy of `@next/env` before the Next.js config loads. `@next/env` loads
  each project over the process values that its first load saw. So
  `loadNextEnv` first replaces those values with the current ones, which hold
  the values of Storybook's dotenv loader for this folder. After the presets
  load, `loadStorybookVite` gives `@next/env` the process values from before
  the setup again.
  `captureNextEnv` runs the `config` hook of `vite-plugin-storybook-nextjs-env`
  while those values are in `process.env`, and the plugin gives that result
  again when Vite calls the hook.
- [`storybook-vite-next-io.ts`](./storybook-vite-next-io.ts) holds
  `resolveStorybookNextIo`, the part of the `withStorybookIo` resolve hook for
  `@storybook/nextjs-vite`. When `vite-plugin-storybook-nextjs` imports Next's
  SWC bindings, the hook gives an adapter in their place, whose `transform`
  keeps the cache of SWC plugins in memory. The imports of Next's SWC
  download, its lockfile patch, and its SWC failure event from the bindings
  give functions that do nothing.
- [`storybook-vite-next-fonts.ts`](./storybook-vite-next-fonts.ts) holds
  `withNextFonts`, the Next.js font adapter. The plugin factory of
  `vite-plugin-storybook-nextjs` gives it the plugins and the `dir` from
  `nextDirectory`. It wraps the plugin `vite-plugin-storybook-nextjs-font` and
  keeps the font resolution of the framework. In the server environment, its load
  hook gives each virtual font module of that plugin the server form of
  `serverFontSource`. The server form keeps the default export of the module,
  the font object, and drops the code that writes style elements into
  `document`. It passes the `@font-face` rules and the class rules of the CSS
  literals of the module to `runtime.nextFont` of the generation runtime. It
  imports each font file that the CSS names as `url(/@fs/{path})` with a
  `?url` import, so the asset plugin of [`vite-assets.ts`](./vite-assets.ts)
  gives the file an asset token. `vite-plugin.ts` lets the font module import
  `mokly:runtime`, as it lets Mokly's style modules. The wrapped resolve hook
  rewrites the path of each `next/font/local` request, which SWC writes
  relative to `dir`, to a path relative to `process.cwd()`, from which the
  font plugin reads the file. In the server environment, the hook then gives
  the `fontFaceDeclaration` of each local font a new family from
  `portableLocalFont`, because the plugin names the family from the absolute
  font paths. The new family is `font-` and a SHA-256 digest of the
  `@font-face` rules and the `styles`, `weights`, and `variable` options.
  Before the digest, the rules lose their family, and the logical name of each
  font file replaces its `/@fs/` URL. The plugin then builds `className`,
  `variable`, and `style` from the new family, so they are equal in every
  checkout folder and on both sides of Changes.
- [`storybook-vite-plugins.ts`](./storybook-vite-plugins.ts) names the
  browser-only plugins that Mokly removes in `storybookBrowserPlugins`.
  `storybookEnvPlugin` keeps only the named `import.meta.env.STORYBOOK_*`
  defines of Storybook's env plugin for the server, and it gives the whole
  define only to the client environment. `storybookServerConditions` adds
  `storybook`, `stories`, and `test` to the resolve conditions of the server
  environment.
- [`storybook-vite-env-preset.ts`](./storybook-vite-env-preset.ts) holds
  `env`, which `replaceStorybookEnv` applies to the `env` result of
  Storybook's common preset. It removes the `STORYBOOK_*` values of that
  result and adds the values that Vite loads from the folder's parent.
- [`storybook-vite-files.ts`](./storybook-vite-files.ts) holds
  `withStorybookFiles`, which wraps Node's synchronous `fs` calls while the
  presets of a folder load. It sends each probe and read of a `node_modules`
  path in the source root to the side's selected installation, so Storybook's
  addon lookup finds the same packages as native imports. It records the
  digest of each repository or dependency file that the load reads, except
  `.env` files, as a setup input. `withNativeFiles` turns both off for a native
  import, and for the reads with which the resolve hooks of Mokly record a file. The
  setup can then write a file that it only finds. The module also notes each file that
  the setup opens through another call of `fs`, so a found file that it reads keeps its
  check.
- [`storybook-vite-mocks.ts`](./storybook-vite-mocks.ts) holds
  `storybookMockPlugins`, which builds the server mock plugins under the names
  of Storybook's `storybook:mock-loader` and `storybook:mock-loader-preview`
  plugins. Before each graph compile walks the graph, `compileViteGraph`
  calls `prepareStorybookMocks`. This function extracts the `sb.mock()` calls
  of the folder's selected preview file with `storybookMockCalls` from
  [`storybook-vite-mock-calls.ts`](./storybook-vite-mock-calls.ts), which runs
  Storybook's `extractMockCalls` and keeps each written specifier. It resolves
  each target from the preview through `ViteLookup`. `lookupStorybookMock` of
  [`storybook-vite-mock-inputs.ts`](./storybook-vite-mock-inputs.ts) then
  gives Storybook's `findMockRedirect` the real path of the target, to find a
  `__mocks__` file. It also passes the package name, but only when the
  specifier is not absolute and Storybook's `isModuleDirectory` puts the real
  path in a `node_modules` folder. It records the lookup as inputs with the
  same choice: the absent `__mocks__` file beside a local target, and the
  searched `__mocks__` directories of an installed package. So a new
  `__mocks__` file causes a rebuild. `prepareStorybookMocks` gives `ViteLookup`
  the mocked packages and files, so Vite compiles them instead of Node. It invalidates the
  module graph when the selected preview file or its mock targets change. It
  returns each mock target with its mode, and the `codeSources` map, to
  `compileViteGraph`. The load hook serves a `__mocks__` file in place of its
  target, records both files as inputs, and adds the pair to `codeSources`.
  The transform hook runs Storybook's `getAutomockCode` on each
  target without a `__mocks__` file. The preview plugin runs Storybook's
  `rewriteSbMockImportCalls`, which turns each `sb.mock(import(...))` call of
  the preview into an `sb.mock()` call with the path.
- [`storybook-vite-mock-runtime.ts`](./storybook-vite-mock-runtime.ts) gives
  the source of the virtual mocker bootstrap that each automock imports first.
  The bootstrap installs the `@vitest/mocker` runtime that the folder's
  `storybook` package bundles, with `spyOn` from `storybook/test`, once in
  each process, so one spy registry serves the process. The compiled recipe
  holds the fetch of the bootstrap, so a replay installs the mocker without a
  compile.

### Vite Stylesheets

- `ViteCompiler.stylesheet` in [`vite-compiler.ts`](./vite-compiler.ts) answers
  `transformViteCss`. It first checks the requested path with Vite's own
  `isCSSRequest`. A path that Vite does not read as a stylesheet, such as
  `Action.CSS`, fails with "Vite reads only a lowercase stylesheet suffix". It
  requests one stylesheet through the setup as an inline module.
  `stylesheetSetup` takes the setup from the `owner` of the request, under the
  [folder graph rules](../../../../docs/protocol/mokly-vite-adapter-folder-graphs.md#the-graph-of-each-file):
  the setup of the graph that imports the stylesheet, or the setup of the
  owner part of a stylesheet that no graph imports, which depends on whether
  the Storybook folder of that part exists. A request without an owner, for
  the one graph of a single setup, takes the setup of the first part. With
  several setups, the request opens every graph, so the owner aliases also
  apply on a fresh worker, and the result adds the setup and env inputs of the
  other graphs. The result carries the folder probes as `storybookSetups`, or
  only the probe of the graph's own folder when the request names a graph. A
  probe that changed during the transform sends `fresh-worker-required`.
  `storybookLinks` holds the links of these folders at the end of the request.
  [`vite-css-transform.ts`](./vite-css-transform.ts) defines
  `ViteCssTransform`, whose `run` method runs that request. It returns the CSS,
  the class map of a CSS Module, and the digests of the inputs of the
  transform. The retained server uses the source digest to report edits to a
  stylesheet even when the catalogue has no JavaScript. The `importedBy` field
  maps each stylesheet input with no plugin report to the logical path of its
  direct importer. The `metadataDirectories` field gives the file names in each
  lookup directory of the request.
- [`vite-css-hooks.ts`](./vite-css-hooks.ts) holds the hooks that `viteSetup`
  installs. They set Mokly's scoped names on both CSS transformers. They route
  Vite's stylesheet resolver through `resolveViteStylesheet` of
  [`vite-stylesheet-lookup.ts`](./vite-stylesheet-lookup.ts) during a
  transform. It applies an owner alias first, as `ViteLookup` does. It then
  resolves the authored import with Vite's resolver, and again without the
  relative preference. When the two files differ, it keeps the
  relative file. Only a package import gets the workspace source step.
  `recordVitePath` records the directories where a new file can win over the
  selected file, and `ViteLookup` uses it for the path imports of JavaScript.
  For a package import, both use `recordVitePackage`, which calls
  `recordNearerPackages`. Both then call `recordPassedCopies` and
  `recordViteSupplier`, which calls `recordSupplyingCopy`. For a file that Node
  loads, `recordNodeEntry` records the order of the setup and the fixed order
  of Vite. The copies come from
  `vitePackageCopies` in [`vite-package-copies.ts`](./vite-package-copies.ts),
  which gives `packageCopies` the folders of the plan. `viteProbe` leaves out a place that a link puts
  outside the allowed roots or that cannot be read, so such a place fails no
  request. For Vite's plain CSS resolver, `recordVitePublicFile` records the
  public file of a path from the root. Vite asks this resolver only for a path
  that its list of public files lacks. So when the file exists in a kept setup,
  the hook sets `ViteCssTransform.stalePublicFiles`, and `ViteCompiler` sends
  `fresh-worker-required`, also when the transform fails. `ViteContext` sends
  it when `removedPublicFile` finds that a public file that a request of the setup
  read is gone.
  [`vite-public-imports.ts`](./vite-public-imports.ts) reports the public files
  that the lightningcss transformer reads, because Vite reports them only with
  PostCSS. It observes `fs.readFileSync` while the native transform runs.
  For each file that this resolver resolves, they record the direct importer.
  They wrap `vite:css` and `vite:css-post`, so one native transform gives the
  class map and the inline CSS. A late `@import` that Vite drops is a failure.
  A module's own `?inline` import uses the same resolver and confinement
  through `ViteCssTransform.runValue`. Both transforms compile a CSS Module
  under its file without the query, so both give the same scoped names.
  `ViteCssTransform.exclusive` runs one native transform at a time, so
  `current` names the stylesheet of each lookup, also in the callbacks of the
  lightningcss transformer.
  The hook of a plugin, such as Tailwind's, looks up stylesheets with the same
  resolver before that transform, so it has no `current`. The lookup then
  records no import, because the plugin reports its own files. It keeps Vite's
  choice for a file outside the allowed roots, for an alias to a missing path,
  and for a lookup without an importer.
- [`vite-plugin-lookup.ts`](./vite-plugin-lookup.ts) gives the package lookups
  that a plugin makes with its own resolver, such as Tailwind's for `@plugin`
  and `@config`, the selected installation and the package roots after Vite's
  lookup. A repository file comes from the side that compiles, unless the plan
  gives its place to a copy of the Vite root. The workspace
  source step does not apply to these names. `viteRenamed` finds an alias to a
  package that Vite's own lookup misses. Each other result without a file, such
  as an excluded module, stays.
- [`vite-css-paths.ts`](./vite-css-paths.ts) decides which files are Vite
  stylesheets and CSS Modules. `viteStylesheetValue` finds the queries for
  which Vite gives a value and applies no CSS. Its `ViteCssUrls` keeps each authored relative
  `url()` and rebases the URL of an inlined file onto the requested stylesheet.
  Its `locate` gives a `url()` in a value the logical path of its file.
- [`vite-file-urls.ts`](./vite-file-urls.ts) writes the URL of a file outside the
  Vite root without the path of the checkout. `hookViteFileUrls` wraps the `load`
  hooks of `vite:asset` and `vite:worker`. It gives each such load a context whose
  `server.origin` is a marker, which finds the URL in the code of the module. The
  config of the setup stays as it is, so its plugins and callbacks never see the
  marker.

### Shared Rendering and Styles

- [`virtual-modules.ts`](./virtual-modules.ts) builds the authoring facade and
  the CSS Modules stubs for both compilers. It limits the reserved runtime
  imports to Mokly's own virtual modules, the JSX shims included.
- [`src/sidecar/jsx-module-source.ts`](./jsx-module-source.ts) holds
  `jsxModuleSource`, which generates the JSX shim that both compilers share.
  Its `caller` argument tells whether the shim takes the JSX of repository
  modules, with or without story uses, or of installed packages. Its
  development entry resolves the invocation location of an element from the
  configuration directory. For a repository module, it then maps the compiled
  position to the authored one with `moklyStory.jsxSites`. Without story uses
  and without a wrapped runtime, only a `defineComponent` wrapper reads the
  location, so the shim resolves it for those elements alone. The shim moves a
  `key` that a spread supplies into the key argument, and it gives the location
  and the `key` to a `defineComponent` wrapper. Without story uses, a wrapped
  runtime gets the call of each other element unchanged, and it gets the
  compiled location of a wrapper, because its own import of React's runtime can
  reach a second shim. For props that `passSpreadKeys` marked, it removes
  the mark and fills the `defaultProps` of the type, as `createElement` does.
  When the generation records story uses, it passes each other element to
  `moklyStory.element`. It creates each element with React's
  factory, or with the factory of the installed JSX runtime that it wraps.
  `jsxRuntimeMode` tells a `jsx-dev-runtime` import from a `jsx-runtime`
  import.
- [`src/sidecar/registry-bridge.ts`](./registry-bridge.ts) holds
  `RegistryBridge`, which every registry lookup of a generation uses.
  `useModules` takes the live map of the evaluated modules of one graph: the
  export object and the declaring export names of each module, by its module
  name with its query variant. `componentKeys` gives every declaring path of a
  value and of its `memo` and `forwardRef` inner types. `storyIndexes` gives
  one `DeclaringPathIndex` for each graph, which every story registration
  shares. `componentMatcher` tests the keys of a story registration against a
  rendered type in the live exports of a graph, with `matchesComponentChain`.
  `register` stores a
  registration by object in its graph, and with its declaring paths under its
  defining module. Inside `registerEntries`, the registrations share one path
  walk of each graph. `get` matches a value by object inside its graph. Else
  it reads each path of each registration with the same defining module in
  the live exports of the graph of the lookup. When the paths of several
  registrations reach the value, it takes the only registration whose present
  paths reach no other value, else the first match. `styleAdapters` takes a
  graph and keeps the style libraries of that graph. `imports` takes the
  `ViteImportResolution` records of a graph.
  `split` gives the clause that names a split between two graphs: a record of
  each graph with the same written specifier, and for a relative specifier
  with importers in the same directory. It searches each module that declares
  or defines the failing value and the registered definitions. The clause
  names a graph by its Storybook folder, or the graph of an app setup by its
  base folder.
  [`src/sidecar/registry-paths.ts`](./registry-paths.ts) holds the path
  helpers of the bridge. `walkDeclaringPaths` visits, in sorted order, every
  path of at most three own data properties from each declaring export, and it
  reads the properties of each object once in a walk. `DeclaringPathIndex`
  keeps the declaring paths of each value of one graph from one walk.
  `valueAtPath` reads one path, and `comparePaths` gives the sorted order.
  `innerType` gives the type inside one `memo` or `forwardRef` object, and
  `componentValues` gives the wrapper chain of a value: the value and each
  type inside it. `matchesComponentChain` is the one relation of a story use,
  which both story lookups use: one wrapper chain holds the first member of
  the other. Below each export, and in a wrapper chain, the helpers read only
  own data properties and stop at a proxy, so no getter runs.
  [`src/sidecar/render-session.ts`](./render-session.ts) holds `renderScope`,
  which gives a render the runtime, the exports, and the bridge lookups of the
  graph of its entry. It also holds `renderSession`, which makes the state of
  one render. Its `nestedOwner` is the owner of each `defineComponent` wrapper
  that has no owner around it in a nested React render, such as a
  `renderToStaticMarkup` call of a component. React gives such a render no
  context of the render around it.
  [`src/authoring/nested-renders.ts`](../authoring/nested-renders.ts) marks the
  owners in a nested render with a site of their own. Then `instancePlacement`
  in [`src/authoring/usage.ts`](../authoring/usage.ts) gives a nested use and
  another use one id only when they are equal. It also keeps the ids that each
  kind of use has alone. When a use gets another id than that, its record goes
  into `displaced`, with the uses that hold the id.
- [`src/sidecar/bundle-exports.ts`](./bundle-exports.ts) holds
  `BundleExports`, the exports of an evaluated graph on both compile paths:
  its entry modules, its stories files, the renderer of each part, the
  loader of each renderer that a Vite folder graph defers, and the previews of
  its Storybook folders. A folder graph holds only the renderers that it
  loads. `EvaluatedGraph` pairs them with the authoring runtime of
  the graph.
- [`src/sidecar/styles.ts`](./styles.ts) holds `collectStyles`, which takes
  the render scope and collects the styles of one render with the runtime and
  the style libraries of the graph of that scope. It also adds the
  `next/font` CSS of that graph. During the evaluation of a graph,
  `runtime.nextFont` gives each font sheet to `registerNextFont` of
  [`src/sidecar/registry-styles.ts`](./registry-styles.ts), which keeps the
  sheets with the style adapters of the graph. The sheet is in the compiled
  code of the font module, so a recipe replay registers it again with no
  fetch. For each render, `nextFontStyles` keeps the class rules that match
  the class tokens of the fragment, and each `@font-face` rule of a family
  that those rules or an inline `font-family` declaration name. It
  filters the React Native Web registry text with the `RegistryIndex` of the
  generation, from
  [`src/sidecar/registry-index.ts`](./registry-index.ts). `registryIndexOf`
  keeps one index for each generation object under a weak key. The index ends
  with its generation at `dispose`, at `shutdown`, or when a `bundle` result
  replaces the generation. The index of a generation holds at most
  `REGISTRY_TEXT_LIMIT` registry texts, which is 1, and `REGISTRY_OUTPUT_LIMIT`
  filtered outputs for each text, which is 64. At a limit, the least recently
  used entry leaves first. So the memory of an index is a function of its one
  text. The index holds the text, the parsed tree and the analysis of the
  text, and at most 64 outputs. Each output is at most the size of the text.
  The key of an output takes a few characters for each rule that the output
  keeps. A measurement on 2026-11-23 used the 12,821-character registry text
  of the mokly-cloud catalogue. It counted each output as one flat string, as
  the sidecar holds it after it encodes the response. With that text and one
  output, one index retains about 0.33 MB. A strict build of that catalogue
  filtered 1,557 distinct fragments with that text. They gave only 2 distinct
  outputs, and with them the index retains about the same, 0.31 MB. With 64
  outputs that each hold almost the whole text, it retains about 1.2 MB. For a
  text that the index cannot analyse, such as a text that does not parse, the
  index calls `registryStyles` in
  [`src/sidecar/registry-styles.ts`](./registry-styles.ts), the filter without
  an index, which gives its own output or error. The index gives the same
  bytes as `registryStyles`.
- [`src/sidecar/postcss.ts`](./postcss.ts) holds `PostcssWorkers`,
  which owns the PostCSS child processes. Its `prepare` starts the child of one
  module of a
  [prepared context](../../../../docs/protocol/mokly-sidecar-postcss-preparation.md#prepared-contexts)
  with the roots and resolution settings of the `prepareContext` request. A
  context keeps one prepared child for each module. That child processes no
  stylesheet before the first `process` call of its context and module, and
  that call takes the child, also after the child failed.
  `dispose` also stops a start whose path lookup still runs, so that start
  forks no child.
- [`src/sidecar/postcss-module.ts`](./postcss-module.ts) holds
  `importPostcssModule`, which bundles the PostCSS module or a plugin module of
  the repository with esbuild.
- [`src/sidecar/postcss-common-js.ts`](./postcss-common-js.ts) holds
  `importedNames`, which gives the names of a CommonJS file to an `import()`
  with a computed path in a bundled module. It reads them from the evaluated
  exports, so it can give more names than Node, which reads the source.
  `commonJsNames` does this for a module that a `require` with a computed name
  loads.
- [`src/sidecar/postcss-relative-source.ts`](./postcss-relative-source.ts)
  holds `relativeSource`, which finds the source of a
  [path request](../../../../docs/protocol/mokly-imported-styles-postcss.md#path-requests-of-synchronous-requires)
  after Node misses it. `absentCandidates` gives the candidates without a
  file for the read evidence of each result.
- [`src/sidecar/postcss-import-address.ts`](./postcss-import-address.ts) holds
  `importAddress`, which answers `import.meta.resolve` of a PostCSS module. It
  asks Node with the module as the importer, and then moves the address to the
  side of the module. `observeModulePaths` reads that importer in its resolve
  hook.
- [`src/sidecar/postcss-package-copy.ts`](./postcss-package-copy.ts) holds
  `moklyCopy`, which finds the copy of a package that Node gives to Mokly. An
  `import()` in a module without a bundle uses that copy when it is also the one
  of the project, or when the project has none. `otherSide` refuses a file of
  the working tree for a base.
- [`src/sidecar/postcss-base-loads.ts`](./postcss-base-loads.ts) holds
  `mapBaseLoads`, the module hooks that give a base its own
  [repository files](../../../../docs/protocol/mokly-base-repository-files.md)
  when Node loads them. Only a base loads this module.
  [`postcss-own-lookups.ts`](./postcss-own-lookups.ts) marks the lookups of
  Mokly itself, which move their result to the side without the hooks.
- [`src/sidecar/base-modules.ts`](./base-modules.ts) holds the
  [rule for repository files](../../../../docs/protocol/mokly-base-repository-files.md)
  of a base for the PostCSS process and the Vite process. `resolveBaseFile` asks Node, and
  it looks on the other side for a path that names no file on the side where Node looks.
  [`base-packages.ts`](./base-packages.ts) selects the file of a
  workspace package when its manifest on the base has other `exports` or another
  `main`. `namedRequest` gives the package that a `#` name stands for, and
  `missingModule` gives a refused load the code of Node.
  [`working-tree-files.ts`](./working-tree-files.ts) decides when the base
  takes an ignored file or an unchanged build from the working tree. `setupFile` gives
  the same answer to a lookup of a Vite setup, which asks without a module hook.
  [`working-tree-packages.ts`](./working-tree-packages.ts) finds the workspace package
  that a request names, also through a build with a manifest of its own.
  [`ignored-files.ts`](./ignored-files.ts) asks Git whether a commit can have a file.
  [`working-tree-reads.ts`](./working-tree-reads.ts) keeps the first bytes of each file
  that decides. It reads them with `fs`, so that the read evidence of PostCSS has them.
  `requireCurrentReads` of the Vite process asks for a fresh worker when one of them
  changed, because Node keeps what it loaded.
  [`working-tree-evidence.ts`](./working-tree-evidence.ts) names these files for the
  results of the Vite process. `workingLoads` gives those behind a module, and
  `workingInputs` gives all of them, absent ones too. The files that refused a load
  belong to the module that asked. `replacedFiles` gives the files in
  whose place a module on the base got its own code or an error, so that the core takes
  no head render for a failed one of the base.
- [`src/sidecar/postcss-worker.ts`](./postcss-worker.ts)
  marks dependencies reached by a bundle, loaded by Node, or reported as
  an exact file by a plugin. The core uses these marks for the
  [`ignored-module` warning](../../../../docs/protocol/mokly-comparison-packages.md#ignored-modules).
- [`src/sidecar/link-routes.ts`](./link-routes.ts) holds `LinkRoutes`, which
  finds the paths through a symbolic link by which imports reach their modules,
  for the same warning. Its `linkedPaths` gives each path on the way of one
  file. A compiler gives only the real path of a module, so
  `LinkRoutes` follows the files that the compiler tries, in its order, to the
  selected module. An import whose way it cannot tell gives no path.
  `bundleImportLinks` in
  [`src/sidecar/import-links.ts`](./import-links.ts) gives the files for each
  import of an esbuild bundle. `viteImportLinks` in
  [`src/sidecar/vite-import-links.ts`](./vite-import-links.ts) gives them for
  the imports that the Vite compile recorded, and calls no consumer code. The
  plugin `viteReachedNames` in
  [`src/sidecar/vite-resolve-dispatch.ts`](./vite-resolve-dispatch.ts) records
  the name that reaches the lookup of Vite, so an import that a plugin answers
  itself gives no path.
  `recordStylesheetLinks` in
  [`src/sidecar/vite-stylesheet-links.ts`](./vite-stylesheet-links.ts) gives
  them for each stylesheet lookup of Vite and of a plugin such as Tailwind, and
  `recordPublicLinks` for a stylesheet of the public directory. The
  `LookupRecord` keeps these paths, and a transform returns those of its inputs.
  Stylus reads its files without a lookup of Vite, so its imports give no path.
  `storybookFileLinks` in
  [`src/sidecar/storybook-file-links.ts`](./storybook-file-links.ts) gives the
  paths to the preview files and to the `main.*` files that the compile read.
  `CompiledGeneration` and `ViteCssResult` keep the paths as `importLinks`.
- [`src/sidecar/failed-lookups.ts`](./failed-lookups.ts) holds
  `failedLookups`, the files that a failed request puts into the `lookups` of its
  error, so that Serve can watch them. `digestStates` gives the state of a file
  whose read left only a digest. `recordFailedReads` adds the files of a failed
  framework lookup of `main.*`. The files that are gone since their read come last,
  so they take no place from another repair. The names stay below a byte limit, so
  that the message of the error always fits its frame.
  [`src/sidecar/missing-imports.ts`](./missing-imports.ts) holds
  `MissingImports`, which lists each path that can give a failed import a target.
  `resolveRecorded` fills it for the imports of an esbuild bundle, and
  `recordMissingVitePath` in
  [`src/sidecar/vite-missing-paths.ts`](./vite-missing-paths.ts) for each path
  that no Vite resolver finds, with the options of that resolver. `missingTarget`
  there does the same for a file that Vite selects and that does not exist.
  [`src/sidecar/postcss-lookups.ts`](./postcss-lookups.ts) holds
  `postcssLookups`, the files of a failed PostCSS request. A file that changed after
  the last read of a plugin gets no state, and one that is gone gets the state `gone`,
  so Serve sees the change.
  [`src/sidecar/postcss-reports.ts`](./postcss-reports.ts) holds `PostcssReports`,
  the files and folders in the messages of a PostCSS run, also of a failed one. A
  failed run gives its folders to the `folders` of the error.
  [`src/sidecar/vite-failed-lookups.ts`](./vite-failed-lookups.ts) holds
  `viteLookups`, the files of a failed Vite bundle or stylesheet transform and
  the links on the way to its Storybook folders.
- [`src/generated/sidecar`](../generated/sidecar) holds the request and
  result types that `cargo xtask generate-types` writes from the Rust types.
  `BundleReply`, the reply of `bundle`, is the full `BundleResult` or the short
  `RestoredBundle`.

### Story Component Uses

These modules record each JSX use of a story component as an instance of its
stories entry, under the
[story component use rules](../../../../docs/protocol/mokly-story-component-uses.md).
Both compile paths apply the story body transform only when the catalogue has
stories files. Without stories files, `transformSpreadKeys` edits only the
modules that put the `key` of a component after a spread. In every catalogue,
an import of an installed JSX runtime other than React's by a repository module
goes through a JSX shim. The shim gives each `defineComponent` wrapper its key,
and its location in development JSX.

- [`src/sidecar/source-transform.ts`](./source-transform.ts) selects the
  transform of a repository module: `transformStoryBodies` with stories files,
  and `transformSpreadKeys` without them. `transformEsbuildSource` runs in the
  load callback of `consumerPlugins`. The `transform` hook of `moklyVitePlugin`
  runs `transformSource` for each module with a `viteModuleForm`.
- [`src/sidecar/module-edits.ts`](./module-edits.ts) holds what both
  transforms share: `parseModule`, which parses a module with `@babel/parser`,
  and `registeredEdits`, which adds the statement that gives the runtime the
  authored JSX columns. Its `ModuleForm` names the file, also as the compiled
  call sites name it, and tells whether a CommonJS script loads the runtime
  with `require`.
- [`src/sidecar/story-body-transform.ts`](./story-body-transform.ts) holds
  `transformStoryBodies`, the story body transform. It parses one
  repository-owned JavaScript or TypeScript module. It
  marks each component that the module defines at its top level, under a name
  or as its default export, as one that Mokly compiles, each class included.
  It reads a top-level binding whose name starts with an uppercase letter, or
  that the module exports under such a name or as its default export. It
  classifies the value of each such `const`, `let`, or `var` binding, of each
  top-level assignment to such a `let` or `var` binding, and of the default
  export with `componentValue`. A function, also inside `memo` or
  `forwardRef`, gets a hook at its definition, and a class gets the class
  hook, so that each render of the component runs through the story use
  runtime. The transform sends each class's `extends` expression through
  `classBase`, which gives the original value of a Mokly binding for
  inheritance and returns other values as they are. A call result, such as
  `memo(Imported)`, takes its value through
  `binding` of the runtime, with its module and its name. The binding of a
  marked component keeps its original value. Each mark gives the runtime the
  defining module and the binding name of the component, and the position of
  the value for a `let` or `var` binding, so that the values of two
  assignments stay apart. A mark restores the `name` `default` only on an
  anonymous default function or class that the transform named, so it adds no
  `name` to a default-exported `memo` or `forwardRef` object. The transform
  edits text in place and adds no line. It puts its own statement at the first
  statement of the module, so leading comments, such as a `@jsxImportSource`
  pragma, stay first. It gives the runtime the authored column of each JSX
  tag, and it passes each opening tag to `passSpreadKeys`. It gives each
  function that it does not mark in this way to `CreatedFunctions`.
- [`src/sidecar/story-created-functions.ts`](./story-created-functions.ts)
  holds `CreatedFunctions`, which hooks the functions that a module creates in
  other places, such as in the body of a factory. A function gets the hook when
  it, or a function in it, holds JSX or a call that `ReactCalls` counts. So a
  function whose text goes into an inline script stays as it is. A generator, an
  async function, a method, a class field, a function in a `switch` case, a
  function under a computed key, and a function that is called in place get no
  hook. In a CommonJS module that is not strict, a function with its own
  `"use strict"` or with `arguments` gets none, because the hook would change
  its `this` or its `arguments.callee`. A callback of an iteration method or a hook, and a function that is a
  JSX child or prop value, get none either, because no module exports them as a
  component. React Compiler rejects a hook in a body with `"use memo"`, so a
  function in such a body gets none. A function keeps the `name` that its place
  gives it. The transform then loads the runtime before the imports of the
  module, so that a circular import can call a hooked function.
- [`src/sidecar/story-react-calls.ts`](./story-react-calls.ts) holds
  `ReactCalls`, which finds the element calls and the hook calls of a module. A
  name counts only when the module imports it or defines it at its top level,
  and a member counts only on an object that the module loads from `react`. So
  `app.useTheme()` in the text of an inline script does not count.
  `CreatedFunctions` drops a call when a function around it declares the name
  again.
- [`src/sidecar/binding-names.ts`](./binding-names.ts) holds `bindingNames`,
  which gives the names that a declaration or a parameter binds.
- [`src/sidecar/story-body-values.ts`](./story-body-values.ts) holds
  `componentValue`, which classifies one top-level value for the transform
  after `runtimeExpression` removes the TypeScript-only syntax around it:
  `as`, `satisfies`, `!`, and angle-bracket assertions. A function or an
  arrow, also inside a `memo` or `forwardRef` call, is a function value. A
  class expression is a class value. A call, an optional call, or a tagged
  template is a binding value. It also tells whether a function or a class is
  anonymous, so that the transform restores only a standard `name`.
- [`src/sidecar/story-body-functions.ts`](./story-body-functions.ts) holds the
  hook of one definition. `instrumentFunction` runs the body of a function
  through `body` of the runtime, with its parameters, its `this`, and
  `new.target`, and it can put more text around the function. `instrumentClass`
  adds a private field that gives each new instance to `classRender` of the
  runtime.
- [`src/sidecar/story-spread-keys.ts`](./story-spread-keys.ts) holds
  `spreadKeys`, which finds the keys of an element that has one after a spread,
  and `passSpreadKeys`. Compilers send an element whose `key` follows a spread to
  `createElement`, which reaches no JSX shim. So `passSpreadKeys` turns each
  `key` of such an element into a spread at the same place, with a symbol that
  marks it. The element then reaches the shim, and the later value still wins.
- [`src/sidecar/spread-key-transform.ts`](./spread-key-transform.ts) holds
  `transformSpreadKeys`, which serves the wrappers of a catalogue without
  stories files. An element with a `key` after a spread stays a `createElement`
  call of its own runtime, so an element of another component does not change.
  The transform puts a spread in front of the `key`, and
  [`src/sidecar/wrapper-keys.ts`](./wrapper-keys.ts) gives a `defineComponent`
  wrapper its key and its authored location there. A text check for a spread and
  a later `key` skips the parse of nearly all other modules.
- [`src/sidecar/story-body-edits.ts`](./story-body-edits.ts) holds
  `StoryBodyEdits`, which applies the edits of a transform. `wrap` puts text
  around a node, outside the wraps of the nodes in it. It also maps the
  compiled column of each JSX tag to its authored column. `authoredColumn` maps
  any compiled column, so that `bundleDetail` of
  [`src/sidecar/bundle-errors.ts`](./bundle-errors.ts) gives an esbuild error
  its authored position.
- [`src/sidecar/story-use.ts`](./story-use.ts) holds `StoryUses`, the story use
  runtime. Evaluation makes one for each graph. The JSX shims and the
  transformed modules call it as `moklyStory`. `element` takes each element
  that a JSX shim creates, with the factory that the shim selects. After
  `describe` has registered the story components, an element whose type is not
  a story component stays unchanged. An element of a story component that Mokly
  compiles keeps its type and carries its use in a hidden prop. When the
  factory copies the props without that prop, the runtime keeps the use for the
  copy. When the factory replaces the type, such as for Emotion's `css` prop,
  the element records no use. A use of a story component that Mokly does not
  compile renders through a Mokly element of its own. JSX that runs before the
  registration, such as module-level JSX, cannot tell a story component yet.
  Then an element of any component that Mokly does not compile renders through
  a Mokly element, also when no stories entry names the component. An element
  of a compiled component keeps its pending use under its props object, where
  `body` finds it. A clone has another props object, so it loses the use. So a
  compiled function keeps its type there only when a module gives it a name of
  its own at its top level. Any other, such as a destructured result of a
  factory, renders through a Mokly element, also when the factory drops the
  hidden prop. `body` runs the render of a marked function, and
  `classRender` gives each class instance to `StoryClassRenders`. Both find the
  use of the render, prepare it once for each component instance, and put the
  output in its instance and slot regions. `mark` keeps each component that the
  transform marks. `mark` and `binding` give the defining module, the binding
  name, and the position of a `let` or `var` value of a component to
  `StoryComponents`. `binding` gives a marked wrapper to a component that Mokly
  does not compile. `created` marks a function that `CreatedFunctions` hooks,
  so `binding` returns the original function or `memo` object. `binding` keeps
  non-React classes and non-React functions with prototype members unchanged. A
  function proxy uses the original function for direct static accessor reads
  and `instanceof` checks. Inherited accessor reads keep the subclass as the
  receiver. `jsxSites` gives an invocation source its authored position.
- [`src/sidecar/jsx-sites.ts`](./jsx-sites.ts) holds `JsxSites`, the authored
  positions of the JSX tags that moved before their compiler read them. A
  module registers its tags with `add` before its first statement, and `source`
  gives the authored form of a call site. A call site of a registered module
  that has no authored position gives none. Under Vite, the call sites of a
  query variant that registers nothing name the file without the query.
- [`src/sidecar/vite-moved-jsx.ts`](./vite-moved-jsx.ts) finds the authored
  positions again when a Vite plugin moves the JSX before or after the source
  transform. The `mokly-jsx` plugin calls it. `reportJsxMoves` wraps the
  `transform` hook of each plugin of an environment. `followJsx` starts a module
  in a hook with `order: "pre"` that runs before those of the project, so it gets
  the authored code. Each change keeps its code and its own source map. The
  source transform gives its tags with `placeJsx` in place of a map. Vite's
  combined map cannot serve here, because Vite skips a plugin that returns no
  map, and the later entries then lead to wrong lines. When a plugin compiles
  JSX that moved, the wrapper registers the new positions in front of the first
  statement, where they win over those of the source transform. A wrapped hook
  stays on its own object, and a hook that returns its result at once still does.
  A read-only hook stays as it is, and its change then counts as one without a
  map.
- [`src/sidecar/compiled-jsx.ts`](./compiled-jsx.ts) holds `compiledTags`,
  which finds the JSX tag of each development call that a plugin compiled. The
  compiler of Vite, `vite:oxc`, names positions in its input. Another plugin can
  move the JSX and compile it in one hook, as `@vitejs/plugin-react` does with
  its `compiler` option, so there only the source map leads a call to its tag.
  `siteInsertions` gives the statement for the new positions. The statement
  imports the JSX runtime of the calls, so a project needs no other runtime, and
  it does nothing for a runtime that Mokly does not wrap. A compiler can
  name the file in another way, such as without the query of a variant, and the
  variants of one file can have different positions. So it also adds the full
  Vite id of the module, as `moklyModule`, to each call that names something
  else. It changes no other value of the module, and it finds the calls through
  the import of the JSX runtime.
- [`src/sidecar/moved-positions.ts`](./moved-positions.ts) holds `originalTags`,
  which leads the JSX tags of a module through one change of its code. A tag
  takes the position of its own map entry. Without an own entry, it must be part
  of unchanged text behind an entry, or be the first tag of a printed statement,
  and no other tag can have the same place. When a map finds no more than half
  of the tags, it belongs to other code. Without a usable map, the tags on the
  lines before the first change and after the last one keep their place, but
  only when the changed lines hold no tag.
- [`src/sidecar/change-maps.ts`](./change-maps.ts) reads the source map of one
  change with `entryReader`, which skips each source that is not the input of
  the change. `insertedMap` moves the entries of a map behind inserted text.
  [`src/sidecar/text-lines.ts`](./text-lines.ts) holds `TextLines`, which
  changes offsets into lines and columns.
- [`src/sidecar/story-class-renders.ts`](./story-class-renders.ts) holds
  `StoryClassRenders`, which wraps the render function that a React class
  instance exposes: a method, a field, or a `render` of a base class. It reads
  the class of the instance from its prototype, wraps each render function
  once, and prepares the use of each instance once. The private field that
  the transform adds to each top-level class calls it through `classRender`.
  It attaches nothing to an instance whose own `render` is an accessor, or is
  neither configurable nor writable, because it cannot replace such a
  `render`. Such an instance renders as in the product and records no use.
  A call of the wrapper without a receiver runs the original function.
- [`src/sidecar/story-use-instance.ts`](./story-use-instance.ts) holds
  `prepareStoryUse`, which prepares one use in a render session. It selects
  the stories entry of the use, and it gives the use its id and its placement.
  It records the instance with its recorded props and its invocation source.
  The component receives the props of the use with implicit slots from
  `storyUseContent`, or the caller's props when the entry sets `contentSlots`
  to `false`. Outside a render session, it only removes the hidden prop. It
  reads the props before the code that marks Mokly's own errors, so an error of
  a getter stays the author's own.
- [`src/sidecar/story-prop-reads.ts`](./story-prop-reads.ts) holds the reads of
  props that can run the author's code. `copyProps` copies the props of a new
  element, and it returns the error of a failed read. `FailedReads` keeps that
  error, and the next render that reads the element throws it. `withoutKey`
  gives a factory props that it does not read. `readContent` gives a copy with
  data props to each content element of a use whose props hold a getter or are
  a `Proxy`, so the record and the component get the same value. `withProps`
  makes such a copy without a read of the props that it replaces.
- [`src/sidecar/story-use-content.ts`](./story-use-content.ts) holds
  `storyUseContent`, which gives each element in the content of a use its
  implicit slot and its slot name. An element of a component that Mokly
  compiles keeps its type and carries its slot in the hidden prop. Every other
  supplied element renders through a Mokly element that places its slot
  region. An element that already carries a slot of another use forwards that
  slot. `originalSlot` gives the input owner of a use that arrives as content.
- [`src/sidecar/story-content-values.ts`](./story-content-values.ts) holds
  `projectStoryContent`, which finds each element in a prop value: the whole
  value, or a member of an array, a plain object, a `Map`, or a `Set`, at any
  depth. It gives each element its position name. It copies each container on
  the path to a changed element, with the prototype of the original, so an
  array subclass keeps its methods. It keeps every other value. It visits each
  container once, also in a cycle.
- [`src/sidecar/story-components.ts`](./story-components.ts) holds
  `StoryComponents`, the story components of a generation. It keeps one
  registration record for each story registration, and the lookup reads only
  these records. `describeStoryFile` registers the `component` of each stories
  meta with the handle of its entry and its `contentSlots` value. Each record
  keeps the wrapper chain of its component, and its graph indexes the record
  under each member of that chain. `declare` keeps the defining module and
  the binding name of each marked component. `declaredName` gives that name,
  or the module path for a default export, to the type names of the recorded
  props. `registrationInputs` completes each record with its identity, its
  module lists, and its keys, and it ends the registration. `bind` gives each
  record the resolved path of its handle at each `bindings` request, and after
  `describe` when the bindings are already known. `has` and `entry` match a
  rendered type with `matchesComponentChain`: in the graph of a record by
  object, and after the registration in another folder graph by the keys of
  the record. `entry` selects the record whose path sorts first, and it gives
  no entry on the pages of the component's own entry. `storyComponentType`
  excludes `defineComponent` wrappers.
- [`src/sidecar/story-registration-inputs.ts`](./story-registration-inputs.ts)
  holds `storyRegistrationInputs`, which builds the `StoryRegistration` record
  of each story registration. The identity of the component is a digest of
  the defining module, the binding name, and the position of a `let` or `var`
  value of each marked member of its wrapper chain, and of its export paths
  outside stories files. A component without either gets the identity
  `opaque`. The core then derives the identity from the handle and the
  closure of the stories file, in
  [`crates/mokly-graph/src/render_preparation.rs`](../../../../crates/mokly-graph/src/render_preparation.rs).
  The module lists give, for each graph that can reach the component, the
  modules that define or export it. The keys hold the declaring paths of the
  registered component and of each member of its wrapper chain, which the
  lookup across folder graphs reads. One `DeclaringPathIndex` of
  [`src/sidecar/registry-paths.ts`](./registry-paths.ts) for each graph serves
  every registration.
- [`src/sidecar/story-use-bindings.ts`](./story-use-bindings.ts) holds
  `BodyBindings`, which keeps the marked components and the binding wrappers of
  a graph. It tells whether Mokly compiles a type, also through `memo` and
  `forwardRef`. A created function inside `forwardRef` does not count, because
  React drops the use of such an element with a ref, and the wrapper keeps it.
  A created function with the prototype of a React class does not count either.
  A function that got a wrapper before its mark, such as in a circular import,
  keeps the wrapper, so that every module sees one identity.
  `bindingProxy` makes the wrapper of a function. `mirrorStatics` makes the
  type of a Mokly element, which sends each read of a static field to the
  original type. `mirroredType` gives that original type. `refComponentKind`
  tells a `forwardRef` component from a class component.
- [`src/sidecar/story-use-invocation.ts`](./story-use-invocation.ts) holds
  `storyInvocation`, the Symbol key of the hidden prop. That prop carries an
  `Invocation`: the type, the key, the invocation source, and the slots of a
  use. `invocation` reads it from props, and it gives no use when the factory
  replaced the type of the element.
- [`src/sidecar/story-use-refs.ts`](./story-use-refs.ts) holds
  `StoryUseRefs`, which finds the use of a `forwardRef` render with an
  explicit `ref`. React gives that render neither the hidden prop nor the
  `ref` in its props. So `record` keeps each such use by its ref value, and
  `match` takes the one use whose props equal the props of the render, each
  under `Object.is`. No match, or more than one, gives no use. In one render
  session, `match` keeps its first answer for each props object, so a render
  that React calls again gets the same answer.
- [`src/sidecar/jsx-sources-plugin.ts`](./jsx-sources-plugin.ts) holds
  `jsxSourcesPlugin`, which `consumerPlugins` adds on the esbuild path. It
  sends each `{source}/jsx-runtime` or `{source}/jsx-dev-runtime` import of a
  repository module, other than React's, to a JSX shim from `jsxModuleSource`
  when that import resolves outside the repository. The shim imports the real
  factory through the original resolution, which can be the style adapter of
  `@emotion/react`.
- [`src/sidecar/vite-jsx-sources.ts`](./vite-jsx-sources.ts) holds
  `ViteJsxSources`, which keeps the Vite JSX shims of the kept setup. Its
  `wrap` gives the same kind of import a virtual id under Vite, and its
  `source` gives the shim code of that id, with the original module as its
  factory. The `load` hook of `moklyVitePlugin` serves that code.
- [`src/sidecar/story-use-props.ts`](./story-use-props.ts) holds
  `storyUseDataProps`, which gives the
  [recorded props](../../../../docs/protocol/mokly-story-component-recorded-props.md)
  of a use. It keeps them inside the depth and node bounds of plain data.
  [`src/sidecar/story-prop-values.ts`](./story-prop-values.ts) holds the
  value forms that it uses: `scalar` for primitives and tagged texts,
  `dateText` for a valid `Date`, and `propDigest`, which hashes the canonical
  form of every other value without recursion.
- [`src/sidecar/story-element-props.ts`](./story-element-props.ts) holds
  `storyElement`, which recognizes a React element, and
  `elementDescription`, which gives the canonical form of a supplied element:
  its type name, its key, and its data props. The type name follows a Mokly
  element, `memo`, and `forwardRef` to the original type. It takes the first
  `displayName` or `name` on that chain, where an empty name and the `name`
  `default` count as absent. Without one, it takes the declared name of the
  first member that a module declares, from `StoryComponents.declaredName`,
  else `anonymous`. A `StoryElementReader` carries `isElement` and that
  declared-name reader through the props copy of `storyUseDataProps` and the
  digest of `propDigest`.

## Related Docs

- [Story component uses](../../../../docs/protocol/mokly-story-component-uses.md)
  and their
  [recorded props](../../../../docs/protocol/mokly-story-component-recorded-props.md)
- [Sidecar module sources](../../../../docs/protocol/mokly-sidecar-modules.md)
- [Compiled recipes and release](../../../../docs/protocol/mokly-sidecar-recipes.md)
- [Vite adapter](../../../../docs/protocol/mokly-vite-adapter.md)
- [PostCSS contract](../../../../docs/protocol/mokly-imported-styles-postcss.md)
- [Package key code](../../README.md#key-code)
- The [Rust sidecar pool](../../../../crates/mokly-sidecar/README.md) starts and
  stops the sidecar processes.
