# Screen Comments: Viewer

This is the app sub-contract of [Screen comments](./screen-comments.md): what
the [viewer](./viewer.md) of the app shows of comments. The
[routes](./screen-comments-routes.md) give the reads and the writes. The
[comment drawings](./product-mockups-viewer-comments.md) draw each state. The
Comments tab uses the [shared controls](./shared-controls.md) and the
registered `content/comment-thread` composition. The
[notices](./screen-comments-notices.md) page gives the reads that the app makes
while it shows comments, and the [`thread` address](./screen-comments-notices.md#the-thread-address).

## Who Sees Comments

Readers without member access see no comments: no pins and no Comments tab. The
app proves member access as it does for the Agent tab. The project and the
session reads prove it, as [Viewer builds](./viewer-builds.md) says, and so does
a readable private project. On a public project, for a reader whose access
neither proves, the first list read is the probe. Its `not-found` or
`scope-missing` hides the comments. Until the probe answers, the app shows no
comments. On the catalogue's home, only an address with a `thread` starts the
probe. For a [signed-out reader](./viewer.md) of a public project, the app
starts no probe and reads no comments. It keeps the `thread` key of the address,
so the thread opens after Sign in.

## The Comments Tab

The comments are a [host tab](../mokly-viewer-api.md#host-tab) of the viewer's
right panel, named Comments. It stands after Changes and before the [Agent
tab](./viewer-chrome-agent.md#the-agent-tab). The bars hold no control for
comments, and `sidePanel` stays empty. The tab shows where the stage names the
commit of its screens: on the stored screens of a commit and on the live
screens of a view sandbox, because a thread needs a commit. The one exception
is the own address of an agent branch, its branch address with no commit. Its
stage has no tab, also while it shows stored screens, its own or its start
branch's. An address at one commit of an agent branch shows the tab. Decision:
the agent stage has no tab over its stored screens, rather than a tab while
they show, because that stage changes between live and stored screens as its
sandbox starts and stops, so the tab would come and go and an unsent draft
would lose its scope. The tab lists and starts the threads of the reference
that the address names.

The tab holds [the list](#the-list) or, in its place, one [open
thread](#the-open-thread). In the compact layout, the viewer's panel sheet
holds the tab, as it holds each tab.

The pins show while the tab is current. In the compact layout, they show also
while the sheet is closed. Another tab hides them. A change of the tab keeps the
open thread, its drafts and the `thread` key of the address.

Decision by Cal on 2026-12-22: a tab of the right panel, not a panel of its own
beside the stage, and no control in the bar. Decision by Cal on 2026-12-22: the
list, then the thread in its place, rather than a thread that opens inside the
list, or threads in groups by view.

## Pins

Each thread that the [list's filter](#the-list) shows, and the open thread, has
a pin when it is on a part whose place is exact or a guess. The pin stands on
the view where the thread started. A pin is a button over the top end corner of
its part, in the people colour of the thread author, with their initials. Its
accessible name gives that person and the part, such as "Maya Chen, Button ·
hero". A thread that names no author gets a pin without initials, and its name
gives only the part. A guessed place adds a warning mark to the pin and "may
have moved" to its name. A press on a pin opens its thread. The pin of the open
thread shows as selected, with an outline around its part. A thread on the
screen has no pin. The pins of one part stand side by side, so that each can be
pressed.

While the reader writes a new thread on a picked part, a draft pin with the
reader's initials shows as selected over that part, with its outline. The
draft pin is a picture, because the composer names the part.

## Places

The [place](./screen-comments.md#places-in-other-publications) of a thread
gives these words, each beside the view of the thread, such as "Mobile · Light":

- A guess: the row says "May have moved", and the open thread says "This part
  may have moved."
- Not on this screen: the row and the open thread say "Not on this
  screen". The open thread offers View original.
- A hidden view: the row has an eye-off mark beside the view name, named "hidden
  view" for screen readers, and no other word. The open thread says "This view is
  hidden." with Show it, which shows that view with `showFrame`. The stage then
  moves to the part, as when the thread opens. In the compact layout, the stage
  shows one view, so each other view is hidden.
- A place that the viewer does not know: no words. The row and the open thread
  show the part and its view alone, also while a frame loads and while a
  comparison takes the place of the view.

Decision by Cal on 2026-12-22: the app says that a part is not in the
publication only when the viewer reports it as absent. A hidden view never
moves its pin to another view.

View original opens the reference of the thread at its commit, with its
screen and view, after the question about an [unsent draft](#writes).

## The List

The head of the list is the filter: Open, Resolved and All, each with its count.
Open starts selected. Each count is the number of threads of the shown screen in
that state. Then come the rows, and at the foot the composer of a [new
thread](#a-new-thread).

The list holds the threads of the entry that the stage shows, in the chosen
state. This page calls each entry a screen. A component shows its whole variant
set, so its list holds the threads of each row. A use case holds the threads on
its steps. A thread on a step shows in the list of its screen only when no use
case of the shown catalogue has that step. The list keeps the order of the read: newest first.

Before the first index answers, the viewer starts no comment read or member
probe and does not move or remove a thread link. A change of source keeps
using the installed index until the new one installs. If the first index
fails, or access is refused or blocked, the list uses screen paths alone.

Each row is one link, which opens its thread. A row shows the avatar, the name
and the age of the thread author, the first comment on two lines at most, the
[part name](./screen-comments.md#part-names) with its view and its place words, and the replies: the avatars of
their authors and "1 reply" or "{n} replies". When the first comment of a thread
is deleted, its row shows "Comment deleted" in place of that comment, and still
names the thread author. Catalogue rows show no comment counts.

While the list read runs, the list draws one placeholder row, and names the read
"Reading comments…" for screen readers, as the Wait rule of [Folio
chrome](./folio-chrome.md#compositions) says. When the screen has no thread, the
list says "No comments yet". When it has threads but none in the chosen state,
the list says "No open comments" or "No resolved comments". A failed read says
"Comments couldn’t load" as an alert, with Try again, which reads the list
again, and Details with Mokly's reference. The composer stays, so a new thread
can still post.

## The Open Thread

A row or a pin opens its thread in place of the list. When the stage shows the
view of the thread and the shown screens place the part, opening the thread
moves the stage to the part, with
[`showMarker`](../mokly-viewer-markers.md#show-a-marker), also when the part is
clipped or outside the stage. In the compact layout the part stands above the
open panel sheet. Otherwise the stage keeps its view.

The head of an open thread holds a way back to the list, named Comments, and
Resolve or Reopen when `canResolve` is true. Then come the part name with its
view, as the heading of the thread, and the place words. A resolved thread says
Resolved. Then come its comments, oldest first.
Each comment shows the avatar, the name and the age of its author, and its
text. An HTTP or HTTPS address in the text is a link, which opens in a new tab.
The tooltip of the age gives the whole time. A comment that the reader can
change carries a menu: Edit when `canEdit` is true, and Delete when `canDelete`
is true. A deleted comment shows as one muted line, "Comment deleted", with no
author and no time. The reply composer waits at the foot, with the field "Reply"
and the button Reply.

A read-only thread offers no Resolve, Reopen, Reply or Edit. Delete stays on
each comment with `canDelete`. On a read-only thread, and on the list of a
pull request that is closed or merged, one line replaces the composer:

- "This pull request was merged. It takes no new comments."
- "This pull request is closed. It takes no new comments.", when the pull
  request closed without a merge.

A thread takes the line from its `readOnly`. The list takes it from the row in
[`listPullRequests`](./viewer-read-model.md#pull-requests--listpullrequests)
of the pull request that the address names.
The list and the pins of a read-only pull request stay. Pick a part does not
show there.

## A New Thread

The composer of a new thread holds the field, Pick a part and Post comment. It
shows when the project's `canComment` is true, except at a closed or merged
pull request. Without a pick, the field says "Comment on"
with the title of the screen, such as "Comment on Home", and Post comment starts
a thread on the screen. Its view is the one that the stage shows in the compact
layout and on a use case. Elsewhere it is the selected view, and Desktop when
the selection names both viewports. Post comment and Reply show as an arrow, which widens to
their working word.

Pick a part starts `startPick("element")`. A frame without element details
offers no part to pick, as [Element
pick](../mokly-viewer-element-host-features.md#element-pick) says, so the reader
comments on the screen there. While the pick runs, Pick a part shows as pressed.
A prompt says "Click a part to comment on it", or "Tap a part to comment on it"
on a phone, with Cancel. The prompt stands in the middle slot of the bar, in the
place of the publication pill, so it covers no part of the stage. The compact
bar also hides **More** while the pick runs. In the compact layout, the pick
closes the panel sheet, and its end or Cancel opens the sheet again with the
draft. Where the viewer gives no pick and no marker, as on a page or a document
entry, the composer offers no Pick a part.

After a pick, "Comment on" chooses the part, and the field says "Add a
comment". When the picked element is inside an instance, "Comment on" offers
Screen, the instance and the element, with the instance selected. Otherwise
it offers Screen and the picked part, with the picked part selected. Post
comment waits until the app knows whether the pick has an instance, unless the
reader chooses first. A new pick replaces the parts and the choice of the last
one.
Decision: the instance is selected first, because a thread on an instance
follows its part best.

## Writes

The writes follow the [Write in progress and Write
failure](./folio-chrome.md#compositions) rules:

- While a write runs, its field keeps the text, disabled, and its button shows
  its working word. Post comment shows "Posting…", heard as "Posting the comment".
  Reply shows "Replying…", heard as "Posting the reply". A write cannot post
  twice.
- The field clears only after the server confirms the write. The app shows a
  new thread or comment only from the answer of the server, so it invents no
  server IDs.
- A refused write keeps the draft and shows its cause as an alert, such as
  "Mokly is busy. Try again in a moment.", with Try again and Details with
  Mokly's reference. Try again sends the same command again, with the same
  `Idempotency-Key` and the same anchor, also when the stage shows another view
  by then, and after the viewer went and came back. A changed text or another
  chosen part is a new command.

Edit puts the text of the comment in a field named "Edit comment" in its place,
with Cancel and Save. An empty text saves nothing. Save sends the `version` of
the comment that the reader started from, and Delete the `version` of the text
that its question shows, so neither replaces a newer text. Delete asks under the comment: "Delete this comment?",
with Cancel and Delete.

On `version-conflict`, the app reads the thread again. An edit keeps the
reader's text in its field and says "This thread changed. Check your text,
then save again.", with Cancel and Save, and Details with Mokly's reference.
Only that second Save sends the new `version`. The words stay with the edit
until the reader saves or cancels it, also over a visit to the list.
A resolve, a reopen or a delete that conflicts shows the thread as it now is,
and does not write again.

The draft and its picked part follow the reader, project, reference, commit
and screen, across stored and live delivery. Leaving a thread keeps its draft. When the reader
changes the screen or the commit while a draft is unsent, also with Go to
or Follow of another reader, the app first asks "Discard this draft?" above the composer, with Keep writing and Discard.
Discard drops the draft and makes the change. Keep writing keeps the draft, the
screen and the commit. Back and Forward ask the same question, and the
browser's own prompt covers a reload, as [Web product
shell](./web-product-shell.md#settings) says for each draft. A changed text of
an edit is a draft too, also when the reader emptied it.

## Keyboard And Names

Pins are buttons with an accessible name. The list reaches each thread by
keyboard, because each row is a link. Each control of the tab takes the
name of the words that it shows, as
[Accessible name](./folio-chrome.md#compositions) says.

A press that replaces the focused control moves the focus with the task. A send
control keeps it through its write, and the field takes it once the text
clears. A thread that opens from its row gives it to the way back, and the way
back gives it to the row. Edit gives it to its field, and Keep writing gives it
to the field of the draft. A change that the reader
did not make moves no focus.
