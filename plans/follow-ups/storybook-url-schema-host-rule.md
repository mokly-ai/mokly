# Editors accept Storybook URLs that Mokly rejects

- **Severity:** Low. **Likelihood:** Rare. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-12-01, from the branch `calummoore/mokly-storybook-integration`, Milestone 38 review round 1 of `plans/storybook-support.md`, finding 404, with the new problem of its check.
- **Location:** `packages/mokly/config.schema.json:338-342`, the `url` property and its pattern. `crates/mokly-catalogue/src/storybook_links.rs:82-99`, the `validate` function. `crates/mokly-catalogue/src/config_validation.rs:49`, the fallback message of a schema error. `crates/mokly-catalogue/src/_tests_/config_tests.rs:11` and `:45`, the tests `schema_and_core_accept_the_configuration_examples` and `schema_and_core_reject_every_invalid_structural_setting`. `crates/mokly-catalogue/src/_tests_/config_storybook_url_tests.rs:10`, the test `rejects_storybook_urls_with_the_authored_value_and_field`. `node_modules/vscode-json-languageservice/lib/umd/parser/jsonParser.js:640`. `docs/protocol/mokly-configuration.md:19-24`, section "Configuration Discovery", and `:148-149`, section "Validation". `docs/protocol/mokly-storybook-links.md:16-36`, section "The Storybook URL". The line numbers are those of the working tree of the branch `calummoore/mokly-config-parts-jx9q` on 2026-12-08.
- **Reason:** On 2026-11-30 the user chose to decide every open follow-up item after the Storybook branch `calummoore/mokly-storybook-integration` merges into `main`. The recommended option D adds stricter validation to the shipped schema, which the core also applies, and that choice is the user's.

- **Source:** Review.
- **Category:** Product bug.
- **Terms:**
  - **Configuration schema:** the JSON Schema that the package ships as
    `@mokly/mokly/config.schema.json`. Editors use it to check and complete
    `mokly.config.json`, and the core validates against it.
  - **Part:** one product of a catalogue, with its own roots and Storybook
    folder. A configuration without `parts` is one part, and its part fields
    sit at the top level. The user chose parts on 2026-12-03, option E, and
    moved the `storybook` field from each root to the part.
  - **`storybook.url`:** the optional address of a part's published
    Storybook, in the object form of the part's `storybook` field.
- **Background:**
  - The core validates the configuration against the configuration schema,
    and a `$schema` property gives editors inline validation, under
    `docs/protocol/mokly-configuration.md:19-24`. The tests
    `schema_and_core_accept_the_configuration_examples` and
    `schema_and_core_reject_every_invalid_structural_setting` check that the
    schema and the core agree.
  - Validation rejects a `storybook.url` that is not an absolute `http:` or
    `https:` URL without a query, a fragment, or user info, at lines 148-149.
    The `config-invalid` error names `storybook.url` in a configuration
    without `parts`, or `parts[{p}].storybook.url` in a configuration with
    `parts`, under `docs/protocol/mokly-storybook-links.md:33-35`.
  - After the schema passes, `storybook_links::validate` parses the value
    with `Url::parse` and checks the scheme, the host, and the absent parts,
    at `storybook_links.rs:82-99`. Its message is:
    `{setting}.url: expected an absolute HTTP or HTTPS URL without a query, fragment, or user info. Got {url:?}`,
    where `{setting}` is `storybook` or `parts[{p}].storybook`.
  - The schema check gives each other schema error the message of the
    schema library, at `config_validation.rs:49`.
  - The test `rejects_storybook_urls_with_the_authored_value_and_field`
    checks the code and the start of the message, `storybook.url: ` in the
    flat shape and `parts[1].storybook.url: ` in the parts shape, for a list
    of bad values, such as `https://example.com:bad` at line 17 and
    `ftp://example.com` at line 18. It also checks that the message holds
    the authored value, at lines 51-55. No test checks the readable
    sentence.
  - The VS Code JSON language service shows a schema's `patternErrorMessage`
    in place of the raw pattern, at `jsonParser.js:640` of version 4.1.8.
- **Problem:**
  - The host part of the schema pattern,
    `[^/?#@\s\\\u0000-\u001f\u007f]+`, accepts each text without `/`, `?`,
    `#`, `@`, whitespace, `\`, and control characters. So
    `https://example.com:bad` and `https://example.com:99999` pass the
    schema.
  - The VS Code JSON language service 4.1.8 gave zero diagnostics for both,
    and it flagged `ftp://example.com`. `format: "uri"` does not help. The
    CLI rejects both values with `config-invalid`.
  - The schema also passes `https://:80`, `https://[zz]/`,
    `https://exa<mple.com`, and `https://example.com:80:80`, which
    `Url::parse` rejects.
  - A value that fails the pattern, such as `ftp://example.com`, gets a
    `config-invalid` message that shows the raw regular expression. The
    editor shows the raw pattern too. The readable sentence of
    `storybook_links::validate` runs only for a value that passes the
    pattern. The older pattern fields on `origin/main` have the same raw
    message.
