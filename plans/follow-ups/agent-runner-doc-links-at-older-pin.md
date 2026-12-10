# Agent-runner doc links at an older commit

- **Severity:** Low. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-08, from the branch `calummoore/agents-panel-m8-usage-sink-and-mokly-vhm4`, a problem outside the scope of review round 1.
- **Location:** `docs/protocol/cloud/agent-sessions.md:151` (the "file reports" link); `docs/protocol/cloud/agent-sessions-sandbox.md:43`, `:45` and `:65` (the "runner protocol", "turns and agents" and "outbox" links), and `:46-48`, the sentence that states the pin rule for "these pages"; `docs/protocol/mokly-connect-agents.md:31` and `crates/mokly-cli/README.md:428` (the "host rule" links).
- **Reason:** The six links came with earlier changes, four with the agents panel work and two with `mokly connect` from `main`, and the scope freeze of the plan (decision 181 C, Cal, 2026-12-05) sends a problem that a branch did not cause to its own branch.

- **Terms:**
  - **Pin:** the agent-runner commit that `Cargo.toml:39-45` names for the seven agent-runner crates, `runner-receiver`, `runner-sidecar` and `runner-protocol` among them.
- **Background:**
  - Mokly's protocol pages link the agent-runner pages that own the runner protocol, the gateway and the usage records, each at one commit.
  - `Cargo.toml` pins agent-runner at `ee58a2d042b150a5a563afc177205a4cb9d68d62`, the merge of agent-runner pull request #29 of 2026-12-08, for all seven crates; `main` pinned them at `30e0f6b` with `mokly connect`, and `ee58a2d` contains that commit. `docs/protocol/cloud/model-gateway.md`, `github-app-requests.md`, `agent-credit-holds.md` and the "usage record" link of `agent-usage.md` link their agent-runner pages at that commit.
  - Each pin move so far edited the links by hand.
- **Problem:** Four links in the location link agent-runner pages at the older commit `08d8587ac4fda340f6c029109c3c68b1a4d0d613`, and the two "host rule" links at `c853e2ff31a5f3b3f6eef832f907520a4fa49809`, not at the pin. Each linked page and anchor still exists at the pin. Of the linked pages, only `docs/turns-and-agents.md` changed between `08d8587` and the pin, by 35 lines added and 2 removed; it is the same at `c853e2ff` and the pin. The pin rule of `agent-sessions-sandbox.md:30-32` names only "these pages", so it does not clearly cover the other pages that link agent-runner.
- **Impact if no action:** A reader can read a rule of an agent-runner page that the pinned code no longer follows, or miss a rule that the pin added.
- **Root question:** How does each link of a Mokly page to agent-runner show the rules of the pinned commit, also after the next pin move?
- **Options:**
  - **A.** Move the six links to the pin. Check that each linking sentence still states the rule of the newer page, first for the "turns and agents" link. Effort: Small.
  - **B.** A check in the repository suite fails when a Mokly page links an agent-runner page at a commit other than the pin in `Cargo.toml`. It is a new lint, so it needs the user's approval. Effort: Small.
  - **C.** One command, for example a task of `cargo xtask`, moves the seven pins of `Cargo.toml` and every agent-runner link of the docs to a given commit in one step. It finds the links by a search for `Firna-AI/agent-runner/blob/`, not by a list of pages, checks that each linked file and anchor exists at the new commit, refreshes `Cargo.lock`, which names the commit for each agent-runner crate, `runner-files` included, and lists each linked page whose text changed between the two commits, so that its linking sentence gets a reading. `AGENTS.md` names it under "Commands", and the pin rule of `agent-sessions-sandbox.md` says that it covers every Mokly page that links agent-runner. Its first run does A. Effort: Medium.
- **Left out:** Links to agent-runner's `main`, because a later change there would change the meaning of Mokly's pages with no review.
- **Wider fix:** C. A pin move then moves every link, so the class cannot recur. B only detects a missed link.
- **Previous examples:** Commit `44629e040` (2026-12-08) pinned `Cargo.toml` at `d0ea263` while these links stayed at `08d8587`. Commit `83780710b` (2026-12-08) moved 11 links to `30e0f6b` and left these behind. The branch `calummoore/agents-panel-m46-mokly-credit-holds-mjjo` (2026-12-08) first moved the pin with no link. After a review found it, the branch moved 14 links to `ee58a2d` by a search, because a hand-made list of three pages missed `github-app-requests.md`. Commit `27027da3a` (2026-12-02) moved the links of the same pages by hand at an earlier pin move.
- **Related:**
  - Each of these items needs a pin move, so its branch can use C: `plans/follow-ups/gateway-buffers-parallel-large-bodies.md` (option C), `plans/follow-ups/own-endpoint-destination-rule.md` (option E), `plans/follow-ups/open-pull-request-misses-a-late-refusal-mark.md` (option B), `plans/follow-ups/claude-web-tools-stay-on-in-turns.md` (option A), `plans/follow-ups/receiver-stop-waits-for-a-slot-after-its-turn-ended.md` (option B), `plans/follow-ups/diff-read-cancel-can-close-the-runner-channel.md` (option B) and `plans/follow-ups/runner-size-bytes-names-no-measure.md` (options A and B).
  - `plans/follow-ups/status-lines-link-primary-branch-urls.md`: the same page, `docs/protocol/mokly-connect-agents.md`, and the same kind of link: a GitHub URL that line 98 of `tests/markdown_links.test.ts` skips.
- **Recommendation:** C. The links were missed at three pin moves in a row, and a command that moves the pins and the links together removes the hand step. A alone is the quick fix when C must wait.
- **Action:** fix after merge, apply C, because the links came with earlier changes, and the next branch that moves the pin can add the command and use it.
