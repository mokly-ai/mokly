# The Git conversion directory follows the umask

- **Severity:** Medium. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-02, from the branch
  `calummoore/conductive-publish-memory-headroom-ec6m`, review round 1: a
  problem outside the scope that the checks of findings 1 and 2 found.
- **Location:**
  - `crates/mokly-git/src/checkout.rs:145`: `Checkout::new` makes the
    `mokly-git-converted-` directory with no permissions.
  - `crates/mokly-git/src/checkout.rs:131-132`: the code comment that calls
    the directory private.
  - `crates/mokly-git/src/checkout_files.rs:80`: `DirectoryFiles::open`
    creates each converted file with `fs::File::create`.
  - `crates/mokly-cli/src/publication/build.rs` (`create_in_root`): the mode
    request of the private directory of `publish`, which option C moves into
    the shared function.
- **Reason:** The fix changes `mokly-git`, which the branch that found it
  does not change.

- **Source:** Review.
- **Category:** Security.
- **Terms:**
  - **Umask:** the Unix process setting that removes permission bits from
    each new file and directory. A common value is 022.
  - **Checkout conversion:** the Git step that applies the line-ending rules
    and the filters, such as Git LFS or git-crypt, to the files of a commit.
  - **Conversion batch:** the files of a base extraction that Git converts in
    one step: at most 4,096 files and 48 MiB, or one larger file alone.
  - **Source cache:** the cache entry that holds the converted files of a base
    commit, under the cache directory of the operating system.
- **Background:**
  - `Checkout::new` at `crates/mokly-git/src/checkout.rs:145` calls
    `tempfile::Builder::new().prefix("mokly-git-converted-").tempdir()` with
    no permissions. The comment at lines 131-132 says "Converted files of one
    extraction batch in a private temporary directory".
  - On Unix, `tempfile` 3.27.0 then creates the directory with mode 0777, and
    the umask sets the result. On 2026-12-02, with `TMPDIR` not set and the
    umask 022, the same call made a directory with mode 0755:
    `/tmp/mokly-git-converted-A8T35E`.
  - `DirectoryFiles::open` at `crates/mokly-git/src/checkout_files.rs:80`
    creates each converted file with `fs::File::create`. Under the umask 022,
    each file gets mode 0644.
  - `extract_sources` in `crates/mokly-git/src/extraction.rs` sets the batch
    bounds: its doc comment at lines 17-21 and its loop at lines 47-49. Mokly
    copies each batch into the source cache, and it removes the directory
    before it reads the next batch.
  - The converted files are the output of checkout conversion. So a file with
    a decrypting filter, such as git-crypt, is plain text in the directory.
  - The source cache keeps the same converted bytes. At
    `crates/mokly-git/src/disk.rs:185-192`, each cache file gets mode 0644, or
    0755 for an executable. Mokly sets no mode on the cache directories, so
    the access rules of their parent protect them. By default, the cache sits
    under the home directory of the user: `crates/mokly-compare/src/locations.rs`
    takes it from `BaseDirs::cache_dir()`, which follows `XDG_CACHE_HOME`. A
    shared system temporary directory, such as `/tmp`, gives no such
    protection.
  - On Linux, the default temporary directory is the shared `/tmp`. On macOS,
    the default `TMPDIR` is a per-user directory with mode 0700, which keeps
    other accounts out. So the exposure needs a shared directory: `/tmp` on
    Linux, or a shared `TMPDIR` on any Unix.
  - The grade is Medium, not High. Only local accounts can read the files,
    only while one batch exists, and the source cache keeps the same bytes
    after the batch, under the rules of its parent.
  - On 2026-12-02 the branch gave the private directory of `publish` mode 0700
    on Unix. `create_in_root` in `crates/mokly-cli/src/publication/build.rs`
    calls `Builder::permissions` under `cfg(unix)`. Before that change, that
    directory also followed the umask.
  - On Windows, `tempfile` ignores the requested permissions, so the directory
    takes the access rules of its parent.
    `plans/follow-ups/windows-shared-tmp-exposes-publish-build.md` describes
    that case for `publish`.
