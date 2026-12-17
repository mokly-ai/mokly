# Desktop Local Mode: Start And Add

This page is part of [Desktop local mode](./desktop-local-mode.md). It owns
the start of the desktop app, the first run and the steps of an add: the add of
a repository after the folder dialog. The first run is the account panel that
the app opens on with no repository. The configuration step is the Config path
field of the create-project step, where the reader picks a configuration, as
[Repositories](./desktop-local-mode.md#repositories) says.

## Opening The App

The window keeps its last place: the checkout or the cloud project that it
showed last. In the desktop app, `/dashboard` reads the added repositories
first. When the last place is a checkout of an added repository, `/dashboard`
opens that checkout. This start does not wait for the session read, so the app
opens offline.

In every other case, `/dashboard` waits for the session read. Signed out, and
after the session read fails, it opens the main worktree of the first
repository. With no repository, it opens the first run. Signed in, it resolves
as [Resolution and fallbacks](./product-navigation.md#resolution-and-fallbacks)
says. With no repository, it opens Projects over the resolved viewer.

In the desktop app, `/local` with no further segment shows local mode's own
screens: the first run and the steps of an add. Each step of an add is a history
entry at `/local?add={key}`, where the key names the step, so Back returns to
the step before. A reload ends the add: after it, a key shows what `/local`
shows with no step of an add. With a repository and no step of an
add, `/local` opens the last checkout that the window showed. When no added
repository holds that checkout, `/local` opens the main worktree of the first
repository. Signed in, with no repository and no step of an add, `/local` goes
to `/dashboard`. In a browser, `/local` shows the app's not-found screen.

## The First Run

With no repository, a signed-out app opens on the account panel, titled "Add a
repository", with **Choose folder** and **Sign in**. A signed-in app with no
repository opens on Projects, whose footer offers **Add repository**. In the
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

When the app cannot read the folder, it says "Mokly couldn’t read this
folder", with **Try again** and **Choose another folder**. **Try again** reads
the same folder again, or opens the folder dialog when the app has no folder to
read. When the app cannot save the repository, the configuration step shows the
chosen configuration, and "Mokly couldn’t add this repository." stands above
**Open**, which adds the repository again. This failure shows no reference,
because Mokly did not answer.
