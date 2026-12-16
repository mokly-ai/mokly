# Viewer Chrome: Model Menu

Status: The composer and the New branch dialog read the model list and the favourites through routes that Milestone 10 (`plans/codex-sessions.md#milestone-10-private-model-list-favourites-and-start-routes`) of the Codex sessions plan of the private repository `mokly-ai/mokly-cloud` serves. Until then they show no model menu, and each message and each start carries no model and no effort.

This is the model menu sub-contract of
[Viewer chrome: agents panel](./viewer-chrome-agent.md): the menu that sets the
choice of the next message in the composer of the Agent tab and in the New
branch dialog. [Agent models](./agent-models.md) owns the model list, the
default choice and the favourites that the menu shows.
[Agents settings panes](./settings-dialog-agents.md#favourites) owns the
Favourites section, the only place that changes the favourites.

## The Face

- The face of the menu stands in the foot of each composer and of the New
  branch dialog. It names the current choice: the label of its model, then
  its effort in the muted ink, such as "Opus 5.5 High". A screen reader hears
  "Model and effort: Opus 5.5, High". The face names no agent.
- Each tab of the tab row keeps its own choice, and so does the New branch
  dialog. A draft and the dialog start at the
  [default choice](./agent-models.md#the-default-choice).
- A session's tab starts at the model and the effort of the session's newest
  turn. Before its first turn, it starts at the default model of the
  session's agent, at the [nearest effort](./agent-models.md#terms) of that
  model for the effort of the default choice.
- The tab row shows no mark of the agent. Reason: the face names the model,
  and the field names the agent, as
  [The Agent Tab](./viewer-chrome-agent.md#the-agent-tab) says.
- While the model list does not load, the composer and the dialog show no
  face and no menu. Each message and each start then carries no model and
  no effort, so the API uses its default, as
  [Model And Effort](./agent-sessions-turns.md#model-and-effort) says.
  Reason: the member can still write, and the API picks a listed model.

## The Rows

- The menu shows these rows, in this order:
  - Each favourite that is not
    [hidden](./agent-models.md#hidden-favourites), in the order of the
    favourites, with no heading. Its row shows the label of its model, and its
    effort in the muted ink at the row's end, such as "Opus 5.5" and "High".
  - A line, then **All models**, which ends with an arrow.
  - A line, then **Effort**, which shows the current effort in the muted ink
    and ends with an arrow. A screen reader hears "Effort, High".
- A pick of a favourite makes it the current choice. After the pick, Effort
  changes only the current choice, and the favourite stays as it was.
- The menu has no row that adds a favourite and no Fast row. Reason: the
  Favourites section sets up the favourites in advance, and fast mode stays
  off, as [Model And Effort](./agent-sessions-turns.md#model-and-effort) says.
- When the menu has no favourite to show, also when each favourite is
  hidden, it starts with All models, then Effort. Reason: the list will hold more models, and a flat list of every
  model does not scale.
- Decision: the favourites first, then All models and an Effort submenu, as
  Conductive's model menu, rather than one group of models and one group of
  efforts (Codex sessions decision 3 A).

## The Marks

- The menu marks a favourite only when it matches the current choice
  exactly: the same model and the same effort. So after a change of the
  effort, the menu can mark no favourite.
- All models marks the current model, and the submenu of Effort marks the
  current effort.
- The mark is the selected fill of the row. When the menu opens, the
  keyboard's row is the marked row. While a submenu is open, the keyboard's
  row of the menu is the row that opened it.

## All Models And Effort

- All models opens a submenu with every model of the list, in one group for
  each agent, Claude, then Codex. Each group has the name of its agent as its
  heading.
- Decision: a heading for each group, rather than groups under a line with no
  heading, as Conductive draws them. Reason: a label such as "GPT-6.2 Sol"
  does not name its agent, and the agent decides the login and whether a
  pick opens a new session.
- The submenu shows each model of the list, also a model of an agent that no
  login of the member serves. A send on such a model gets the
  [no-login notice](./agent-logins-notices.md#the-no-login-notice) of that
  agent. Reason: the member then finds Codex in the menu.
- A pick in All models changes the model, and with it the agent. The effort
  becomes the nearest effort of the new model for the current effort.
- The submenu of Effort lists the efforts of the current model, lowest
  first. A pick changes the effort of the current choice and closes the menu.
- On a computer, the menu opens beside its face, and a submenu opens beside
  the menu, level with its row. A submenu that would pass the bottom of the
  menu ends level with the menu's bottom. A submenu that does not fit in the
  panel opens on the menu's left.
- In the phone layout, the menu also opens beside its face. A submenu takes
  the menu's place, with **Back** and a line at its top. Back shows the menu
  again. Reason: the phone layout has no room for a submenu beside the menu.
- A row that opens a submenu says so to a screen reader, and the keyboard
  opens it with the right arrow and closes it with the left arrow.
- The focus follows the keyboard's row: each arrow moves it to the row, an
  opened submenu takes it to its row, and a closed submenu gives it back to
  the row that opened it. When the menu closes, the focus goes back to the
  face. Reason: a screen reader then names the row that Enter picks.
- The menu takes only the keys of its face and its surfaces. A key in another
  control, such as Space or Enter in the message field, stays that control's.
  Tab and Shift+Tab close the menu and move the focus on.

## A Model Of The Other Agent

- A session keeps its agent, as [Sessions](./agent-sessions.md#sessions)
  says. So in a session's composer, each favourite and each model of the
  other agent ends with the glyph of a new session. A screen reader hears
  "New session" for the glyph.
- A pick of such a row opens the draft tab of the tab row, after the reader's
  other tabs, with the text of the composer in its field and the picked
  choice. The draft takes the agent of that choice, and its first message
  starts the new session.
- When the draft tab already holds text, the moved text goes after that text,
  on a new line, and the draft tab takes the picked choice. Reason: no text
  is lost, and the tab row keeps one draft tab.
- The composer of the first session then empties and keeps its own choice.
  The new session has no link to the first session, and the first session
  keeps its log.
- A send takes its text and its choice out of the composer when it goes, so
  its field empties. A pick while the send waits moves none of that text. A
  refused send puts its text back in front of any newer text, on a new line,
  with its choice. A draft that got text or a pick while its first message
  went stays open and shown after the session starts. Reason: a send clears
  only what it carried, so no text is lost.
- Decision: the draft moves to a new session, rather than the API changing
  the model or making the session (Codex sessions decision 5 A). Reason:
  neither agent program can switch agents inside one session.
- Decision: the glyph of a new session, rather than the external link glyph
  of Conductive. Reason: in Mokly, the external link glyph marks an action
  that leaves its surface, and the new session opens in the same panel.
- A draft and the New branch dialog have no message yet, so no row ends with
  the glyph. A pick of a model of either agent changes the agent of the draft
  or of the dialog. The line and the field of the draft then name that agent.
