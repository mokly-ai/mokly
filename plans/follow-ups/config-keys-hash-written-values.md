# Configuration keys hash written values, not effects

- **Severity:** Medium. **Likelihood:** Rare. **Effort:** Medium. **Confidence:** High. **Harder later:** Yes.
- **Kind:** Needs decision.
- **Added:** 2026-11-28, from the branch
  `calummoore/storybook-track-g-storybook-links-gkdf`, review round 1,
  finding 2. It is the wider fix D of the finding check, which the branch
  split off its direct fix for the Storybook field. It also holds the problem
  that the check found outside the scope in
  `crates/mokly-graph/src/config_key.rs`.
- **Location:**
  - `crates/mokly-catalogue/src/config_types.rs:23` and `:65`, the authored
    `Config` and `RootConfig` shapes, and
    `crates/mokly-catalogue/src/config_parts.rs:25`, the authored
    `PartConfig` shape.
  - `crates/mokly-catalogue/src/storybook_links.rs:57`,
    `render_key_settings` of `ResolvedConfig`, the key projection that the
    branch added.
  - Six key sites that read that projection: `config_key::resolved` at
    `crates/mokly-graph/src/config_key.rs:10`, `session_proof::policy` at
    `crates/mokly-graph/src/session_proof.rs:7`, `BaseKey::selected` at
    `crates/mokly-cli/src/serve_base_key.rs:28`, `comparison_fence` at
    `crates/mokly-cli/src/serve_changes_native.rs:134`,
    `bundle_inputs::cache_key` at
    `crates/mokly-render/src/bundle_inputs.rs:107`, and
    `stylesheets::attempt` at `crates/mokly-render/src/stylesheets.rs:46`,
    which formats the projection at lines 64-66, with
    `render_key_settings()` at line 66.
  - `crates/mokly-graph/src/planning.rs:154`, where each document key takes
    the configuration key.
  - `crates/mokly-catalogue/src/config_warnings.rs:104`,
    `collect_vite_replaced_settings`, which reads the authored fields.
  - `crates/mokly-catalogue/src/config_types.rs:44-46`, the `compiler`
    field, and `crates/mokly-catalogue/src/config_compiler.rs:65`,
    `selects_mokly`, which leaves out a field that selects Mokly's own
    compiler when serde serializes it. `CompilerOptions`, the object form of
    the field, is at `config_compiler.rs:44`.
  - The line numbers of this item are those of commit `d18f307dc`, the
    squash merge of #789 into `main` on 2026-12-08, except the pointers into
    `bundle_inputs.rs`, `stylesheets.rs` and `planning.rs`, which hold on
    2026-12-09.
- **Reason:** The fix reaches every configuration field and all six key sites, and the open answer of `plans/follow-ups/rust-full-field-pattern-rule.md` decides whether D needs the user's approval.

- **Source:** Review.
- **Category:** Product bug.
- **Terms:**
  - **Key site:** A function that hashes the configuration into a key. Mokly
    reuses earlier work while the key stays equal.
  - **Document key:** The hash of the inputs of one rendered document, which
    each entry detail file carries as `documentKey` for each view.
  - **Part:** One product of a catalogue, with its own base folder, roots,
    renderer, PostCSS module, stylesheet rules, and Storybook folder. A flat
    configuration is one part. A configuration with several products lists
    them under `parts`. The user chose parts on 2026-12-03, option E, "parts
    as the unit of setup".
  - **Effective Storybook folder:** The Storybook folder that a part
    resolves. It is the folder of the part's `storybook` field, or
    `.storybook` in the part's base folder when the part has no such field.
    The user chose that default on 2026-12-04, answer A of the decision on
    the default Storybook folder of a part.
  - **Exhaustive destructuring:** A Rust pattern that names every field of a
    struct without `..`. A new field then fails to compile until the code
    handles it.
