# Changed Base Files

Status: A base stylesheet does not always show the text of a Vite build of that commit yet. A base setup can find the files that it wrote in an earlier build, because Mokly keeps the base copy. The base copy item (`plans/follow-ups/vite-base-copy-keeps-own-writes-for-the-next-build.md`) decides which files a base setup finds. A setup that writes a stylesheet that the configuration names makes Changes unavailable on the base, and fails the build on the head. The written stylesheet item (`plans/follow-ups/vite-setup-that-writes-its-stylesheet-fails.md`) decides which text counts.

This page defines what happens when a file of the base copy changes. The base
copy is the [complete extraction](./mokly-base-preparation.md#sources) of the
base commit in the cache. Base code runs in this copy and can write to it.

## Reads

A base read uses a file of the base copy only while the file is unchanged since
the process first leased that copy. After a change, the file reads through Git,
so base witnesses still compare with the pinned Git bytes. A file that the
process of a base Vite setup writes through `fs` is the exception: a base
stylesheet keeps the written text, as in a Vite build of that commit. A
complete cache entry is trusted when the process first leases it, as the
sidecar trusts it.

Decision: check each file against its first fingerprint in the process.
Rejected: hashes through Git for every file, because that is the per-file cost
that the extraction removes. Rejected: a content manifest in the cache entry,
because it changes the cache format.

## Outcome

Base code can read a file of the base copy whose bytes are not the bytes of the
base commit. Unless the exception above covers the file, `build` and `publish`
then leave Changes unavailable and keep the build of the head:

- The reason is `base file changed during the build`.
- The diagnostic names the file by its path in the repository. When the setup of
  the base does not write the file, it tells the user to delete the cache folder
  and to build again. A new build alone does not repair the file, because it
  trusts the cached copy.
- When the base also fails for another reason that makes Changes unavailable, that
  reason stays. The first diagnostic names the changed file.
- A change of a stylesheet file itself while Vite compiles it gives the reason
  `base validation failed`. The diagnostic names the stylesheet.
- `--strict` does not count this outcome. `--no-changes` reads no base copy, so
  it never reports it.

The commands also check these files after the comparison. A change that they
find there has the same outcome. When a file changes later, while the command
writes the output, the command fails before the installation, because the
output already holds the comparison. A changed file of the head always fails
the command under the [input fingerprint](./mokly-export-fingerprint.md).

Mokly cannot tell a write of the base setup through a child process or a hard
link from damage of the copy. It does not see that a file is gone from the
copy when a Vite plugin reports that file as absent.

Decision: keep the build of the head. Rejected: a failed build, because the
head reads no file of the base copy, and a project whose setup repeats the
write then never builds. Rejected: accept the changed text, because damage
would then give wrong Changes without a message.
