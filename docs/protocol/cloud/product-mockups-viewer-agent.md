# Product Mockups: Agents Panel

This inventory is part of [Product mockups: viewer](./product-mockups-viewer.md).
It lists the drawings of the agents panel of [Agent sessions](./agent-sessions.md).
Its paths match the current source and generated catalogue.

## Agents Panel

The panel is drawn ahead of the application. Each drawing is the ready viewer
of `product/viewer/standalone` with Agent in its bar and the right panel open on
the Agent tab, after Inspect and Changes. On desktop the right panel floats over
the canvas's edge, as it does for Inspect, so the canvas keeps its room. On a
phone the tab opens in the panel's bottom sheet, and while the sheet is closed
the dock names the Agent tab. Agent in the bar only opens the right panel on
the Agent tab, and it is pressed while the tab shows. Every ready viewer drawing
lists the tab. The tab's head offers End session on a live session, because
each drawn reader of a session is its starter or an owner. The composer holds
the message field and Send, or Stop while a turn runs.
[Viewer chrome: agents panel](./viewer-chrome-agent.md) holds the
rules of the control and the panel. The screen modules are the `agent-*.tsx`
modules under `src/screens/product/viewer/`, and the entries sit in
`src/entries/product/viewer/standalone/agent/`. A drawing with a session open
shows the session's screens on the stage, and its pill says Session. The
drawings of Free sessions use a public project, because a private project on
Free starts no session. The flow `flows/product-agent` steps from the ready
viewer through the Agent tab with no session, a ready session and a working
turn to the finished turn.

| Path                              | Canonical content and action                                       | Empty / missing data                                                       | Error recovery             |
| --------------------------------- | ------------------------------------------------------------------ | -------------------------------------------------------------------------- | -------------------------- |
| `product/viewer/standalone/agent` | A session after a turn: the log with two diffs, the reply, Publish | No session open: the choice of agent, Start session, the branch's sessions | The turn failed; Try again |

