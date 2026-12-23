# Agent Sessions: Names And Tabs

This is the names and tabs sub-contract of [Agent sessions](./agent-sessions.md):
the name of each agent branch, the title of each session, the tabs that each
reader hid, and their routes.
[Viewer chrome: agents panel](./viewer-chrome-agent.md) owns the New branch
dialog, and the tab row with its × and its session history.

## Branch Names

- An adopted branch keeps its own name, and its start asks no model for
  words. The rules below name a new agent branch.
- The name of a new agent branch is `{login}/{words}-{suffix}`: the member's
  GitHub login in lower case, the words that name the task of the start's
  first message, and four random characters from `a` to `z` and `0` to `9`,
  such as `calummoore/fix-login-button-7k2q`. The name is unique in the
  project. Reason: lower case, because GitHub logins ignore case and Git
  branch names do not.
- A small model, Claude Haiku 5.5 of Anthropic with thinking off, names the
  task of the first message in two to five words.
- The words hold only `a` to `z` and `0` to `9`, with one `-` between two
  words. Each other character of the model's answer ends a word. The words
  are cut at the end of a word to at most 40 characters.
- When the model fails, refuses or gives no words, when it does not answer
  within 5 seconds, or when Mokly has no title key, the words are a city from
  a fixed list, such as `calummoore/lisbon-7k2q`. The name alone never fails
  a start.
- Mokly pays for the words with the title key of
  [Session titles](#session-titles), with the same rules: no pool, no Mokly
  credits, and no personal or workspace login. Mokly sends Anthropic the
  first 4,000 characters of the first message, and no other part of the
  session. With no title key, Mokly sends nothing.
- The start asks the model only after the start passes its checks of access,
  role, plan, repository, sandbox minutes and login, so a refused start sends
  nothing to Anthropic.
- A name is free when no agent branch of the project has it. When the name is
  taken, the start makes new random characters and keeps the words.
  Decision: no check of the repository's branches on GitHub, because the four
  random characters make a clash with a pushed branch rare.
- The name never changes after the start.
- Decision: the start waits for the model, at most 5 seconds, rather than
  naming the branch later, because the sandbox makes the Git branch with its
  name when the branch starts. The words of the message without a model were
  not chosen, because they give weaker names. The session title was not
  chosen, because Mokly sets it after the start.
- The New branch dialog shows no name before Create. Decision: no proposed
  name, rather than a proposal that the app reads again while the reader
  types, because the words come from the whole first message and each read
  would cost a model call.

## Session Titles

- Each session gets one title, from its first message. The session read
  carries it as `title`, which is null until the title is set.
- Mokly starts the title when it stores the first message. Until the title is
  set, the session's tab says Untitled.
- The write of the title sends an `agent-session` notice, as
  [Notices](./agent-sessions-notices.md) says.
- A title never changes after it is set. Mokly writes a title only while the
  session has none.
- A small model, Claude Haiku 5.5 of Anthropic with thinking off, names the
  task of the first message in three to five plain words.
- Mokly pays for each title with a title key of its own. A title uses no
  pool, no Mokly credits, and no personal or workspace login, as
  Agent usage (`docs/protocol/cloud/agent-usage-meter.md#the-meter`) and
  [Login order](./agent-logins.md#login-order) say.
- Mokly sends Anthropic the first 4,000 characters of the first message for
  the title, and no other part of the session.
- The title is the first line with text of the model's answer, as plain text:
  without surrounding quotes, the Markdown marks `#`, `*` and `` ` ``, or a
  leading `Title:` label, with each underscore as a space and each run of
  white space as one space, trimmed, and cut to 60 characters.
- After the last failed try, after a refusal, or when Mokly has no title key,
  the title is the fallback. The fallback is the first line with text of the
  first message, with each run of white space as one space, trimmed, and cut
  to 60 characters, with no ellipsis.
- Each limit of 60 characters counts Unicode scalar values.
- With no title key, Mokly sends no part of the first message to Anthropic.
- A start refuses blank text, as
  [Agent sessions: routes](./agent-sessions-routes.md) says, so every session
  gets a title.
- Decision: Mokly pays for each title with its own title key, with the first
  line of the first message as the fallback. Reason: the title then shows
  while the sandbox starts, costs Mokly about a hundredth of a US cent, spends
  no member's login, and every session gets a title, which
  [Open pull request](./github-app-requests.md#open-pull-request) needs.
- Decision: the turn's login, a direct call on the login order, and the agent
  naming its own session were not chosen, because they make a login pay for a
  call that is not a turn or wait for the first turn. A charge to the pool, a
  model of another provider or of Google Cloud, and the first line alone were
  not chosen, because they spend the workspace's credits, send the message to
  one more company, need more setup for the same result, or give weaker names.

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
- A hide or a show changes only the reader's own view. The decision keeps
  that change out of the project's shared [agent notices](./agent-sessions-notices.md).

## Routes

These routes follow the [routes](./agent-sessions-routes.md) of Agent
sessions: REST transport, member access, and `not-found` without it. A
session that is not in the project also gets `not-found`.

- `POST /v1/projects/{projectId}/agent-branches` takes no name, because
  [Branch names](#branch-names) makes it. A body with a `name` gets
  `validation-failed`, as each unknown field does.
- `PUT /v1/projects/{projectId}/agent-sessions/{sessionId}/hidden` hides the
  reader's tab of the session. `DELETE .../agent-sessions/{sessionId}/hidden`
  shows it again.
- Both take no body and answer 204. A hide of a hidden tab and a show of a
  shown tab change nothing, and they also answer 204.
- Both need a signed-in reader, CSRF and member access.
- Each session that the session list, the session read and both starts
  answer carries `hidden`. It is true when the reader of the request hid the
  session's tab.