- **Problem:** The Git conversion directory and its files follow the umask,
  usually 0755 and 0644. In a shared temporary directory, such as `/tmp` on
  Linux, other local accounts can read the converted base sources of each
  batch while the batch exists.
- **Impact if no action:** On a host with other local accounts and a shared
  temporary directory, they can read the converted base files of each batch,
  also the plain text of a file that a filter decrypts.
- **Root question:** How does Mokly keep the converted base sources private to
  the user while they are in temporary storage?
- **Options:**
  - **A.** Change nothing. Other local accounts keep read access during each
    batch, and the code comment stays wrong. Effort: Small.
  - **B.** Request mode 0700 at `crates/mokly-git/src/checkout.rs:145`, with
    `Builder::permissions` under `cfg(unix)`, as the branch does for the
    private directory of `publish`. A unit test makes a `Checkout` and checks
    the mode of its root. Effort: Small.
  - **C.** Add one function that creates a private temporary directory, for
    example in `mokly-platform`, which both crates already use. It requests
    mode 0700 on Unix. The Git conversion and the private directory of
    `publish` both call it. Cost: `mokly-platform` takes `tempfile` as a
    normal dependency, not only as a test dependency. Effort: Medium.
  - **D.** C, and the function also checks the owner and the mode that the
    volume gives, because a volume such as VFAT ignores the requested mode.
    Cost: the check refuses or warns, which is new behaviour. So D waits for
    the answer of
    `plans/follow-ups/publish-private-directory-mode-unchecked.md`, where it
    is option C. Effort: Medium.
- **Left out:**
  - Set the umask of the process. It changes the mode of every file that
    Mokly writes, also the output of `build`, which other tools, such as a
    web server, must read.
  - Convert into memory only. It breaks the memory bound of the base
    extraction, because a large file would then have to fit in memory.
- **Wider fix:** C. One function for private directories keeps a later writer
  from the same mistake. D also catches a volume that ignores the mode, but it
  waits for the user.
- **Previous examples:**
  - The private directory of `publish` followed the umask until the branch
    `calummoore/conductive-publish-memory-headroom-ec6m` gave it mode 0700 on
    2026-12-02.
  - `prepare` in `crates/mkc-file-store-local/src/directory.rs:89-95` sets
    mode 0700 on the local blob root of the cloud.
- **Related:**
  - `plans/follow-ups/empty-tmpdir-puts-scratch-in-checkout.md`: the same
    writer, and a shared home. Option C here and option D there both add a
    function to `mokly-platform` for the temporary storage of this writer.
    One change can do both.
  - `plans/follow-ups/publish-private-directory-mode-unchecked.md`: a shared
    wider fix. Its option C is option D here. The function of option C here is
    the place for its check.
  - `plans/follow-ups/windows-shared-tmp-exposes-publish-build.md`: the same
    class on Windows, and a shared wider fix. Its option D adds the Windows
    access list to the function of option C here.
  - `plans/follow-ups/runtime-write-rule-temporary-storage.md`: the same
    directory. Its Background calls the directory private, after the code
    comment. This item makes that true on Unix.
  - `plans/follow-ups/git-scratch-inside-checkout.md`: the same writer. Its
    option D converts each batch inside the cache stage of the extraction,
    under the cache directory. After that change, the conversion uses no
    shared temporary directory, so the problem here ends for it, and C here
    covers only the private directory of `publish`. Apply that D before C
    here.
- **Recommendation:** C. It makes both private directories of Mokly private
  through one function, which is also the place for the check that
  `plans/follow-ups/publish-private-directory-mode-unchecked.md` decides.
- **Action:** fix after merge, apply C, because C changes `mokly-git` and
  `mokly-platform`, outside the scope of the branch that found it.
