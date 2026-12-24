# Screen Comments

Status: A thread still names its origin publication, its list still belongs to a publication, and threads go with that publication, until Milestone 3 of the commit-keyed viewer plan (`plans/commit-keyed-viewer.md#milestone-3-comment-and-presence-contracts-and-stores`) in `mokly-ai/mokly-cloud`. The app shows comments on the live screens of a view sandbox, and View original opens a commit, from Milestone 4 of that plan (`plans/commit-keyed-viewer.md#milestone-4-comments-presence-and-view-latest-in-the-app`).

Members of a project comment on the screens of its branches and pull
requests: the stored screens of a commit, and the live screens of a
[view sandbox](./view-sandboxes.md). A thread is
a conversation about one screen, or about one part of a screen. Mokly Cloud
stores the threads and checks who reads and writes them. The app places each
thread on the frames that the viewer shows. This page gives the model.
[Screen comments: routes](./screen-comments-routes.md) gives the API contract.
[Screen comments: notices](./screen-comments-notices.md) gives the live
notices and the reads that follow them.
[Screen comments: viewer](./screen-comments-viewer.md) gives what the app
shows. [Approvals](./approvals.md) stay a separate draft.

## Threads And Comments

A thread has an anchor, a state and one or more comments. The state is
`open` or `resolved`. The first comment starts the thread. Each later comment
is a reply to the thread. A reply has no anchor of its own. A thread orders
its comments by their creation, oldest first.

The first release gives these actions:

- start a thread on a screen or on a part of a screen;
- reply to a thread;
- resolve and reopen a thread;
- edit and delete your own comments;
- delete any comment as a project admin;
- see each change live, as the
  [live notices](./screen-comments-notices.md) say.

