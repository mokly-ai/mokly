# Live presence and cursors

Status: Active. In progress on the branch `calummoore/live-presence-cursors-implementation-degj`, pull request #824 into `main`, opened on 2026-12-10 at Cal's request before the work is complete, so the plan stays until its last milestone TODOs are done. The merge into `main` waits for the items under "Needs an answer before merge" in the pull request description. The element inspection work merged into `main` as #808 on 2026-12-09, and Milestone 9 adds `canvas-pointer` to its frame wire version 6. The pull request cannot merge until Cal answers the follow-up item [frame-wire-release-rule-conflicts-with-presence-order](./follow-ups/frame-wire-release-rule-conflicts-with-presence-order.md). If Cal chooses its option A, `canvas-pointer` moves to frame wire version 7, after a release ships version 6. The live channel foundation merged into `main` as #704, so no milestone waits for it. Its contract is [Live channel](../docs/protocol/cloud/live-channel.md). The pull request that completes the work deletes this plan, as the `plans` skill says.

The viewer shows nobody else who looks at the same project. The Canvas
redesign of the site draws avatars in the viewer bar, live cursors with name
tags and the selections of agents, and marks each
drawing `status: "ahead" (presence)`. This change adds presence, live
cursors, following, and live selections on top of the [live channel](../docs/protocol/cloud/live-channel.md). Nothing that
these features send is stored.

The change does not build comments or agent sessions. Agents join presence
later with the `agent` participant kind. Where an agent session runs is the
follow-up item [agent-session-runtime](./follow-ups/agent-session-runtime.md).

## Decisions

- **Approach and scope, 2026-11-24, Cal.** The foundation plan records the
  choice of Rust, Postgres and Kubernetes, and its alternatives.
- **What a reader can do with other people, 2026-11-24, Cal: B, D and E.**
  - See who is here, on which screen, and their live cursors.
  - Follow a person: the reader's view moves with that person's screen, zoom
    and pan, until the reader moves.
  - Go to a person once: open the branch or pull request, the screen and the
    viewport that the person looks at, and keep the reader's own zoom and pan.
  - See the element that each person or agent has selected, as a box in their
    color with their name.
  - Left out: asking everyone to follow one person, because Cal did not
    choose it.
- **Cursors on a scrolled screen, 2026-11-24, Cal: document coordinates
  and a scroll report.** The probe sends the pointer as a point in the
  document, and it reports its own scroll position when that changes. The
  host turns a remote point into its own viewport and hides a cursor that
  falls outside it. Following uses the same scroll report. Alternatives:
  - A point in the frame's viewport. Left out: the cursor drifts when two
    readers scroll differently.
  - A point relative to the element under the pointer, by its instance key.
    Left out: it costs the most probe bytes and a measure request for each
    move, although it also holds when frame widths differ.
  - Drawing cursors inside the frame's document. Left out: served documents
    stay unmodified.
- **Split, 2026-11-24, Cal.** The shared foundation merges into `main` first.
  This plan builds on it.
- **Order with the element inspection work, 2026-12-08, Cal: element
  inspection merges first.** The element inspection work, on the branch
  `calummoore/json-data-views-mm0d`, also defines frame wire version 6. It
  merges into `main` first. This branch then adds `canvas-pointer` to that
  version 6, or to version 7 if a release ships that version 6 first. This
  replaces the version rule of the call of 2026-12-04, "`canvas-pointer`
  starts frame wire version 6". Reason: the adapting work stays on the
  smaller change, in the workspace that owns it. Alternatives:
  - Presence first: the element inspection work then moves its messages
    onto the version 6 that presence ships. Left out: the merge, which
    conflicts in 71 files, lands on the larger branch, in a workspace that
    this plan does not manage.
  - One combined version 6: this branch merges into the element inspection
    branch, and both ship in one version. Left out: it puts this work into a
    workspace that this plan does not manage.
- This plan replaces the follow-up item `viewer-live-presence`, which asked
  how the viewer learns who else looks at a project. Cal's answer is the
  real-time channel of that item's option B, built in Rust and Postgres.

### Design calls

My calls, 2026-11-24:

- **Cursors anchor to a frame.** A cursor names the full identity of the
  nearest frame: the publication, the entry path, the viewport, the color
  scheme, and the variant or use-case step. It adds a point in that frame.
  Readers zoom, pan and filter differently, so canvas coordinates would not
  match. A reader of another publication sees the person in presence but not
  the cursor. A touch pointer sends no cursor. Presence still shows.
  The point is in document coordinates, as the decision on scrolled screens
  says.
- **Frames forward the pointer.** A frame is a cross-origin document, so the
  host page gets no pointer moves over it. A new canvas input event,
  `canvas-pointer`, forwards the pointer position at most once for each
  animation frame, like `canvas-wheel`. It joins frame wire version 4 when
  version 4 has not shipped at Milestone 3. Otherwise it starts version 5.
  Version 4 already fills the subscription cap of ten event names in
  `packages/frame/src/probe/schema.ts`, so the cap rises with the new event.
- **Client event kinds.** `location` gives the publication and screen,
  `cursor` the frame anchor, `view` the zoom and pan, and `selection` the
  selected instance. `cursor` and `view` coalesce on the 50 ms tick of the
  foundation.
- **Presence expires by heartbeat.** Each replica sends the connections of
  each of its projects every 10 seconds. A remote connection without a
  heartbeat for 30 seconds leaves. A replica that gets the first connection
  of a project sends a sync request, and the others answer with a heartbeat
  at once. A resync also sends a sync request.
- **One person, many tabs.** Each socket is one connection with a random ID.
  The bar groups connections by user. A person's color comes from a hash of
  the user ID.
- **Participants have a kind.** A participant is a `person` or an `agent`.
  The site draws Claude and Codex beside people. This plan sends only
  `person`.
- **A click on an avatar opens a menu with Go to and Follow.** Go to is the
  one-time move. Follow first goes to the person, then keeps the view in step.
  The mockups check this.
- **Following stops when the reader moves.** A pan, a zoom, a click on
  another screen, or a key press stops it. The bar shows whom the reader
  follows, with a control to stop.
- **Following keeps the reader's own scroll inside a frame.** The viewer can
  set the zoom and the pan, but a host cannot scroll a cross-origin document
  to a point. The leader's cursor hides when it falls outside the reader's
  part of the screen.
- **Selections use the existing selection box.** The viewer draws each remote
  selection with the `CanvasSelection` part of `packages/ui`.

My calls, 2026-12-04:

- **`canvas-pointer` starts frame wire version 6.** This replaces the
  version clause of "Frames forward the pointer". Version 5 shipped in the
  v0.25.1 release with `canvas-scroll` and `canvas-press`, so a new event
  starts version 6. Version 5 raised the subscription cap from ten to 12
  names. Version 6 raises it by one for each event name that it adds: the
  pointer, and the scroll report when the scroll report is its own event.
  A version 6 adapter keeps a version 5 and a version 4 session for pages
  that a released Mokly built. Those sessions send no pointer, so the
  reader sees no cursor of that frame and presence still shows.
- **Milestones 6 to 8 do not wait.** The foundation merged as #704 on
  2026-12-04, so Milestone 6 depends on Milestone 2 only.

My calls after the mockups, 2026-12-04. The mockups showed each problem
below. The report is `.context/live-presence-cursors/reports/m1-mockups.md`.

- **A pointer between frames is an edge offset.** A point inside a frame
  stays a document point. A point outside its nearest frame goes as an
  offset from that frame's edge in screen pixels, and the reader clamps it
  to the gap on that side. The gap between frames keeps its screen size at
  every zoom, so a document point past the edge would land on the next
  frame at another zoom. Left out: hiding such pointers, because readers
  then lose every pointer in a gap, and a second anchor kind for sections,
  because sections differ between readers.
- **Presence keeps the publication readable.** While people show, History
  shows only its clock below 86rem, the follow chip stands beside the pill,
  and the compact bar shows one avatar and a count. The centred bar gives
  each pixel of the end slot from the centre twice, so the branch name was
  cut at 1280 pixels without these rules.
- **Eight people colours.** The palette gets four more people colours in
  both schemes, and a person's colour is a hash of the user ID over the
  eight. With four colours, every colour repeats among seven people. The
  reader's own account avatar keeps its colour, because the reader never
  sees their own cursor and the account avatar is outside this plan.
