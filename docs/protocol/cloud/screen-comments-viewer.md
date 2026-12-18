# Screen Comments: Viewer

Status: The app shows no comments until Milestone 7
(`plans/screen-comments.md#milestone-7-comments-in-the-app`) of the screen
comments plan. The place of the comments panel, its Comments control, its
phone form, and whether the pins show while the panel is closed wait for
Milestone 12 of that plan (`plans/screen-comments.md`). How a thread shows on
another view of its screen, such as the dark view of a thread that started on
the light view, waits for a decision of that plan.
What the name of a comment author holds waits for the follow-up item Default
display names hold the account email
(`plans/follow-ups/display-name-defaults-to-email.md`).

This is the app sub-contract of [Screen comments](./screen-comments.md): what
the [viewer](./viewer.md) of the app shows of comments. The
[routes](./screen-comments-routes.md) give the reads and the writes. The
[comment drawings](./product-mockups-viewer-comments.md) draw each state. The
comments panel uses the [shared controls](./shared-controls.md) and the
registered `design/comment-thread` composition.

## Who Sees Comments

Readers without member access see no comments: no pins, no comments panel
and no control for them. The app proves member access as it does for the
Agent tab. The project and the session reads prove it, as
[Viewer builds](./viewer-builds.md) says, and so does a readable private
project. On a public project, for a reader whose access neither proves, the
first list read is the probe. Its `not-found` or `permission-denied` hides the
comments. Until the probe answers, the app shows no comments.

## Pins

Each thread on a part whose
place is exact or a guess has a pin. A pin is a button over the top end
corner of its part, with the initials of the thread author. Its accessible
name gives that person and the part, such as "Maya Chen, Button · hero". A
thread without an author gets a pin without initials, and its name gives only
the part. A guessed place adds a warning mark to the pin and "may have moved"
to its name. A press on a pin opens its thread. The pin of the open thread
shows as selected, with an outline around its part. A thread on the screen
has no pin.

While the reader writes a new thread on a picked part, a draft pin with the
reader's initials shows as selected over that part, with its outline. The
draft pin is a picture, because the composer names the part.

## Places