The loading state of `product/viewer/standalone/agent` is the first step of a
start, with the composer waiting. Every other situation is a variant or a
screen beside it, as the
[hierarchy rule](./product-mockups.md#hierarchy-and-composition) decides:

| Path                                                   | Belongs to                                      | Drawn as | What it draws                                                                                                                                                 |
| ------------------------------------------------------ | ----------------------------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `product/viewer/standalone/agent/working`              | `product/viewer/standalone/agent`               | Variant  | A turn that runs: its steps, the streamed reply, and Stop in Send's place                                                                                     |
| `product/viewer/standalone/agent/installing`           | `product/viewer/standalone/agent`               | Screen   | The second step of a start, Install dependencies, with the composer waiting                                                                                   |
| `product/viewer/standalone/agent/ready`                | `product/viewer/standalone/agent`               | Screen   | A session ready for its first message, with its start commit                                                                                                  |
| `product/viewer/standalone/agent/ready/closed`         | `product/viewer/standalone/agent/ready`         | Variant  | The same session on a phone with the sheet closed: the dock names the Agent tab, which opens the sheet again                                                  |
| `product/viewer/standalone/agent/stopped`              | `product/viewer/standalone/agent`               | Screen   | A turn that the starter stopped, with the reply as far as it went                                                                                             |
| `product/viewer/standalone/agent/stopped/time-limit`   | `product/viewer/standalone/agent/stopped`       | Variant  | A turn that Mokly stopped at the 2-hour limit, with the note that says so                                                                                     |
| `product/viewer/standalone/agent/ended`                | `product/viewer/standalone/agent`               | Screen   | A session that its starter ended: the log stays, the notice offers a new session, and Publish still commits the change, while the stage shows the publication |
| `product/viewer/standalone/agent/ended/idle`           | `product/viewer/standalone/agent/ended`         | Variant  | The same end after 30 minutes with no turn and no one in the panel                                                                                            |
| `product/viewer/standalone/agent/ended/owner`          | `product/viewer/standalone/agent/ended`         | Variant  | The starter reads the end that an owner made, which names the owner                                                                                           |
| `product/viewer/standalone/agent/update`               | `product/viewer/standalone/agent`               | Screen   | Update session as a turn: the change moved onto the new commit, the overlap that the agent resolved with its diff, and Publish ready                          |
| `product/viewer/standalone/agent/update/running`       | `product/viewer/standalone/agent/update`        | Variant  | The update's turn while it runs, with Stop in Send's place                                                                                                    |
| `product/viewer/standalone/agent/lost`                 | `product/viewer/standalone/agent`               | Screen   | A session whose sandbox was lost: the log stays, with Start a new session                                                                                     |
| `product/viewer/standalone/agent/no-login`             | `product/viewer/standalone/agent`               | Screen   | No login for the next turn on Free, with the trial credit used: Connect Claude in the composer's place                                                        |
| `product/viewer/standalone/agent/reader`               | `product/viewer/standalone/agent`               | Screen   | Another member's session that an owner follows, with no composer and with End session                                                                         |
| `product/viewer/standalone/agent/reviewer`             | `product/viewer/standalone/agent`               | Screen   | A reviewer's panel, which lists the branch's sessions and starts none                                                                                         |
| `product/viewer/standalone/agent/publish`              | `product/viewer/standalone/agent`               | Screen   | The commit that Publish made, in the log with View commit                                                                                                     |
| `product/viewer/standalone/agent/publish/pull-request` | `product/viewer/standalone/agent/publish`       | Variant  | The pull request that Publish opened on the default branch, with View pull request                                                                            |
| `product/viewer/standalone/agent/publish/moved`        | `product/viewer/standalone/agent/publish`       | Variant  | Publish refused because the branch has new commits, with Update session                                                                                       |
| `product/viewer/standalone/agent/publish/protected`    | `product/viewer/standalone/agent/publish`       | Variant  | A commit that GitHub refused on a protected branch, with Open pull request                                                                                    |
| `product/viewer/standalone/agent/publish/permission`   | `product/viewer/standalone/agent/publish`       | Variant  | The App cannot write to the repository: the write failure, with the permission's page on GitHub                                                               |
| `product/viewer/standalone/agent/publishing`           | `product/viewer/standalone/agent`               | Screen   | Publish busy with Publishing… on the default branch, with the line that it opens a pull request                                                               |
| `product/viewer/standalone/agent/plan`                 | `product/viewer/standalone/agent`               | Screen   | A private project on Free: the Team card with the owner's Open billing                                                                                        |
| `product/viewer/standalone/agent/plan/reader`          | `product/viewer/standalone/agent/plan`          | Variant  | The same card read by a member, with the sentence to ask an owner                                                                                             |
| `product/viewer/standalone/agent/fork`                 | `product/viewer/standalone/agent`               | Screen   | A pull request from a fork, where no session starts, with Choose another branch                                                                               |
| `product/viewer/standalone/agent/running-limit`        | `product/viewer/standalone/agent`               | Screen   | A start that the limit of two running sessions refuses, with the running sessions to open                                                                     |
| `product/viewer/standalone/agent/credits`              | `product/viewer/standalone/agent`               | Screen   | A Team turn on Mokly credits, with the credit line over the composer                                                                                          |
| `product/viewer/standalone/agent/credits/low`          | `product/viewer/standalone/agent/credits`       | Variant  | A tenth or less of the month's Mokly credits left, in the warning ink                                                                                         |
| `product/viewer/standalone/agent/credits/spent`        | `product/viewer/standalone/agent/credits`       | Screen   | A Free workspace that used its session minutes: when sessions resume, with Upgrade to Team                                                                    |
| `product/viewer/standalone/agent/credits/spent/reader` | `product/viewer/standalone/agent/credits/spent` | Variant  | The same notice read by a member who is not an owner: no Upgrade to Team, and the sentence that asks an owner                                                 |
| `product/viewer/standalone/agent/credits/overage`      | `product/viewer/standalone/agent/credits`       | Variant  | A Team workspace on overage, in the warning ink                                                                                                               |
| `product/viewer/standalone/agent/credits/limit`        | `product/viewer/standalone/agent/credits`       | Screen   | A Team workspace that spent its Mokly credits and its overage limit: Connect Claude, and an owner's Open billing                                              |
| `product/viewer/standalone/agent/credits/limit/reader` | `product/viewer/standalone/agent/credits/limit` | Variant  | The same notice read by a member who is not an owner: Connect Claude alone                                                                                    |
| `product/viewer/standalone/agent/credits/trial`        | `product/viewer/standalone/agent/credits`       | Variant  | A Free turn on the member's own trial credit                                                                                                                  |
