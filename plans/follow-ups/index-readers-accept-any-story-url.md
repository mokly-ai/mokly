# Index readers accept any `story.url` value

- **Severity:** Medium. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-11-28, from the branch
  `calummoore/storybook-track-g-storybook-links-gkdf`, review round 1,
  finding 51. It is option D of the finding check. D is blocked, because it
  adds a rejection to the version 9 readers. It also holds the problem that
  the check found in `crates/mokly-model/src/public_records.rs`.
- **Location:**
  - `crates/mokly-model/src/public_records.rs:49`, the `url` of
    `CatalogueStory` at lines 43-50.
  - `crates/mokly-model/src/public_decode/records.rs:66`, where the component
    decoder reads `story`.
  - `crates/mokly-model/src/public_validation.rs:61`, `validate`, the
    content checks of the index readers, and `crates/mokly-model/src/read_contract.rs:7`,
    `ContractViolation`.
  - `crates/mokly-catalogue/src/storybook_links.rs`, `validate`, the check of
    the configured `url`.
  - `packages/ui/src/external-link/external-link.tsx`, `webAddress`, the check
    of the shell.
  - `crates/mokly-model/src/_tests_/public_reader_tests.rs`, the index reader
    tests, where option D adds its reader cases.
  - `crates/mkc-mokly-contract/src/index_document.rs:30-38`, `CurrentRecord`, the record shape of
    the Cloud parser, which does not read `story`.
- **Reason:** Options C and D add a rejection to the index readers, which
  read index 11 on the branch `calummoore/json-optimisation-plan-4bg8` and index 10 on `main`, and a new
  rejection needs the user's approval.

- **Source:** Review.
- **Category:** Security.
- **Terms:**
  - **Story URL:** The address in `story.url` of a component record. Mokly
    builds it from the root's `url`, then `?path=/story/` and the Storybook
    id.
  - **Web address:** An absolute `http:` or `https:` URL with a host and
    without user info.
  - **Core index readers:** `readers::index` and `readers::index_lenient` in
    `crates/mokly-model/src/readers.rs`. A receiver of uploads checks an
    index with the lenient one.
- **Background:**
  - The section "The Storybook URL" of `docs/protocol/mokly-storybook-links.md`
    accepts only `http:` and `https:` addresses for `url`. Another scheme,
    such as `javascript:`, is unsafe in a link.
  - `validate` in `crates/mokly-catalogue/src/storybook_links.rs` checks the
    configured `url`. It must be an absolute `http:` or `https:` URL with a
    host, and without user info, a query, or a fragment. So the build writes
    only web addresses into `story.url`. A story URL has a query,
    `?path=/story/…`.
  - An index can come from outside the build that checked it, for example
    as an upload to Mokly Cloud. `CatalogueStory.url` takes any string, and
    the core readers check no value of it.
  - The Cloud parser of `crates/mkc-mokly-contract/src/index_document.rs`
    does not read `story` at all.
  - React 19.2.3 blocks only `javascript:` in a link. So `mailto:` and custom
    schemes reach the browser, which can open another application.
  - On 2026-11-28 the branch made the shell check the address. `webAddress`
    in `@mokly/ui` accepts only a web address, and `ExternalLink` takes only
    its result. The Story rows of the viewer draw no Storybook row when the
    check fails.
  - Since #664, `e7631becf` of 2026-12-03, the section "The Story And
    Storybook Rows" of the links page, at
    `docs/protocol/mokly-storybook-links.md:118-119`, states the shell rule
    as an absolute `http:` or `https:` URL with a host and without user info,
    as `webAddress` checks.
  - The section "Catalogue Content" of `docs/protocol/mokly-upload-validation.md`
    makes a receiver apply the rules of the core readers, with no rule set
    of its own. So a reader rule reaches each receiver that runs the core
    readers.
  - `mokly-model` already depends on the `url` crate.
  - The always-on rules of the shared skills say: do not add a new build
    error, rejection, gate, lint, or stricter validation without asking the
    user.
  - The grade is Medium, not the High of a security problem. The shell check
    already stops such a link in every host of `@mokly/viewer`, and no other
    reader of the index opens it today.
- **Problem:** The core index readers accept any string as `story.url`, such
  as `mailto:` or a custom scheme, although the build writes only web
  addresses.
- **Impact if no action:** A receiver accepts and publishes such an index. A
  later reader of the index can then open a non-web address, and the
  publisher gets no error.
- **Root question:** How does a story link open only a web address, when
  the index comes from outside the build that checked it?