- **Catalogue rows take readers from the row record.** The `@mokly/ui`
  catalogue row draws a readers field before its changed mark, as it draws
  the changed mark from its record.
- **A remote selection is a form of `CanvasSelection`.** The part takes a
  person's name, colour and kind. A remote outline sits 3 pixels outside
  the element, with the name at the top right and no handles, so the
  reader's own selection does not hide it. Each further person on one
  element gets an outline 3 pixels further out, and one tag lists every
  name. The tag hides below 60% zoom, like the other frame tags.
- **The menu, Go to and Follow use the person's most recently active
  tab.** That is the connection that sent the person's last `location`,
  `cursor` or `view` event. It is where the person looks now.
- **Follow stops when the leader leaves or expires, and pauses during a
  reconnect.** It resumes when the reader's channel opens again and the
  leader is still present. Otherwise the follow chip would show a follow
  whose view no longer moves.
- **A tag flips against the visible canvas.** A pointer's tag moves to the
  left of the pointer near the edge of the canvas part between the
  floating panels, not the canvas's own edge, so a panel does not cut it.
- **A presence avatar shows two letters with a 3 pixel overlap,** as the
  product's account avatar does.
- **A presence avatar takes its letters by the account avatar's rule,
  2026-12-04:** the first letter of each of the first two words, so "Sam"
  gives `S`. This narrows the call above, which the drawings had read as two
  letters of a one-word name. The site's one letter with a 6 pixel
  overlap would make the stack differ from the reader's own avatar.
- **A name can show twice.** A selection keeps its tag while its owner's
  pointer rests on it. Hiding it adds logic for little gain.
- **The bar shows a reconnect after the first retry fails,** so a short
  network drop does not make the stack flash.
- **The presence drawings name a pending app owner.** The app-parity check
  names `screens/viewer/presence.tsx` until Milestone 7 names the real app
  files.

My calls in the protocol docs, 2026-12-04. The docs implementor proposed
them, and the report is `.context/live-presence-cursors/reports/m2-docs.md`.

- **Each socket is a connection with a random UUID.** The server adds the
  sender's `connection` to each presence event and forwards only the fields
  of the contract, so a reader cannot pose as another socket.
- **The hub keeps the last `location`, `view` and `selection` of each
  connection in memory.** A new reader and a new follower then see each
  person's state at once. `cursor` is not kept. Nothing is stored.
- **The server sends the whole list on open and after `resync`, then `join`
  and `leave`.** Whole lists on each change would send every entry to every
  socket. The 4 KiB limit stays on client events only, because it guards the
  server against its clients.
- **The list leaves out the receiving socket and holds the reader's other
  tabs.** The app shows nothing of the reader's own tabs.
- **Presence sends the part of a default display name before the `@`.**
  A new account starts with its email as the display name, and only
  workspace owners and admins read emails. So while the display name
  equals the email, the participant `name` holds only the part before the
  `@`. Comments are not built yet, so presence would be the first surface
  that shows that email to every member. Changing the stored default for
  new accounts is the wider fix. It changes a platform requirement, so it is
  the follow-up item `display-name-defaults-to-email`, which needs Cal.
- **The client sends nothing again after `resync`.** Its replica keeps its
  state and relays it in each heartbeat, so a resend recovers nothing. This
  replaces my earlier call that it sends its state again.
- **One `canvas-pointer` event carries the pointer and the scroll
  position.** The host needs the scroll of every frame also while its own
  pointer is elsewhere, and one event name costs the fewest probe bytes.
  The subscription cap becomes 13.
- **`view` names the frame nearest the stage centre and the point of that
  frame under the centre.** This replaces a canvas point at the stage
  centre, because section gaps are fixed tracks and the compact layout and
  the local scheme toggles change the layout between readers.
- **A compared frame, an earlier page and a failed frame take no part in
  pointers.** A point in a compared frame names no one document.
- **The app sends at most 30 `cursor` and 30 `view` events a second.** Two
  kinds at 60 Hz would reach the 120 messages a second of the live channel.
