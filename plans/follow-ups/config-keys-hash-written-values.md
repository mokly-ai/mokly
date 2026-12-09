# Configuration keys hash written values, not effects

- **Severity:** Medium. **Likelihood:** Rare. **Effort:** Medium. **Confidence:** High. **Harder later:** Yes.
- **Kind:** Fix after merge.
- **Added:** 2026-11-28, from the branch
  `calummoore/storybook-track-g-storybook-links-gkdf`, review round 1,
  finding 2. It is the wider fix D of the finding check, which the branch
  split off its direct fix for the Storybook field. It also holds the problem
  that the check found outside the scope in
  `crates/mokly-graph/src/config_key.rs`.
- **Location:**
  - `crates/mokly-catalogue/src/config_types.rs:19` and `:49`, the authored
    `Config` and `RootConfig` shapes.
  - `crates/mokly-catalogue/src/storybook_links.rs:26` and `:40`,
    `render_key_settings` of `ResolvedRoot` and of `ResolvedConfig`, the key
    projection that the branch added.
  - Five key sites that read that projection: `config_key::resolved` at
    `crates/mokly-graph/src/config_key.rs:9`, `session_proof::policy` at
    `crates/mokly-graph/src/session_proof.rs:7`, `BaseKey::selected` at
    `crates/mokly-cli/src/serve_base_key.rs:28`, `comparison_fence` at
    `crates/mokly-cli/src/serve_changes_native.rs:134`, and
    `bundle_inputs::cache_key` at
    `crates/mokly-render/src/bundle_inputs.rs:107`.
  - A sixth key site that does not read it: `stylesheets::attempt` at
    `crates/mokly-render/src/stylesheets.rs:43`, which formats
    `config.input` at line 52.
  - `crates/mokly-graph/src/planning.rs:147`, where each document key takes
    the configuration key.
  - `crates/mokly-catalogue/src/config_warnings.rs:97`,
    `collect_vite_replaced_settings`, which reads the authored fields.
- **Reason:** The fix reaches every configuration field and all six key
  sites, beyond the Storybook link work of the branch that found it.

- **Source:** Review.
- **Category:** Product bug.
- **Terms:**
  - **Key site:** A function that hashes the configuration into a key. Mokly
    reuses earlier work while the key stays equal.
  - **Document key:** The hash of the inputs of one rendered document. The
    entry detail files show it as `documentKey`.
  - **Effective Storybook folder:** The Storybook folder that a root
    resolves. It is the folder of the root's `storybook` field, or
    `.storybook` when the root has no such field.
  - **Exhaustive destructuring:** A Rust pattern that names every field of a
    struct without `..`. A new field then fails to compile until the code
    handles it.
