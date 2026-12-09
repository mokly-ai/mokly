# Publish does not check its private directory mode

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-12-02, from the branch
  `calummoore/conductive-publish-memory-headroom-ec6m`, review round 1,
  finding 1, "Unix staging can expose a private catalogue": its options D and
  C, which the answer of the performance orchestrator, under the delegation
  of Cal, on 2026-12-02 sent to a follow-up item.
- **Location:**
  - `crates/mokly-cli/src/publication/build.rs` (`create_in_root`): the
    request of mode 0700 under `cfg(unix)`, and the place of a check after
    the creation.
  - `crates/mokly-cli/src/publication/error.rs` (`DirectoryFailure`): the
    reasons of the allocation failure, where D adds one.
  - `crates/mokly-cli/src/codes.rs:68-72` (`Code::PublishDirectory`): the
    headline and the hint of the allocation failure.
  - `crates/mokly-cli/src/publish_errors.rs:118-126`: it gives every
    `Error::Directory` the one hint of `Code::PublishDirectory`, whatever its
    reason.
  - `docs/protocol/mokly-upload.md:59-61`: the contract sentences on the mode
    of the private directory.
  - `docs/protocol/mokly-terminal-errors.md:182-187`: the rule for the
    allocation failure.
  - `docs/guides/cli/publish.md`: the publish guide.
- **Reason:** Each option except F adds a refusal, a warning, a switch, or a
  new location rule that no requirement covers, and the decision of
  2026-12-02 chose no check.

- **Source:** Review.
- **Category:** Security.
- **Terms:**
  - **Private directory:** the `mokly-publish-{random}` directory that
    `publish` makes for one run. The build installs the site in it, and the
    upload reads the files back from it. A failed publish keeps it.
  - **Mode 0700:** Unix permissions that let only the owner list, enter, and
    change a directory.
  - **VFAT:** the Linux driver for FAT volumes, such as many USB drives. FAT
    stores no Unix owner and no Unix mode.
  - **`dmask`:** the mount option of a FAT volume that sets the mode of every
    directory on that volume.
  - **udisks2:** the Linux desktop service that mounts a removable disk for the
    user who is logged in, under `/run/media/{user}`, or `/media/{user}` on
    Debian and Ubuntu.
- **Background:**
  - Since 2026-12-02, `create_in_root` in
    `crates/mokly-cli/src/publication/build.rs` requests mode 0700 for the
    private directory on Unix, with `tempfile::Builder::permissions` under
    `cfg(unix)`. It does not read back the owner or the mode that the volume
    gives. On `origin/main`, the directory followed the umask, usually 0755.
  - Linux VFAT ignores the requested mode. `vfat_mkdir` in
    `fs/fat/namei_vfat.c` does not use its mode argument. `fat_make_mode` in
    `fs/fat/fat.h` gives each new directory the mode 0777 minus the `dmask` of
    the mount.
  - A `chmod` on VFAT does not help. `fat_setattr` in `fs/fat/file.c` drops a
    mode that the volume cannot hold, and it still returns success. Its
    comment says "We don't return -EPERM here."
  - Some other mounts also let other accounts in. Two examples are a CIFS
    mount with `noperm`, where the client does no permission checks, and a
    FUSE mount with `allow_other` but without `default_permissions`.
  - So with `TMPDIR` on such a volume, other local accounts can read the
    unpublished catalogue, also a build that a failed publish keeps.
  - The harm is to confidentiality only. The upload checks the size and the
    SHA-256 of each file against the entries of the build, so a change by
    another account does not reach the publication.
  - On Linux, when `TMPDIR` is not set or is empty, `publish` tries
    `/var/tmp`, and then `/tmp`. Every failure at `/var/tmp` falls back to
    `/tmp`. With a `TMPDIR` that is not empty, `publish` tries only that
    directory.
  - Owner and mode bits do not show the full access. An access list that a
    macOS directory takes from its parent, a CIFS `noperm` mount, or a FUSE
    `allow_other` mount can pass a check of the mode. A udisks2 mount of a VFAT
    disk can fail it: its directories show the `dmask` mode, but its parent
    lets only the user in.
  - Since 2026-12-02, `docs/protocol/mokly-upload.md` says: "On Unix,
    `publish` creates the private directory with mode 0700, so that only its
    owner can read it. A volume that ignores Unix modes, such as VFAT, applies
    its own mode instead."
  - On 2026-12-02, the performance orchestrator, under the delegation of Cal,
    chose option F for the review finding. Keep 0700 as a request, add no
    refusal, and state the volume rule in the contract. Reason: a check that
    refuses a `TMPDIR` that `publish` accepts today is a new rejection, which
    needs the decision of Cal. The review had recommended D. It had left out
    a warning and a switch that accepts an open directory, because the
    earlier contract sentence promised owner-only access. The new sentence
    no longer does, so G and H below are options again.
  - The grade is Low, not the High of the review finding. Since 2026-12-02
    the contract states the volume rule, the harm is to confidentiality only,
    and such a volume exposes the files of every program, not only those of
    Mokly.
- **Problem:** `publish` requests mode 0700, but it does not check the
  result. On a volume that ignores the mode, the private directory can be
  open to other local accounts, and `publish` does not tell the user.
- **Impact if no action:** With `TMPDIR` on such a volume, on a host with
  other local accounts, they can read the unpublished catalogue and a kept
  build. The user does not learn it from `publish`.
- **Root question:** What does `publish` do when the volume of its private
  directory leaves the directory open to other accounts?
