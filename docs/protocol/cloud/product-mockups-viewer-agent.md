# Product Mockups: Agents Panel

This inventory is part of [Product mockups: viewer](./product-mockups-viewer.md).
It lists the drawings of the agents panel of [Agent sessions](./agent-sessions.md).
Its paths match the current source and generated catalogue.

## Agents Panel

The panel is drawn ahead of the application. Each drawing is the ready viewer
of `product/viewer/standalone` with the right panel open on the Agent tab,
after Inspect and Changes. On desktop the tab is 440px wide, and 412px below
the package's 73.75rem panel step, so it stays 128px wider than Inspect. The
right panel floats over the canvas's edge, as it does for Inspect, so the
canvas keeps its room. On a phone the tab opens in the panel's bottom sheet,
and while the sheet is closed the dock names the Agent tab. The bar draws New
branch's + joined to the right of the branch selector, in both bar
compositions, for a reader who can start a branch, and it has no Agent
control. The cloud's own bar, which a branch with no ready publication shows,
draws the + too, and there the + opens the drawing of the New branch dialog.
While a read decides the pill, the + waits with it as a placeholder. The New
branch dialog is drawn over the viewer. The branch selector's drawing,
`product/viewer/switcher`, lists the agent branch among the other branches,
with Live, the state of its sandbox, as the pill says it.
[Viewer chrome: agents panel](./viewer-chrome-agent.md) holds the rules of the
+, the dialog and the panel. The screen modules are the `agent-*.tsx` modules
under `src/screens/product/viewer/`, and the entries sit in
`src/entries/product/viewer/standalone/agent/`.

On an agent branch, the tab's head is the tab row, one tab for each session
with + and the session history at its end, and under it the branch line. The
pill names the branch and says Live, Starting or Paused. While the stage shows
the live screens, its tag row adds Live. While the sandbox starts, the stage
keeps the start branch's screens dimmed under their note, and while it is
paused or lost, the stage shows the branch's newest publication. On a branch
that Mokly did not make, the tab has no tab row, and the pill shows the
branch's publication. The drawings of Free sessions use a public project,
because a private project on Free starts no branch. A press on the composer's
attach clip opens a small popover that says Coming soon, and no drawing shows an
attached file.
While the workspace gets no new sandbox time, the spent notice stands before
any send: in the composer's place of the Agent tab and of a draft tab, and in
the New branch dialog in place of its field and its foot. The sign-in notice
of a GitHub token that Mokly cannot use stands in the same places, and over
the line that names the starter in another member's session.
The flow `flows/product-agent` steps from the ready viewer through the New
branch dialog, the start and a working turn to the finished turn.

| Path                              | Canonical content and action                                                                            | Empty / missing data                                                   | Error recovery                      |
| --------------------------------- | ------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- | ----------------------------------- |
| `product/viewer/standalone/agent` | An agent branch with two session tabs after a finished turn: 1 commit, Open pull request, Live on stage | The draft on main, a branch that Mokly did not make: its starting line | The turn failed; Try again, Details |

