# Recorded props collapse distinct input types

- **Severity:** High. **Likelihood:** Rare. **Effort:** Medium. **Confidence:** High. **Harder later:** Yes.
- **Kind:** Needs decision.
- **Added:** 2026-12-01, from the branch `calummoore/mokly-storybook-integration`, Milestone 38 review round 1 of `plans/storybook-support.md`, finding 253, with the new problem of its check. Review round 2 of the same milestone corrected option E and added option H, from finding 554 and its check.
- **Location:** `packages/mokly/src/sidecar/story-prop-values.ts:15-27`, the `scalar` function, `:29-35`, the `dateText` function, `:37-45`, the `enumerableFields` function, and `:97-154`, the `propDigest` function. `packages/mokly/src/sidecar/story-use-props.ts:64-71`, the `mokly:props` digest of `copyProps`, `:94-122`, the `copyValue` function, `:124-134`, the `copyElement` function, `:136-160`, the `copyContainer` function, and `:179-188`, the `copyObject` function, which drops each field whose value is `undefined` at line 182. `crates/mokly-model/src/material.rs:23`, the `props_key` function, `crates/mokly-model/src/detail_records.rs:152`, where the detail readers compute it, and `crates/mokly-model/src/usage_context.rs:59`, where the in-memory usage check compares it. `crates/mokly-compare/src/instance_impact.rs:30-47` and `crates/mokly-compare/src/projection_inputs.rs:77-82`, where Changes reads the props key. `docs/protocol/mokly-story-component-recorded-props.md`, section "Value Forms". `tests/story_use_props.test.ts:56`.
- **Reason:** The recommended option E changes the value forms of `docs/protocol/mokly-story-component-recorded-props.md`, and no recorded user decision covers that change.

- **Source:** Review.
- **Category:** Product bug.
- **Terms:**
  - **Story component use:** a JSX element whose type is the `component` of
    a stories file's meta. Mokly records it as an instance of that stories
    entry.
  - **Recorded props:** the props of a use in the data form of the record,
    under the section "Value Forms" of the recorded props page.
  - **Props key:** a digest of the recorded props of a use. The sidecar
    computes it. The detail readers of the Rust core compute it again from
    the record with `material::decode_keyed`, through `keyed_usage_props`,
    and the in-memory usage check computes it with `props_key`. Both give the
    same digest.
  - **Implementation proof:** a pair of uses with equal inputs and different
    output. Changes then lists the receiving component as changed.
  - **Changes:** Mokly's comparison of the working catalogue with a base
    commit. It shows each screen and entry whose inputs or output differ.
