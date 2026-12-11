# Viewer Chrome: Agents Panel

This is the agents panel sub-contract of [Viewer chrome](./viewer-chrome.md):
the + beside the branch selector, the New branch dialog, the agent branches of
the branch selector, the Agent tab of the viewer's right panel, and the live
stage. [Agent sessions](./agent-sessions.md) owns what the panel shows and
does.

## New Branch

[Viewer chrome: New branch](./viewer-chrome-new-branch.md) defines the +
beside the branch selector and the New branch dialog.

## The Branch Selector

- The bar's branch selector lists every agent branch of the project, also one
  that is not on GitHub yet. Reason: other members read its sessions there.
- Each agent branch is one row of the Branches group, in the group's order by
  name after the default branch. Its row takes the place of the row that the
  branch list gives for its name.
- An agent branch's row says what the pill says of the branch's sandbox at
  the branch's address, Live, Starting or Paused, with the pill's dot. It
  shows no short SHA, because the list gives no publication of the stage.
- The row says Current only at the branch's own address. On a saved
  publication or a build of the branch, the row is a link to the branch's
  address. Reason: only that address shows the branch's live screens.
- A press on the row opens the branch's address. While the Agent tab is
  current, it stays current there once the branch's viewer shows an entry,
  with no sheet opened on a phone. Reason: a reader who follows sessions keeps
  the sessions in view. From any other tab, and on every other row, the new
  viewer opens on its own first tab.
- Decision: only the Agent tab carries over, rather than every tab, because
  Browse, Inspect and Changes keep the viewer's own rule for a new viewer.
- When the read of the agent branches fails, the branch selector lists the
  branches and the pull requests as it does on a project without agent
  branches. Decision: the other rows stay, rather than the failure of the
  whole selector, because every reader uses the selector, and a reader without
  member access cannot read the agent branches.

## The Agent Tab

- The agents panel is the Agent tab of the viewer's right panel. It is the
  package's [host tab](../mokly-viewer-api.md#host-tab), which the strip lists
  last, after Browse, Inspect and Changes.
