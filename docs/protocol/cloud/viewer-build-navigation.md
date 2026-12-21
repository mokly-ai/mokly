# Viewer Build Navigation

Status: The app's History rows still open a publication, and its build route's Share still offers the publication link. Live view sandboxes, Milestone 6: Share references and addresses (`plans/live-view-sandboxes.md#milestone-6-share-references-and-addresses`) builds the rules below.

This is the navigation sub-contract of [Viewer builds](./viewer-builds.md).
Viewer builds owns build cards, output, closed and fork card copy, and the
reference stage order when no ready publication exists; this document owns
the build route, requests, history, the switcher, the project setting and
onboarding, and mockup verification.

## Build Route

`/:workspace/:project/builds/:buildId` resolves the project by its slugs like
the publication route, then reads the build. The viewer mounts no catalogue: its
status is `unpublished` and the build card is the `stageMessage`. The
publication slot names the build's reference — its branch, or its pull request
with number and title — and the short SHA of the build's head, with no state.
History lists a build's state, as the [history rule](#history-and-switcher)
says. History and the switcher open on that reference.
Share offers the build's reference at the build's head SHA once the build is
published; before that the Share trigger is disabled and `panel=share` is
corrected away. `panel` and `settings` behave as on every viewer route;
viewer selection keys do not apply, and the route corrects away any it carries.
While the first build read runs, the slot names This build and the stage says
Loading build. A `not-found` answer — an unknown build, one on another project
or one the reader may not see — shows **This build is unavailable** with Choose
another branch, which opens the switcher, and the slot names This build with
Build unavailable. Any other failure of the first build read shows **This build
couldn’t load** with Try again, which repeats the read, and the slot names This
build with Build couldn’t load. UUID permalinks keep the tail, so
`/projects/:uuid/builds/:buildId` resolves too.

## Request A Build

A build card's Try again requests a build for its reference and follows the
new build's route, where the stage shows its card. The refusals use the [Build
Card rule](./viewer-builds.md#build-card). No stage card asks for a first
build: a reference with nothing ready shows a project reader its
[view sandbox](./view-sandboxes.md). The CI setup guide is
`<site origin>/docs/ci/publish-from-ci/`; every control that offers it beside
a build reads Publish from CI, and the Set up publishing control of the
switcher opens the same guide.

## History And Switcher

The history panel reads one page of `listHistory` for its reference, newest
first. A publication entry reads Current publication when the stage shows it,
else Ready, Unable to publish, Publishing now or No longer kept, and opens its
reference at its head SHA, which shows that publication when it is ready and
a view sandbox of that commit otherwise. A build entry
reads Publishing now while it is queued or running, Ready once it is
published, Unable to publish once it failed or timed out, and Not published
once it was superseded or cancelled, with its creation time and short SHA,
and opens the [build route](#build-route). The build the stage shows is where the reader already is, so
its entry is no link. History always lists the publication or build that the
stage shows: when its page does not hold that entry, History reads it on its
own and lists it first, then the page newest first, with a hairline between
them when the page has entries. If that read fails, History shows its page
alone. A published build is listed as its publication. Decision: History lists
the shown entry with its date, rather than the pill's name and tooltip giving
the date, because the pill shows no date and every reader, on touch too, can
then find when the open publication was made.

A switcher row of a branch or pull request names no state and has no status
dot. Its line holds the short SHA of the newer of `newestPublication` and
`newestBuild`, after a pull request's author, or the author alone when the
row has neither. The branch list has no head SHA, so this SHA can be older
than the head that a view sandbox shows. Opening a row resolves the
reference's alias, so a ready publication still wins over a newer build, and
a reference with none opens the stage the
[reference order](./viewer-builds.md#references-without-a-ready-publication)
chooses. No row opens a failed attempt: History opens a failure's details.
In the switcher drawing, Alex's `alex/bun-migration` row, with nothing ready,
opens the view sandbox's start, `product/viewer/standalone/live/starting`.
Decision: rows name no state (Cal, 2026-12-21), because a project reader sees
every reference live. An agent branch's row follows
[Viewer chrome: agents panel](./viewer-chrome-agent.md#the-branch-selector)
instead.

## Project Setting And Onboarding

The project pane's Automatic builds switch, beneath the project's facts with
the line “Publish each push to the default branch and to pull requests.”, is
an administrator control that writes `automaticBuilds` through the full
project update on its own, sending the project's current name, slug,
visibility, approval policy and version beside it. While it saves, the switch
holds the requested value, is disabled and shows “Saving…” in its own row
beside its label, and a screen reader hears Saving automatic builds, as
[write in progress](./folio-chrome.md#compositions) defines; a refusal is
reported beside the switch through the write-failure fragment, and the switch
returns to the stored value. Other readers see its state on a disabled switch.
A project that cannot build shows “This project publishes from CI.” in its
place, which `product/settings/project/no-builds` draws.

The project-created screen reads the default branch row, the first row of
`listBranches`, and keeps its loading state while it does. When the row's
`newestBuild` is active, the screen says “Mokly is publishing main.”, with the
default branch's name, beneath its title and leads with Open project, keeping
Publish from CI, the CI setup guide, as the secondary link. Otherwise,
including when that read fails, the screen also leads with Open project and
keeps Publish from CI as the secondary link: the project is created either
way, so a failed read never stops the reader. In both states the screen shows
no terminal commands.

## Mockups

The [viewer inventory](./product-mockups-viewer.md#builds) owns the build,
view sandbox, closed and fork drawings. The settings and account inventories
cover Automatic builds and project-created. `docs/mockups/src/fixtures/builds.ts` holds the drawn states,
causes and refusals. The
[application parity rule](./mockup-verification.md#application-parity) extends
the card mapping to every reachable build-card body.
Application regressions cover the view sandbox, active, closed and fork
stage order on both plans, reuse of route lists, a delayed read after Cancel, final-state fencing,
`running` to `queued` retries and a reviewer's queued build with no Cancel.

A logic matrix, `packages/app/src/_tests_/viewer/stage-plan.test.ts`, covers every
reference kind, both values of `publishingAllowed`, and view sandboxes on and off. It
proves that a project reader gets a view sandbox only when the plan allows publishing,
and that a plan-refused open pull request shows the card a branch shows.
Switcher logic tests, `switcher-row.test.ts`, cover the row's line and its
destination under the [row rule](#history-and-switcher).
