# Product Mockups: Viewer Builds

This inventory is part of [Product mockups: viewer](./product-mockups-viewer.md).
It lists the drawings of cloud builds and of the stage cards around them. Its
paths match the current source and generated catalogue.

## Builds

A cloud build is drawn as the build card [Viewer builds](./viewer-builds.md)
specifies, following its failure copy rules, inside the stage of the address
the reader is on; its composition is in
[Viewer compositions](./folio-viewer.md#compositions). Standalone's `build/` folder
holds nine screens, whose modules sit in
`src/entries/app/viewer/branch/build/`; its `index.mockup.tsx` owns the
folder. `app/viewer/branch/build` is a running build's card on a newer
push of the branch Cal reads, with its steps, live output and Cancel. Its
variants are `app/viewer/branch/build/empty` (queued, with every step
waiting and no output yet), `app/viewer/branch/build/loading`,
`app/viewer/branch/build/error` (an unknown build, recovered through
the switcher) and `app/viewer/branch/build/published` (the output with
the line where the log dropped bytes, and Open catalogue).

`app/viewer/branch/build/failed` is an install that failed, with the
cause's sentence, the output's tail and Try again. Its variants are
`app/viewer/branch/build/failed/timed-out` (a pull request's publish
stopped at the deadline), `app/viewer/branch/build/failed/infrastructure`,
`app/viewer/branch/build/failed/plan` (the Team card's copy with the
owner's Upgrade) and `app/viewer/branch/build/failed/version`.
`app/viewer/branch/build/superseded` names the newer push with Open the
newer build; its variant is `app/viewer/branch/build/superseded/cancelled`.
`app/viewer/branch/build/unreadable` is a first build read that failed
for another reason than `not-found`: This build couldn’t load with Try again,
as `app/viewer/branch/unreadable` is for a publication, with the slot
still naming This build. `app/viewer/branch/build/bun` is Alex's
`alex/bun-migration`, a branch whose lockfile is Bun's, with nothing published
yet. Its build installs now: the output shows the lockfile search printing
`bun.lock`, then `bun install --frozen-lockfile` with Bun's first line, the
Install step runs, and the one action is Cancel.
`app/viewer/branch/build/refused` is Alex's pull request, closed after
its install failed: Try again was pressed and refused, so the write-failure
fragment sets “This pull request is closed.” above the control and Details
beneath it, with no guide. A pull request from a fork is refused with the same
body and its own sentence, so it has no drawing of its own; its alias shows the
fork card below.
`app/viewer/branch/build/reader` is the failed install on the branch
Cal reads, read by Sam, a reviewer, who cannot request builds: the cause's
sentence and no action. Its `plan` variant is the plan refusal read by Alex, an
administrator who is not an owner, with “Ask an owner to upgrade to Team.” and
no action; `plan-loading` is the same refusal while the workspace read runs,
with no line and the owner's action as a placeholder. Its `queued` variant is the queued build that
`app/viewer/branch/build/empty` draws for Cal, read by Sam, who cannot
cancel builds either: “Waiting to start.” and no action. Its `running` variant
is the running build that `app/viewer/branch/build` draws for Cal, read
by Sam: its steps and live output, with no line and no action. These bodies
follow [Viewer builds](./viewer-builds.md#build-card). These six screens are declared
siblings of the running build in `src/_tests_/product-situations.ts`, so none of them
becomes one of its variants.

## View Sandboxes

A reference with nothing ready shows a project reader its
[view sandbox](./view-sandboxes.md), not a card that asks for a build.
`app/viewer/branch/live`, a screen beside `app/viewer/branch`,
is a new project's default branch read by Cal, a member: the live screens of
the branch's view sandbox. The pill names the
branch and the short SHA of the head that the sandbox checked out. Its variants
are `app/viewer/branch/live/starting` (Opening live screens over the
start's setup steps, where onboarding's Open project and the switcher's rows
with nothing ready arrive), `app/viewer/branch/live/minutes` (the
workspace's session minutes are spent, with Upgrade to Team),
`app/viewer/branch/live/repository` (Mokly can't reach the repository,
with Try again) and `app/viewer/branch/live/failed` (the sandbox ended
before its live screens were ready, with Try again).
`app/viewer/pull-request/live` is Cal's open pull request from the
project's repository with nothing published, whose first build runs: its live
screens on Changes. Its `starting` variant is the same start's setup steps.
Two screens stand beside `app/viewer/branch/live`.
`app/viewer/branch/live/reader` is Sam, a reviewer without member
access, on the same live screens, because every project reader gets them.
`app/viewer/branch/live/commit` is the branch of History's drawings at the
commit whose build failed, which has no stored screens, as its History row
opens it: its view sandbox pins that commit.
In a deployment without branch sandboxes, a reference with nothing ready reads
Nothing to show yet, which `app/viewer/branch/empty` and
`app/viewer/pull-request/empty` draw.

## Commits

History lists the branch's commits, newest first, by day. Each row names the
commit's title, its author and time, and its short SHA. The commit on the
stage is marked Current. A commit whose build failed ends with Build failed,
which opens the build's details. Every other part of a row opens the drawing
of the same project, branch and commit, and a row whose commit no drawing
shows is no link. The Current row opens `app/viewer/branch/latest/waiting`,
because the newest commit of the list gets ready, and the row of the commit
whose build failed opens its view sandbox, `app/viewer/branch/live/commit`.
A History drawing whose list holds a commit newer than the stage offers it
in the bar, and its Close returns to the drawing of the viewer beneath it,
or is no link where no drawing shows that viewer. The `older` variant
of `app/viewer/menus/command-palette/history` is a phone in dark mode on an
older commit, which stands first, in its own list, above the newest commits.
`app/viewer/menus/command-palette/history/uploads` is a project without a
repository, whose History lists its uploads. A failed upload ends with Upload
failed and opens nothing. No drawing shows the viewer of that project, so its
other rows and its Close are no links either.

`app/viewer/branch/latest` draws the offer of the branch's newer commit, as a
screen beside `app/viewer/branch`. The full bar names the newer commit's short
SHA beside the pill while it gets ready, and then View latest. The compact bar
has no room, so a small note stands above the dock of a phone and above the
canvas controls of a narrow window. The `waiting` variant gets ready on a build
alone, and the `starting` variant also starts the commit's live screens,
whose machine the bar's cloud names. The `failed` variant could not get
ready, and its View latest opens the commit, whose stage says why. The `older`
variant is an address that pins an older commit at one view, where View
original of the promo banner's thread leads: the commit where the thread
started, on the viewport of the thread's view.

`app/viewer/branch/props` is a prop edit on the stored screens. The first
edit starts the live screens of the same commit. The stored screens stay
clear until the live screens are ready, Updating preview… stands where the
package puts the status of a waiting render, and the bar's cloud starts. Its
`live` variant shows the edit on the live screens. Its `failed` variant
could not start them: the form keeps the edit with Try again, and the bar
has no cloud. Its `no-minutes` variant is a workspace with no session
minutes left: Props shows the saved props, read-only.

## Reference Cards

`app/viewer/pull-request/closed`, a screen beside
`app/viewer/pull-request` in its `pull-request/` folder, is the closed pull
request card at the alias of Alex's closed pull request, titled This pull
request is closed, with Choose another branch and no line. Its variant
`app/viewer/pull-request/closed/merged` is Sam's pull request from a fork,
merged with nothing published, titled This pull request was merged.

`app/viewer/pull-request/fork`, a screen beside `app/viewer/pull-request`
in the same folder, is the fork card at the alias of Sam's pull request from a
fork, open with nothing published: This pull request is from a fork, with
“Review this pull request’s screens locally.” and Choose another branch, which
opens the switcher drawing. Its copy and action are owned by
[Viewer builds](./viewer-builds.md#reference-cards).

Every build drawing's output box is the labelled, focusable Output region of
[Viewer compositions](./folio-viewer.md#compositions), and its title is the focus
target Cancel hands focus to. The build fixtures take each cause's sentence
from the cause table of [Viewer builds](./viewer-builds.md#build-card).

History's Build failed opens the failed build's details,
`app/viewer/branch/build/failed`, as [Commits](#commits) lists. No row opens a
publication address. `app/viewer/menus/switcher` rows name no state: each row opens its reference's
alias. The branch Cal reads opens its ready publication while a newer build
runs. The pull request, Alex's `alex/bun-migration` and the other branches
with nothing ready open the view sandbox's start,
`app/viewer/pull-request/live/starting` or
`app/viewer/branch/live/starting`.

Under the [parity rule](./mockup-verification.md#application-parity), every
build-card action and every empty-stage card, for branches and for pull
requests, has a drawing in this inventory. The refused Try
again's owners are the build card's, and its refusal
sentence is a fixture cause that `app-parity-copy.test.ts` reads from
`api/form-error.ts`. The reader bodies' owner is `viewer/build-copy.ts`. The plan
line for everyone but an owner is a declared sentence it writes through
`askAnOwnerToUpgrade`, and the queued line, “Waiting to start.”, is a declared
sentence it writes itself. The closed pull request card's owner is
`viewer/stage.tsx`, which writes both of its titles. The fork card's owners are
`viewer/fork-card.tsx`, which writes its title and its line, a declared
sentence, and `viewer/stage.tsx`, which writes Choose another branch.
The [body parity rule](./mockup-verification.md#application-parity) extends
this mapping to reader-dependent build bodies, including bodies with no action.

### Third Review-Fix Drawings

`app/viewer/pull-request/plan` is the
[plan-refused pull request card](./viewer-builds.md#references-without-a-ready-publication),
a screen beside `app/viewer/pull-request`, whose `index` screen already has
four variants. It draws Alex's open pull request in a private project on the
free plan, with nothing published, read by Cal, an owner: the Team card of
`app/viewer/branch/plan`, with Upgrade and Choose another branch.
Its `reader` variant is the same pull request read by Sam, who is not an
owner: the card of `app/viewer/branch/plan-reader`, with “Ask an owner
to upgrade to Team.” and Choose another branch. A policy test holds each stage
to the branch drawing of the same card.

The `cancel` variant of `app/viewer/branch/build/refused` draws the
[Cancel failure rule](./viewer-builds.md#build-card): the build running on a
newer push of the branch Cal reads, whose Cancel was refused while Mokly was
busy. The write-failure fragment sets “Mokly is busy. Try again in a moment.”
above the control and Details beneath it. The same request can succeed, so the
control still leads to the cancelled build, and it still reads Cancel.

The switcher draws the rows of the
[row rule](./viewer-build-navigation.md#history-and-switcher):
`calummoore/protocol-docs`, whose newest attempt is a failed publication,
opens the view sandbox's start, and a branch whose newest attempt failed over
an earlier ready publication opens that publication, `app/viewer/branch`.
Neither row shows the failure. History's Build failed opens a failure's
details.

The new drawings have the owners of the cards they repeat:
`viewer/stage.tsx` with `components/checkout-upgrade.tsx` for the owner's Team
card, `viewer/stage.tsx` for everyone else's, and `viewer/build-copy.ts` for
the refused Cancel. Those sources already write
every label and sentence the drawings show, so the parity suite needs no
allowance and no pending owner. `build-plan-cards.test.ts`,
`build-refusals.test.ts` and `viewer-panels.spec.ts` hold the three drawings
to this contract. The application's drawing test maps the new drawings.

### Requests In Progress

Each control that sends a request draws its
[Write in progress](./folio-chrome.md#compositions) as a screen of its own,
because each drawing it is pressed on already has four variants.
In the `build/` folder, `app/viewer/branch/build/cancel-busy` is the
running build's Cancel while its request runs. It reads Cancelling…, and
screen readers hear Cancelling this build.
`app/viewer/branch/build/try-again-busy` is the failed install's Try
again while its build request runs. It reads Publishing…, and screen readers
hear Publishing this branch. Each card keeps its title, line, steps and
output. The pressed control stays focusable and leads nowhere until its
request answers. Both build screens are declared siblings of the running
build, as the six screens above are.

The owner of the two drawings is `viewer/build-copy.ts`, which writes each
card's title, each working word and each operation that a screen reader
hears. `viewer-writes.test.ts` holds each drawing to the card at rest.
