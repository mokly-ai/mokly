# Check Cloud comparisons after the copy change

- **Severity:** Medium. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Post-merge task.
- **Added:** 2026-12-02, from the plan of the branch
  `calummoore/comparison-copies-by-reference-nvrk`: an unchecked post-merge
  task of the plan that the branch deleted.
- **Location:** None.
- **Reason:** The check needs Mokly Cloud deployed with the merged viewer and
  a publication that the merged CLI built.

- **Terms:**
  - **Comparison generation:** the folder
    `mokly-viewer/diffs/generations/{generation}/` that the index's
    `comparisonUrl` names. A build with Changes writes files into it only
    when the build has a comparable or removed entry.
  - **Pinned comparison:** a comparison that reads the comparison generation,
    as a static build, Mokly Cloud, and an embedded viewer do.
  - **Current document:** the rendered page of a view under
    `static/mokly-generated/{viewRoute}`, beside the comparison generation.
  - **Marked view:** a view whose entry detail carries `sameDocument: true`,
    because its before bytes equal its current page, under
    `docs/protocol/mokly-comparison-panes.md:42-50`.
  - **main-preview:** the Mokly Cloud environment that each push to `main`
    deploys.
- **Background:**
  - Since the branch merged, a build with Changes writes no "after" copy in
    its comparison generation. It writes no "before" copy of a view whose
    before bytes equal its current page, and it marks that view.
  - In a pinned comparison, the "after" pane fetches the current document
    from the origin root of the publication. The "before" pane of a view that
    is not marked fetches `snapshots/before/mokly-generated/{viewRoute}` from
    the comparison generation.
  - The "before" pane of a marked view fetches the current document too, once
    for both panes. It presents that document against the before snapshot
    address, so its stylesheets load from `snapshots/before/` of the
    comparison generation. `docs/protocol/mokly-comparison-panes.md`
    (Presentation) states these rules.
  - The previous version of a removed screen reads the removed entry detail
    and the before snapshots from the comparison generation, under
    `docs/protocol/mokly-removed-previews.md:81-93` and `:169-175`.
  - A stylesheet change alone keeps the markup of each view, so the build
    marks each view that the change reaches.
    `tests/static_changes_same_document.test.ts:72-81` shows this. A
    stylesheet address names the repository path of the stylesheet, not its
    bytes, under `docs/protocol/mokly-imported-styles.md:33-41`
    ([Routes And Ownership](../../docs/protocol/mokly-imported-styles.md#routes-and-ownership):
    "The routes are relative to the `static/mokly-generated/` ..."). So the
    setup
    below also changes the markup of one screen.
  - A stylesheet change counts only on the views whose elements the changed
    rule matches, under `docs/guides/catalogue/changes.md:25-33`.
  - The app does not show the marker. To find a marked view, read
    `sameDocument` on the view in the current family file at
    `mokly-viewer/entries/{family path}.json` on the publication host.
  - A link to a missing entry fails the build, under
    `docs/guides/authoring/links.md:38`. Each example screen has links to it,
    so the setup adds a screen in a base commit and deletes it in the head
    commit.
  - The Mokly Cloud app hosts the workspace `@mokly/viewer`. Each push to
    `main` deploys main-preview. Production deploys only when the repository
    variable `MKC_PRODUCTION_ENABLED` is exactly `true`, under
    `docs/protocol/cloud/deployment-smoke-checks.md:41-44`, the paragraph
    "Every configured stable release deploys" of
    [Stable Promotion](../../docs/protocol/cloud/deployment-smoke-checks.md#stable-promotion).
  - On main-preview, the app is `https://br-main.preview.D` and the API is
    `https://br-main.preview.api.D`. `D` is the app and API domain, under
    `docs/ops/environment.md:13-15` and `:49-53`.
  - The catalogue server serves each publication at
    `p-{publication UUID}.{catalogue domain}`, under
    `docs/protocol/cloud/catalogue-hosting.md:18`. The app has another
    origin, so each pane fetch needs a CORS answer. The CORS layer wraps each
    catalogue route, at `crates/mkc-catalogue-server/src/router.rs:50-51`.
    `docs/protocol/cloud/catalogue-delivery.md:28-29` allows CORS with
    credentials only for the exact app origin and the admitted desktop
    origin.
  - This check uses a public project to verify the comparison layout after
    deployment. On a private project the app's host transport sends the
    catalogue cookie with comparison and removed-preview reads.
    `docs/protocol/cloud/catalogue-hosting.md` (Private Access) gives the rule.
  - On the free plan, a new project is public. On the Team plan, a new
    project is private by default, under
    `docs/protocol/cloud/billing-plan-gates.md:21`.
  - The upload must name the repository and the exact config path of the
    project, under `docs/protocol/cloud/publication-ingest.md:19-21`. Both
    are read-only after creation, under
    `docs/protocol/cloud/product-accounts-and-roles.md:155`. A workspace
    holds one project for each repository and config path, under
    `docs/protocol/cloud/platform-model.md:205-207`.
  - Mokly 0.25.0 shipped the comparison layout. Releases 0.25.0, 0.25.1,
    and 0.26.0 write index 10. Main-preview with the index 11 receiver
    refuses all three. Use the
    workspace CLI for this proof until an index 11 release ships. The
    Publish Proof section of `docs/ops/deploy.md` installs
    `@mokly/mokly@latest`, at line 764, the command "npm install --prefix" of
    [Publish Proof](../../docs/ops/deploy.md#publish-proof).
  - The automatic tests run the viewer against local hosts, not against the
    deployed cloud.
- **Task:**
  1. Wait until the Deploy workflow passes for the merge commit, or for a
     later commit of `main`. Then use main-preview.
  2. In a clone of `mokly-ai/mokly`, create the base commit:
     - Run `git fetch origin` and `git switch -c cloud-check-base origin/main`.
     - Add `examples/basic/specs/example/screens/removed-check.screen.html`
       with this content:

       ```text
       ---
       title: Removed check
       description: A screen that the head commit deletes.
       ---
       <main><h1>Removed check</h1></main>
       ```

     - Commit the file.
  3. Create the head commit on top of the base commit:
     - Run `git switch -c cloud-check`.
     - Delete `removed-check.screen.html`. No entry links to it, so the
       deletion breaks no link. The build then lists the removed screen
       `example/screens/removed-check`.
     - In `examples/basic/specs/catalogue.tsx`, change the heading text
       `Welcome to Mokly` at line 39. The changed view
       `example/screens/welcome` then keeps its before copy.
     - In `examples/basic/workspace.css`, change `font-size: 26px` of the
       `.app-head h1` rule to `40px`. The rule changes how the screens
       `example/team/members` and `example/team/invite` look, but not their
       markup. So they change, and the build marks their views.
     - Commit the changes. Publish needs a committed HEAD and a clean
       checkout, under `docs/guides/cli/publish.md:60-63`.
     - Keep both branches local.
  4. In the main-preview app, get a public project and a token:
     - Create a project with the repository `mokly-ai/mokly` and the config
       path `examples/basic/mokly.config.json`. When the workspace already
       has this project, use it.
     - On the Team plan, set the visibility of the project to public in the
       project pane of the settings dialog.
     - Create a publishing token in the tokens pane.
  5. Build and publish from the head commit:
     - Run `npm ci` and `npm run build`.
     - Set `MOKLY_ENDPOINT` to
       `https://br-main.preview.api.D/v1/projects/{projectId}/publications`.
       Set `MOKLY_TOKEN` to the token.
     - Run
       `npx mokly publish --strict --config examples/basic/mokly.config.json --base cloud-check-base`.
       Publish prints the viewer URL on its own line.
     - Do not use the publish command of `docs/ops/deploy.md` (Publish
       Proof). Its `@mokly/mokly@latest` writes "after" copies until an npm
       release holds the merge.
  6. Open the viewer URL in a desktop browser with the developer tools open.
     In the network panel, check the entry details:
     - Each view in `mokly-viewer/entries/example/team/members.json` carries
       `"sameDocument": true`.
     - No view in `mokly-viewer/entries/example/screens/welcome.json` carries
       the marker.
  7. Open `example/screens/welcome`, then `example/team/members`. For each,
     open the Changes tab of the right panel. Choose Side by side, then
     Overlay. The keys 2 and 3 choose them, under
     `docs/guides/catalogue/changes.md:137-139`.
  8. In the network panel and the console, check each comparison:
     - Both panes load. No pane request fails, and the console shows no CORS
       error.
     - For the Desktop frame, the before pane of `example/screens/welcome`
       reads
       `snapshots/before/mokly-generated/example/screens/welcome/index.desktop.html`
       from the comparison generation. Its after pane reads
       `static/mokly-generated/example/screens/welcome/index.desktop.html`
       from the publication host.
     - The panes of `example/team/members` read its current document. No
       request reads a before snapshot of that screen.
     - The before pane of `example/team/members` loads
       `snapshots/before/mokly-generated/styles/examples/basic/workspace.css`
       from the comparison generation, and it shows the 26-pixel heading.
     - The after pane of `example/team/members` loads
       `static/mokly-generated/styles/examples/basic/workspace.css`, and it
       shows the 40-pixel heading.
  9. Choose the Changes filter above the tree, and open
     `example/screens/removed-check`. Check that its previous version loads
     with the label "Showing previous version", not "Previous version
     unavailable".
- **Impact if no action:** A failure that only the deployed cloud shows, such
  as a missing CORS header on a current document, stays hidden until a user
  opens a comparison.
- **Needs:** main-preview deployed with the merge. An account on main-preview
  that can use a public project for `mokly-ai/mokly` and
  `examples/basic/mokly.config.json`, with a publishing token. A clone of
  `mokly-ai/mokly` that can run `npm run build`. A desktop browser with
  developer tools.
- **Done when:** On main-preview, both panes load in Side by side and in
  Overlay for the changed view `example/screens/welcome` and for the marked
  view `example/team/members`, and no pane request fails. The before pane of
  `example/team/members` loads the before stylesheet from the comparison
  generation and shows the 26-pixel heading. The previous version of the
  removed screen `example/screens/removed-check` loads.
- **Related:**
  - [cloud-removed-detail-source.md](./cloud-removed-detail-source.md): a
    post-merge task that opens the previous version of a removed screen in
    deployed Mokly Cloud and checks the `detail` source of the app. The
    publication of this task has the removed screen
    `example/screens/removed-check`, so one publication serves both tasks.
    Neither item waits for the other.
  - [private-catalogues-lose-changes-and-blocked-cookie-access.md](./private-catalogues-lose-changes-and-blocked-cookie-access.md):
    that item covers browsers that block a private catalogue's cookie.
    This task exercises the comparison layout on a public catalogue.
    Neither item waits for the other.
  - [stable-publish-proof-incomplete.md](./stable-publish-proof-incomplete.md):
    a weak link. It publishes to main-preview through the Publish Proof of
    `docs/ops/deploy.md`, whose `@mokly/mokly@latest` command this task must
    not use. Neither item waits for the other.
  - [publish-proof-needs-compatible-release.md](./publish-proof-needs-compatible-release.md):
    a weak link, the same window. That item states when the Publish Proof
    can pass: only after an npm release writes the deployed formats. This
    task avoids that proof for the same reason. Neither item waits for the
    other.
  - [desktop-release-before-layout-release.md](./desktop-release-before-layout-release.md):
    a weak link with the same cause, the new layout. The pull-request package
    of the desktop app targets main-preview, under
    `docs/protocol/cloud/desktop-distribution.md:14-16`. So the macOS hand
    smoke test of the desktop release can open the publication of this task
    before the npm release. Neither item waits for the other.
  - [unread-comparison-snapshots.md](./unread-comparison-snapshots.md): its
    option C changes which before snapshots and before resources a
    generation holds. The before panes and removed previews that this task
    loads check that change on Mokly Cloud. Neither item waits for the other.
  - [snapshot-resource-copies.md](./snapshot-resource-copies.md): it
    measures the before stylesheets and assets that equal their current
    files. The before pane of a marked view in this task loads those copies
    from `snapshots/before/`. Neither item waits for the other.
  - The deleted item `private-comparison-after-read-unchecked.md`
    checked the same pinned after read for a private project in the browser
    suite of the app. The element inspection change, #808, closed it: the app's host transport reads each pane document of a private comparison with the catalogue cookie, and `packages/app/src/_tests_/viewer/access.spec.ts:64-87` records each such read under `/mokly-viewer/diffs/` and `/static/mokly-generated/`, which the step at `:156-174` checks. This task uses a public project.
  - [follow-up-line-references-drift.md](./follow-up-line-references-drift.md):
    it lists the pointer of this task to
    `docs/protocol/cloud/product-accounts-and-roles.md` as drifted. This task
    now names line 155, so that entry has no work left here.
  - [static-pane-deployment-mix.md](./static-pane-deployment-mix.md): a weak
    link with the same cause. Since the comparison-copies-by-reference
    branch, the pinned after pane and the before pane of a marked view read
    the current document from the origin root. That item handles a static
    host that replaces its files between those reads. This task checks the
    same reads on Mokly Cloud. Neither item waits for the other.
