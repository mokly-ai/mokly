# Agent-runner doc links at an older commit

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-08, from the branch `calummoore/agents-panel-m8-usage-sink-and-mokly-vhm4`, a problem outside the scope of review round 1.
- **Location:** `docs/protocol/cloud/agent-usage.md:181` (the "usage record" link of "The Meter"); `docs/protocol/cloud/agent-sessions.md:141` (the "file reports" link); `docs/protocol/cloud/agent-sessions-sandbox.md:27`, `:29` and `:49` (the "runner protocol", "turns and agents" and "outbox" links).
- **Reason:** The five links came with earlier changes. This branch edits `agent-usage.md`, but not its link, and the scope freeze of the plan (decision 181 C, Cal, 2026-12-05) sends a problem that a branch did not cause to its own branch.

- **Terms:**
  - **Pin:** the agent-runner commit that `Cargo.toml:41-43` names for the three crates `runner-receiver`, `runner-sidecar` and `runner-protocol`.
- **Background:**
  - Mokly's protocol pages link the agent-runner pages that own the runner protocol, the gateway and the usage records, each at one commit.
  - `Cargo.toml` pins agent-runner at `30e0f6be998e4d3e049f0318bc14d904916dfee2`, and `docs/protocol/cloud/model-gateway.md` links its agent-runner pages at that commit.
  - Each pin move so far edited the links by hand.
- **Problem:** The five links in the location link agent-runner pages at the older commit `08d8587ac4fda340f6c029109c3c68b1a4d0d613`, not at the pin. Each linked page and anchor still exists at the pin. Between the two commits only `docs/turns-and-agents.md` changed, by 35 lines added and 2 removed.
- **Impact if no action:** A reader can read a rule of an agent-runner page that the pinned code no longer follows, or miss a rule that the pin added.
- **Root question:** How does each link of a Mokly page to agent-runner show the rules of the pinned commit, also after the next pin move?
- **Options:**
  - **A.** Move the five links to `30e0f6be998e4d3e049f0318bc14d904916dfee2`. Check that each linking sentence still states the rule of the newer page, first for the "turns and agents" link. Effort: Small.
  - **B.** A check in the repository suite fails when a Mokly page links an agent-runner page at a commit other than the pin in `Cargo.toml`. It is a new lint, so it needs the user's approval. Effort: Small.
  - **C.** One command, for example a task of `cargo xtask`, moves the three pins of `Cargo.toml` and every agent-runner link of the docs to a given commit in one step, and lists each linked page whose text changed between the two commits, so that its linking sentence gets a reading. Its first run does A. Effort: Medium.
- **Left out:** Links to agent-runner's `main`, because a later change there would change the meaning of Mokly's pages with no review.
- **Wider fix:** C. A pin move then moves every link, so the class cannot recur. B only detects a missed link.
- **Previous examples:** Commit `44629e040` (2026-12-08) pinned `Cargo.toml` at `d0ea263` while these five links stayed at `08d8587`. Commit `83780710b` (2026-12-08) moved 11 links to `30e0f6b` and left these five behind. Commit `27027da3a` (2026-12-02) moved the links of the same pages by hand at an earlier pin move.
- **Recommendation:** C. The links were missed at two pin moves in a row, and a command that moves the pins and the links together removes the hand step. A alone is the quick fix when C must wait.
- **Action:** fix after merge, apply C, because the links came with earlier changes, and the next branch that moves the pin can add the command and use it.
