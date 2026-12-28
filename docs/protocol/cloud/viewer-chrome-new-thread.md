# Viewer Chrome: New Thread

Status: The app still draws the New branch dialog. Milestone 7 of the threads plan (`plans/threads.md#milestone-7-new-thread-and-the-palette-in-the-app`) builds this page.

This is the New thread sub-contract of
[Viewer chrome: threads](./viewer-chrome-threads.md): the box that makes a
[thread](./threads.md) with its branch, and with a first message to Claude.

## Who Has It

- The + of the Threads panel, the New thread action of the command palette and
  the Agent tab of the default branch open the box.
- They show only to an owner, an admin or a member who has a connected GitHub
  account, on a project whose `repositoryConnected` is true, as
  [Roles](./agent-sessions.md#roles) says. A private project of a Free
  workspace has none of them, as [Limits](./agent-sessions.md#limits) says.
  The other readers with member access keep the panel without the +.
- They show only where the
  [configuration answer](./rest-api-surface.md#configuration-answer) says
  `agentLogins: true` and `branchSandboxes: true`. While that answer or a read
  that decides the + runs, the + waits by the
  [Wait](./folio-chrome.md#compositions) rule.

## The Box

- The box has the title first, named "Thread title", and then the message,
  "Message Claude (optional)". Decision: the title and the message together,
  rather than one of them first or a row in the panel (Calum, 2026-12-25).
- The foot holds the attach clip, the model menu, the start branch and the
  filled **Create thread**. A phone says **Create**.
- One of the title and the message is enough. Create thread is disabled while
  both are blank. It is also disabled while an attachment
  [holds it](./agent-sessions-attachments.md#the-composer), and while the box
  has attachments and a blank message.
- Enter in either field presses Create thread, and Shift+Enter in the message
  starts a new line.
- The clip, the paste, the drop and the chips follow
  [The Composer](./agent-sessions-attachments.md#the-composer) of attachments.
  The context chip of the stage under the box stands first, as
  [The Composer](./agent-sessions-context.md#the-composer) of the context
  says. The context goes only with a message.
- While the write runs, Create thread says "Creating…" with the busy spinner,
  both fields keep their text, disabled, and a screen reader hears "Creating
  the thread".
- Escape closes the box. On a phone, the box is a bottom sheet with **Close**.
- The box shows no branch name. Decision: no proposed name, because the words
  can come from the whole message and each proposal would cost a model call.

## The Start Branch

- The foot names the start branch, "from {branch}". It is the default branch
  until the reader picks another. Decision: the default branch, rather than
  the shown branch, because a new piece of work starts from `main`
  (Calum, 2026-12-25).
- A press on it opens the list Start from, with the search "Search branches".
  The list takes its branches, in their order, from the
  [start branches route](./agent-sessions-routes.md), and it searches through
  that route. A check marks the picked branch.
- While a search or Try again reads, the search keeps the focus and the typed
  text, and the list draws one placeholder row. A screen reader hears
  "Reading the branches".
- After a failed read, the list starts with "The branches couldn’t load", as
  an alert, and Try again is its one row.
- Escape in the list gives the focus back to the start branch.

## Refusals

- A refusal keeps the title and the message, and Create thread reads Try
  again. It reports its cause by the
  [Write failure](./folio-chrome.md#compositions) rule, directly above the
  message.
- `branch-refused` says "The branch couldn’t be created on GitHub."
- `start-branch-missing` says "The start branch is no longer on GitHub. Pick
  another branch."
- A message that the
  [limit of two](./agent-sessions-sandbox.md#the-limit-of-two) refuses shows
  the rows of the running branches above the cause, as the Agent tab does.
- While the workspace gets no new sandbox time, the
  [spent notice](./agent-usage-notices.md#the-spent-notice) takes the place of
  the message, and a title alone still makes a thread.
- While the operator
  [pauses agent messages](./operator-switches.md#the-app), the message shows
  the pause line. A title alone still makes a thread.
- While no login can run a turn, the
  [no-login notice](./agent-logins.md#login-order) takes the place of the
  message, and a title alone still makes a thread.
- When Mokly cannot use the reader's GitHub token, the sign-in notice takes
  the place of the fields, because Mokly can then make no branch.

## After Create

- The viewer opens the new thread's address with the reader's screen, view,
  viewport, scheme, search and tags.
- A thread with no message shows the screens of its start branch's commit, as
  the [ready target](./viewer-read-model.md#ready-target) gives them. Its
  Agent tab waits for the first message.
- A thread with a message shows its first session in the Agent tab. On a
  phone, the right panel's sheet opens on that tab once the thread shows an
  entry.
- A screen that the new thread's catalogue lacks shows "Item not found".
