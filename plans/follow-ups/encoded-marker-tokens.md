# Encoded marker tokens pass the leak check

- **Severity:** Medium. **Likelihood:** Rare. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-11-30, from the branch `calummoore/storybook-track-i-story-component-usage-mpng`, track I of the Storybook support plan, review finding 46.
- **Location:** `packages/mokly/src/sidecar/marker-tokens.ts:13-27`, the `checkMarkerTokens` function, `packages/mokly/src/sidecar/markup.ts:111`, in the `finishMarkup` function, `packages/mokly/src/sidecar/story-use-instance.ts:46-50`, in the `prepareStoryUse` function, `docs/protocol/mokly-sidecar-render-records.md`, section "Results", and `tests/sidecar_story_suspense.test.ts:78-86`, the test "a nested wrapper token that leaks as text fails".
- **Reason:** The case needs a nested render whose markup returns as encoded text, so it is rare, and the fix costs the same after the merge.

- **Source:** Review.
- **Category:** Product bug.
- **Terms:**
  - **Boundary token:** the private random text, `mokly-boundary-` and 48
    hexadecimal characters, that the sidecar puts in each marker of a render.
    The sidecar turns each marker that it finds into a record of a rendered
    placement.
  - **Nested render:** a React render that a component starts inside its own
    render, such as with `renderToStaticMarkup`. The component then puts the
    markup into its output, as HTML or as an attribute value.
- **Background:**
  - Each Mokly marker is a `template` element with a boundary token, at
    `marker-tokens.ts:5-11`, the token constants and the `markerToken`
    function.
  - On 2026-11-30 the user chose answer B to track I decision 11. When
    neither token of a placement reaches the output, the placement has no
    records. When only one token reaches the output, the render fails. A
    token that reaches the output as text also fails the render. See
    `docs/protocol/mokly-sidecar-render-records.md`, section "Results".
  - The leak check searches only the raw HTML for literal tokens, at
    `marker-tokens.ts:13-27`, the `checkMarkerTokens` function. The
    `finishMarkup` function calls it at `markup.ts:111`.
  - `defineComponent` wrappers and their slots, `MockLink asChild` links, and
    `ReviewIgnore` regions read the render session outside React context. So
    they write tokens in a nested render.
  - A story component use reads its session from React context. In a nested
    render that context is absent, so the use records nothing, at
    `story-use-instance.ts:46-50`, in the `prepareStoryUse` function.
- **Problem:**
  - Nested markup can return its tokens as HTML character references, in
    text, in an attribute, or in a `textarea`. The parser recovers the
    tokens, but the check never examines the decoded text.
  - The check of 2026-11-30 confirmed each of these forms with the built
    `finishMarkup`. Before the answer to decision 11, the rule rejected all
    of them, because every recorded token had to reach the output.
  - A nested render whose markup reaches the output as base64, such as in a
    `data:` URL, also passes the check. It puts random token bytes into the
    output. Option D does not catch this form.
  - No protocol page says whether a nested React render records story
    component uses. Wrappers, links, and ignores write tokens there.
- **Impact if no action:** A nested render can publish private boundary
  text. Its random values can also make two identical renders give
  different bytes.
- **Root question:** How does a render keep every boundary token out of its
  output, in any form, while a placement that React discards still loses its
  records?
- **Options:**
  - **A.** Check the decoded text and attribute values during the existing
    markup walk. Keep the source scan for content that the parser discards.
    Extend the nested-render regression test with character references.
    Effort: Small.
  - **B.** Put the source and the decoded occurrences through one token
    checker. It accepts the one authenticated attribute occurrence and
    rejects each other sighting. Effort: Medium.
  - **C.** Do D. Also write no boundary tokens in a nested React render.
    Wrappers, slots, `MockLink asChild`, and `ReviewIgnore` then render plain
    output when the session context of Mokly is absent. This needs the user.
    Effort: Medium.
  - **D.** Decode the numeric character references of the whole source in
    `checkMarkerTokens`, and apply the count rule to that copy. Effort: Small.
- **Left out:**
  - Reject every placement whose two tokens are absent. It brings back the
    Suspense failure that the answer to decision 11 removed.
  - Search only the decoded values of the parse tree. It loses the check on
    content that the parser drops, such as a token in a dropped duplicate
    attribute.
  - Strip leaked tokens from the output. The output then differs from what
    React rendered, and the leak stays hidden.
  - Require every nested token in the output. It also fails a nested render
    that React discards.
  - Drop only the records of placements that Suspense replaced, and fail on
    every other absent pair. The server render does not report which
    placements Suspense replaced.
  - Decode more formats, such as base64. Each new format needs its own
    decoder, and C covers every format.
- **Wider fix:** C. A nested render then writes no token in any form, base64
  included. C waits for the user, because it adds a rule for nested renders
  that no requirement covers.
- **Previous examples:** The existing nested-render test covers a token that
  stays literal inside a URL value. See the `nestedWrapper` case at
  `tests/fixtures/sidecar/story-suspense.ts:89-92` and its test "a nested
  wrapper token that leaks as text fails" at
  `tests/sidecar_story_suspense.test.ts:78-86`. That case uses
  `encodeURIComponent`, which keeps the token literal.
- **Related:**
  - [slot-marker-free-text.md](./slot-marker-free-text.md): the same marker path
    of the sidecar. Option C of that item writes each marker comment from a
    typed payload, and its option E removes the slot name from the sidecar's
    marker. Neither item waits for the other.
  - [storybook-merge-small-costs.md](./storybook-merge-small-costs.md): a weak
    link, the same code. Its **Left out** measured the scan of
    `checkMarkerTokens`, which the options here change. Neither item waits
    for the other.
- **Recommendation:** D. One change covers every HTML form, also in content
  that the parser drops. C protects the codebase best.
- **Action:** fix after merge, apply D, because the case is rare and the fix
  costs the same after the merge. It needs a nested render whose markup
  returns as encoded text.
