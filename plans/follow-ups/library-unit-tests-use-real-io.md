# Library unit tests use real files and Postgres

- **Severity:** Low. **Effort:** Large. **Confidence:** High. **Harder later:** Yes.
- **Kind:** Outside the scope.
- **Added:** 2026-12-11, from the branch `calummoore/agents-panel-m17-live-proof-preparation-9apm`, review round 1, a problem outside the scope that the check of finding 3408 found.
- **Location:**
  - `crates/mkc-catalogue-server/src/_tests_/frame_probe_tests.rs:190-210`: the library unit test `load_falls_back_only_when_the_probe_is_optional`. It writes two files under `env::temp_dir()` and calls `FrameProbe::load`, which is `pub(crate)` in `crates/mkc-catalogue-server/src/frame_probe.rs:54`.
  - `crates/mkc-api/src/agent_sessions/_tests_/support.rs:147-148`: `Fixture::build`, which creates a scratch Postgres schema with `ScratchSchema::create` and a temporary folder with `tempfile::tempdir`. It imports crate-private parts: `crate::model_gateway::composition::ModelGateway`, `crate::session_titles::composition::Titles`, `crate::contract::response_capture::checked` and `crate::agent_logins::tests::sealing_keys`.
  - `crates/mkc-api/src/agent_sessions/_tests_/sandbox_worker_tests.rs:128-133`: the test `a_served_api_runs_sandbox_jobs_with_its_provider_and_gives_back_claims_at_shutdown`. It creates its own scratch schema at line 130 and a temporary folder at line 133.
  - `crates/mkc-store-pg/src/_tests_/pool_tests.rs:31`: a library unit test that creates a scratch schema.
  - `crates/mkc-store-pg/src/_tests_/build_pg/support.rs:39`: the fixture of the 31 files of `build_pg/`, which creates a scratch schema.
  - The integration suites that can take them: `crates/mkc-catalogue-server/tests/`, `crates/mkc-api/tests/` and `crates/mkc-store-pg/tests/`.
- **Reason:** The tests came with earlier work, and a move reaches about 90 test files in three crates outside the branch that found it.

- **Terms:**
  - **Library unit test:** a test under `src/` of a crate, compiled into the library's test binary, here in a `_tests_` folder.
  - **Integration test:** a test under `tests/` of a crate, which uses only the public API of the crate and can use real files, databases and processes.
  - **Scratch schema:** the unique Postgres schema that `ScratchSchema::create` of `crates/mkc-test-pg` makes for one test. It gives no schema when no test database is set, and the test then ends early.
- **Background:**
  - The shared `rust` skill says that unit tests must not use real disk IO, databases, Docker, subprocesses, clocks or network calls, and that they mock trait boundaries with `unimock`. Integration tests can use the real implementations.
  - The `Fixture` of `support.rs` serves the agent session API over a scratch schema. 35 of the 45 files of `crates/mkc-api/src/agent_sessions/_tests_/` name `Fixture`. 24 of them call its constructors, 54 times.
  - 24 files outside that folder import `crate::agent_sessions::tests`, and 16 of them name `Fixture`: 4 in `crates/mkc-api/src/agent_logins/_tests_/`, 18 in `crates/mkc-api/src/model_gateway/_tests_/` and 2 in `crates/mkc-api/src/scoped_tokens/_tests_/`.
  - The frame probe test checks that `FrameProbe::load` falls back only when the probe is optional, with an empty file, a missing file and a real probe file.
  - With these five files, no other `src/**/_tests_/` file under `crates/` creates a scratch schema or a temporary folder.
  - On 2026-12-11 the review of the branch that added this item found the same problem in `mokly-cli`, as finding 3408. That branch moved four tests from two files to the Connect integration suite: three wrapper writer tests to `crates/mokly-cli/tests/connect/gh_wrapper_tests.rs`, and the MCP entry test to `crates/mokly-cli/tests/connect/mcp_entry_tests.rs`.
- **Problem:** Five library test files or fixtures use real files or Postgres, against the rule for unit tests, and about 90 test files depend on them.
- **Impact if no action:** The library test binaries of `mkc-catalogue-server`, `mkc-api` and `mkc-store-pg` need a writable temporary folder or a test database. New tests copy the pattern from these files, and each copy adds a file to move.
- **Root question:** Where do these tests check real files and Postgres, so that the library unit suites hold no real IO?
- **Options:**
  - **A.** Change nothing. Effort: Small.
  - **B.** Move only the frame probe test to `crates/mkc-catalogue-server/tests/`, through a public entry for `FrameProbe::load`, and keep every assertion. The other tests stay. Effort: Small.
  - **C.** B, and move every test that uses a named fixture to the integration suite of its crate, and keep every assertion:
    - In `mkc-api`: the files of `agent_sessions/_tests_/` that use the `Fixture`, the sandbox worker test, and the 24 files outside that folder that import it, in `agent_logins/_tests_/`, `model_gateway/_tests_/` and `scoped_tokens/_tests_/`. The crate-private parts that the fixture uses need a public test entry, for example behind a test-support feature.
    - In `mkc-store-pg`: `pool_tests.rs` and the 31 files of `build_pg/`.

    Effort: Large.

  - **D.** Keep the tests as unit tests, and replace the real IO with `unimock` doubles: a file reader trait for the frame probe, and store doubles for the served API. It drops the end-to-end checks of the served API and the store over Postgres. Effort: Large.
- **Left out:** A lint against filesystem and database calls under `src/**/_tests_/`, because a new lint needs the user, and the `rust` skill rule already holds the class. A documented exception for these crates, because the `rust` skill gives no exception for a served API or a store.
- **Wider fix:** None, because the `rust` skill rule is the wider fix in force.
- **Previous examples:** `plans/follow-ups/corpus-fixture-unit-test-reads.md`, library unit tests of `mokly-html` that read fixtures from disk. Finding 3408 of the review of the branch that added this item: four `mokly-cli` tests moved from two files on 2026-12-11.
- **Related:**
  - `plans/follow-ups/corpus-fixture-unit-test-reads.md`: the same class in `mokly-html`. Its option A moves the tests to the integration suite, as C here does. Neither item waits for the other.
  - `plans/follow-ups/cloud-database-tests-migrate-every-scratch-schema.md`: a weak link. Its option B changes the scratch-schema fixtures that call `migrate`, among them `crates/mkc-store-pg/src/_tests_/build_pg/support.rs`. A move under C here changes the same fixtures. Neither item waits for the other.
- **Recommendation:** C. It brings every named test under the rule, and it keeps every assertion and the end-to-end checks over Postgres.
- **Action:** fix after merge, apply C, because the tests came with earlier work, and the move reaches about 90 test files in three crates outside the branch that found it.
