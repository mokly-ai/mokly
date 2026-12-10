# The waiting card rule leaves out readers

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-10-30, from open finding 4 of the Milestone 26 review TODO in the deleted `plans/cloud-builds.md`, on the branch `calummoore/plans-skill-update`.
- **Location:** `docs/protocol/cloud/viewer-builds.md:12-16` and `:219-229`, `docs/protocol/cloud/viewer.md:95-102`, `packages/app/src/session/member-access.ts:10-16` and `packages/app/src/viewer/stage-view-decision.ts:95-102`.
- **Reason:** PR #45 merged with this requirement choice open, and no user answer is recorded.
- **Checked:** 2026-10-31, at commit `f568853e` of the `mokly-ai/mokly-cloud` repository, which this repository does not hold. Rule 7 now names the ordinary reviewer cards. The remaining protocol and app disagreement still needs a user decision.
- **Category:** Docs or spec.

- **Terms:**
  - **Waiting card:** The stage card that the viewer shows while a reference has no ready publication and a build may come.
  - **Build-capable project:** a project that can build, under `docs/protocol/cloud/cloud-builds.md:26-30`: builds are configured, and its repository link names an active repository. The project read reports it as `buildsAvailable`.
  - **Member access:** the app's test of whether a reader is a project member, `memberAccess` at `packages/app/src/screens/viewer/viewer-build.ts:26-38`. It holds when the project reports `canRequestBuilds` or `canAdmin`, or the session's workspaces include the project's workspace.
  - **Direct-grant reviewer:** a reader whom the project grants access directly, without workspace membership. The project read does not name that reader's role, so member access does not hold for that reader.
- **Background:** The viewer stage draws a card for a reference without a ready publication. Stage rule 7 of `docs/protocol/cloud/viewer-builds.md` says which card each reader sees. The review of 2026-10-20 found that the rule leaves out some readers. The list below gives the current state.
  - Rule 7 now names the branch and pull request reviewer cards of a build-capable project.
  - `memberAccess` in `member-access.ts:10-16` gives no member access to public readers and to direct-grant reviewers with neither a capability nor workspace membership. `viewer-builds.md:12-16` names these readers. The live presence branch moved this rule there from `viewer-build.ts`.
  - On a build-capable project, the app gives these readers the pull request waiting card, or the branch setup or reader card, at `stage-view-decision.ts:95-102`.
  - `docs/protocol/cloud/viewer.md:95-102` says that the waiting card shows only when the project cannot build. The app's fallback for these readers is wider.
- **Problem:** For a reader without member access on a build-capable project, rule 7 does not say which card the stage shows. `viewer.md` also limits the waiting card to projects that cannot build.
- **Impact if no action:** A reviewer cannot tell whether the stage is right for those readers, and a later change can alter their card without notice.
- **Root question:** Which waiting card does each reader see?
- **Options:**
  - **A.** State those readers' cards in the Viewer protocol and in stage rule 7, as the app shows them today. Widen the "only when the project cannot build" condition of `viewer.md`. This changes a requirement and needs the user's approval. Effort: Small.
  - **B.** Change nothing. It costs no work. Risk: rule 7 still says nothing about these readers, and `viewer.md` still contradicts the app, so a later change can alter their card without notice. Effort: Small.
  - **C.** Keep the current Viewer rules, and change the app's fallback to meet them. Waiting and Set up cards then show only on projects that cannot build. The user also chooses the other card for readers without member access, so C needs a second answer. This changes tested behavior and needs the user's approval: the test at `packages/app/src/_tests_/viewer/stage-view.test.ts:106-115` asserts the Set up card for a reader without member access on a project that can build. It designs no new screen here. Effort: Medium (estimate).
- **Left out:** None. A changes the requirement, B keeps the disagreement, and C changes the app.
- **Wider fix:** None. The class is one disagreement between a protocol rule and the app, and the `documentation` skill already requires the docs and the code to agree.
- **Previous examples:** None found.
- **Related:**
  - [project-read-hides-role-from-grant-readers.md](./project-read-hides-role-from-grant-readers.md): the same cause and the same code. The project read does not name the role of a direct-grant reviewer, so `memberAccess` at `packages/app/src/session/member-access.ts:10-16` gives that reader no member access, as `docs/protocol/cloud/viewer-builds.md:12-16` says. A fix there changes which readers this item covers. Neither item waits for the other.
  - [switcher-offers-setup-on-private-free.md](./switcher-offers-setup-on-private-free.md): the same code. It compares the Set up publishing card of the stage decision, at `packages/app/src/viewer/stage-view-decision.ts:83-102`, with the switcher. C here changes the fallback of the same function, which decides when the stage shows Set up. The change that lands second adapts. Neither item waits for the other.
  - `plans/follow-ups/direct-grantees-get-no-presence.md`: the same rule. Its option D gives direct grantees member access from the project read and removes the inference at `viewer-builds.md:12-16`. After D, the readers without member access of this item are only readers of public projects. That item asks the user first, or both together.
- **Recommendation:** A. It writes down the cards that the app already shows and that its tests assert, so no reader's stage changes. The review of 2026-10-20 also recommended it.
- **Action:** decide after merge, because A changes the requirement of `docs/protocol/cloud/viewer.md:95-102` that the waiting card shows only when the project cannot build.

The review graded the finding Low severity and Small effort. The check of 2026-10-31 named the readers that the rule still leaves out: public readers and direct-grant reviewers without member access.

Source: [the Milestone 26 review TODO](https://github.com/mokly-ai/mokly-cloud/blob/06320e4f484905567fa9e06bea1a87350b59abb3/plans/cloud-builds.md?plain=1#L2192-L2244) of the deleted plan.
