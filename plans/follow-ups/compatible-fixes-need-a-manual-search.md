# Compatible dependency fixes need a manual search

- **Severity:** Medium. **Effort:** Large. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-12-02, from the wider fixes of findings 1 and 3 of the review
  of the dependency update pull request #624, branch `dependency-audit/main`.
- **Location:** the package list at
  `scripts/verification/dependency-audit-pr.mjs:46-55`, the `npm update` loop
  and the `package.json` refusal at
  `scripts/verification/dependency-audit-pr-git.mjs:99-113`,
  `scripts/verification/dependency-audit-pr-body.mjs`,
  `scripts/verification/dependency-audit.mjs`,
  `scripts/verification/dependency-audit-exceptions.json`, steps 5 and 6 of
  `docs/protocol/dependency-audit-update-pr.md:132-134`, and the Update
  Policy of `docs/protocol/dependency-security.md:165-182`.
- **Reason:** Each option changes a requirement of the daily updater or of the
  audit, and no option covers both observed cases at a low cost.

- **Source:** Review.
- **Category:** Process.
- **Terms:**
  - **Updater:** the daily scheduled workflow
    `.github/workflows/dependency-audit.yml`. It runs the strict audit on
    `main` and opens or refreshes the dependency update pull request on the
    branch `dependency-audit/main`.
  - **Strict audit:** the default mode of `npm run dependencies:check`. It
    fails on each advisory with no valid exception record.
  - **Accepted record:** an entry of
    `scripts/verification/dependency-audit-exceptions.json` that accepts one
    advisory at one install location until an end date.
  - **Override scope:** an entry under `overrides` in the root `package.json`
    that forces a nested version under one parent.
  - **Exact pin:** a dependency with one exact version in `package.json`, such
    as `tar` 7.5.24, the fixture packer of the contract fixtures.
- **Background:**
  - The updater runs `npm update` only for the names of the packages that have
    uncovered findings. It does not update their parents, and it fails when a
    `package.json` changes.
  - On 2026-12-02 the strict audit of the release pull request #653 reported 25
    uncovered advisories. The updater had fixed five `ws` copies, `terser`,
    and `node-forge`. The `ws` of Miniflare needed an override.
  - Two compatible fixes came only from a review:
    - `tar` 7.5.24 fixes GHSA-ph3c-p786-j4rp, and `app-builder-lib` (`^7.5.7`)
      and `node-gyp` (`^7.5.4`) accept it. The root pinned 7.5.22 exactly, so
      the fix needed a `package.json` change. The first change accepted the
      advisory with an exception.
    - `eslint` 10.16.0, `@typescript-eslint/typescript-estree` 8.74.0, and
      `@google-automations/git-file-utils` 3.2.2 accept `minimatch` 11 in
      their own ranges, and the root ranges accept them. The first change
      raised four `minimatch` override scopes. Three of them became needless.
- **Problem:** No tool reports a fix that a parent update inside its range, or
  a patch of an exact pin, gives. So a maintainer can accept a risk or keep an
  override where a compatible fix exists.
- **Impact if no action:** Accepted risks and needless overrides stay until a
  review finds them.
- **Root question:** How does the dependency maintenance find each compatible
  fix before a person accepts a risk or keeps an override?
- **Options:**
  - **A.** Make the updater also run `npm update`, inside the existing ranges,
    for each package on the install path of an uncovered finding. List in the
    update pull request body each override scope whose locked parent already
    accepts a fixed release. This changes step 5 of
    `docs/protocol/dependency-audit-update-pr.md`, and its tests in
    `tests/verification_dependency_audit_pr_*.test.ts` and
    `tests/dependency_audit_workflow.test.ts`. It does not cover an exact pin.
    Effort: Medium.
  - **B.** Do A, and make the updater propose a patch release for each exact
    pin that has an uncovered finding. Pull request CI then runs the artifact
    checks, such as `cargo xtask mokly-fixtures --check`. B must drop step 6,
    "Fail if any `package.json` changed". Effort: Large.
  - **C.** Make `npm run dependencies:check` print a notice for each accepted
    record and each override scope that a newer compatible release removes. It
    treats the repository's own exact pins and overrides as changeable and
    resolves the newest releases that every third-party parent range accepts.
    A notice, not a failure. It adds registry requests and resolution time to
    each audit run. It changes the audit contract in
    `docs/protocol/dependency-security.md`. Effort: Large.
- **Left out:** A failing gate: the user reserves new gates. A rule in the
  protocol only: the Update Policy already says to investigate patched
  versions and to prefer compatible updates, and it did not stop these two
  cases. A daily `npm update` of every package: it brings unrelated updates
  and lint changes into each security pull request. An update service such as
  Dependabot or Renovate: it needs a new service and new credentials.
- **Wider fix:** C. It reports both cases at the point where a person decides
  to accept a risk.
- **Previous examples:** `21c86638f` added the `minimatch` overrides on
  2026-11-01, when no parent accepted `minimatch` 11. Parent releases that
  accept it came out from 2026-11-13 to 2026-11-17: `eslint` 10.15.0 and
  `@eslint/config-array` 0.23.6 on 2026-11-13,
  `@typescript-eslint/typescript-estree` 8.73.0 on 2026-11-16, and
  `@google-automations/git-file-utils` 3.2.2 on 2026-11-17. The overrides
  stayed until the review of #624.
- **Related:**
  - `plans/follow-ups/code-suggester-override-breaks-shared-glob.md`: its
    option E reports removable override scopes in the same daily workflow, and
    its option C changes the same audit. One change can serve both.
  - `plans/follow-ups/tar-audit-exceptions-end.md`: its Task is the same
    manual search for parent releases that accept a fixed `tar`. B or C would
    automate it.
  - `plans/follow-ups/dependency-and-rust-updates.md`: its Task runs the
    in-range updates by hand, which A partly automates.
  - `plans/follow-ups/upgrade-expo-sdk-58.md`: it checks by hand whether
    `@expo/fingerprint` accepts a fixed `minimatch`. C would report that case.
- **Recommendation:** C. The two observed cases split one to one between a
  parent update and an exact pin, and C is the only option that reports both
  without a change to the updater's manifest rule.
- **Action:** ask the user, because A changes step 5 and B changes step 6 of
  `docs/protocol/dependency-audit-update-pr.md`, C changes the audit contract
  in `docs/protocol/dependency-security.md`, and no option is clearly best.
