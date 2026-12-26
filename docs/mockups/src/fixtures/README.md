# Mockup Fixtures

These files contain explicit design scenarios for this repository. They are
never imported by `packages/app` or another product runtime.

`product.ts` retains the Folio product data: Mokly Team and `mokly-team`, Mokly Cloud
and `mokly-cloud`, its repository and config path, Cal owner / Alex admin / Sam
reviewer, and the workspace's two projects. `githubAccounts` holds the GitHub
accounts the workspace connects, in order: the GitHub organization `mokly-ai`,
whose repositories `mokly-ai/mokly-cloud` and `mokly-ai/mokly` hold both
projects, and the personal account `cal` with `cal/release-notes`. Each carries
the manage page GitHub gives its installation, in GitHub's form for its kind.
The workspace's `manageUrl` is the organization's.

`publications.ts` supplies the viewer family:

- One SHA per publication, used wherever that publication appears, so the
  chrome, the switcher, history and a share link never disagree.
- Seven branches with the default first and every publication state — ready,
  publishing, failed, none — among them, and two pull requests. Two more pull
  requests stay out of the drawn switcher, because only the stage draws them:
  Alex's, closed after its build failed, and Sam's from a fork, which never
  builds: open, it draws the fork card, and merged with nothing published,
  the closed card. A row reads
  the newer of its newest publication and its newest build, and `ready` says
  whether opening it reaches a ready publication: the branch Cal reads says
  Publishing now while a build publishes a newer push, and Cal's own pull
  request is publishing for the first time. Alex's `alex/bun-migration` has
  nothing ready and says Publishing now while its build installs with Bun, so
  it opens that running build. A row that takes its state from a build names
  it in `build`. One branch with nothing ready reads Unable to publish,
  because its newest attempt is a failed publication, so it opens that
  publication's details. Alex's `alex/onboarding-copy` reads Unable to publish
  too, because its newest publication failed, but it is `ready`, so it opens
  its earlier ready publication.
- The pull request is Alex's, because Cal is the reader and Sam is the pending
  invitee; a fixture never makes one person both the actor and the subject.
  Sam contributes from a fork.
- Two workspaces Cal can open, the first holding the project he is in.
  `accounts` names the GitHub accounts each one connects, which the
  projects panel lists beside its name: both of the team's, and none for
  Cal's own workspace, which publishes with the CLI.
