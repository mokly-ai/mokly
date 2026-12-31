# MCP Endpoint: Threads

An agent starts a [thread](./threads.md), a named piece of work on one branch,
with the tool `create_thread` of the [MCP endpoint](./mcp-endpoint.md). The
thread belongs to the person of the credential, and every member of the project
sees it. The tool never starts Claude and sends no message.

Decision by Cal on 2026-12-30: one tool with an optional branch. Rejected: a
second tool for an existing branch, because two tools for one result confuse.
Also rejected: a first message, because an outside app could then spend for the
workspace.

## The Call

| Argument      | Required         | Value                                                                       |
| ------------- | ---------------- | --------------------------------------------------------------------------- |
| `project`     | Yes              | A project ID                                                                |
| `title`       | Without `branch` | The [title](./threads.md#titles) of a new thread                            |
| `branch`      | No               | A branch that the project lists                                             |
| `startBranch` | No               | The branch to start from, the default branch when absent. Not with `branch` |

- Without `branch`, the tool makes the thread and a new branch on GitHub, as
  [`createThread`](./threads.md#create) does for a title alone. A repeat makes
  a second thread and a second branch.
- With `branch`, the tool answers the thread of that branch, as
  [`openThread`](./threads.md#open) does. It makes a thread when the branch has
  none, and it restores an archived one. It changes nothing on GitHub.
- `title` with `branch` names the thread only when the call makes it. A thread
  that exists keeps its title.
- A `branch` that the project does not list is an error, and the tool makes no
  branch. Decision: a typing mistake must leave no branch on GitHub.

The call needs the scope `threads:write` and the role of a session start. A new
branch also needs the connected GitHub account of the person.

`tools/list` leaves the tool out where the API answers `operation-unavailable`
to `createThread`. A call there names an unknown tool.

The tool is not marked as read only, as destructive or as idempotent. Its
description says that it makes a branch on GitHub in the name of the person,
and that one call is enough.

## The Answer

The answer is one JSON text with `id`, `shortId`, `title`, `branch`, a nullable
`startBranch`, `url` and `created`. `url` is the
[address of the thread](./viewer-chrome-threads.md) in the viewer. `created` is
false when the branch had a thread already. The answer does not name the person
who made the thread, because that name can be an email address.

## Errors

The endpoint checks the credential again when it stores the thread. A
credential that ended by then gets 401, and Mokly deletes the new branch on a
best effort.

These cases add to the [tool errors](./mcp-endpoint.md#tools) of the endpoint:

| Case                                                         | Text                                                                                           |
| ------------------------------------------------------------ | ---------------------------------------------------------------------------------------------- |
| The person is a reviewer or no member                        | Only project members who can edit can create threads.                                          |
| A project without a linked GitHub repository                 | This project has no GitHub repository, so it cannot have threads.                              |
| A new branch, and the person has no connected GitHub account | Connect a GitHub account in Mokly, then try again.                                             |
| Mokly cannot use the GitHub sign-in of the person            | Sign in to GitHub again in Mokly, then try again.                                              |
| A new branch in a private project without the Team plan      | A new branch in a private project needs the Team plan.                                         |
| A `branch` that the project does not list                    | Mokly does not have this branch. Push it and try again, or leave out branch to make a new one. |
| A `branch` that is the default branch                        | The default branch cannot have a thread. Leave out branch to make a new one.                   |
| A `startBranch` that GitHub does not have                    | GitHub does not have this start branch. Leave out startBranch to use the default branch.       |
| GitHub refuses the new branch                                | GitHub refused the new branch. Check the branch rules of the repository.                       |
| Mokly has no access to the repository of the project         | Mokly cannot reach the GitHub repository of this project. Check its connection in Mokly.       |
| GitHub gives no answer, or it limits the calls               | GitHub is not available now. Try again later.                                                  |