- **Background:**
  - Six key sites hash the configuration:
    - `config_key::resolved` makes the configuration key from a `json!`
      object. Each document key takes it at
      `crates/mokly-graph/src/planning.rs:147`. The stylesheet node keys of
      the graph and the Serve live generation take it at lines 134 and 257
      of `crates/mokly-graph/src/graph.rs`.
    - `session_proof::policy` makes the policy identity of the content
      proofs of a comparison.
    - `BaseKey::selected` makes the key of a kept base preparation in Serve.
    - `comparison_fence` makes the reuse fence of Serve Changes.
    - `bundle_inputs::cache_key` makes the bundle reuse key from the roots.
    - `stylesheets::attempt` makes the settings string that starts each
      stylesheet record key. The same string identifies the configuration of
      a PostCSS context. It holds the `Debug` text of the whole `config.input`.
  - Each site builds its own value from the configuration and serializes or
    formats it. So each field enters each key in the form that the author
    wrote.
  - The section "The Storybook URL" of
    `docs/protocol/mokly-storybook-links.md` says that `url` is not a render
    input. A change of `url` changes no document, view, or comparison.
  - The section "Render Graph And Cache" of `docs/protocol/mokly-runtime.md`
    says that a watched change renders only the outputs whose inputs
    changed.
  - A root gives `url` only in the object form of its `storybook` field,
    such as `{ "config": ".storybook", "url": "https://example.com/" }`.
    Before the branch fix, the key sites removed only `url`. So the folder
    string `".storybook"`, the object form, and a root without the field
    hashed differently. Adding `url` moved every document key.
  - On 2026-11-28 the branch fixed the Storybook field at the first five
    sites. They now read `render_key_settings`, which sets each root's
    `storybook` field to its effective Storybook folder, in the string form.
    The projection copies every other field as the author wrote it.
  - On the same date, `stylesheets::attempt` still formats the authored
    `config.input`, also `storybook.url`. So a `url` edit still moves the
    stylesheet record keys and the PostCSS context identity.
  - `vite` holds `true`, `false`, or `{}`. Both `true` and `{}` turn the Vite
    adapter on. Serde leaves the field out only when it is absent or
    `false`, so `true` and `{}` give different bytes.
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
  effect. So `vite: true` against `vite: {}`, or a new or moved `$schema`,
  moves every document key, although neither changes an output.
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
      configuration. It destructures `Config` and `RootConfig` exhaustively.
    - Each field enters by its resolved value. Examples are the effective
      Storybook folder, the Vite switch as one boolean, the resolved
      renderer and PostCSS paths, and the repository root as `.`.
    - `url` and `$schema` stay out, because they change no render and no
      comparison. Every other field stays in, also `review` and `watch`.
    - The five general key sites hash the identity, each with its own extra
      inputs. They drop their own copies of the field list.
    - The stylesheet site takes a narrower key, which
      `plans/follow-ups/stylesheet-key-unread-settings.md` designs. It must
      at least read the identity, not `config.input`.
    - Test that equal effects give equal identities. Cover no `storybook`
      field, the folder string, and the object with and without `url`.
      Cover `vite: true` against `vite: {}`, and a configuration with and
      without `$schema`.
    - Cost: it reaches all six key sites and every field.
  - **E.** Map the known equal forms before each key site hashes. Examples
    are `vite: {}` as `true` and no `$schema`. Cost: a new field or a new
    written form passes the map unchanged. Effort: Small.
- **Left out:**
  - A, which maps the two Storybook forms to one value when Mokly removes
    `url`. B covers it, and A fixes no other field.
  - C, a root field of its own for the address, such as `storybookUrl`. B
    already keeps the keys equal for the Storybook field. C also changes the
    decision in force that the object form of `storybook` gives `url`.
  - A configuration that Mokly maps at load, so that every consumer reads
    `vite: {}` as `true`. The replaced-setting warnings need each field as
    the author wrote it.
  - Keys without the configuration. The live generation hashes the
    configuration on purpose, so that it cannot miss an input.
  - Change nothing after B. `vite` and `$schema` then still move every key.
- **Wider fix:** D. One identity with a compile check covers every field and
  every key site. E is the same idea without the compile check.
- **Previous examples:**
  - The finding of this item: adding `url` moved every document key until
    the branch fix of 2026-11-28.
  - Commit `6c203b915` of 2026-11-21 kept unchanged render keys after Serve
    edits.
  - `plans/follow-ups/scripts-mode-remaining-copies.md` records a one-run
    flag that the configuration carries into every head document key.
- **Related:**
  - `plans/follow-ups/stylesheet-key-unread-settings.md`: the same cause at
    the sixth key site, a key that holds the whole authored configuration.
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
  - [index-readers-accept-any-story-url.md](./index-readers-accept-any-story-url.md): a weak link, the same file. Its option D changes `validate` in `crates/mokly-catalogue/src/storybook_links.rs`, the file whose lines 26 and 40 the **Location** here names. Neither item waits for the other.
  - [follow-up-text-errors-2026-12-08.md](./follow-up-text-errors-2026-12-08.md): it records text problems of this item that a later branch fixes. Neither item waits for the other.
- **Recommendation:** D. It removes the class for every field and every key
  site, and a new field fails to compile until someone classifies it.
- **Action:** fix after merge, apply D, because D reaches every
  configuration field and all six key sites, beyond the branch purpose.
