# Viewer Chrome: New Branch

Status: A pointer press in the Start from list still moves the focus out of its search, until the follow-up item for a press in the list (`plans/follow-ups/start-from-press-drops-search-focus.md`) keeps the focus there. After a failed read, a typed search still turns the branch control into its placeholder, so the control does not say "Start from" and Escape finds no control to focus, until the follow-up item for the branch control (`plans/follow-ups/new-branch-control-loses-focus-after-wait.md`) keeps the control. The dialog reads the model list through a route that Milestone 10 (`plans/codex-sessions.md#milestone-10-private-model-list-favourites-and-start-routes`) of the Codex sessions plan of the private repository `mokly-ai/mokly-cloud` serves. Until then the dialog shows no model menu, and its field says "Message Claude".

This is the New branch sub-contract of
[Viewer chrome: agents panel](./viewer-chrome-agent.md#new-branch): the +
beside the branch selector and the New branch dialog that it opens.

## The + And The Dialog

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
- The + and its waiting form show only where the
  [configuration answer](./rest-api-surface.md#configuration-answer) says
  `agentLogins: true` and `branchSandboxes: true`. The app reads that answer
  as [Viewer address state](./viewer-address-state.md#entry-and-resolution)
  says. While the answer is pending, the + waits by the
  [Wait](./folio-chrome.md#compositions) rule, also in the route's wait, for
  a reader who can still turn out to start a branch. Where the answer runs
  agents, the + waits by the same rule while a read that decides it runs:
  the session read, the project read or the workspace read. A deployment
  whose answer is off, or whose read of the answer failed, shows no + and no
  placeholder.
- Decision: a + beside the branch selector, rather than an Agent control in
  the bar, because each agent branch starts from a branch. The Agent tab
  holds the sessions of the shown branch.
- The dialog's top row holds the branch control, then "→ new branch {name}"
  with the proposed name of the new branch, then the project's name at the
  row's end. The app reads the proposed name when the dialog opens, as
  [Branch names](./agent-sessions-names-and-tabs.md#branch-names) says.
- While the dialog reads the proposed name and the start branches, the
  branch control draws its placeholder form and the name a bar. The field and
  the foot stay ready. A failed read of the name shows "new branch" alone.
- The dialog's field takes the first message. It says "Message {agent}", with
  the agent of the dialog's model in place of {agent}, as the composer of a
  draft does. The dialog's foot holds the attach clip, named "Attach files",
  the model menu and the filled **Create**, which sends the message.
- Enter in the field presses Create. Shift+Enter starts a new line, as in the
  Agent tab's composer.
- The dialog's [model menu](./viewer-chrome-agent-model-menu.md) is the menu
  of a draft. It starts at the default choice, and no row opens a new
  session. A pick of a model of either agent gives the branch's first session
  the agent of that model, as
  [Agent sessions: routes](./agent-sessions-routes.md) says. Decision: the
  model of the first message chooses the agent, rather than an agent control
  of the dialog for every session of the branch, because sessions of both
  agents share one branch (Codex sessions decision 3 A).
- Create is disabled while the name's read runs and while no start branch is
  known. It is also disabled while the field is blank, that is, empty or only
  white space, as the [route's rule](./agent-sessions-routes.md) says.
  Create's Try again follows the same rule, because it sends the field's
  message.
- While the start runs, Create says "Creating…" with the busy spinner, by the
  [Write in progress](./folio-chrome.md#compositions) rule. A screen reader
  hears "Creating the branch". The field keeps the message, disabled.
- A start owns the model choice that it sends, as a send of the Agent tab
  does. A pick while the start runs changes the dialog's choice, not the
  start's. A refusal names the agent of the start that it refused, so the
  [no-login notice](./agent-logins-notices.md#the-no-login-notice) after a
  Codex start offers Connect Codex, also when the reader picked a Claude
  model while it ran. After a refusal, the dialog shows the start's choice
  again, unless the reader picked another while it ran.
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
  reader picks another. With no start branch after a failed read, it says
  "Start from" alone, also while the list's Try again reads again. A press on
  it opens the Start from list.
- The Start from list has a search field, "Search branches". Then come the
  shown branch with "This branch", during a search only when its name holds
  the text, the default branch with "Default", and the other branches, each
  with the time since its newest commit, such as "40m", "2h" or "1d". A branch
  with no commit date shows no time. A check marks the picked branch.
- When the shown branch is the default branch, the list shows one row for it,
  with "Default" and the check.
- When the bar names no branch of the repository, such as on a pull request
  from a fork, on "This build" or on "This project", the start branch is the
  default branch, and the list has no "This branch" row.
- The Start from list takes its branches, in their order, from the
  [start branches route](./agent-sessions-routes.md). The search field
  searches through that route.
- While a search or Try again reads, the search keeps the focus and the typed
  text, and the list draws one placeholder row. Each read of the branches is
  named "Reading the branches" for screen readers only. After a failed read,
  the list starts with the cause, "The branches couldn’t load", as an alert.
  Try again is the list's one row and its active row, with the focus in the
  search.
- Decision: Start from only in the New branch dialog, because the branch
  selector switches the shown branch, and the Agent tab shows the sessions of
  that branch.
- After Create, or after the first message of a draft on a branch that Mokly
  did not make, the viewer shows the new branch with the reader's screen,
  view, viewport, scheme, search and tags, and the Agent tab shows its first
  session. Reason: the reader asks for a change to the screen on the stage.
  On a phone, once the new branch shows an entry, the right panel's sheet
  opens on the Agent tab, so that the reader sees the session start. A start
  onto a screen that the new catalogue lacks shows "Item not found", and a
  start from the catalogue's home shows the new branch's home. Neither has a
  right panel, so the Agent tab opens when the reader opens an entry.
