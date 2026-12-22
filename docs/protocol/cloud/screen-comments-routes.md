# Screen Comments: Routes

Status: The seven comment routes still answer 503 `operation-unavailable`, until
Milestone 6
(`plans/screen-comments.md#milestone-6-comment-service-routes-and-notices`) of
the screen comments plan. Who the thread author is after its first comment is
deleted, and so who resolves the thread then, waits for decision 12 of that plan
(`plans/screen-comments.md#12-the-thread-author-after-its-first-comment-goes`).

This is the API sub-contract of [Screen comments](./screen-comments.md): the
operations, their shapes and their refusals.
[Screen comments: notices](./screen-comments-notices.md) gives the live
notices and the reads that follow them.
The [REST API](./rest-api.md) gives the rules that every route shares:
authentication, CSRF, rate limits, availability, internal errors and the
status of each reason.

## Operations

| Operation       | Method and path                                                     | Scope           | Body            | Success            |
| --------------- | ------------------------------------------------------------------- | --------------- | --------------- | ------------------ |
| `listThreads`   | `GET /v1/projects/{projectId}/publications/{publicationId}/threads` | `reviews:read`  | None            | 200 `Page<Thread>` |
| `createThread`  | `POST /v1/projects/{projectId}/threads`                             | `reviews:write` | `CreateThread`  | 201 `Thread`       |
| `getThread`     | `GET /v1/threads/{threadId}`                                        | `reviews:read`  | None            | 200 `Thread`       |
| `resolveThread` | `PATCH /v1/threads/{threadId}`                                      | `reviews:write` | `ResolveThread` | 200 `Thread`       |
| `replyToThread` | `POST /v1/threads/{threadId}/comments`                              | `reviews:write` | `Reply`         | 201 `Comment`      |
| `editComment`   | `PATCH /v1/comments/{commentId}`                                    | `reviews:write` | `UpdateComment` | 200 `Comment`      |
| `deleteComment` | `DELETE /v1/comments/{commentId}`                                   | `reviews:write` | `DeleteComment` | 204, no body       |

