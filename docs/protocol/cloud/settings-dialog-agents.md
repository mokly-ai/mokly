# Agents Settings Panes

Status: The panes draw the Codex rows, Connect Codex and the Codex form of Remove, but the API stores no Codex login until Milestone 6 (`plans/codex-sessions.md#milestone-6-private-api-and-gateway`) of the Codex sessions plan of the private repository `mokly-ai/mokly-cloud`.

The two Agents panes hold the [agent logins](./agent-logins.md): `agents` the
member's own, and `workspace-agents` the workspace's. They are panes of the
[settings dialog](./settings-dialog.md), which gives their sections and their
routes.

## Logins

Each pane lists Claude, then Codex, under **Logins**. Each row has the kind of
its login and a three-dot menu with **Replace** and **Remove**, or "Not
connected" and **Connect**.
`agents` says "Your sessions use these first.", and `workspace-agents` says
"Members without a login of their own use these.".
Members and reviewers read `workspace-agents` with no Connect, Replace or
Remove, because the [settings dialog](./settings-dialog.md#sections-and-panes)
keeps credential actions from them.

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

The panes wait with "Loading logins", and a failed read says "Logins couldn’t
load". Without the key that seals logins, the login reads answer
`operation-unavailable`, as [Agent logins](./agent-logins.md#routes) says.
Each pane then says "Logins open soon." in place of its whole **Logins**
section, the heading and the line under it included. Every reader sees the
same notice. The notice offers no **Try again**, as Billing offers none when
[billing opens soon](./billing-subscriptions.md#configuration). Decision: a
notice with no retry, rather than the failed read with **Try again**, because
nothing failed and nothing was refused, so a retry cannot help.