- **Screenshot:** In a JSON editor with the shipped schema, mark the
  `storybook.url` field set to `https://example.com:bad`. The field shows no
  validation error.
- **Impact if no action:** An author can save a malformed address and learn
  of the error only when a Mokly command stops. For some values, the error
  shows a regular expression in place of a reason.
- **Root question:** How do the editor and the CLI flag each `storybook.url`
  value that Mokly rejects, with a reason that the author can read?
- **Options:**
  - **A.** Check the port syntax and range in the shipped schema. Keep valid
    bracketed IPv6 addresses, and cover the reported cases. Cost: the other
    hosts of the problem, such as `https://[zz]/`, still pass. Effort: Small.
  - **B.** Give editors an integration that reports the diagnostics of
    Mokly's own configuration parser. This needs a distribution for each
    editor. Effort: Large.
  - **C.** Replace the host part of the pattern with a host and port rule:
    - The host is a bracketed IPv6 address of hex digits, colons, and dots,
      or a name that is not empty. The name holds no `:`, `<`, `>`, `^`,
      `|`, `[`, or `]`, and no `%` that two hex digits do not follow.
    - An optional port from 0 to 65535 follows. Leading zeros and an empty
      port stay valid.
    - Add the rejected cases to
      `schema_and_core_reject_every_invalid_structural_setting`. Add a
      non-ASCII host, `exa_mple.com`, `exa%41mple.com`, `:0080`, and an empty
      port to `schema_and_core_accept_the_configuration_examples`.
    - Risk: a pattern that is too strict is a new CLI rejection, because the
      core applies the same schema. The review checked a draft of this rule
      against the WHATWG `URL` parser on 50,000 random hosts, with no extra
      rejection. The draft is not recorded.
    - Limit: a pattern cannot match `Url::parse` exactly. It still passes
      `https://999.1.1.1`, `https://[1:2]/`, and `https://exa%3Cmple.com`.
    - Effort: Small.
  - **D.** Do C. Also give the `url` property a `patternErrorMessage` with
    the readable rule, so that the editor shows it. Give a pattern error of
    `storybook.url` the readable sentence of `storybook_links::validate` in
    the CLI, in place of the raw regular expression. Check that sentence for
    `ftp://example.com` in the test at `config_storybook_url_tests.rs:10`.
    Cost: the field gets a message that the generic schema errors do not
    have. Effort: Small.
  - **E.** Do D, and give every pattern field of the schema a readable
    message in the editor and the CLI. This also changes the messages of
    older fields on `origin/main`. Effort: Medium.
- **Left out:**
  - An example in the docs. It cannot flag the field.
  - Change nothing. It fails the goal.
  - Accept only ASCII hosts. It rejects valid international host names that
    the CLI accepts.
- **Wider fix:** B for the class of a schema that differs from the parser,
  because the CLI and the editor then use one parser. E for the class of the
  raw message.
- **Previous examples:**
  [alias-names-reject-npm-names.md](./alias-names-reject-npm-names.md): the
  pattern of the shipped schema differs from the parser of the value that it
  describes.
- **Related:**
  - [alias-names-reject-npm-names.md](./alias-names-reject-npm-names.md):
    the same class and the same schema check in `config_validation.rs`. E
    here also gives its pattern fields a readable message.
  - [index-readers-accept-any-story-url.md](./index-readers-accept-any-story-url.md):
    not a repeat. It covers the readers of the published `story.url`, not
    the configured `storybook.url`.
  - [storybook-link-id-url-check.md](./storybook-link-id-url-check.md): a
    weak link, the same file. Its option C also changes
    `crates/mokly-catalogue/src/storybook_links.rs`.
  - [part-fields-read-from-schema.md](./part-fields-read-from-schema.md):
    the same class. The schema and the Rust core keep separate copies of the
    list of part fields. Neither item waits for the other.
  - [config-keys-hash-written-values.md](./config-keys-hash-written-values.md):
    a weak link, the same file. Its **Location** names `render_key_settings`
    at `crates/mokly-catalogue/src/storybook_links.rs:57`, beside `validate`,
    which this item changes. Neither item waits for the other.
- **Recommendation:** D, which is option C with readable messages. C gives
  the editor a diagnostic for each value that the review reported, and it
  keeps the inputs that the CLI accepts. Without the message part, a value
  such as `ftp://example.com` still shows a raw regular expression. B best
  protects against later drift.
- **Action:** ask the user, because C and D add stricter validation to the
  shipped schema, which the core also applies, and the always-on rules give
  that choice to the user.
- **Done when:** The editor flags each reported value, the CLI and the editor
  give a readable reason for a pattern error of `storybook.url`, and tests
  show both. The status line of `docs/protocol/mokly-configuration.md` then
  no longer names this case.
