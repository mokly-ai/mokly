# Publishing mockups link inside the catalogue

- **Severity:** Low. **Effort:** Medium (estimate). **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-10-30, from Milestone 6D finding 3 and final review finding 2 of the Milestone 7 review TODO in the deleted `plans/desktop-app-shell.md`, on the branch `calummoore/plans-skill-update`.
- **Location:** `docs/mockups/src/screens/product/viewer/unpublished-stage.tsx:18-33`, `docs/mockups/src/screens/product/viewer/switcher-screen.tsx:66-85` (`NoReferences`), `docs/mockups/src/screens/product/viewer/share-screen.tsx:152-164`, `docs/mockups/src/screens/product/action.tsx:106-120`, `docs/mockups/src/screens/product/page-parts.tsx:35-71` (`ExternalLink` and `SiteLink`) and `docs/protocol/cloud/product-mockups-viewer.md:73-74`.
- **Reason:** Each fix changes the link targets of three drawings that exist on `origin/main`, and that change needs the user's approval.
- **Checked:** 2026-10-31, at commit `f568853e`. The choice is still open. The three actions still draw the external glyph and still link inside the catalogue.
- **Category:** Mockup.

- **Terms:**
  - **Set up publishing:** The viewer action that sends an administrator to the site's publishing guide when a project has nothing published.
  - **External glyph:** The icon that marks an action that leaves the app.
- **Background:** Each of the three mockups links **Set up publishing** inside the catalogue. The stage and the switcher link it to `product/account/project-created/empty`. The Share panel links it to `product/account/project-created`. The mockup `Action` turns its `to` value into catalogue navigation (`action.tsx:106-120`), and it takes no external `href`. The action draws the external glyph. `docs/protocol/cloud/product-mockups-viewer.md:73-74` says that the action leaves the app for the site's CI setup guide. The product's action is a link to that guide, `site.publishFromCi` (`packages/app/src/screens/viewer/panel-host.tsx:63`, drawn at `packages/app/src/viewer/panels/switcher.tsx:157-164`).
- **Problem:** The drawings say that the action leaves the app, but their links stay inside the catalogue.
- **Impact if no action:** A reviewer who follows the mockup link reaches a screen that the product never opens from this action.
- **Root question:** How does a mockup draw an action that leaves the app?
- **Options:**
  - **B.** Keep the links. Effort: Small.
  - **A.** Remove the catalogue link from the three actions, and keep the glyph. Effort: Medium.
  - **D.** Do A or E, and add a policy check that rejects a catalogue link on an action with the external glyph. It is a new check. Effort: Medium.
  - **E.** Link the three actions to the site's CI setup guide with a real external `href` to the site origin fixture, `site.publishFromCi` in `docs/mockups/src/fixtures/site.ts`. Keep the glyph. `docs/protocol/cloud/mockup-links-and-flows.md:25` gives that form for public-site links. The mockup `Action` takes an `href` for this, as the app's `Action` does. The source did not record this option. Effort: Medium (estimate).
- **Left out:** Option C was not recorded in the source.
- **Wider fix:** D. The check stops the class in every mockup.
- **Previous examples:** None found.
- **Related:** `plans/follow-ups/switcher-rows-open-another-branch.md`: the same file. It changes the destinations of the ready branch rows of `docs/mockups/src/screens/product/viewer/switcher-screen.tsx`, and this item changes its Set up publishing link. The fixes do not conflict.
- **Recommendation:** E, with the check of D. E draws the destination that the product opens, in the form that `mockup-links-and-flows.md:25` gives for public-site links, so a reviewer who follows it reaches the guide. Other drawings already link that guide in this way (`docs/mockups/src/screens/product/viewer/publish-stage.tsx:70`). A, which the review recommended, leaves a drawn action that leads nowhere. D adds a new check, so it waits for the user too.
- **Action:** ask the user, because E replaces and A removes the link targets of three drawings that exist on `origin/main`, and D adds a new check. The user approves each change to work on `origin/main` and each new check.

Source: [the Milestone 7 review TODO](https://github.com/mokly-ai/mokly-cloud/blob/06320e4f484905567fa9e06bea1a87350b59abb3/plans/desktop-app-shell.md?plain=1#L734-L795) of the deleted plan.