- **Options:**
  - **F.** Keep the decision of 2026-12-02: request mode 0700, check
    nothing, and let the contract state the volume rule. No new behaviour,
    but the user gets no signal on such a volume. Effort: Small.
  - **D.** After the creation, check the owner and the mode. When the owner
    is another account or the mode lets other accounts in, remove the empty
    directory and refuse it with its own error reason and hint, for example
    "Set TMPDIR to a directory on a volume with Unix permissions." The hint
    needs its own `Code`, or a hint that `publish_errors.rs` chooses by the
    reason. Add the case to `docs/protocol/mokly-terminal-errors.md` and to
    the publish guide. A test injects a failed check, because no test volume
    ignores the mode.
    On Linux without a `TMPDIR` value, a failed check at `/var/tmp` falls
    back to `/tmp`.
    Cost: a new rejection of a `TMPDIR` that works today, also for a udisks2
    mount whose parent keeps other accounts out. Effort: Small.
  - **G.** The check of D, but warn and continue. Print one warning that
    names the private directory and its mode, and say that other local
    accounts can read it. Add the warning to
    `docs/protocol/mokly-terminal-errors.md` and to the publish guide. Cost:
    a new terminal line, and the same wrong results as D, but as a warning.
    Effort: Small.
  - **H.** D, plus a switch that accepts an open directory, for a user who
    accepts the risk, for example on a udisks2 mount. Cost: a new public
    option, which the command grammar, the help, the publish guide, and the
    upload contract must define. Effort: Medium.
  - **B.** When the check of D fails, try a private directory on another
    volume, such as `/var/tmp` or `/tmp`, and update the upload contract,
    because the build can then leave an explicit `TMPDIR`. Cost: a user who
    chose a large volume for `TMPDIR` can get the staged build in memory
    again. Effort: Medium.
  - **C.** One verified allocator for every Mokly writer of private data: the
    private directory of `publish`, and the Git conversion directory at
    `crates/mokly-git/src/checkout.rs:145`. Each writer takes its directory
    from the allocator. The check refuses as D does, or warns as G does. Cost:
    it reaches `mokly-git`, outside `publish`. Effort: Medium.
  - **E.** Judge privacy by effective access. Read the access lists of the
    new directory and of its parents. Accept a directory that a private parent
    protects. Refuse a mount that turns off permission checks. It removes the
    wrong results of D and G. Cost: access-list and mount code for Linux and
    macOS. Effort: Large.
- **Left out:**
  - Check, and refuse with the existing allocation error. Its hint asks for a
    writable directory, which the directory already is, so the user cannot act
    on it. D makes the same check with a hint that names the real cause.
  - Call `chmod` after the creation. The Linux FAT driver returns success for
    a `chmod` that it cannot apply, so it fails the goal.
  - A list of file-system types to refuse. It misses each type that the list
    does not name, and the check of D reads the result with no list, so D is
    better on every point.
- **Wider fix:** C. One verified allocator makes the check part of the
  creation of every private directory, also the Git conversion directory.
- **Previous examples:**
  - None found in the repository for a volume that ignores the requested
    mode.
  - `prepare` in `crates/mkc-file-store-local/src/directory.rs:89-95` sets
    mode 0700 on the local blob root of the cloud. It checks only for links
    after that, not the mode.
- **Related:**
  - `plans/follow-ups/git-conversion-directory-follows-umask.md`: a shared
    wider fix. Its option D is option C here. Its option C, one function for
    private directories without a check, is the place for the check of D or
    G here.
  - `plans/follow-ups/windows-shared-tmp-exposes-publish-build.md`: the same
    class on Windows, the same `create_in_root`, and the same paragraph of
    `docs/protocol/mokly-upload.md`. Under C here, the check on Windows reads
    the access list of its option D.
  - `plans/follow-ups/empty-tmpdir-puts-scratch-in-checkout.md`: a shared
    home under its option D. The allocator of C here, in `mokly-platform`,
    can also give the temporary root of that option.
  - `plans/follow-ups/publish-directory-hint-misleads-system-services.md`: the
    same code. D and G here add a reason, a hint, or a warning beside the hint
    that that item changes, in `crates/mokly-cli/src/codes.rs` and
    `crates/mokly-cli/src/publish_errors.rs`. One change can write both
    texts.
  - `plans/follow-ups/runtime-write-rule-temporary-storage.md`: the same
    private directory and the same `crates/mokly-cli/src/publication/build.rs`.
    Under B here, the build can leave an explicit `TMPDIR`, which changes the
    location that the write rule of that item describes.
  - `plans/follow-ups/git-scratch-inside-checkout.md`: the Git conversion
    directory that C here names. Its option D converts each batch inside the
    cache stage, so after that change, C here covers only the private
    directory of `publish`.
  - `plans/follow-ups/yarn-wrapper-inside-checkout.md`: the same
    `create_in_root` and the same paragraph of
    `docs/protocol/mokly-upload.md`. Its option A checks `/tmp` before
    `/var/tmp`, which changes the order that the Background here gives.
  - `plans/follow-ups/connect-refusal-names-no-wsl.md`: a weak link. It
    changes the hint of `connect-unsupported-platform` in the same table of
    `crates/mokly-cli/src/codes.rs` and
    `docs/protocol/mokly-terminal-errors.md`.
- **Recommendation:** G. It tells the user when the volume leaves the
  directory open, and it keeps each `publish` that works today. C best
  protects the codebase: it puts the same check in one allocator that the
  Git conversion directory also uses.
- **Action:** ask the user, because each option except F adds a refusal, a
  warning, a switch, or a new location rule that no requirement covers, and
  the decision of 2026-12-02 chose no check.
