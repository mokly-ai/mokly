# Threads

A thread is a named piece of active work in a project. Each thread stands for
one Git branch, and every member of the project sees it. This page owns the
threads, their names, their branches, their routes and their notices.
[Viewer chrome: threads](./viewer-chrome-threads.md) owns the Threads panel
and a thread's address in the viewer.
[Viewer chrome: New thread](./viewer-chrome-new-thread.md) owns the box that
makes one. A conversation of comments is a
[comment thread](./screen-comments.md), which is a different record.

## The Thread

- A thread belongs to one project and has one branch of the project's linked
  repository. A branch has one thread at most, archived threads included.
- The default branch has no thread.
- A person can rename a thread. A rename changes no branch name.
- A person can give a thread another branch. The sessions stay with their
  branch and do not move with the thread.
- A person archives a thread and restores it. An archive changes nothing on
  GitHub, and it stops no turn and no sandbox. Decision: a person ends each
  thread, rather than a merge or a time, because a thread can outlive one
  pull request (Calum, 2026-12-25).
- A thread stays when its branch merges or when GitHub deletes the branch.
- A thread keeps the person who made it. The name is null when that account
  is gone.
- The newest activity of a thread is the newest of its creation, a stored push
  to its branch, a message to Claude on its branch, and a comment on its
  branch or on a pull request of its branch. A thread that takes another
  branch keeps its time, or takes the newest stored activity of that branch
  when it is newer.
- A thread works while a turn runs in a session of its branch.

## What Makes A Thread

