# Objects with accessors record against the stated form

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** Yes.
- **Kind:** Outside the scope.
- **Added:** 2026-12-01, from the branch `calummoore/mokly-storybook-integration`, Milestone 38 review round 2 of `plans/storybook-support.md`: the new problem of the check of finding 554.
- **Location:** `docs/protocol/mokly-story-component-recorded-props.md:31-38`, section "Value Forms". `packages/mokly/src/sidecar/story-use-props.ts:136-160`, the `copyContainer` function, and `:179-188`, the `copyObject` function. `packages/mokly/src/sidecar/story-prop-values.ts:37-45`, the `enumerableFields` function, and `:15-17`, where `scalar` gives an accessor field the fixed text `mokly:accessor`. `docs/protocol/mokly-component-props.md:58-70`, section "Plain Data". `tests/story_use_props.test.ts`.
- **Reason:** The review that found this gap covered only the fixes of an earlier review, and the gap was in the recorder and the page before those fixes. The fix changes the page or the record, and the user decides which side is right.

- **Source:** Review.
- **Category:** Docs or spec.
- **Terms:**
  - **Story component use:** a JSX element whose type is the `component` of
    a stories file's meta. Mokly records it as an instance of that stories
    entry.
  - **Recorded props:** the props of a use in the data form of the record.
    The section "Value Forms" of the recorded props page gives the forms.
  - **Props key:** a digest of the recorded props of a use. Changes compares
    it to find an input change of a use.
  - **Changes:** Mokly's comparison of the working catalogue with a base
    commit. It shows each screen and entry whose inputs or output differ.
  - **Accessor field:** an object field with a getter or a setter in place
    of a value, such as `{ get label() { return "Save"; } }`.
- **Background:**
  - Lines 31-33 of the recorded props page say that an array, and an object
    with the shape that the plain data rule allows, record each member in the
    value forms. Lines 34-38 say that every other value records as a text
    that holds the digest of its canonical form.
  - The plain data rule of `docs/protocol/mokly-component-props.md:58-70`
    allows an object with `Object.prototype` or a null prototype and only
    enumerable own string data fields. An accessor field and a
    non-enumerable field are outside that shape.
  - `copyContainer`, at `story-use-props.ts:136-160`, records an object as a
    digest text when its prototype is another one, when it has a reserved
    key, or when an enumerable field has a key that is not data. It does not
    check for an accessor field or a non-enumerable field.
  - `enumerableFields`, at `story-prop-values.ts:37-45`, gives an accessor
    field a marker in place of its value, so the getter does not run.
    `scalar` records the marker as the text `mokly:accessor`, at line 17.
    `enumerableFields` leaves out each non-enumerable field.
  - The canonical form of a digest text also holds only the own enumerable
    fields, and it also records an accessor field as the marker.
- **Problem:**
  - The recorder writes such an object one field at a time, and the page
    says that it records as a digest text. An in-memory probe of
    `storyUseDataProps` gave these records:
    - `{ get a() { return 1; }, b: 2 }` recorded as
      `{"a":"mokly:accessor","b":2}`.
    - `{ b: 2 }` with a non-enumerable field `c` recorded as `{"b":2}`, the
      same record as the plain object `{ b: 2 }`.
  - So a swap between an object with a hidden field and a plain object with
    the same enumerable fields gives one props key. The record of an
    accessor field also equals the authored string `"mokly:accessor"`.
  - No test covers an object with an accessor field or a non-enumerable
    field.
- **Impact if no action:** A reader of the page expects a digest text where
  the record holds fields. Changes misses a swap between an object with a
  hidden field and a plain object with the same enumerable fields.
- **Root question:** Which record must an object with an accessor field or a
  non-enumerable field give, so that the page and the recorder agree, and a
  swap of such an object for a plain object stays in Changes?
- **Options:**
  - **A.** Change the page to match the recorder. Such an object records
    each own enumerable string field in the value forms, an accessor field
    records as one fixed text, and a non-enumerable field stays out. Add
    tests for both cases. Cost: a swap between an object with a hidden field
    and a plain object stays out of Changes. Effort: Small.
  - **B.** Change the recorder to match the page. In `copyContainer`, record
    an array or a plain object with an accessor field, or with a
    non-enumerable own field, as a digest text, as for a reserved key. Skip
    the own `length` of an array, which is never enumerable. Add tests for
    both cases, on an object and on an array. Cost: the record of such a
    value is no longer readable, and the props key of each use with such a
    value changes once. Effort: Small.
- **Left out:**
  - Read the value of an accessor field while Mokly records. It runs product
    code during the record, and a getter can throw or change state.
  - A typed record that gives each value its own kind. It is option C of
    `story-recorded-props-value-kinds.md`, which answers a wider question.
  - Fewer than three approaches are real, because the fix changes one of
    the two sides to match the other.
- **Wider fix:** None. The `documentation` skill already requires the
  protocol page and the code to agree. A typed record, option C of
  `story-recorded-props-value-kinds.md`, would also separate an accessor
  field from an authored string.
- **Previous examples:**
  [story-recorded-props-value-kinds.md](./story-recorded-props-value-kinds.md):
  other inputs that a component can tell apart give one record.
- **Related:**
  - [story-recorded-props-value-kinds.md](./story-recorded-props-value-kinds.md):
    the same code, `copyContainer` and `enumerableFields`, and the same
    effect. Under B here, the object with a non-enumerable extra field of
    that item records as a digest text, not as an element. Its option E then
    still covers the other two objects. Its option A escapes the authored
    string `"mokly:accessor"`.
  - [story-use-implementation-proof.md](./story-use-implementation-proof.md):
    the same effect. Two inputs with one props key and different output give
    a false implementation proof, or the swap drops out of Changes. Its
    option A drops such a swap, and its option C shows it on the screen.
  - [story-element-type-identity.md](./story-element-type-identity.md): a
    weak link, the same class: two caller inputs that give one record.
  - [story-content-container-copies.md](./story-content-container-copies.md):
    a weak link, the same `copyContainer` function, for the record of an
    array subclass. Neither item waits for the other.
- **Recommendation:** B. It keeps the rule of the page and of the plain data
  shape, and it keeps a swap between an object with a hidden field and a
  plain object in Changes, at the same Small effort as A.
- **Action:** ask the user, because the page and the recorder disagree, and
  no recorded user decision says which side is right.
- **Done when:** The page and the recorder give the same record for an
  object with an accessor field and for one with a non-enumerable field,
  and a test shows both. When the status line of
  `docs/protocol/mokly-story-component-recorded-props.md` names this case,
  the closing branch removes that sentence.
