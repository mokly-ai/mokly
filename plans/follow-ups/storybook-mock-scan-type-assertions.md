# Type assertions hide Storybook mock warnings

- **Severity:** Medium. **Likelihood:** Rare. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-01, from the branch `calummoore/mokly-storybook-integration`, Milestone 38 review round 1 of `plans/storybook-support.md`, finding 353 and its check. The check added option D and the wrapped `sb` and joined string cases.
- **Location:** `crates/mokly-static/src/modules.rs:16-68`, the `preview_calls_mock` function and its `MockCalls` visitor, with the callee match at lines 39-49 and the argument match at lines 50-58, `crates/mokly-catalogue/src/config_warnings.rs:71`, where the warning runs the scan, and `:84-95`, the `selected_preview` function, `crates/mokly-static/src/_tests_/modules_tests.rs`, `tests/storybook_mock_warning.test.ts:29-62`, the scenario table, and `docs/protocol/mokly-vite-adapter-storybook-mocks.md`, section "Mocks Without The Adapter".
- **Reason:** Only a preview file with the Vite adapter off and a type assertion, a wrapped `sb`, or a joined string in an `sb.mock()` call meets the bug.

- **Source:** Review.
- **Category:** Product bug.
- **Terms:**
  - **Preview file:** the `preview.*` file of a Storybook folder, which
    applies to the stories of that folder.
  - **`sb.mock()`:** a Storybook call in a preview file that replaces or
    wraps a module while stories render.
  - **Vite adapter:** Mokly's optional compile path through the project's
    own Vite setup. Only under the adapter does `sb.mock()` take effect.
  - **Type-only wrapper:** TypeScript syntax around an expression that
    changes no value, such as `as`, `satisfies`, and the non-null `!`. A
    preview file parses as TSX, so the `<T>x` form is not valid there.
- **Background:**
  - The section "Mocks Without The Adapter" of
    `docs/protocol/mokly-vite-adapter-storybook-mocks.md` says that
    `sb.mock()` calls have no effect when the Vite adapter is off. Mokly
    finds the calls of each selected preview file without running the file,
    as Storybook's builders find them.
  - Each preview file with at least one call gives one
    `storybook-mock-without-vite` configuration warning. `--strict` counts
    it, so a strict build fails.
  - The decision of that page, at
    `docs/protocol/mokly-vite-adapter-storybook-mocks.md:107-110`
    ([Mocks Without The Adapter](../../docs/protocol/mokly-vite-adapter-storybook-mocks.md#mocks-without-the-adapter):
    "Decision: Mokly finds the calls without running ..."): Mokly
    finds the calls without running the preview file, because the preview
    file does not run before the bundle. A Mokly copy of `sb.mock()` on the
    esbuild path was rejected.
  - Storybook 10.6.2 runs esbuild `transformSync` with the `tsx` loader
    before it walks the preview for calls, at
    `node_modules/storybook/dist/mocking-utils/index.js:1051`. That pass
    removes type-only wrappers and joins `+` between string literals.
  - Storybook's walk then takes a member callee whose object is the
    identifier `sb` and whose property is the identifier `mock`, at
    `index.js:1055`. It does not check whether the access is computed. So it
    takes `sb.mock` and `sb[mock]`, and it rejects `sb["mock"]`.
  - The Rust scan parses the preview as TSX with oxc 0.146.0, with
    `preserve_parens: false`, at `modules.rs:19-24`. It takes the same two
    callees as Storybook, at `modules.rs:39-49`. It accepts a first argument
    that is a raw string literal, or a raw `import()` of a string or of a
    template literal with no expressions.
- **Problem:**
  - The scan misses `sb.mock(import("./session.ts") as Promise<unknown>)`,
    because the argument is a `TSAsExpression`. Storybook's own
    `extractMockCalls` found `sb.mock(import("react") as Promise<unknown>)`,
    and a read-only probe confirmed that its transform leaves a literal
    import there.
  - The scan also misses a wrapper on the `sb` object, such as
    `(sb as any).mock("react")`, a wrapper on the whole callee, such as
    `(sb.mock as any)("react")`, `sb.mock!("react")`, and
    `(sb.mock satisfies Function)("react")`, and a joined string, such as
    `sb.mock("rea" + "ct")`. esbuild turns each of them into
    `sb.mock("react")`, so Storybook finds them.
  - The scenario table of `tests/storybook_mock_warning.test.ts` holds no
    call with a type-only wrapper. Its parenthesized argument at line 41
    already passes, because the parser drops the parentheses.
- **Screenshot:** None, because no preview file in the repository has a
  wrapped `sb.mock()` call, and the probe ran in memory. A picture would box
  the summary of a strict build with the Vite adapter off that reports
  success for such a preview.
- **Impact if no action:** An author can pass `--strict` without learning
  that the mock of the preview has no effect.
- **Root question:** How should Mokly detect the preview mock calls that
  Storybook recognizes?
- **Options:**
  - **A.** Unwrap the type assertion on the first argument before the match.
    Add the asserted import to the strict-build warning test. A misses the
    wrapped `sb` and the other wrappers. Effort: Small.
  - **B.** Use the parser's own unwrapping, `Expression::get_inner_expression`
    of oxc 0.146.0, on the callee, on the object of the callee, and on the
    module argument. It removes parentheses, `as`, `satisfies`, instantiation
    expressions, and the non-null `!`. esbuild also removes each of these
    wrappers, so B adds no false warning. Put the cases in a table test of
    `preview_calls_mock` in `crates/mokly-static/src/_tests_/modules_tests.rs`.
    Effort: Small.
  - **C.** Use one Storybook call extractor for the Vite adapter and for the
    warning, and return its result without running the preview. This
    changes how the core gets the warning. C can also remove the Rust copy of
    the preview candidate order at `config_warnings.rs:84-95`. Effort:
    Medium.
  - **D.** Apply B, and also join `+` between string literals before the
    match, as esbuild does. Cost: the copy must follow esbuild's rules
    exactly. A wrong copy gives a false warning that fails `--strict`.
    Effort: Small.
- **Left out:**
  - Search the preview text for `sb.mock`. Comments and strings would then
    give warnings.
  - A Rust copy of Storybook's pipeline with oxc. B is better on every point.
  - A match on an import of `sb`. Storybook matches the name `sb`.
- **Wider fix:** C. One extractor keeps the two paths aligned when
  Storybook's syntax changes.
- **Previous examples:** None found.
- **Recommendation:** B. It fixes the missed calls in the current scan, and
  it adds no false warning. C best protects against later differences
  between the two parsers.
- **Action:** fix after merge, apply B, because type assertions in preview
  mock calls are an uncommon case.
- **Done when:** The scan finds an `sb.mock()` call with type-only wrappers on
  its callee object or its argument. The status line of
  `docs/protocol/mokly-vite-adapter-storybook-mocks.md` then names only the
  joined module name, and no longer names this item. The branch that applies
  B records option D, for the joined module name, as a new item, and the
  status line links that item.