The [place](./screen-comments.md#places-in-other-publications) of a thread
gives these words:

- A guess: the row says "May have moved", and the open thread says "This part
  may have moved."
- Not in this publication: the row and the open thread say "Not in this
  publication". The open thread offers View original.
- Not in this publication, after the origin publication expired
  (`originExpired`): the open thread says "The original publication has
  expired." and offers no control.

View original opens the origin publication of the thread at its screen and
view.

## Part Names

An instance shows as `{title} · {instanceId}` from its part, such as
`Button · hero`, as the [rows of Layers](../mokly-viewer-layers.md#rows) name
it. It shows so in every place, whether the shown publication places the part
or not. An element shows a word for its tag, such as Heading. A thread on the
screen shows Screen. Each part name has the glyph of its kind.

## The List

The head of the comments panel holds the title Comments and Close, whose name
is "Close comments". Under the head, Show switches the list between Open and
Resolved. Then come the rows, and at the foot one composer for new threads
and replies.

The list holds the threads of the screen that the stage shows, in the chosen
state. The list keeps the order of the read: newest first.

Each row is one link, which opens its thread. A row shows the avatar, the name
and the age of the thread author, the part name with its place words, the
first comment on two lines at most, and the count of the replies: "1 reply"
or "{n} replies". The row of a thread without an author names no person, and
its first comment shows as "Comment deleted". Catalogue rows show no comment
counts.

While the list reads, its rows stand in their placeholder form, and a screen
reader hears "Reading comments". An empty list says "No comments yet", or "No
resolved comments" under Resolved. A failed read says "Comments couldn’t
load" as an alert, with Try again, which reads the list again, and Details
with Mokly's reference. The composer stays, so a new thread can still post.

## The Open Thread

A row or a pin opens its thread. When the shown publication places the part,
opening the thread moves the stage to the frame of the part, with
`setStageView`. Otherwise the stage keeps its view.

The head of an open thread holds a way back to the list, named Comments, and
Close. Then come the part name as the heading of the thread, and the place
words. The thread shows its state, Open or Resolved, with Resolve or Reopen
beside it when `canResolve` is true. Then come its comments, oldest first.
Each comment shows the avatar, the name and the age of its author, and its
text. The tooltip of the age gives the whole time. A comment with `canEdit`
carries Edit and Delete. A deleted comment shows as one muted line, "Comment
deleted", with no author and no time. The reply composer waits at the foot,
with the field "Reply" and the button Reply.

A read-only thread offers no Resolve, Reopen, Reply, Edit or Delete. On a
read-only thread, and on the list of a publication whose pull request is
closed or merged, one line replaces the composer:

- "This pull request was merged. Its comments are read-only."
- "This pull request is closed. Its comments are read-only.", when the pull
  request closed without a merge.

A thread takes the line from its `readOnly`. The list takes it from the
`state` of the publication's row in
[`listPullRequests`](./viewer-read-model.md#pull-requests--listpullrequests).
The list and the pins of a read-only pull request stay. Pick a part does not
show there.

## A New Thread

The composer of a new thread holds the field, Pick a part and Comment. It
shows when `canComment` is true. Without a pick, the field says "Comment on
this screen", and Comment starts a thread on the screen.

Pick a part starts `startPick("element")`. On a frame without element
details, it starts `startPick("instance")`, because such a frame offers no
element, as [Element pick](../mokly-viewer-element-host-features.md#element-pick)
says. While the pick runs, Pick a part shows as pressed. A prompt over the
stage says "Click a part to comment on it", or "Tap a part to comment on it"
on a phone, with Cancel. Where the viewer gives no pick and no marker, as on a
page or a document entry, the composer offers no Pick a part.

After a pick, "Comment on" chooses the part, and the field says "Add a
comment". When the picked element is inside an instance, "Comment on" offers
Screen, the instance and the element, with the instance selected. Otherwise
it offers Screen and the picked part, with the picked part selected.
Decision: the instance is selected first, because a thread on an instance
follows its part best.

## Writes

The writes follow the [Write in progress and Write
failure](./folio-chrome.md#compositions) rules:

- While a write runs, its field keeps the text, disabled, and its button shows
  its working word. Comment shows "Posting…", heard as "Posting the comment".
  Reply shows "Replying…", heard as "Posting the reply". A write cannot post
  twice.
- The field clears only after the server confirms the write. The app shows a
  new thread or comment only from the answer of the server, so it invents no
  server IDs.
- A refused write keeps the draft and shows its cause as an alert, such as
  "Mokly is busy. Try again in a moment.", with Try again and Details with
  Mokly's reference. Try again sends the same command again, with the same
  `Idempotency-Key`.

Edit puts the text of the comment in a field named "Edit comment" in its
place, with Cancel and Save. Delete asks in place: "Delete this comment?",
with Cancel and Delete.

On `version-conflict`, the app reads the thread again. An edit keeps the
reader's text in its field and says "This thread changed. Check your text,
then save again.", with Cancel and Save, and Details with Mokly's reference.
A resolve, a reopen or a delete that conflicts shows the thread as it now is,
and does not write again.

The composer keeps an unsent draft for its target, a thread or a new thread,
while the reader stays on the publication. Leaving a thread keeps its draft.
Nothing asks the reader. Decision: the draft stays, rather than a question to
discard it, because a kept draft loses no text and needs no question.

## Address, Share And Reads

The `thread` key of the
[address](./viewer-address-state.md#panels-settings-and-history) opens that
thread. While a thread is open, Share adds its `thread` to the link, as
[Share](./viewer-read-model.md#share--getsharelink) says.

While the app shows comments, it follows the [live
notices](./screen-comments-notices.md#live-notices) and makes the
[reads](./screen-comments-notices.md#reads) that they give.

## Keyboard And Names

Pins are buttons with an accessible name. The list reaches each thread by
keyboard, because each row is a link. Each control of the panel takes the
name of the words that it shows, as
[Accessible name](./folio-chrome.md#compositions) says.