The loading state of `product/viewer/standalone/agent` is the start: Starting
the sandbox with its steps, the pill Starting and the start branch's screens
dimmed. Every other situation is a variant or a screen beside it, as the
[hierarchy rule](./product-mockups.md#hierarchy-and-composition) decides:

| Path                                                                | Belongs to                                           | Drawn as | What it draws                                                                                                                                                                                               |
| ------------------------------------------------------------------- | ---------------------------------------------------- | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `product/viewer/standalone/agent/working`                           | `product/viewer/standalone/agent`                    | Variant  | A turn that runs: its open group of tool calls, Working with the time, and Stop beside Send                                                                                                                 |
| `product/viewer/standalone/agent/diff`                              | `product/viewer/standalone/agent`                    | Screen   | The chip of `home.tsx` pressed: the file's diff inline under the turn, with its path, its counts and its lines                                                                                              |
| `product/viewer/standalone/agent/new-branch`                        | `product/viewer/standalone/agent`                    | Screen   | The New branch dialog over the viewer: the branch control, the new branch, the project, the first message and Create                                                                                        |
| `product/viewer/standalone/agent/new-branch/start-from`             | `product/viewer/standalone/agent/new-branch`         | Variant  | The dialog's Start from list open: the search, This branch with its check, main with Default, the rest by newest commit                                                                                     |
| `product/viewer/standalone/agent/new-branch/attach`                 | `product/viewer/standalone/agent/new-branch`         | Variant  | The dialog with the first message after a press on its clip: the popover over the clip says Coming soon                                                                                                     |
| `product/viewer/standalone/agent/new-branch/spent`                  | `product/viewer/standalone/agent/new-branch`         | Variant  | The dialog on a spent pool: the top row stays, and the Team spent notice with Open billing stands in place of the field and the foot                                                                        |
| `product/viewer/standalone/agent/new-branch/sign-in`                | `product/viewer/standalone/agent/new-branch`         | Variant  | The dialog with a GitHub token that Mokly cannot use: the top row stays, and the sign-in notice stands in place of the field and the foot                                                                   |
| `product/viewer/standalone/agent/draft`                             | `product/viewer/standalone/agent`                    | Screen   | A draft tab from the row's +, Untitled, with the line that it works in the branch's sandbox                                                                                                                 |
| `product/viewer/standalone/agent/draft/attach`                      | `product/viewer/standalone/agent/draft`              | Variant  | The draft tab after a press on the composer's clip: the popover over the clip says Coming soon                                                                                                              |
| `product/viewer/standalone/agent/draft/spent`                       | `product/viewer/standalone/agent/draft`              | Variant  | A draft tab on a spent pool: Paused, and the Team spent notice with Open billing in the composer's place                                                                                                    |
| `product/viewer/standalone/agent/history`                           | `product/viewer/standalone/agent`                    | Screen   | The session history open at the row's end, with the hidden tab listed                                                                                                                                       |
| `product/viewer/standalone/agent/pull-request`                      | `product/viewer/standalone/agent`                    | Screen   | The branch line after Open pull request opened or found the pull request: Pull request #5 links it in its place                                                                                             |
| `product/viewer/standalone/agent/pull-request/sign-in`              | `product/viewer/standalone/agent/pull-request`       | Variant  | GitHub refused the member's token at the press: the cause above the branch line links Sign in with GitHub, with no Details, and Open pull request stays                                                     |
| `product/viewer/standalone/agent/pull-request/no-commits`           | `product/viewer/standalone/agent/pull-request`       | Variant  | Pull request #5 merged and the branch has no new commits on GitHub: the cause above the branch line asks Claude to push a change, Details beneath it, and Open pull request stays                           |
| `product/viewer/standalone/agent/pull-request/start-branch-missing` | `product/viewer/standalone/agent/pull-request`       | Variant  | GitHub no longer has the start branch: the cause above the branch line asks the member to restore it, Details beneath it, and Open pull request stays                                                       |
| `product/viewer/standalone/agent/pull-request/no-access`            | `product/viewer/standalone/agent/pull-request`       | Variant  | GitHub refused the member's account on the repository: the shared permission cause above the branch line, Details beneath it, and Open pull request stays                                                   |
| `product/viewer/standalone/agent/pull-request/failed`               | `product/viewer/standalone/agent/pull-request`       | Screen   | GitHub was unavailable at the press: the shared busy cause above the branch line, Details beneath it, and Open pull request reads Try again                                                                 |
| `product/viewer/standalone/agent/pull-request/opening`              | `product/viewer/standalone/agent/pull-request`       | Screen   | Open pull request while its request runs: Opening… with the busy spinner in its place                                                                                                                       |
| `product/viewer/standalone/agent/closed`                            | `product/viewer/standalone/agent`                    | Screen   | The canonical branch on a phone with the sheet closed: the dock names the Agent tab, which opens the sheet again                                                                                            |
| `product/viewer/standalone/agent/paused`                            | `product/viewer/standalone/agent`                    | Screen   | A paused sandbox: the pill says Paused, and the stage shows the branch's newest publication                                                                                                                 |
| `product/viewer/standalone/agent/paused/limit`                      | `product/viewer/standalone/agent/paused`             | Variant  | A message refused while two branches run turns: the cause above, each running branch with its start branch and session, the composer with the message kept and Send named Try again, and Details beneath it |
| `product/viewer/standalone/agent/lost`                              | `product/viewer/standalone/agent`                    | Screen   | A lost sandbox: the log says that the edits that were not pushed are lost, and the pill says Paused                                                                                                         |
| `product/viewer/standalone/agent/stopped`                           | `product/viewer/standalone/agent`                    | Screen   | A turn that the starter stopped, with the work as far as it went                                                                                                                                            |
| `product/viewer/standalone/agent/stopped/time-limit`                | `product/viewer/standalone/agent/stopped`            | Variant  | A turn that Mokly stopped at the 2-hour limit, with the note that says so                                                                                                                                   |
| `product/viewer/standalone/agent/stopped/minutes`                   | `product/viewer/standalone/agent/stopped`            | Variant  | A turn that Mokly stopped when the session minutes ran out: its note, Paused, and the Team spent notice in the composer's place                                                                             |
| `product/viewer/standalone/agent/stopped/credits`                   | `product/viewer/standalone/agent/stopped`            | Variant  | A turn that Mokly stopped when the Mokly credits ran out: its note, and Connect Claude with the owner's Open billing in its place                                                                           |
| `product/viewer/standalone/agent/reader`                            | `product/viewer/standalone/agent`                    | Screen   | Another member's session that the reader follows: no composer, and the line that names its starter                                                                                                          |
| `product/viewer/standalone/agent/reviewer`                          | `product/viewer/standalone/agent`                    | Screen   | A reviewer's Agent tab: no + in the bar or the row, no Open pull request and no composer                                                                                                                    |
| `product/viewer/standalone/agent/reviewer/no-sessions`              | `product/viewer/standalone/agent/reviewer`           | Variant  | A reviewer's tab on a branch that Mokly did not make: the empty state, with no composer                                                                                                                     |
| `product/viewer/standalone/agent/no-login`                          | `product/viewer/standalone/agent`                    | Screen   | No login for the next turn on Free, with the trial credit used: the notice in the composer's place, with Connect Claude                                                                                     |
| `product/viewer/standalone/agent/sign-in`                           | `product/viewer/standalone/agent`                    | Screen   | A GitHub token that Mokly cannot use: the notice in the composer's place says that the sign-in has ended, with Sign in with GitHub, and the branch line offers no Open pull request                         |
| `product/viewer/standalone/agent/sign-in/reader`                    | `product/viewer/standalone/agent/sign-in`            | Variant  | The same token in another member's session: the sign-in notice over the line that names the starter                                                                                                         |
| `product/viewer/standalone/agent/refused`                           | `product/viewer/standalone/agent`                    | Screen   | A turn that skipped the starter's refused login: the line over the composer names that login, with Replace                                                                                                  |
| `product/viewer/standalone/agent/refused/workspace`                 | `product/viewer/standalone/agent/refused`            | Variant  | A turn on Mokly credits that skipped the workspace's refused login: the line, with no Replace, over the credit line                                                                                         |
| `product/viewer/standalone/agent/no-github`                         | `product/viewer/standalone/agent`                    | Screen   | The viewer of a member with no connected GitHub account: no + in the bar and no Agent tab                                                                                                                   |
| `product/viewer/standalone/agent/plan`                              | `product/viewer/standalone/agent`                    | Screen   | A private project on Free: no + in the bar, and the Team card with the owner's Open billing                                                                                                                 |
| `product/viewer/standalone/agent/plan/reader`                       | `product/viewer/standalone/agent/plan`               | Variant  | The same card read by a member, with the sentence to ask an owner                                                                                                                                           |
| `product/viewer/standalone/agent/credits`                           | `product/viewer/standalone/agent`                    | Screen   | A Team turn on Mokly credits, with the credit line that names the day the period renews                                                                                                                     |
| `product/viewer/standalone/agent/credits/low`                       | `product/viewer/standalone/agent/credits`            | Variant  | A tenth or less of the period's Mokly credits left, in the warning ink                                                                                                                                      |
| `product/viewer/standalone/agent/credits/spent`                     | `product/viewer/standalone/agent/credits`            | Screen   | A Free workspace that used its session minutes: Paused, when sessions resume, and Upgrade to Team                                                                                                           |
| `product/viewer/standalone/agent/credits/spent/reader`              | `product/viewer/standalone/agent/credits/spent`      | Variant  | The same notice read by a member who is not an owner: no Upgrade to Team, and the sentence that asks an owner                                                                                               |
| `product/viewer/standalone/agent/credits/team-spent`                | `product/viewer/standalone/agent/credits`            | Screen   | A Team workspace that used its session minutes with no overage room: Paused, the renewal day, and Open billing                                                                                              |
| `product/viewer/standalone/agent/credits/team-spent/reader`         | `product/viewer/standalone/agent/credits/team-spent` | Variant  | The same notice read by a member who is not an owner: no Open billing, and the sentence that asks an owner                                                                                                  |
| `product/viewer/standalone/agent/credits/overage`                   | `product/viewer/standalone/agent/credits`            | Variant  | A Team workspace on overage, in the warning ink                                                                                                                                                             |
| `product/viewer/standalone/agent/credits/limit`                     | `product/viewer/standalone/agent/credits`            | Screen   | A Team workspace at its overage limit until the period renews: Connect Claude, and an owner's Open billing                                                                                                  |
| `product/viewer/standalone/agent/credits/limit/reader`              | `product/viewer/standalone/agent/credits/limit`      | Variant  | The same notice read by a member who is not an owner: Connect Claude alone                                                                                                                                  |
| `product/viewer/standalone/agent/credits/trial`                     | `product/viewer/standalone/agent/credits`            | Variant  | A Free turn on the member's own trial credit                                                                                                                                                                |
