# Refused token drawing shows an empty name

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-02, from the branch `calummoore/remote-cache-feature-jkjb`,
  the mockup fix of review fix round 1 of the remote render cache.
- **Location:** `docs/mockups/src/screens/product/settings/tokens-create.tsx:56`,
  the value of the token name input in `CreateModal`;
  `packages/app/src/settings/panes/tokens-create.tsx:98-100`, the name state
  and the condition that enables Create in `CreateToken`, and `:144`, the
  value of its name input.
- **Reason:** The drawing of the refused name is older than the branch, which
  changed only the writer switch of the same modal.

- **Terms:**
  - **Create token modal:** the Mokly Cloud settings dialog that makes a
    project token, drawn in the mockups under
    `docs/mockups/src/screens/product/settings/` and built in the Expo app.
- **Background:**
  - The mockup entry of the Create token modal has a default drawing, a
    "Working" drawing, and a "Name refused" drawing, in which the API refused
    the name.
  - In the mockup, the name input shows the typed name only while the request
    runs: `value={working ? token.name : ""}`. So the "Name refused" drawing
    shows an empty input with the error under it.
  - In the app, Create stays off until the name has text
    (`useWrite(onCreated, name.trim().length > 0)`), and the typed name stays
    in its state after a refusal. So the app always shows the refused name in
    the input.
- **Problem:** The "Name refused" drawing shows an empty name next to the
  error, and the app can never show that state.
- **Impact if no action:** A reader of the mockups sees a state that the app
  never shows, and a later change of the app can copy it.
- **Root question:** How does the drawing of a refused name match what the
  app shows?
- **Options:**
  - **A.** Draw the refused name in the input of the "Name refused" drawing,
    with the error under it. Effort: Small.
  - **B.** Change the app to clear the name after a refusal. It loses the
    typed text and changes the product. Effort: Small.
- **Left out:**
  - A third change to the modal does not exist: the drawing or the app must
    change.
  - A parity check of field values. The app parity check of the mockups,
    which `docs/mockups/composition.md` describes at lines 196-212, compares
    string literals of the app source: action labels, segmented options,
    state titles, and named sentences. The value of the name input is state
    of the app, `value={name}`, not a literal, so that check cannot compare
    it. A new check also needs the user.
- **Wider fix:** None. No rule of `docs/mockups/README.md`,
  `docs/mockups/composition.md`, or the `mockups` skill says that a drawing
  shows only a state that the product reaches. A check cannot compare field
  values, as **Left out** says. No earlier case of this class was found, so
  this item proposes no new rule.
- **Previous examples:** None found.
- **Recommendation:** A. The app's behaviour keeps the user's text, and the
  drawing should show it.
- **Action:** fix after merge, apply A, because the drawing is older than the
  branch, and the mockup fix of review fix round 1 put it outside the scope
  of the branch.
