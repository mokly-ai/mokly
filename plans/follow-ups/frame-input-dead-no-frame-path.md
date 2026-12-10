# Frame input keeps a dead path for no frame

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-08, from branch `calummoore/zoom-on-keypad-rjji`, the finding check of review round 2, finding 6.
- **Location:** `packages/viewer/src/shell/canvas_frame_input.tsx:24` and `:29` (the `| null` of `Focused` and of `focusChange`), `:43-46` (the doc comment of the no-frame case), `:68` and `:82` (the optional `frame` of the listener of `useCanvasFrameInput`), `:83` (`frame ?? null`) and `:97` (`frame ?? control?.canvas.current`); `packages/viewer/src/shell/canvas_input.ts:134-136` (the doc comment of `routeFrameInput`), `:141` (its `frame: HTMLIFrameElement | null` parameter) and `:169-172` (its no-frame branch); `packages/viewer/tests/canvas_input.test.ts:135-198` (`canvasWithoutFrame` and its two tests).
- **Reason:** The optional frame and the shell-key fallback were on `origin/main` before the branch that found them, and that branch only needed the no-frame zoom to call the new handle method.

- **Terms:**
  - **Canvas input:** the input that a frame's document forwards to the viewer, because a frame's events never reach the parent page: the zoom wheel, the plain wheel (`canvas-scroll`), the pinch, the zoom keys, Escape, the search keys, a press (`canvas-press`), and focus and blur (`canvas-focus`, `canvas-blur`).
  - **`useCanvasFrameInput`:** the viewer hook that gives each canvas frame a listener for its canvas input, and routes the input to the canvas or the shell.
  - **`routeFrameInput`:** the function that moves the canvas for one forwarded input. With a frame, a wheel or a pinch zooms about its point in that frame. Without one, it zooms about the stage's centre through the handle's `zoomBy`.
- **Background:** The listener type is `(event: CanvasInputEvent, frame?: HTMLIFrameElement) => void`, and `routeFrameInput` takes `frame: HTMLIFrameElement | null`. Every product caller passes the frame element: the mount hook of a live frame (`packages/viewer/src/shell/frame_mount_hook.ts`), the preview frames of a comparison and of a removed entry (`packages/viewer/src/shell/preview_frame.tsx`, used by `comparison_stack.tsx`, `comparison_side.tsx`, `canvas_removed.tsx` and `canvas_removed_screen.tsx`), and the `CanvasInputListener` type in `canvas_input.ts`, whose `frame` is required. A read of each caller on 2026-12-08 found none that omits it.
- **Problem:** The product never runs the no-frame branch of `routeFrameInput` or the fallback that sends a shell key from the canvas when no frame is named. Only the two tests of `canvasWithoutFrame` in `canvas_input.test.ts` reach the no-frame branch, and no test reaches the shell-key fallback, because `canvas_frame_focus.test.tsx` and `canvas_frame_input.test.tsx` always pass a frame. The optional type invites a later caller to rely on these paths.
- **Impact if no action:** Readers learn a path that never runs, and a test keeps it alive. The cost is small.
- **Root question:** Should canvas input always name its frame?
- **Options:**
  - **A.** Make `frame` required in the listener of `useCanvasFrameInput`, in `focusChange`, in `Focused`, and in `routeFrameInput`. Delete the no-frame branch, the `frame ?? …` fallbacks, and the doc comment sentences about them. Delete `canvasWithoutFrame` and its two tests, which the `testing` skill allows for dead code; the frame tests at `canvas_input.test.ts:75-171`, from "a forwarded wheel zooms about its point" to "a canvas key from inside a frame", keep the coverage of the wheel rate, the pinch, and the keys. Record the search that shows no caller without a frame in the commit. Effort: Small.
  - **B.** Keep the path and its tests, as a fallback for a future caller without a frame. Effort: Small.
- **Left out:** Moving all forwarded input into the `@mokly/ui` handle, such as `handle.input(event, point)`. It changes where all forwarded input lives, which is wider than this question, and it does not remove the dead branch.
- **Wider fix:** A. A required frame lets the type stop a caller without a frame.
- **Previous examples:** `f08d02dfb` "refactor(viewer): remove the viewer's leftover layers".
- **Related:**
  - `plans/follow-ups/shell-input-target-repeated.md`: the same code. Its hooks hear the shell keys that `sendShellKey` sends; option A here removes the canvas as a sender, so the frame element is the only one.
  - `plans/follow-ups/tag-picker-ignores-frame-input.md`: a weak link. Its fix hears the same `mokly-shell-key` event from the frame element.
  - `plans/follow-ups/canvas-note-frames-skip-dimming.md`: the same hook, `useCanvasFrameInput`. Its option D removes the `show` effect and the `dimmed` result of the hook (`canvas_frame_input.tsx:74-77`), which this item does not touch. Neither waits for the other.
- **Recommendation:** A. The type then states what every caller already does, and the dead branch and its tests go.
- **Action:** fix after merge, apply A, because the dead code was on `origin/main` before the branch that found it.
