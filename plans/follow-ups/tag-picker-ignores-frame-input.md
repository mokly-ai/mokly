# Tag picker ignores clicks and Escape in frames

- **Severity:** Low. **Likelihood:** Rare. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-11-23, from the branch
  `calummoore/m12-escape-and-search-keys-in-frames-dzj0`, item 2 of its
  report.
- **Location:** `packages/viewer/src/shell/store_interactions.ts:12`
  (`shellKeyDown`), `:25` (`dismissOverlays`) and `:38-66`
  (`useShellBindings` and its document `click` and `keydown` listeners);
  `packages/viewer/src/shell/embedded_viewer.tsx:118` (the embedded root's
  `onKeyDown`, which reaches `shellKeyDown` through
  `packages/viewer/src/shell/store_host.ts:284`);
  `packages/viewer/src/shell/canvas_input.ts:91` (`listenForShellKeys`);
  `packages/ui/src/tag-picker/tag-picker.tsx:125-130` (the focus move to a
  chip when the picker opens) and `:139-145` (the picker's own Escape);
  `packages/viewer/src/shell/canvas_frame_input.tsx:84-89` (the viewer's
  listener of `canvas-press`);
  `packages/viewer/src/shell/canvas_escape.ts:29` (`useCanvasEscape`, the
  canvas's one Escape listener, also for a forwarded `escape`), which
  `useCanvasActiveFrame` at
  `packages/viewer/src/shell/canvas_active_frame.ts:79` runs, and which asks
  `escape` of `useCanvasSelection` at
  `packages/viewer/src/shell/use_canvas_selection.ts:170` for the step up;
  `docs/protocol/mokly-shell-design-tag-picker.md:38-40`.
- **Reason:** The change that forwards Escape from canvas frames owned only
  the canvas selection and the search field, and the fix belongs in the
  shell's own bindings, which the tag picker's outside click never extended
  to frames.

- **Source:** Implementation.
- **Category:** Product bug.

- **Terms:**
  - **Tag picker:** the tag button at the end of the catalogue search field
    and the panel of tag chips that it opens, under
    `docs/protocol/mokly-shell-design-tag-picker.md`.
  - **Canvas frame:** an iframe on the viewer's canvas that shows one screen,
    component or page. A click or a key inside it fires its events in the
    frame's document, not in the shell's document.
  - **Forwarded Escape:** an Escape that a canvas frame's document did not
    handle. The frame sends it to the viewer as the `escape` value of its
    `canvas-key` event, under the "Keys" section of
    `docs/protocol/mokly-frame-canvas-input.md`.
  - **`mokly-shell-key` event:** the bubbling DOM event that
    `packages/viewer/src/shell/canvas_input.ts` sends from the frame element
    for a forwarded Escape or search key. `listenForShellKeys` in the same
    file hears it.
- **Background:** The tag picker page says that Escape closes the panel and
  returns focus to the control, and that an outside click closes it. The
  shell closes the picker on a `click` event of its own document. Opening
  the picker moves focus to a chip (`tag-picker.tsx:125-130`). While focus
  is in the picker, its own `onKeyDown` closes it on Escape, cancels the
  keydown, and stops it (`tag-picker.tsx:139-145`). An Escape elsewhere in
  the shell closes it through `shellKeyDown`, which also cancels the
  keydown. So in the second check under **Evidence**, the picker's own
  handler closed it, not `shellKeyDown`. The canvas's
  Escape listener, which steps the canvas selection up, skips a cancelled
  keydown, so in the shell Escape first closes an open picker and keeps the
  selection. A click inside a canvas frame fires no event in the shell's
  document. Since 2026-11-23 the viewer acts on a forwarded Escape, which
  `shellKeyDown` never hears. Since 2026-12-08 that Escape steps the canvas
  selection up one level, and it clears the selection of an outermost
  component. Since 2026-12-02 a canvas frame also sends `canvas-press` for
  each primary press while its subscription names it
  (`docs/protocol/mokly-frame-canvas-input.md:120-125`,
  `packages/frame/src/probe/runtime.ts:175-183`). The viewer hears it at
  `canvas_frame_input.tsx:84-89` and only activates the frame.
- **Problem:** With the picker open, a click on an element in a canvas frame
  leaves the picker open. Escape pressed in that frame then steps the canvas
  selection up, and the picker stays open. In the shell, the same Escape closes
  the picker and keeps the selection.
- **Screenshot:** A capture after the first check under **Evidence** showed
  the Tags panel still open below the search field, and Inspect's Selection
  section with its empty text, "Click an element on a frame to see its
  props.". Since 2026-12-08 that empty text reads "Click an element on a frame
  to inspect it.".
- **Evidence:** Two one-time checks with a Playwright script on 2026-11-23.
  Both ran on the static build of the example catalogue (`npm run build`,
  then
  `npx mokly build --config examples/basic/mokly.config.json --strict --out ../../.context/example`,
  served over HTTP), at `/view/example/screens/welcome/` in a 1440 × 900
  window:
  - Press Filter by tag: the picker opens. Click the text "Workspace actions"
    in the Mobile · Light frame: the Toolbar is selected, and the picker stays
    open. Press Escape: the canvas draws no selection, and the picker stays
    open.
  - Click "Workspace actions" in the same frame, then press Filter by tag,
    then press Escape while focus is in the shell: the picker closes, and the
    Toolbar stays selected.
- **Impact if no action:** A reader who opens the picker and then clicks into
  a frame keeps an open picker over the canvas. Escape pressed there changes
  the selection instead of closing the picker.
- **Root question:** How does the tag picker close when the reader works
  inside a canvas frame?
- **Options:**
  - **A.** Change nothing. The order differs only while the picker is open and
    focus is in a frame. Effort: Small.
  - **B.** Let a forwarded Escape close an open picker first and keep the
    selection, as the shell's own Escape does. The shell's key bindings also
    hear the `mokly-shell-key` event through `listenForShellKeys`, and the
    selection skips its step while the picker is open. A test sends a
    forwarded `escape` with the picker open and checks both results.
    Effort: Small.
  - **C.** Count a click into a canvas frame as an outside click, and also
    apply B. The shell can read the click from the `blur` event of its own
    window, after which its active element is the frame element, for
    same-origin and cross-origin frames alike. B still covers a picker that
    stays open, such as after a move into a frame by Tab. Tests check that a
    click into a frame closes an open picker, and that a forwarded Escape
    closes it before it changes the selection. Effort: Small.
  - **D.** Close an open picker on the `canvas-press` that the viewer already
    hears from each canvas frame, and also apply B. It needs no new wire
    value and no window listener. Cost: it holds only for a frame whose
    subscription names `canvas-press`, so a frame without canvas input keeps
    the picker open. Tests send a `canvas-press` with the picker open, and a
    forwarded `escape` as in B. Effort: Small.
- **Left out:** Reading clicks inside a cross-origin frame from the host,
  because the browser does not allow it.
- **Wider fix:** C. It makes the picker's outside-click rule hold for frames,
  so the order of Escape cannot differ.
- **Previous examples:** None found.
- **Related:**
  - [changes-click-on-gated-set-untested.md](changes-click-on-gated-set-untested.md)
    adds a workspace test of the same frame click and Escape handling.
  - [shell-input-target-repeated.md](./shell-input-target-repeated.md): a
    shared fix. B and C here add `listenForShellKeys` and a window `blur`
    listener to `useShellBindings`. Each new listener needs the
    embedded-or-document target of that item, so whichever item lands
    second uses the hook of its option B.
  - [frame-input-dead-no-frame-path.md](./frame-input-dead-no-frame-path.md):
    the same code. B here hears the `mokly-shell-key` event that the frame
    element sends, which that item makes the only sender of a shell key.
    Neither answer depends on the other.
  - [sheet-pan-press-record-outlives-requests.md](./sheet-pan-press-record-outlives-requests.md):
    the same code, `onShellKeyDown` at `store_host.ts:284`, which its option B
    splits, so the branch that applies that B corrects the pointer here.
    Neither answer depends on the other.
  - [canvas-note-frames-skip-dimming.md](./canvas-note-frames-skip-dimming.md):
    a weak link. Its option D changes `useCanvasFrameInput`, whose listener
    hears the `canvas-press` that option D here reads. Neither item waits for
    the other.
  - [canvas-escape-skips-checkbox-inputs.md](./canvas-escape-skips-checkbox-inputs.md):
    a weak link. It changes which shell targets `useCanvasEscape` of
    `canvas_escape.ts` skips, the listener whose Escape B here lets the picker
    take first. Neither item waits for the other.
  - [escape-under-host-highlight-untested.md](./escape-under-host-highlight-untested.md): the same code, a weak link. Its option B changes how `useCanvasEscape` reads the claim kinds. Neither item waits for the other.
- **Recommendation:** C. It applies both rules of the tag picker page inside
  frames, with a small change in the shell's bindings. D reads an event that
  the viewer already hears, but it holds only for frames that subscribe to
  `canvas-press`, while the window `blur` of C holds for every frame.
- **Action:** fix after merge, apply C, because the likelihood is Rare and
  the severity is Low.
