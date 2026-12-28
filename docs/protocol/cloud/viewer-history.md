# Viewer History

History lists the commits of one branch or one pull request, newest first.
The server keeps a [commit list](#the-commit-list) for each reference,
[`listHistory`](#listhistory) reads it, and the
[History tab](#the-history-tab) of the
[command palette](./viewer-chrome-palette.md) shows it. A project without a
repository link has no commits to read, so its History lists its uploads in
the same shape. Decision: History lists commits, rather than publications and
builds, because a reader works with commits and a stored render is a cache of
one (Cal, 2026-12-23).

## The Commit List

- For a project with a repository link, the server keeps the commits of each
  branch and pull request that it observed: the SHA, the first line of the
  message, the author name, the commit time and the order of the commits in
  the reference.
- The list of a branch holds the commits that its tip reaches, also those that
  it shares with the default branch, as the history of a branch on GitHub
  does. The list of a pull request holds the commits of the pull request
  itself.
- A push adds its commits at the head of the list of its branch, and of the
  list of each open pull request from that branch.
- The first time that the server observes a reference, it reads the newest
  100 commits that GitHub returns, once. For a pull request with more than
  250 commits, GitHub returns the first 250. The list starts with the newest
  100 of those. The list grows with each push. Decision: read only 100
  commits into the list on the first read, rather than the whole history,
  so that the cost of a reference stays small and fixed.
- The server reads the reference again, and the read replaces the list, after
  a force push, after a push whose commit list GitHub cut, and after a push or
  a pull request update whose earlier head is not the newest commit of the
  list.
- Until the first read of a reference ends, its list holds the commits of
  the reference that have a publication or a build, newest first by the time
  of that publication or build.
- Commits from before the project had a Mokly configuration stay in the
  list. Opening one starts its view sandbox, which fails, and the stage shows
  "The live screens couldn’t start", as
  [Viewer chrome: live stage](./viewer-chrome-live-stage.md#view-sandboxes)
  says. Decision: they stay, because the server cannot find them without a
  read of each commit.
- No viewer read calls GitHub.

## listHistory

`GET /v1/projects/{projectId}/history` follows the
[visibility and the errors](./viewer-read-model.md#visibility-and-errors) and
the [pagination](./viewer-read-model.md#pagination) of the viewer read model.
It takes exactly one of `branch` and `pullRequest`, with the rules of
`listPublications`, an optional `commit`, a full lowercase SHA, and `cursor`
and `limit`. Another combination gets `validation-failed`. `commit` keeps
only the rows of that commit.

Each item is one row:

| Field           | Value                                                                                                   |
| --------------- | ------------------------------------------------------------------------------------------------------- |
| `sha`           | The full SHA of the commit                                                                              |
| `title`         | The first line of the commit message, or null for an upload and for a commit that the list did not read |
| `author`        | The author name of the commit, or null where `title` is null                                            |
| `time`          | The commit time, or the admission time of a publication, upload or build without commit metadata        |
| `publicationId` | The ID of the ready stored render, or null when the row has none                                        |
| `uploadId`      | The ID of the upload that the row is, whatever its state, or null for a project with a repository link  |
| `failedBuildId` | The newest `failed` or `timed-out` build of the commit, while the commit has no ready publication       |
| `uploadFailed`  | True for a failed upload of a project without a repository link                                         |

- The rows of a linked project are the commits of the list, in its order. A
  commit is one row, whichever reference uploaded or built it.
- `failedBuildId` names a build of the project with that head SHA. It is null
  for a reader without build read access, as
  [Access](./cloud-build-api.md#access) defines. A queued, running,
  superseded or cancelled build adds nothing to a row. Decision: a row names
  one status only, a failed build, because getting ready and opening live
  look the same to a reader (Cal, 2026-12-24).
- With `commit`, the rows of a linked project are that commit's row of the
  list. When the list does not hold the commit, the one row comes from its
  publications and builds of the reference, with a null `title`, or no row
  comes when it has none.
- The rows of a project without a repository link are the uploads of the
  reference, newest first by admission time, each with a null `title` and
  `author`. They leave out unfinished uploads and
  [replay attempts](./cloud-build-api.md#listhistory). One commit can have
  several rows.
- The cursor binds the operation, the project, the filters and the place of
  the last row.

## The History Tab

- History reads one page of `listHistory` for the reference that the address
  names. It groups the rows by day in the reader's time zone: Today,
  Yesterday, then the date. A date of another year than the reader's current
  one, in the reader's calendar, names its year, so two days never share a
  group or a name. The groups
  follow the order of their first rows, and the rows of each group keep the
  order of the list. Decision: the groups do not sort by date, because commit
  times can be out of order after a rebase, a clock skew or a kept committer
  date, and a date sort would move the first commits of the list away from the
  top.
- A row names its title, its author and time, and the short SHA. A row with
  a null `title` names its time as its title.
- No row has a status dot or a state. A row with `failedBuildId` ends with
  Build failed in the danger tone, a link of its own to the
  [build route](./viewer-build-navigation.md#build-route). The accessible name
  of the row's option also ends with Build failed, because the link stands
  outside the option. A failed upload ends with Upload failed, and its row
  opens nothing.
- Every other row opens the reference at its commit, which shows its stored
  screens, or its view sandbox when it has none, as
  [Viewer address state](./viewer-address-state.md#entry-and-resolution)
  says. Decision: no row says whether its commit opens at once, because the
  choice of the reader stays the same (Cal, 2026-12-24).
- The row of the commit on the stage says Current in place of its status,
  and the keys start on it. It is no link once the address names that commit.
  The accessible name of the row's option ends with Current, also while the row
  is a link. Of several uploads of that commit, only the one on the stage says
  Current.
- When the page does not hold the commit on the stage, or holds only other
  uploads of it, History reads its row with `commit` and lists it first,
  pinned, with its date, by the same rule for the year. It follows the cursor
  of that read until it finds the upload on the stage or the rows end. If that
  read fails, History shows its page alone.
- History finds the upload on the stage by `uploadId`, also when that upload
  failed. When no row is the upload on the stage, the first row of its commit
  says Current. A linked project always needs this for an older render, because
  its one row of a commit names the newest render. A project without a
  repository link needs it when another reference uploaded the same commit.
- A reference with no earlier commit offers Choose another branch, which
  opens Branches.
- The live screens of an agent branch have no commit, so they have no row.

## Mockups

`app/viewer/menus/command-palette/history`, with its `older` variant, and
`app/viewer/menus/command-palette/history/uploads` draw the tab, as
[Product mockups: viewer builds](./product-mockups-viewer-builds.md#commits)
lists.