- **Follow stops on a view move that the viewer reports as the reader's own
  or on the reader's own navigation.** A canvas key that moves the view
  stops it. Search and Escape do not.
- **A tab sends its `location` again when it becomes visible, 2026-12-04.**
  A tab that hides sends a null `cursor`, which counts as activity, so a
  hidden tab could become the person's place. Sending the place again on
  visibility makes the visible tab the most recent one.
- **Every project page holds presence, 2026-12-04.** A layout route of the
  project holds the presence of the project, so the settings and setup
  pages keep the reader present, with no place.
- **The contract names the colour hash, 2026-12-04,** so a second client
  draws the same colour for a person.
- **A view key, not any key, stops Follow, 2026-12-04.** This replaces the
  "key press" of the call "Following stops when the reader moves". A canvas
  key that moves the view stops Follow. Search and Escape do not.
- **A reader's own move wins over a host view in the same frame,
  2026-12-04.** While a reader move waits for its report, `setStageView`
  does nothing, so Follow stops and the reader keeps the view. Review
  finding 2.
- **Follow pauses for any absence of the person, 2026-12-04.** This
  replaces the call that Follow stops when the leader leaves or expires.
  Follow pauses when the reader's list holds no connection of the person,
  resumes when one appears, and stops after the 30-second expiry. A
  reconnect of either side then keeps Follow. Review finding 101.
- **Go to keeps the reader's own zoom and pan, 2026-12-04,** as Cal decided
  on 2026-11-24. The contract text that let Go to open in Fit was wrong. The
  view is kept where the destination shows the reader's frame, and another
  layout opens in Fit. Review finding 204.
- **A hidden tab sends nothing that counts as activity, 2026-12-04.** A null
  cursor is not activity, and a hidden tab keeps its place changes until it
  shows, so a hidden follower does not take the person's place. Review
  finding 205.
- **Ending a viewer ends its reports, 2026-12-04.** The viewer reports null
  for its selection, view and pointer when it unmounts. Review finding 202.
- **A drawn row without a drawn outcome has no link and no role,
  2026-12-04.** The interactive-role policy of the cloud mockups gives the
  `menuitem` role only to an anchor with an address or a registered
  control, so a people row or a menu item whose outcome no drawing shows
  keeps the row's look with neither. The parity gap that this leaves is
  the follow-up item `parity-skips-presence-menu-rows`.
- **Such a row keeps the default cursor, and the drawn opening mark yields
  to real focus, 2026-12-05.** A drawn row that leads nowhere shows no
  pointer, and a drawn menu marks its first row only while no row of it holds
  real focus. Review findings 706 and the new problem of its check.
- **A frame takes part in pointers when its mount reports the pointer,
  2026-12-05.** This replaces the "earlier page" clause of the call "A
  compared frame, an earlier page and a failed frame take no part in
  pointers". A same-origin mount runs the package's current probe in any
  page, so it reports the pointer whatever release built the page. A
  cross-origin mount of a version 5 or 4 probe reports none. Review finding 407.
- **A person keeps their place in the bar for 30 seconds of absence,
  2026-12-05.** This narrows the call that the bar shows people in the order
  of arrival. A connection of the same user that joins within the 30-second
  expiry gives the person their old place back, so a reconnect or the close
  of one tab does not reorder the bar. Review finding 606.
- **Go to restores the view only where the stage shows its frame,
  2026-12-05.** `setStageView` takes an exact-frame option. Go to asks for
  it, and Follow keeps the zoom-only fallback. Review finding 605.
- **Rule for these calls, 2026-12-04.** A call that changes a rule which this
  branch wrote from an earlier call of mine, and which no recorded decision
  of Cal covers, is my own call. So is an addition to an API that this branch
  adds and no release has, or an additive prop of a published package. A
  change to a rule on `origin/main`, to released behaviour of a published
  package, or to a check waits for Cal. Refined 2026-12-05.
- **New pages hold the overflow.** `mokly-viewer-presence.md` and
  `mokly-frame-probe-wire-v6.md` exist because their parent pages are at the
  250-line cap. The merge of 2026-12-09 adds
  `mokly-frame-canvas-pointer-focus.md` and
  `mokly-shell-canvas-inventory-presence.md` for the same reason.