- **Background:**
  - Changes pairs a use of the base with the use of the same key on the
    branch. The pair is an implementation proof when its path, its props
    key, its slots with their owners, and its supplied content are equal,
    and its output differs, at `instance_impact.rs:30-47`.
  - When the props key differs, the screen gets an input change, at
    `projection_inputs.rs:77-82`. The key comparison is at line 78.
  - The section "Value Forms" gives the forms in words. `NaN`, the
    infinities, and a bigint record as a tagged text. A valid `Date` records
    as its ISO text. A function inside an object records as one fixed text.
    An element records as its canonical form, with its type name, its key,
    and its props.
  - The code gives the texts, at `story-prop-values.ts:17-25` and `:153`:
    `mokly:accessor`, `mokly:function`, `mokly:number:NaN`,
    `mokly:bigint:5`, `mokly:string:` with a JSON text, and `mokly:digest:`
    with a digest.
  - A string that is well formed records unchanged. A string that is not
    well formed records as a `mokly:string:` text, at lines 22-25.
  - The props of an element with a key that is not data, or with too many
    keys, record as `{ "mokly:props": ... }` with a digest, in `copyProps` at
    `story-use-props.ts:64-71`. An object with a reserved key, such as
    `constructor`, records as a digest text, at line 145.
  - `enumerableFields`, at `story-prop-values.ts:37-45`, reads only the own
    enumerable fields of an object. `copyObject` drops each field whose value
    is `undefined`, at `story-use-props.ts:182`. `copyContainer` records an
    object with a null prototype as it records an object with
    `Object.prototype`, at line 143.
  - On 2026-11-26 the user chose that every prop value records without a
    failure. On 2026-11-19 the user chose that function props stay out of
    the record.
  - On 2026-11-30 the user chose to decide every open follow-up item after
    the Storybook branch `calummoore/mokly-storybook-integration` merged into
    `main`. That branch merged on 2026-12-03 as `e7631becf` (#664), so that
    wait is over.
- **Problem:**
  - Two inputs that a component can tell apart give one record and one
    props key. A probe of 2026-12-01 gave equal records for each of these
    pairs:
    - a `Date` and its ISO string
    - `NaN` and the string `"mokly:number:NaN"`
    - `5n` and the string `"mokly:bigint:5"`
    - a nested function and the string `"mokly:function"`
    - a getter and the string `"mokly:accessor"`
    - a `Map` and its digest text
    - a supplied element and a plain object with the same `type`, `key`, and
      `props`
  - A plain object with a field that the record drops also records as the
    element. A probe gave the record `{"type":"span","key":null,"props":{}}`
    for `<span />` and for each of these objects:
    - `{ type: "span", key: null, props: {}, extra: undefined }`
    - the same three fields and a non-enumerable field `extra`
    - the same three fields on an object with a null prototype
  - A component that branches on the type of an input then renders other
    output for the same props key. The test
    `story use props record date and tagged non-JSON scalars`, at
    `tests/story_use_props.test.ts:56`, checks each text form alone. So no
    test compares two such inputs.
- **Screenshot:** None, because the problem needs its own reproduction
  project with a base commit in a running Serve. A picture would show
  Changes for a screen that supplies a date on one side and its ISO string
  on the other, with a box around the place where the input change of the
  screen is missing.
- **Impact if no action:** Changes can omit the input edit of a screen. A
  changed output with an equal props key can also count as a change of the
  receiving component.
- **Root question:** How does a caller's edit between two inputs that its
  component can tell apart stay in Changes, while function props stay out?
- **Options:**
  - **A.** Reserve the prefix `mokly:` for the texts that Mokly generates,
    and escape each authored string that starts with it, also a key such as
    `mokly:props`. Give a `Date` its own prefix. For example, record such a
    string as `mokly:string:` and its JSON text, the form that a string that
    is not well formed already gets, and record a valid `Date` as
    `mokly:date:` and its ISO text. The user decides the exact texts with the
    option. This changes how such strings and dates appear in records.
    Effort: Medium.
  - **B.** Compare the rendered output of a use whose recorded values are
    ambiguous. This keeps the wire shape, but it can give an edit of the
    component alone to its consumers. Effort: Medium.
  - **C.** Give each recorded value an explicit kind, and put the kinds in the
    digest. Keep ordinary strings unchanged. Update the shared format, the
    readers, and the generated types. Effort: Large.
  - **D.** Record a valid `Date`, `NaN`, the infinities, a bigint, a nested
    function, and an accessor as the digest text of their typed form. An
    input change then shows a digest where it now shows a date. The element
    collision stays. Effort: Small.
  - **E.** Do A. Also record a plain object as a digest text when its record
    would have exactly the keys `type`, `key`, and `props`, as the recorder
    already does for an object with a reserved key:
    - Check the fields that the record keeps, after `copyObject` drops the
      `undefined` fields and `enumerableFields` drops the non-enumerable
      fields. Give an object with a null prototype the same check.
    - Build each test object from the recorded form of an element. Add the
      object with an extra `undefined` field, the object with a
      non-enumerable extra field, and the object with a null prototype to
      the cases.
    - This closes the element collision and keeps the element form.
    - Cost: such an object and each escaped string are less readable in the
      record.
    - Effort: Medium.
  - **F.** Add one digest of the typed form of all data props to the record
    of each use, under a reserved prop name. Keep every current value form.
    The props key of each use changes once. Effort: Medium.
  - **G.** Add this case to
    [story-use-implementation-proof.md](./story-use-implementation-proof.md),
    and apply its option C. That option compares the region of a use whose
    component code is the same on both sides as the consumer's own output.
    G waits for that decision. Effort: Medium.
  - **H.** Do A, without the check of plain objects of E. Give the element
    form a reserved key that starts with `mokly:`, such as `"mokly:element"`.
    The escape of A then stops any plain object from recording to the
    element form, whatever fields the record drops. Cost: the element form
    of the section "Value Forms" changes, and the props key of each use with
    a supplied element changes once. Join H with option E of
    [story-element-type-identity.md](./story-element-type-identity.md),
    which also changes the element form. Effort: Medium.
- **Left out:**
  - Change only the hash of the sidecar. The Rust reader then cannot check
    the props key from the record.
  - A typed digest in a new field outside the recorded props. F is better on
    every point.
  - State the limit in the docs. It fails the goal, because Changes still
    omits the edit.
  - Compare each story use as part of the consumer's own output. It fails the
    goal, because an edit of the component's own render then shows on each
    screen that uses it.
  - A warning on a change of kind. The comparison cannot see a lost kind,
    and `--strict` would fail.
  - A check of the authored keys in E. `Object.keys`,
    `Object.getOwnPropertyNames`, and `Reflect.ownKeys` all count the extra
    `undefined` field, which the record drops. The last two also count a
    non-enumerable field. So such a check misses these collisions.
  - Record the `undefined` fields and the non-enumerable fields. E is better
    on every point.
  - A readable wrapper with a reserved key in place of the digest text of E.
    It is a detail of the form of E.
- **Wider fix:** C. The record then tells ordinary text from other values at
  every level.
- **Previous examples:**
  [story-element-type-identity.md](./story-element-type-identity.md):
  supplied component types collapse to one recorded name and hide a caller
  edit.
- **Related:**
  - [story-use-implementation-proof.md](./story-use-implementation-proof.md):
    work that waits for this item. Its option C also
    shows such a swap on the screen when the component code is the same on
    both sides, which is G here. Its option A alone stops the false
    component change, so the swap then drops out of Changes. Apply the fix
    of this item before that option A, or with it.
  - [story-element-type-identity.md](./story-element-type-identity.md): the
    same cause, two caller inputs that give one record. Its option E, and C
    or H here, change the recorded form of a supplied element. Make them one
    change.
  - [recorded-props-accessor-objects.md](./recorded-props-accessor-objects.md):
    the same code, `copyContainer` and `enumerableFields`. That item decides
    how an object with an accessor or a non-enumerable field records. If it
    records such an object as a digest text, the object with a
    non-enumerable extra field no longer records as an element. E must still
    cover the other two objects.
  - [usage-record-format-versions.md](./usage-record-format-versions.md):
    records the earlier format raise. C adds kinds to the published value.
    It follows the format rules of its own release window.
  - [story-content-container-copies.md](./story-content-container-copies.md):
    a weak link. It cites the same `copyContainer` function, for the record
    of an array subclass.
  - [usage-check-reencodes-props.md](./usage-check-reencodes-props.md): the
    same line. Its option A replaces the `props_key` call at
    `crates/mokly-model/src/usage_context.rs:59`, which the Location here
    names. The digest stays the same, so the fixes do not conflict.
  - [input-changes-from-view-comparison.md](./input-changes-from-view-comparison.md):
    the same code. The props key comparison at
    `crates/mokly-compare/src/projection_inputs.rs:78` decides each input
    change. Its option B moves that comparison into the view comparison, and
    the fix here changes which props keys differ. Neither item waits for the
    other.
  - [two-decoders-for-tagged-props.md](./two-decoders-for-tagged-props.md):
    the same tag rules. Option C here adds kinds to the tagged values, which
    changes the rules that both decoders of that item implement. The branch
    that lands second applies the new kinds in the decoder that remains.
    Neither item waits for the other.
  - [rust-test-only-items.md](./rust-test-only-items.md): a weak link, the same file at other lines. Its option A moves the test-only items out of a file that this item names, so the branch that lands second updates its line numbers. Neither item waits for the other.
- **Recommendation:** E, changed from the review's C by its check, with the
  check of the record that the second review added. E checks the record that
  Changes compares, so it closes every collision that the probes found, also
  for an object with a field that the record drops. It changes no wire
  shape, reader, generated type, cloud contract, or format number. C best
  protects the codebase. Prefer H to E if the user takes option E of
  `story-element-type-identity.md`, so that the element form changes once.
- **Action:** decide after merge, because E changes the value forms of
  `docs/protocol/mokly-story-component-recorded-props.md`, and no recorded user
  decision covers that change.
- **Done when:** Each pair of inputs above gives two props keys, and a test
  shows it. The status line of
  `docs/protocol/mokly-story-component-recorded-props.md` then no longer
  names this case.