- New thread makes a thread and a new branch, as [Create](#create) says.
- A member's open of a branch or of a pull request from the command palette
  makes a thread for its branch, as [Open](#open) says.
- A message to Claude on a branch that has no thread makes one, together with
  the message. A message on the branch of an archived thread restores it.
- The tool `create_thread` of the [MCP endpoint](./mcp-endpoint-threads.md) makes
  a thread for an outside agent.
- A direct link to a branch or a pull request makes no thread. A reviewer's
  open makes none.
- The branch of a fork's pull request is not in the project's repository, so
  it has no thread. Decision: no thread that follows a pull request, because
  each thread has one branch of the repository.

## Titles

- A title holds 1 to 120 Unicode scalar values after a trim. Each run of white
  space becomes one space.
- A thread that starts with a message alone first takes the
  [fallback title](./agent-sessions-names-and-tabs.md#session-titles) of the
  message. It takes the title of its first session when Mokly sets that
  title, unless a person renamed the thread before.
- A thread made for an existing branch takes its title from the branch name:
  the part after the last `/`, with each `-` and `_` as a space and a capital
  first letter. So `alex/retry-uploads` gives "Retry uploads". The tool
  `create_thread` can give the title instead.
- A thread made from a pull request takes the pull request's title, cut to the
  limit.
- Two threads can have the same title.

## Branch Names

- The name of a new thread's branch is `{login}/{words}`: the member's GitHub
  login in lower case, then the words that name the work, such as
  `calummoore/pricing-table-on-mobile`.
- With a title, the words are the title in lower case. Each run of other
  characters than `a` to `z` and `0` to `9` becomes one `-`, and the words are
  cut at the end of a word to at most 40 characters. A title that gives no words takes the words of the message, or a city when there is no message.
- With a message alone, the words come from a small model, as
  [Words from a message](./agent-sessions-names-and-tabs.md#words-from-a-message)
  says.
- When the project or GitHub already has a branch of that name, the name gets
  `-` and four random characters from `a` to `z` and `0` to `9`. Decision: a
  suffix only for a taken name, because most names are free and a short name
  reads better.
- The name does not change when the thread's title changes.

## Routes

Every route follows [REST transport](./rest-transport.md). Every route needs
[member access](./agent-sessions.md#roles) and answers `not-found` without it,
so a public reader reads no thread. The reads need `threads:read` and the
writes `threads:write`. `createThread` with a message starts Claude, so it also
needs `agents:write`.

| Operation      | Method and path                                      | Body           | Success             |
| -------------- | ---------------------------------------------------- | -------------- | ------------------- |
| `listThreads`  | `GET /v1/projects/{projectId}/threads`               | None           | 200 `Page<Thread>`  |
| `createThread` | `POST /v1/projects/{projectId}/threads`              | `CreateThread` | 201 `CreatedThread` |
| `openThread`   | `POST /v1/projects/{projectId}/threads/open`         | `OpenThread`   | 200 `Thread`        |
| `getThread`    | `GET /v1/projects/{projectId}/threads/{threadRef}`   | None           | 200 `Thread`        |
| `updateThread` | `PATCH /v1/projects/{projectId}/threads/{threadRef}` | `UpdateThread` | 200 `Thread`        |

`threadRef` is the thread's UUID or its short ID.

```ts
interface Thread {
  id: string;
  shortId: string;
  title: string;
  branch: string;
  startBranch: string | null;
  createdById: string | null;
  createdByName: string | null;
  createdAt: string;
  activityAt: string;
  archivedAt: string | null;
  working: boolean;
}
```

- `shortId` holds 8 characters from `a` to `z` and `0` to `9`. It is unique in
  the project and never changes.
- `startBranch` is the branch that Mokly made the thread's branch from. It is
  null for a thread made for an existing branch, and after a change of the
  branch.
- `listThreads` takes an optional `state` of `active`, `archived` or `all`,
  `active` when absent, with the shared `cursor` and `limit`. It orders the
  threads by `activityAt`, newest first, and then by `id`.

### Create

- `CreateThread` takes `title`, `message` or both, and a body with neither
  gets `validation-failed`. It takes an optional `startBranch`, the default
  branch when absent.
- With a message, it also takes the optional `model`, `effort`, `attachments`
  and `context` of a [session start](./agent-sessions-routes.md). Without a
  message, each of these fields gets `validation-failed`.
- Each refusal of the checks comes before Mokly makes a branch on GitHub.
- The route makes the branch on GitHub at the newest commit of the start
  branch, with the member's GitHub user token. With a message, it then makes
  the agent branch, its first session and its sandbox. It answers with
  `thread`, and with `branch` and `session`, which are null without a message.
- Decision: a branch at once, also with no message, rather than a branch with
  the first message or a thread with no branch, so that each thread has one
  branch from its start (Calum, 2026-12-28).
- When Mokly cannot store the thread after GitHub made the branch, it deletes
  that branch on a best effort.
- The route checks what a session start checks, in the same order. Without a
  message, it leaves out the login, the pool, the limit of two and the pause
  of agent messages. So a title alone still makes a thread in a workspace with
  no session minutes.
- Without the GitHub configuration, the key that seals
  [agent logins](./agent-logins.md#routes) or the
  [branch sandboxes](./agent-sessions-routes.md), the route answers
  `operation-unavailable`.
- `github-sign-in-required` refuses a member whose GitHub token Mokly cannot
  use.
- `start-branch-missing` refuses a start branch that GitHub does not have.
- `branch-refused`, `failed-precondition` 400, says that GitHub refused the
  new branch, such as by a rule of the repository. The refusal leaves no
  thread.

### Open

- `OpenThread` takes exactly one of `branch` and `pullRequest`.
- The route answers the thread of that branch. It restores an archived one,
  and it makes one when the branch has none. A repeat changes nothing.
- It needs the role of a start, and no GitHub account. It makes no branch.
- `not-found` refuses a branch or a pull request that the project does not
  list, and each branch of a project without a linked repository.
  `validation-failed` refuses the default branch and the pull request of
  a fork.

### Update

- `UpdateThread` takes one or more of `title`, `branch` and `archived`.
- It needs the role of a start, and no GitHub account. A reviewer gets
  `permission-denied`.
- The last write wins. Decision: no version, because each field is one short
  value that every member sees at once.
- `thread-branch-taken`, `already-exists` 409, refuses a branch of another
  thread, archived threads included. Its data gives that thread's `shortId`
  and `title`.
- `not-found` refuses a branch that the project does not list, and
  `validation-failed` refuses the default branch.

## The First Message

- The first message on a branch that Mokly made for a thread uses the branch
  that Mokly made it from as the start branch of its agent branch, also after
  the thread moved to another branch. The branch read then gives `adopted`
  false. Reason: the pull request of the branch targets the branch that it came
  from. A branch that GitHub deletes loses its start branch.

## Live Notices

Threads send one [notice kind](./live-channel.md#notices) to the sockets of
their project whose credential holds `threads:read`.

| Kind     | Sent on                                                         | `id`          | `sequence` |
| -------- | --------------------------------------------------------------- | ------------- | ---------- |
| `thread` | A new thread, or a change to a field that the thread read shows | The thread ID | Always 0   |

A change of `createdByName` sends no notice. The reader sees it on the next
read, as the [live channel](./live-channel.md#notices) says.

On a `thread` notice and on each [resync](./live-channel.md#resync), the app
reads the list again. While a visible tab has no open socket, the app reads
the list every 15 seconds.

While the [command palette](./viewer-chrome-palette.md#tabs) lists the archived
threads, it reads them again after such a read succeeds, so a thread that
another person archives or restores moves to its other group. One read of the
archived threads runs at a time, and one more follows for all the list reads
that succeeded while it ran. When such a later read fails, the palette keeps
the list, unless the reader lost access to the threads.

The answer of a write wins over a list read that started before it, and it
starts one more read. Reason: the answers of two writes can arrive in the
other order.