- **Each frame wire version keeps one full event list, 2026-12-09.** The merge
  of `main` keeps this branch's lists, chosen by `subscriptionNames`, in place
  of `main`'s list of the names that version 5 adds. Version 6 has 13 names,
  version 5 has 12 and version 4 has 10. Reason: one model for the probe's
  check, both adapters and the tests, with no second additive list.
- **The stage selection report follows the selection that the shown tab
  draws, 2026-12-09.** Since the merge, an entry opens on Browse, which draws
  a selected frame. The report follows `drawnSelection`, and remote
  selections still draw only in Inspect, as `mokly-viewer-presence.md`
  says. The follow-up item `presence-rules-lack-browse-tab` asks Cal for the
  rule of each tab.
- **A view that Go to or Follow sets is the host's, 2026-12-09.** Since the
  merge, a `CanvasView` says who placed it. A view that `setStageView` sets
  is placed by the host, unless the reader placed the view before, as for
  `main`'s other host moves. So it does not carry to the next entry as the
  reader's. A `panBy` with `"host"`, such as `main`'s sheet pan, is a layout
  move and not a reader move.
- **The Browse tab of the presence drawings opens the overview,
  2026-12-09.** The three presence pages of the design catalogue take the
  Browse tab target of `main`'s other Welcome pages in Inspect.
- **The cloud bar keeps the app's own people controls, 2026-12-10.** The
  app draws the avatar stack, the person menu and the Follow chip with its
  own registered controls, as the drawings do. The `@mokly/ui` parts
  `AvatarStack`, `AvatarMenu` and `FollowBar` serve other viewer hosts.
  Reason: `docs/protocol/cloud/repository-typescript.md` line 36 keeps
  `@mokly/viewer` as the app's only direct Mokly dependency, and this call
  changes no user choice, so it is a design call under the outcome rules
  of 2026-12-09. Alternatives: `@mokly/ui` as a direct dependency of the
  app, or the parts exported from `@mokly/viewer`; both change that rule.
- **A reloaded frame needs no change of its own, 2026-12-10.** The rule
  "Later Loads" of `docs/protocol/mokly-frame-mount-lifecycle.md`, which
  the merge of `main` brought, ends the viewer's session of a frame at a
  later load. The two-replica smoke test of 2026-12-09 showed that the
  remote cursors, the outlines and the reader's shared pointer of that
  frame then stop, with no failure line. So the follow-up item
  `reloaded-frame-keeps-pointer-session` is closed with no change, and
  the items that named it now name the merged load watch.

Contract owners:

- A new protocol doc, `docs/protocol/cloud/live-presence.md`.
- [Frame canvas input](../docs/protocol/mokly-frame-canvas-input.md) and the
  [frame probe wire](../docs/protocol/mokly-frame-probe-wire.md).
- [Embeddable viewer API](../docs/protocol/mokly-viewer-api.md).
- The [`mkc-api` README](../crates/mkc-api/README.md) and the
  [architecture doc](../docs/architecture/cloud.md).

## Milestone 1: Mockups

Tags: mockup

Depends on: none

The cloud viewer bar, the catalogue rows and the canvas stage show other
people. Draw every state: alone, two people, many people, following, a
reconnect, and a touch screen.

- [x] Draw the avatar stack in the cloud viewer bar, with overflow, and its
      menu with Go to and Follow, in `docs/mockups/src/screens/product/viewer/`.
- [x] Draw the follow state in the bar, with the control that stops it.
- [x] Draw the readers of each catalogue row.
- [x] Draw remote cursors with name tags and remote selection boxes on the
      canvas stage, over a frame and between frames, in the design mockups
      under `examples/basic/specs/design`.
- [x] Run the mockup checks named in `AGENTS.md` and in
      `docs/mockups/README.md`. Smoke-test the changed pages.
- [x] Update the design and the TODOs of this plan for each problem that the
      mockups show.

Evidence: `.context/live-presence-cursors/reports/m1-mockups.md` and `.context/live-presence-cursors/m1/`.

## Milestone 2: Documentation and protocol

Depends on: 1

- [x] Write `docs/protocol/cloud/live-presence.md` with a status line: the
      client event kinds, presence expiry, Go to, Follow and selections.