Each ID in a path is a UUID. `createThread` and `replyToThread` require an
`Idempotency-Key` header, as [Versions and retries](#versions-and-retries)
says. `listThreads` takes these optional query parameters:

| Parameter    | Values                                | When absent    |
| ------------ | ------------------------------------- | -------------- |
| `screenPath` | An `EntryPath`                        | Every screen   |
| `state`      | `open`, `resolved` or `all`           | `all`          |
| `viewport`   | `mobile` or `desktop`                 | Both viewports |
| `scheme`     | `light` or `dark`                     | Both schemes   |
| `cursor`     | The `nextCursor` of the previous page | The first page |
| `limit`      | An integer from 1 to 100              | 50             |

`screenPath`, `state` and `viewport` filter by the same field of the thread
or its anchor, and `scheme` by `colorScheme`. The list holds only the threads
in the [scope](./screen-comments.md#scope) of the publication. It orders them
newest first, by the creation time of their first comment, and by thread ID
for equal times. Each item is a full thread with its comments.

## Shapes

```ts
interface Anchor {
  publicationId: string;
  screenPath: string;
  stepIndex?: number;
  viewport: "mobile" | "desktop";
  colorScheme: "light" | "dark";
  part: AnchorPart;
}
type AnchorPart =
  | { kind: "screen" }
  | { kind: "instance"; key: string; title: string; instanceId: string }
  | {
      kind: "element";
      owner: ElementOwner | null;
      path: number[];
      tag: string;
      id: string | null;
      className: string | null;
      text: number;
    };
type ElementOwner =
  { kind: "root" } | { kind: "instance" | "slot"; key: string; copy: number };
interface Thread {
  id: string;
  branch: string;
  anchor: Anchor;
  state: "open" | "resolved";
  readOnly: "merged" | "closed" | null;
  originExpired: boolean;
  version: number;
  comments: Comment[];
  canReply: boolean;
  canResolve: boolean;
}
interface Comment {
  id: string;
  authorId: string | null;
  authorName: string | null;
  body: string;
  createdAt: string;
  updatedAt: string;
  deleted: boolean;
  version: number;
  canEdit: boolean;
  canDelete: boolean;
}
```

| Shape           | Fields                                                                |
| --------------- | --------------------------------------------------------------------- |
| `Page<Thread>`  | `items: Thread[]`, `nextCursor: string \| null`, the shared list page |
| `CreateThread`  | `anchor: Anchor`, `body: string`                                      |
| `ResolveThread` | `state: "open" \| "resolved"`, `version: number`                      |
| `Reply`         | `body: string`                                                        |
| `UpdateComment` | `body: string`, `version: number`                                     |
| `DeleteComment` | `version: number`                                                     |

Every field is required, except `stepIndex`. No object takes another field.
IDs are UUIDs, and times are RFC 3339 UTC.

- `branch` is the branch name of the thread's
  [scope](./screen-comments.md#scope).
- `readOnly` is `merged` or `closed` when the stored state of the thread's
  pull request is merged, or closed without a merge. It is null otherwise.
- `originExpired` is true when the origin publication has expired.
- `comments` holds one comment or more, oldest first, tombstones in place.
  The [thread author](./screen-comments.md#thread-author) is the author of
  the first comment, while that comment stays.
- `authorId` and `authorName` are null on a deleted comment, and when the
  account of the author is gone.
- `updatedAt` is the time of the last edit. It equals `createdAt` when the
  comment was never edited, and on a deleted comment.
- A deleted comment has `deleted` true, `body` `""`, `canEdit` false and
  `canDelete` false, and keeps its last `version`.

## Anchors

The anchor takes these forms:

- `screenPath` meets the shared `EntryPath` schema and the server checks of
  share links: it names no Windows device name and has no first segment
  `mokly-generated`, as [Viewer address
  state](./viewer-address-state.md#selection-mapping) says.
- `stepIndex` is an integer of 0 or more. It is absent for a screen outside a
  use case.
- Each `key` is exactly 64 lowercase hexadecimal characters.
- `title` and `instanceId` each hold 1 to 1,024 characters. `title` is the
  component's title and `instanceId` the instance id, from the usage of the
  picked frame. The server checks only their form.
- `copy` is an integer of 0 or more.
- `path` holds 1 to 1,024 integers of 0 or more.
- `tag` holds 1 to 1,024 characters.
- `id` and `className` are null or hold at most 1,024 characters.
- `text` is an integer from 0 to 4,294,967,295.

A request body that breaks the schema returns `validation-failed`. An anchor
that meets the schema but fails the
[anchor check](./screen-comments.md#anchor-and-parts) returns
`invalid-anchor`.

## Bodies

`body` is a string. After trimming the white space at both ends, it holds 1
to 5,000 characters. A shorter or a longer body returns `validation-failed`.
The server stores the trimmed text, with its line breaks. The 16 KiB body
limit of [REST transport](./rest-transport.md) applies too. So a body of many
multi-byte characters can reach that limit before 5,000 characters, and then
gets `payload-too-large`.

## Flags

- `Publication.canComment` is true when the caller has member access, a
  bearer also holds `reviews:write`, the publication is ready and unexpired,
  and the stored state of its pull request is neither closed nor merged.
- `canReply` is true when the caller can write comments and the thread is not
  read-only.
- `canResolve` is true when `canReply` is true and the caller is the
  [thread author](./screen-comments.md#thread-author) or has project
  administration.
- `canEdit` is true for the author of a comment that is not deleted, on a
  thread that is not read-only. A bearer also needs `reviews:write`.
- `canDelete` is true for a comment that is not deleted, when the caller is
  its author or has project administration, also on a read-only thread. A
  bearer also needs `reviews:write`.

## Versions And Retries

`Thread.version` starts at 1. Each write to the thread or to one of its
comments raises it. So a resolve or a reopen conflicts after any write that
the reader has not read. `Comment.version` starts at 1, and each edit of that
comment raises it.

`resolveThread` takes the latest `Thread.version`. `editComment` and
`deleteComment` take the latest `Comment.version`. A stale version returns
`version-conflict`, with `{currentVersion}` of that record. A resolve to the
state that the thread already has, with the latest version, changes nothing
and answers 200 with the thread.

`createThread` and `replyToThread` take an `Idempotency-Key` UUID. The client
sends a new key for each new command and the same key for each retry of it.
The server keeps the key with the new thread or comment. A key is unique in
the project for each author and operation. A request with a key that the
author already used for the same operation returns that record as it is now,
with 201, whatever its body says. This holds also after a delete keeps the
comment as a tombstone. A delete that removes the record removes its key: the
delete of a reply, and the delete of the only comment of a thread, which
deletes the thread. A later request with that key then makes a new record.

## Refusals

A caller without member access gets `not-found` on every comment route, as on
the build reads. A bearer without the scope of the route gets `scope-missing`,
at the [check point](./scopes.md#the-check-point). The domain reasons of each
operation:

| Operation       | Reasons                                                                                                          |
| --------------- | ---------------------------------------------------------------------------------------------------------------- |
| `listThreads`   | `validation-failed`; `not-found`, also when the publication is not a ready, unexpired publication of the project |
| `createThread`  | `validation-failed`, `invalid-anchor`, `review-closed`, `not-found`                                              |
| `getThread`     | `not-found`                                                                                                      |
| `resolveThread` | `validation-failed`, `not-found`, `review-closed`, `permission-denied`, `version-conflict`                       |
| `replyToThread` | `validation-failed`, `not-found`, `review-closed`                                                                |
| `editComment`   | `validation-failed`, `not-found`, `review-closed`, `permission-denied`, `version-conflict`                       |
| `deleteComment` | `validation-failed`, `not-found`, `permission-denied`, `version-conflict`                                        |

`resolveThread` returns `permission-denied` when the caller is neither the
thread author nor has project administration. `editComment` returns it when
the caller is not the author. `deleteComment` returns it when the caller is
neither the author nor has project administration.
An edit or a delete of a deleted comment returns `not-found`.

After the check point, the server checks in this order: the body, access, the
anchor, the read-only rule, the author rule, then the version. The read-only
rule does not apply to `deleteComment`. A request with
a used `Idempotency-Key` gets its stored record after the access check. The
[REST API](./rest-api.md#reason-catalogue) gives the status of each reason and
the shared reasons of every route.
