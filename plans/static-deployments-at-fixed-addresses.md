# Static deployments at fixed addresses

Status: Active. On branch `calummoore/static-deployments-at-fixed-addresses-xf4k`,
no pull request yet. Decisions 1 to 7 wait for Cal, and no implementation
starts before the answers. The pull request that completes the work deletes
this plan, as the `plans` skill says.

`mokly build` writes a static output that a consumer deploys to a static
host. A new deployment replaces the files of the earlier one at the same
paths: the stubs, the index, the deployment file, the entry details, the
rendered pages under `static/mokly-generated/{route}`, the copied public files
under `static/{closure path}`, and the viewer bundle. Only a comparison
generation, `mokly-viewer/diffs/generations/{generation}/**`, is immutable at
a content-addressed path. The deployment check reads
`mokly-viewer/deployment.json` with the detail requests of an in-shell
navigation, and before the shell opens a comparison or a removed entry. On
another `deploymentId`, the standalone shell performs a full page load, and
an embedded viewer emits one `onError`. Nothing checks again after a frame
loads its page or its resources. So a deployment that lands in that window
can put a page or a resource of the new deployment into a tab that holds the
index and the details of the old one. Requests that start late, such as a
lazy image or an image that a hover rule loads, have the same gap.

On `main`, the Current stage frames have this gap: the live frame of a screen
or component view, the frame of a use case step, and the reading frame of a
page or a Markdown document. The pinned comparison panes have the same gap
since W-443, the branch `calummoore/comparison-copies-by-reference-nvrk`,
which merged as [PR #667](https://github.com/mokly-ai/mokly/pull/667) on
2026-12-02. Its "after" pane, and the "before" pane of a view with
`sameDocument: true`, read current pages. W-443 added a status line to
`docs/protocol/mokly-export-delivery.md` and two follow-up items,
`plans/follow-ups/static-pane-deployment-mix.md` and
`plans/follow-ups/static-stage-frame-deployment-mix.md`. This branch merged
`main` on 2026-12-05. Mokly Cloud has no gap, because each publication has
its own origin, `p-{publication UUID}.{catalogue domain}`, and its files never
change.

Goal: an open tab of a static build reads only the files of its own
deployment, in every frame that loads replaceable files. These are the
comparison panes that read current pages, the Current stage frames, and the
stylesheets, images, fonts, scripts, and nested frames that those frames load,
also a request that starts late.

User decision (2026-12-02): in workspace W-443 "comparison copies by
reference", Cal chose option C of the review finding "Static comparisons can
mix two deployments": serve each static deployment at its own fixed
addresses. Cal asked for it as its own top-level workspace, so that W-443 can
merge first. Which form of C to build is open, as decision 1. The options of
that finding that Cal did not choose, with their reasons:

- A. A fresh deployment check after the viewer reads new pane documents and
  before it accepts them. It leaves the resources that load after acceptance
  in the race, and it covers only hosts that run the check.
- B. The digest of each current document in its entry detail, checked before
  the viewer shows it. It binds documents and not their resources, and the
  browser hash needs WebCrypto, which plain-HTTP origins lack.
- D. A, plus a fresh check after the pane frames load. It leaves every
  request that starts after that check open.
- E. The `documentKey` of each view in the frame probe map, compared before
  the viewer accepts a document. It binds the inputs of a document, not its
  resources.
- F. The viewer fetches every pane resource and uses `blob:` copies. It
  needs a second closure walk in the viewer and a `blob:` source in each
  embedded host's Content Security Policy.
- G. D, plus a fresh check after each later resource load of a pane. A mixed
  resource stays visible until that check answers.
- The stage frame item had the same C, a check after the stage frames load,
  and a `documentKey` in the probe map. The last two had the same limits as D
  and E.

The plan covers the static output layout, one index field, the viewer's
current addresses, the frame adapters, the recovery of an old tab, the
protocol docs, the guides, and the Mokly Cloud docs, tooling, and fixtures.
The stub, the index, the details, the deployment file, the shell bundle, and
the comparison generation keep their fixed paths and today's fences. The
shell script is one file without lazy chunks. The shell document loads its
own fonts late, with `font-display: swap`, from `mokly-viewer/fonts/`, which
each deployment replaces. They are not frame files, so the goal does not
cover them, and option C of decision 5 would also fix them. Serve's live
comparison delivery does not change unless decision 6 changes it. The shell's
screens and copy do not change, so the plan has no mockup or UI milestone.
Evidence lives under `.context/static-deployments-at-fixed-addresses/`.

Contract owners:

- [Static delivery](../docs/protocol/mokly-export-delivery.md),
  [static build](../docs/protocol/mokly-export.md),
  [public files](../docs/protocol/mokly-export-public-files.md),
  [public closure](../docs/protocol/mokly-public-closure.md), and
  [static build browser and identity](../docs/protocol/mokly-export-browser.md).
- [Artifact paths](../docs/protocol/mokly-artifact-paths.md),
  [catalogue](../docs/protocol/mokly-catalogue.md),
  [shell delivery](../docs/protocol/mokly-shell-delivery.md), and
  [viewer namespace](../docs/protocol/mokly-viewer-namespace.md).
- [Frame adapter](../docs/protocol/mokly-frame-adapter.md),
  [frame probe](../docs/protocol/mokly-frame-probe.md),
  [navigation](../docs/protocol/mokly-navigation.md), and
  [embeddable viewer](../docs/protocol/mokly-viewer.md).
- [Shell fetch and fences](../docs/protocol/mokly-shell-fences.md), under
  decision 3, and [format versions](../docs/protocol/mokly-format-versions.md),
  under decision 2.
- [Comparison panes](../docs/protocol/mokly-comparison-panes.md), which W-443
  changed.
- The Mokly Cloud docs under decision 4:
  [catalogue hosting](../docs/protocol/cloud/catalogue-hosting.md) and
  [artifact compatibility](../docs/protocol/cloud/mokly-artifact-compatibility.md),
  and [fixture regeneration](../docs/protocol/cloud/mokly-fixture-regeneration.md)
  under decision 5.
- The guides [static build](../docs/guides/cli/export.md),
  [export and host](../docs/guides/catalogue/export-and-host.md), and
  [upgrade](../docs/guides/start/upgrade.md).
- The READMEs of [`mokly-static`](../crates/mokly-static/README.md),
  [the viewer's shell](../packages/viewer/src/shell/README.md), and
  [`@mokly/frame`](../packages/frame/README.md).

Replaced ways, under the recommended options:

- Current files at fixed paths under `static/` of a static output → the
  deployment folder `static/{folder}/`. Consumers: the static writer in
  `crates/mokly-static/src/assembly.rs`, `assembly_views.rs`, and
  `stage_writer.rs`. The viewer's current addresses in
  `packages/viewer/src/shell/stage_sources.ts`, `stage_frame.tsx`,
  `document_stage_frame.tsx`, and `frame_source_hook.ts`. The frame adapters
  through `packages/frame/src/adapters/frame_mount.ts`. The tools that read a
  build by path: `apps/site/src/docs/sample-render.ts`,
  `apps/mockups/scripts/determinism.mjs`,
  `docs/mockups/src/_tests_/catalogue-paths.ts`, the smoke fixture test, and
  the test helpers. The docs of Milestone 1. Moved in Milestones 2 and 3.
  Deleted in Milestone 3, when `build` stops writing current files outside
  the folder. `publish` and Serve keep `static/` under decisions 4 and 6, so
  `currentDocumentPath` stays as the path below a current root.
- The root-absolute frame probe address `/mokly-viewer/client/frame-probe.js`
  in each current page → a relative address, under decision 5 A. Consumer:
  `crates/mokly-static/src/frame_probe.rs` and its snapshot. Moved and
  deleted in Milestone 3.
- The pinned pane's current page at the origin root, which W-443 added → the
  current root. Consumer: `packages/viewer/src/shell/comparison_selection.ts`.
  Moved in Milestone 5.

## Terms

- **Deployment folder:** under option A of decision 1, the folder
  `static/{folder}/` of one build. A hash of its files names it, and it holds
  the pages and resources that frames load.
- **Deployment check:** a read of `mokly-viewer/deployment.json`. On another
  `deploymentId`, the standalone shell performs a full page load, and an
  embedded viewer emits one `onError`.
- **Comparison generation:** the immutable folder
  `mokly-viewer/diffs/generations/{hash}/` of the before side, which the
  index's `comparisonUrl` names.
- **Pane:** one side of a comparison. The viewer fetches the pane document,
  then shows it in a script-disabled `srcdoc` frame that loads its resources.
- **Frame probe:** the script `mokly-viewer/client/frame-probe.js`, 12,580
  bytes, that the build links from each current page. Only a frame on
  another origin runs it, because same-origin frames have scripts off. Mokly
  Cloud answers that path of every publication with the probe of its own
  deploy.

## Decisions

| #   | Decision                                              | Severity | Effort | Recommended                     |
| --- | ----------------------------------------------------- | -------- | ------ | ------------------------------- |
| 1   | Where each deployment gets fixed addresses            | High     | Large  | A, a deployment folder          |
| 2   | How an earlier viewer meets the new layout            | High     | Small  | B, no new number                |
| 3   | How an old tab recovers from a deleted folder         | Medium   | Medium | C, check at the first failure   |
| 4   | How Mokly Cloud takes the new layout                  | Medium   | Medium | B, publish keeps today's layout |
| 5   | How frames reach the viewer fonts and the frame probe | Medium   | Small  | A, copy the fonts and the probe |
| 6   | Where Serve puts the current files                    | Low      | Small  | A, keep `/static/`              |
| 7   | How hosts cache the deployment folder                 | Low      | Small  | A, may cache it as immutable    |

### 1. Where each deployment gets fixed addresses

Updated on 2026-12-08: a run with the released 0.26.0 CLI reproduced the
mix, so the likelihood is Common and the item has a screenshot. Option B has
one more cost: this repository's preview workflow uploads its build only
after it builds.

- **Severity:** High. **Likelihood:** Common. **Effort:** Large.
- **Source:** Design.
- **Category:** Product bug.
- **Location:** `packages/viewer/src/shell/stage_sources.ts:22-38`,
  `packages/viewer/src/shell/document_stage_frame.tsx:67-99`,
  `packages/frame/src/adapters/frame_mount.ts:22-31`,
  `crates/mokly-static/src/assembly.rs:91-139`,
  `crates/mokly-static/src/frame_probe.rs:91-102`, and
  `docs/protocol/mokly-export-delivery.md:17-25`.
- **Terms:**
  - **PostMessage adapter:** the frame adapter for a frame on another origin.
    The frame needs `allow-scripts`, so consumer scripts run in it.
  - **Current stage frame:** a canvas frame that loads a current page by URL:
    the live frame of a view, a use case step frame, or a reading frame.
- **Background:**
  - The viewer loads current pages from fixed paths under `static/`. Pages
    name every resource by a relative address, except the frame probe at
    the root-absolute `/mokly-viewer/client/frame-probe.js`, which Mokly
    Cloud answers with its own probe. A Markdown page loads two viewer font
    files by a relative address that climbs out of `static/` to
    `mokly-viewer/fonts/`. Decision 5 covers these files.
  - A comparison generation already mirrors this layout. `snapshots/before/`
    stands for `static/`, and `snapshots/mokly-viewer/fonts/` holds font
    copies. Serve's temporary renders also use a mirror root.
  - Each option adds an index field that says where the current files are.
    That changes the rule that the index carries no layout-prefix field, in
    `docs/protocol/mokly-artifact-paths.md:171-174`. The viewer cannot work
    out a hash name or a host origin by itself.
  - Cloudflare Pages, Vercel, and Netlify give each deployment its own
    permanent origin. A host fixes the files of a deployment when it creates
    it. So only a build that the host runs can learn that origin, from a
    variable such as `VERCEL_URL`, `DEPLOY_URL`, or `CF_PAGES_URL`. Vercel's
    default protection asks for a login on generated deployment URLs.
  - This repository deploys its example catalogue in the same way.
    `.github/workflows/preview.yml` builds it with `mokly build` and uploads
    it with `wrangler pages deploy` to the Cloudflare Pages alias
    `mokabook.pages.dev` on each push to `main`, and to
    `pr-{number}.mokabook.pages.dev` on each push to a pull request. A
    reviewer who keeps a pull request preview open while its author pushes
    meets the problem.
  - On 2026-12-08, a run with the released 0.26.0 CLI, a static server that
    follows the hosting contract, and Chrome reproduced it. A tab opened
    Home on build 1, then About. Build 2 then replaced the files, and the tab
    went back to Home. Both frames showed build 2, the catalogue and the
    Inspect panel still named build 1, and the tab read no deployment file.
    Opening Settings, which the tab had not opened, ran the check and
    reloaded the tab. Evidence:
    `.context/static-deployments-at-fixed-addresses/repro/README.md`.
  - When the shell opens an entry, it mounts every frame of the entry:
    Mobile and Desktop, Light and Dark. The Frames panel only hides and shows
    them, so a viewport or a scheme switch loads no page.
  - Storybook's own static build avoids most of the problem with names that
    change with the content. On 2026-12-10, a run with Storybook 10.6.2 and
    Vite 8.3.8 replaced a build under an open tab, with the same server and
    browser as the Mokly run.
    - Its bundler names each code file by a hash of its content, and the
      preview keeps each story that it loaded in memory. A return to such a
      story showed build 1 and loaded no file.
    - A story file that the tab never loaded was gone after the deploy, so
      the story failed with "Failed to fetch dynamically imported module".
      Storybook did not reload.
    - Files of its public folder keep their names. A hover image from that
      folder loaded from build 2 beside the story of build 1.
    - Evidence:
      `.context/static-deployments-at-fixed-addresses/repro-storybook/README.md`.
  - Vite's documentation names the same failure: a deploy deletes the files
    of the earlier one, and an old tab then fails to load them. It suggests a
    page reload on the `vite:preloadError` event
    (https://vite.dev/guide/build#load-error-handling).
  - Chromatic, Storybook's hosted service, gives each commit a fixed address,
    `https://{commithash}--{appid}.chromatic.com`. Its branch address
    `https://{branch}--{appid}.chromatic.com` serves the latest build itself,
    with `200` and `no-cache`, so a tab there relies on the hashed names.
- **Problem:** A tab that stays open across a deploy can show pages and
  resources of the new deployment beside the index and the details of the old
  one. This happens when the tab returns to an entry that it opened before,
  when a frame or a pane loads in the gap after a deployment check, and when
  an open frame starts a late request.
- **Screenshot:** After build 2 replaced the files, the tab went back to Home.
  The catalogue, the stage label, and the Inspect panel name build 1, and both
  frames show the page of build 2. Red boxes mark the names of build 1, and
  orange boxes mark the pages of build 2.
- **Impact if no action:** A reviewer can see and act on a page of another
  deployment than the one that the index and the evidence describe.
- **Root question:** Where does each static deployment get addresses that
  no later deployment reuses, for every file that a frame or a pane loads?
- **Options:**
  - **A.** C2, a deployment folder inside the output.
    - The build writes the pages and resources that a frame or a pane loads
      under `static/{folder}/`. A hash of those files names the folder.
    - The folder mirrors the origin root:
      `static/{folder}/static/mokly-generated/{route}` and
      `static/{folder}/static/{closure path}`. Decision 5 says how frames
      reach the font files and the frame probe.
    - A new index field, `currentUrl`, names the folder, as `comparisonUrl`
      names the generation. The viewer and the frame adapters resolve
      current pages against it.
    - It works on every static host, and it keeps same-origin frames with
      scripts off. An old tab reads its own folder while the host keeps it.
      On a host that deletes earlier files, a mixed page becomes a missing
      page, which decision 3 covers.
    - Costs: the output layout, the static routes, the artifact path rules,
      and the frame adapter rule change. Each path grows by 72 bytes. Under
      option A of decision 4, that counts against the 1024-byte path limit
      of the Mokly Cloud receiver. A direct link to a page under `static/` stops working after the next
      deployment. A copied public file that names a root-absolute address in
      a place that the build does not read, such as `<base href>`, `action`,
      or an SVG file, loses that target. Decisions 2 and 4 to 7 hold the
      other costs.
    - Effort: Large.
  - **B.** C1, a separate origin for each deployment.
    - A build input, such as `--deployment-origin`, gives the deployment's
      own origin, and the index carries it. The viewer loads current pages,
      panes, and their resources from that origin.
    - Only a host that runs the build can give the origin. A build that the
      consumer uploads learns its origin after the upload, so its files
      cannot name it. Generic servers have no such origin.
    - This repository's preview workflow builds first and then uploads with
      `wrangler pages deploy`, so its build cannot learn the origin of its
      deployment.
    - The standalone shell must mount stage frames with the postMessage
      adapter and `sandbox="allow-same-origin allow-scripts"`. Consumer
      scripts then run in its frames, which
      `docs/protocol/mokly-frame-adapter-same-origin.md:64` forbids today.
    - Pane reads and Markdown fonts cross origins. The host must send
      exact-origin CORS headers, which today only cross-origin consumers
      need, under `docs/protocol/mokly-export-delivery.md:106-115`.
    - It breaks the decision that the standalone shell reads only the
      stub's origin, in `docs/protocol/mokly-shell-fences.md:52-58`. So a
      private preview proxy that needs the stub's cookie rejects those reads.
    - An old tab keeps working while the host keeps old deployments, unless
      the host asks for a login on deployment URLs.
    - Effort: Large.
  - **C.** Both. A by default, and B as an opt-in build input that replaces
    the folder with the deployment's own origin. It has the costs of A and
    B, and two delivery paths to test. Effort: Large.
  - **D.** The standalone shell sends the tab to the deployment's own origin.
    - A build input names that origin, as in B. The stub on the stable
      origin navigates to the same route on that origin.
    - The shell, its frames, and its fetches then share one origin. Frames
      keep `allow-same-origin` with scripts off, and panes need no CORS.
    - A reload stays on the old deployment. That changes "reload the page
      to adopt a newer one" in `docs/protocol/mokly-export-delivery.md:142-143`.
      The address bar, bookmarks, and shared links carry the deployment
      origin.
    - A check of the stable origin's deployment file needs CORS for an
      origin that changes at each deploy, which the rule against wildcard
      CORS in `docs/protocol/mokly-export-delivery.md:113-114` forbids.
      Without that check, a tab moves to a newer deployment only when the
      reader opens the stable address again.
    - It works only on hosts that run the build, and Vercel's default
      protection asks for a login on the deployment origin.
    - Effort: Large.
- **Left out:**
  - Move the index, the details, and the deployment file into the folder
    behind a fixed pointer file. The shell reads the index once per page,
    and the detail fence binds each detail, so it adds no protection. A is
    better on every point.
  - Name each file by its own hash, as Storybook's bundler does. Copied
    public files keep their exact bytes under
    `docs/protocol/mokly-public-closure.md:125-128`, and the build does not
    read every reference in them, so their relative addresses to each other
    would break. Pages also link to each other by relative addresses, often
    in both directions, so a page cannot carry a hash of its own bytes. The
    Storybook run of 2026-12-10 shows both limits: its public-folder files
    keep fixed names and mixed, and one changed story renamed every story
    file, because each imports the shared preview file by its hashed name.
  - Pin each tab with a service worker that checks file digests. It gives
    no fixed addresses, so it breaks the decision of 2026-12-02. It also
    needs a secure context.
  - Show stage frames as `srcdoc`, as panes do. A cross-origin host inspects
    a stage frame through the postMessage adapter, which needs the page on
    its own origin.
  - A path for each deployment that the host assigns on the same origin. No
    common host assigns one, and the viewer would need the same field as A.
- **Wider fix:** A. It binds every frame request to one deployment on every
  static host, for the stage frames and the panes with one mechanism.
- **Previous examples:** The comparison generation, an immutable folder that
  `comparisonUrl` names. Commit `f93afceaa` (PR #224, 2026-10-29) added the
  deployment file and the deployment check. The two follow-up items of W-443.
- **Related:**
  - Decision 3, work that completes this one: under A, a host that deletes
    earlier files turns a mixed page into a missing page.
  - Decisions 2, 4, and 5, work that waits for this answer: their options
    assume A. Under B or D, Mokly Cloud and the font files need no change.
- **Recommendation:** A. It is the only option that works on every static
  host, keeps same-origin frames with scripts off, and follows the design of
  the generation.
- **Action:** ask the user, because Cal asked for this choice, and the
  options have real trade-offs. A changes the output layout for every host.
  B and D keep the layout but need a host that runs the build, and B turns
  on consumer scripts in the frames of the standalone shell.

### 2. How an earlier viewer meets the new layout

Updated on 2026-12-05: releases 0.25.0 and 0.25.1 shipped on 2026-12-02 with
index 10, so option A now means index 11. The options check of 2026-12-05
added options F, G, and H. It also found that the Mokly Cloud desktop app
ships the viewer of its own release, so under option A of decision 4 an
install that has not updated can meet the folder. The recommendation stays B,
now under option B of decision 4.

- **Severity:** High. **Effort:** Small.
- **Source:** Design.
- **Category:** Docs or spec.
- **Location:** `docs/protocol/mokly-format-versions.md:26-36` and
  `:104-109`, `crates/mokly-model/src/versions.rs:4`,
  `crates/mkc-mokly-contract/src/index.rs:30`,
  `crates/mkc-build-sandbox/src/versions.rs:6`, and
  `packages/desktop/README.md:3-6`.
- **Terms:**
  - **Embedded viewer:** `@mokly/viewer` in a React host. The Mokly Cloud web
    app uses the viewer of the same commit. The Mokly Cloud desktop app ships
    the web app of its own release, so its viewer can be older.
  - **Index number:** the `schemaVersion` of `mokly-viewer/index.json`. A
    viewer rejects every other number with "This catalogue needs a
    compatible viewer".
- **Background:**
  - The standalone shell ships with its own build, so it always matches.
    Only an embedded viewer can be older than the build that it reads.
  - A viewer that does not know `currentUrl` reads current pages at
    `static/mokly-generated/...` and finds them missing.
  - The format rule says that a number changes only when the shape or the
    interpretation of its format changes. Before 1.0.0, a format takes at
    most one new number between two releases.
  - Index 10 arrived after release 0.24.0, in #646. Viewers up to 0.24.0
    read only index 9, so they already show the version failure for every
    index-10 build. Releases 0.25.0 and 0.25.1 shipped on 2026-12-02. They
    write and read index 10. The Mokly Cloud build floor is 0.25.0, the
    first release that writes index 10.
  - The Mokly Cloud receiver accepts only index 10, and it ignores unknown
    index fields. Cloud reads each stored index again through the same
    reader.
  - The Mokly Cloud desktop app ships the web app of its own release, and it
    updates from its own release feed. Under option A of decision 4, an
    install that has not updated reads new publications that carry the
    folder.
  - Decision of 2026-12-01 in W-443, for the comparison generation layout: a
    layout change raises no number. A new index or entry detail number was
    rejected, because the viewer then rejects stored publications, and Mokly
    Cloud refuses or cannot show uploads from released CLIs. A layout number
    of its own was rejected, because it protects only the viewers that ship
    it.
- **Problem:** The change moves the current pages of a static build, so a
  viewer that predates it cannot find them. No rule says yet what an earlier
  viewer shows for the new layout.
- **Impact if no action:** An earlier embedded viewer shows a missing page in
  every frame, or Mokly Cloud stops showing its stored publications, as the
  option decides.
- **Root question:** What does a viewer that predates the deployment folder
  show for a newer build, and what does a newer viewer show for an older
  build?
- **Options:**
  - **A.** `currentUrl` is required, and `null` in Serve. Releases 0.25.0 and
    0.25.1 shipped index 10, so the index takes the new number 11.
    - An earlier viewer, 0.25.1 included, shows the version failure.
    - The Cloud receiver refuses uploads from the released CLIs, with the
      status 426. The Cloud viewer then reads only index 11, so each
      publication that Cloud stored shows the version failure.
    - Cloud code that names index 10 also changes: the shared reader at
      `crates/mkc-mokly-contract/src/index.rs:30`, which the receiver and
      `crates/mkc-publications/src/stored_index.rs:92` use,
      `crates/mkc-build-sandbox/src/versions.rs:6`, and
      `scripts/cloud/_tests_/publication_smoke_fixture_tests.py:37`. So do
      the fixtures that name it, such as
      `crates/mkc-mokly-contract/fixtures/index-v10.json`.
    - Effort: Medium.
  - **B.** Raise no number. `currentUrl` is optional, and an index without it
    keeps today's addresses at the origin root.
    - A newer viewer reads older and newer builds, and Serve omits the
      field. Mokly Cloud keeps every stored publication and every released
      CLI.
    - A released 0.25.0 or 0.25.1 embedded viewer can meet the folder. Under
      option A of decision 4, so can a desktop install that has not updated.
      It then shows a missing page in each frame and a comparison failure,
      not the version failure.
    - The upgrade guide tells an embedding host to upgrade `@mokly/viewer`
      together with the CLI, as it does for the generation layout.
    - Effort: Small.
  - **C.** B, and the build also writes today's `static/` files beside the
    folder for one release, so an earlier viewer keeps working, with the old
    race. The output and its upload double on a self-hosted server. Mokly
    Cloud stores equal bytes once. A later release deletes the copy. Effort:
    Medium.
  - **D.** A new number, and a newer reader also accepts the previous number
    as today's addresses. An earlier viewer shows the version failure, and a
    newer viewer still reads older builds. It needs a reader for two
    numbers, which "No stored-state converter or fallback exists for any
    boundary" in `docs/protocol/mokly-format-versions.md:48-49` forbids
    today. The frame wire already runs two versions, so it has a precedent.
    Effort: Medium.
  - **E.** B, and the index also carries a layout value, such as `layout: 2`,
    which every viewer from this release on checks.
    - A later layout change raises the value, and a viewer that does not
      know it shows the version failure.
    - The index number, the Cloud receiver, the Cloud build floor, and the
      stored publications do not change.
    - It does not help a viewer that is older than this change. It adds a
      new rejection in the viewer.
    - The decision of 2026-12-01 rejected a layout number of its own for the
      generation layout, because it protects only the viewers that ship it.
      E asks that question again for this layout.
    - Effort: Medium.
  - **F.** B, and release the desktop app from a commit with this change
    before the npm release that writes the folder, as
    `plans/follow-ups/desktop-release-before-layout-release.md` does for the
    generation layout. Desktop installs that update first never meet a
    missing page, and an install that does not update still does. It matters
    only under option A of decision 4. Effort: Small.
  - **G.** B, and split the change across two releases. The first release
    ships the viewer that reads `currentUrl`, and `build` writes the folder
    only from the next release. Embedders and desktop installs that update
    to the first release never meet a missing page. It needs two pull
    requests, and the goal ships one release later. Effort: Medium.
  - **H.** Tie a new index number to the folder. `build` writes index 11 with
    a required `currentUrl`, and `publish` and Serve keep writing index 10.
    - A newer viewer reads both numbers, and every earlier viewer shows the
      version failure for a folder build.
    - Mokly Cloud, its stored publications, its receiver, and the released
      CLIs keep index 10.
    - It needs a writer and a reader of two numbers, which
      `docs/protocol/mokly-format-versions.md:48-49` forbids today, as for D.
      It needs option B of decision 4.
    - Effort: Medium.
- **Left out:** A redirect page at each old path. An earlier viewer's adapter
  accepts only the address that it mounted, so a page that moves the frame
  into the folder fails its mount. A pane fetches the redirect page itself as
  its document, so it fails too.
- **Wider fix:** E. Under B, the format rule no longer covers layout changes,
  so the question comes back at each layout change. A also prevents it, but
  it costs a new number at each change. The open item
  `plans/follow-ups/generation-layout-requirement.md` covers the same class
  for the generation layout.
- **Previous examples:** The decision of 2026-12-01 in W-443 for the
  generation layout. #646 raised the index to 10, which releases 0.25.0 and
  0.25.1 shipped. `plans/follow-ups/desktop-release-before-layout-release.md`
  orders a desktop release before a layout release.
- **Related:**
  - Decision 1, work that waits for the answer: this item assumes option A
    there.
  - Decision 4, options that interact: under option B there, no Cloud viewer
    meets the folder. Under option A there, F here protects desktop installs
    that update first.
  - `plans/follow-ups/generation-layout-requirement.md`: the same class of
    question, for the comparison generation layout. Neither waits for the
    other.
- **Recommendation:** B, under option B of decision 4. It keeps every
  publication that Mokly Cloud stored and every released CLI working, it
  follows the reasoning of 2026-12-01, and the viewer needs the case without a
  field for Serve anyway. Under option A of decision 4, F is better, because
  desktop installs that update first never meet the folder. A gives the
  clearest failure for an earlier viewer, at the cost of index 11 for Cloud
  and every released CLI.
- **Action:** ask the user, because B adds a compatibility rule at the format
  boundary beside the format rule, and the best option depends on decision 4.

### 3. How an old tab recovers from a deleted folder

- **Severity:** Medium. **Likelihood:** Common. **Effort:** Medium.
- **Source:** Design.
- **Category:** Product bug.
- **Location:** `packages/frame/src/adapters/same_origin_identity.ts:53-66`
  and `:81-91`, `packages/viewer/src/shell/frame_mount_hook.ts:209-216`,
  `packages/viewer/src/previews/presentation.ts:178-183`, and
  `docs/protocol/mokly-shell-fences.md:12-19`.
- **Terms:**
  - **Frame failure state:** `This preview could not be loaded.` with
    `Try again`, below a frame whose mount fails.
- **Background:**
  - Common deploy steps delete the files that the new build does not hold:
    GitHub Pages, `rsync --delete`, `aws s3 sync --delete`, and the stable
    address of Vercel, Netlify, and Cloudflare Pages. Under decision 1 A,
    each such deploy deletes the earlier folder.
  - An old tab then gets "missing" for each later frame, pane, and late
    resource. Many hosts answer a missing file with `404.html`, which is the
    Mokly stub. In a same-origin frame with scripts off, the stub shows its
    `<noscript>` sentence. A frame on another origin runs scripts, so the
    stub can start a nested Mokly shell in the frame until the mount fails
    with `timeout` after 5,000 ms.
  - The same-origin adapter accepts a page by its address, so it does not
    see the missing file. Every current page of a build carries the frame
    probe template, also when its map is too large.
  - Today a tab reloads at a deployment check, or when a detail's
    `detailId` differs from the index. The shell mounts every frame of an
    entry when it opens the entry, and the Frames panel only hides and shows
    them, so a viewport or a scheme switch loads no page. A return to an
    entry whose details the tab already holds mounts its frames again and
    runs no check. Inside a comparison, a change of the view or the mode
    runs the check.
  - The `Try again` of a comparison and of a removed preview already runs a
    deployment check first.
- **Problem:** After the host deletes the folder, an old tab shows the
  host's answer for a missing file in its frames and late loads, until a
  later check runs.
- **Impact if no action:** A reader who keeps a tab open across a deploy
  sees broken frames, or the stub's sentence that the catalogue needs
  JavaScript, until they open another entry.
- **Root question:** How does a tab that stays open across a deploy keep
  showing its own deployment, or reach the new one, when the deploy removes
  its files?
- **Options:**
  - **A.** Add nothing. The frame shows the host's answer, a pane shows the
    comparison failure, and the next deployment check reloads the tab. Only
    the docs change. Effort: Small.
  - **B.** Detect a missing page and show the frame failure state. A missing
    page is a pane document with an error status, a same-origin frame of a
    static build whose page lacks the frame probe template, or a mount on
    another origin that fails. `Try again` runs a deployment check first, as
    the `Try again` of a comparison does, so a new deployment reloads the
    tab. Effort: Medium.
  - **C.** B, and run the deployment check at once on that failure, so the
    tab reloads with no click. It adds one deployment read at a time that
    `docs/protocol/mokly-shell-fences.md:12-19` does not list. Effort:
    Medium.
  - **D.** C, and also run the deployment check when the tab becomes visible
    again, so a returning reader reloads before a frame loads. It adds one
    read at each return. It reloads a returning tab also when the host kept
    its folder, which changes "An open tab keeps its loaded deployment for
    the page's lifetime" in `docs/protocol/mokly-export-delivery.md:142-143`.
    Effort: Medium.
  - **E.** Keep the earlier folder for a time through the deploy step.
    - The guide gives an upload order for hosts that copy files: first the
      new folder, then the other files, and later a deletion of folders
      older than a set age.
    - It changes no code, and it makes a copy that is not atomic safe for
      new tabs, because the new index arrives after its folder.
    - It helps only consumers who follow it, on hosts that copy files.
      GitHub Pages and the stable addresses of Vercel, Netlify, and
      Cloudflare Pages still delete the folder.
    - It can join any other option. Effort: Small.
  - **F.** C, and watch the later loads of same-origin frames and panes.
    - A resource `error` event, or a resource timing entry with an error
      status, runs the deployment check. It covers a lazy image or a hover
      image that fails after the folder is gone.
    - It cannot watch a frame on another origin, a load that CSS starts
      fires no `error` event, and browsers differ in their support of the
      resource timing status.
    - Risk: a browser check must first show that the parent sees these
      loads in a frame with scripts off.
    - Effort: Medium.
  - **G.** C, and each time the reader returns to the tab, request one file
    of the tab's own folder. Only a missing file runs the deployment check.
    - A returning reader then reloads before a frame or a late load fails,
      and a tab whose folder the host kept stays on its deployment.
    - It adds one request at each return, which
      `docs/protocol/mokly-shell-fences.md:12-19` does not list.
    - Effort: Medium.
- **Left out:**
  - The build keeps the folders of its earlier output, so a deploy of the
    whole directory keeps them. It breaks the rule that `build` never reads
    installed output back, in
    `docs/protocol/mokly-export-public-files.md:11-12`, and a deploy from a
    fresh CI checkout has no earlier output. E keeps folders without it.
  - Reload the page at once on a missing page, without the deployment check,
    as Vite's documentation suggests for a missing code file. C is better on
    every point. A full page load costs more requests than one read of the
    deployment file. A page that the current deployment also lacks reloads
    the tab again and again, unless a guard stops it. An embedded viewer
    cannot reload its host page, and without the check it cannot tell its
    host whether a new deployment caused the failure.
- **Wider fix:** G. It does not depend on which file fails, so it also covers
  the late loads of a returning reader. F is the detection fix for a tab
  that stays visible.
- **Previous examples:** The generation rule "Hosts may keep prior
  generations for old tabs; if they remove them, the comparison failure
  state applies until the page reloads", in
  `docs/protocol/mokly-export-delivery.md:204-205`. The `Try again` of a
  comparison and of a removed preview, which runs a deployment check first.
  Vite's `vite:preloadError` event, which its documentation pairs with a
  page reload for the same failure after a deploy. Storybook 10.6.2 shows the
  error and does not reload, in the run of 2026-12-10.
- **Related:** Decision 1, work that this item completes: under option A
  there, a host that deletes earlier files turns a mixed page into a missing
  page.
- **Recommendation:** C. A deleted folder is the normal result of common
  deploy steps, and a reload at the first failed frame or pane brings the
  reader to the new deployment with one read. B is the smaller change if Cal
  wants no new read. E can join any option, because it changes only the
  guide. G protects best.
- **Action:** ask the user, because C adds a deployment read at a new time,
  which changes the request rules of `docs/protocol/mokly-shell-fences.md`,
  and the options trade effort against how soon the tab recovers.

### 4. How Mokly Cloud takes the new layout

Updated on 2026-12-05: Mokly Cloud now serves its own frame probe at the
probe's root path (#677). The options check of 2026-12-05 wrote a new root
question, added option C, and moved the recommendation from A to B. A
publication gains nothing from the folder, and B keeps every Cloud reader and
the older desktop installs on today's addresses.

- **Severity:** Medium. **Effort:** Medium.
- **Source:** Design.
- **Category:** Code structure.
- **Location:** `docs/protocol/mokly-public-closure.md:127-128`,
  `docs/guides/cli/publish.md:41`,
  `crates/mkc-mokly-contract/fixtures/inventory.json`,
  `xtask/scripts/mokly-fixture-artifacts.mjs:135`,
  `scripts/cloud/viewer_index_smoke.py:46-49`,
  `docs/protocol/cloud/catalogue-hosting.md:79-80`, and
  `docs/protocol/cloud/mokly-artifact-compatibility.md:142-144`.
- **Background:**
  - Mokly Cloud receives each publication from `mokly publish`. Publish runs
    the same static pipeline as `build` into its own private directory,
    which it removes after the upload, so only Cloud reads that output.
  - Cloud serves each publication on its own origin, whose files never
    change, so Cloud has no race, and the folder protects nothing there.
  - The receiver has no allowlist of top-level folders, and it ignores
    unknown index fields. Storage keys blobs by content hash for each
    project, so the same bytes at a new path cost no upload and no storage.
  - The catalogue server has no rule for `static/`. It sends `no-cache` with
    a weak content ETag for the frame files of a public project, and
    `no-store` for a private one.
  - Since #677, the catalogue server answers
    `mokly-viewer/client/frame-probe.js` of each publication with the probe of
    its own deploy, under the decision of 2026-12-02. It matches that exact
    path only, in `crates/mkc-catalogue-server/src/catalogue.rs:168-171`.
  - The Mokly Cloud desktop app ships the web app, and so the viewer, of its
    own release (`packages/desktop/README.md:3-6`). An install that has not
    updated cannot find the pages of a publication that carries the folder.
  - These parts name the current paths of a publication: the contract
    fixtures, which the generator builds with `mokly build`,
    `scripts/cloud/viewer_index_smoke.py:46-49`, a desktop test, and five
    Cloud protocol docs.
  - These parts read the output of `mokly build` and move to the folder under
    every option: the site's docs samples, the mockup tooling, about 60
    mockup tests and helpers that import
    `docs/mockups/src/_tests_/catalogue-paths.ts`, the smoke fixture test
    `scripts/cloud/_tests_/publication_smoke_fixture_tests.py:36`, three
    Cloud docs about the mockup build, and two mockup READMEs.
- **Problem:** No rule says yet whether a publication carries the folder, and
  each Cloud part that reads a publication by path depends on the answer.
- **Impact if no action:** The fixture drift check of the gate fails. An
  older desktop install cannot show new publications, or Cloud carries a
  folder that protects nothing.
- **Root question:** Which layout does `mokly publish` send to Mokly Cloud,
  whose publications never change at their addresses, and what in Cloud
  changes for it?
- **Options:**
  - **A.** Take the new layout as `publish` uploads it. The receiver, the
    storage, and the catalogue server need no code change while the frame
    probe keeps its root path, as options D, E, and G of decision 5 do. The
    fixtures, `scripts/cloud/viewer_index_smoke.py`, the desktop test, and
    the five publication docs move to the folder. Each stored path grows by
    72 bytes. A desktop install that has not updated shows missing pages in
    each new publication. Effort: Medium.
  - **B.** `publish` writes no folder, so a publication keeps today's layout,
    and its index has no `currentUrl`.
    - Every Cloud reader, the fixtures, the smoke scripts, the desktop test,
      and the publication docs keep today's paths. Older desktop installs
      keep working.
    - The static writer gets a publish mode without the folder, with its
      tests, and the fixture generator builds its export in that mode.
    - `publish` then no longer uploads the same layout as `build`, which
      `docs/protocol/mokly-public-closure.md:127-128` states.
    - Effort: Medium.
  - **C.** A, and when Cloud stores a publication, it also records each file
    of the folder at its root path, with the same stored content.
    - An older desktop install then finds new publications at today's
      addresses. The upload check of the bytes stays.
    - Cloud's storage code and its database tests change, each current file
      gets a second path, and the exact-path rule of
      `docs/protocol/cloud/catalogue-hosting.md` changes.
    - Effort: Medium.
- **Left out:** Cloud rewrites the paths when it receives a publication. A
  rewritten index fails the digest check at
  `crates/mkc-mokly-contract/src/bundle_validation.rs:92-102`, and C reaches
  the same addresses without a rewrite, so C is better on every point.
- **Wider fix:** None, because Cloud already reads each file by its exact
  stored path.
- **Previous examples:** W-443 regenerated the contract fixtures for its
  generation layout change.
- **Related:**
  - Decision 1, work that waits for the answer: under option B or D there,
    Cloud needs no change.
  - Decision 2, options that interact: under option B here, no Cloud viewer
    meets the folder. Under option A here, option F there protects desktop
    installs that update first.
  - Decision 5, options that interact: under option B here, options A and B
    there keep the Cloud probe and raise no fixture limit, because the
    fixtures keep the publish layout. Under option A here, options A, B, and
    C there stop the Cloud probe for new publications, and option F there
    changes the catalogue server.
- **Recommendation:** B, where the first recommendation was A. A publication
  gains nothing from the folder, and B keeps every Cloud reader, the
  fixtures, and the older desktop installs on today's addresses. A stays the
  better choice if one output layout for `build` and `publish` matters more
  than these gains.
- **Action:** ask the user, because Cal asked for this choice, and B changes
  the requirement that `publish` uploads the same output as `build`.

### 5. How frames reach the viewer fonts and the frame probe

Updated on 2026-12-05: Mokly Cloud now serves its own frame probe at the
probe's root path (#677). The first update of 2026-12-05 added options E and
F and recommended E. The options check of 2026-12-05 then wrote a new root
question, added options G and H, and moved the recommendation back to A, now
under option B of decision 4, where a publication keeps the root probe path.

- **Severity:** Medium. **Effort:** Small.
- **Source:** Design.
- **Category:** Code structure.
- **Location:** `crates/mokly-static/src/frame_probe.rs:91-102`,
  `crates/mokly-html/src/document_style.rs:25-38`,
  `crates/mokly-static/src/comparison_output.rs:68-78`,
  `crates/mkc-catalogue-server/src/catalogue.rs:168-171`,
  `crates/mkc-mokly-contract/tests/dogfood.rs:92`,
  `crates/mkc-mokly-contract/tests/compatibility/moves_tests.rs:105`,
  `xtask/scripts/mokly-fixture-artifacts.mjs:197-200`,
  `crates/mkc-mokly-contract/fixtures/README.md:116`, and
  `docs/protocol/cloud/mokly-fixture-regeneration.md:26-28`.
- **Terms:**
  - **Viewer fonts:** the font files `mokly-viewer/fonts/Geist-Variable.woff2`
    and `mokly-viewer/fonts/GeistMono-Variable.woff2`, of 69,488 and 71,212
    bytes. The shell and every Markdown page use them.
- **Background:**
  - Every current page of a build names the frame probe at the root-absolute
    `/mokly-viewer/client/frame-probe.js`. A Markdown page names the viewer
    fonts by a relative address that climbs out of `static/` to
    `mokly-viewer/fonts/`. Each deployment replaces both paths.
  - Under decision 1 A, the folder mirrors the origin root. A root-absolute
    address still reaches the root path, so a page that keeps today's probe
    address needs no probe copy. The relative font address of a Markdown page
    resolves inside the folder, so the folder needs its own font copies, as
    each generation holds copies at `snapshots/mokly-viewer/fonts/`.
  - Only a frame on another origin runs the probe. The probe sends no request
    and reads only the map that its own page carries. The adapter runs a
    version 4 probe with a reduced session, fails a version 3 probe at once
    with `version`, and fails a newer probe after its 5,000 ms timeout
    (`packages/frame/src/adapters/post_message_adapter.ts:206-216` and
    `:256`).
  - Mokly Cloud answers `mokly-viewer/client/frame-probe.js` of every
    publication with the probe of its own deploy, under the decision of
    2026-12-02. Since #677, its server matches that exact path only.
  - Under option B of decision 4, a publication has no folder. A relative
    probe address of its pages then resolves to the root path, which Cloud
    serves itself.
  - The fonts are already compressed, so gzip cannot shrink a copy. The Cloud
    contract fixtures hold them twice today. Under option A of decision 4,
    the folder and a third font copy give `dogfood.tar.gz` 657,913 bytes,
    2,553 over its limit of 640 KiB, which is 655,360 bytes, and
    `moves-export.tar.gz` 669,366 bytes, 14,006 over. A repack with the
    generator's settings gives these sizes. Under option B of decision 4, the
    fixtures keep the publish layout and need no font copy.
- **Problem:** A page in the folder names two viewer files outside the pages
  of the build: the fonts by a relative address and the probe by a
  root-absolute one. When Cloud receives the folder, a probe copy in it
  bypasses the probe that Cloud serves, and font copies break the fixture
  limit. No rule says yet where a frame in a folder finds these files.
- **Impact if no action:** Cloud stops serving its own probe to new
  publications, or the gate fails, or the fonts stay at addresses that each
  deploy replaces.
- **Root question:** How do the frames of a static deployment load fonts and a
  probe from their own deployment, while every Cloud publication keeps
  loading the Cloud's own probe?
- **Options:**
  - **A.** Copy both fonts and the probe into every folder, and give each page
    a relative probe address.
    - Under option B of decision 4, a publication has no folder, so its pages
      reach the root probe that Cloud serves, and no fixture limit changes.
    - Under option A there, published pages load the uploaded probe from the
      folder, so the Cloud probe no longer reaches new publications unless
      Cloud changes too, as in F. The fixture limit then rises to 704 KiB.
    - Effort: Small.
  - **B.** A, but copy the fonts only into a folder whose build has a current
    Markdown page. Under option A of decision 4, only the limit of
    `dogfood.tar.gz` rises, and the one size check of both fixtures then needs
    a separate limit for each. Effort: Small.
  - **C.** Place the folder at the output root, where it stands for
    `static/`, such as `static-{hash}/mokly-generated/{route}`.
    - A page's relative font address then resolves to `mokly-viewer/fonts/`
      at the origin root, as a snapshot's font address resolves one level
      above its side today.
    - Give the fonts and the probe content-hash names there, such as
      `mokly-viewer/fonts/Geist-Variable.{hash}.woff2`, so that a new font or
      probe gets a new address.
    - No copy is needed, and the fixtures stay under their limit. The shell's
      own late fonts get fixed addresses too.
    - A hash-named probe escapes the Cloud swap of the exact probe path, so
      Cloud must change too.
    - The viewer package's file names, the browser module inventory, the font
      exception of the closure, the shell stylesheet, and the generation's
      font copies change. A host needs a cache pattern for a root folder whose
      name changes. It changes the folder location of decision 1 A.
    - Effort: Medium.
  - **D.** C without the hashed names. The fonts and the probe keep their
    fixed root paths, so no page byte changes, and the Cloud swap keeps
    working. A deploy that changes the font bytes, which only a Mokly release
    does, can give an old tab's frame a newer font. It changes the folder
    location of decision 1 A. Effort: Small.
  - **E.** Copy both fonts into every folder, and keep the probe at its root
    path with today's root-absolute address. No page byte changes, and the
    Cloud swap keeps working under both options of decision 4. Under option A
    of decision 4, the fixture limit rises to 704 KiB. The probe is the one
    frame file outside the folder. Effort: Small.
  - **F.** A, and the catalogue server of Mokly Cloud also answers the probe
    copy of each folder, `static/{64 hex}/mokly-viewer/client/frame-probe.js`,
    with the probe of its own deploy. Every frame file is then in the folder,
    and Cloud keeps its decision of 2026-12-02. Cloud's server, its tests,
    and its hosting doc change. It matters only under option A of decision 4.
    Effort: Medium.
  - **G.** E, but copy the fonts only into a folder whose build has a current
    Markdown page. The probe keeps its root path. Under option A of decision
    4, `moves-export.tar.gz` has no current Markdown page and stays under its
    limit, `dogfood.tar.gz` is about 2.5 KB over, and the one size check of
    both fixtures then needs a separate limit for each. Effort: Small.
  - **H.** Put the viewer fonts at a root path that their content hash names,
    such as `mokly-viewer/fonts/{hash}/Geist-Variable.woff2`, and let each
    Markdown page name that path from the origin root.
    - Every folder and every generation reach one copy, which no deploy
      replaces until the font bytes change. No folder or generation copy is
      needed, and no fixture limit rises.
    - A current page and its before page keep the same font address, so
      W-443 can still skip an unchanged before page.
    - The probe keeps its root path, so Cloud changes nothing. The shell's
      own fonts can use the same address.
    - The Markdown stylesheet, the hashed copy that the build and Serve
      deliver, the rule of `docs/protocol/mokly-public-closure.md:79-91` that
      rejects a root-absolute font path, the generation's font rule, and
      their docs change. A Markdown page that a reader opens straight from
      disk loses the viewer fonts.
    - Effort: Medium.
- **Left out:**
  - Rewrite the font address of each Markdown page in the folder so that it
    climbs out of the folder. H reaches a fixed font address with no rewrite
    for each folder, and current and before pages stay byte-equal, so H is
    better on every point.
  - Embed the fonts as `data:` URLs in each page. Mokly Cloud sends
    `font-src 'self'` (`docs/protocol/cloud/catalogue-delivery.md:13`), so
    they do not load there.
  - Drop the viewer fonts from Markdown pages. That breaks the decision that
    one Canvas look covers every surface, in
    `docs/protocol/mokly-public-closure.md:88-91`.
- **Wider fix:** H. It gives the fonts one fixed address with no copy, no move
  of the folder, and no Cloud change.
- **Previous examples:** Each generation holds copies of both fonts at
  `snapshots/mokly-viewer/fonts/`, under
  `docs/protocol/mokly-public-closure.md:134-143`. #677 made the probe path a
  path that Cloud serves itself.
- **Related:**
  - Decision 1, work that waits for the answer: this item assumes option A
    there, and options C and D change its folder location.
  - Decision 4, options that interact: under option B there, A here keeps the
    Cloud probe and raises no fixture limit. Under option A there, E or G here
    keeps the Cloud probe with no Cloud change.
- **Recommendation:** A, under option B of decision 4. Every frame file of a
  self-hosted build then sits in its folder, the probe included, Cloud keeps
  its own probe, and no fixture limit rises. The first update of 2026-12-05
  recommended E without that condition, and E stays the better choice under
  option A of decision 4. H protects the fonts best.
- **Action:** ask the user, because the best option depends on decision 4,
  and under option A there, every option that copies the fonts raises a
  fixture limit that a Cloud protocol doc states.

### 6. Where Serve puts the current files

- **Severity:** Low. **Effort:** Small.
- **Source:** Design.
- **Category:** Code structure.
- **Location:** `crates/mokly-server/src/application.rs:160-180` and
  `crates/mokly-server/src/generated_routes.rs:60-64`.
- **Background:**
  - Serve answers `/static/mokly-generated/{route}` with live renders on
    demand, and `/static/{path}` from the working tree. Its files change in
    place within one process by design.
  - At each publication, the shell reloads the frames whose `documentKey`
    changed. A new Serve process forces a full page load through the event
    stream.
  - Serve's temporary renders already sit under a mirror root,
    `/mokly-viewer/components/renders/{id}/static/mokly-generated/{route}`.
  - The task keeps Serve's live comparison delivery unless a decision
    changes it.
- **Problem:** Serve shares the `static/` routes with the build, and no rule
  says yet whether Serve also gets a folder.
- **Impact if no action:** The viewer and the adapters have no rule for
  Serve's current addresses.
- **Root question:** Where does Serve put the current files that frames
  load?
- **Options:**
  - **A.** Keep `/static/`. Serve's index names no folder, so the viewer
    resolves Serve's current files at the origin root, as today. The viewer
    picks the address form by whether the index names a folder, which
    changes "payload metadata select no other layout" in
    `docs/protocol/mokly-artifact-paths.md:171-174`. Effort: Small.
  - **B.** Name one folder for the life of each process, so that every
    delivery has one address form. Its files still change in place within
    the process. Serve's routes, its on-demand renders, and their tests
    change with no gain for the goal. Effort: Medium.
  - **C.** Name a new folder at each publication, so that Serve's frames also
    read fixed addresses. Serve must keep the files of earlier publications
    for old frames, which changes its render cache, its retention, and its
    live comparison delivery. Effort: Large.
- **Left out:** None.
- **Wider fix:** None, because the goal covers static builds, and Serve
  already reloads its changed frames.
- **Previous examples:** Serve's temporary render root.
- **Recommendation:** A. The goal covers static builds, Serve already
  reloads changed frames, and the viewer needs the case without a folder
  anyway. B gives one address form, at the cost of Serve changes with no
  gain for the goal.
- **Action:** ask the user, because Cal asked for this choice.

### 7. How hosts cache the deployment folder

- **Severity:** Low. **Effort:** Small.
- **Source:** Design.
- **Category:** Performance.
- **Location:** `docs/protocol/mokly-export-delivery.md:92-104`,
  `docs/guides/cli/export.md`, `docs/guides/catalogue/export-and-host.md:31-34`,
  and `crates/mkc-catalogue-server/src/catalogue.rs:176-191`.
- **Background:**
  - Today the hosting contract asks for revalidation of every replaced path,
    `Cache-Control: no-cache` or an equal validator policy. The contract
    promises a 304 until the next deployment only for the deployment file,
    the index, and the details. An unchanged frame file answers 304 across
    deploys only on a host whose validator depends on the content.
  - A generation never changes at its address, so a host may cache its files
    for the deployment's lifetime.
  - Under decision 1 A, each file in the folder never changes at its address
    either. The folder name changes when any of its files changes. So after
    such a deploy, a browser or a CDN reuses no file of the earlier folder,
    also an unchanged file.
  - Mokly Cloud sends `no-cache` with a weak content ETag for the frame files
    of a public project, and `no-store` for a private one. It has no CDN
    cache. Each publication has its own origin, so browser caches never carry
    across publications anyway.
  - Storybook's per-file hashes reuse little more. In the run of 2026-12-10,
    one changed story renamed every story file, because each imports the
    shared preview file by its hashed name.
- **Problem:** The folder makes each frame file immutable at its address, and
  it ends reuse across deploys. No rule says yet how a host caches it.
- **Impact if no action:** Hosts keep revalidating files that never change,
  and the guide gives no advice for the folder.
- **Root question:** How should hosts cache the files that frames load, when
  a new folder reuses nothing?
- **Options:**
  - **A.** A host may cache `static/**` of a static build for the
    deployment's lifetime, as it may cache a generation, or keep
    revalidation. The guide says so. It also says to apply the immutable
    rule only to successful answers, so that a host does not cache a missing
    file. Mokly Cloud keeps its cache classes. Effort: Small.
  - **B.** A, and Mokly Cloud also serves `static/**` of a public publication
    as `public, max-age=31536000, immutable`. An open reader then sends no
    conditional request for frame files. After a project deletion, a browser
    can keep cached frame files for up to a year. Effort: Small.
  - **C.** Keep one revalidation rule for every path, the folder included.
    Each frame request keeps its conditional request. Effort: Small.
- **Left out:**
  - Smaller folders that a deploy can reuse, such as one for each entry, or
    one for pages and one for public files. Pages reach their resources and
    other pages by relative addresses, under
    `docs/protocol/mokly-export-public-files.md:37-38`, so they must share
    one root.
  - A name from each file's own hash. Copied public files keep their exact
    bytes, so their addresses to each other cannot change.
- **Wider fix:** None, because the trade-off follows from the folder of
  decision 1.
- **Previous examples:** The generation rule in
  `docs/protocol/mokly-export-delivery.md:100-103`, and Serve's
  `private, max-age=31536000, immutable` for generation files.
- **Recommendation:** A. Immutable caching removes the conditional requests
  within a deployment. The lost reuse costs one download of each viewed
  frame file after a deploy, and many hosts did not give that reuse anyway.
- **Action:** ask the user, because Cal asked for this choice.

## Design

This design follows the recommended options: 1 A, 2 B, 3 C, 4 B, 5 A, 6 A,
and 7 A. An answer that differs changes this section and the milestones
before any implementation.

### The deployment folder

- `build` writes these files under `static/{folder}/`, at the same relative
  paths as below the origin root:
  - each current page, with its frame probe parts, and each generated
    stylesheet and asset, under `static/mokly-generated/`,
  - each copied public file at `static/{closure path}`,
  - the two viewer fonts at `mokly-viewer/fonts/Geist-Variable.woff2` and
    `mokly-viewer/fonts/GeistMono-Variable.woff2`, with the bytes of the
    viewer's own fonts,
  - the frame probe at `mokly-viewer/client/frame-probe.js`, with the bytes
    of the viewer's own probe.
- Each current page names the frame probe by a relative address, under
  decision 5 A. A page in a folder reaches the folder's copy. A page of an
  output without a folder reaches the root path.
- `publish` writes no folder, under decision 4 B. Its output keeps today's
  layout, and its index has no `currentUrl`. So Mokly Cloud keeps today's
  paths, and its pages reach the root probe that Cloud serves itself.
- Nothing else of the output sits under `static/`. The stubs, the index, the
  deployment file, the details, the generation, and the shell bundle keep
  their paths.
- `{folder}` is 64 lowercase hex characters: the SHA-256 of the canonical
  JSON array of the sorted `[folder-relative path, sha256]` pairs of its
  files, as for a generation name.
- The index carries `currentUrl: "static/{folder}/"`, a `PublicPath` that
  ends with `/`, as `comparisonUrl` does. An index without it, from Serve,
  from `publish`, or from an earlier build, keeps today's addresses at the
  origin root.
- The deployment identity keeps its algorithm. The folder's paths and bytes
  take part in it, as every other output file does.
- A host may keep the folders of earlier deployments for old tabs, as it may
  keep earlier generations. The guide says so.

### What the viewer reads

- A reader resolves the artifact path of a current file,
  `currentDocumentPath(route)`, against the current root: the origin root
  joined with `currentUrl` when the index has it, and the origin root
  otherwise.
- The stage frames, the use case frames, the reading frames, and the pinned
  panes that read a current page use that rule.
- The frame adapters accept a current page under `/static/mokly-generated/`
  or under `/static/{64 hex}/static/mokly-generated/`, and derive the same
  route from both.
- After a missing page, the viewer shows the frame failure state and runs
  the deployment check, under decision 3.

### Design calls

These are my calls, made on 2026-12-02 under the decision test. I updated
calls 1, 4, and 9 on 2026-12-05, after the merge of `main` and its options
check. Each follows the recommended options.

1. The folder mirrors the origin root, so that every relative address of a
   page resolves inside it, and no page byte changes except the probe
   address. W-443 compares a before page with its current page without the
   probe parts, so that comparison keeps working. Rejected: a folder under `static/` that stands for
   `static/` only, because a Markdown page's font address climbs one level
   above `static/`. Options C and D of decision 5
   hold the folder at the output root.
2. The folder sits under `static/`. Every file that a frame loads then stays
   under `static/`, so a host can give `static/**` one cache rule, and the
   public paths, the CORS paths, and the Cloud rules keep `static/**`.
   Rejected: `mokly-viewer/deployments/{folder}/`, because it puts consumer
   files into the package namespace.
3. A hash of the folder's own files names it, not the `deploymentId`. A
   deploy that changes only the index, the details, or the generation then
   keeps the folder, so an old tab keeps working across it. The
   `deploymentId` also hashes every path, so a name from it would hash
   itself.
4. Each current page names the probe by a relative address, under decision
   5 A. A page in a folder then reaches the folder's copy, and a page of a
   publication reaches the root path, which Mokly Cloud serves itself. A page
   that opens from disk finds its probe too. The first update of 2026-12-05
   kept the root-absolute address under decision 5 E. The options check of
   that day moved decision 5 back to A under decision 4 B.
5. The index field is `currentUrl`, a `PublicPath` like `comparisonUrl`.
6. The frame adapters accept the two forms by their shape, like the separate
   temporary render form. Rejected: a new `FrameMount` field that names the
   current root, because the URL already carries the folder, and the field
   adds an input to the public adapter interface.
7. The build adds no notice for a root-absolute address in a place that it
   does not read. The build does not parse scripts, SVG files, or other
   copied files, so a notice would cover only some places and suggest that
   the rest are safe. The guide names the break.
8. The internal artifact paths of the core stay relative to a current root.
   Only the static writer adds the folder, so Serve, the graph, and the
   comparison keep their keys.
9. The panes move in Milestone 5, after the build writes the folder, so that
   one milestone ends both W-443 items and their status line. W-443 merged on
   2026-12-02, so the panes of this branch read current pages too.
10. The folder name has 64 hex characters, as a generation name has. The
    folder adds 72 bytes to each path. Milestone 3 checks the longest output
    path against the Windows path limit. Under decision 4 B, no folder path
    reaches the 1024-byte path limit of the Mokly Cloud receiver.

## Milestone 1: Documentation and protocol

Depends on: none. It starts after Cal answers decisions 1 to 7.

The protocol docs state the deployment folder, `currentUrl`, the viewer and
adapter rules, and the rules of decisions 2 to 7. Each page whose behaviour
is not built yet gets a status line that links the milestone below that
builds it.

- [ ] `docs/protocol/mokly-export-delivery.md`: the folder in Routes, the
      Hosting Contract sentence on atomic publication and the fence, the
      caching rule of decision 7, the retention of earlier folders, the
      public fetch paths, and the recovery rule of decision 3. Split the page
      when it passes 250 lines.
- [ ] `docs/protocol/mokly-export.md`, `docs/protocol/mokly-export-public-files.md`,
      and `docs/protocol/mokly-public-closure.md`: the output table, the
      writes under the folder, and the font and probe copies.
- [ ] `docs/protocol/mokly-export-browser.md`: the folder name.
- [ ] `docs/protocol/mokly-artifact-paths.md`: Layout, Shared Functions,
      Frames And Reverse Mapping with the `currentUrl` field, and Reserved
      Prefixes.
- [ ] `docs/protocol/mokly-catalogue.md` and `docs/protocol/mokly-shell-delivery.md`:
      `currentUrl` and the routes.
- [ ] `docs/protocol/mokly-viewer-namespace.md`: the exact paths, the public
      paths, and the version gates of decision 2.
- [ ] `docs/protocol/mokly-frame-adapter.md`, `docs/protocol/mokly-frame-probe.md`,
      `docs/protocol/mokly-navigation.md`, and `docs/protocol/mokly-viewer.md`:
      the two current forms, the relative probe address, link enhancement
      beneath a current root, and the embedded viewer's current root.
- [ ] `docs/protocol/mokly-shell-fences.md` and `docs/protocol/mokly-viewer.md`:
      the deployment read of decision 3.
- [ ] `docs/protocol/mokly-format-versions.md`: the rule of decision 2.
- [ ] `docs/protocol/mokly-export.md`, `docs/protocol/mokly-publication.md`,
      `docs/protocol/mokly-upload.md`, `docs/protocol/mokly-public-closure.md:127-128`,
      and `docs/guides/cli/publish.md`: `publish` writes no folder, under
      decision 4 B.
- [ ] The Mokly Cloud docs about the mockup build: `mockup-tooling.md`,
      `email-authoring.md`, and `site-mockups.md` under
      `docs/protocol/cloud/`, and `docs/mockups/README.md` and
      `apps/mockups/README.md`. Also correct the index version 9 that
      `docs/mockups/README.md:87` gives, and the index number 9 that
      `docs/protocol/cloud/publication-review.md:26-28` gives, because the
      build and the receiver use index 10. The publication docs keep their
      paths under decision 4 B.
- [ ] The guides `docs/guides/cli/export.md`,
      `docs/guides/catalogue/export-and-host.md`, and
      `docs/guides/start/upgrade.md`: the folder, earlier folders for open
      tabs, cache headers for successful answers only, the root-absolute
      break, and the upgrade rule of decision 2.
- [ ] The READMEs of `crates/mokly-static`, `packages/viewer/src/shell`,
      `packages/frame`, and `packages/model`.
- [ ] Run `npm run format:check` and `npm test -- tests/markdown_links.test.ts`.

## Milestone 2: The viewer reads the current root

Depends on: 1.

The index model carries the optional `currentUrl`. The viewer, the frame
package, and each repository tool that reads a build by path resolve current
files against it. No build writes it yet, so every delivery keeps today's
addresses at the end of this milestone.

- [ ] Add the optional `currentUrl` to the Rust index model in
      `crates/mokly-model`, with the `PublicPath` check
      `static/{64 lowercase hex}/`. Regenerate the TypeScript types under
      `packages/model/src/generated/catalogue/`, as the `shared-types` skill
      says.
- [ ] Add one helper in `packages/model` that resolves a current artifact
      path against the current root of an index. Export it through
      `@mokly/viewer/data` beside `currentDocumentPath`.
- [ ] Resolve the stage frames, the use case frames, the reading frames, and
      the frame registry base against the current root, in
      `packages/viewer/src/shell/stage_sources.ts`, `stage_frame.tsx`,
      `document_stage_frame.tsx`, `frame_source_hook.ts`,
      `frame_mount_hook.ts`, and `frame_registry.tsx`.
- [ ] Accept `/static/{64 hex}/static/mokly-generated/{route}` in
      `currentDocumentRoute` and `frameUrl`, mount it with both adapters, and
      keep `providerNormalizedHtmlPath` working for it.
- [ ] Move the tools that read a build by path to the helper:
      `apps/site/src/docs/sample-render.ts`,
      `apps/mockups/scripts/determinism.mjs`,
      `docs/mockups/src/_tests_/catalogue-paths.ts`,
      `tests/helpers/react_publication.ts`, and the other helpers that join
      `static/` to an output directory.
- [ ] Unit tests for the reader, the helper, the frame addresses with and
      without `currentUrl`, and the accepted adapter forms, as the `testing`
      skill says.
- [ ] Run the targeted tests and `cargo xtask check --suite repository`.

## Milestone 3: The build writes the deployment folder

Depends on: 2.

`build` writes every file that a frame loads under `static/{folder}/` and
names the folder in the index. Serve does not change.

- [ ] Write the current pages, the generated stylesheets and assets, and the
      closure copies into a pending folder. Add the two fonts and the frame
      probe. Hash the folder like a generation, rename it to
      `static/{folder}/`, and write `currentUrl` into the index. The writer
      is in `crates/mokly-static/src/assembly.rs`, `assembly_views.rs`, and
      `stage_writer.rs`. Read the `rust` skill first.
- [ ] Give each current page a relative frame probe address in
      `crates/mokly-static/src/frame_probe.rs`, and update its snapshot.
- [ ] Give `publish` the layout without the folder, under decision 4 B: no
      folder and no `currentUrl`. Build the export of the contract fixtures
      in that layout, in `xtask/scripts/mokly-fixture-artifacts.mjs:135`.
- [ ] Keep the identity, the marker, and the collision checks over the final
      paths, in `identity.rs` and `ownership.rs`.
- [ ] Check the longest output path against the Windows path limit of the
      platform code, with a long entry path.
- [ ] Move the tests that read a static output by path: the Node tests under
      `tests/`, the browser specs and helpers under `tests/browser/`, and the
      Rust tests of `mokly-static`, `mokly-cli`, and `mokly-publish`.
- [ ] Regenerate the Mokly Cloud contract fixtures with
      `cargo xtask mokly-fixtures`, and keep their size limits.
- [ ] Move `scripts/cloud/_tests_/publication_smoke_fixture_tests.py:36`,
      which reads the output of `mokly build`, to the folder.
- [ ] Add a browser spec: a tab of deployment 1 stays open while deployment
      2 replaces the files and keeps the folder of deployment 1. A return to
      an entry that the tab opened before then shows the page of deployment
      1, and an image that a hover rule starts loads from the folder of
      deployment 1. Run it 10 times. The reproduction of 2026-12-08 in
      `.context/static-deployments-at-fixed-addresses/repro/` gives the
      steps.
- [ ] Run the mockup check of `AGENTS.md` and the targeted tests.

## Milestone 4: An old tab recovers from a deleted folder

Depends on: 3.

A missing page shows the frame failure state and runs the deployment check,
under decision 3.

- [ ] Detect a missing page: a pane document with an error status, a
      same-origin frame of a static build whose page lacks the frame probe
      template, and a mount on another origin that fails, also when a
      `404.html` stub starts a nested shell in the frame.
- [ ] Run the deployment check at once on such a failure, in the standalone
      shell and in an embedded viewer that fetched its index from a URL. On
      another `deploymentId`, reload or emit `onError`. On the same one, show
      the frame failure state.
- [ ] Add unit tests for the detection.
- [ ] Add a browser spec: deployment 2 replaces deployment 1 and deletes its
      folder. The next return of the old tab to an entry that it opened
      before reloads it into deployment 2. Run it 10 times.

## Milestone 5: Comparison panes after W-443

Depends on: 3. W-443 merged into `main` on 2026-12-02, and this branch merged
`main` on 2026-12-05.

The pinned panes that read a current page read it under the current root.
This milestone ends both follow-up items of W-443 and its status line.

- [x] Merge `main` into this branch with the `git-merge` skill.
- [ ] Resolve the pinned pane addresses that read a current page against the
      current root: the after pane, and the before pane of a view with
      `sameDocument: true`, in `packages/viewer/src/shell/comparison_selection.ts`.
      Keep their presentation addresses.
- [ ] Update `docs/protocol/mokly-comparison-panes.md` and the Static
      Comparisons section of `docs/protocol/mokly-export-delivery.md`.
- [ ] Extend `tests/browser/comparison_deployment_fixture.ts` and add a
      browser spec: deployment 2 replaces deployment 1 between the
      comparison's deployment check and the pane fetch, and keeps the old
      folder. Both panes show deployment 1. Run it 10 times.
- [ ] Delete `plans/follow-ups/static-pane-deployment-mix.md` and
      `plans/follow-ups/static-stage-frame-deployment-mix.md`. Remove the
      status line of `docs/protocol/mokly-export-delivery.md` that links
      them. Update the items that link them: `viewer-credential-rule.md`,
      `unread-comparison-snapshots.md`, `probe-clip-reads-every-ancestor.md`,
      and `canvas-frame-note-single-prop.md`.

## Milestone 6: Verification, commit, review, and pull request

Depends on: every other milestone.

- [ ] Smoke test in a browser: build the example catalogue twice with a
      visible change, serve the first output with a static server, and open
      a tab. Replace the files with the second output, once with the old
      folder kept and once with it deleted. Check the stage frames, a
      comparison, and a hover image. Save the screenshots under
      `.context/static-deployments-at-fixed-addresses/`.
- [ ] Run the targeted tests and the complete gate `cargo xtask check`.
- [ ] Commit with Conventional Commits and push the branch.
- [ ] Review the complete local diff against `origin/main` with the
      `implementation-review` skill after the push. Report the findings,
      then apply the fix rule: fix the `fix now` findings, record follow-up
      items under `plans/follow-ups/` for the rest, re-review once, and
      report.
- [ ] Delete this plan when the `plans` skill says, under "Deleting the
      plan".
- [ ] Open the pull request. Its description gives the decisions and the
      design calls of this plan with their dates, a permalink to this plan,
      and the follow-up items that the change adds.

## Post-merge follow-up (non-blocking)

- [ ] After the repository preview deploys the example catalogue with the
      folder, open a preview page, deploy again, and check that the open tab
      keeps its pages or reloads into the new deployment.
