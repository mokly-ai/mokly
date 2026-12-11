# Project read hides the role of grant readers

- **Severity:** Medium (estimate). **Likelihood:** Rare. **Effort:** Large (estimate). **Confidence:** High. **Harder later:** Yes.
- **Kind:** Needs decision.
- **Added:** 2026-10-30, from finding 13 of the `ea1ea2a8` review in the deleted `plans/cloud-builds.md`, which the user moved to post-merge follow-up, on the branch `calummoore/plans-skill-update`. Extended on 2026-12-10 with the agents panel case, from review finding 2732 of branch `calummoore/agents-panel-m13-agents-panel-aae3`. On the same day, the answer A to review finding 2741 of that branch gave the project read an agent-start capability, which settles the start right of a member by grant.
- **Location:** `ProjectView` in `crates/mkc-api/src/views/projects.rs:14-49`. The projection takes the role at `crates/mkc-api/src/platform/projection.rs:79` and sets the capabilities at `:95-103`. The project ID and list reads get the role at `crates/mkc-api/src/platform/projects.rs:31` and `:52`. The slug read gets it at `crates/mkc-api/src/platform/slugs.rs:76`. The app checks member access at `packages/app/src/viewer/member-access.ts:11-18`, the probe at `packages/app/src/viewer/agent-access.ts:36-51` and `packages/app/src/viewer/agent/use-agent-follow.ts:45-72`, and the start right at `packages/app/src/viewer/agent-access.ts:94-96`. The requirements are in `docs/protocol/cloud/viewer-builds.md:12-16` and `docs/protocol/cloud/agent-sessions.md` ("Roles").
- **Reason:** The user moved this finding to post-merge follow-up and chose no fix, and each fix adds a field to the project read that no requirement covers.
- **Checked:** 2026-12-10, after adding `canStartAgents` on the agents panel branch. The remaining decision covers member access. The project read gives no effective role or build-read capability. A reviewer with only a direct grant still gets no member access from `memberAccess`. The API keeps the newest build for that reader.
- **Category:** Product bug.

- **Terms:**
  - **Direct project grant:** Access to one project that a reader has without being a member of its workspace.
  - **Member access:** an active workspace membership of any role, or a direct project grant of any role, as `docs/protocol/cloud/agent-sessions.md` ("Roles") defines it. Public visibility alone never grants it.
  - **Agent tab:** the cloud's tab of the viewer's right panel, where a reader with member access reads the agent sessions of the shown branch, and a member also starts them.
  - **Probe:** the read of the member-only session list of the shown branch, which the app makes to learn whether a reader of a public project has member access.
- **Background:**
  - The viewer decides from the reader's access which build state, actions and agent controls to show.
  - The build viewer used `canAdmin` and `canRequestBuilds` before the agent-start capability. `memberAccess` now checks those two capabilities, `canStartAgents` and the session's workspace IDs. A reviewer with only a direct grant has no true capability and matches no workspace ID.
  - The review of `ea1ea2a8` found that such a reader then does not see the build state. The API keeps the newest build in the snapshot for any effective role, a direct reviewer included. `docs/protocol/cloud/viewer-builds.md:12-16` documents the limitation.
  - The agents panel resolves the same gap with the probe (`agent-access.ts:36-51`, `use-agent-follow.ts:45-72`). The probe runs only while the viewer shows a branch, on a deployment with branch sandboxes, for a signed-in reader of a public project whose reads prove no member access (`use-agent-follow.ts:47-51`).
  - Owners, admins and members can start agent branches. Reviewers can read them. The plan's orchestrator chose the project response's `canStartAgents` capability on 2026-12-10 as a design call. The user can reverse that call.
  - The capability comes from the server's `can_start`. A member by grant skips the access probe and can start agent work. A reviewer by direct grant still needs the probe on public projects.
  - Project reads pass the effective role to `projection::project`. Creation and update responses pass the known admin role at `crates/mkc-api/src/platform/project_creation.rs:91-97` and `crates/mkc-api/src/platform/projects.rs:107-113`. The projection uses the role for `can_admin`, `can_request_builds` and `can_start_agents`. The build capability is false for every reader when builds are unavailable.