- `publicationScreens` are the publication's current screens, in the order of
  its own catalogue, which `viewer-catalogue.ts` keeps for the catalogue
  drawings. Each one declares its schemes, and its views derive from them at
  both viewports, as Mokly 0.18.0 draws every screen: Home and Account are
  light and dark, and Pricing and Checkout are light only. `listedScreens`
  holds the same screens in the order of
  [`listScreens`](../../../protocol/cloud/viewer-read-model.md#screens--listscreens),
  bytewise by path, and Share offers that list.
- `listedBranches` holds `branches` in the order of
  [`listBranches`](../../../protocol/cloud/viewer-read-model.md#branches--listbranches):
  the default branch first, then the other names bytewise. The switcher draws
  that list. `compareBytewise` in `api-order.ts` is the one bytewise comparison
  that `listedBranches` and `listedScreens` share.
- `publicationLink` builds the canonical link Share copies beneath
  `/mokly-team/mokly-cloud` on the shared site origin, with the branch and only
  the screen, viewport and scheme that a selection carries. Each Share document passes its own view, so the link names the
  document's viewport, leaves out the reader's own scheme, and names
  `scheme=light` only for a screen that the light fallback shows. It is a mockup value, not a live
  destination.

`builds.ts` supplies the cloud builds the viewer draws:

- One build per card state — queued, running, published, failed, timed out,
  superseded and cancelled — plus a failure for each drawn cause, on the
  members' own branches and the fixture's pull requests. Alex's
  `alex/bun-migration` tracks `bun.lock`, so its running build installs with
  Bun. Alex's closed pull request's failed build carries the
  refused Try again, and the build running on the branch Cal reads draws a
  refused Cancel. A pull request from a fork never builds, so no build
  names one.
- One 40-character head per build. The published build's head is the branch's
  current publication, and the heads of the builds that switcher rows name are
  the SHAs those rows show, so a SHA never names two different builds.
- `commit-history.ts` holds the branch's commits by day, newest first, as
  History lists them. The newest commit is the running build's head, the
  commit on the stage is the published build's, and the commit whose build
  failed is the failed build's, so a SHA never names two commits.
  The older commit also holds the promo banner that View original shows on Home.
- `causeSentences` holds each cause's sentence from the
  [Viewer builds cause table](../../../protocol/cloud/viewer-builds.md#build-card),
  including its `output-limit` row. A policy test compares them word for word.

`build-output.ts` writes each build's output window as the build card shows it
once redrawn lines fold: the runner's own command and result lines around every
process, with the runner contract's exact argv, and what git, npm and Bun print
in CI mode. A line that a process redraws in place, such as a step of git's
fetch progress, shows once, with its newest text. A build whose lockfile is
Bun's installs with `bun install --frozen-lockfile` after `git ls-files` prints
it. Each line of an external tool comes from a run of the named release that
keeps standard output and standard error apart, so the line keeps its text and
its stream.
`build-publish-output.ts` writes the publish step: the probe that finds the
repository's CLI, and what `mokly publish` prints under the runner's redraw
setting. Each publish names its build directory first. Then each phase is one
line: its newest step or count while it runs, and its end line once it ends.
The running publish ends on the head render's count, the stopped publish on
the base render's last count, and the accepted publish on the result line and
the viewer address. Their render counts and render durations keep one rate, so
the stopped publish reaches the 30-minute limit while it renders the base. No
line holds a token, the credential file's contents or a redaction marker.

`site.ts` holds the shared site origin, the site and app routes derived from it
— among them `publishFromCi`, the CI setup guide every Publish from CI link
opens. The site implementation emits relative
`/sign-in` and `/sign-up` paths. The mockup fixture depicts them as
absolute URLs beneath `siteOrigin` because a generated static page opened from
disk cannot resolve a root-relative app path. Account entry, onboarding and the
registered Design header link to the public routes with real `href`s. See
[Marketing site](../../../protocol/cloud/marketing-site.md).

`emails.ts` supplies the two email screens in the Email folder: Sam as the
recipient of both messages, Alex as the inviter, Mokly Team as the
workspace, the formatted lifetimes the contract fixes (15 minutes, 7 days)
and links on the application origin whose token is visibly not a credential.
The sign-in link lands at `/auth/email/callback`; the invitation opens the
acceptance route for its example workspace and pending member IDs. Route parity is checked
against the app and domain paths. The screens draw the same `Body` the
generator emits; only the content differs.

`product-states.ts` supplies the inventory's scenario snapshots:

- Account setup follows Cal. The canonical entry forms carry Cal's address and
  the empty state is the untouched form, so the two states stay distinct.
  Email-sent pages carry only the submitted address, without claiming an
  authenticated identity or an existing workspace.
- In the members pane, Cal reads the pane as its owner, Cal and Alex have
  accepted membership and Sam has a pending invitation, all in one list. The
  empty state shows Cal alone. Never show the same address as both active and
  pending. Alex, `membership.managed`, is the person whose row menu, role modal
  and removal confirmation the screens draw; each modal is its own screen over
  the list. While Send invitation runs, the invite modal holds
  `membership.inviting`, an address neither active nor pending; while Save
  role runs, Alex's role reads `membership.askedRole`, Member, the role the
  reader chose.
- `unnamedMember` has set no name, so the list shows their address alone. It is
  deliberately long, because short names hide what a real identity costs the
  layout.
- `placeholders` are what an untouched field shows: the account's own name,
  copied from the running product, and the shape of the repository the CLI form
  asks for, which the product writes when it draws that form. A field the
  product gives a default value, such as the config path, has none, and the
  repository step is a select whose own placeholder belongs to the drawing that
  shows it with nothing to choose.
- `onboarding.cliRepository` is the repository the CLI form names, as the Mokly
  CLI identifies it: `gitlab.com/mokly-ai/web/site`, on a host other than
  github.com and with a group beneath its owner, so the form never reads as
  GitHub-only. `cliProjectSlug` is the slug suggested for it.
- `previewPassword` is sign in's password section: the shared account that
  the configuration answer names, and the password the reader typed, which is
  visibly not a credential. The sentence the Password field draws when the API
  refused it is `fieldRefusals.password`, the application's shared sentence
  for that refusal.
- `failureReference` is the identifier Mokly answers a failed request with,
  quoted by the `Details` disclosure an error draws. `causes` holds the
  sentence each refused write says beside its control, taken from the
  application's own catalogue of reasons. Neither is a credential, and a
  failure raised in the browser carries no reference at all.
- The access pane shows inherited workspace rights and an explicit project
  grant. A grant cannot reduce inherited rights.
- `profile` is Cal's own account, read by the account pane.
- `billing` is what the Billing pane reads: the catalogue's seat prices, the
  seats this workspace uses and the dates a subscription reports. The
  prices are written once, in cents, and every sentence and total is derived
  from them, because the running pane reads counts and unit amounts from one
  billing response and computes the total itself. Editors are everyone in the
  workspace who is not a reviewer and the one Collaborator is Sam's
  reviewer grant, so the Billing, Members and Access panes count the same
  people. `planRequired` is the sentence the refused private-visibility write
  says above its confirmation inside the visibility modal; it joins `causes`
  when the application first writes it, because every sentence there is one
  the product already says. `askOwner` is what everyone who cannot start
  Checkout is told in place of that way on, in the modal and on the stage.
- The account steps draw the workspace at the beginning, on the free plan,
  where the setup forms' visibility choice starts at Public. Their Private
  drawings show what the free plan asks of an owner and of a member, and a
  drawing of each form shows the choice on Team, where it starts at Private,
  with the finished private project that it creates.
  The settings and viewer families draw the same workspace
  once it is on Team, with that project private: one lifecycle, in the order a
  reader walks it.

`project-visibility.ts` supplies the lines that the setup forms and the
Project pane visibility modal share.

The default drawing and its empty, loading and error variants are independent
static snapshots.
Named components compose the same layout; pending reads replace only the
region being fetched, while pending writes retain their draft and disable
submission. Buttons and links inside these mockups perform no live writes.
The onboarding flow composes canonical owners and ends where the new project
is set up.
Live controls consume API permissions and counts; these fixtures stay here.

The comment and approval fixtures were removed in Milestone 11C with their
screens and return with the deferred review phase; their sources remain at
commit `4948fe2`.

`scopes.ts` holds every scope a credential can hold, in the order of the scope
list, and the ten areas that group them: each area's read scope and its write
scope, which for publications is `publish`. `levelChoices` gives the levels a
create form offers for one area within what that kind of key may hold, and
`accessLines` says what a credential holds, one line for each area it
reaches, or `everything` for a credential that holds every scope.

`api-keys.ts` supplies the API key panes, the signed-in apps pane and the OAuth
pages:

- `projectKeys` are Mokly Cloud's keys. The first, GitHub Actions, came from
  the project's publishing token, so it holds `publish` alone and never
  expires. `personalKeys` are Cal's own: one for every project, and one
  limited to Mokly Site. `newKeyNames` are the names the create drawings type.
- `projectKeyScopes`, `personalKeyScopes` and `cliScopes` are what a project
  key may hold, what a personal key may hold and what the Mokly CLI asks for
  by default.
- `logins` are Cal's signed-in apps: the Mokly CLI and the Mokly app on his
  laptop, and the Mokly CLI on a server that signed in with a pasted code.
  The Mokly app's sign-in is `current`, which the API answers when the app
  asks with its token, so the window's drawing marks it. `devices` are the
  device labels the clients send, each the computer's name, which name a row
  and prove nothing.
- `outsideApps` are the apps outside Mokly that the drawings connect to the
  MCP endpoint: Capy, which Mokly has not checked, Claude, which it has, and
  Cursor, an app on Cal's computer, which is never checked. `outsideScopes`
  are the three reads that an outside app can hold, and `outsideWords` the
  badge and the words for an app with no domain. `outsideLogins` are Cal's
  connected outside apps, and `signedInApps` every row of Signed-in apps,
  the most recently used first.
- `exampleKey`, `mkc_example_not_a_credential`, is a deliberately
  nonfunctional example, revealed only by the key panes' reveals: the project
  key's reveal and copy-refused variants and the personal key's reveal. Lists
  show only a prefix, such as `mkc_2600…`. No empty, loading or error state
  reproduces the revealed value. `exampleCode` is the nonfunctional sign-in
  code that only the code page holds.
- `copyRefused` holds what a copy the browser refused says beside its control,
  for a key and for a code. It joins `causes` in `product-states.ts` when the
  application first writes it, because every sentence there is the
  application's own.
