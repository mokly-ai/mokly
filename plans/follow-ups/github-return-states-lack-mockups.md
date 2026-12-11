# GitHub return states lack mockups

- **Severity:** Low (estimate). **Effort:** Large (estimate). **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-10-30, from Milestone F5 of the deleted `plans/mokly-cloud-follow-ups.md`, on the branch `calummoore/plans-skill-update`.
- **Location:** `packages/app/src/screens/account/github-callback-screen.tsx:38-50` and `:81-108`, `packages/app/src/screens/account/github-install-screen.tsx:20-31` and `:165-166`, `docs/mockups/src/_tests_/callback-landings.ts:11-78` and `docs/protocol/cloud/product-mockups-account.md:193-217`.
- **Reason:** The drawings are new mockup pages, which are Large, and they change the folder inventory that the protocol doc fixes.
- **Checked:** 2026-10-31, at commit `f568853e`. The choice is still open. The app still renders the eight states, and the callback inventory still holds the eleven drawn states.
- **Checked:** 2026-11-04, on the branch `calummoore/skeleton-sizing-mismatch`. The waits of the GitHub installation landings now have drawings, `product/account/callback/install-setup` and `callback/install-authorize`, so the callback inventory holds thirteen drawn states. The other GitHub return states still have no drawing, and the choice is still open.
- **Checked:** 2026-11-06, on the branch `calummoore/desktop-browser-authentication` after it merged `origin/main` at `194fdb78`. The callback inventory holds fourteen drawn states: the desktop landing added `callback/desktop-expired`. The other GitHub return states still have no drawing, and the choice is still open.
- **Category:** Mockup.

- **Terms:**
  - **GitHub return:** The landing that a reader reaches when GitHub sends them back after sign-in or an installation.
- **Background:** PRs #69 and #77 drew three installation landings: `install-requested`, `install-conflict` and `install-denied`. The app draws more return states than the catalogue.
  - On the sign-in callback: "GitHub sign-in expired", "This GitHub account is connected to another Mokly account", "GitHub sign-in opens soon", "GitHub sign-in failed" and "Installation wasn’t completed".
  - On the install landing: "Completing installation", "Installation expired" and "GitHub installation opens soon".
  - The recovery table at `docs/protocol/cloud/auth-callbacks.md:181-191` is the current source of truth. Its destinations are `/sign-in`, `/settings/account` and `/install`.
  - `docs/protocol/cloud/product-mockups-account.md:202-203` and `:217` fix the callback folder at fourteen states, and say that no state name is invented where the contract has none.
- **Problem:** Reviewers cannot see eight states that the GitHub returns show.
- **Impact if no action:** A wrong recovery or copy in those states reaches users without a drawn review.
- **Root question:** Which GitHub return states does the catalogue draw?
- **Options:**
  - **A.** Keep the eleven drawn states. Effort: Small.
  - **B.** Draw each missing state beside its landing, in both viewports and both color schemes. Add both landings to the onboarding flow after their originating screens. Update the folder inventory in `product-mockups-account.md`. Effort: Large.
- **Left out:** Draw states with invented names. The protocol doc forbids names that the contract does not have.
- **Wider fix:** None. The parity suite does not compare these titles today.
- **Previous examples:** The three installation landings that PRs #69 and #77 drew.
- **Related:**
  - `plans/follow-ups/configuration-answer-for-github-and-billing.md`: the same states. Its option B lets the GitHub screens learn from the configuration answer that GitHub is off before a press, which changes when the "opens soon" states of the sign-in callback and the install landing show, so the drawings of B here follow its answer.
  - `plans/follow-ups/one-reason-branch-tests-lack-a-contrast.md`: a weak link, the same states. Its option B moves the tests of the "opens soon" branches at `github-callback-screen.tsx:99` and `github-install-screen.tsx:26` to a helper that also sends two contrast failures, and B here draws the same two states. No option conflicts.
- **Recommendation:** B. Each return state is a screen that readers see.
- **Action:** ask the user, because condition 3 holds: B adds new mockup pages, which are Large.

The source used retired `/app/...` paths. The recovery table above gives the current destinations.

Source: [Milestone F5](https://github.com/mokly-ai/mokly-cloud/blob/06320e4f484905567fa9e06bea1a87350b59abb3/plans/mokly-cloud-follow-ups.md?plain=1#L1052-L1093) of the deleted plan.
