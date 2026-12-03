# Viewer Chrome: Agents Panel

Status: The bar has no Agent control, the right panel has no Agent tab, and the stage shows no session. The [session screens milestone](../../../plans/agents-panel.md#milestone-12-session-screens) adds the session on the stage, and the [agents panel milestone](../../../plans/agents-panel.md#milestone-13-agents-panel) adds the control and the Agent tab.

This is the agents panel sub-contract of [Viewer chrome](./viewer-chrome.md): the
Agent control in the bar, the Agent tab of the viewer's right panel, and the
session on the stage. [Agent sessions](./agent-sessions.md) owns what the panel
shows and does.

## Agent Control

- Agent is a quiet bar control with the agent glyph. Its label, its accessible
  name and its tooltip are "Agent".
- Agent only opens: a press selects the Agent tab and never hides the right
  panel, which always stays visible. On a phone, a press opens the right
  panel's sheet on the Agent tab, and the sheet keeps its own close control.
  Decision: Agent only opens, rather than a toggle back to the earlier tab or
  a toggle on a phone only, because the right panel always stays visible.
- Agent reports its pressed state as [Viewer chrome](./viewer-chrome.md#slot-inventory)
  says: pressed while the Agent tab shows. On a phone with the sheet closed,
  Agent is not pressed, because the tab does not show. Agent keeps its quiet
  look while pressed, and the strip's current Agent tab shows the state.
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
  Agent, because the Agent tab needs the package's right panel.

## The Agent Tab

- The agents panel is the Agent tab of the viewer's right panel. It is the
  package's [host tab](../mokly-viewer-api.md#host-tab), which the strip lists
  last, after Inspect and Changes. Every reader with member access has the
  tab, as the Agent control does.
- Decision: a tab of the right panel, rather than a 360px panel beside the
  stage, a right panel that closes while a panel beside the stage is open, or
  a panel that collapses the catalogue. The canvas then keeps its room, and
  Inspect and the agent never show at once.
- The tab's head names the session's agent, or Agent with no session open, and
  the session's state. The tab has no close control of its own: the reader
  leaves it through the strip, as for Inspect, and on a phone the sheet's own
  close control closes the sheet.
- **End session** is a quiet control at the end of the head. It shows on every
  session that has not ended or been lost, also while the session starts, to
  each reader who can [end it](./agent-sessions.md#roles).
- On a phone, the tab opens in the right panel's sheet. The sheet opens at its
  compact height, so that a strip of the stage stays visible while the session
  changes the screens. Where a notice or a refusal stands under the log, it
  opens at its expanded height.
  While the sheet is closed on the Agent tab, the compact dock names the tab.
- The tab's body scrolls between its head and what stays under the body: the
  credit line, the composer, and Publish. Its log is a region named
  "Conversation" that a keyboard reader can scroll.
- While the Agent tab is current, a click on a frame selects the element, as
  in Inspect, and the Agent tab stays current, as the
  [canvas selection](../mokly-viewer-selection-canvas.md#clicks-by-tab) rules
  say for a host tab.

## Session On The Stage

While the panel shows a session, the stage shows the session's screens, and the
publication pill names the branch and says Session in place of the
publication's state and short SHA. Reason: the pill says what the stage shows.

After Update session's turn, the session's screens show the change on the
branch's new head. An ended session's stage shows the publication again, and
the pill shows the publication's state, because the session's screens went
with its sandbox.
