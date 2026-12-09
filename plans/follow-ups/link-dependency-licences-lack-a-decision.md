# Link dependency licences lack a recorded decision

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-12-09, from review round 1 of `calummoore/agents-panel-m12-session-screens-nx6b`, item 2609.
- **Location:** `crates/mokly-link/Cargo.toml:36`, `crates/mokly-link/src/machine/dial.rs:93-98`, `crates/mokly-cli/Cargo.toml:96`, `crates/mokly-publish/Cargo.toml:28`, and the `webpki-root-certs` and `borrow-or-share` entries of `Cargo.lock`.
- **Reason:** The dependencies are in existing shipped builds. The catalogue build no longer pulls them through the session host.
- **Category:** Repository rule.

- **Terms:** A root certificate is a trust anchor used to verify a server certificate. A transitive dependency reaches a build through another crate.
- **Background:** `mokly-link` adds bundled roots to the platform verifier. The CLI and publish crates also use the root certificate crate. The link's model and schema dependencies reach `borrow-or-share` 0.2.4 through `fluent-uri` 0.4.1. The CLI and API still build the link crate.
- **Problem:** The lock pins `webpki-root-certs` 1.0.10 under CDLA-Permissive-2.0 and `borrow-or-share` 0.2.4 under MIT-0. No decision or repository policy records acceptance of these licences.
- **Impact if no action:** The builds continue to ship these dependencies without a recorded decision about acceptance and any notices.
- **Root question:** Under which licence terms can the CLI and cloud API ship their current link dependencies?
- **Options:**
  - **A.** Approve both licences for the existing builds. Record which artifacts contain each dependency and carry the notices that each licence requires. Effort: Small.
    - CDLA-Permissive-2.0 section 2.1 requires making the agreement text available to recipients of shared data. MIT-0 has no attribution condition.
  - **B.** Select a permitted replacement for each unapproved dependency. Compare platform trust support, the schema dependency graph and the shipped notices before changing the lock. Effort: Medium.
- **Left out:** Drop the bundled roots without a replacement. The link deliberately supplies extra roots alongside platform trust, so this can change certificate verification.
- **Wider fix:** None. The dependency review rule already calls for a licence decision on a licence outside its approved list.
- **Previous examples:** `docs/protocol/npm-release.md` records the notice choice for the bundled LGPL code.
- **Related:**
  - `plans/follow-ups/native-binary-notices-hand-kept.md` covers how the native npm packages carry dependency notices.
  - `plans/follow-ups/connect-screen-request-keeps-connection-fields.md` and `plans/follow-ups/connect-forwarder-drops-unframed-get-body.md` have options that restore the link dependency in the catalogue build.
- **Recommendation:** A. It keeps the existing trust and schema behavior and records the applicable notice terms.
- **Action:** decide after merge, because accepting either licence needs a decision and this change adds neither dependency.