- [x] Add `canvas-pointer`, its coordinates, the scroll report
      and the raised subscription cap to the frame canvas input and wire docs.
- [x] Add the pointer callback, the remote cursor, reader and selection
      props, and the view controls for following to the viewer API doc.
- [x] Add presence to `docs/architecture/cloud.md`.

Evidence: `.context/live-presence-cursors/reports/m2-docs.md`.

## Milestone 3: Frame pointer input

Depends on: 2

- [x] Forward `canvas-pointer` from the probe and the same-origin adapter in
      `packages/frame`, within the probe's 13,312-byte budget, in the
      document coordinates, and add the scroll report.
- [x] Raise the subscription cap of 12 event names in the probe, in the
      host check and in the wire doc, as wire version 6.
- [x] Change the frame probe wire envelope row of
      `docs/protocol/mokly-format-versions.md` to version 6.

Evidence: `.context/live-presence-cursors/reports/m3-frame.md`.

## Milestone 4: Viewer API

Depends on: 3

- [x] Give the viewer an `onStagePointer` callback with the frame anchor, or
      null when the pointer leaves the stage.
- [x] Let a host read and set the canvas zoom and pan, and get an event when
      the reader moves the view.
- [x] Give the viewer an `onStageSelectionChange` callback with the canvas
      selection, or null when nothing is selected.

Evidence: `.context/live-presence-cursors/reports/m4-viewer-api.md`.

## Milestone 4a: People colour mockups

Tags: mockup

Depends on: 1

The design call of eight people colours came after the presence drawings,
which draw four.

- [x] Draw the eight people colours in both schemes in the presence drawings
      of `docs/mockups` and `examples/basic/specs/design`, and say eight in
      `docs/protocol/cloud/product-mockups-viewer-presence.md`.
- [x] Run the mockup checks named in `AGENTS.md` and in
      `docs/mockups/README.md`. Smoke-test the changed pages.

Evidence: `.context/live-presence-cursors/reports/m5-ui.md`.

## Milestone 5: Viewer components

Tags: ui

Depends on: 1, 4, 4a

- [x] Add the cursor, avatar stack, avatar menu and follow bar components to
      `packages/ui`.
- [x] Add the four more people colours to the palette, and run
      `npm run palette:generate`.
- [x] Add a readers field to the catalogue row record, drawn before the
      changed mark.
- [x] Add the person's name, colour and kind to `CanvasSelection`, with the
      outline 3 pixels outside the element and one more 3 pixels for each
      further person.
- [x] Flip a cursor's tag against the visible canvas between the floating
      panels.
- [x] Render the remote cursor, reader and selection props in
      `packages/viewer`.

Evidence: `.context/live-presence-cursors/reports/m5-ui.md`.

## Milestone 6: Presence in the hub

Depends on: 2

- [x] Add the participant kind, presence, the heartbeat, the expiry and the
      sync request to `mkc-live`.
- [x] Add the `location`, `cursor`, `view` and `selection` client event
      kinds.
- [x] Test presence across two hubs on the test Postgres, with expiry after a
      lost replica.

Evidence: `.context/live-presence-cursors/reports/m6-hub.md`.

## Milestone 7: App presence

Tags: ui

Depends on: 5, 6

- [x] Send location, cursor, view and selection events from `packages/app`,
      at most one cursor and one view for each animation frame and 30 of
      each in a second.
- [x] Pass presence, cursors and selections to the viewer, and the avatar
      stack to the bar slot.
- [x] Add Go to and Follow, with the stop rules.
- [x] Keep the publication readable in the bar while people show: History
      shows only its clock below 86rem, the follow chip stands beside the
      pill, and the compact bar shows one avatar and a count.
- [x] Replace the pending app owner `screens/viewer/presence.tsx` of the
      presence drawings in `docs/mockups/src/_tests_/owners/viewer-presence.ts`
      with the real app files.
- [x] Remove `status: "ahead" (presence)` from each drawing that the product
      now matches, in the site and its mockups.

Evidence: `.context/live-presence-cursors/reports/m7-app.md`.

## Milestone 8: Verification, commit, review, and pull request

Depends on: every other milestone