[Later Work](#later-work) lists the actions that the first release does not
give.

## Anchor And Parts

The anchor of a thread holds where the thread started:

- the commit where the thread started, which the stored or the live screens
  showed;
- the path of the screen;
- the index of the use-case step, when the screen shows in a use case;
- the viewport and the colour scheme of the view;
- the part.

The part is one of these:

- the whole screen;
- a component instance, by its instance key, as an
  [`InstanceRef`](../mokly-instances.md#identity-and-scope) names it, with
  the component's title and the instance id. The app takes the title and the
  id from the usage of the picked frame when the reader starts the thread.
  The thread keeps them, so the name of the part outlives the screens where
  it started;
- any element, by its element description: the fields of an
  [`ElementRef`](../mokly-element-references.md#element-reference) that
  describe the element in its owner region, without a position.

The anchor never changes. A thread on a part needs a pick and a marker from
the viewer. Where the viewer gives neither, as on a page or a document entry,
the reader starts a thread on the screen. A component and a use case take
comments as a screen does. Their path then stands as the path of the screen.

The anchor names a use-case step by its index only, as `InstanceRef.stepIndex`
does. So a thread on a step also shows on that step of each other use case
that shows the same screen at that index. The follow-up item A marker
reference matches another use case
(`plans/follow-ups/instance-refs-share-use-case-steps.md`) holds this gap.

When the project has a ready publication of the commit, the server checks the
anchor against the stored catalogue index of the newest one. It refuses an
anchor whose path names no current entry of that index, and an anchor on a
screen or a component whose view that index does not hold. A page, a document
and a use case name no view there, so they take each view, but the server
refuses a part on them. It checks only the form of an instance key, of an
element description and of a use-case step. When the commit has no ready
publication, as on the live screens of a view sandbox, or when its stored
index has an older format, the server checks only the form of the anchor.
[Anchors](./screen-comments-routes.md#anchors) gives the fields, the limits
and the refusals.

## Part Names

An instance shows as `{title} · {instanceId}` from its part, such as
`Button · hero`, as the [rows of Layers](../mokly-viewer-layers.md#rows) name it. It shows
so in every place, whether the shown screens place the part or not. An
element shows a word for its tag, such as Heading. A thread on the screen shows
Whole screen. Each part name has the glyph of its kind.

## Places In Other Publications

A thread follows its part across the commits in its [scope](#scope). Each
commit can show the part in another place, or not at all. The app gives the
viewer one [marker](../mokly-viewer-markers.md) for each thread on an instance
or an element in the scope of the shown screens, stored or live. The viewer
places the markers on its mounted frames, and it gives the
[cause](../mokly-viewer-markers.md#causes) of each marker that it cannot place.
Each such thread then has one place on the shown screens:

| Place                   | Viewer marker                                           | What the app shows                                       |
| ----------------------- | ------------------------------------------------------- | -------------------------------------------------------- |
| Exact                   | `visible` or `hidden`: an instance marker, or `exact`   | The pin                                                  |
| Guess                   | `visible` or `hidden`, with an element marker's `guess` | The pin, with a mark that the part may have moved        |
| Not in this publication | `unavailable`, with the cause `absent`                  | No pin. The thread stays in the list, with View original |
| On a hidden view        | `unavailable`, with the cause `other-view`              | No pin. The thread stays in the list, with Show it       |
| Not known               | `unavailable`, with another cause                       | No pin. The thread stays in the list                     |

A thread on the screen has no marker and no pin. It shows on its screen.

Decision: the app places each thread on each commit. Rejected: a thread
that becomes outdated when a comparison finds a change of its screen, because
the reader wants the comment on its part wherever the part now is.

View original opens the reference of the thread at its commit, with its
screen and view. That address shows the stored screens of the commit, or its
view sandbox, so View original is always available.

## Scope

A thread keeps the project, the branch name and the pull request number of the
reference where it started. A branch gives its name and an empty number. A
pull request gives its number and its head branch.

The list of a reference holds the threads with its project, its branch name
and its pull request number. An empty number matches only an empty number. A
thread never changes its scope. So:

- the threads of a merged pull request stay on its address;
- a later pull request that reuses the branch name starts with no threads;
- a thread from a branch address shows only on the addresses of that branch.

The scope of a publication, which a share link checks, is its branch name and
the pull request number that its upload admitted, as [History and publication
context](./viewer-read-model.md#history-and-publication-context) says.

## Read-Only Threads

A thread is read-only when the stored state of its pull request is closed or
merged. A read-only thread takes no reply, no resolve, no reopen and no edit.
A new thread at the address of such a pull request is refused too. The
server refuses each of these writes with the reason `review-closed`. A
[delete](#deletes) still works, so a person can remove their words from a
closed discussion. A thread without a pull request, or whose pull request has
no stored state, takes every write.

## Access And Writes

Only readers with [member access](./cloud-build-api.md#access) read comments,
as for builds. A personal key or an OAuth token also needs `reviews:read`. A
project key holds no review scope, so it reads no comments. Read access to a
public project gives no comments.

Each reader with member access writes comments, whatever the role: reviewer,
member or admin. A personal key or an OAuth token also needs `reviews:write`.
A writer can:

- start a thread at a branch, or at a pull request that is not read-only;
- reply to a thread that is not read-only;
- edit their own comments on a thread that is not read-only;
- delete their own comments, also on a read-only thread.

The [thread author](#thread-author) and the members with project
administration resolve and reopen a thread. The members with project
administration also delete any comment, and they edit only their own. A removed member loses access on
the next request. [Flags](./screen-comments-routes.md#flags) gives the flags
that tell the app what the reader can do.

## Thread Author

The thread author is the member who started the thread. A thread keeps its
author apart from its comments, so the author stays also after the delete of the
first comment. The row and the pin of the thread then still name that member.
The thread author and the members with project administration resolve and reopen
the thread.

## Deletes

An author deletes their own comment, and a member with project administration
deletes any comment. So a comment goes also when its author left the project
or has no account any more. The product records no reason for such a delete.
Deleting a reply removes it. Deleting the
first comment of a thread that has replies keeps a tombstone in its place, so
the replies keep their sense. The tombstone keeps only its ID, its thread, its
place in the thread, its creation time, its version and that it is deleted. It
forgets its author, its text and its edit time. Only the first comment of a
thread can become a tombstone. When no comment with text stays, the thread goes.
So deleting the only comment of a thread deletes the thread.

A retry of the request that started a thread or added a comment returns that
record, also when a delete keeps the comment as a tombstone. When a delete
removes the record, a later retry makes it again, as
[Versions and retries](./screen-comments-routes.md#versions-and-retries) says.

## Bodies And Authors

A body is plain text of 1 to 5,000 characters after trimming. The app keeps
its line breaks, escapes its HTML, and makes links only of HTTP and HTTPS
URLs. A comment shows the `authorName` that the API gives, which is the
display name of the account. It is the account email until the person edits it.
The comments of a
removed member stay, with their author. When a user account goes, its
comments stay without an author name.

## Retention

Threads and comments stay until their author or a project admin deletes them,
or until their project or workspace is deleted. They stay when a publication
of their commit expires or goes.

## Later Work

The first release does not give other moderation by admins, mentions,
notifications, two-way sync with GitHub, approvals, or writes by agents.
Each is later work.
