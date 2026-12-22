# Desktop Local Mode: Start And Add

Status: Projects drops **Add repository** when its cloud read fails, and a signed-in start that opens the cloud onboarding or fails its cloud read offers no way into local work. The open review items of Milestone 7 of the desktop local mode plan (`plans/desktop-local-mode.md#milestone-7-local-viewer-screens`) fix both. After a visit to a cloud project, `/local` opens the first checkout, not the last one, until the last checkout item (`plans/follow-ups/desktop-local-index-forgets-last-checkout.md`) keeps it.

This page is part of [Desktop local mode](./desktop-local-mode.md). It owns
the start of the desktop app, the first run and the steps of an add: the add of
a repository after the folder dialog. The first run is the account panel that
the app opens on when no repository has a checkout. The configuration step is
the Config path select of the create-project step, where the reader picks a
configuration, as [Repositories](./desktop-local-mode.md#repositories) says.

## Opening The App

The window keeps its last place: the checkout or the cloud project that it
showed last. In the desktop app, `/dashboard` reads the added repositories
first. When the last place is a checkout of an added repository, `/dashboard`
opens that checkout. This start does not wait for the session read, so the app
opens offline.

In every other case, `/dashboard` waits for the session read. Signed out, and
after the session read fails, it opens the main worktree of the first
repository that has a checkout. A repository whose folder Git cannot read has
no checkout. When no repository has a checkout, the app has nothing to open,
and it opens the first run. Signed in, it resolves as
[Resolution and fallbacks](./product-navigation.md#resolution-and-fallbacks)
says. With nothing to open, it opens Projects over the resolved viewer.
Decision: saved repositories with no checkout start as no repository does. A
start from the first repository alone was rejected, because a folder that Git
cannot read then hides the checkouts of the other repositories.

In the desktop app, `/local` with no further segment shows local mode's own
screens: the first run and the steps of an add. Each step of an add is a history
entry at `/local?add={key}`, where the key names the step, so Back returns to
the step before. A reload ends the add: after it, a key shows what `/local`
shows with no step of an add. With no step of an add, `/local` opens
the last checkout that the window showed. When no added repository holds that
checkout, `/local` opens the main worktree of the first repository that has a
checkout. Signed in, with nothing to open and no step of an add, `/local` goes
to `/dashboard`. In a browser, `/local` shows the app's not-found screen.

## The First Run

With nothing to open, because the app has no repository or no repository has
a checkout, a signed-out app opens on the account panel, titled "Add a
repository", with **Choose folder** and **Sign in**. So does an app whose
session read failed. A signed-in app with nothing to open opens on Projects,
whose footer offers **Add repository**. In the
desktop app, the footer of Projects always offers **Add repository**.

The account panel of an add names the signed-in reader, as the other account
pages do. While the session read runs, it shows the waiting form of the
identity. Signed out, and after the session read fails, it shows no identity.

## Adding A Repository

A cancelled folder dialog changes nothing. With one configuration, the app adds
the repository at once. A folder of a repository that the shell already keeps
opens its checkout at once, because the repository keeps its configuration path.
After an add, the app opens the checkout of the chosen folder. When no checkout
holds that folder, the app opens the main worktree.

A folder in no Git repository gets "Choose a folder in a Git repository" in the
place of the configuration step. The panel names the folder and offers
**Choose another folder**. Decision: this answer takes the place of the
configuration step, as the answers of the other folder reads do. A line under
the action that opened the folder dialog was rejected, because it answers in
another place. Opening the dialog again with no text was rejected, because it
does not say why.

When **Open** sends a Config path that Git does not track in the picked
checkout, the configuration step stays, with the configurations that the
checkout tracks, also when it tracks one. Config path holds the path in Custom
path, whose field says "Choose a mokly.config.json that Git tracks in this
checkout." until the reader changes the path. **Open** keeps its label and its place. When the checkout
tracks no configuration, the step of no configuration shows. Decision: the
cause stands on the field, because the path caused it. A line above **Open**
was rejected, because the same path is refused again. A found path in place of
the sent path was rejected, because the reader cannot tell why the step stayed.

When the app cannot read the folder, it says "Mokly couldn’t read this
folder", with **Try again** and **Choose another folder**. **Try again** reads
the same folder again, or opens the folder dialog when the app has no folder to
read. When the app cannot save the repository, the configuration step shows the
chosen configuration, and "Mokly couldn’t add this repository." stands above
**Open**, which adds the repository again. This failure shows no reference,
because Mokly did not answer.
