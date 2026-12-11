# Testing

This is the testing guide for the [App package](./README.md).

- The logic suite is every `*.test.ts` under `src/_tests_`, at any depth, run
  with `node:test` through `tsx`; a test file mirrors the path of its subject.
  It covers the shared Rust/TypeScript `returnTo` fixture, the error decoder,
  its data parsers and form copy, session and CSRF handling, the settings
  registry and its two URL forms, the viewer selection and address grammar,
  and the contracts this package shares with the repository: the reason union
  and the parsed data reasons against the OpenAPI document, the icon
  vocabulary against the catalogue's, the desktop origin against the shared
  fixture and the grant's scheme address against the desktop shell's own
  check, one import group per module, the no-shared-selector rule between
  `public/app.css` and the catalogue stylesheets, and every `symbol()` a
  listed protocol doc names. The screens that only the desktop shell draws are
  rendered in Node, because no browser test can load the shell's origin, and
  so is each place that draws the write-failure fragment, with its writes
  refused. The desktop connect screen is also mounted in a DOM, where a press
  refuses only the request of the control that sent it.
- The browser suite is `src/_tests_/**/*.spec.ts`: Playwright in real Chromium
  against the exported build, the real API with `MKC_MAILER=log`, the real
  catalogue server, one fresh blob directory and one isolated Postgres schema
  per run, a loopback Stripe double and the recorded GitHub. The API and the catalogue server it
  starts admit the desktop origin (`MKC_DESKTOP_CLIENT=true`), as the desktop
  shell's Electron test, which reuses this harness, needs. Only the shell
  draws the window's entry, so the desktop sign-in specs keep a verifier in
  the tab themselves, request the grant on the connect page and exchange it on
  the landing from the app origin. Only an unconfigured, unreachable
  local Postgres may skip, and it says so; a port already held by another
  server fails the run. Every test signs in for itself, through the real
  magic link: `signIn` requests and exchanges it through the API, and
  `walkSignIn`, which the account entry specs use, walks the sign-up page, the
  sent screen and the callback screen. Both wait out the API's own
  `Retry-After` when the magic-link admission window closes. Playwright
  runs one test at a time against that API. For speed, CI splits the suite
  into [shards](../../docs/protocol/cloud/repository-verification.md#app-shards)
  and never adds workers. `test` rebuilds the baked origins; Playwright run
  alone against a stale `dist` tests the previous build. PR previews run
  deployment smoke checks, not this suite.
- The recorded GitHub is `mkc-github-double serve`, started before the API and
  configured as both `MKC_GITHUB_API_ORIGIN` and `MKC_GITHUB_WEB_ORIGIN` for the
  fixture App the recordings were captured for. It makes the installation real:
  a project linked to GitHub is a repository the App can read, so
  `walkToProject` presses Install on GitHub, and the API mints an installation
  token, reads the installation and its one repository, exchanges the
  authorization code and binds them. `createProject`, which every test whose
  subject comes after onboarding uses, sends the same requests through the
  API without the four screens. The connect situation, the Add GitHub
  account action and the conflict recovery run the same exchange through the
  candidate flow. The suite answers only the two pages GitHub itself would
  draw — the setup page and the authorization page — with the returns GitHub
  sends back to the real landing routes. The suite replays one person and two
  installations. A walk that is about to install hands `octocat`'s back first.
  The suite starts the double with `--second-installation`, so a walk can also
  install the organization `fixture-org`; a walk that binds it hands it back
  when it ends. `database-fixture.ts` owns both releases, and every project
  linked to GitHub in a run is created for `octocat/Hello-World`. A project
  from the CLI form needs no installation.

## Key Code

- `src/_tests_/harness.ts` — the browser fixture: sign-in through the real magic link, `signIn` through the API and `walkSignIn` through the sign-up page for the account entry specs, the admission check and the shared page actions, among them `openSignIn`, which waits until sign in has read the configuration answer; `sign-in-links.ts` reopens the API's link admission window of the suite's peer address before each link request and reads the mailed link, and `issueSession` exchanges it as the callback screen does, `database-fixture.ts` writes provider observations and moves the recorded installation between the states GitHub alone puts it in — suspended, removed, or handed on to the next account — `members.ts` adds a second person through the API and returns that person's saved session, which `switchSession` restores without a second sign-in, `setup-walks.ts` holds the onboarding walks the connect, role, CLI form and two-account specs share, and `publish.ts` publishes the pinned fixture for the repository the project was created for. `writes.ts` holds `pressWrite`, which presses a write control and waits for the write's ok answer before a test reads stored state. The browser defers every read of a page whose navigation is pending, so a spec that checks a write that leaves the page answers the trip with 204 No Content, which keeps the page as it was while it left; `write-in-progress.spec.ts` does this. `setup-walks.ts` also holds `expectCompletedSteps`, which waits for the setup strip and its credited steps.
- `src/_tests_/desktop-sign-in.ts` — the desktop sign-in specs' support: a verifier and its challenge, the connect page's grant requests, scheme navigations, controls and confirmation, and the verifier a window keeps. `server-render.ts` renders a screen in Node for a logic test, with `press-doubles.ts` and `resource-doubles.ts` in place of the package Button, Expo Router and the resource hook, so the test can answer or fail the screen's reads and take its presses.
- `src/_tests_/stripe-double.ts` — serves the loopback Stripe provider for browser tests. `stripe-state.ts` owns its objects, and `stripe-routes.ts` answers HTTP requests. `billing.ts` reports status changes while the real seat worker owns subscription items.
- `src/_tests_/settings/undoable-writes.ts` and `src/_tests_/settings/refusals.ts` — the undoable writes and the refusable controls that `writes.spec.ts` walks, one table each, with the steps their rows share in `write-steps.ts`; `covered-writes.ts` holds the rule for leaving a row out of a walk and names the test that covers each undoable write a walk leaves out; `busy-writes.ts` gives each walked write's working word and the operation a screen reader hears, which `writes.spec.ts` reads while each write is held.
- `src/_tests_/document-policy.ts` — the runtime state-copy checks both suites run on every rendered error alert.
- `src/_tests_/screen-policy.ts` — the landmark, heading, skip-link and title rules every registered screen meets; logic tests stand in for a page with `page-window.ts`.
- `src/_tests_/protocol-symbols.test.ts` — fails when a listed protocol doc names a `symbol()` this package does not declare.
- `src/_tests_/viewer/layout.spec.ts` — desktop and phone height checks, and bar checks at 768px and 960px, both below the switch width. It also narrows and widens the viewer inside a wide window. It opens History, moves the viewer's width across the bar's switch width, closes History and checks focus: History after widening, More after narrowing. `bar-focus.spec.ts` does the same with the switcher, and checks that the pill and History keep the focus they hold as the bar changes its composition and History its drawing. `bar-narrowing.spec.ts` checks that a 1180px window shows History's label and the pill's short SHA, and that the narrowing bar drops the SHA, then History's label, then the pill's divider, which gives way with the phrase, and then draws More. `pill.spec.ts` checks the pill's press, its hover, and the whole name and tooltip of the pill that the widest centre squeezes, which `widest-centre.ts` opens for it and for the Mac window's switch-width checks. `src/viewer/bar-width.tsx` chooses the bar layout and History's label from the rules in the shared `docs/mockups/styles/product/viewer-bar.css`, through probes that only the full bar and only the labelled drawings draw, and gives the centre's caps the room of the App's search and end slot: its search can hold the tag picker, and its key hint names `⌘K` on Apple platforms and the wider `Ctrl K` elsewhere, so each kind of platform has its own room. Other views and touch targets keep `useCompact()`.
- `src/_tests_/mac-window/` — the Mac window checks. Chromium computes `-webkit-app-region`, so `toHaveCSS` reads it. In a browser both insets are zero and the band has no height. Each top bar and band moves the window, and each control in it, each dialog and each menu takes clicks. With the buttons emulated at either edge, every bar keeps clear of them, the package's mark comes after them, and the full bar keeps its controls apart at the switch width, also around the widest centre, a pull request's pill beside Changes, GitHub and View latest, with a Mac's `⌘K` search beside the buttons and with the wider `Ctrl K` search. The space between the project and the pill, after the full bar's centre slot, and after the compact pill, moves the window. The top area stays in view after a scroll, and in a browser it scrolls away as before. The viewer's focused skip link turns off the cloud slot that it covers, the cloud's focused skip link turns off the account header under it until it scrolls away or loses focus, and the open compact search turns off the cloud slots under it until it closes. A dialog does not, and a browser checks no area. No test covers the cloud's skip link over the viewer's own bar yet. `regions.ts` holds the shared reads and the emulation, also from a page's first script, `scroll.ts` the scroll helpers, and `hit-tests.ts` counts the page's hit tests. The point read of `regions.ts` gives an element without a region the region of its nearest ancestor that sets one, as the desktop shell's Chromium does and the suite's Chromium does not.
- `src/_tests_/data/resource-key.spec.ts` — the real React probe for the resource hook. It imports the `esbuild` API, which this package declares as an exact dev dependency.
- `src/_tests_/operator/` — the operator section's tests: `render.ts` renders a screen in Node for a signed-in reader whom `session-doubles.tsx` makes an operator or not, `identity.ts` names the suite's one operator, which `api-server.ts` passes in `MKC_OPERATOR_EMAILS`, and `support.ts` signs that operator in and stores accounts for the paging spec.
