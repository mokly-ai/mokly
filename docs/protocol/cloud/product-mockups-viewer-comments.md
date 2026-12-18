# Product Mockups: Viewer Comments

Status: The drawings show Open and Resolved without counts and without All,
"Comment" in place of "Post comment", no "Discard this draft?" question with
Discard and Keep writing, three placeholder rows in place of one, and the pick
prompt over the stage, until Milestone 11
(`plans/screen-comments.md#milestone-11-mockups-of-the-comments-place`) of the
screen comments plan redraws them. The drawing of a deleted first comment,
`product/viewer/standalone/comments/thread/deleted`, names the author of the
first reply on its row and its pin. Whom they name waits for decision 12 of
that plan
(`plans/screen-comments.md#12-the-thread-author-after-its-first-comment-goes`).

This inventory is part of [Product mockups: viewer](./product-mockups-viewer.md).
It lists the drawings of [screen comments](./screen-comments.md): the
comments panel with its list, an open thread, a new thread, the writes, the
places of a thread in a later publication, and the threads of a merged pull
request. [Screen comments: viewer](./screen-comments-viewer.md) gives the
rules that the app follows. Its paths match the current source and generated
catalogue.

## Comments

| Path                                                        | State                                                                                          |
| ----------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| `product/viewer/standalone/comments`                        | The open threads of Home: on an instance, on an element and on the screen, with their pins     |
| `product/viewer/standalone/comments/empty`                  | Home has no open thread: No comments yet, and no pin                                           |
| `product/viewer/standalone/comments/loading`                | The list reads: its rows in their placeholder form                                             |
| `product/viewer/standalone/comments/error`                  | The list read failed: Comments couldn’t load, with Try again and Details                       |
| `product/viewer/standalone/comments/resolved`               | Show is on Resolved: the resolved thread on the first card                                     |
| `product/viewer/standalone/comments/new`                    | The composer of a new thread on the screen                                                     |
| `product/viewer/standalone/comments/new/pick`               | The pick of a part runs, with its prompt over the stage                                        |
| `product/viewer/standalone/comments/new/part`               | A picked heading inside the card: Comment on offers Screen, Card · feature and Heading         |
| `product/viewer/standalone/comments/new/posting`            | Comment posts: Posting…, with the text kept in the disabled field                              |
| `product/viewer/standalone/comments/thread`                 | Maya Chen's thread on Button · hero, with the reader's own reply                               |
| `product/viewer/standalone/comments/thread/element`         | A thread on the heading, an element                                                            |
| `product/viewer/standalone/comments/thread/screen`          | A thread on the whole screen, which has no pin                                                 |
| `product/viewer/standalone/comments/thread/resolved`        | The resolved thread on the first card, with Reopen                                             |
| `product/viewer/standalone/comments/thread/deleted`         | A deleted first comment with replies: Comment deleted                                          |
| `product/viewer/standalone/comments/thread/own`             | Edit of the reader's own reply, with Cancel and Save                                           |
| `product/viewer/standalone/comments/thread/own/delete`      | Delete of the reader's own reply: Delete this comment?                                         |
| `product/viewer/standalone/comments/thread/own/conflict`    | A version conflict: the text kept, with This thread changed. Check your text, then save again. |
| `product/viewer/standalone/comments/thread/refused`         | A refused reply: the cause, Try again and Details                                              |
| `product/viewer/standalone/comments/thread/refused/sending` | The reply posts: Replying…                                                                     |
| `product/viewer/standalone/comments/place`                  | A later publication: one exact pin, one guess and two threads not in this publication          |
| `product/viewer/standalone/comments/place/guess`            | The guessed thread open: This part may have moved.                                             |
| `product/viewer/standalone/comments/place/not-here`         | A thread not in this publication open: Not in this publication, with View original             |
| `product/viewer/standalone/comments/place/expired`          | Its origin publication expired: The original publication has expired.                          |
| `product/viewer/pull-request/comments`                      | Pull request #1 merged: the list and the pins, with the read-only line in the composer's place |
| `product/viewer/pull-request/comments/thread`               | A thread of the merged pull request, with no Resolve, Reply, Edit or Delete                    |

The modules of these screens are the `comments-*.tsx` modules under
`src/screens/product/viewer/`. Their entries live under
`src/entries/product/viewer/standalone/comments/`, and the merged pull request
in `src/entries/product/viewer/pull-request/comments.mockup.tsx`. Each draws
the ready viewer, and each is a screen with its states as its variants. The
words of every drawing come from `src/fixtures/comment-copy.ts`. The app
writes the same words.

## The Thread Composition

The open thread draws the registered `design/comment-thread` composition. It
takes a list of comments, each with its author, initials, age, whole time,
an own flag and an edit flag, and the slots `actions` and `editor`. The
`actions` slot holds Resolve or Reopen. The `editor` slot takes the place of
the text of the comment that the reader edits or deletes.

| Path                             | State                                        |
| -------------------------------- | -------------------------------------------- |
| `design/comment-thread/open`     | An open thread with one comment              |
| `design/comment-thread/resolved` | A resolved thread with a reply               |
| `design/comment-thread/own`      | The reader's own reply, with Edit and Delete |
| `design/comment-thread/deleted`  | A deleted comment with a reply               |

## Rules That The Drawings Show

- Each row is one link, which opens its thread. A row names the thread
  author, the part and its place words, the first comment and the count of
  the replies. Catalogue rows show no comment counts.
- A pin is a button over the top end corner of its part, with the initials of
  the thread author. Its name gives that person and the part. The open
  thread's pin shows as selected, with an outline around its part. A guessed
  place adds a question mark to the pin.
- Opening a thread on a part moves the stage to the frame of that part. A
  thread on the screen, and a thread not in this publication, keep the view.
- The pick of a part leaves the stage undimmed. A press on any element picks
  it.
- A write keeps its text in the disabled field while it runs. A refused write
  keeps the text and shows the shared write failure in the place of the
  button.
- A deleted comment with replies is one muted line, Comment deleted, without
  its author or its time.
- On a merged pull request, the read-only line stands in the place of the
  composer, so there is no new thread and no pick.

Open these drawings from the catalogue tree. A row and a pin lead to the
drawing of their thread open, where one exists.