- **Background:**
  - The catalogue index reader rejects the field `documentKey`.
  - Six key sites hash the configuration:
    - `config_key::resolved` makes the configuration key from a `json!`
      object. Each document key takes it at
      `crates/mokly-graph/src/planning.rs:154`. The stylesheet node keys of
      the graph and the Serve live generation take it at lines 135 and 260
      of `crates/mokly-graph/src/graph.rs`.
    - `session_proof::policy` makes the policy identity of the content
      proofs of a comparison.
    - `BaseKey::selected` makes the key of a kept base preparation in Serve.
    - `comparison_fence` makes the reuse fence of Serve Changes.
    - `bundle_inputs::cache_key` makes the bundle reuse key from the roots.
    - `stylesheets::attempt` makes the settings string that starts each
      stylesheet record key. The same string identifies the configuration of
      a PostCSS context. It holds the `Debug` text of the projection below.
  - Four sites serialize the whole projection below, and `stylesheets::attempt` formats it. So each field enters those five keys in the form that the author wrote. `bundle_inputs::cache_key` hashes only the roots and the part folders of the projection, with the bundle params and the dependency roots, at `crates/mokly-render/src/bundle_inputs.rs:120-127`. Its params carry the compiler choice only as `vite: bool`, at `crates/mokly-sidecar/src/bundle_params.rs:19`.
  - The section "The Storybook URL" of
    `docs/protocol/mokly-storybook-links.md` says that `url` is not a render
    input. A change of `url` changes no document, view, or comparison.
  - The section "Render Graph And Cache" of `docs/protocol/mokly-runtime.md`
    says that a watched change renders only the outputs whose inputs
    changed.
  - A part gives `url` only in the object form of its `storybook` field,
    such as `{ "config": ".storybook", "url": "https://example.com/" }`. On
    2026-11-28 the field sat on each root. On 2026-12-03 the user moved it to
    the part, with option E, so a root has no `storybook` field.
    Before the branch fix, the key sites removed only `url`. So the folder
    string `".storybook"`, the object form, and a root without the field
    hashed differently. Adding `url` moved every document key.
  - On 2026-11-28 the branch fixed the Storybook field at the first five
    sites. All six sites now read `render_key_settings`. It sets the
    `storybook` field of the flat shape, and of each part of the parts shape,
    to the part's effective Storybook folder, in the string form. The
    projection copies every other field as the author wrote it. So a `url`
    edit no longer moves any key.
  - `compiler` names the compiler of the catalogue: `"mokly"`, Mokly's own
    compiler, or `"vite"`, the Vite adapter. It also takes an object with
    `name` and the options of that compiler, such as
    `{ "name": "vite", "config": "mokly.vite.config.ts" }`. Without the
    field, Mokly uses `"mokly"`. The user chose this field on 2026-12-06,
    answer B of the decision on a generic field for the compiler. It replaced
    the `vite` field with no alias. Serde leaves the field out when it
    selects `"mokly"`, so no field, `"mokly"`, and `{ "name": "mokly" }` give
    the same JSON bytes at the four sites that serialize the whole projection.
    `stylesheets::attempt` formats the projection with `{:?}` instead, at
    `stylesheets.rs:64-66`, and `Debug` ignores `skip_serializing_if`. So
    those three forms give three different settings strings there. `"vite"`
    and `{ "name": "vite" }` both turn the Vite adapter on with no optional
    file, but they give different bytes at those four sites and at the stylesheet site. `bundle_inputs::cache_key` reads neither `compiler` nor `$schema`, so the two Vite forms and `$schema` move five keys, not six.
  - `$schema` is an editor schema reference. Mokly never fetches or runs it.
    Serde writes it as `null` when it is absent, so each change of `$schema`
    gives different bytes. `examples/basic/mokly.config.json` sets it to a
    path under `node_modules`.
  - The Serve live generation hashes the configuration on purpose, under the
    section "Catalogue Index" of `docs/protocol/mokly-shell-delivery.md`,
    because a narrower hash could miss an input. So an identity must keep
    each field that can change an output.
  - `collect_vite_replaced_settings` warns for each replaced Vite setting as
    the author wrote it, also an empty one. So the authored configuration
    must stay available to the warnings.
- **Problem:** The key sites hash the written form of each field, not its
  effect. So `"compiler": "vite"` against `"compiler": { "name": "vite" }`,
  or a new or moved `$schema`, moves every document key, although neither
  changes an output. At the stylesheet site, no `compiler` field against
  `"compiler": "mokly"` or `{ "name": "mokly" }` also moves every stylesheet
  record key and the PostCSS context identity.
- **Impact if no action:** Such an edit renders every document again,
  reloads every frame in Serve, and changes every published `documentKey`.
  Each new field or key site can bring the defect back.
- **Root question:** How does each key move only when a configuration change
  can change what Mokly renders or compares?
