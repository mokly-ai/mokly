# Agent branch starts accept impossible branch names

- **Severity:** Medium. **Likelihood:** Rare. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Decided 2026-12-04, Cal: **D**. Milestone 37 of `plans/agents-panel.md` builds it.
- **Added:** 2026-12-04, from branch `calummoore/agents-panel-m30-v1-rewrite-lfvc`, review finding 210 (numbered 200 in its own review, renumbered because `mokly-connect` uses 200).
- **Location:** `crates/mkc-api/src/agent_sessions/input.rs:77`, `crates/mkc-api/src/viewer/input.rs:135`, `crates/mkc-build-interface/src/input.rs:65`, `docs/protocol/cloud/agent-sessions.md` (Routes).
- **Reason:** Every option adds a stricter check at the API, and the always-on rules reserve that choice for the user.

- **Terms:**
  - **Agent branch:** a Git branch that Mokly makes for Claude, with its own record and sessions.
  - **Start branch:** the existing branch that an agent branch starts from. The start route takes it as `startBranch`.
- **Background:** `POST /v1/projects/{projectId}/agent-branches` takes `startBranch` and the first message. It checks `startBranch` with `valid_branch`, the rule of the viewer's branch filter. That rule refuses only an empty name, a name over 2048 bytes, or a name with a control character. The build commands use a stricter rule in `crates/mkc-build-interface/src/input.rs:65`, which refuses spaces, `..` and names that start with `-`, with a 255-byte limit. `agent-sessions.md` says that a start branch that is not a valid branch name gets `validation-failed`. A start branch that is valid but no longer exists fails the clone step of the sandbox, by a design call of 2026-12-04.
- **Problem:** Names such as `bad branch`, `..` and `feature//one` pass the route's check, so the start stores them and answers 201. The schema's `maxLength` of 2048 counts characters, but the route counts bytes.
- **Impact if no action:** A caller gets success for a start branch that cannot exist, and the later clone of the sandbox gets a name that a Git argument check must refuse again.
- **Root question:** How does a start handle a name that cannot name a Git branch?
- **Options:**
  - **A.** Check Git branch syntax on the create route, and keep the clone-time failure for valid names that no longer exist. Effort: Small.
  - **B.** Accept any name, and state that every bad start branch fails at the clone step. Effort: Small.
  - **C.** Share a validated Git branch value between the session starts and the build inputs, and keep each boundary's length limit. Effort: Medium.
  - **D.** Move the build rule into `mkc_domain::validation` as `branch`. The build input and the create route call it, with one 255-byte limit. Set the schema `maxLength` to 255, and test `bad branch`, `..`, `feature//one` and `-x`. Effort: Small.
  - **E.** Call the existing `mkc_build_interface::input::Branch::new` from the create route, with the schema change and the test of D. Effort: Small.
  - **F.** C or D, with the shared value as the type of the stored start branch. Effort: Medium.
- **Left out:** A check that the branch exists on GitHub, because it breaks the design call that a missing branch fails at the clone. A repaired name, because it can name another branch. A check against the branches that Mokly has seen, because it refuses a new branch that the GitHub worker has not seen yet.
- **Wider fix:** D. One shared rule in the module that the build inputs already use.
- **Previous examples:** The build commands already refuse these names in `crates/mkc-build-interface/src/input.rs:65`.
- **Recommendation:** D. The start route and the build commands then share one Git branch rule, and the route accepts no name that a later Git argument check refuses.
- **Action:** ask the user, because D adds stricter validation at the API, which the always-on rules reserve for the user.
