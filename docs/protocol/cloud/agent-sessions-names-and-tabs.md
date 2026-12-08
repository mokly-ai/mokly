# Agent Sessions: Names And Tabs

Status: The API proposes branch names and stores the hidden tabs, but no session has a title yet, the app has no New branch dialog, and the app shows no tab row. The [agents panel milestone](../../../plans/agents-panel.md#milestone-13-agents-panel) adds the New branch dialog with its read of the proposed name, and the tab row with its × and its session history, and the [session tabs milestone](../../../plans/agents-panel.md#milestone-35-session-tabs) the session titles.

This is the names and tabs sub-contract of [Agent sessions](./agent-sessions.md):
the name of each agent branch, the title of each session, the tabs that each
reader hid, and their routes.
[Viewer chrome: agents panel](./viewer-chrome-agent.md) owns the New branch
dialog that shows the proposed name, and the tab row with its × and its
session history.

## Branch Names

- The name of an agent branch is `{login}/{city}-{suffix}`: the member's
  GitHub login in lower case, a city from a fixed list, and four random
  characters from `a` to `z` and `0` to `9`, such as `calummoore/lisbon-7k2q`.
  The name is unique in the project. Reason: lower case, because GitHub
  logins ignore case and Git branch names do not.
- A name is free when no agent branch of the project has it. Decision: no
  check of the repository's branches on GitHub, because the four random
  characters make a clash with a pushed branch rare.
- When the New branch dialog opens, the app reads a proposed free name from
  the API, and the start takes that name back. Reason: the name rule and the
  city list stay in the API.
- The proposed name follows the name rule for the reader, and it is free when
  the API answers. The proposal reserves nothing.
- The start keeps a proposed name when that name follows the name rule for
  the caller and is free. Else the start makes a new name. A start without a
  proposed name also makes a new name.
- Decision: the start makes a new name, rather than refusing a name that is
  taken or that does not follow the rule, because the proposal reserves
  nothing and the name alone must not fail a start.

## Session Titles

- A small model names each session from its first message. Until then, the
  session's tab says Untitled.

## Hidden Tabs

- The × of a session's tab hides the tab for that reader only. The session
  keeps its log and its place on the branch, and the × does not touch the
  branch's sandbox. Mokly stores the tabs that each reader hid.
- The session history of the tab row lists every session of the branch. It
  shows a hidden tab again.
- Decision: the × only hides the tab for its reader, rather than moving the
  session to the history for every reader or ending the session for good, so
  that a close changes nothing for anyone else.
- A hidden tab stays hidden when its session gets new events. Only the
  reader's show from the session history brings the tab back.
- A new session is never hidden.
- Every reader with member access hides and shows tabs, reviewers included.
  Decision: no role and no GitHub account, rather than the rules of a start,
  because a hidden tab changes only the reader's own view.
- A hide or a show sends no [notice](./agent-sessions.md#notices). Decision:
  no notice, rather than a notice to every member, because a hide or a show
  changes only the reader's own view, and each notice goes to every member of
  the project.

## Routes

These routes follow the [routes](./agent-sessions.md#routes) of Agent
sessions: REST transport, member access, and `not-found` without it. A
session that is not in the project also gets `not-found`.

- `GET /v1/projects/{projectId}/agent-branches/name-suggestion` proposes a
  free branch name for the reader. It answers 200 with the name, as `name`.
- The proposal needs a signed-in reader, member access and a connected GitHub
  account. A reader with no connected GitHub account gets
  `permission-denied`, as a start does. Reason: the name holds the reader's
  GitHub login.
- Decision: the proposal checks no role and no plan, rather than the rules of
  a start, because the name reveals nothing and the start checks both.
- `POST /v1/projects/{projectId}/agent-branches` takes an optional proposed
  name, as `name`, which [Branch names](#branch-names) rules. A `name` that is
  not a string gets `validation-failed`, as each malformed field does.
- `PUT /v1/projects/{projectId}/agent-sessions/{sessionId}/hidden` hides the
  reader's tab of the session. `DELETE .../agent-sessions/{sessionId}/hidden`
  shows it again.
- Both take no body and answer 204. A hide of a hidden tab and a show of a
  shown tab change nothing, and they also answer 204.
- Both need a signed-in reader, CSRF and member access.
- Each session that the session list, the session read and both starts
  answer carries `hidden`. It is true when the reader of the request hid the
  session's tab.
