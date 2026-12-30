# Product Mockups: Viewer Comments

This inventory is part of [Product mockups: viewer](./product-mockups-viewer.md).
It lists the drawings of [screen comments](./screen-comments.md): the
Comments tab with its list, an open thread, a new thread, the writes, the
places of a thread in a later publication, and the threads of a merged pull
request. [Screen comments: viewer](./screen-comments-viewer.md) gives the
rules that the app follows. Its paths match the current source and generated
catalogue.

## Comments

| Path                                                | State                                                                                                |
| --------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `app/viewer/branch/comments`                        | The open threads of Home: on an instance, on an element and on the screen, with their pins           |
| `app/viewer/branch/comments/empty`                  | Home has no thread: No comments yet, and no pin                                                      |
| `app/viewer/branch/comments/loading`                | The list reads: one placeholder row                                                                  |
| `app/viewer/branch/comments/error`                  | The list read failed: Comments couldn’t load, with Try again and Details                             |
| `app/viewer/branch/comments/resolved`               | The filter is on Resolved: the resolved thread on the first card                                     |
| `app/viewer/branch/comments/new`                    | The composer of a new thread on the screen                                                           |
| `app/viewer/branch/comments/new/pick`               | The pick of a part runs, with its prompt in the bar and the phone sheet closed                       |
| `app/viewer/branch/comments/new/part`               | A picked heading inside the card: Comment on offers Screen, Card · feature and Heading               |
| `app/viewer/branch/comments/new/posting`            | Comment posts: Posting…, with the text kept in the disabled field                                    |
| `app/viewer/branch/comments/new/discard`            | The reader leaves with an unsent draft: Discard this draft?, with Keep writing and Discard           |
| `app/viewer/branch/comments/closed`                 | The phone sheet closed on the Comments tab: the pins stay                                            |
| `app/viewer/branch/comments/hidden`                 | The stage shows one view: the rows of the other views have the eye-off mark                          |
| `app/viewer/branch/comments/hidden/thread`          | A thread on a hidden view open: This view is hidden., with Show it                                   |
| `app/viewer/branch/comments/thread`                 | Maya Chen's thread on Button · hero, with the reader's own reply                                     |
| `app/viewer/branch/comments/thread/element`         | A thread on the heading, an element                                                                  |
| `app/viewer/branch/comments/thread/screen`          | A thread on the whole screen, which has no pin                                                       |
| `app/viewer/branch/comments/thread/resolved`        | The resolved thread on the first card, with Reopen                                                   |
| `app/viewer/branch/comments/thread/deleted`         | A deleted first comment with replies: Comment deleted, with the thread author on the pin             |
| `app/viewer/branch/comments/thread/own`             | Edit of the reader's own reply, with Cancel and Save                                                 |
| `app/viewer/branch/comments/thread/own/menu`        | The open menu of the reader's own reply: Edit and Delete                                             |
| `app/viewer/branch/comments/thread/own/delete`      | Delete of the reader's own reply: Delete this comment?                                               |
| `app/viewer/branch/comments/thread/own/conflict`    | A version conflict: the text kept, with This conversation changed. Check your text, then save again. |
| `app/viewer/branch/comments/thread/refused`         | A refused reply: the cause, Try again and Details                                                    |
| `app/viewer/branch/comments/thread/refused/sending` | The reply posts: Replying…                                                                           |
| `app/viewer/branch/comments/place`                  | A later publication: one exact pin, one guess and one thread whose part is not on the screen         |
| `app/viewer/branch/comments/place/guess`            | The guessed thread open: This part may have moved.                                                   |
| `app/viewer/branch/comments/place/not-here`         | A thread whose part is not on the screen, open: Not on this screen, with View original               |
| `app/viewer/pull-request/comments`                  | Pull request #1 merged: the list and the pins, with the read-only line in the composer's place       |
| `app/viewer/pull-request/comments/thread`           | A thread of the merged pull request: no Resolve, Reply or Edit, and Delete stays                     |
| `app/viewer/pull-request/comments/closed`           | Pull request #1 closed without a merge: the same screen, with its own read-only line                 |

The modules of these screens are the `comments-*.tsx` modules under
`src/screens/product/viewer/`. Their entries live under
`src/entries/app/viewer/branch/comments/`, and the merged pull request
in `src/entries/app/viewer/pull-request/comments.mockup.tsx`. Each draws
the ready viewer, and each is a screen with its states as its variants. The
words of every drawing come from `src/fixtures/comment-copy.ts`. The app
writes the same words.

## The Thread Composition

The open thread draws the registered `content/comment-thread` composition. It
takes a list of comments, each with its author, initials, age, whole time,
an own flag and an edit flag, and the slots `actions` and `editor`. The
`actions` slot holds Resolve or Reopen. The `editor` slot takes the place of
the text of the comment that the reader edits or deletes.

| Path                              | State                                        |
| --------------------------------- | -------------------------------------------- |
| `content/comment-thread/open`     | An open thread with one comment              |
| `content/comment-thread/resolved` | A resolved thread with a reply               |
| `content/comment-thread/own`      | The reader's own reply, with Edit and Delete |
| `content/comment-thread/deleted`  | A deleted comment with a reply               |

## Rules That The Drawings Show

- Each row is one link, which opens its thread. A row names the thread
  author, the part and its place words, the first comment and the count of
  the replies. Catalogue rows show no comment counts.
- A pin is a button over the top end corner of its part, with the initials of
  the thread author. Its name gives that person and the part. The open
  thread's pin shows as selected, with an outline around its part. A guessed
  place adds a warning mark to the pin.
- Opening a thread on a part moves the stage to the frame of that part. A
  thread on the screen, and a thread whose part is not on the screen, keep the view.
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
