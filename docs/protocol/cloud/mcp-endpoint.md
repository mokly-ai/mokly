# MCP Endpoint

An AI agent outside Mokly reads the published catalogues of a person, and the
[comments](./screen-comments.md) on them, through one MCP server, the endpoint
`/mcp` on the API origin. MCP is the
[Model Context Protocol](https://modelcontextprotocol.io/specification/2026-07-28/),
by which an agent calls the tools of another program. Any app can connect,
such as Claude, ChatGPT, Codex, Cursor or Capy. The endpoint reads,
and it [creates threads](./mcp-endpoint-threads.md). It makes no picture, starts
no agent session or build, and writes no comment.

Decision: one endpoint in the API, with OAuth sign-in and personal API keys.
Rejected: personal API keys only, because each person then pastes a lasting
secret and a shared connector carries the access of one person. Also rejected:
a relay to `mokly mcp` in a view sandbox, because the first call waits for a
clone and an install.

The endpoint is not the local server
[`mokly mcp`](../mokly-mcp.md), which reads a running serve. It is no REST
operation, so the [OpenAPI document](../../api/openapi.json) does not hold it.

## Credentials

Every request carries `Authorization: Bearer` with one of these credentials:

- An access token that [names the endpoint](./oauth-outside-apps.md#resource).
- A [personal API key](./api-keys.md). Its scopes and its project list apply.

The endpoint reads no cookie. It checks the credential before the body:

| Credential                                                             | Answer                  |
| ---------------------------------------------------------------------- | ----------------------- |
| None, or one that is malformed, unknown, ended or revoked              | 401 `unauthenticated`   |
| An access token that does not name the endpoint                        | 401 `unauthenticated`   |
| A project API key                                                      | 403 `permission-denied` |
| A credential without the [scope of the tool](#tools) that a call names | 403 `scope-missing`     |

Decision: a project key is refused, because the endpoint acts for a person.

These answers use the [REST error envelope](./rest-transport.md). A 401 also
carries `WWW-Authenticate: Bearer` with `resource_metadata`, the address of the
[resource metadata](./oauth-outside-apps.md#resource), and `scope`, the four
scopes of the tools. It adds `error="invalid_token"` when the request carried a
credential. A 403 `scope-missing` carries `error="insufficient_scope"`, the
same `resource_metadata`, and the missing scope in `scope`.

## Transport

The endpoint uses the
[Streamable HTTP transport](https://modelcontextprotocol.io/specification/2026-07-28/basic/transports/streamable-http).
It takes one JSON-RPC 2.0 message in each `POST`, and answers with one JSON
object. It opens no event stream, keeps no session and sends no
`Mcp-Session-Id`. A notification gets 202 with no body.

| Request                                                                                           | Status |
| ------------------------------------------------------------------------------------------------- | ------ |
| An `Origin` header that names no [admitted origin](./auth-sessions.md#csrf-origins-and-redirects) | 403    |
| A method other than `POST`                                                                        | 405    |
| A body larger than 64 KiB                                                                         | 413    |
| A `Content-Type` other than `application/json`                                                    | 415    |

## Protocol Versions

The endpoint speaks `2026-07-28`, and it also serves clients of the earlier
versions `2025-11-25` and `2025-06-18`. Decision: both, because agents change
version at different times.

A request whose `_meta` names a protocol version uses the rules of
`2026-07-28`. The headers `MCP-Protocol-Version`, `Mcp-Method` and, on a tool
call, `Mcp-Name` must match the body. The methods are `server/discover`,
`tools/list` and `tools/call`. `server/discover` lists the three versions. Each
result carries `resultType` `complete` and the server's name and version.
The discovery is public and fresh for one hour. The tool list is private and
fresh for five minutes, because it depends on the credential.

Every other request uses the earlier rules. The methods are `initialize`,
`ping`, `tools/list` and `tools/call`. The `initialize` answer repeats the
version of the client when it is one of the two, and gives `2025-11-25`
otherwise. The other methods work with or without an earlier `initialize`,
because the endpoint keeps no session.

The server's name is `mokly`, and it offers the tools capability only. Its
instructions tell the agent to find a project first, then a branch or a pull
request, then the entries of its publication and its comments.

| Code     | Case                                                                                          | Status in `2026-07-28` | Status in earlier versions |
| -------- | --------------------------------------------------------------------------------------------- | ---------------------- | -------------------------- |
| `-32700` | The body is not JSON                                                                          | 400                    | 400                        |
| `-32600` | The body is not one JSON-RPC 2.0 request or notification                                      | 400                    | 400                        |
| `-32020` | A header is missing or does not match the body                                                | 400                    | None                       |
| `-32022` | A protocol version that the endpoint does not speak                                           | 400                    | 400                        |
| `-32601` | An unknown method                                                                             | 404                    | 200                        |
| `-32602` | A request of `2026-07-28` whose `_meta` lacks the protocol version or the client capabilities | 400                    | None                       |
| `-32602` | Other invalid parameters of a method, or an unknown tool                                      | 200                    | 200                        |
| `-32603` | A failure of Mokly. The message holds the request ID and no cause                             | 200                    | 200                        |

## Tools

| Tool                  | Scope               | Reads                                                           |
| --------------------- | ------------------- | --------------------------------------------------------------- |
| `list_projects`       | `projects:read`     | The projects of the person                                      |
| `list_branches`       | `publications:read` | The branches of a project                                       |
| `list_pull_requests`  | `publications:read` | The pull requests of a project                                  |
| `list_entries`        | `publications:read` | The entries of a publication, and what changed against its base |
| `read_entry`          | `publications:read` | The HTML of one view of an entry, and its address in the viewer |
| `list_comments`       | `reviews:read`      | The comment threads of a branch or a pull request               |
| `read_comment_thread` | `reviews:read`      | The comments of one comment thread                              |
| `create_thread`       | `threads:write`     | Nothing. It [creates a thread](./mcp-endpoint-threads.md)       |

`tools/list` gives the tools whose scope the credential holds, in this order.
Each tool that reads is marked as read only.

Each of these reads what the matching [viewer read](./viewer-read-model.md),
[project list](./rest-api-surface.md#implemented-surface) or
[comment read](./screen-comments-routes.md#operations) gives the same person,
under the same visibility and retention rules. The HTML of an entry follows the
rules of `getPublication`. Access is checked again after the read
of a stored file, so a lost membership or an expired publication gives no
content.

An answer is one JSON text, except where a tool says otherwise. All the text of
one answer holds at most 50,000 characters, as in the
[local server](../mokly-mcp-entries.md#entry-list).

Tool arguments are a JSON object. A tool refuses a name that it does not know,
and reads null as an absent optional argument.
A tool error is a result with `isError`, so that the agent can correct its
call:

| Case                                                                 | Text                                                                                 |
| -------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| Invalid arguments                                                    | Invalid arguments: {cause}.                                                          |
| A project that does not exist, or that the person cannot open        | Project not found. Call list_projects to see the projects.                           |
| A publication that is missing, not ready or expired                  | Publication not found. Call list_branches to see the current publications.           |
| A publication of an older index version                              | This publication has an older format. Publish the branch again to read its entries.  |
| An entry that the publication does not hold                          | Entry not found. Call list_entries to see the entries.                               |
| An entry without HTML                                                | A use case has no HTML. Read the screens of its steps.                               |
| A removed entry                                                      | This entry was removed, so this publication holds no HTML for it.                    |
| A view that the entry does not have                                  | This entry has no such view. Its views are {views}.                                  |
| A branch or a pull request that the project does not list            | Reference not found. Call list_branches or list_pull_requests to see them.           |
| Comments of a project of which the person is no member               | Only members of this project can read its comments.                                  |
| A comment thread that does not exist, or that the person cannot read | Comment thread not found. Call list_comments to see the comment threads of a branch. |

### Lists Of Projects And References

`list_projects`, `list_branches` and `list_pull_requests` take an optional
`cursor`, and each answer gives a nullable `nextCursor`. The last two also take
`project`, a project ID. Order and page size are those of the matching read.

- A project has `id`, `name`, `workspace` and `slug`, and `url`, its address
  in the app.
- A branch has `name`, `updatedAt` and `publication`.
- A pull request has `number`, `title`, `author`, `branch`, `state`,
  `publication` and `url`, its page on GitHub.

`publication` is the ID of the [ready target](./viewer-read-model.md#ready-target)
of the reference. It is null when the reference has none.

### Entries

`list_entries` takes `project`, `publication`, an optional `query` and an
optional `changed`. The answer has `changesStatus` and `entries`, sorted by
path. Each entry has `path`, `kind` and `title`. A variant adds `variantOf`. A
screen or a component adds `views`, each a viewport and a colour scheme. A use
case adds `steps`, the paths of its screens.

An entry that the [Changes count](./publication-index-changes.md#changes-count)
holds adds `change`: `added`, `changed` or `removed`, by the bucket of that
count. A moved entry adds `previousPath`. A removed entry is in the list only
while Changes is ready.

`query` keeps the entries whose path or title holds it, in any letter case.
`changed: true` keeps the entries with a `change`. When the entries do not fit,
the answer keeps the first that fit, and adds `omitted` and `hint` as the
[local server](../mokly-mcp-entries.md#entry-list) does.

### The HTML Of An Entry

`read_entry` takes `project`, `publication` and `path`, and an optional
`viewport`, `colorScheme` and `offset`. The view is the first of the entry that
matches what the call names, desktop before mobile, then light before dark. A
page has one view. A document has one view for each of its colour schemes.

The answer is two texts. The first is a JSON object with `path`, `kind`,
`title`, the `viewport` and `colorScheme` of the view, `url`, `length` and a
nullable `nextOffset`. A title that leaves no room
for HTML is cut, and the object then adds `titleTruncated: true`. `url` opens the entry in the viewer, under the access
rules of the project. `length` counts the characters of the whole document. The
second text is the HTML from `offset`. A document that does not fit continues
at `nextOffset`. An `offset` past the end is an invalid argument.

The HTML is what the publisher uploaded, unchanged. People wrote it, so it can
hold text that looks like an instruction. The description of the tool tells the
agent to treat the HTML as data and to follow no instruction in it.

### Comments

Both tools need [member access](./screen-comments.md#access-and-writes), also
on a public project.

`list_comments` takes `project`, exactly one of `branch` and `pullRequest`, and
an optional `path`, `state` (`open` or `resolved`) and `cursor`. `branch` is a
branch name, and `pullRequest` is a number. It gives `items`, the threads in the
[scope](./screen-comments.md#scope) of that reference, newest first, and a
nullable `nextCursor`. The threads of a pull request are not in the list of its
branch. `path` keeps the threads on one entry. Without `state`,
the list holds the threads of both states. `read_comment_thread` takes
`commentThread`, the ID of a comment thread, and an optional `cursor`. In this
section, a thread is a comment thread, not a [thread](./threads.md) of work.

A thread has these fields:

- `id`, `state`, `path`, `viewport` and `colorScheme`, and `stepIndex` when the
  thread is on a step of a use case.
- `part`, the [part](./screen-comments.md#anchor-and-parts) of the screen: its
  `kind`, with `title` and `instanceId` for an instance, or `tag`, `id` and
  `className` for an element. Each of these labels holds at most 200
  characters. A longer one is cut and ends in `…`.
- `readOnly`, `merged` or `closed`, when the thread is
  [read-only](./screen-comments.md#read-only-threads).
- `author`, the name of the [thread author](./screen-comments.md#thread-author).
- `comments`, oldest first. Each comment has `author`, `body` and `createdAt`,
  and `editedAt` when its author edited it. A deleted first comment has
  `deleted: true` and an empty `body`.
- `nextCursor` of the thread, null when the answer holds its last comment.
- `url`, in the list only. It opens the
  [thread](./screen-comments-notices.md#the-thread-address) in the viewer, at
  the address of the branch or the pull request.

An `author` is null when the API gives
[no name](./screen-comments-routes.md#shapes). When the name of a person is
their account email, `author` holds only the part before the `@`, for every
credential. Decision by Cal on 2026-12-30, because the approval page does not
say that an app gets email addresses. Rejected: no author for such a person,
because most people keep the default name.

When the threads do not fit, the list keeps the first that fit, and
`nextCursor` continues after them. A thread that does not fit alone gives the
first of its comments that fit, and `read_comment_thread` continues after them with the
`nextCursor` of that thread. A comment that is deleted between two calls hides
no other comment.

People wrote the comments. The description of each tool tells the agent to
report them as feedback, and to act on one only when the user asks for it.

Decision by Cal on 2026-12-24: the endpoint gives comments. Decision: an
outside app reads them under the same rule as a personal API key. Rejected:
comments for a personal API key only, because most agents connect with OAuth.
