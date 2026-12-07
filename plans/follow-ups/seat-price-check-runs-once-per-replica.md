# Seat price checks can disagree across replicas

- **Severity:** High. **Likelihood:** Rare. **Effort:** Medium. **Confidence:** High. **Harder later:** Yes.
- **Kind:** Outside the scope.
- **Added:** 2026-12-05, from `calummoore/agents-panel-m19-usage-pools-and-overage-s8ao`, Milestone 19 review round 2.
- **Location:** `crates/mkc-api/src/billing_services.rs:52-57`, with the base composition at `crates/mkc-api/src/application_composition.rs`.
- **Reason:** This fix round shares only the overage verification state. Seat price verification still runs once in each API replica.

- **Terms:**
  - **Seat price check:** The startup read that verifies the Editor and Collaborator Stripe prices.
  - **Replica:** One independently running API process serving the same database.
- **Background:** Each API composition creates a `ProviderPriceVerifier` and reads both seat prices once. A failed read leaves those price identities unavailable for that replica. Other replicas can succeed and offer Checkout while the first replica refuses it.
- **Problem:** Two replicas can disagree about whether Checkout is available after one transient Stripe failure. Seat reconciliation can also run in only the replicas whose check passed.
- **Impact if no action:** A workspace can receive inconsistent Checkout availability during a rollout or provider outage.
- **Root question:** How do all API replicas apply one seat price verification result?
- **Options:**
  - **A.** Reuse the shared verification state and retry worker from the overage check for seat prices. This gives every replica one local retry result but still needs shared coordination for cross-replica agreement. Effort: Medium.
  - **B.** Change nothing. The existing per-replica check remains the base behavior and a later restart can change the result. Effort: Small.
- **Left out:** A readiness gate would add an availability dependency that this follow-up does not choose. A deployment-carried identity would require a separate rollout contract.
- **Wider fix:** A. One shared verifier abstraction can cover all provider catalogue checks.
- **Previous examples:** `crates/mkc-api/src/billing_services.rs:52-57` and `crates/mkc-api/src/application_composition.rs`.
- **Recommendation:** A. One shared verifier reduces independent provider decisions and gives later work one retry boundary.
- **Action:** ask the user, because this follow-up is outside the current review scope and changes the seat verification contract.
