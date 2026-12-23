# Viewer Chrome: Agents Panel

Status: The clip still opens a popover that says "Coming soon", and the log shows no attachment. The private plan Message attachments (`plans/message-attachments.md` of `mokly-ai/mokly-cloud`) builds the attachments of the composer in Milestone 13 (`plans/message-attachments.md#milestone-13-the-composer`) and their chips in the log in Milestone 14 (`plans/message-attachments.md#milestone-14-chips-in-the-log`). The composer and the log show no context chip yet, until the private plan Agent selection context (`plans/agent-selection-context.md` of `mokly-ai/mokly-cloud`) adds it in Milestone 10 (`plans/agent-selection-context.md#milestone-10-the-chip-in-the-app`).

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
- An agent branch's row has no status dot and no line: no sandbox state and
  no short SHA, because the list gives no publication of the stage.
- The row says Current by the
  [Current row rule](./viewer-chrome-switcher.md#current-row) of every row.
  Only the branch's own address, or a project address that shows the branch,
  shows its live screens.
- A press on the row opens the branch's address. While the Agent tab is
  current, it stays current there once the branch's viewer shows an entry,
  with no sheet opened on a phone. Reason: a reader who follows sessions keeps
  the sessions in view. From any other tab, and on every other row, the new
  viewer opens on its own first tab.
- Decision: only the Agent tab carries over, rather than every tab, because
  Browse, Inspect and Changes keep the viewer's own rule for a new viewer.
- The branch selector reads the agent branches only where the
  [configuration answer](./rest-api-surface.md#configuration-answer) says
  `branchSandboxes: true`. Its rows wait for that answer, so no agent branch
  joins rows that the reader already sees. Where the answer says false, has
  no such field, or its read failed, the selector lists the branches and the
  pull requests as it does on a project without agent branches.
- When the read of the agent branches fails, the branch selector lists the
  branches and the pull requests as it does on a project without agent
  branches. Decision: the other rows stay, rather than the failure of the
  whole selector, because every reader uses the selector, and a reader without
  member access cannot read the agent branches.

## The Agent Tab

- The agents panel is the Agent tab of the viewer's right panel, a
  [host tab](../mokly-viewer-api.md#host-tab) that the strip lists last, after
  Browse, Inspect, Changes and [Comments](./screen-comments-viewer.md#the-comments-tab).
- A reader with member access and a connected GitHub account has the tab, on a
  project whose `repositoryConnected` is true, as
  [Roles](./agent-sessions.md#roles) says.
- Decision: a tab of the right panel, rather than a 360px panel beside the
  stage, a right panel that closes while a panel beside the stage is open, or
  a panel that collapses the catalogue. The canvas then keeps its room, and
  Inspect and the agent never show at once.
- The Agent tab keeps the right panel's width and its separator, as every
  tab does. Decision by Cal on 2026-12-16: the reader resizes the panel, not
  the tab, so a tab switch never changes the width.
- The tab shows the sessions of the shown branch. The
  [branch selector](#the-branch-selector) lists every agent branch of the
  project.
- While the tab reads the shown branch, it shows only its state part in its
  placeholder form, centred in the body, titled "Reading the agent branch".
  The pill and the stage keep the branch's publication until the read answers.
- Decision: the wait draws only the state part, rather than the
  [Wait](./folio-chrome.md#compositions) rule's most common form, the tab row,
  branch line, log and composer as placeholders. Reason: every part depends on
  the answer, as a branch with no sessions has no tab row, and the Team
  card has no composer. The state part is the body of the other answers.
- A failed read of the branch is an alert, "The agent branch couldn’t load",
  with Try again and Details, centred where the state part stands.
- When the API cannot use the GitHub token of a reader who can start an agent
  branch, the tab and the New branch dialog show the sign-in notice, as
  [Roles](./agent-sessions.md#roles) says. It says "Your GitHub sign-in has
  ended", with **Sign in with GitHub**. In a session that the reader runs, and
  in a draft tab, it takes the composer's place. On the default branch
  with no sessions, it takes the place of the composer and of its line
  "Starts a new branch from {branch}", because that line says what the
  composer's message does. In the New branch dialog, it stands in place of the field and the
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
- Below the tabs, the branch line starts with "From {start branch}". The
  full name wraps because phones have no tooltip. At the end, the count
  ("No commits yet", "1 commit" or "{n} commits") and pull request control
  share the name's row if they fit. Otherwise they wrap together below it.
  They reserve space for "No commits yet" beside Open pull request, up to
  the available width. Short names like `main` save a row in wider panels.
  Changes to the count or button text move neither the controls nor the log.
  Once the branch is on GitHub, **Open pull request** follows the count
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
- On a branch with no sessions, the tab shows a draft with the composer, as
  [Agent Branches](./agent-sessions.md#agent-branches) says. On the default
  branch, the line "Starts a new branch from {branch}" stands above it. A
  reviewer's tab there says "No sessions on this branch", with no composer.
- The log shows the member's message, its
  [context chip](./agent-sessions-context.md#the-log) and its
  [attachment chips](./agent-sessions-attachments.md#the-log), the group of
  steps with tool icons and "{n} tool calls, {m} messages", then the
  [Markdown reply](./viewer-chrome-agent-replies.md). A finished turn ends with
  its time, such as "1m 48s", and a "+{added} −{removed}" chip for each changed file.
- A turn that stopped or failed ends with its stop line or its failure. When
  it changed files, the same time and chips follow, and a press on a chip
  opens the diff as for a finished turn (call 2870).
- The chip of a file with no added and no removed line, such as a changed
  binary file, shows no counts, so it does not read as a file with no change
  (call 2824). It is named by the file's name alone (call 2833).
- A press on a file's chip opens that file's diff inline, under the turn, as
  [Viewer chrome: diffs](./viewer-chrome-agent-diffs.md) says. Reason: the log
  then keeps each diff beside its turn.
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
  ends. Its last message then becomes its reply (call 2829), also when tool
  calls came after it (call 2871).
- The thread's line wraps a long description rather than shorten it.
  Reason: a phone shows no tooltip (call 2816).
- While a message waits for its turn, as while the sandbox starts, the log ends
  with "Working" and the time since that message, which goes on in the turn.
  Decision: no steps of the start (Calum, 2026-12-22), rather than one start
  line or the message alone, so that the log looks the same until the reply.
- The composer's field says "Message Claude", which names the field. While a
  turn runs, the field says "Steer Claude while it works", and **Stop** stands
  beside the send button. The send button is an up arrow named "Send".
- Enter in the field sends, as Send does, and Shift+Enter starts a new line.
  The field draws no focus ring, because the composer's box frames it.
- Send is disabled while the field is empty or only white space, as the
  [route's rule](./agent-sessions-routes.md) says, while an attachment
  [holds it](./agent-sessions-attachments.md#the-composer), and while [agent messages are paused](./operator-switches.md#the-app).
  When Send reads [Try again](./agent-sessions-turns.md#ends-of-a-turn) and sends
  kept messages again, it stays enabled. Decision: a disabled Send, rather than a
  press that reports the blank field, because such a press can only fail.
- The composer stays ready while the sandbox starts, as
  [Messages](./agent-sessions-turns.md#messages) says.
- The composer's foot holds the attach clip and the model menu. The clip's
  accessible name and its tooltip are "Attach files". A press on the clip
  opens the file picker of the device.
  [Agent sessions: attachments](./agent-sessions-attachments.md#the-composer)
  owns the clip, the paste, the drop and the chips of the composer, after the
  [context chip](./agent-sessions-context.md#the-composer).
- The model menu offers the Claude models and efforts that the runner offers,
  with Opus at High first.
- Only a session's starter has its composer. A reviewer's tab has no + and no
  composer.
- The tab has no close control of its own: the reader leaves it through the
  strip, as for Inspect. On a phone, the sheet's close control closes it.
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
- The line for a skipped login wraps where it must. The compact dock names the
  Agent tab while the sheet is closed on it.
- While the Agent tab is current, a click on a frame selects as in Inspect,
  and the tab stays current, as the host tab rule of
  [canvas selection](../mokly-viewer-selection-canvas.md#clicks-by-tab) says.

## The Live Stage

[Viewer chrome: live stage](./viewer-chrome-live-stage.md) defines what the
stage and the publication pill show on an agent branch.
