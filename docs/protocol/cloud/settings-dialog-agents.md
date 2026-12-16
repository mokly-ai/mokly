# Agents Settings Panes

Status: Milestone 10 (`plans/codex-sessions.md#milestone-10-private-model-list-favourites-and-start-routes`) of the Codex sessions plan of the private repository `mokly-ai/mokly-cloud` serves the routes of the favourites and the model list. Until then, where the deployment runs branch sandboxes, the joint read of the `agents` pane fails, and the pane says "Agents couldn’t load".

The two Agents panes hold the [agent logins](./agent-logins.md): `agents` the
member's own, and `workspace-agents` the workspace's. They are panes of the
[settings dialog](./settings-dialog.md), which gives their sections and their
routes. The `agents` pane also holds the member's
[favourites](./agent-models.md#favourites).

## Logins

Each pane lists Claude, then Codex, under **Logins**. Each row has the kind of
its login and a three-dot menu with **Replace** and **Remove**, or "Not
connected" and **Connect**.
`agents` says "Your sessions use these first.", and `workspace-agents` says
"Members without a login of their own use these.".
Members and reviewers read `workspace-agents` with no Connect, Replace or
Remove, because the [settings dialog](./settings-dialog.md#sections-and-panes)
keeps credential actions from them.

## Favourites

- The `agents` pane holds a **Favourites** section under Logins. Its line
  says "The model menu lists these first, in this order.". The
  `workspace-agents` pane has no such section, because the favourites belong
  to the account.
- The section shows only where the
  [configuration answer](./rest-api-surface.md#configuration-answer) says
  `branchSandboxes: true`. Reason: elsewhere no session runs, so no model menu
  shows the favourites.
- The section is the only place that adds, orders and removes favourites.
  Decision: no row of the model menu adds a favourite, rather than an "Add to
  favourites" row, because the member sets up the favourites in advance, and
  such a row adds a line to each menu. Decision: the section stands in the
  `agents` pane, because Mokly has no pane of preferences.
- The section lists the favourites in the order of the menu. Each row has a
  handle, the picker of the favourite and ×. The handle moves the row by a
  drag or by the keyboard, and it is named "Reorder {favourite}", such as
  "Reorder Opus 5.5 High". × removes the favourite, and it is named "Remove
  {favourite}".
- The face of a row's picker shows the label of its model, its effort in the
  muted ink, and a chevron. It is named as the composer's face, such as
  "Model and effort: Opus 5.5, High". The picker opens the
  [model menu](./viewer-chrome-agent-model-menu.md#the-rows) with no
  favourites, All models then Effort, because the row sets one favourite.
- **Add a favourite** opens the list of every model of the list, in one group
  for each agent, as All models shows them. The list marks no model and has
  no efforts. A computer opens it below the button, and a phone in a sheet.
- A pick adds that model at the end of the list, at the
  [nearest effort](./agent-models.md#terms) of the model for the effort of the
  default choice. When that choice is already a favourite, the pick takes the
  nearest effort of the model that no favourite holds, lower efforts first.
  The keyboard's focus then moves to the picker of the new row.
- When no effort of the model is free, the pick adds nothing and saves
  nothing. A muted line under the list says "{model} is already a favourite at
  every effort.", with the label of the model in place of {model}, until the
  next pick or change. A screen reader reads the line out.
- Add a favourite is off while the list holds five. A muted line then says
  "The model menu shows five favourites at most. Remove one to add another.".
- With no favourite, the line "Add a favourite to show it first in the model
  menu." stands in place of the list, and Add a favourite is on.
- A [hidden favourite](./agent-models.md#hidden-favourites) shows greyed. A
  line under its row says "Hidden from the model menu, because {model ID} is
  no longer available.", with the model ID in code style. The line names the
  model ID, because the list gives no label for a model that it does not hold.
- A greyed row keeps its handle, its picker and ×. Its picker shows greyed,
  and it still works, so a pick of a model of the list shows the favourite in
  the menu again. Decision: a picker that works, rather than a picker that is
  off, because the member would then have to remove the favourite and add
  another to change it.
- A move, a removal and a pick in the picker of a row each save the whole list
  at once, through the [favourites route](./agent-models.md#routes).
- The section shows and sends the list that the route keeps: the first
  favourite of each model and effort, at most five. So a pick in the picker
  of a row of the choice of another row leaves one row. A row keeps its
  place and its focus while its choice changes.
- One save runs at a time. While it runs, the control that started it keeps
  its place with its working word and the busy spinner, by the
  [Write in progress](./folio-chrome.md#compositions) rule: Add a favourite
  says "Adding…", the picker of a row "Saving…", and the × of a removed row
  "Removing…". The removed row stays in its place, greyed. A moved row stays
  in its new place with "Saving…" beside its picker, because a handle has no
  words. Its handle keeps the focus and refuses a move until the save ends.
  The other handles are off. A screen reader hears the change once, such
  as "Removing GPT-6.2 Sol High". Every other control of the section is off
  until the save ends. Decision: one save at a time, rather than a queue of
  changes, because the pressed control then carries the wait, and each change
  starts from the list that the account saved.
- The saves belong to the signed-in member, not to one opening of the pane. A
  pane that opens while a save runs shows that save. A save that fails after
  the pane closed shows its failure when the pane opens again, until the next
  save.
- When a save fails, the section keeps the saved list: the list of the last
  save that the account took, also when a later change failed. The cause,
  "The change wasn’t saved. Try again.", stands above the list, and Details
  with the request's reference beneath it, by the
  [Write failure](./folio-chrome.md#compositions) rule. When the saved list
  is empty, as after a refused first favourite, the cause and Details stand
  around the line in its place. A later move, removal
  or pick saves the list again. Reason: the section then never shows
  favourites that the account does not hold.
- Decision: the Write failure rule, rather than a line under the list as
  Conductive draws it, because every control of the settings dialog reports a
  refused write by that one rule.

## Refused Logins

The row of a [refused login](./agent-logins.md#refused-logins) keeps its agent
and the kind of its login. A warning badge beside the agent's name says
"Stopped working", for every reader. The rows of the other agent stay as they
are. **Replace** stands at the row's end, where
**Connect** stands on a row with no login. On a compact surface, **Replace**
stands under the kind, because the badge leaves no room at the row's end. The
row's menu keeps **Replace** and **Remove**, as on every connected row.

## Connect

**Connect** opens a modal titled "Connect {agent}", with the row's agent,
Claude or Codex, in place of {agent}. It has a switch of the kinds of login
that the pane offers for that agent and the form of the chosen kind.
**Replace** opens the same modal on the kind of the stored login. For Claude,
the `agents` pane offers a subscription token, an API key and an own
endpoint, and the `workspace-agents` pane an API key and an own endpoint. For
Codex, both panes offer an API key and an own endpoint. The API key form names
the agent's provider, Anthropic for Claude and OpenAI for Codex, and the own
endpoint form names the API that the endpoint serves, as
[Kinds Of Login](./agent-logins.md#kinds-of-login) says.

The modal sends the form with its own **Connect**, and the write follows the
[write rules](./settings-dialog-states.md#loading-writes-and-failures) of every
pane. While the write runs, the action says **Connecting…**, heard as
"Connecting {agent}". The fields of the form, the kinds of login and **Cancel**
also wait disabled, and neither Escape nor a press outside closes the modal.
After a refusal, each value stays in its field. A
`validation-failed` refusal puts its cause on the one field of the
subscription form and of the API key form. On the own endpoint form, its cause
stands above **Connect**, because the API does not say which of the two values
it refused. Every other refusal leaves the fields unmarked.

## Remove

**Remove** opens a [confirmation modal](./settings-dialog.md#presentation)
over the row. Its title is "Remove your {agent} login?" on `agents`, and
"Remove {workspace}’s {agent} login?" on `workspace-agents`, with the row's
agent in place of {agent} and the workspace's name in place of {workspace}. Its line says "Turns that run on it
stop.". It offers **Remove** and **Cancel**. The line names no login that
serves next, because [product copy](./product-copy.md#minimum-necessary-copy)
narrates no fallback. While the write runs, the action says **Removing…**,
heard as "Removing {agent} login". **Cancel** also waits disabled. The write
follows the [write rules](./settings-dialog-states.md#loading-writes-and-failures)
of every pane.

Decision: Remove asks first, rather than removing the login at once from the
row's menu. Reason: a removed login ends each turn that runs on it, as the
[login order](./agent-logins.md#login-order) says, and a write sent from a
closed menu has no control beside which its failure can stand.

## States

The panes wait with "Loading agents", and a failed read says "Agents couldn’t
load". Where the `agents` pane shows the Favourites section, it waits for its
logins read, the read of the favourites and the read of the model list
together. A failure of any of them shows the pane's failed read, and its Try
again reads all three again. Decision: one wait and one failure for the
whole pane, rather than a section that waits and fails on its own, so that
the pane shows once, whole, with one Try again. Without the key that seals logins, the login reads answer
`operation-unavailable`, as [Agent logins](./agent-logins.md#routes) says.
Each pane then says "Logins open soon." in place of its whole **Logins**
section, the heading and the line under it included. Every reader sees the
same notice. The notice offers no **Try again**, as Billing offers none when
[billing opens soon](./billing-subscriptions.md#configuration). Decision: a
notice with no retry, rather than the failed read with **Try again**, because
nothing failed and nothing was refused, so a retry cannot help.
