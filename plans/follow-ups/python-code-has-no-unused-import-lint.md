# Python code has no unused-import lint

- **Severity:** Low. **Effort:** Medium (estimate). **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-10-30, from the review of the closed [PR #72](https://github.com/mokly-ai/mokly-cloud/pull/72), finding 3.
- **Location:** `sgconfig.yml:1-5`, the ast-grep commands of the Repository suite at `xtask/src/check/commands.rs:60-62`, and the repository gate list of `docs/protocol/ci-verification-repository.md`.
- **Reason:** Every option except changing nothing adds a lint to the gate, which only the user can approve.
- **Checked:** 2026-11-17, in this repository after the cloud moved in. The decision is still open. No suite or configuration lints Python, and the two dead imports remain. PR #81 of the old cloud repository deleted three of the files of the dated scan. No new lint is approved.
- **Category:** Dead code.

- **Terms:**
  - **Gate:** The complete check `cargo xtask check`, which runs the Mokly suites and the 16 cloud suites. A local run stops at the first failed suite.
  - **ast-grep:** A structural lint tool, pinned at 0.45.3 in the root `package.json:62`, that the Repository suite runs with the rules under `rules/`.
  - **Ruff:** A Python linter whose rule F401 reports an import that the module never reads.
- **Background:**
  - The Repository suite runs the checks of the repository gate list in `docs/protocol/ci-verification-repository.md`. Before the move, the old cloud runner ran 25 stages, and its stage 7 ran ast-grep.
  - No suite and no configuration file lints Python.
  - On 2026-11-17 the repository tracks 122 Python files, and 119 of them are under `scripts/cloud/` and `infra/`.
  - The Repository suite tests the ast-grep rules and scans `crates/`, `xtask/`, `packages/` and `apps/`, at `xtask/src/check/commands.rs:60-62`. The `files` list of each rule limits it: the Rust rules to `crates/mkc-*` and the TypeScript rules to `packages/app/src`.
  - Three of those rules already check Rust imports, for example `rules/rust/no-late-use.yml`.
  - The gate already needs `python3`, because the `cloud-helm` and `cloud-infrastructure` suites run Python scripts.
  - Each lint option changes the repository gate list of `docs/protocol/ci-verification-repository.md`, a protocol doc.
  - Each lint option also reports one import that no code reads on purpose: `import support` at `infra/tests/test_catalogue_capture_receiver.py:18`.
- **Problem:** No check catches a Python import that the module never reads. A review found all three cases of the class by hand, after the imports reached a branch. The cases hold eight dead imports: six on the closed branch and two in this repository.
- **Impact if no action:** Each split or edit of a Python module can leave dead imports again. An unused import also runs its module: on the closed branch, an unused `smoke` import made the refusal tests load every smoke module.
- **Root question:** How do the Python scripts and tests stay free of unused imports?
- **Options:**
  - **A.** Change nothing. Reviews keep finding unused imports by hand. Each case gets its own deletion. It adds no check, but the class can return with each edit. Effort: Small.
  - **B.** Add an ast-grep rule `rules/python/no-unused-import.yml` and a test file under `rules/_tests_/`. Add `rules/python` to `sgconfig.yml`. Make the ast-grep scan of the Repository suite also read `scripts/` and `infra/`, and limit the rule to `scripts/cloud/`, `infra/` and `packages/desktop/scripts/` with its `files` list. It adds no dependency. The rule compares names, not scopes, so an unused import passes when a local name in the module equals it. Effort: Medium (estimate).
  - **C.** Add a check that uses the standard `ast` module of Python, as a new check of the Repository suite, for example `xtask/scripts/python-unused-imports.py`. It adds no dependency, because the gate already needs `python3`. It adds a check and a script that the repository must keep and test with failing fixtures. Effort: Medium (estimate).
  - **D.** Add Ruff with rule F401 as a check of the Repository suite for `scripts/cloud/` and `infra/`. Ruff resolves scopes. Its `ruff check --fix` command can delete an unused import. It adds the first Python package to the toolchain. It needs a pin in `infra/toolchains.json` and in the pin table at `docs/protocol/cloud/repository-layout.md:60-72`, and an install step in `.github/workflows/ci.yml`. Effort: Large.
- **Left out:**
  - Pyflakes or Flake8 in place of Ruff. It is option D with another tool, and Ruff includes the same rule F401.
  - A Git hook that runs a lint before each commit. It runs only where a developer installs it, and options B, C and D run in every gate run.
- **Wider fix:** B. It is a detection fix, because no structural fix exists for unused imports. C and D detect the same class with other tools.
- **Previous examples:**
  - Commit `e5848ec7` on the closed branch `calummoore/reland-smoke-refusal-recordings` split one test module into two files and left six unused imports.
  - Five of them are at `scripts/cloud/_tests_/publication_smoke_cli_tests.py:5`, `:14` and `:15`: `shutil`, `_prepare_isolated_checkout`, `cli_smoke`, `require_dependencies` and `smoke`.
  - The sixth is `json` at `scripts/cloud/_tests_/publication_smoke_fixture_tests.py:3`.
  - The unused `smoke` import loaded every smoke module, and `scripts/cloud/publication_smoke_desktop.py:9` reads a fixture file when it loads.
  - Commit `7587f54c` on the same branch removed all six.
  - In this repository, `infra/tests/test_catalogue_capture.py:4` imports `json` and `infra/tests/test_runtime_settings.py:3` imports `Path`. Neither module reads the name.
- **Related:** `plans/follow-ups/infra-tests-import-unused-names.md`, shared class. Its option B, Ruff rule F401, is option D here. Its direct fix deletes the two dead imports, which each lint option here would report. `plans/follow-ups/receiver-buffered-decode-lint.md` shares files: its option C adds a rule under `rules/rust`, which the ast-grep scan of `xtask/src/check/commands.rs` already reads. `plans/follow-ups/ratchet-test-passes-the-file-cap.md` shares files: its option C changes the length audit command in the group of checks at `xtask/src/check/commands.rs:142-155`, which also holds the ast-grep scan of option B here. It also changes the same expected group at `xtask/src/check/_tests_/repository_tests.rs:66-73`. Each lint option here and option C there change the repository gate list of `docs/protocol/ci-verification-repository.md`, which has 250 lines, its limit. Neither item waits for the other. Also [no-gate-step-type-checks-before-ci.md](./no-gate-step-type-checks-before-ci.md): a weak link. Its option C also adds a step to the Repository suite list. Neither item waits for the other.
- **Recommendation:** B. It finds all eight dead imports of the three cases, and it adds no dependency to the gate.
- **Action:** ask the user, because condition 3 holds: option B adds a lint to the gate, which the always-on rules reserve for the user.

Facts for the work:

- On 2026-10-30, a scan with the `ast` module of Python listed six imports on the old cloud `main` that no code in the module reads. That scan, the trial rule and its timing are history.
- The trial ast-grep rule below listed the same six imports.
- Two of the six are the dead imports at `infra/tests/test_catalogue_capture.py:4` and `infra/tests/test_runtime_settings.py:3`.
- Three are `import support` lines at `infra/tests/test_catalogue_capture_receiver.py:18`, `infra/tests/test_preview_seed_exchange.py:9` and `infra/tests/test_preview_seed_transport.py:8`.
- These three lines run `infra/tests/support.py`, which adds `infra/scripts` to `sys.path` when it loads.
- One is a re-export: `infra/scripts/preview-seed.py:13` imports `HttpResponse`, and `infra/tests/preview_seed_support.py:74` reads it as `seed.HttpResponse`.
- PR #81 later deleted `infra/scripts/preview-seed.py`, `infra/tests/test_preview_seed_exchange.py`, `infra/tests/test_preview_seed_transport.py` and `infra/tests/preview_seed_support.py`. So at commit `f568853e` only one of the four intended imports remains, the `import support` line of `test_catalogue_capture_receiver.py`.
- Ruff rule F401 also reports an intended import, unless a `noqa` comment or a re-export form marks it.
- The trial rule scanned the whole repository in 0.17 seconds.
- The trial rule listed all six unused imports at commit `e5848ec7`, and none at commit `7587f54c`.
- ast-grep skips a report when `# ast-grep-ignore: no-unused-import` is on the same line or on the line before.
- In ast-grep 0.45.3, `field: name` on `import_from_statement` matches only the first imported name, so the trial rule does not use it.
- The trial rule reports a name that an import binds when no other identifier in the module has the same text. It ignores identifiers in imports, attribute names and keyword argument names.

```yaml
id: no-unused-import
language: python
severity: error
message: Remove this import, because the module never reads it.
rule:
  all:
    - kind: identifier
    - pattern: $NAME
    - any:
        - all:
            - nthChild: 1
            - inside:
                kind: dotted_name
                inside:
                  kind: import_statement
        - inside:
            kind: aliased_import
            field: alias
        - all:
            - inside:
                kind: dotted_name
                inside:
                  kind: import_from_statement
            - not:
                inside:
                  kind: dotted_name
                  inside:
                    kind: import_from_statement
                    field: module_name
    - not:
        inside:
          stopBy: end
          kind: module
          has:
            stopBy: end
            all:
              - kind: identifier
              - pattern: $NAME
              - not:
                  inside:
                    kind: attribute
                    field: attribute
              - not:
                  inside:
                    kind: keyword_argument
                    field: name
              - not:
                  inside:
                    stopBy: end
                    any:
                      - kind: import_statement
                      - kind: import_from_statement
```
