# Generated index types accept mixed current records

- **Severity:** Low. **Effort:** Medium. **Confidence:** High. **Harder later:** Yes.
- **Kind:** Needs decision.
- **Added:** 2026-12-02, from the branch `calummoore/smaller-json-milestone-7-family-files-jxf1`: the blocked wider fix C of review finding 109. The item letters are the letters of finding 109.
- **Location:** `crates/mokly-model/src/public_visual.rs:38-67` and `:136-165`, the generated `CatalogueScreen.ts`, `CatalogueScreenParent.ts`, `CatalogueScreenVariant.ts`, `CatalogueComponent.ts`, `CatalogueComponentParent.ts` and `CatalogueComponentVariant.ts` under `packages/model/src/generated/catalogue/`, `crates/mokly-model/src/projection.rs:126-162`, `crates/mokly-model/src/public_decode/records.rs:71-104`, `packages/viewer/src/catalogue/scoped_types.ts:71-79` and `:108-109`, and `packages/viewer/tests/tree_fixture.ts:25-75`.
- **Reason:** Option C makes valid reads fail to compile in projects without `exactOptionalPropertyTypes`, and a new build error needs the user.

- **Source:** Review.
- **Category:** Code structure.
- **Terms:**
  - **Current record:** the index record of a screen or a component that the catalogue holds now. A removed record lists an entry that a comparison removed.
  - **Parent record and variant record:** a parent owns its family file and carries its `detailId`. A variant carries `variantOf`, the path of its parent, and no `detailId`, because the parent's file serves it.
  - **ts-rs:** the generator that `cargo xtask generate-types` runs. It writes the TypeScript types under `packages/model/src/generated/` from the Rust types.
  - **Shell types:** the internal entry types of `@mokly/viewer` in `packages/viewer/src/catalogue/scoped_types.ts`. Each joins a current record type with its removed type. The package does not export them.
  - **`exactOptionalPropertyTypes`:** a TypeScript compiler option. Under it, an optional property that is present has exactly its declared type, with no added `undefined`.