- **Options:** The letters follow the options of the finding check on the
  source branch. The branch applied B in the shell. A is under **Left out**.
  - **C.** Give `CatalogueStory.url` a checked address type in `mokly-model`.
    Its decoding runs the web-address check, so the producer and both
    readers cannot hold another value. A receiver gets the type through the
    core readers. Cost: a new public type, and each caller and test that
    builds a `CatalogueStory`. Effort: Medium.
  - **D.** Add one web-address check to `mokly-model`. Effort: Small.
    - Put the check beside the content checks of `public_validation.rs`, and
      give its failure a new `ContractViolation` variant.
    - The check accepts an absolute `http:` or `https:` URL with a host and
      without user info, as `webAddress` does.
    - The check of the configured `url` calls it, and keeps its own rule
      against a query and a fragment.
    - The decode of `story.url` in both core readers calls it, and rejects
      any other value.
    - State one rule for the shell and the readers in the links page, in the
      sections "The Story Field" and "The Story And Storybook Rows".
    - Add reader cases for `mailto:`, `javascript:`, a custom scheme, a
      relative path, and user info.
  - **E.** Change nothing more. The shell check stays the only check, and
    every host of `@mokly/viewer` draws no link for another scheme. Effort:
    Small.
- **Left out:**
  - A, a check in the Details container of the viewer only. B already
    covers every caller of the shared link.
  - A referrer policy. It controls the request metadata, not the scheme of
    the destination.
- **Wider fix:** C. Its type cannot hold another address, so it protects the
  producer, the readers, and each later reader. B, the fix in force,
  protects every caller of the shared link in the viewer.
- **Previous examples:**
  - `packages/desktop/src/navigation.ts:27` checks the scheme before the
    desktop shell opens an external address.
  - The shell check of the branch on 2026-11-28.
- **Related:**
  - `plans/follow-ups/index-readers-accept-misplaced-story.md`: the same
    decode of `story`, and the same kind of decision, a new rejection in the
    index readers. Answer the two items together.
  - `plans/follow-ups/receiver-read-model-validation.md`: work that this
    check needs to reach Mokly Cloud. Cloud runs no core reader yet, so C or
    D protects Cloud uploads only after that task.
  - `plans/follow-ups/storybook-row-rule-single-source.md`: the same row. Its
    option B moves the Storybook row into one package component. That
    component must keep the web-address check of B.
  - `plans/follow-ups/contract-violation-table-test.md`: the same reader
    contract. It asks for one rejected document for each `ContractViolation`,
    so the new variant of D adds a case there.
  - [storybook-url-schema-host-rule.md](./storybook-url-schema-host-rule.md):
    not a repeat. That item covers the configured `storybook.url` in the shipped
    schema.
  - [index-reader-quadratic-scans.md](./index-reader-quadratic-scans.md):
    the same function. Its option A rewrites the content checks of
    `crates/mokly-model/src/public_validation.rs` with lookups, beside which
    D here adds its check. The branch that lands second keeps the work of the
    first. Neither item waits for the other.
  - [storybook-link-id-url-check.md](./storybook-link-id-url-check.md): a
    weak link, the same file. Its option C changes
    `crates/mokly-catalogue/src/storybook_links.rs`, whose `validate` D here
    makes call the shared web-address check. Neither item waits for the other.
  - [index-types-allow-mixed-records.md](./index-types-allow-mixed-records.md):
    the same file. Its fix edits
    `crates/mokly-model/src/public_decode/records.rs:70-103`, and D here
    changes the decode of `story` at line 66 of that file. The branch that
    lands second adapts. Neither item waits for the other.
  - [config-keys-hash-written-values.md](./config-keys-hash-written-values.md):
    a weak link, the same file. Its **Location** names
    `crates/mokly-catalogue/src/storybook_links.rs:26` and `:40`, and D here
    changes `validate` in that file. Neither item waits for the other.
  - [detail-contract-error-helper-copies.md](./detail-contract-error-helper-copies.md):
    a weak link, the same file under its option B. That option replaces
    `public_validation::invalid`, which the new check of D here would call.
    Neither item waits for the other.
  - [index-reject-lists-name-moved-fields.md](./index-reject-lists-name-moved-fields.md):
    a weak link, the same code. Its option B rewrites the reads and the reject
    lists of the component decoder, which reads `story` at
    `crates/mokly-model/src/public_decode/records.rs:66`. D here checks
    `story.url` in the same readers. The branch that lands second adapts.
    Neither item waits for the other.
- **Recommendation:** D. The readers then apply the rule of the build, so a
  receiver rejects an index that the build never writes. C best protects the
  codebase, because its type cannot hold another address.
- **Action:** ask the user, because D adds a rejection to the index readers,
  which read index version 11 on the branch
  `calummoore/json-optimisation-plan-4bg8` and index version 10 on
  `origin/main`, and that needs the user's approval.
