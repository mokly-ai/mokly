# A shared Windows `TMP` exposes the publish build

- **Severity:** Low. **Effort:** Medium. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-12-02, from the branch
  `calummoore/conductive-publish-memory-headroom-ec6m`, review round 1: a
  problem outside the scope that the check of finding 1 found.
- **Location:**
  - `crates/mokly-cli/src/publication/build.rs` (`create_in_root`): it
    creates the private directory with `tempfile::Builder::tempdir_in`, and it
    requests mode 0700 only under `cfg(unix)`.
  - `docs/protocol/mokly-upload.md:59-61`: the contract sentences on the mode
    of the private directory, for Unix only.
  - `crates/mokly-platform/Cargo.toml:19`: the `windows-sys` features of the
    crate that C and D extend.
- **Reason:** Each option except A adds a Windows rule to the upload contract,
  and no requirement covers access on Windows today.

- **Source:** Review.
- **Category:** Security.
- **Terms:**
  - **Private directory:** the `mokly-publish-{random}` directory that
    `publish` makes for one run. The build installs the site in it, and the
    upload reads the files back from it. A failed publish keeps it.
  - **Access list:** the list of accounts and rights that Windows stores on a
    file or a directory. A new directory takes the entries of its parent,
    unless its creator gives it a protected list.
  - **`GetTempPath2`:** the Windows function that gives the temporary
    directory of a process. Rust `std::env::temp_dir()` uses it on Windows.