- A reader with member access and a connected GitHub account has the tab, on a
  project whose `repositoryConnected` is true, as
  [Roles](./agent-sessions.md#roles) says.
- Decision: a tab of the right panel, rather than a 360px panel beside the
  stage, a right panel that closes while a panel beside the stage is open, or
  a panel that collapses the catalogue. The canvas then keeps its room, and
  Inspect and the agent never show at once.
- While the Agent tab shows, the right panel is 440px wide in place of 312px.
  Below 73.75rem, where the package's right panel is 284px, it is 412px wide.
  Reason: the tab stays 128px wider than Inspect at every width.
- The tab shows the sessions of the shown branch. The
  [branch selector](#the-branch-selector) lists every agent branch of the
  project.
- While the tab reads the shown branch, it shows only its state part in its
  placeholder form, centred in the body, titled "Reading the agent branch".
  The pill and the stage keep the branch's publication until the read answers.
- Decision: the wait draws only the state part, rather than the
  [Wait](./folio-chrome.md#compositions) rule's most common form, the tab row,
  branch line, log and composer as placeholders. Reason: every part depends on
  the answer, as a branch that Mokly did not make has no tab row, and the Team
  card has no composer. The state part is the body of the other answers.
- A failed read of the branch is an alert, "The agent branch couldn’t load",
  with Try again and Details, centred where the state part stands.
- When the API cannot use the GitHub token of a reader who can start an agent
  branch, the tab and the New branch dialog show the sign-in notice, as
  [Roles](./agent-sessions.md#roles) says. It says "Your GitHub sign-in has
  ended", with **Sign in with GitHub**. In a session that the reader runs, and
  in a draft tab, it takes the composer's place. On a branch that Mokly did
  not make, it takes the place of the composer and of its line "Starts a new
  branch from {branch}", because that line says what the composer's message
  does. In the New branch dialog, it stands in place of the field and the
  foot, as the spent notice does. In a session that another member runs, it
  stands over the line "{starter} runs this session.". Reason: that reader
  still adds sessions and opens the pull request with the token.
- The tab's head is the tab row: one tab for each session that the reader has
  not hidden, with a chat icon and the session's title or "Untitled". Only the
  shown tab draws its ×, but not a draft that is the row's only tab. At the
  row's end stand + ("New session") and the session history ("Session history").
- The tab opens on the newest session that the reader has not hidden. With
  every tab hidden, a reader who can start gets the draft as the only tab. A
  reader who cannot start, such as a reviewer, gets a row with only the
  session history, and an empty body.
- The + of the row opens a draft tab, "Untitled", on the same branch, or moves
  the focus to the draft's field while the draft tab shows. The draft's body
  says "New session" and "Claude works on {branch}, in the same sandbox as the
  other sessions of this branch." Its first message starts the session.
- The session history lists every session of the branch, newest first, with
  its starter. A hidden session also says Hidden, and a press on it shows its
  tab again.
- The tab row is the control of the × and of the history's writes, by the
  [Write in progress and Write failure](./folio-chrome.md#compositions) rules.
  Screen readers hear a hide as "Closing the tab", a show as "Showing the tab".
- Under the tab row, the branch line says "From {start branch}" at its start.
  Its end gives the branch's commits: "No commits yet", "1 commit" or
  "{n} commits". The commits and what the line offers of the pull request
  stand on their own row under the start branch, at the line's end. Reason:
  no change of their words, such as Open pull request's working word, moves
  them or the log. The line never shortens the start branch's name, and a
  name wider than the line wraps. Reason: a phone shows no tooltip. Once the branch is on GitHub, **Open pull request** follows,
  as a secondary button. While the branch has an open pull request,
  "Pull request #{number}" takes its place and links to it. After a press,
  the line links the pull request that the
  [pull request route](./agent-sessions-pull-request-route.md) answers, a new one or the
  one that is open.
- While the request of a press runs, Open pull request keeps its place and
  says "Opening…" with the busy spinner, by the
  [Write in progress](./folio-chrome.md#compositions) rule. It refuses a
  second press, and a screen reader hears "Opening the pull request".
- A refused press reports its cause by the
  [Write failure](./folio-chrome.md#compositions) rule, with the whole branch
  line as the control: the cause directly above the branch line, announced as
  an alert, and Details with the request reference beneath it.
  - `pull-request-no-commits`: "This branch has no new commits on GitHub. Ask
    Claude to push a change."
  - `start-branch-missing`: "The start branch is no longer on GitHub. Restore
    it to open the pull request."
  - `permission-denied` and every other reason say the shared copy of their
    reason, as [Web API client](./web-api-client.md#api-client) says.
  - Open pull request keeps its label after `pull-request-no-commits`,
    `start-branch-missing` and `permission-denied`, and reads Try again after
    a reason that the same press can overcome, such as `unavailable`.
- `github-sign-in-required` takes the link exception of Write failure: one
  line directly above the branch line, announced as an alert, says "Sign in
  with GitHub again to open the pull request.", and its words "Sign in with
  GitHub" link to the GitHub sign-in. It has no Details.
- The cause stays until the next press, or until the branch line links a pull
  request. The composer stays.
- Decision: the cause beside the branch line, rather than a notice in the
  composer's place, because a refusal stops only the pull request, any member
  who can add a session can press, and Write failure reports each refusal
  beside the control that made it.
- While the API cannot use the reader's GitHub token, the branch line offers
  no Open pull request, and the sign-in notice is the tab's one sign-in
  prompt. Reason: a press then can only fail.
- On a branch that Mokly did not make, the tab shows a draft: the composer,
  with the line "Starts a new branch from {branch}" above it. Its first
  message starts an agent branch from the shown branch. A reviewer's tab
  there says "No sessions on this branch", with no composer.
- The log shows the member's message, then the turn's steps as one group,
  "{n} tool calls, {m} messages", with the icons of its tools, then the reply.
  A finished turn ends with its time, such as "1m 48s", and a chip for each
  changed file with "+{added} −{removed}".
- The chip of a file with no added and no removed line, such as a changed
  binary file, shows no counts, so it does not read as a file with no change
  (call 2824). It is named by the file's name alone (call 2833).
- A press on a file's chip opens that file's diff inline, under the turn.
  Reason: the log then keeps each diff beside its turn.
- The diff is a region named by the file's path, with the path at its head
  over its lines. Each press that opens a diff reads it, because the diff is
  the file's diff now (call 2817).
- The lines are those of the patch's hunks, each with its mark, without the
  patch's head, the first hunk's head and the note that the file ends without
  a line feed (call 2831). Each later hunk starts with its head as a quiet
  line, so two distant edits do not read as one block (call 2836).
- The head counts the lines that the diff shows, "+{added} −{removed}", which
  can differ from the chip's counts after later edits (call 2818).
- While the read runs, the head says "Reading the diff…" in the place of the
  counts, and one line waits as a placeholder (call 2819).
- In place of the lines, with no counts and no control, the diff says
  (calls 2820 and 2839):

| Answer                                                  | Line                                                                 |
| ------------------------------------------------------- | -------------------------------------------------------------------- |
| A binary file                                           | "This is a binary file."                                             |
| A text file with no changed line, such as a mode change | "This change has no lines to show."                                  |
| `file-not-found`                                        | "This file is no longer on the branch."                              |
| `file-unavailable`                                      | "The sandbox couldn’t read this file."                               |
| `file-too-large`                                        | "This diff is too large to show."                                    |
| `agent-sandbox-paused`                                  | "The sandbox is paused. The next message resumes it."                |
| `agent-sandbox-lost`                                    | "This turn’s sandbox has ended, so its diff is no longer available." |

- Decision: no Try again on these lines, rather than one on each, because the
  same read gives the same answer until the file or the sandbox changes, and
  the next press on the chip reads again.
- `agent-runner-unavailable`, or a read that fails for another reason, is an
  alert in place of the lines, "The diff couldn’t load", with Details where
  Mokly answered. It offers Try again where the same read can pass, as after
  `agent-runner-unavailable` (call 2821), and not after `not-found` or
  `validation-failed`, which the same read meets again (call 2832).
- While a turn runs, its group is open. It lists the steps, such as
  "Read {path}" and "Editing {path}", and it ends with "Working" and the time.
- A subagent's thread stands in its turn's group where it started, under the
  step that started it, such as "Ran Agent", as a fold of its own. Its line
  shows the agent's icon, the subagent's description, or "Subagent" where it
  has none, and the count of its steps, such as "3 tool calls". A screen
  reader hears "Subagent:" before a description. Open, the thread lists its
  steps and then its reply (calls 2812 and 2813).
- The thread is read-only, so it holds no control. A subagent of a subagent
  stands in its parent's thread the same way.
- The events of a thread whose `subagent` event is not in the log show
  nothing, and neither does a subagent under such a thread, because only that
  event gives the thread's place and its line (call 2828).
- The thread is open while it runs and folds when it ends, as the turn's
  group does, and the reader can open or fold it. The turn's line counts the
  turn's own steps only (calls 2814 and 2815). Decision: a fold in the group,
  rather than an entry of the log after it, because the thread is the work
  of one step of the turn.
- A thread ends at its own end, or when the turn or the thread that holds it
  ends. Its last message then becomes its reply (call 2829).
- The thread's line wraps a long description rather than shorten it.
  Reason: a phone shows no tooltip (call 2816).
- While the sandbox starts, the log shows **Starting the sandbox** with its
  steps: "Created the branch {name}", "Cloning {repository}", "Installing
  dependencies" and "Starting live screens".
- The composer's field says "Message Claude", which names the field. While a
  turn runs, the field says "Steer Claude while it works", and **Stop** stands
  beside the send button. The send button is an up arrow named "Send".
- The composer stays ready while the sandbox starts, as
  [Messages](./agent-sessions-turns.md#messages) says.
- The composer's foot holds the attach clip and the model menu. The clip's
  accessible name and its tooltip are "Attach files".
- A press on the clip opens a small popover that says "Coming soon". The clip
  attaches nothing.
- Decision: no file attaches to a message in this version, rather than
  images only or any file, because the Mokly MCP server already shows the
  agent each screen, and an upload needs its own route, stored files and a
  folder for them in the sandbox. The clip stays, with its popover.
- The model menu offers the Claude models and efforts that the runner offers,
  with Opus at High first.
- Only a session's starter has its composer. A reviewer's tab has no + and no
  composer.
- The tab has no close control of its own: the reader leaves it through the
  strip, as for Inspect, and on a phone the sheet's own close control closes
  the sheet.
- The tab's body scrolls between the branch line and what stays under the
  body, from the top: the
  [line for a skipped login](./agent-logins.md#login-order), the
  [credit line](./agent-usage-notices.md#the-credit-line) and the composer. After
  a message that the [limit of two](./agent-sessions-sandbox.md#the-limit-of-two)
  refuses, that refusal stands around the composer, under the two lines. Its
  log is a region named "Conversation" that a keyboard reader can scroll.
- On a phone, the tab opens in the right panel's sheet. The sheet opens at its
  compact height, so that a strip of the stage stays visible while Claude
  changes the screens. It takes its expanded height only while a notice or a
  refusal takes the place of the reader's own composer or stands around it:
  the sign-in notice in the reader's own session or draft, a
  [spent notice](./agent-usage-notices.md#the-spent-notice), the
  [no-login notice](./agent-logins.md#login-order) and the refusal at the
  [limit of two](./agent-sessions-sandbox.md#the-limit-of-two). When that
  notice or refusal goes, the sheet takes its compact height again. The
  reader can still drag the sheet.
- The line "{starter} runs this session.", the sign-in notice over it in
  another member's session, the credit line, the line for a skipped login,
  the [Team card](./agent-sessions.md#limits) and "No sessions on this branch"
  keep the compact height. Reason: a line stops no message of the reader, and
  a reader who follows another member's turn needs the stage most.
- The line for a skipped login wraps where it must. While the sheet is closed
  on the Agent tab, the compact dock names the tab.
- While the Agent tab is current, a click on a frame selects the element, as
  in Inspect, and the Agent tab stays current, as the
  [canvas selection](../mokly-viewer-selection-canvas.md#clicks-by-tab) rules
  say for a host tab.

## The Live Stage

[Viewer chrome: live stage](./viewer-chrome-live-stage.md) defines what the
stage and the publication pill show on an agent branch.
