# Private comparison step skips the after read

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-03, from the branch
  `calummoore/smaller-json-milestone-9-no-comparison-ib0a`. A design call of
  its plan, "Smaller Catalogue JSON", moved this check to a follow-up item on
  that day.
- **Location:** `packages/app/src/_tests_/viewer/access.spec.ts:198-233`
  (the step "a private comparison read sends no credentials and covers the
  stage"), with its wait at `:199-205` and its checks at `:221-229`.
  `tests/client_snapshot_presentations.test.ts:73-108`.
- **Reason:** The gap comes from the after read that #667 added on
  2026-12-02, and the branch that found it changes neither that read nor
  this spec.

- **Source:** Implementation.
- **Category:** Test.
- **Terms:**
  - **Catalogue origin:** the separate origin of Mokly Cloud that serves one
    published catalogue. The spec calls it the publication host.
  - **Catalogue cookie:** the cookie `__Host-mkc_catalogue` on the catalogue
    origin, which the app sets through `POST /_access` for a private
    publication.
  - **Pinned comparison:** a comparison in a static build, in Mokly Cloud, or
    in an embedded viewer. Its before pane reads the comparison generation
    under `mokly-viewer/diffs/generations/`, or the current document when
    the view carries `sameDocument: true`.
  - **After read:** the request of the after pane of a pinned comparison for
    the current document under `static/mokly-generated/`.
- **Background:**
  - The browser test "a refused private catalogue leaves a retry, its own
    tab, or a covered comparison", at
    `packages/app/src/_tests_/viewer/access.spec.ts:161-234`, publishes the
    contract fixture `crates/mkc-mokly-contract/fixtures/dogfood.tar.gz` to a
    private project. Its last step, at lines 198-233, opens
    `?view=changes&catalogueScreen=start`. It opens the Changes tab and picks
    **Side by side**.
  - The step waits for the first response on the catalogue origin whose path
    starts with `/mokly-viewer/diffs/`, at lines 199-205. It checks that this
    response is 401. It checks that the request carries neither the
    catalogue cookie nor `mkc_session`, at lines 221-229. It reads the cookie
    names with `allHeaders()`, because `headers()` leaves out the Cookie
    header. Then it checks that the card "Open the catalogue in its own tab"
    covers the stage, at lines 230-232.
  - `docs/protocol/cloud/catalogue-hosting.md:202-205` gives the requirement.
    The app sends the catalogue cookie on its own index and detail reads, and
    the browser sends it on current screen frames. The comparison and
    removed-preview reads of the embedded viewer send no credentials, so they
    return 401 for a private catalogue.
  - Since #667 of 2026-12-02, the after pane of a pinned comparison reads the
    current document under `static/mokly-generated/`, not an after snapshot
    under the generation. `docs/protocol/mokly-comparison-panes.md:89-97`
    gives the two pane roots. `docs/protocol/mokly-comparison-panes.md:30-34`
    gives the credential rule: `credentials: "omit"` in pinned delivery.
  - The viewer loads the pane documents of a row with one `Promise.all`, in
    `packages/viewer/src/shell/comparison_documents.ts:129-133`. It does not
    abort the other reads when one fails. So the refused before read alone
    fails the comparison. The card shows also when the after read carries
    the catalogue cookie and succeeds.
  - The current stage frames of the same page load documents under
    `static/mokly-generated/` as frame navigations, with the catalogue
    cookie. Playwright gives such a request the resource type `document`, and
    a read of the viewer the type `fetch`. So a check of the after read must
    select requests of the type `fetch`.
  - `tests/client_snapshot_presentations.test.ts:73-108` checks that the
    pinned loader reads the before document and the current document with
    `credentials: "omit"`. It uses a fake `fetch`, so it does not show what a
    browser sends to the real catalogue server.
  - In the fixture, the `start` row compares. Its generation holds
    `snapshots/before/mokly-generated/start/index.desktop.html` and
    `index.mobile.html`. Since 2026-12-03 a build writes no generation file
    only when no row compares and no entry is removed, so the step still
    meets a read under the generation.
  - Run the spec from the repository root. First run `npm run build`,
    because the app imports `@mokly/viewer` from its build. Then run
    `npm run build:web --workspace @mokly-cloud/app` and
    `npm run test:browser --workspace @mokly-cloud/app -- src/_tests_/viewer/access.spec.ts -g "a refused private catalogue"`.
  - The browser suite needs Postgres and the `psql` command. It reads the
    database from `MKC_TEST_DATABASE_URL`, with the default
    `postgres://postgres:postgres@localhost/mkc_test`, in
    `packages/app/src/_tests_/database.ts:5-7`. When `psql` cannot reach that
    database, `packages/app/src/_tests_/global-setup.ts:28-33` skips the
    suite and prints `SKIP app browser tests:` with the reason. The run then
    ends with no failure, so look for that line in the output.
- **Problem:** The step checks only the first read under
  `/mokly-viewer/diffs/`. It does not check that the after read under
  `/static/mokly-generated/` sends no credentials and gets 401. A change that
  sends the catalogue cookie with the after read passes the step.
- **Impact if no action:** A change that makes the after read of a private
  comparison carry the catalogue cookie passes the browser tests. Only the
  unit test of the loader, with its fake `fetch`, catches a change of the
  `credentials` value.
- **Root question:** How does the browser test prove that each read of a
  private comparison sends no credentials and gets 401?
- **Options:**
  - **A.** Change nothing, and rely on the unit test of the pinned loader. No
    test then checks the after read of a browser against the real catalogue
    server. Effort: Small.
  - **B.** Before the click on **Side by side**, start a second wait for the
    first response on
    the catalogue origin whose path starts with `/static/mokly-generated/`
    and whose request has the resource type `fetch`. Check its status and
    its cookie names as the step checks the generation read. It checks one
    after read of the shown views. Effort: Small.
  - **C.** From the click on **Side by side**, record each request of the
    resource type `fetch` to the catalogue origin whose path starts with
    `/mokly-viewer/diffs/` or `/static/mokly-generated/`. After the card
    shows, wait for the response of each recorded request. Check that each
    one is 401, and that each request carries neither cookie. Check that the
    record holds at least one read under each path. It covers both panes of
    each shown view. Effort: Small.
- **Left out:**
  - A browser spec under `tests/browser` with a test server that refuses
    reads without credentials. It repeats the access rule of the catalogue
    server in a test double, and the app spec already runs the real server.
  - A check of every `fetch` request to the catalogue origin. The app's own
    index and detail reads carry the catalogue cookie on purpose, so that
    check fails.
- **Wider fix:** C. It checks every pane read of the step, so a read that a
  later change adds under either pane root is checked too.
- **Previous examples:**
  [viewer-access-cookie-check-reads-no-cookies.md](./viewer-access-cookie-check-reads-no-cookies.md)
  records another check in the same spec that misses the requests that it
  means to cover.
- **Related:**
  - [viewer-access-cookie-check-reads-no-cookies.md](./viewer-access-cookie-check-reads-no-cookies.md):
    the same spec file. Its option B adds one helper that reads the cookie
    names of a request for both checks of the file. The checks that C here
    adds use that helper when it exists. Neither item waits for the other.
  - [private-catalogues-lose-changes-and-blocked-cookie-access.md](./private-catalogues-lose-changes-and-blocked-cookie-access.md):
    its options B and C give the reads of the embedded viewer a host
    transport, so that a private comparison loads. This step and its new
    checks then change their expectation. Neither item waits for the other.
  - [private-comparison-overlay-blocks-current.md](./private-comparison-overlay-blocks-current.md):
    its options change the card that the last check of this step finds.
    Neither item waits for the other.
  - [blocked-cookie-message-has-no-words.md](./blocked-cookie-message-has-no-words.md):
    its options reword the same card, whose title "Open the catalogue in its
    own tab" the last check of this step finds. Neither item waits for the
    other.
  - [static-pane-deployment-mix.md](./static-pane-deployment-mix.md): the
    same after read of #667, and the same loader at
    `packages/viewer/src/shell/comparison_documents.ts:129-133`. Its chosen
    option C moves the current documents to addresses of their own
    deployment. The path that options B and C here select then changes with
    it. Neither item waits for the other.
  - [cloud-comparison-check-after-deploy.md](./cloud-comparison-check-after-deploy.md):
    it checks the same pinned after read on a deployed catalogue origin. It
    uses a public project, because the reads of a private comparison get
    401, which is the behaviour that this item checks. Neither item waits
    for the other.
- **Recommendation:** C. It checks both panes of each shown view with the
  checks that the step already makes, for a few more lines than B.
- **Action:** fix after merge, apply C, because the gap is in a cloud browser
  spec that the branch that found it does not change.
