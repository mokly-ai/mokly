# Privacy Policy omits E2B, Stripe, and cloud builds

- **Severity:** Medium. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-02, from the branch `calummoore/remote-cache-feature-jkjb`,
  while answering where Mokly Cloud stores data and what it costs. Round 2 of
  the review of that branch, finding 207 of the same day, corrected four
  citations that missed their targets.
- **Location:** `apps/site/src/content/legal/privacy.md:26-51`, `:110-138`,
  `:150-199`, and `:279-283`; `docs/protocol/cloud/site-legal.md:11`,
  `:36-42`, `:58-59`, and `:64-92`; `docs/protocol/cloud/cloud-builds.md:184-187`.
- **Reason:** The gap is in the legal pages of features that already ship, and
  its fix changes legal text that the user reviews.

- **Source:** Design.
- **Category:** Docs or spec.
- **Terms:**
  - **Cloud build:** a Mokly Cloud job that checks out a linked repository in
    a one-shot sandbox, installs its dependencies, and runs its own
    `mokly publish`.
  - **E2B:** the sandbox provider that runs each cloud build.
  - **Legal contract:** `docs/protocol/cloud/site-legal.md`, the requirements
    for the legal pages of the site.
- **Background:**
  - A cloud build checks out the head commit of a linked repository in a
    one-shot sandbox and runs the repository's own `mokly publish`
    (`docs/protocol/cloud/cloud-builds.md:3-7`). E2B runs that sandbox.
  - The sandbox receives the checkout, a GitHub installation token, and an
    upload token
    ([cloud build runner, "Request And Outcomes"](../../docs/protocol/cloud/cloud-build-runner.md#request-and-outcomes)).
    The runner removes both tokens from the build log
    ([cloud build sandbox, "Output"](../../docs/protocol/cloud/cloud-build-sandbox.md#output)).
  - Production cloud builds have run since 2026-11-27, as the production
    build proof of that date in
    [the build template runbook, "Environments"](../../docs/ops/build-template.md#environments)
    records.
  - `mkc-api prune` deletes each build, with its grants, log chunks, and
    check delivery records, once 30 days have passed since the build ended. It
    deletes at most 1,000 builds in each run
    (`docs/protocol/cloud/cloud-builds.md:184-187`). Mokly Cloud keeps at most
    1 MiB of log for each build (`docs/protocol/cloud/cloud-build-api.md:121`).
  - Production billing has run in Stripe live mode since 2026-10-30
    (`docs/ops/production.md:129-133`).
  - The architecture doc names six providers in the "Providers" row of its
    components table: GitHub, Stripe, Postmark, E2B, Cloudflare, and GCP
    ([cloud architecture, "Components"](../../docs/architecture/cloud.md#components)).
  - The Privacy Policy names Google Cloud, Cloudflare, GitHub, and Postmark as
    recipients of personal data (`apps/site/src/content/legal/privacy.md:130-138`).
    The legal contract names the same four (`docs/protocol/cloud/site-legal.md:38-42`).
  - No page under `apps/site/src/content/legal/` mentions E2B, Stripe,
    payment data, cloud builds, or build logs.
  - The legal contract requires statements about data transfers that separate
    the UK operator from US hosting and other provider processing
    (`docs/protocol/cloud/site-legal.md:58-59`). No file in the repository says
    where E2B processes data. On 2026-12-02 a sandbox of `mokly-build-v10`
    reported a Google Cloud address in The Dalles, Oregon, the site of
    `us-west1`, but the operator must confirm E2B's processing locations.
  - Each legal page declares an approved `effective` date
    (`docs/protocol/cloud/site-legal.md:11`). The Privacy Policy says that Mokly
    tells affected users about a material change
    (`apps/site/src/content/legal/privacy.md:279-283`).
  - The legal contract already says that each provider, region, retention,
    identity, control, or browser storage change updates the contract and the
    affected Markdown in the same change
    (`docs/protocol/cloud/site-legal.md:100-102`). The rule was in force before
    Stripe and E2B shipped, and both were missed.
- **Problem:** The Privacy Policy does not say that cloud builds send the
  contents of a repository to E2B, or that Stripe processes payment data. It
  gives no retention for build records and build logs.
- **Impact if no action:** The policy is wrong about who processes customer
  data. That is a legal risk for the operator, and customers cannot see where
  their source code and payment data go.
- **Root question:** How do the legal pages name every provider that
  processes customer data, what each one gets, and how long Mokly Cloud keeps
  build data?
- **Options:**
  - **A.** Add E2B and Stripe to the Privacy Policy and to the legal contract:
    the data that each one gets, where it processes the data, and that a
    build sandbox ends with its build. Say that build records and logs become
    eligible for deletion 30 days after a build ends. Set a new approved
    `effective` date, and tell users about the material change. Effort: Small.
  - **B.** As A, and add a page that lists each provider with its purpose and
    its location, and link it from the Privacy Policy. Effort: Medium.
  - **C.** Turn off production cloud builds and billing until the policy names
    their providers. Customers lose builds and paid plans in the meantime.
    Effort: Small.
  - **D.** As A, and add a review rule to `AGENTS.md`: a change that adds a
    provider, a kind of stored data, or a retention updates the legal pages
    in the same change. Reviews then check the rule that the legal contract
    states. Effort: Small.
- **Left out:** A test that each provider of the architecture doc appears in
  the policy, because it would test doc prose, and the `testing` skill says
  that doc prose never gets a test.
- **Wider fix:** D. Stripe and E2B both shipped while the rule of the legal
  contract was in force, so a rule that only the contract states does not
  stop the class. A review rule makes the post-push review check it.
- **Previous examples:**
  - Stripe billing, live since 2026-10-30, is not in the policy.
  - `plans/follow-ups/cleanup-grace-wording-conflates-orphan-age.md`: the
    policy states a cleanup wait that the code does not have.
  - `plans/follow-ups/closed-pr87-records-need-reconciliation.md`: a record
    that the public site ran analytics that the legal pages say it does not.
- **Related:**
  - `plans/follow-ups/render-cache-downloads-cost-egress.md`: its option C
    moves render cache packs to Cloudflare R2, which this policy would then
    name as a store of customer content.
  - `plans/follow-ups/cleanup-grace-wording-conflates-orphan-age.md`: it edits
    the retention section of the same policy. Both need a reviewed policy edit
    and a new `effective` date, so one change can carry both.
  - `plans/follow-ups/closed-pr87-records-need-reconciliation.md`: the same
    cause, a policy that does not match what runs.
- **Recommendation:** D. It corrects the policy now and adds the review rule
  that would have caught both misses. A alone corrects the policy with the
  smallest change.
- **Action:** ask the user, because the fix changes legal text and the legal
  contract, and D also adds a repository rule.