- **Background:**
  - On Windows, `tempfile` 3.27.0 ignores the requested permissions, except
    read-only, and calls `std::fs::create_dir`, in `src/dir/imp/any.rs` of the
    crate. So the private directory takes the access list of its parent.
  - The parent is the system temporary directory. For a normal account,
    `GetTempPath2` reads `TMP`, then `TEMP`, then `USERPROFILE`, and then
    gives the Windows directory.
  - The default `TMP` is `%LOCALAPPDATA%\Temp`, in the profile of the user.
    Its access list lets in only the user, `SYSTEM`, and the Administrators
    group.
  - For a process that runs as `SYSTEM`, `GetTempPath2` gives
    `C:\Windows\SystemTemp`, which Microsoft says other accounts cannot open.
  - A `TMP` that names a shared directory gives the private directory the
    access list of that directory. An example is a `C:\Temp` that takes the
    default access list of `C:\`, which lets every local user read.
  - A failed publish keeps the private directory, so the access stays until
    the user deletes it. A successful publish removes it, unless the removal
    fails, as `plans/follow-ups/publish-cleanup-waits-for-reads.md` describes
    on Windows.
  - Since 2026-12-02, `docs/protocol/mokly-upload.md` says: "On Unix,
    `publish` creates the private directory with mode 0700, so that only its
    owner can read it." It says nothing about access on Windows.
  - `tempfile::Builder::tempdir_in` creates the directory itself and takes no
    security descriptor. `mokly-cli` has no `windows-sys` dependency.
    `mokly-platform` has `windows-sys` 0.61.2 with the feature
    `Win32_Security`. `SetEntriesInAclW`, `SetNamedSecurityInfoW`, and the
    conversion of a security descriptor string also need the feature
    `Win32_Security_Authorization`, which no crate turns on.
  - Nobody reproduced this on Windows. The CI of the repository runs native
    jobs on `windows-2025` runners, in `.github/workflows/ci.yml`.
  - The grade is Low. The default temporary directories of Windows are
    private, and a shared `TMP` exposes the temporary files of every program,
    not only those of Mokly.
- **Problem:** On Windows, the private directory of `publish` takes the
  access list of `TMP`. When `TMP` names a directory that other accounts can
  read, they can read the staged catalogue and a build that a failed publish
  keeps.
- **Impact if no action:** On a Windows host with a shared `TMP`, other local
  accounts can read unpublished catalogues until the user deletes the kept
  build.
- **Root question:** How does `publish` keep its private directory private on
  Windows when the temporary directory lets other accounts in?
- **Options:**
  - **A.** Change nothing. The default temporary directories of Windows are
    private, but a shared `TMP` exposes the build, and the contract does not
    say so. Effort: Small.
  - **B.** State the Windows rule in the upload contract, beside the Unix
    sentence: on Windows, the private directory takes the access list of the
    system temporary directory. The exposure stays, but the user learns to
    keep `TMP` private. Effort: Small.
  - **C.** On Windows, create the private directory with a protected access
    list that gives full access only to the owner, `SYSTEM`, and the
    Administrators group: the security descriptor
    `D:P(A;OICI;FA;;;SY)(A;OICI;FA;;;BA)(A;OICI;FA;;;OW)`. Put the code in
    `mokly-platform`, and turn on `Win32_Security_Authorization` there. Either
    call `CreateDirectoryW` with the descriptor in a loop of random names, or
    set the protected list with `SetNamedSecurityInfoW` right after
    `tempdir_in`, while the directory is still empty. State the rule in the
    upload contract. A test on the Windows runner reads the access list of a
    new private directory. Cost: Windows-only code. Effort: Medium.
  - **D.** C, in the private-directory function of option C of
    `plans/follow-ups/git-conversion-directory-follows-umask.md`, so that the
    Git conversion directory gets the same access list. Effort: Medium.
- **Left out:**
  - Check the access list of `TMP` and refuse a shared one. It adds a
    rejection, and D protects the directory whatever `TMP` allows, so D is
    better on every point.
  - Use a per-user directory, such as `%LOCALAPPDATA%`, whatever `TMP` says.
    It breaks the decision of 2026-12-02 that the upload contract names the
    temporary-directory lookup of the operating system on Windows.
- **Wider fix:** D. One function gives every private directory of Mokly
  owner-only access on Unix and on Windows.
- **Previous examples:**
  - CVE-2024-4030, published on 2024-05-07: on Windows,
    `tempfile.mkdtemp()` of Python took the access list of its parent, so a
    temporary directory more open than the default exposed it. CPython fixed
    it in `os.mkdir(mode=0o700)` on Windows. Its 3.11 and 3.9 releases give
    the new directory the protected list of option C, in commits
    `35c799d79177b962ddace2fa068101465570a29a` and
    `5130731c9e779b97d00a24f54cdce73ce9975dfd`.
  - In this repository, the private directory of `publish` followed the umask
    on Unix until the branch
    `calummoore/conductive-publish-memory-headroom-ec6m` gave it mode 0700 on
    2026-12-02.
- **Related:**
  - `plans/follow-ups/git-conversion-directory-follows-umask.md`: the same
    class on Unix, and a shared wider fix. D here extends the function of its
    option C.
  - `plans/follow-ups/publish-private-directory-mode-unchecked.md`: the same
    paragraph of `docs/protocol/mokly-upload.md` and the same
    `create_in_root`. Under its option C, the check on Windows reads the
    access list of D here.
  - `plans/follow-ups/empty-tmpdir-puts-scratch-in-checkout.md`: a shared
    home. D here and its option D both add a function to `mokly-platform` for
    temporary storage.
  - `plans/follow-ups/publish-directory-hint-misleads-system-services.md`: the
    same lookup of `GetTempPath2`, its rule for `SYSTEM`, and the decision of
    2026-12-02 on the upload contract. A contract text of B, C, or D here
    must not tell a `SYSTEM` service to set `TMP`.
  - `plans/follow-ups/publish-cleanup-waits-for-reads.md`: the same private
    directory on Windows. When its removal fails after a successful publish,
    the directory stays, so this exposure also follows a successful run.
  - `plans/follow-ups/runtime-write-rule-temporary-storage.md`: the same
    private directory and the same section CLI of
    `docs/protocol/mokly-upload.md`. A Windows rule of B, C, or D here goes
    next to the lifetimes that the write rule of that item points to.
  - `plans/follow-ups/git-scratch-inside-checkout.md`: the Git conversion
    directory that D here covers. Its option D converts each batch inside the
    cache stage, under the cache directory, which is in `%LOCALAPPDATA%` on
    Windows. After that change, D here gives the conversion nothing that C
    does not.
  - `plans/follow-ups/publish-retention-protocol-promise.md`: the same
    retention rule and the same section CLI of
    `docs/protocol/mokly-upload.md`. The exposure here lasts until the user
    deletes a private directory that a failed publish keeps, and its option A
    states when a failed publish keeps one.
- **Recommendation:** D. It gives every private directory of Mokly owner-only
  access on both platforms in one function, as CPython did for its own
  temporary directories.
- **Action:** ask the user, because C and D add an owner-only rule for Windows
  to the upload contract, and B adds a Windows statement, and no requirement
  covers access on Windows today.
