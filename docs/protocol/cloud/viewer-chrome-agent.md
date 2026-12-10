# Viewer Chrome: Agents Panel

Status: The stage shows no live screens, and the log shows no turns. The [session screens milestone](../../../plans/agents-panel.md#milestone-12-session-screens) adds the live stage, with what it and its tag row show while the link of a running sandbox is offline, and so the sheet that opens on a phone after Create, once the new branch shows its screens. The [turns milestone](../../../plans/agents-panel.md#milestone-11-turns) adds the turns of the log and the model and effort of each message. The [agents panel milestone](../../../plans/agents-panel.md#milestone-13-agents-panel) adds the line for a skipped login. The [credit line milestone](../../../plans/agents-panel.md#milestone-62-agent-branches-in-the-selector-and-the-credit-line) adds the agent branches of the branch selector and the credit line over the composer.

This is the agents panel sub-contract of [Viewer chrome](./viewer-chrome.md):
the + beside the branch selector, the New branch dialog, the Agent tab of the
viewer's right panel, and the live stage. [Agent sessions](./agent-sessions.md)
owns what the panel shows and does.

## New Branch

- A + joined to the right of the branch selector opens the New branch dialog.
  Its accessible name and its tooltip are "New branch". It is a panel trigger,
  as [Viewer chrome](./viewer-chrome.md#slot-inventory) says. The + stays
  joined to the branch selector also in the compact bar of a phone.
- The cloud's own bar, which shows while a branch has no ready publication,
  also draws the + joined to its branch selector, because a start needs no
  publication.
- The + shows only to a reader who can start an agent branch: an owner,
  admin or member who has a connected GitHub account, on a project whose
  `repositoryConnected` is true, as [Roles](./agent-sessions.md#roles) says.
  A private project of a Free workspace shows no +, as
  [Limits](./agent-sessions.md#limits) says. For every other reader, the
  branch selector stands alone.
- Decision: a + beside the branch selector, rather than an Agent control in
  the bar, because each agent branch starts from a branch. The Agent tab
  holds the sessions of the shown branch.
- The dialog's top row holds the branch control, then "→ new branch {name}"
  with the proposed name of the new branch, then the project's name at the
  row's end. The app reads the proposed name when the dialog opens, as
  [Branch names](./agent-sessions-names-and-tabs.md#branch-names) says.
- The dialog's field takes the first message. It says "Message Claude", as
  the composer of the Agent tab does. The dialog's foot holds the attach
  clip, named "Attach files", the model menu and the filled **Create**, which
  sends the message.
- As in the composer, a press on the dialog's clip opens a small popover that
  says "Coming soon". The clip attaches nothing.
- On a phone, the dialog is a bottom sheet with **Close**.
- While the workspace gets no new sandbox time, the + still opens the dialog.
  The dialog keeps its top row, and the spent notice of
  [Agent usage](./agent-usage-notices.md#the-spent-notice) stands in place of its
  field and its foot.
- A start that the [limit of two](./agent-sessions-sandbox.md#the-limit-of-two)
  refuses reports its cause by the
  [Write failure](./folio-chrome.md#compositions) rule, with the dialog's field
  and foot as the control, as the Agent tab reports a refused message: the
  rows of the running branches above, the cause directly above the field, and
  Details beneath. The field keeps the message, and Create reads Try again.
- The branch control names the start branch: the shown branch, until the
  reader picks another. A press on it opens the Start from list.
- The Start from list has a search field, "Search branches". Then come the
  shown branch with "This branch", the default branch with "Default", and the
  other branches, newest commit first, each with the time since its newest
  commit, such as "40m", "2h" or "1d". A branch with no commit date comes
  last and shows no time. A check marks the picked branch.
- When the shown branch is the default branch, the list shows one row for it,
  with "Default" and the check.
- When the bar names no branch of the repository, such as on a pull request
  from a fork, on "This build" or on "This project", the start branch is the
  default branch, and the list has no "This branch" row.
- The Start from list takes its branches from the
  [start branches route](./agent-sessions-routes.md). The search field
  searches through that route.
- Decision: Start from only in the New branch dialog, because the branch
  selector switches the shown branch, and the Agent tab shows the sessions of
  that branch.
- After Create, the viewer shows the new branch, and the Agent tab shows its
  first session. On a phone, the right panel's sheet then opens on the Agent
  tab, so that the reader sees the session start.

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
- The tab shows the sessions of the shown branch. The bar's branch selector
  lists every agent branch of the project, also one that is not on GitHub
  yet. Reason: other members read its sessions there.
- When the API cannot use the GitHub token of a reader who can start an agent
  branch, the tab and the New branch dialog show the sign-in notice, as
  [Roles](./agent-sessions.md#roles) says. It says "Your GitHub sign-in has
  ended", with **Sign in with GitHub**. In a session that the reader runs, and
  in a draft tab, it takes the composer's place. On a branch that Mokly did
  not make, it takes the place of the composer and of its line "Starts a new
  branch from {branch}", because that line says what the composer's message
  does. In the New branch dialog, it stands in place of the field and the
  foot, as the spent notice does. In a
  session that another member runs, it stands over the line
  "{starter} runs this session.". Reason: that reader still adds sessions and
  opens the pull request with the token.
- The tab's head is the tab row: one tab for each session that the reader has
  not hidden, with a chat icon and the session's title or "Untitled". Only the
  shown tab draws its ×, but not a draft that is the row's only tab. At the
  row's end stand + ("New session") and the session history ("Session history").
- The + of the row opens a draft tab, "Untitled", on the same branch, or moves
  the focus to the draft's field while the draft tab shows. The draft's body
  says "New session" and "Claude works on {branch}, in the same sandbox as the
  other sessions of this branch." Its first message starts the session.
- The session history lists every session of the branch, newest first, with
  its starter. A hidden session also says Hidden, and a press on it shows its
  tab again.
- The tab row is the control of the × and of the history's writes, by the
  [Write in progress and Write failure](./folio-chrome.md#compositions) rules.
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
  [pull request route](./agent-sessions-routes.md) answers, a new one or the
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
- A press on a file's chip opens that file's diff inline, under the turn.
  Reason: the log then keeps each diff beside its turn.
- While a turn runs, its group is open. It lists the steps, such as
  "Read {path}" and "Editing {path}", and it ends with "Working" and the time.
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

- On an agent branch, the publication pill names the branch. It says
  Starting while the sandbox starts, resumes or starts again, until serve is
  ready. It says Live while the stage shows the live screens, and Paused
  while the sandbox is paused or lost, also beside a build card of the
  branch. Reason: the pill says what the stage shows.
- While the link of a `running` sandbox is offline, the pill says Starting in
  place of Live, and the stage keeps what it shows until the link is back or
  the sandbox is lost. Reason: the link of a running sandbox comes back within
  about 90 seconds after a deploy or a resume, and Starting already means
  "until serve is ready". A switch to the newest publication would flash at
  each reconnect.
- Paused shows the short SHA of the publication on the stage. Starting and
  Live show no short SHA, because the live screens that they announce have
  no commit of their own.
- While the stage shows the live screens, its tag row adds Live.
- While the link of a `running` sandbox is offline, the stage's tag row drops
  Live, also while the stage keeps the live screens. Reason: Live says that
  the screens follow the sandbox, and they do not while the link is offline.
- While the first sandbox of a branch starts, the stage keeps the start
  branch's screens, dimmed, with the note "Screens of {start branch} until
  the live screens start". Once serve is ready, the stage shows the live
  screens.
- While the sandbox is paused or lost, the stage shows the newest publication
  of the agent branch, or of its start branch when the agent branch has
  none. Reason: such a sandbox serves no screens, and the branch's own
  publication is its newest pushed state.
- When a paused or lost sandbox resumes or starts again, the stage keeps
  that publication until serve is ready, and then shows the live screens.
