# Project visibility on create

Status: Active. [PR #817](https://github.com/mokly-ai/mokly/pull/817) is
open. The plan came back on 2026-12-09 for Milestones 10 to 13. The pull
request deletes it again when that work is done, as the `plans` skill says.

Mokly Cloud creates a project on the repository step, `/:workspace/-/new`, and
on the CLI form, `/:workspace/-/new/cli`. Today the reader does not choose the
visibility of the new project. A Free workspace creates it public, and the
step says "Projects are public on the free plan." A Team workspace creates it
private. The create-project API has no visibility input.

Cal asked on 2026-12-03 for the reader to choose public or private on the
repository step. When the choice is private and the workspace is on Free, the
Billing pane opens in the settings dialog over the step. That request is the
user decision that changes the rule "there is no visibility input on create"
in [Billing plan gates](../docs/protocol/cloud/billing-plan-gates.md#plan-gated-writes).

The approach:

- The create-project API takes an optional `visibility` on both of its input
  forms. Without it, the plan default stays: private on Team, public on Free.
  A `private` input on Free is refused with the existing `plan-required`
  reason and `feature: "private-projects"`. A `public` input on Team is
  accepted.
- The step draws a Public and Private choice above **Create project**. The
  choice starts at the plan default. A line under it says who can open the
  project's publications, with the sentences of the visibility modal.
- On Free, an owner who chooses Private gets the Billing pane of the settings
  dialog, as decision 3 decides. On a wide screen, the pane opens over the
  step with the `?settings=billing` query, as the repository field already
  opens the `github` pane. On a compact screen, the settings dialog replaces
  the step with the full-screen Billing route. So the step keeps its answers
  in session storage for every option of decision 1. When the pane reads
  Team, `useReconcilePlan` refreshes the workspace. The reader then presses
  **Create project**, and the step creates the project private.

The change does not cover the visibility modal of the Project pane, which
already gates a change to private. It does not change the plans, the prices or
Checkout itself, except as decision 1 decides.

Design calls, made by the agent on 2026-12-03:

- The choice is the `@firna/ui` segmented control, through the app's wrapper
  in `packages/app/src/components/controls.tsx`. No new control is made. The
  README of the app says to check `@firna/ui` first.
- The choice replaces "Projects are public on the free plan." on the step,
  because the choice and its line say the same fact. The Workspace pane keeps
  the sentence, because it stays true: Free still creates only public
  projects.
- The API keeps the plan default when `visibility` is absent, so the existing
  callers, such as scripts and tests that create projects, keep working.
- The step keeps its answers in session storage for the tab, the workspace
  and the account, restores them when it opens, and clears them when it
  creates the project. Without this, the compact hand-over loses them on
  every option of decision 1. The review fix round of 2026-12-03 added the
  account.

The design of decision 1 E, made by the agent on 2026-12-03:

- The step and the CLI form each keep a draft in session storage, keyed by
  the form, the workspace and the account: the repository, the config path,
  the slug when the reader edited it, and the visibility that the form shows.
  Each form restores its draft when it opens and removes it when it creates
  the project. The review fix round of 2026-12-03 added the account to the
  key, as the Milestone 4 calls below say.
- When the settings dialog opens the `billing` pane over a page, the app
  records that page in session storage: the workspace, the page's path and
  its query without the dialog's and Checkout's keys, and an expiry one hour
  later, the life of a stored Checkout request. A later open overwrites the
  record. On a compact screen, the record is made before the dialog replaces
  the page with the full-screen Billing route.
- A Checkout landing, success or cancelled, for the workspace of a live record
  uses the record once and removes it. On a wide screen, the hand-over goes to
  the recorded page with the pane open and the landing's query, so the pane
  confirms the plan over the step. On a compact screen, the full-screen pane
  confirms the plan as today. Once a read reports Team, or at once for a
  cancelled landing, the app replaces the address with the recorded page. A
  delayed or failed confirmation keeps the pane, because `web-app.md` says a
  successful return never falls through to a second Upgrade offer. The docs
  implementor made this call on 2026-12-03.
- The record is made each time the Billing pane opens over a product page,
  also when the reader switches to Billing inside the open dialog. The draft
  also survives a reload, because it lives in the tab.
- Without a live record, the landing behaves as today. The API still builds
  every return address.
- The record also keeps the dialog's own keys of the address, such as
  `settingsProject`, beside the page. The app splits the query with the
  dialog's key set, so no code names `settingsProject` for this. On a wide
  screen, the landing puts those keys back on the page, then sets the
  landing's pane and query. So Billing confirms the workspace whose Checkout
  ended, also over a page that names it only through the dialog's project,
  such as Create a workspace. The compact return still goes to the page
  without the dialog's keys. The implementor of the review fix round made
  this call on 2026-12-04. This was review finding 14.

Design calls of Milestone 4, made by its implementor on 2026-12-03:

- One shared `visibility-choice.tsx` draws the choice, its lines and its plan
  consequence for both forms. The owner table of the mockup parity test names
  that file for each drawing of the two forms.
- The draft keeps the visibility that the form shows. Milestone 4 first kept
  the visibility only once the reader chose it. The review fix round of
  2026-12-03 changed this, because a restored form could then switch from
  Private to Public after the plan changed. This was review finding 5.
- The draft's key names the form, the workspace and the account. Milestone 4
  keyed it by the form and the workspace only. The review fix round of
  2026-12-03 added the account, so that another account that signs in on the
  same tab does not open the answers. This was review finding 13. The draft
  survives sign-out.
- A recorded page counts only when `validateReturnTo` keeps it unchanged. So
  a record that changed outside the app leads nowhere else.
- On a compact screen, a success landing returns to the recorded page once
  the workspace read reports Team. `useReconcilePlan` refreshes that read when
  the Billing read reports Team.
- The dialog records the page again each time the query changes while the
  Billing pane is open, so the record's hour starts again.
- The repository step's wait draws the visibility that the form will show
  once the workspace is read, such as Private on Team. Before that read, it
  draws the free plan's Public.
- The browser test of the wide Checkout landing creates a CLI project first.
  A landing without a record then goes to that project, so the test proves
  that the record brings the reader back to the step.

The design of decision 4 B and the Checkout record, made by the agent on
2026-12-08:

- Two records replace the one record of decision 1 E. The opening record is
  the page beneath the Billing pane: the workspace, the page with its own
  query, the dialog's keys beside it, and an expiry one hour later. The
  dialog makes it each time the Billing pane opens over a product page, as
  today. The Checkout record is made when the reader starts Checkout from the
  pane. It copies the page beneath this visit of the pane, or holds no page
  when the pane was not opened over one.
- The compact Billing route's back control returns to the page of the opening
  record when this visit of the route came from that page. A visit that the
  settings index or a typed link opens keeps the back control to the settings
  index. The mockup milestone draws the control and its label.
- A Checkout landing for the workspace of a live Checkout record uses its page
  and keeps the record until the return ends: on a wide screen when the pane
  removes the landing from the address, and on a compact screen when it
  returns to the page. So a reload or a change of width during the
  confirmation keeps the page. A landing never makes a Checkout record, and a
  Checkout from the compact settings index returns to no older page.
- The docs implementor's calls of 2026-12-08: the Checkout record and the
  landing rule live in `billing-subscriptions.md`, so `settings-dialog.md`
  stays under its cap. The way back to the page undoes the history entry
  with `back()`, as Close already does. Decision 4 B and the per-Checkout
  record are stated as decisions in force beside their rules.
  `folio-viewer.md` and `product-accounts-and-roles.md` changed too, because
  a sentence and a link went stale.
- A compact Checkout landing whose Checkout record holds a page also goes
  back to that page while its confirmation waits. Decision 4 B says the route
  returns to the page that the pane was opened over, and the landing's pane
  was opened over that page. The agent's call of 2026-12-08: the first wording
  of this design said "came from that page", which was narrower than the
  decision.
- A compact Billing route that widens before Checkout opens the dialog over
  the project's viewer or the workspace's default page, as on `main`. Cal
  decides in `plans/follow-ups/widened-billing-route-loses-its-page.md`
  whether it opens over the opening record's page instead.
- Cal's answer B of 2026-12-09 replaces the call above: a compact Billing
  route that came from a page and widens before Checkout opens the dialog
  over the opening record's page, with the dialog's recorded keys, as a
  Checkout landing does. Milestone 9 builds it and deletes that follow-up
  item.
- The Milestone 8 implementor's calls of 2026-12-08:
  - The opening record also keeps the history entry that the dialog is drawn
    on: the id that the router keeps in the entry. A replace, a reload and a
    traversal back to the entry keep that id, and the router gives each entry
    that it pushes a new one. The compact hand-over replaces the page on the
    same entry, so the route's visit came from the page exactly when the
    reader is on that entry, at the route's address, or at the page's own
    address while the router still moves to the route. A visit that the
    settings index pushes has another entry, and a typed address has none
    until the router writes one. So the two visits are told apart without a
    new address key.
  - The control that opens the dialog over a page names the page by its
    title, the setup form's or the project's name, and the opening record
    keeps it. A later record of the same page keeps the title after a reload.
    A page that no control named, such as one reached by a typed address with
    the dialog's query, keeps the way back to the settings index, because the
    bar names where it leads.
  - The Checkout record is made in the step that sends the reader to
    Checkout, only when the tab leaves or the desktop window opens Checkout
    in the system browser. The window's record lapses.
  - The route reads both records once, as it opens, so its bar stays the same
    while the route reads its scope and while it leaves. The way back undoes
    the entry that the page's control pushed when this document pushed it,
    and otherwise replaces the route with the page. A landing's way back
    replaces the landing and ends its return.
- The Milestone 9 implementor's calls of 2026-12-09:
  - The wide hand-over takes the page of a visit that came from a page, from
    the opening record, also when the page has no known title. The title
    only names the compact bar's way back, and the hand-over needs only the
    address. So a page that a typed address opened with the dialog's query
    also gets the dialog back over it when the route widens.
  - A Checkout landing never takes the opening record's page. A landing
    whose Checkout record holds no page still hands over to the project's
    viewer or the workspace's destination, because a Checkout from the
    compact settings index returns to no older page.
  - The browser test of the widened route opens Billing from the CLI form of
    a new workspace with no project and no installation. The CLI form is
    never a workspace's destination, so the old hand-over lands on the
    install step, and the test needs no project first and no GitHub
    installation. The test of the way back to the CLI form shares that walk.
  - The index test leaves Stripe without a landing by opening the settings
    index in the same tab, as review finding 25 A says.
  - `settings-dialog.md` states the widened route in the URL grammar
    paragraph, with a decision line whose reason comes from the impact that
    the follow-up item gave. `product-navigation.md` gets a row in its
    resolution table, because `settings-dialog.md` names that table as the
    complete table of terminal destinations. `web-product-shell.md` stays as
    it is, because it says only that a wide route redirects onto the page the
    reader would be on.

- [Billing plan gates](../docs/protocol/cloud/billing-plan-gates.md).
- [Billing](../docs/protocol/cloud/billing.md).
- [Billing subscriptions](../docs/protocol/cloud/billing-subscriptions.md).
- [Platform model](../docs/protocol/cloud/platform-model.md).
- [Product accounts and roles](../docs/protocol/cloud/product-accounts-and-roles.md).
- [Product mockups: account](../docs/protocol/cloud/product-mockups-account.md).
- [REST API](../docs/protocol/cloud/rest-api.md).
- [Settings dialog](../docs/protocol/cloud/settings-dialog.md).
- [Settings dialog mockups](../docs/protocol/cloud/settings-mockups.md) and
  [Product mockups: settings](../docs/protocol/cloud/product-mockups-settings.md).
- [Web product shell](../docs/protocol/cloud/web-product-shell.md) and
  [Product navigation](../docs/protocol/cloud/product-navigation.md).
- The [app README](../packages/app/README.md) and the
  [account entry guide](../packages/app/account-entry.md).

## Decisions

Cal answered each decision on 2026-12-03: decision 1 **E**, decision 2
**B**, decision 3 **D**. The options check of the same day added options and
changed the recommendations of decisions 1 and 3 before Cal answered. Its
report is in `.context/project-visibility-on-create/options-check-report.md`.

- Decision 1, **E**: the step keeps its answers in session storage, and the
  app records the page beneath the Billing pane when the pane opens. The
  Checkout landing returns to that page with the pane open. The API still
  builds every return address.
- Decision 2, **B**: the repository step and the CLI form both offer the
  choice, with the same control and the same upgrade flow.
- Decision 3, **D**: on Free, choosing Private shows "Private projects are on
  Team" through `PlanConsequence`. An owner gets **Open billing**. Every other
  reader gets "Ask an owner to upgrade to Team." **Create project** stays
  disabled while Private is chosen, until the plan is Team.

Cal answered decision 4 on 2026-12-08: **B**. On the same day Cal answered
three follow-up decisions that the review raised:

- Decision 4, **B**: on a compact screen, the full-screen Billing route's back
  control returns to the page that the Billing pane was opened over.
- A Checkout landing is not tied to its own Checkout, **C**: one record for
  each Checkout, made when Checkout starts and kept until the return ends.
  This branch applies it with decision 4, because both use the same record.
  It also fixes review findings 7 and 8, so their follow-up item goes.
- The GitHub accounts mockup over the step, **A**, and the mockup check of
  empty and loading pages, **C**. Both concern code that is already on
  `main`, so their follow-up items record the answers, and a separate branch
  applies them.

Cal answered five more items on 2026-12-09:

- The widened compact Billing route, **B**: when the window widens, the dialog
  opens over the opening record's page. This branch applies it in Milestone 9,
  because it changes the opening record that this branch adds.
- A page with no known title, **A**: the way back keeps **Settings**, and
  `settings-dialog.md` says so in one sentence. Milestone 9 adds it.
- The test of a Checkout from the compact settings index, **A**: a third
  review fix round makes the existing test start an older Checkout first.
  Milestone 9 applies it.
- A later account can see a private project's name, **B**: a follow-up item
  records the direct fix for after the merge. Cal chose the follow-up over a
  third-round fix, so the third round holds the test and not this fix.
- A delayed Checkout can offer Upgrade again, **E**: Billing keeps
  `checkout=success` until a Team read on both widths, and Close removes it. A
  follow-up branch applies it after the direct fix of the private name.

### 1. The upgrade loses the step's answers

- **Severity:** Medium. **Effort:** Medium.
- **Source:** Design.
- **Category:** Product bug.
- **Location:** `crates/mkc-api/src/billing/checkout.rs:182`.
- **Terms:**
  - **Checkout:** Stripe's hosted payment page. The Billing pane's
    **Upgrade to Team** sends the reader there in the same tab.
  - **Success address:** the app address that Stripe opens after a payment,
    `/{workspaceSlug}/-/settings/billing?checkout=success`. The API builds it.
  - **Hand-over:** on a wide screen, the full-screen settings route moves the
    reader to the last project, or to the step for a workspace with no
    project, with the pane open over it.
- **Background:** After a payment, Stripe opens the success address, and the
  Billing pane waits for the webhook to confirm Team. The protocol says that
  the API builds every return address and the client never sends one. The
  desktop app opens Checkout in the system browser, so its window stays on
  the step. On a compact screen, opening the pane already leaves the step.
- **Problem:** In the browser, the reader who upgrades from the step loses
  the repository, the config path, the slug and the Private choice. A
  workspace that has projects lands on its last project, not on the step.
- **Impact if no action:** The reader must find the setup step again and
  fill in the form again after paying. The flow that asked for the upgrade
  does not finish.
- **Root question:** How does a reader who leaves the step to upgrade come
  back to the same step with the same answers, paid or not?
- **Options:**
  - **A.** Change nothing more than the design call. The answers survive in
    session storage, and the reader lands where the hand-over sends the
    reader. Effort: Small.
  - **B.** Open Checkout in a new browser tab from the step. The step's tab
    keeps its answers and reads the plan again on focus. Focus reads run only
    in the desktop shell today, so the browser needs a new one. A popup
    blocker can stop the tab. Effort: Small.
  - **C.** Checkout takes an optional app path to return to, and the API
    accepts only a path on the app origin. It changes the rule that the
    client never sends a return address. A stored Checkout request is reused
    for an hour with its first address, so a second press can lose the path.
    Effort: Medium.
  - **D.** Answers in session storage only. The return and the hand-over stay
    as they are. A workspace with no project comes back to a filled step with
    the pane confirming Team. A workspace with projects comes back to its last
    project. Effort: Medium.
  - **E.** D, and the app records the page beneath the pane in session
    storage when the pane opens. The Checkout landing returns to that page,
    not to the hand-over's default. The client still sends no return
    address, and a reused Checkout request still works. It changes the
    hand-over rule of the settings dialog for a Checkout landing. Effort:
    Medium.
  - **F.** Stripe's embedded Checkout inside the Billing pane, so the tab
    never leaves. It needs a new Stripe dependency, a publishable key, new
    Content Security Policy entries and a migration. A compact screen still
    needs D. Effort: Large.
- **Left out:** A Checkout start straight from the step, because the request
  asks for a billing modal on top. A return that the API stores and the
  landing reads back, because E gives the same result with no migration and
  no API input.
- **Wider fix:** E, because one record and one landing rule serve every
  surface that opens the pane over a page.
- **Previous examples:** The desktop focus read in
  `packages/app/src/settings/panes/billing-watch.ts`. The GitHub install
  return in `validation::return_to`.
- **Related:** Decisions 2 and 3 wait for this answer. With D, decision 2
  recommends C. Option E of decision 3 needs D or E here.
- **Recommendation:** E. The reader comes back to the filled step on both
  screen sizes, with no API input, and a reused Checkout request still
  works. The plan first recommended C.
- **Answer:** E, chosen by Cal on 2026-12-03.
- **Action:** ask the user, because E changes the hand-over rule of the
  settings dialog, and no user decision covers that rule.

### 2. The CLI form has the same line

- **Severity:** Medium. **Effort:** Small.
- **Source:** Design.
- **Category:** Docs or spec.
- **Location:** `packages/app/src/screens/account/cli-form-layout.tsx:78`.
- **Background:** The CLI form creates a project that publishes with the
  Mokly CLI, without a GitHub link. It is step 3 of setup too, opened from
  **Publish with the CLI instead**. It shows the same sentence, "Projects are
  public on the free plan." The request names only the repository step.
- **Problem:** When only the repository step offers the choice, the two
  forms of step 3 create projects by different rules.
- **Impact if no action:** A CLI project on Team is always private, and a
  CLI project on Free is always public, with no way to choose at creation.
- **Root question:** Which project creation forms let the reader choose the
  visibility?
- **Options:**
  - **A.** Only the repository step. The CLI form keeps its sentence and
    the plan default. Effort: Small.
  - **B.** Both forms of step 3, with the same control and the same Billing
    flow. The hand-over never lands on the CLI form, so B needs decision 1 E
    to bring the reader back. Effort: Small.
  - **C.** Both forms show the choice, but the CLI form offers Private only
    on Team. On Free, the CLI form keeps its sentence. A Free workspace with
    no GitHub account cannot choose Private at creation. Effort: Small.
- **Left out:** One merged form with a source switch, because it breaks the
  two step-3 routes of the product navigation.
- **Wider fix:** B, because one shared control serves both forms.
- **Previous examples:** `RepositoryForm` and `CliForm` share their parts
  today, the `free` flag included.
- **Related:** Decision 1 decides whether the CLI form gets a way back.
- **Recommendation:** B. Both forms create the same kind of project, so they
  must follow one rule. With decision 1 D, choose C.
- **Answer:** B, chosen by Cal on 2026-12-03.
- **Action:** ask the user, because B changes the CLI form, and the request
  names only the repository step.

### 3. How an owner on Free reaches a private project

- **Severity:** Medium. **Effort:** Small.
- **Source:** Design.
- **Category:** Product bug.
- **Location:** `packages/app/src/screens/account/repository-form.tsx:71`.
- **Background:** On Free, an owner who wants a private project must upgrade
  first. The request says to open the Billing pane over the step then. The
  "Private visibility on free" row of the billing copy gives owners **Open
  billing** and everyone else "Ask an owner to upgrade to Team."
- **Problem:** The request does not say which act of the reader opens the
  pane, or what happens after the plan becomes Team.
- **Impact if no action:** The implementation cannot start the step's flow.
- **Root question:** How does an owner on Free go from choosing Private to
  the created private project?
- **Options:**
  - **A.** The pane opens as soon as the owner chooses Private. When the
    owner closes it without upgrading, the choice goes back to Public. A
    dialog that opens on a choice can surprise the reader. Effort: Small.
  - **B.** Choosing Private changes the main button to **Upgrade to Team**,
    which opens the pane. When the plan becomes Team, the button reads
    **Create project** again. The label repeats the pane's own button but
    only opens the pane. Effort: Small.
  - **C.** The button stays **Create project**. Pressing it with Private
    chosen opens the pane and creates nothing. The label does not say what
    the press does. Effort: Small.
  - **D.** Choosing Private on Free shows "Private projects are on Team"
    through `PlanConsequence`. An owner gets **Open billing**, which opens
    the pane. Every other reader gets "Ask an owner to upgrade to Team."
    **Create project** stays disabled while Private is chosen, until the
    plan is Team. It adds no copy and no control. Effort: Small.
  - **E.** With Private on Free, **Create project** opens the pane. When the
    plan reads Team, the pane closes and the step creates the private project
    with no second press. It needs decision 1 D or E. A create without a
    second press can surprise the reader. Effort: Medium.
  - **F.** The step draws its own upgrade modal with the Free plan facts and
    **Upgrade to Team**, outside the settings dialog. It stays on top on a
    compact screen too. It changes the rule that workspace billing is the
    `billing` pane, and it needs its own mockup. Effort: Medium.
- **Left out:** Send the create request and open the pane on the
  `plan-required` refusal, because the app already knows the plan. Create
  the project public and make it private after the upgrade, because the
  project stays public when the owner leaves Checkout.
- **Wider fix:** D, because `PlanConsequence` already holds the role rule and
  its copy for every surface.
- **Previous examples:** The visibility modal of the Project pane shows
  **Open billing** after a `plan-required` refusal, in
  `packages/app/src/settings/panes/project-visibility.tsx`.
- **Related:** Option E needs decision 1 D or E.
- **Recommendation:** D. The billing copy already gives owners **Open
  billing**, that label says what the press does, and readers who are not
  owners get the same composition. The plan first recommended B.
- **Answer:** D, chosen by Cal on 2026-12-03.
- **Action:** ask the user, because the options have real trade-offs and
  the request asks for this flow.

### 4. The compact Billing route has no way back to the step

- **Severity:** Medium. **Likelihood:** Common. **Effort:** Medium.
- **Source:** Implementation.
- **Category:** Product bug.
- **Location:** `packages/app/src/settings/layer-screen.tsx:243`. The rule is
  in `docs/protocol/cloud/settings-dialog.md`, the compact layer's back
  control.
- **Background:** On a compact screen, **Open billing** replaces the step
  with the full-screen Billing route. Its bar shows "Settings", which opens
  the settings index. The index's **Close** opens the dashboard. Decision 1 E
  returns the reader to the step only after Checkout.
- **Problem:** An owner who opens Billing on a phone but does not pay has no
  control back to the step. Only the browser's or the phone's own Back goes
  there.
- **Impact if no action:** The owner can land on the last project and must
  find the step again. The draft keeps the answers.
- **Root question:** How does a reader who opened Billing from a page on a
  compact screen get back to that page without paying?
- **Options:**
  - **A.** Change nothing. The browser's or the phone's own Back returns to
    the step. Effort: Small.
  - **B.** When the record of decision 1 E names the page beneath, the bar's
    back control returns to that page, not to the settings index. This
    changes the compact Back rule of the settings dialog. Effort: Medium.
  - **C.** On a compact screen, open Billing as a full-screen layer over the
    step without a change of address. Its Close returns to the step. This
    changes how settings work on every compact screen. Effort: Large.
- **Left out:** A second back control beside "Settings", because two ways
  back in one bar confuse the reader, and B is better on every point.
- **Wider fix:** B, because one rule covers every page that opens a settings
  pane on a compact screen.
- **Previous examples:** **Manage repository access** opens the GitHub
  accounts pane the same way, in
  `packages/app/src/screens/account/repository-field.tsx:39`.
- **Recommendation:** B. One press returns the owner to the filled step, and
  the record of decision 1 E already names that page.
- **Answer:** B, chosen by Cal on 2026-12-08.
- **Action:** ask the user, because B changes the compact Back rule of the
  settings dialog, and no user decision covers that rule.

## Milestone 1: Mockups

Tags: mockup

Depends on: none

The mockups of the repository step and, after decision 2, the CLI form show
the choice and the upgrade flow.

- [x] Add the Public and Private choice to the mockups under
      `docs/mockups/src/entries/product/account/choose-repository/`.
- [x] Add a mockup of an owner on Free with Private chosen, in the flow of
      decision 3.
- [x] Add a mockup of the Billing pane over the step.
- [x] Add a mockup of a reader who is not an owner, with Private chosen on
      Free.
- [x] Add a mockup of the compact Billing route opened from the step.
- [x] Add the choice and the upgrade flow to the CLI form mockup.
- [x] Update the mockup tests that name "Projects are public on the free
      plan."
- [x] Run the check that `docs/mockups/README.md` gives. Smoke-test the
      changed pages.
- [x] Add a finished-project drawing that shows Private, for the Team path.
- [x] Update the design and the TODOs of this plan for each problem that the
      mockups show. The mockups found that the compact Billing route has no
      way back to the step without Checkout. It is decision 4.
- The parity test of the catalogue fails until Milestone 4 draws the choice in
  the app. The report is in
  `.context/project-visibility-on-create/report-m1-mockups.md`.

## Milestone 2: Documentation and protocol

Depends on: 1

- [x] Update the create row of `docs/protocol/cloud/billing-plan-gates.md`:
      the optional visibility input, its plan default, and `plan-required`
      for private on Free.
- [x] Update `docs/protocol/cloud/platform-model.md`,
      `docs/protocol/cloud/product-accounts-and-roles.md` and
      `docs/protocol/cloud/rest-api.md` to match.
- [x] Update the state table of `docs/protocol/cloud/product-mockups-account.md`.
- [x] Update `docs/protocol/cloud/billing-subscriptions.md` and
      `docs/protocol/cloud/settings-dialog.md` with the Checkout return of
      decision 1.
- [x] Update `packages/app/account-entry.md`.
- [x] Move the Recovery section of `product-mockups-account.md` to
      `docs/protocol/cloud/product-mockups-recovery.md`, so the page stays
      under its line cap.
- The report is in `.context/project-visibility-on-create/report-m2-docs.md`.

## Milestone 3: API

Depends on: none. The decisions fix the API change, so it runs beside the
mockups. This is the agent's call of 2026-12-03.

- [x] Add the optional `visibility` to both forms of `CreateProject` in
      `crates/mkc-api/src/project_input.rs`.
- [x] In `crates/mkc-api/src/platform/project_creation.rs`, use the input
      when present, and call `require_private_projects` for `private`.
- [x] Add API tests: no input on each plan, `public` on Team, `private` on
      Team, and `private` on Free refused with `plan-required`.
- [x] Run `cargo xtask openapi` to regenerate the document and the
      client.

## Milestone 4: App

Tags: ui

Depends on: 1, 2, 3

- [x] Add the visibility choice to `RepositoryForm` and its wait.
- [x] Send `visibility` from `useRepositoryProject`.
- [x] Add the plan consequence of decision 3 through `PlanConsequence`:
      **Open billing** for an owner, which opens the Billing pane over the
      step, and "Ask an owner to upgrade to Team." for everyone else.
- [x] Add the same choice and flow to the CLI form.
- [x] Keep the step's answers in session storage, and restore them.
- [x] Record the page beneath the Billing pane, and return the Checkout
      landing to it, as the design of decision 1 E says.
- [x] Add logic tests and Playwright specs for each state above.
- [x] Smoke-test the step in the browser on Free and on Team.
- [x] Remove the status lines that link this milestone, in
      `billing-plan-gates.md`, `product-accounts-and-roles.md`,
      `billing-subscriptions.md`, `settings-dialog.md`,
      `web-product-shell.md`, `product-navigation.md` and
      `packages/app/account-entry.md`.
- The phone's way back from the full-screen Billing route waits for
  decision 4. The report is in
  `.context/project-visibility-on-create/report-m4-app.md`.

## Milestone 5: Verification, commit, review, and pull request

Depends on: every other milestone

- [x] Run the targeted tests and the complete gate named in `AGENTS.md`.
- [x] Commit with Conventional Commits and push the branch.
- [x] Review the complete local diff against `origin/main` with the
      `implementation-review` skill after the push. Report the findings,
      then apply the fix rule: fix the `fix now` findings, record
      follow-up items under `plans/follow-ups/` for the rest, re-review
      once, and report.
- [x] Delete this plan when the `plans` skill says, under "Deleting the
      plan".
- [ ] Open the pull request. Its description gives the decisions and the
      design calls of this plan with their dates, a permalink to this plan,
      and the follow-up items that the change adds.
- The review findings are in
  `.context/reviews/calummoore/public-private-choice-95pl/findings.md`.
- The gate on `fc86bccfa` passed every suite that this machine can run. The
  `cloud-terraform`, `cloud-helm` and `cloud-toolchain-pins` suites, and two
  Helm tests of `cloud-infrastructure`, need Terraform and Helm, which this
  machine lacks. CI runs them on the pull request. The logs are in
  `.context/project-visibility-on-create/`.
- The gate on `fe77b2aa1` passed every suite that this machine can run, on
  a temporary Postgres, because the system cluster no longer starts. Only
  the Helm tests of `cloud-infrastructure` and the Terraform and Helm suites
  could not run.

## Milestone 6: Mockups of the compact way back

Tags: mockup

Depends on: none

Decision 4 B changes the compact Billing route that the setup forms open.

- [x] Draw the back control of the compact Billing route over each setup form,
      in `product/settings/billing/repository-step` and
      `product/settings/billing/cli-form`, returning to that form. Choose its
      label under `docs/protocol/cloud/product-copy.md`. The label is the
      form's title: **Choose a repository** or **Publish with the CLI**.
- [x] Draw the phone Billing route that a viewer card's **Open billing**
      opens, with its back control to the viewer, labelled with the project's
      name. Decision 4 B covers this page too. The mockup milestone found the
      gap on 2026-12-08, and the agent chose this label as its design call,
      because the bar names its destination by the page's title.
- [x] Run the mockup check that `docs/mockups/README.md` gives. Smoke-test the
      changed pages.
- [x] Update the design and the TODOs of this plan for each problem that the
      mockups show.
- Each viewer card got its own Billing drawing, because a link names one
  fixed page and each card is on another page. The implementor's call of
  2026-12-08.

## Milestone 7: Documentation of the way back and the Checkout record

Depends on: 6

- [x] State the compact back rule of decision 4 B in
      `docs/protocol/cloud/settings-dialog.md` and
      `docs/protocol/cloud/web-product-shell.md`.
- [x] State the two records and the landing rule of the Checkout record in
      `docs/protocol/cloud/settings-dialog.md`,
      `docs/protocol/cloud/billing-subscriptions.md` and
      `docs/protocol/cloud/product-navigation.md`.
- [x] Update the inventory rows of the changed mockups.

## Milestone 8: App of the way back and the Checkout record

Tags: ui

Depends on: 6, 7

- [x] Make the opening record and the Checkout record, and return a landing
      through the Checkout record, as the design of decision 4 B says.
- [x] Give the compact Billing route its back control to the recorded page.
- [x] Add logic tests of both records, and browser tests of the compact way
      back, a reload during the compact confirmation, a change of width during
      the confirmation, and a Checkout from the compact settings index.
- [x] Delete `plans/follow-ups/checkout-landing-not-tied-to-its-checkout.md`
      and `plans/follow-ups/checkout-landing-recreates-or-loses-its-page.md`,
      and update each item that links them.
- [x] Smoke-test the step on a phone width and a desktop width.

## Milestone 9: The widened route, the untitled page, and the index test

Depends on: 8

Cal's answers of 2026-12-09. The third review fix round holds the test.

- [x] State in `docs/protocol/cloud/settings-dialog.md` that a widened
      compact Billing route opens the dialog over the opening record's page,
      and that a visit with no known page title keeps **Settings**.
- [x] Open the wide dialog over the opening record's page when a compact
      Billing route that came from a page widens, with a browser test.
- [x] Make the test of a Checkout from the compact settings index start an
      older Checkout from the setup form first, and see it fail once with the
      record write broken.
- [x] Delete `plans/follow-ups/widened-billing-route-loses-its-page.md`, and
      update each item that links it.
- [x] Review the fix once with the `implementation-review` skill. It found
      three findings, and all three became follow-up items, because the three
      fix rounds are used.
- The evidence is in `.context/project-visibility-on-create/m9/`.

## The Upgrade button

Cal asked on 2026-12-09: on Free, with Private chosen, the setup forms show
**Upgrade** in place of **Open billing**, so that the owner goes to Stripe
Checkout in one press. The Billing pane in between goes away from this path.
Cal's message chose this approach for the setup forms. Decision 5 asks
whether the other four **Open billing** buttons change too.

Design calls, made by the agent on 2026-12-09:

- The label is **Upgrade**, Cal's word. The sentence beside it already names
  Team, and the product copy rules count repetition as a defect.
- **Upgrade** starts Checkout as the Billing pane's **Upgrade to Team** does:
  `startCheckout`, then the Checkout record of the page it was pressed on,
  then the tab leaves for Stripe. In the desktop app, Checkout opens in the
  system browser, and the form reads the workspace again when the window gets
  focus. The Checkout landing returns to the form with the Billing pane
  confirming the plan over it, as decision 1 E and the per-Checkout record
  already do.
- A refused or failed start shows its cause beside **Upgrade**, through the
  write-failure composition. Readers who are not owners keep "Ask an owner to
  upgrade to Team."
- The Milestone 10 implementor's calls of 2026-12-09: the two Billing drawings
  over the forms, `product/settings/billing/repository-step` and
  `product/settings/billing/cli-form`, became the Checkout landings over the
  forms, because no control on a form opens the free Billing pane any more.
  **Upgrade** has a working drawing and a refused drawing on each form.
- When billing is off, the API refuses Checkout with `operation-unavailable`.
  The form then shows "Billing opens soon." with no retry, because the
  billing copy table already gives that sentence for unavailable billing, and
  the GitHub install refusal draws the same composition. The agent's call of
  2026-12-09.
- One desktop window drawing of the repository step shows **Upgrade** with
  the external glyph, because the window opens Checkout in the system
  browser. The agent's call of 2026-12-09.
- Decision 6 asks Cal where a wide Checkout landing that **Upgrade** started
  ends.

## Milestone 10: Mockups of the Upgrade button

Tags: mockup

Depends on: none

- [x] Draw **Upgrade** in place of **Open billing** on the Private-on-Free
      drawings of both setup forms, with its working and refused states, and
      link it to the drawing of the Checkout landing over that form.
- [x] Draw the "Billing opens soon." notice after an `operation-unavailable`
      refusal, and the desktop window drawing of the repository step. Only
      the repository step draws the notice, because both forms draw it
      through the same `VisibilityChoice`, and a separate CLI screen broke the
      catalogue's folder rule.
- [ ] Draw the wide landing that decision 6 chooses.
- [ ] Draw the other buttons that decision 5 changes.
- [ ] Run the mockup check. Update this plan for each problem that the
      mockups show.

## Milestone 11: Documentation of the Upgrade button

Depends on: 10

- [x] Update the "Private visibility on free" row of `billing.md`, and the
      pages that say **Open billing** opens the Billing pane from the forms:
      `billing-plan-gates.md`, `product-accounts-and-roles.md`,
      `product-mockups-account.md`, `settings-dialog.md` and the app's
      `account-entry.md`.
- [x] Name the setup form's **Upgrade** in the desktop docs.

## Milestone 12: App of the Upgrade button

Tags: ui

Depends on: 10, 11

- [x] Give the plan consequence an **Upgrade** action that starts Checkout,
      and use it on the setup forms and on each place that decision 5 names.
- [x] Add browser tests: an owner on Free presses **Upgrade** and leaves for
      Checkout, the landing returns to the filled form, and a refused start
      shows its cause.
- Milestone 12 built the setup forms only. The other four buttons wait for
  decision 5, and the wide landing waits for decision 6.

## Milestone 13: Verification, review and pull request

Depends on: 12

- [ ] Run the gate, commit, push, and review the change once.
- [ ] Delete this plan, and update the pull request description.
