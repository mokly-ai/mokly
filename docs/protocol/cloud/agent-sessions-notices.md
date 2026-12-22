# Agent Sessions: Notices

Status: The `attachments` of a `message` event are not built yet. The private plan Message attachments (`plans/message-attachments.md` of `mokly-ai/mokly-cloud`) adds them in Milestone 10 (`plans/message-attachments.md#milestone-10-attachments-on-messages`).

This is the notices sub-contract of [Agent sessions](./agent-sessions.md): the
live notices of agent branches and sessions, and the reads of the agents panel
that follow them.

## Notice Kinds

Agent branches and sessions send three notice kinds to their project's sockets
with agent read access. The [live channel](./live-channel.md#notices) gives the
scope for these kinds.

| Kind            | Sent on                                                                                                                                                                                               | `id`           | `sequence`                   |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- | ---------------------------- |
| `agent-branch`  | A new agent branch, a change to a field that the branch read shows, a new sandbox of the branch or a change of its state or setup step, or a stored push or pull request that changes the branch read | The branch ID  | Always 0                     |
| `agent-session` | A new session, a change to a field that the session read shows, other than `lastSequence`, or a change of the session's `activity` that no new event brings                                           | The session ID | The session's `lastSequence` |
| `agent-event`   | A new event of a session                                                                                                                                                                              | The session ID | The event's `sequence`       |

A new event raises the session's `lastSequence` to the event's `sequence`. The
`agent-event` notice carries that value, so the new event sends no
`agent-session` notice. Decision: one notice for each event, rather than an
`agent-session` notice as well, because a turn writes many events.

The session read takes `activity` from the turns and the messages of the
session. A write that changes it with no new event sends the session's
`agent-session` notice: a stop cause that Mokly gives a turn, a waiting
message that is dropped, and a message that waits again.

A hide or a show of a session's tab sends no notice, as
[Hidden tabs](./agent-sessions-names-and-tabs.md#hidden-tabs) says.

A `message` event takes its `body` and its
[`attachments`](./agent-sessions-attachments.md#attachments-of-a-message) from
the stored message. The write that adds the event also stores the message with
its attachments. No write changes the text or the attachments of a stored
message. So the `agent-event` notice covers the `body` and the `attachments`.

When a branch's sandbox ends, each session of the branch gets one `sandbox`
event, with the `cause` of the end and no actor. Its `agent-event` notice is
the notice of any new event. A `sandbox` event is not a message. The start
steps of a sandbox leave no event, because the branch read gives them, and
each change of them sends the branch's `agent-branch` notice.

Mokly stores the pushes and the pull requests of GitHub, as
GitHub App webhooks (`docs/protocol/cloud/github-app-webhooks.md#event-handlers`) says. A stored push or pull
request sends an `agent-branch` notice for each agent branch whose read it
changes. The pull request that
Open pull request (`docs/protocol/cloud/github-app-requests-server.md#open-pull-request`) stores also
sends one.

The branch read takes the link of the branch's pull request from the name of
the project's repository. A rename of the repository sends no `agent-branch`
notice. A reader of the branch sees the new link on its next read, as the
[live channel](./live-channel.md#notices) says.

The session read takes `branch` from the name of its agent branch. A change
to that name sends an `agent-branch` notice but no `agent-session` notice. A
reader of the session sees the new name on its next read, as the
[live channel](./live-channel.md#notices) says.

## Reads

The branch read takes `sandbox.link` from the current link of the branch's
sandbox. A write of that link sends only its
[`connect-link` notice](./connected-machines-routes.md#notices). At an agent
branch's address, the [stage](./viewer-chrome-live-stage.md#the-stage-and-the-pill)
then reads the branch again when its `sandbox.link.id` is the notice's `id`
or its `sandbox.link` is null. Decision: the stage follows that notice,
rather than an `agent-branch` notice from each link write, because Connected
machines lets the agents panel name the read after a link notice. Decision:
the panel reads nothing on that notice, rather than the branch again,
because the panel shows nothing of the link, and the pill takes what it
shows from the stage.

While a visible tab shows an agent branch, the panel follows the branch read
for the Agent tab and for the
[reader report](./agent-sessions-sandbox.md#pause-and-resume). While the
Agent tab shows a session, the panel also follows the session list and that
session's events. It reads them through the
[routes](./agent-sessions-routes.md) on each `agent-branch`,
`agent-session` and `agent-event` notice of the branch, and on each
[resync](./live-channel.md#resync). It also polls every 30 seconds with an open
live socket and every three seconds without one. A hidden tab pauses the reads,
and the panel reads at once when the tab shows again. Reason: the
[build card](./viewer-builds.md#build-card) follows the same rule. A notice
that the panel missed loses nothing, because the events read in sequence order.
