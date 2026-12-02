# Viewer Chrome: Agents Panel

Status: The bar has no Agent control, `sidePanel` stays empty, and the stage shows no session. The [session screens milestone](../../../plans/agents-panel.md#milestone-12-session-screens) adds the session on the stage, and the [agents panel milestone](../../../plans/agents-panel.md#milestone-13-agents-panel) adds the control and the panel.

This is the agents panel sub-contract of [Viewer chrome](./viewer-chrome.md): the
Agent control in the bar, the panel's place beside the stage, and the session on
the stage. [Agent sessions](./agent-sessions.md) owns what the panel shows and
does.

## Agent Control

- Agent is a quiet bar control with the agent glyph. Its label, its accessible
  name and its tooltip are "Agent". It opens and closes the agents panel, and
  it reports its state as [Viewer chrome](./viewer-chrome.md#slot-inventory)
  says for each trigger.
- Agent leads `topBarEnd` of the ready viewer, before History. It shows only to
  a reader with [member access](./agent-sessions.md#roles), because only such
  a reader can read a session.
- The full bar draws Agent's label when the bar holds the publication pill
  whole beside the labels of Agent and History, also with the Mac window's
  buttons at one side. Otherwise it draws Agent's glyph alone, as the
  narrowing order of [Viewer chrome](./viewer-chrome.md#slot-inventory) says.
- The compact bar draws Agent's glyph alone before **More**. Agent is no row of
  More, because the panel is a control of its own, not a choice of the menu.
- The cloud's fallback bar, which shows before the package mounts, draws no
  Agent, because the panel needs the package's `sidePanel` slot.

## The Panel

- On desktop, the agents panel fills `sidePanel` beside the stage, 360px wide
  and ruled off at its start. Its head names the session's agent, or Agent
  with no session open, and the session's state. Its own **Close** has the
  accessible name "Close agent panel".
- On a phone, the panel opens as the package's bottom sheet, whose grabber
  and close control the package draws. It opens at its compact
  height, so that a strip of the stage stays visible for a pick. Where a
  notice or a refusal stands under the log, it opens at its expanded height.
- The panel's body scrolls between its head and what stays under the body:
  the credit line, the composer, and Publish.
- The panel is a region named by its heading. Its log is a region named
  "Conversation" that a keyboard reader can scroll.

## Session On The Stage

While the panel shows a session, the stage shows the session's screens, and the
publication pill names the branch and says Session in place of the
publication's state and short SHA. Reason: the pill says what the stage shows.
