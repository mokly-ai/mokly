# Screen Comments: Notices

Status: The notice kind and the address key are still `thread` until Milestone 5 of the threads plan (`plans/threads.md#milestone-5-comment-threads-take-their-new-name`).

This is the notices sub-contract of [Screen comments](./screen-comments.md):
the live notices of comment threads and comments, and the reads of the app that
follow them. [Screen comments: routes](./screen-comments-routes.md) gives the
operations and the shapes that this page names.

## Live Notices

Comments send one [notice kind](./live-channel.md#notices) to the live
sockets of their project whose credential holds `reviews:read`.

| Kind             | Sent on                                                            | `id`          | `sequence`                                |
| ---------------- | ------------------------------------------------------------------ | ------------- | ----------------------------------------- |
| `comment-thread` | A new thread, a reply, an edit, a delete, a resolve or a reopen    | The thread ID | The thread's `version` after the write    |
| `comment-thread` | The delete of the last comment with text, which deletes the thread | The thread ID | One more than the thread's last `version` |

A read of a deleted thread returns `not-found`. A resolve that changes nothing
sends no notice. Decision: one kind for a thread and its comments, rather than
a kind for each comment, because a thread read holds its comments.

The thread read takes some fields from other records: `authorId` and
`authorName` from the accounts, the flags from the roles, the grants and the
scopes, and `readOnly` from the stored pull request. A change of those sends
no notice. A reader sees it at
the next read, as the [live channel](./live-channel.md#notices) says.

## Reads

The app holds the threads of the shown screen in every state, and the filter
chooses which rows show. On a `comment-thread` notice, the app reads that thread with
`getCommentThread`:

- When the read returns `not-found`, the app removes the thread.
- When the thread's `branch` and `pullRequest` are not the scope of the
  reference that the address names, the app ignores the thread and its later
  notices.
- When the app holds the thread, it replaces it. The filter and its counts
  follow the new `state`.
- Otherwise the app reads the list again. When the list then does not hold
  the thread, the app ignores the thread and its later notices, because a
  thread never changes its [scope](./screen-comments.md#scope).

On each socket open and on each [resync](./live-channel.md#resync), the app
reads the list again. The list holds the open thread too, because the open
thread is on the shown screen. While a visible tab has no open socket, the app
reads the list every 15 seconds. When a read of the list or of one thread fails
for a reason other than a refusal, the app does the same until a list read
succeeds, also with an open socket.

The answers of reads and writes can arrive in any order. A thread never goes
back to an older `version`. A comment that a write confirmed stays until a read
that started after that write answers. A read that started before the write
never takes the comment back. When a read started and answered during a write
and lacks its comment, the next read of the thread decides whether the comment
shows, because a member can have deleted it since.

## The Thread Address

The `commentThread` key of the
[address](./viewer-address-state.md#panels-settings-and-history) names the
open thread by its UUID. Opening a thread pushes one entry, as opening a panel
does. An address that
still has the earlier key `thread` gets this key in the same history entry.
Moving to another thread replaces that entry. The way back of the thread
removes it. An address that names a thread opens the viewer on the Comments tab.
When the address names a thread that the list of the shown screen does not hold,
the app reads the list of the whole reference. Only when that list holds the
thread does the app select its screen, or the use case that has the step of the
thread. The answer moves nothing once the reader left the viewer or the
reference. When the list does not hold it, or when the API refuses the reader the
comments, the app removes `commentThread` with a correction that keeps every other
key. While a thread shows open, Share adds its `commentThread` to the
[link](./viewer-address-state.md#sharing) that the app copies.
