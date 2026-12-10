# Smoke-test element selection with the released CLI

- **Severity:** Low. **Effort:** Small. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Post-merge task.
- **Added:** 2026-12-09, from the branch `calummoore/json-data-views-mm0d`: the open post-merge task of its plan [`plans/element-inspection.md`](https://github.com/mokly-ai/mokly/blob/16a65a2f05c3aad26079bd3b34c82ca0e50ae911/plans/element-inspection.md), which the pull request of that branch deletes.
- **Location:** None.
- **Reason:** The smoke test needs the first npm release of `@mokly/mokly` that writes element maps, which ships only after the element inspection branch merges.

- **Terms:**
  - **Element selection:** the Inspect rules by which a reader selects a plain element of a frame, such as a heading or a button, and not only a component instance. `docs/protocol/mokly-viewer-element-selection.md` states them.
  - **Element map:** the JSON file of one current screen or component view that the CLI writes at `mokly-viewer/elements/{documentKey}.json`. It gives each element its number and its details. `docs/protocol/mokly-element-map.md` states the format, and `docs/protocol/mokly-element-map-routes.md` the path.
  - **Preview environment:** the deployment of the app, the API, and the catalogue server for one open pull request with the `preview` label, which `docs/ops/preview.md` describes. Its seed creates the private sample project **Mokly Cloud** for the repository `mokly-ai/mokly` and the config path `mokly.config.json` (`docs/protocol/cloud/preview-seed.md`).
- **Background:**
  - The element inspection branch, `calummoore/json-data-views-mm0d`, adds element maps to the build, frame wire version 6 with the element messages, element selection, the Browse and Inspect tabs of the viewer with the Layers tree at the top of Inspect, and the element features of a host. Mokly Cloud's app hosts the workspace `@mokly/viewer`, and its catalogue server serves the frame probe of its own deploy to every stored publication (`docs/protocol/cloud/catalogue-hosting.md`, section "Frame Probe"). So each deploy of `main` carries the viewer side and the version 6 probe.
  - A publication gets element maps only from a CLI that writes them. A publication of a CLI from before the first release with element maps has no maps, so Mokly Cloud shows no element details for it. `docs/ops/mokly-release-cutover.md`, section "Frame Upgrade", gives the recovery: publish a new commit, because a commit that already has a ready publication returns the old one.
  - The catalogue server serves `/mokly-viewer/elements/**` as exact indexed element maps (`docs/protocol/cloud/catalogue-hosting.md`). For a private project, the app reads the maps through the host transport of the package, with the catalogue cookie (`docs/protocol/cloud/viewer-host.md`).
  - In Inspect, the first click on a frame selects the innermost component under the pointer. A click inside the selected component, or inside the holding component of the selected element, selects the element under the pointer. A click outside every component selects its element at once. While Highlight components is on, a click selects components only. The hover outline shows what the next click selects (`docs/protocol/mokly-viewer-element-selection.md`).
  - The branch tested element selection in the local cloud stack of `npm run dev:cloud` and in the browser specs. No test ran a catalogue of a released CLI in a deployed environment.
- **Task:**
  1. After the next release of `@mokly/mokly`, check that it ships frame wire version 6: `git show v{version}:packages/frame/src/probe/schema.ts` gives `WIRE_VERSION = 6`. Do not rely on the CHANGELOG alone, because release notes have missed a wire break before.
  2. Open a pull request of `mokly-ai/mokly` with the `preview` label, and wait for **Preview required**, as `docs/ops/preview.md` says. Sign in as `preview@mokly.ai`, and create a publishing token of the sample project in the **Tokens** pane of its project settings, `/{workspace}/{project}/settings/tokens` (`docs/protocol/cloud/settings-dialog.md`). Revoke it after the test.
  3. Push a new commit to the pull request's branch, so that the commit has no ready publication. From a checkout of that commit, publish with the released CLI: set `MOKLY_ENDPOINT` to `https://pr-N.preview.api.mokly.ai/v1/projects/{projectId}/publications`, where `pr-N` names the pull request (`docs/protocol/cloud/pr-preview-environments.md`, section "Hosts And TLS"), and `MOKLY_TOKEN` to the token, and run `npx @mokly/mokly@{version} publish`.
  4. Open the new publication in the Mokly Cloud viewer of the preview, with Highlight components off, and check each point:
     - The upload holds an element map for each current screen and component view under `mokly-viewer/elements/`, and the browser reads each map with status 200 and `application/json`.
     - In Inspect, a first click on a heading inside a component selects that component, and a second click on the heading selects the heading. The canvas draws the element's selection and its name tag, and the Selection section names the element and its holding component.
     - The Layers tree lists the page's components and elements and marks the selected row. It shows no `Loading element details…`, no `Element details aren’t available for this frame.`, and no `Component inspection is unavailable for this view.`
     - A hover over a frame in Inspect draws the outline of what the next click selects.
     - In the Browse tab, the page takes input, and a link of the page follows.
     - The browser console shows no frame error, such as a version or a `timeout` error of the frame adapter.
  5. Record the release, the publication address, and the result of each point in a comment on the pull request of step 2, and close that pull request.
- **Impact if no action:** A defect that only a released CLI and a deployed cloud show, such as a missing map route, a wrong content type, or a cookie that the transport does not send, reaches readers before anyone sees it.
- **Needs:** The first release of `@mokly/mokly` with frame wire version 6 and element maps, a deploy of Mokly Cloud from `main` after the merge of the element inspection branch, a pull request with a preview environment, the password of the shared preview account `preview@mokly.ai`, and a project token of its sample project.
- **Related:**
  - `plans/follow-ups/preview-sample-project-needs-log-access.md`: the same sample project. One of its options makes the sample project public, which removes the private reads through the host transport that step 4 checks.
  - `plans/follow-ups/frame-wire-release-rule-conflicts-with-presence-order.md`: the merge order of the live presence branch decides which release first ships frame wire version 6, which step 1 checks.
  - `plans/follow-ups/breaking-changes-recorded-only-at-branch-end.md`: release notes can miss a wire break, so step 1 reads the code of the tag.
  - `plans/follow-ups/private-comparison-fonts-load-without-cookie.md`: the other limit of private reads in the same preview. Its fonts load without the catalogue cookie, so a private comparison shows fallback fonts there.
- **Done when:** A publication of the released CLI shows each point of step 4 in the Mokly Cloud viewer of a preview environment, and the result is recorded on its pull request.
