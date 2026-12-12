# Canvas redesign is unchecked on real phones and Safari

- **Severity:** Medium. **Effort:** Small. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Post-merge task.
- **Added:** 2026-11-24, from the post-merge tasks of the deleted Canvas
  redesign plan, on the branch `calummoore/mokly-website-redesign-plan-af84`
  (PR #488).
  Updated on 2026-12-10 from the branch `calummoore/zoom-performance-g5ml`: Cal chose on 2026-12-09 that the viewer also holds every canvas frame while its mount loads, in every tab.
- **Location:** None.
- **Reason:** The check needs the deployed site and app and real devices,
  which the browser tests do not provide.

- **Terms:**
  - **Canvas:** the design that the site, the open-source viewer and the
    Mokly Cloud viewer now share. Pages and the viewer stage draw on a
    dot-grid canvas, with Geist type and one signal green, in a light and a
    dark scheme.
  - **Compact layout:** the viewer below 900px. It shows one frame, a frame
    picker, a dock and bottom sheets in place of the floating panels.
- **Background:**
  - The browser tests run in Chromium only, at fixed widths. No test runs
    WebKit, Safari, or a real phone with touch, a soft keyboard, safe areas
    or dynamic toolbars.
  - The parts most likely to differ there:
    - The viewer canvas: pan, zoom and fit by pointer, wheel and trackpad.
      The touch pinch over a frame is not built yet, as
      `plans/follow-ups/canvas-touch-pinch-over-frames.md` says.
    - The compact layout's dock and bottom sheets, and the 44px touch
      targets of the phone menus.
    - The site's footer scheme control, which stores the choice under
      `mokly.site.scheme`, and the home demos, which honour reduced motion.
    - The self-hosted Geist, Geist Mono and Instrument Serif fonts.
    - The cloud viewer's account menu with Theme, Settings, Docs, Changelog
      and Sign out, which the phone's More menu repeats.
- **Task:**
  - Open the deployed site at `/`, `/docs/`, `/changelog/`, `/pricing/` and
    `/terms/` on a real iPhone in Safari and on a real Android phone in
    Chrome, in the light and the dark scheme.
  - Open the deployed app's viewer on a branch publication on the same
    phones, and in Safari on a Mac. Pan, zoom, fit, open each compare mode,
    open the dock's sheets, and use the account menu.
  - Over a floating panel and the viewer's own top bar of the wide layout,
    at 900px or wider: in Safari on a Mac, a trackpad pinch must zoom the
    canvas about the stage's centre and not the page. On an iPad in Safari,
    in landscape so that the wide layout shows, a two-finger touch pinch
    must zoom the page, not the canvas, as
    `docs/protocol/mokly-shell-canvas-stage.md`, section "Pan, Zoom And
    Fit", requires. Check both in the deployed app, which mounts the viewer
    as an embedded shell, and in a standalone viewer from `npx mokly serve`.
    `bindChromeZoom` in `packages/viewer/src/shell/canvas_chrome_zoom.ts`
    does this. Only happy-dom tests with synthetic gesture events cover it,
    and they run both orders of the second finger's `touchstart` and the
    `gesturestart`, because Apple's guide gives one order and the WebKit
    code that sends them is not open source.
  - Record each defect as a follow-up item, or fix it.
- **Impact if no action:** A layout, input or font defect that only
  WebKit or a real phone shows reaches readers unseen.
- **Needs:** The deployed site and app, a real iPhone, a real iPad, a real
  Android phone and a Mac with Safari.
- **Done when:** A dated result names the deployed site and app revisions,
  the devices and browsers, and each defect found with its item or fix.
- **Related:**
  - `plans/follow-ups/canvas-stage-state-under-phone-sheet.md`: the same
    cause, #488. On a phone, check whether the open panel sheet covers the
    stage's loading or failed state.
  - [inert-frame-hold-chromium-only.md](./inert-frame-hold-chromium-only.md): the same gap of browser engines, for the hold of a loading frame, in every tab, and of a frame in Inspect. Neither task depends on the other.
  - `plans/follow-ups/canvas-touch-pinch-over-frames.md`: the same class, a
    touch pinch in WebKit. Check it in the same iPad session.
  - `plans/follow-ups/shell-input-target-repeated.md`: how the chrome pinch
    chooses between the embedded root and the document, which the iPad and
    Mac check exercises.
  - `plans/follow-ups/unmarked-lists-lose-list-role.md`: a shared check. Its
    option D needs one VoiceOver check in Safari on a Mac, that each list of
    `@mokly/ui` without markers reads as a list. Run it in the Safari session
    of this task when both are open.
