# Check Mokly Cloud's detail source for removed entries

- **Severity:** Medium. **Effort:** Small. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Post-merge task.
- **Added:** 2026-11-02, from the branch `calummoore/mokly-viewer-responsibilities`: the unchecked post-merge task of the plan for the viewer's leftover layers.
- **Location:** The host code is `detailUrl` in `packages/app/src/viewer/catalogue-source.web.ts:52-68`, with its test `packages/app/src/_tests_/viewer/catalogue-source.test.ts:153-175` and the browser spec `packages/app/src/_tests_/viewer/retained.spec.ts:52-73`.
- **Reason:** Mokly Cloud runs the workspace viewer, which holds this change since release 0.19.0, but no live check of a removed screen's preview in Mokly Cloud is recorded.

- **Terms:**
  - **Removed detail:** the entry detail of a removed entry, at `entries/{path}.json` in the comparison generation that the index's `comparisonUrl` names. It carries the `snapshotId` of its record. With entry detail version 5 it is a historical file: a family of one, whose head holds its `snapshotId` and no `revision`.
  - **`detail` source:** the prop of the `MoklyViewer` component through which a React host supplies entry details, in `docs/protocol/mokly-viewer.md:59-73`.
- **Background:**
  - On 2026-11-01 the user chose that a removed screen's preview takes its views from the removed detail that the route loads and fences. The preview no longer reads that detail itself.
  - `docs/protocol/mokly-removed-previews.md` states the rule. An embedded viewer takes that detail from its host's `detail` source, which the viewer calls with the entry path and the removed record's `snapshotId`.
  - Before the change, the preview fetched the removed detail from the generation itself, so a host that never answered for a `snapshotId` still showed previews.
  - PR #281 made the change. Release 0.19.0 is the first release that holds it.
  - The app embeds the workspace `@mokly/viewer` of this repository, which holds PR #281.
  - Facts about Mokly Cloud, checked on 2026-11-18 at its `main` commit `767be7b2`. The paths are those of this repository.
    - `detailUrl` in `packages/app/src/viewer/catalogue-source.web.ts:52-68` reads a removed detail under the comparison generation that the index's `comparisonUrl` names.
    - The test "current and removed details are read from their own paths", in `packages/app/src/_tests_/viewer/catalogue-source.test.ts:153-175`, reads a current detail and a removed detail, each from its own path.
    - No live check of a removed screen's preview in Mokly Cloud is recorded.
  - The browser spec "a removed entry opens its advertised snapshot in Changes", in `packages/app/src/_tests_/viewer/retained.spec.ts:52-73`, runs the app against a local API. It opens a removed screen in Changes and expects the screen's heading in the preview frame. It is not a live check in a deployed Mokly Cloud.
- **Task:** In the Mokly Cloud viewer host, open a public published catalogue with a removed screen, and confirm that the `detail` source answers the removed record's path and `snapshotId` with the removed detail. Fix the host when it does not.
- **Impact if no action:** A removed screen's preview in Mokly Cloud can show the unavailable state, while the standalone shell shows it.
- **Needs:** A public catalogue with a removed screen, published to Mokly Cloud. Mokly Cloud runs the workspace `@mokly/viewer`, 0.23.0 in `packages/app/package.json` at commit `c3e1026b3`, which contains this change.
- **Done when:** A removed screen's preview renders in a public Mokly Cloud catalogue, and the host's `detail` source answers removed records.
- **Related:**
  - [viewer-data-hides-detail-paths.md](./viewer-data-hides-detail-paths.md): the same code. Its option B moves `detailUrl` to the path functions of `@mokly/viewer/data`.
  - [private-catalogues-lose-changes-and-blocked-cookie-access.md](./private-catalogues-lose-changes-and-blocked-cookie-access.md): the same previews. A private catalogue loses the previous versions of removed entries, so this check needs a public catalogue.
  - [receiver-read-model-validation.md](./receiver-read-model-validation.md): the same viewer upgrade. It checks the uploads that this host then reads.
