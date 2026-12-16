# Agent Models

Status: The API document holds the routes of this page, but no deployment serves the model list, the default choice or the favourites yet, and the API does not check the model ID of a message against a list. In the Codex sessions plan of the private repository `mokly-ai/mokly-cloud`, Milestone 10 (`plans/codex-sessions.md#milestone-10-private-model-list-favourites-and-start-routes`) builds the settings, the check and the routes in the private API.

This page owns the models of agent sessions: the model list, the default
choice, the favourites of each account, and their routes.
[Model And Effort](./agent-sessions-turns.md#model-and-effort) owns the model
and the effort of each message.
[Viewer chrome: model menu](./viewer-chrome-agent-model-menu.md) owns the
composer's model menu, and
[Agents settings panes](./settings-dialog-agents.md#favourites) owns the
Favourites section.

## Terms

- **Model ID:** the full ID of a model, which the agent program gets
  unchanged, such as `claude-opus-5-5` or `gpt-6.2-sol`. It is a string of 1
  to 128 UTF-8 bytes with no control characters.
- **Choice:** a model ID and an effort. The model gives the agent.
- **Nearest effort:** the nearest effort of a model for an effort is that
  effort when the model offers it. Else it is the nearest lower effort that
  the model offers, or the model's lowest effort when it offers no lower one.
- **Favourite:** a choice that a member keeps for the model menu.

## The Model List

- The model list is a setting of the deployment. It lists every model that a
  session can run.
- Each entry has `agent`, `claude` or `codex`, `model`, its model ID, `label`,
  the name that the app shows, such as "Opus 5.5", and `efforts`, the efforts
  that the model accepts, lowest first.
- Each model ID stands in the list once, so each model belongs to one agent.
  The models of each agent stand together, the most able first.
- The efforts are `low`, `medium`, `high`, `xhigh` and `max`, as
  [Model And Effort](./agent-sessions-turns.md#model-and-effort) says. A model
  offers the efforts of this set that its entry gives.
- Decision: a setting of the deployment, as Conductive's model list, rather
  than a list that the agent program reports or a fixed set of models in the
  code. Reason: the runner reports no model list, and a new model then needs
  no code change.
- Decision: a model is its model ID, rather than an alias such as `opus` or
  `sol` that Mokly maps to a model ID. Reason: the agent program then gets the
  model that the member picked, and one list names each model once.

## The Default Choice

- The default choice is a setting of the deployment: a model of the list and
  an effort that the list gives for that model.
- A draft and the New branch dialog start at the default choice, as
  [The Face](./viewer-chrome-agent-model-menu.md#the-face) says.
- The first message of a start without a model uses the model of the default
  choice, and the new session takes its agent, as
  [Agent sessions: routes](./agent-sessions-routes.md) says. Reason: no
  session exists before the start, so no session's agent gives a default.
- The default model of an agent is the model of the default choice when that
  model belongs to the agent. Else it is the first model of that agent in the
  list. A message without a model uses the default model of its session's
  agent, as [Model And Effort](./agent-sessions-turns.md#model-and-effort)
  says.

## Favourites

- A member keeps up to five favourites, in the order of the model menu. Each
  favourite is an agent, a model of that agent and an effort.
- A favourite has no name of its own. It shows the label of its model and its
  effort, such as "Opus 5.5 High".
- Reason: a member uses a few choices most of the time. One press then picks
  a full choice, and the member still sees the real model names.
- The favourites belong to the account. So they apply in each workspace, in
  each browser and in the desktop app. A workspace has no favourites of its
  own.
- The favourites do not change the default choice. A draft starts at the
  default choice also when no favourite holds it.

## Hidden Favourites

- A favourite stays saved when the model list no longer holds its model.
  Such a favourite is hidden.
- The model menu leaves out each hidden favourite, as
  [The Rows](./viewer-chrome-agent-model-menu.md#the-rows) says. Reason: a
  pick then never chooses a model that a message cannot run.
- The favourite shows in the menu again when the list holds its model again.
- A favourite whose model the list holds, but not at its effort, is not
  hidden. A pick of it takes the [nearest effort](#terms) of the model for
  its effort.
- The Favourites section shows a hidden favourite greyed, with a line that
  says why, as [Favourites](./settings-dialog-agents.md#favourites) says.
- Decision: a hidden favourite stays saved, rather than a save or a read that
  drops it, because a model can come back to the list, and the member can
  then pick it again without a new favourite.

## Starting Favourites

- The starting favourites are a setting of the deployment: up to five
  choices, in the order of the model menu.
- An account that never saved its favourites reads the starting favourites.
  Reason: the model menu is then useful before the member sets a favourite.
- The account stores no favourites until the member saves a change. Until
  then, each read gives the starting favourites of the current setting, so a
  change of the setting reaches each such account.
- A starting favourite whose model the list does not hold at its effort is
  left out. When none remains, the starting favourites hold the default
  choice alone.
- After the member removes each favourite, the account keeps an empty list.
  The starting favourites then do not come back.

## Routes

The routes follow [REST transport](./rest-transport.md) for bodies, CSRF,
cache headers and error envelopes. The API checks the caller's credential and
its [Agents scope](./scope-routes.md#agents). A request with no credential
gets `unauthenticated`.

- `GET /v1/agent-models` reads the model list and the default choice. It
  answers 200 with `models`, the list in its order, each entry with `agent`,
  `model`, `label` and `efforts`, and `defaultChoice`, with `agent`, `model`
  and `effort`.
- `GET /v1/account/agent-favourites` reads the reader's favourites. It answers
  200 with `favourites`: the saved favourites in the order of the menu, the
  hidden favourites included, or else the starting favourites. Each favourite
  has `agent`, `model` and `effort`.
- `PUT /v1/account/agent-favourites` replaces the reader's whole list. Its
  JSON body holds the list in `favourites`, in the order of the menu. An empty
  list is valid.
- Each entry needs `agent`, `claude` or `codex`, a non-empty model ID in
  `model`, and an `effort` of `low` to `max`. A body with another shape gets
  `validation-failed`, and the route saves nothing.
- The route does not check the model or the effort of an entry against the
  model list. Reason: a favourite whose model leaves the list stays saved, as
  [Hidden Favourites](#hidden-favourites) says, so a save of the whole list
  must keep it.
- The route keeps the first of the entries with the same model and effort,
  and then the first five entries. It answers 200 with the saved list in
  `favourites`.
- Each favourites route reads or saves only the favourites of the reader.
- Decision: `GET /v1/agent-models` beside the
  [configuration answer](./rest-api-surface.md#configuration-answer), rather
  than a field of that answer, because that answer holds one flag for each
  optional configuration and needs no credential.
- Decision: the favourites under `/v1/account`, beside the personal
  [agent logins](./agent-logins.md#routes), because they belong to the
  account. One write of the whole list, rather than a route for each
  favourite, because each change of the Favourites section saves the whole
  list in its order.
- These three routes, both starts and the message route need the model list
  and the default choice. Without them, each of these routes answers
  `operation-unavailable`, and the configuration answer says
  `branchSandboxes: false`. Reason: no message can name a valid model there.