- **Background:**
  - `docs/protocol/mokly-catalogue.md:70-73` gives the rule. The record of a current parent, of an entry without variants and of a removed entry carries the `detailId` of its file. A current variant record carries none.
  - The Rust types split each current kind into a parent struct and a variant struct, at `crates/mokly-model/src/public_visual.rs:38-57` for screens and `:136-155` for components. The untagged enums `CatalogueScreen` at lines 59-67 and `CatalogueComponent` at lines 158-165 join them. The four structs derive `Clone`, `Debug`, `Serialize` and `TS`, at lines 38, 49, 136 and 147, but not `Deserialize`.
  - The readers of `mokly-model` decode the two enums with their own code, at `crates/mokly-model/src/public_decode/records.rs:71-104`. They reject a current variant with a `detailId` and a parent without one. `crates/mokly-model/src/_tests_/index_file_record_tests.rs:8-37` tests it.
  - The cloud receiver reads index records with its own types, such as `ScreenRecord` at `crates/mkc-mokly-contract/src/index_document.rs:42-49`. These types read neither `detailId` nor `variantOf`, so the receiver accepts a mixed record.
  - ts-rs 12 prints each enum as a plain union, such as `CatalogueScreen = CatalogueScreenParent | CatalogueScreenVariant`. `CatalogueRecord` joins the current unions, and `@mokly/viewer` re-exports each of these types.
  - TypeScript checks the extra properties of an object literal against all members of a union together. So a literal with both fields passes. A clone gets no check of extra properties.
  - A scratch check with `tsc` 6.0.3 on 2026-12-02 accepted a `CatalogueScreen` value with both `detailId` and `variantOf` from each of these sources:
    - a spread of a parent
    - an object literal that names both fields
    - a `structuredClone` of such a value
  - To repeat the check, save these two files in an empty folder outside the repository. The types copy the shape of the generated union.

    ```ts
    // today.ts: the shape of the generated union of today.
    type Parent = { path: string; detailId: string };
    type Variant = { path: string; variantOf: string };
    type Screen = Parent | Variant;

    const parent: Parent = { path: "a", detailId: "d" };
    export const literal: Screen = { path: "b", detailId: "d", variantOf: "a" };
    export const spread: Screen = { ...parent, variantOf: "a" };
    export const clone: Screen = structuredClone(literal);
    ```

    ```ts
    // markers.ts: the same union with the always-absent markers of option C.
    type Parent = { path: string; detailId: string; variantOf?: never };
    type Variant = { path: string; variantOf: string; detailId?: never };
    type Screen = Parent | Variant;

    declare const x: Screen;
    export const owner: string = "variantOf" in x ? x.variantOf : x.detailId;
    const parent: Parent = { path: "a", detailId: "d" };
    export const literal: Screen = { path: "b", detailId: "d", variantOf: "a" };
    export const spread: Screen = { ...parent, variantOf: "a" };
    ```

  - Then run the workspace compiler from the repository root, once with `--exactOptionalPropertyTypes` and once without it. `--ignoreConfig` lets it compile the given files while the root holds a `tsconfig.json`.

    ```sh
    node_modules/.bin/tsc --ignoreConfig --noEmit --strict --target es2022 --lib es2022,dom --exactOptionalPropertyTypes {folder}/today.ts {folder}/markers.ts
    node_modules/.bin/tsc --ignoreConfig --noEmit --strict --target es2022 --lib es2022,dom {folder}/today.ts {folder}/markers.ts
    ```

  - The results of 2026-12-02:
    - `today.ts` compiles in both modes. So today's union accepts the mixed literal, the spread and the clone.
    - In `markers.ts`, the mixed literal and the spread fail in both modes with `TS2322`.
    - `owner` compiles with `exactOptionalPropertyTypes`, because `x.variantOf` narrows to `string`. Without the option, `x.variantOf` is `string | undefined`, and `owner` fails with `TS2322`.
  - The `shared-types` skill says that a type that the generator cannot express is a design problem on the Rust side. Its rule: change the Rust type, and do not patch the TypeScript.
  - Two test builders gave current variants a `detailId`, and two review fixes of 2026-12-02 corrected them. `publishedScreenVariant` at `packages/viewer/tests/published_entries_fixture.ts:67` drops the `detailId` of a screen. `treeRecord` in `packages/viewer/tests/tree_fixture.ts:35-75` builds each variant through it and a local `publishedComponentVariant`. Both builders return the current variant types.
  - The shell types `ShellCatalogueScreen` and `ShellCatalogueComponent` at `packages/viewer/src/catalogue/scoped_types.ts:71-79` join each current type with its removed type. `RemovedCatalogueScreen` and `RemovedCatalogueComponent` have `detailId: string` and `variantOf?: string`, so the removed member allows both fields. A removed variant has both. `treeRecord` returns `ShellCatalogueRoutedEntry`, which lines 108-109 define.