- **Options:** The letters follow the options of the finding check on the
  source branch. The branch applied B, the `render_key_settings` projection
  of the effective Storybook folder, at five sites. A and C are under **Left
  out**.
  - **D.** Build one configuration identity for every key site. Effort:
    Medium.
    - One function of `mokly-catalogue` builds it from the resolved
      configuration. It destructures `Config`, `PartConfig`, `RootConfig`,
      and `CompilerOptions` exhaustively.
    - Each field enters by its resolved value. Examples are the effective
      Storybook folder of each part, the selected compiler as one name with
      its resolved options, the resolved renderer and PostCSS paths of each
      part, and the repository root as `.`.
    - `url` and `$schema` stay out, because they change no render and no
      comparison. Every other field stays in, also `review` and `watch`.
    - The five general key sites hash the identity, each with its own extra
      inputs. They drop their own copies of the field list.
    - The stylesheet site takes a narrower key, which
      `plans/follow-ups/stylesheet-key-unread-settings.md` designs. It must
      at least read the identity, not the authored projection.
    - Test that equal effects give equal identities. Cover no `storybook`
      field, the folder string, and the object with and without `url`.
      Cover `"compiler": "vite"` against `"compiler": { "name": "vite" }`,
      no `compiler` field against `"mokly"` and `{ "name": "mokly" }` at
      the stylesheet site,
      and a configuration with and without `$schema`.
    - Cost: it reaches all six key sites and every field.
  - **E.** Map the known equal forms before each key site hashes. Examples
    are `{ "name": "vite" }` as `"vite"` and no `$schema`. Cost: a new field
    or a new written form passes the map unchanged. Effort: Small.
  - **F.** Build the one identity of D with no exhaustive destructuring, so that no
    open answer blocks it. The review of pull request #798 added this option
    on 2026-12-09. Effort: Medium, because F still reaches all six key sites
    and every field, as D does, and leaves out only the destructuring.
    - The identity starts from the serde value of the configuration, as
      `render_key_settings` and `config_key::resolved` do today.
    - It maps the known equal forms, as E does at each site, and it removes
      `url` and `$schema` by name.
    - A field that the identity does not map enters every key in its written
      form. So no input drops out, and F adds no compile check, no build
      error and no test for the class.
    - The exhaustive destructuring of D becomes a later step, under the answer of
      `plans/follow-ups/rust-full-field-pattern-rule.md`.
    - Cost: equal written forms of a later field still move every key, so F
      loses the compile check that the **Recommendation** names.
- **Left out:**
  - A, which maps the two Storybook forms to one value when Mokly removes
    `url`. B covers it, and A fixes no other field.
  - C, a field of its own for the address, such as `storybookUrl`. B
    already keeps the keys equal for the Storybook field. C also changes the
    decision in force that the object form of `storybook` gives `url`.
  - A configuration that Mokly maps at load, so that every consumer reads
    `{ "name": "vite" }` as `"vite"`. The replaced-setting warnings need each
    field as the author wrote it.
  - Keys without the configuration. The live generation hashes the
    configuration on purpose, so that it cannot miss an input.
  - Change nothing after B. `compiler` and `$schema` then still move every
    key.
- **Wider fix:** D. One identity with a compile check covers every field and
  every key site. E is the same idea without the compile check, and F is the
  one identity without the compile check.
- **Previous examples:**
  - The finding of this item: adding `url` moved every document key until
    the branch fix of 2026-11-28.
  - Commit `6c203b915` of 2026-11-21 kept unchanged render keys after Serve
    edits.
  - `plans/follow-ups/scripts-mode-remaining-copies.md` records a one-run
    flag that the configuration carries into every head document key.