- [ ] Smoke-test two browsers on a preview with two API replicas: presence,
      cursors, Go to, Follow and selections.
- [x] Run the targeted tests and the complete gate named in `AGENTS.md`.
- [x] Commit with Conventional Commits and push the branch.
- [x] Review the complete local diff against `origin/main` with the
      `implementation-review` skill after the push. Report the findings,
      then apply the fix rule: fix the `fix now` findings, record
      follow-up items under `plans/follow-ups/` for the rest, re-review
      once, and report.
      Evidence: the gate passed every suite on `8ce877448`, with the
      `cloud-desktop` flake of `desktop-frame-loads-before-scripts-allowed`
      passing on its rerun: `.context/live-presence-cursors/reports/gate-2.md`
      and `.context/live-presence-cursors/cloud-suites/`. The review findings
      are in `.context/reviews/calummoore/live-presence-cursors-implementation-degj/findings.md`.
      A local smoke test with two API replicas passed:
      `.context/live-presence-cursors/reports/smoke.md`. The preview run waits
      for the pull request, which opens a preview environment.
- [ ] Delete this plan when the `plans` skill says, under "Deleting the
      plan".
- [x] Open the pull request. Its description gives the decisions and the
      design calls of this plan with their dates, a permalink to this plan,
      and the follow-up items that the change adds.
      Evidence: #824, opened ready on 2026-12-10. The plan stays, because
      the preview smoke test above is open.

## Milestone 9: Frame pointer input on the element inspection wire

Depends on: 3, and the merge of the element inspection work into `main`

The decision of 2026-12-08 merges the element inspection work first. Its
frame wire version 6 replaces the version 6 of Milestone 3.

The pull request cannot merge until Cal answers the follow-up item
[frame-wire-release-rule-conflicts-with-presence-order](./follow-ups/frame-wire-release-rule-conflicts-with-presence-order.md).
The rule of `docs/protocol/mokly-format-versions.md` that it names makes a
later change of the frame messages in a release window wait for the next
window. If Cal chooses its option A, `canvas-pointer` moves to frame wire
version 7, after a release ships version 6.

- [x] Merge `main` into this branch with the `git-merge` skill, after the
      element inspection work merges.
      Evidence: merge commit `775386396` of `main` at `f3dadbacb` (#808).
      The justification of each resolution that is not a plain union is in
      `.context/live-presence-cursors/m9/merge-decisions-frame.md`,
      `merge-decisions-ui.md` and `merge-decisions-docs.md`. The merge
      audit reports are `audit-code-report.md` and `audit-plans-report.md`
      in the same folder. Copy the justifications into the pull request
      description when it opens.
- [x] Add `canvas-pointer` and its scroll report to the frame wire version
      that the element inspection work ships: its version 6, or version 7
      when a release ships that version 6 first. Keep the probe within its
      budget, and keep the sessions of earlier versions.
      Evidence: no release shipped version 6, so `canvas-pointer` joins it,
      with 13 event names. The merged probe measured 19,249 bytes, and the
      budget rule of `docs/protocol/mokly-frame-probe.md` raised the budget
      from 18,688 to 19,456 bytes.
- [x] Restate the frame canvas input page, the wire pages and the format
      version rows for that version, and remove the status line of
      `docs/protocol/mokly-frame-probe-wire-v6.md`.
- [x] Run the frame, viewer and app checks, the two-browser smoke test and
      the complete gate again on the merged tree.
      Evidence: the CI of pull request #824 at `34d527bb9` passed every run,
      the complete gate included:
      https://github.com/mokly-ai/mokly/actions/runs/48452506126. Before
      that, at `5465f4cca`: the frame, viewer and app checks
      passed, and the two-replica smoke test passed all 15 checks
      (`.context/live-presence-cursors/reports/smoke-m9.md`). Of the complete
      gate, run suite by suite, 18 suites passed. The browser suite passed all
      1,021 cases twice, but its global teardown failed both times with the
      Serve stop failure of
      `plans/follow-ups/flaky-example-serve-stop-git-revision.md`. The logs
      are in `.context/live-presence-cursors/m9/gate/`.

## Post-merge follow-up (non-blocking)

- [ ] Smoke-test presence in production with two people.
