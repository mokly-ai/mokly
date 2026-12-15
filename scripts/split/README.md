# Repository split

`node scripts/split/copy-public.mjs TARGET [--verbose]` writes the public copy
of the commit `HEAD` of this repository into the Git work tree TARGET and
stages it. The public files are the files of that commit that a glob of
[`public-paths.txt`](./public-paths.txt) matches. Every other path is private.
The [repository layout](../../docs/protocol/repository-layout.md#directories)
gives the rules of the sort. The copy procedure of the split runbook
(`docs/ops/repository-split-copy.md`) runs the script and commits its output.

## Command

- The source is the repository that holds the script, not the current folder.
  The copy holds its commit `HEAD`, and the summary names that commit.
- TARGET is the root of a Git work tree, such as a fresh clone of the public
  repository or a new folder after `git init`. The script refuses a TARGET
  that is not such a root, or that is the source, inside the source, or a
  folder that contains the source. It also refuses a TARGET that shares the
  Git repository of the source, such as a linked worktree of it, because a
  commit there would go into the private history. It compares real paths.
- Before any write, the script also refuses a TARGET that holds an untracked
  file, an ignored file, or a change against its `HEAD`, staged or not. The
  copy would overwrite or delete such data, and Git cannot restore it. It also
  refuses an index entry with the assume-unchanged or the skip-worktree bit,
  because `git status` does not show an edit under it. The script checks all
  of TARGET again directly before the install step.
- The script needs `git`, `cargo`, `npm`, and network access, because Cargo
  and npm prune the copied lock files.
- The script exits 0 when the copy is staged. On a failure, it prints each
  problem as `copy-public: error: ...` and exits 1. Its last line says whether
  TARGET is unchanged, or can be partly written. TARGET changes only after the
  install step removed its tracked files. After a failure with an unchanged
  TARGET, fix the cause and run the copy again. Else copy into a fresh clone.
- `--verbose` also prints each glob with the number of files that it matches.

## Globs

- Each line of `public-paths.txt` is one glob in the glob form of git
  pathspecs: the script runs `git ls-files -- ':(glob)GLOB'` for each one,
  against a temporary index of the commit. A blank line and a line that starts
  with `#` name no path. The script refuses a line that starts with `/`, `!`,
  or `:`.
- The script reads both glob lists, the files, and the source locks from the
  commit. It warns once when the source has an uncommitted change in a public
  path, staged or not, or an untracked file there, because the copy holds the
  commit without it.
- A glob that matches no file of the commit stops the copy.
  [`expected-empty-globs.txt`](./expected-empty-globs.txt) lists the globs that
  can match no file yet. A comment names the change that creates the path of
  each one. For such a glob, the script only warns. It also warns when a listed
  glob matches files, or when it is not a line of `public-paths.txt`.

## Copy

1. The script checks TARGET and the globs. It writes nothing yet.
2. It writes the public files of the commit into a new folder under the
   temporary folder of the system, with `git checkout-index` from the
   temporary index. A symlink stays a symlink, the executable bit stays, and
   the `.gitattributes` of the commit applies.
3. It generates the public root files in that folder, and checks the locks
   there. Cargo and npm see the public files only. A failure up to this step
   leaves TARGET unchanged.
4. It checks TARGET again. Then it removes the tracked files of TARGET, writes
   the public files of the commit, and copies the generated root files from
   the folder. It stages exactly the public files with `git add -f`, so that a
   tracked file that `.gitignore` matches stays in the copy. When Git of
   TARGET staged another mode, such as with `core.filemode=false` or
   `core.symlinks=false`, it gives the entry the mode of the commit.
5. It checks that the index of TARGET holds exactly the public files, that
   each copied file has the mode and the blob of the commit, and that each
   generated file has the blob of the file in the folder. A problem names the
   staged entry and the entry of the commit.

The script removes the temporary folder at the end, also after a failure. It
does not commit.

## Generated root files

The root manifests of the source name private crates and projects. The script
writes public versions from public data only. It reads the private paths of
the source only to leave them out.

- `Cargo.toml` keeps each line that the filter does not drop. `members` keeps
  each folder with a public `Cargo.toml`. `[workspace.dependencies]` keeps the
  `path` entries of the public crates and the entries that a public member
  uses, as `cargo metadata --no-deps` shows. A `[profile.*.package.NAME]`
  section stays when the public `Cargo.lock` holds NAME. The filter refuses an
  entry that it cannot read safely, such as an entry that spans lines.
- A comment block of `Cargo.toml` goes when any entry or section that it
  covers goes, and a warning names it. A block above a table header covers
  every section below it, up to the next comment block. A block above entries
  covers them up to the next blank line, comment, or table header.
- `Cargo.lock` is the copied lock after `cargo metadata` prunes it. Each
  package must be in the source lock with the same version, source, and
  checksum.
- `package.json` keeps each workspace with a public `package.json`. The script
  filter parses each npm or npx command once: its npm options, its npm
  command, the script name, and the words after `--`. A command loses each
  workspace option that names another workspace. The options end at `--`, and
  for `npm exec` and npx also at the tool that they run.
- A script of `package.json` goes when one of its npm commands loses every
  workspace option, or when it runs a dropped root script: `run` or
  `run-script` with that script name, or `npm test` or `npm start`, with no
  workspace option and no prefix of another package. The words after `--` and
  `npm exec` never run a root script. A script also goes when its text names a
  path at or under a private path: in a word, an option value, an assignment,
  or inline code. A glob counts from its last literal folder.
- A script keeps its text with a warning when the filter cannot read one of
  its npm commands: an npm option that it does not know before the script
  name, or a shell variable in a word that npm reads. It also keeps its text
  with a warning when it names a dropped script outside the npm commands that
  the filter reads: after `&`, in a subshell, behind `env`, `sh -c`, or a tool
  of npx. Each dropped workspace and script, each removed option, and each
  kept script that the filter cannot read for certain prints a warning.
- `package-lock.json` is the copied lock after
  `npm install --package-lock-only --ignore-scripts` prunes it. Each entry must
  be in the source lock with the same `version`, `resolved`, and `integrity`.
  The flags that npm derives, such as `dev`, can change. No entry is at or
  under a private path. The script warns when `npm --version` differs from the
  `packageManager` pin.

Each `path` of `Cargo.toml`, each workspace of `package.json`, and each key
and link target of `package-lock.json` must exist in the copy. The scripts of
`package.json` have the private-path rule above instead.

## Key code

- [`copy-public.mjs`](./copy-public.mjs) is the command. It reads the
  arguments, runs Cargo and npm as processes, and prints the counts, the
  warnings, and the errors.
- [`public-copy.mjs`](./public-copy.mjs) holds `copyPublicPaths`, which plans,
  prepares, and installs the copy. The tests call it with fixture
  repositories and a stub runner for Cargo and npm.
- [`source-snapshot.mjs`](./source-snapshot.mjs) opens the commit through the
  temporary index, which only reads of the source take.
- [`glob-lists.mjs`](./glob-lists.mjs) reads the glob lists and matches each
  glob with Git.
- [`target-check.mjs`](./target-check.mjs) refuses a TARGET that is not the
  root of a separate work tree with its own Git repository and no local data.
- [`root-files.mjs`](./root-files.mjs) generates the root files and checks the
  locks. [`cargo-manifest.mjs`](./cargo-manifest.mjs) filters `Cargo.toml`
  through the line model of [`toml-lines.mjs`](./toml-lines.mjs), and
  [`npm-manifest.mjs`](./npm-manifest.mjs) filters `package.json`, with the
  script filter of [`npm-scripts.mjs`](./npm-scripts.mjs) and the npm command
  parser of [`npm-command.mjs`](./npm-command.mjs).
  [`cargo-lock.mjs`](./cargo-lock.mjs) and [`npm-lock.mjs`](./npm-lock.mjs)
  check the pruned locks.
- [`install-copy.mjs`](./install-copy.mjs) writes the checked copy into TARGET,
  stages it, and checks the index of TARGET.