- **Problem:**
  - The project read returns no effective role and no build-read capability. So a grant-only reviewer cannot see the build state, although the API lets that reader read builds.
  - On a public project, the app needs the probe to identify a reviewer with only a direct grant. A signed-in reader with public access alone also triggers the session-list read for each branch they open. The API answers `not-found` to that reader.
- **Impact if no action:** Reviewers invited to one project do not see whether its build runs or failed, and readers of public projects pay the probe's read. Each new role-based screen repeats the gap.
- **Root question:** How does the app learn that a reader who holds a project grant has member access to the project, which the build state and the agent branches need?
- **Options:**
  - **A.** Change nothing. The probe stays, and a direct reviewer does not see the build state. Effort: Small.
  - **B.** Return the reader's effective role in the project read. Use it in `memberAccess` for the build state, and in the start rule of `agent-access.ts`, and remove the probe. It changes the API and the app. Effort: Large.
  - **C.** Add a `canReadBuilds` capability to the project read beside the two existing capabilities, and use it in `memberAccess`. It solves the same gap for builds only, and the Agent tab keeps the probe. It changes the API and the app. Effort: Large.
  - **D.** Add one member-access capability to the project read, true for any effective role. The callers already compute the role that the projection takes as its `role` parameter (`projection.rs:79`). `memberAccess` in `packages/app/src/viewer/member-access.ts` reads it, and the probe goes. It covers member access, beside the agent-start capability that the project read already gives. It changes the API and the app. Effort: Medium.
- **Left out:** Give grant-only readers a workspace role. It widens their access beyond the grant.
- **Wider fix:** B, because one project-level role serves the build state, the Agent tab and every later role-based screen. D is the narrower fix for member access only.
- **Previous examples:** Review finding 2732 of branch `calummoore/agents-panel-m13-agents-panel-aae3`, which the probe fixed directly in commit `9a167ad1b`.
- **Related:**
  - `plans/follow-ups/projects-panel-offers-reviewer-create-project.md`, same cause: the app cannot read the role of a reader who has only a project grant. B here would give that item a direct source for the role.
  - `plans/follow-ups/waiting-card-rule-omits-readers.md`, same readers and same code: it decides which waiting card the readers without member access see, from the same `memberAccess` and `viewer-builds.md:12-16`. B, C or D here changes which readers that rule leaves out, so decide that item after this one, or in the same branch.
  - `plans/follow-ups/socket-rechecks-load-every-membership-row.md`, weak link: its option B gives the API one lookup of the reader's effective role, which B here can return. Neither waits for the other.
  - `plans/follow-ups/agent-no-login-fact-in-project-read.md`, same read: its option C adds an `agentLoginRequired` fact to the project read. B, C or D here adds a role or a capability beside it. Both change `ProjectView` and the OpenAPI document, so one branch rebases on the other.
  - `plans/follow-ups/agent-controls-order-access-checks-twice.md`: the same rule. Its option B derives one eligibility result for the Agent tab and the +, and option B here changes the start rule of `agent-access.ts` that this result reads, so the branch that takes either item changes the same rule. Neither item waits for the other.
- **Recommendation:** B. One project-level role serves the build state, the Agent tab and every later role-based screen.
- **Action:** decide after merge, because B adds the reader's role to the project read, a field at the API boundary that no requirement covers, and B and D change the documented limitation of `viewer-builds.md:12-16`: they change which build controls a reviewer with a direct grant sees, which is shipped behaviour.

The user moved the finding to post-merge follow-up during the cloud builds work, after the review of 2026-10-04. The plan records no chosen option. A change to the project read needs `cargo xtask openapi` to regenerate the contract. It also updates the limitation that `docs/protocol/cloud/viewer-builds.md:12-16` states.

Source: [Milestone 12](https://github.com/mokly-ai/mokly-cloud/blob/06320e4f484905567fa9e06bea1a87350b59abb3/plans/cloud-builds.md?plain=1#L1146-L1160) and [the post-merge notes](https://github.com/mokly-ai/mokly-cloud/blob/06320e4f484905567fa9e06bea1a87350b59abb3/plans/cloud-builds.md?plain=1#L2245-L2275) of the deleted plan.