- **Problem:** The generated union of a current screen or component record accepts a record with both `detailId` and `variantOf`. So TypeScript code that builds such a record compiles, although every `mokly-model` reader rejects it.
- **Impact if no action:** A test helper or a host can build current records that no valid publication holds. Code that treats a variant as the owner of a file can then pass its tests with them. Two test builders of this repository already did it.
- **Root question:** How does code that uses the published current record types learn at compile time that a record cannot be both a parent and a variant?
- **Options:**
  - **A.** Remove the `detailId` in `treeRecord` when it builds a current variant. Not applied, because B replaced it. It fixes only that helper. Effort: Small.
  - **B.** Applied on 2026-12-02. `treeRecord` builds each current variant through the variant builders: the shared `publishedScreenVariant` for a screen and the local `publishedComponentVariant` for a component. It fixes only the callers of the two builders. Effort: Small.
  - **C.** Make the parent and the variant shapes exclusive in the generated types. ts-rs prints an untagged enum as a plain union with no exclusive marker, so C changes the Rust types. Give each of the four current structs an always-absent marker field, then run `cargo xtask generate-types`. Effort: Medium.
    - A scratch crate with ts-rs 12.0.1 confirmed the attributes on 2026-12-02. An `Option<()>` field with `#[serde(skip_serializing_if = "Option::is_none")]` and `#[ts(optional, type = "never")]` prints `variantOf?: never` on a parent and `detailId?: never` on a variant. The JSON leaves the field out while it holds `None`, and the union stays `CatalogueScreenParent | CatalogueScreenVariant`.
    - `#[serde(skip)]` does not work, because ts-rs then leaves the field out of the type too.
    - The four constructors in `crates/mokly-model/src/projection.rs:126-162` and the four in `crates/mokly-model/src/public_decode/records.rs:71-104` set each marker to `None`.
    - Each later field of only one role needs its own marker.
    - The root `tsconfig.json` sets `exactOptionalPropertyTypes`, and `packages/viewer`, `packages/model`, `packages/ui`, `packages/frame` and `tests/` use it. Under it, `"variantOf" in x` still narrows `x.variantOf` to `string`, as `markers.ts` above shows. `apps/site` uses Astro's strictest settings, which set the option too.
    - `apps/tsconfig.json`, which `packages/app`, `apps/mockups` and the tests under `docs/mockups/src` use, does not set the option. There, and in a host project without it, the same read gives `string | undefined`. Each such read that passes the value on as a string then fails to compile, and it must change to an `!== undefined` check. This is a new build error for valid code.
    - On 2026-12-09, the TypeScript code has 75 `in` reads of `"variantOf"` or `"detailId"`. There are 12 in `packages/viewer/src`, 30 in `packages/viewer/tests`, 23 in `tests/`, 2 in `apps/site` and 8 in `docs/mockups/src/_tests_/`.
    - The 8 reads in `docs/mockups/src/_tests_/` are in `catalogue-paths.ts`, `catalogue-variants.ts`, `design-site-docs-variants.test.ts`, `design-site-screens.test.ts`, which has 2, `emails.test.ts`, `path-migration.test.ts` and `settings.test.ts`.
    - Only the 8 reads in `docs/mockups/src/_tests_/` compile under `apps/tsconfig.json`. Not every read takes a current record. So at most those 8 reads of this repository fail to compile under C.
    - C checks a value only where the code types it with a current record type. A value of a shell type, such as the return of `treeRecord`, still accepts a mixed record through the removed member.
    - C rejects only record values that the `mokly-model` readers reject already, so it rejects no valid input data. Its new build error falls on valid code in a project without `exactOptionalPropertyTypes`, as above.
  - **D.** Build each tree record from the record of the same kind and role in `docs/protocol/fixtures/catalogue.json`. The Rust decoder checks that fixture in the complete gate, `cargo xtask check`. It fixes only that helper. Effort: Small.
- **Left out:**
  - Change nothing more. It fails the goal, because the published types still accept a mixed current record.
  - Give each current variant a `detailId` again. It reverses the split into parent and variant types of 2026-12-02. It also changes the index format, four protocol pages and the contract fixtures for a type gap. It also breaks the rule at `docs/protocol/mokly-catalogue.md:70-73`, which stays.
  - A hand-written TypeScript overlay, or a generic exclusive type over the generated union. It breaks the `shared-types` rule "Do not patch the TypeScript".
  - A tagged record with a role field. It adds a field to each index record and changes the index format. That works against the goal of a small index, for a gain in the types only.
  - A marker in the shell types, such as a field on each entry that the viewer builds from a removed record. A shell value with both fields must then be a removed record. The root question does not cover the shell types, because the package does not export them. `treeRecord` already builds each current variant through a builder that returns a current type, which C checks.
  - A run-time check of the records in the viewer or in the test helper `treeModel` at `packages/viewer/tests/tree_fixture.ts:94`. It is a detection fix and a second copy of the Rust rule, and the decision at `docs/protocol/mokly-viewer.md:48-58` keeps content checks out of every viewer.
