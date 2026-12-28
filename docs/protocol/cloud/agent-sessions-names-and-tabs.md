# Agent Sessions: Names And Tabs

Status: A new branch still takes the form `{login}/{words}-{suffix}` until Milestone 4 of the threads plan (`plans/threads.md#milestone-4-threads-in-the-store-and-the-api`).

This is the names and tabs sub-contract of [Agent sessions](./agent-sessions.md):
the words that a message
gives to a new branch, the title of each session, the tabs that each
reader hid, and their routes.
[Viewer chrome: agents panel](./viewer-chrome-agent.md) owns the
tab row with its × and its session history.

## Words From A Message

[Branch names](./threads.md#branch-names) of Threads owns the name of a new
branch. An adopted branch keeps its own name.

- A small model, Claude Haiku 5.5 of Anthropic with thinking off, names the
  task of the first message in two to five words, when a new thread has a
  message and no title.
- The words hold only `a` to `z` and `0` to `9`, with one `-` between two
  words. Each other character of the model's answer ends a word. The words
  are cut at the end of a word to at most 40 characters.
- When the model fails, refuses or gives no words, when it does not answer
  within 5 seconds, or when Mokly has no title key, the words are a city from
  a fixed list, such as `calummoore/lisbon`. The name alone never fails a
  start.
- Mokly pays for the words with the title key of
  [Session titles](#session-titles), with the same rules: no pool, no Mokly
  credits, and no personal or workspace login. Mokly sends Anthropic the
  first 4,000 characters of the first message, and no other part of the
  session. With no title key, Mokly sends nothing.
- The start asks the model only after the start passes its checks of access,
  role, plan, repository, sandbox minutes and login, so a refused start sends
  nothing to Anthropic.
- Decision: the start waits for the model, at most 5 seconds, rather than
  naming the branch later, because Mokly makes the Git branch at once. The
  words of the message without a model were not chosen, because they give
  weaker names. The session title was not chosen, because Mokly sets it after
  the start.

## Session Titles

- Each session gets one title, from its first message. The session read
  carries it as `title`, which is null until the title is set.
- Mokly starts the title when it stores the first message. Until the title is
  set, the session's tab says Untitled.
- The write of the title sends an `agent-session` notice, as
  [Notices](./agent-sessions-notices.md) says. It can also name the branch's
  [thread](./threads.md#titles).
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
  the branch has its own. A body with a `name` gets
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