- **Related:**
  - `plans/follow-ups/stylesheet-key-unread-settings.md`: the same cause at
    the sixth key site, a key that holds the whole authored projection.
    Its option B builds a typed stylesheet key from the values that the
    compiler reads. Give the two changes one design.
  - `plans/follow-ups/render-key-input-roles.md`: the same class of defect,
    an input that moves every key. That item gives a module input only the
    keys of its users. This item scopes the configuration part of every
    key. The two changes touch different code and do not conflict.
  - `plans/follow-ups/vite-replaced-settings-act-as-inputs.md`: the same key
    code and a shared wider fix. Its option F builds the active settings of
    each compiler from one exhaustive destructuring of `moduleResolution`.
    Give the two changes one design, so that the identity of D holds those
    active settings.
  - `plans/follow-ups/scripts-mode-remaining-copies.md`: the same key code.
    Its option A stops a run from writing its scripts flag into the
    configuration. D keeps `review.baseInstallScripts` in the identity,
    because it can change the base install.
  - [part-view-borrows-config.md](./part-view-borrows-config.md): the same
    code, `collect_vite_replaced_settings` and `PartConfig`. Its borrowed part
    view leaves the two key readers that split the shapes by hand,
    `config_key::resolved` and `bundle_inputs::cache_key`, to the identity of
    D. Neither item waits for the other.
  - [compiler-name-private-variants.md](./compiler-name-private-variants.md):
    the same file, `config_compiler.rs`. Its option C makes the variants of
    `CompilerName` private to `mokly-catalogue` and turns `selects_mokly`
    into a `match`. Neither item waits for the other.
  - [base-folder-outside-repository.md](./base-folder-outside-repository.md):
    the same code. Its options C and D make the Storybook folder of a part
    optional, so the identity of D must then hold a part without a folder.
    Neither item waits for the other.
  - [part-fields-read-from-schema.md](./part-fields-read-from-schema.md): a
    weak link, the same `PartConfig` type. A new part field also reaches the
    identity of D. Neither item waits for the other.
  - [index-readers-accept-any-story-url.md](./index-readers-accept-any-story-url.md): a weak link, the same file. Its option D changes `validate` in `crates/mokly-catalogue/src/storybook_links.rs`, the file whose line 57 the **Location** here names, and which has `validate` at line 82. Neither item waits for the other.
  - [storybook-url-schema-host-rule.md](./storybook-url-schema-host-rule.md) and [storybook-link-id-url-check.md](./storybook-link-id-url-check.md): weak links, the same file `crates/mokly-catalogue/src/storybook_links.rs`. The first changes `validate` at lines 82-99, and option C of the second checks the link where that file builds it, in `attach` from line 100 and `url` at line 129. Neither item waits for the other.
  - [plan-record-key-omits-vite.md](./plan-record-key-omits-vite.md): the same field and the same pattern. It names the `vite` field at `crates/mokly-sidecar/src/bundle_params.rs:19`, which the **Background** here names. Its option D builds the plan record key with an exhaustive destructuring of `Bundle`, the pattern of D here. Neither item waits for the other.
  - [graph-preparation-compiles-roots-twice.md](./graph-preparation-compiles-roots-twice.md): a weak link, the same function. It cites `stylesheets::attempt` at `crates/mokly-render/src/stylesheets.rs:50-63`, and its stylesheet record key holds the settings of the attempt, the string that D here gives a new key. Neither item waits for the other.
  - [follow-up-text-errors-2026-12-08.md](./follow-up-text-errors-2026-12-08.md): it records that four items, which name this item, lack a link back from it: `mixed-postcss-parts-compile-serially.md`, `postcss-records-keyed-by-text-prefix.md`, `vite-config-request-kind.md` and `release-changes-contract-fixture-bytes.md`. This item now links all four. Neither item waits for the other.
  - [follow-up-reason-action-sentence-rule.md](./follow-up-reason-action-sentence-rule.md): a weak link, the same class. On 2026-12-09 the term "Document key", which the branch `calummoore/smaller-json-final-review-fixes-3eob` wrote here, passed the limits of the template, and the same branch cut it by moves only on that day. Option B there puts each limit in the prompt of the item check. Neither item waits for the other.
  - [rust-full-field-pattern-rule.md](./rust-full-field-pattern-rule.md): the same class. Its option B adds a rule to the shared `rust` skill: a function that compares, copies, hashes or charges every field names each field in a pattern with no `..`. D here applies that pattern to the configuration types. Work that waits for the answer: under its option A, D here needs the user's approval as a new build error. Under its options B, C and D, D here needs no approval of its own. F here adds no pattern, so F does not wait.
  - [upgrade-steps-name-no-removed-fields.md](./upgrade-steps-name-no-removed-fields.md):
    the same text. Its line 52 records that the term "Document key" here put
    `documentKey` in the index, which the index reader now rejects. That term
    now says that each detail file carries the key. Neither item waits for
    the other.
  - [release-changes-contract-fixture-bytes.md](./release-changes-contract-fixture-bytes.md):
    the same function and the same symptom. The release version enters
    `config_key::resolved` in `crates/mokly-graph/src/config_key.rs`, so each
    release moves every document key, as each written form here does. The
    version is a separate argument of that function, beside the
    configuration part that D here changes. Neither item waits for the other.
  - A weak link, the same function `stylesheets::attempt`, which D here
    gives a key from the identity:
    [postcss-records-keyed-by-text-prefix.md](./postcss-records-keyed-by-text-prefix.md),
    [mixed-postcss-parts-compile-serially.md](./mixed-postcss-parts-compile-serially.md)
    and [vite-config-request-kind.md](./vite-config-request-kind.md). The
    branch that lands second updates the line numbers. Neither item waits for
    the other.
  - [entry-changes-move-every-javascript-key.md](./entry-changes-move-every-javascript-key.md): a weak link, the same class and the same code. Its routing key enters each document key at `crates/mokly-graph/src/planning.rs:155`, beside the configuration key at `:154` that D here changes. An entry change moves every JavaScript key there, as each written form moves every key here. Neither item waits for the other.
- **Recommendation:** D. It removes the class for every field and every key
  site, and a new field fails to compile until someone classifies it.
- **Action:** decide after merge, because the answer of
  `plans/follow-ups/rust-full-field-pattern-rule.md` decides whether D needs
  the user's approval as a new build error, and no option is clearly best
  before that answer.