- **Wider fix:** C. It makes the generated current unions reject a mixed record in each caller that types the record with them. That holds whatever builds the record: a spread, a clone or a literal. B covers only the callers of its builders.
- **Previous examples:** The two test builders above. `packages/viewer/tests/published_entries_fixture.ts` and `packages/viewer/tests/tree_fixture.ts` both gave current variants a `detailId` until the fixes of 2026-12-02.
- **Related:**
  - [record-positions-share-one-number-type.md](./record-positions-share-one-number-type.md): the same kind of fix for another class. Its option C generates one branded position type for each record table of a detail file from the Rust wire types, as C here makes the current index records stricter. Each adds a build error for some valid code, and the user decides each one. Neither waits for the other.
  - [receiver-read-model-validation.md](./receiver-read-model-validation.md): a weak link. Its step 2 reads each uploaded index with `readers::index_lenient`, which rejects a mixed parent and variant record through `public_validation::check_id_placement`, called at `crates/mokly-model/src/readers.rs:67`. Neither item waits for the other.
  - [index-readers-accept-any-story-url.md](./index-readers-accept-any-story-url.md): the same file. Its option D changes the decode of `story` at `crates/mokly-model/src/public_decode/records.rs:66`, beside the lines 71-104 that the fix here edits. The branch that lands second adapts. Neither item waits for the other.
  - [test-index-edits-keep-unknown-fields.md](./test-index-edits-keep-unknown-fields.md): the same class, with this item as a previous example. Its options C and D check the test edits of the index for fields that the current index types do not define, also in the JSON corpus base `crates/mkc-mokly-contract/fixtures/index-cases.json`, which the type markers of C here cannot reach. A test that edits `rawIndexFixture()` and reads it on another path stays unchecked there. Neither item waits for the other.
  - [index-reject-lists-name-moved-fields.md](./index-reject-lists-name-moved-fields.md): a weak link, the same file. Its option A removes five moved fields from the reject lists of `crates/mokly-model/src/public_decode/records.rs`, beside the decoders at lines 71-104 that C here edits. The branch that lands second adapts. Neither item waits for the other.
  - [follow-up-text-errors-2026-12-08.md](./follow-up-text-errors-2026-12-08.md): it records text problems of this item that a later branch fixes. Neither item waits for the other.
  - [index-corpus-copies-example-index.md](./index-corpus-copies-example-index.md): a weak link, the same remedy. Option D here builds the tree records of the viewer tests from the example index, as its option C builds the cloud index corpus base from it, for another copy of the example. Neither item waits for the other.
  - [props-order-lives-in-two-fields.md](./props-order-lives-in-two-fields.md): a weak link, the same file at other lines. This item cites the shell record types at `packages/viewer/src/catalogue/scoped_types.ts:71-79`, and option B of that item replaces two fields of `VisualProps` at lines 36-38. Neither item waits for the other.
  - [index-carries-unused-order-fields.md](./index-carries-unused-order-fields.md): the same code. Its option C changes `projection::index` at `crates/mokly-model/src/projection.rs:95-99`, beside the constructors at lines 126-162 that C here changes, and both change the generated index types. The branch that lands second adapts and runs `cargo xtask generate-types` again. Neither item waits for the other.
  - [upgrade-steps-name-no-removed-fields.md](./upgrade-steps-name-no-removed-fields.md): a weak link, the same generated types. Its option B expands the generated unions `CatalogueScreen` and `CatalogueComponent` to their members, and the markers of C here add an always-absent field to each member. A marker such as `detailId?: never` on a variant keeps the name of a field that the variant lost, so that check must not count a marker as a field. Neither item waits for the other.
- **Recommendation:** C. It closes the gap for each caller of the published current types with one Rust change. The main packages of the repository keep their narrowing reads, because their compiler options set `exactOptionalPropertyTypes`.
- **Action:** ask the user, because C makes valid reads fail to compile where `exactOptionalPropertyTypes` is off, and a new build error needs the user.
