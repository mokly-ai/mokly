# Cloud Builds

This is the cloud builds guide for the [App package](./README.md).

`/:workspace/:project/builds/:buildId` shows one build's card in the viewer
stage, as [Viewer builds](../../docs/protocol/cloud/viewer-builds.md) defines.
`src/data/builds.ts` holds the four build operations. `useBuildWatch` follows
the build through `build-follow.ts`. After the first read, the card reads the
build and its log while the build works or its log is incomplete. A card for
a reader with member access subscribes to the [live channel](../../docs/protocol/cloud/live-channel.md#shutdown-and-reconnect).
The card reads on each `build` or `build-log` notice for its build and on
each `resync`. A hidden tab pauses reads. The card reads when the tab becomes
visible and again on the resync from a reopened socket. It polls every three
seconds with the socket down and every 30 seconds with it up. A failed poll
keeps the current card and output.

A build read applies only if it started after the last write answer the card
applied, such as Cancel's, and neither a read nor a write answer moves a
finished build back to queued or running. `build-log.ts` keeps the windows it
has read, replaces an older attempt's output, keeps no more output after the
head than Mokly keeps, and turns chunks into output lines.

A reference with no ready publication chooses its stage in the order
`reference-stage.ts` gives: a closed pull request's card and a fork's card for
every project and plan, then the plan's Team card, then the reference's view
sandbox for a project reader where the deployment runs view sandboxes, then a queued or running build, a
failed build newer than the newest publication, a failed newest publication
and **Nothing to show yet**. While the plan refuses publishing,
`stage-view-decision.ts` gives an open pull request of the project's
repository the Team card a branch gets, under the workspace-role rule.
`view-sandbox.ts` holds the view sandbox's stage, `use-view-sandbox.ts` starts,
reads, resumes and reports it, and `view-sandbox-stage.tsx` draws its cards, as
[View sandboxes](../../docs/protocol/cloud/view-sandboxes.md) defines. `entry.ts` reads an alias's reference row once. When the row has a
`latestPublicationId`, it shows that publication at the alias. Otherwise it gives the same row, or
none, to the stage order above. A pull request alias takes its row from the list
the route already read for the chrome, waiting for that read through
`data/use-settled.ts`, also when that list holds no row for it. A branch alias
reads its row through `readReferenceRow` in `data/publications.ts`, which stops
at the page that holds the row. A pull request alias reads its row the same way
only when the route read no list or that read failed. A project address reads every branch,
chooses one and shows it in the same way, and its entry names that branch. An alias whose build
publishes resolves again. `closedState` and `fromFork` in `resolution.ts`
read a pull request row's state and its fork fact, and the fork card is
`fork-card.tsx`. A palette row of a reference names the short SHA of the newer of its newest
publication and newest build. `ref-rows.ts` chooses where a row leads:
every row opens its reference's own address. History reads `readHistory` in
`data/history.ts`, which pins the row of the commit on the stage when the page
of `listHistory` does not hold it, and `viewer/panels/history-rows.ts` makes
its rows. [Viewer history](../../docs/protocol/cloud/viewer-history.md#the-history-tab)
gives what a row holds and opens. The project
pane's Automatic builds switch writes on its own through `settings/write.ts`,
and the finished project reads the default branch's row to say whether Mokly
is publishing it.

A failed build announces only its title and line. After Cancel, focus moves to
the card's title and a polite status reads the title the card shows. A
refused or failed Cancel keeps the label Cancel, because Try again on a build
card requests a new build: `request-controls.ts` lists every control that
sends a build request with what it reads after a refusal, and the publishing
card and the build card read their labels through it. While its request
runs, each of these controls is busy with its working word, and
`build-copy.ts` names the operation a screen reader hears. Keyboard
focus draws the token focus outline round the title and the output box, which
follows its newest line until the reader scrolls back. `build-ineligible`
refusals choose their sentence by the typed `cause` in `api/form-error.ts`,
keyed by the generated `IneligibleCause`, so a cause that the Rust contract
adds fails to compile until it has a sentence, and no refusal adds a guide.
The build card draws its control through `control-guide.tsx`, so a refused
request keeps its guide beside the control, inside the write-failure fragment
and above Details.

`src/_tests_/viewer/stage-drawings.test.ts` maps every card the empty stage
chooses, for a branch and for a pull request, every build-card body — its
one action, the owner's action as a placeholder or none, and the kind of its
line — and every way each request control of `request-controls.ts` reads
after a refusal or a failure to its drawing. It checks each
drawing against the authored product inventory in
`docs/mockups/src/_tests_/product-inventory.ts`, so it reads no generated
output and runs before the mockups build; the mockups stage proves that the
built catalogue holds the inventory. Its cases live in
`src/_tests_/viewer/stage-cases.ts`, which enumerates the builds the lifecycle
allows, and its checks in `stage-problems.ts`. The closed pull request card
maps a closed and a merged pull request to their own drawings, and the fork
card has its own, and a plan-refused pull request's Team card maps to
`app/viewer/pull-request/plan` and its `reader` variant. Its maps are typed
by `UnpublishedStage`, `BuildAction`, `BuildLine` and `RequestControl`, so a
new card, action or request control fails to compile until it names a
drawing. Every reachable body has a drawing, with no exception list. A
reviewer's queued and running builds, which offer no Cancel, map to the
`queued` and `running` variants of `app/viewer/branch/build/reader`,
and the plan refusal's wait for the workspace read maps to its `plan-loading`
variant. The inventory's modules type their
definitions with `@mokly/mokly`, so `tsconfig.json` maps that package's type
declarations; the test imports no Mokly code at run time.

The ordinary API, which the routed build specs reach, has the recorded GitHub
but no build configuration, so it reports builds unavailable and never creates
one. A double answers the build
operations, the project's build fields and the reference rows' newest builds
for one project, with bodies typed by the generated client:
`apps/app-browser-tests/src/_tests_/build-double.ts` holds what it answers and the helpers that change
it as the worker would, `build-answers.ts` answers each operation from it, and
`build-routes.ts` routes one project's requests to those answers. Every other
read and write reaches the real API, and a project that cannot build is
tested against it unchanged. The fixture closes the project's socket before
it opens, so the card reads changes to the double on its three-second poll.
`holdBuildReads` keeps a build read waiting so it can answer after a write.
`apps/app-browser-tests/src/_tests_/build-refusals.ts` drives a
refused Try again and measures, in the page, where the refusal, the control,
the guide and Details sit in the build card and what
outline a focused title draws, for the desktop specs and the 390px, 320px and
200%-text phone specs. `apps/app-browser-tests/src/_tests_/build-output.ts` reads what the output box
shows and the outline it draws. `apps/app-browser-tests/src/_tests_/build-reader.ts` reads a build as
a reviewer, who may neither request nor cancel one.

`apps/app-browser-tests/src/_tests_/build-states.ts` is the one table of build states the desktop
browser tests read: every build state, card action and request
control's refusal and wait, the answers that open an active build or a published
publication, a commit's failed build in History, and builds in the
command palette. Its records are keyed by `BuildState`, `BuildAction` and
`RequestControl`, so a new state, action or request control fails to compile
until a row shows it. The rows are in `build-state-cards.ts`,
`build-state-readers.ts`, `build-state-refusals.ts`, `build-state-busy.ts` and
`build-state-lists.ts`, with the two surfaces and the card's parts in
`build-state-parts.ts`.
`build-states.spec.ts` runs every row on the desktop.
`build-states-mobile.spec.ts` runs on a phone at 390px the two rows whose steps
differ there: History opens from More, and the Checkout landing of Upgrade is
the Billing route, whose way back names the project. Its other test walks
every state a build card draws, and the catalogue a
published build opens, and names each state that
scrolls sideways at 390px or 320px. `build-card-walk.ts` keys those states by
the same three unions, so a new state, action or request control also fails
to compile until a phone state shows it. The states are in
`build-card-states.ts` and `build-stage-states.ts`.

`build-api.spec.ts` follows a real build instead of the double. It alone swaps
the ordinary API for the test-only `fake-build-api` example of `mkc-api`. The
example listens at the same origin, on the same database schema and blob
store. The recorded GitHub, the Stripe double and the catalogue server keep
running. `replaceApi` in `api-server.ts` makes each swap with the run's settings
from `api-environment.ts`. The spec restores the
ordinary API in a `finally` block, so a failed assertion also restores it.

The example has builds configured. It composes the real API with the fake
runner of the API's GitHub integration tests in place of the sandbox, as the
API guide (`crates/mkc-api/README.md#development`) describes. The runner
writes build output, then holds the upload until the spec releases that build.
The runner then uploads its fixture through the API's real upload exchange.

The spec requests a build in the App. While the upload waits, the spec checks
the running build without a sleep. It then releases the upload and follows the
card to published through the real build and log reads. Last, it opens the
published catalogue. The spec routes no build operation.

### Key Code

- `src/data/builds.ts` — the four build operations: `getBuild`, `listBuildLog`, `requestBuild` and `cancelBuild`. `src/data/history.ts` holds `readHistory`, History's read: one page of `listHistory`, and the row of the commit on the stage, read through the `commit` filter when the page does not hold it. `src/viewer/stage-commit.ts` names that commit. `src/_tests_/data/history.test.ts` tests the read, and `src/_tests_/viewer/history-rows.test.ts` renders History's rows.
- `src/data/live-client.ts` shares one socket per project with active subscribers. It delivers notices, connection state and resync. It uses `src/data/live-reconnect.ts` to track when the socket can reopen. A subscriber can set `background: true` to keep the connection in a hidden tab.
- `src/data/project-reads.ts` reports successful project reads from the shared API client. The live client uses these reads to resume retries after a refusal.
- `src/viewer/build-log.ts` keeps the log windows. `src/viewer/build-follow.ts` orders reads and writes. `src/viewer/build-watch.ts` attaches the card to the project live client. `src/viewer/build-poll.ts` owns the poll intervals and schedules reads from timers, tab visibility, notices and resync.
- `src/viewer/build-card.tsx` and `src/viewer/build-stage.tsx` — the build card and its one action, the owner's action as a placeholder while a plan refusal's workspace read runs (`awaitsOwnerAction`), and the build address's read, unknown and unreadable states; `build-copy.ts` holds every sentence they say.
- `src/data/view-sandboxes.ts`, `src/viewer/view-sandbox.ts`, `src/viewer/use-view-sandbox.ts` and `src/viewer/view-sandbox-stage.tsx` — the four view sandbox operations, the pure stage of a view sandbox read or refused start, the hook that starts, reads, resumes and reports it, and its starting, minutes, repository and failed cards and **Nothing to show yet**; `view-sandbox-copy.ts` holds their words.
- `src/viewer/build-action.ts` and `src/viewer/build-state.ts` — the pure choice of the build card's one action, and the pure step and row rules.
- `src/viewer/reference-stage.ts` — the stage order of a reference with nothing ready; `stage-view-decision.ts` gives a plan-refused open pull request the Team card a branch gets.
- `src/viewer/build-request.ts` and `src/viewer/build-target.ts` — the request that opens the build it starts, and where its answer leads.
- `src/viewer/request-controls.ts` — every control that sends a build request, with its label after a refusal.
- `src/viewer/control-guide.tsx` and `src/viewer/fork-card.tsx` — the shared control with its guide, and the fork card.
- `src/viewer/workspace-role.ts` — the one workspace-role rule that the empty stage's plan card and a build card's plan refusal both read: nothing owner-specific while the read runs, `not-found` as not an owner, and any other failure as the workspace's own Try again.
