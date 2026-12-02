# Signed-In Home Redirect

Status: Active. On branch `calummoore/mokly-dashboard-for-logged-in-users-f68s`, no pull request yet. The pull request that completes the work deletes this plan, as the `plans` skill says.

A signed-in reader who opens `https://mokly.ai` sees the marketing home of
the static site, and must press again to reach the product. The site and the
app share the production origin, but neither the site nor the origin router
can see the session cookie: the API sets `mkc_session` host-only on the API
host, and the site makes no API call. The change lets the app record a
signed-in flag in the origin's `localStorage`. The site home reads the flag in
its blocking head script and replaces the address with `/dashboard` before the
first paint, but only when the reader arrives from outside the site. A link
inside the site, the site's own brand included, still shows the home. The
change does not cover PR site previews, local development or the desktop app,
because there the site and the app do not share an origin, so the flag is
never visible to the site.

Decisions, 2026-12-02, by Cal (@calummoore):

- **Decision 1, how the home learns that the reader is signed in: A.** The app
  keeps a flag in `localStorage`, and a head script on `/` reads it. It keeps
  the site rule of no cookies and no API calls, reuses the scheme island's
  head-script pattern and changes no Worker code. Rejected: **B**, a plain
  flag cookie on the apex with a Worker 302, which is the fastest for a
  signed-in reader and works without script, but adds a cookie to every
  request and changes the Worker's contract and smoke checks; **C**, the home
  calls `GET /v1/session`, which is always accurate but breaks the site rule
  and adds an uncacheable API call, and a delay, to every home visit. Left
  out: a session cookie with a `Domain` attribute, which spreads the
  credential only for a redirect; the app serving `/` itself, which removes
  the static site; a header-only Dashboard button, which does not move the
  reader. The options check added and rejected: **D**, a non-secret companion
  cookie that the API sets on the apex beside each session, which changes the
  auth contract and adds a cookie to every request; **E**, an app service
  worker scoped to `/` that redirects the navigation, which lets app code
  break every site page.
- **Decision 2, when a signed-in reader still sees the home: B.** The home
  redirects only on arrival from outside the site: a typed address, a
  bookmark, a search result or another site. A same-origin referrer shows the
  home, so the site's brand and the app's links to the site keep working, as
  [Marketing site](../docs/protocol/cloud/marketing-site.md#links-from-the-app-to-the-site)
  requires. Where a privacy setting removes the referrer, the reader is
  redirected. Rejected: **A**, redirect on every visit, which makes the home
  unreachable for a signed-in reader. Left out: a separate signed-in home
  address, which adds a route for a small need. The options check added:
  **C**, a marker query on the site's internal home links, which needs no
  referrer but adds a visible query and changes the brand links, the link
  check and the mockups; **D**, option B that also skips Back, Forward and
  reload; **E**, a kept reader choice to always show the home, which nobody
  asked for. The check recommended D. D is taken as a design call inside the
  chosen B, below, because a history move is not an arrival from outside.

Design calls, 2026-12-02, my calls:

- The flag is the `localStorage` key `mokly.signed-in` with the value `1`. It
  holds no secret and no identity. The app writes it when the session state
  becomes `signed-in` and removes it when it becomes `signed-out`. `loading`
  and `error` keep it, because a flaky network must not change it, as the
  session rule of [Web API client](../docs/protocol/cloud/web-api-client.md)
  already says for the session state. Any other value counts as no flag. A
  flag that holds its time, so the site can ignore one older than the idle
  lifetime, was rejected: a stale flag already heals in one hop.
- The app writes the flag in the session owner's publish step, together with
  the state, not in a later React effect. A sign-out followed at once by a
  full-page navigation then cannot leave the flag behind.
- The redirect runs only for a navigation of type `navigate`. Back, Forward
  and reload keep the page, because they are not arrivals from outside the
  site. Without this, Back to a home entry from before sign-in would move the
  reader forward to `/dashboard`.
- The GitHub landings of the app set a `no-referrer` policy, so a link from
  such a document to `/` looks like an outside arrival. This is accepted,
  because no such link exists for a signed-in reader today.
- A stale flag, kept after the session expired in another tab or at its
  deadline, costs one hop: `/dashboard` reads the session, signs the reader
  out to `/sign-in` and removes the flag. The site never trusts the flag for
  anything but the redirect.
- The redirect uses `location.replace`, so the home does not stay in the
  history, and Back from the dashboard does not loop.
- Only `/` redirects. Other site pages, such as `/docs/` or `/pricing/`, never
  redirect, because a reader who opens them asks for that page.
- The home check comes before the scheme island's source in the home's one
  head script, so the home loads no extra blocking request and the move
  starts as soon as possible. Every other page keeps the scheme island alone.
  The home's script is therefore a separate hashed file of a few kilobytes.
  Storage that throws counts as no flag.
- `location.replace` does not stop the parser, so the check also hides the
  root while the browser moves. The home then does not flash.
- No mockup milestone: no screen or drawn state changes.

Contract owners:

- [Marketing site](../docs/protocol/cloud/marketing-site.md).
- [Site delivery islands](../docs/protocol/cloud/site-delivery-islands.md).
- [Web API client](../docs/protocol/cloud/web-api-client.md).
- The [site README](../apps/site/README.md) and the
  [app README](../packages/app/README.md).

## Milestone 1: Documentation and protocol

Depends on: none

State the signed-in redirect as a requirement on both sides of the origin.

- [x] Add a "Signed-In Readers" section to `docs/protocol/cloud/marketing-site.md`:
      the flag key and value, who writes and removes it, the home-only
      redirect on arrival from outside the site, and the production-only
      scope. Keep "sets no cookie and makes no API call" true.
- [x] Add the home check to the Scheme row, or a new row, of the island table
      in `docs/protocol/cloud/site-delivery-islands.md`, with the reason it
      runs in the head before the first paint.
- [x] Add the app's write and removal of the flag to "Session And Requests"
      in `docs/protocol/cloud/web-api-client.md`.
- [x] Update `apps/site/README.md` and `packages/app/README.md`.

## Milestone 2: App writes the signed-in flag

Depends on: 1

- [x] Add `packages/app/src/session/signed-in-flag.ts`: write the flag for
      `signed-in`, remove it for `signed-out`, keep it for `loading` and
      `error`. Guard a missing or throwing `localStorage`, as
      `navigation/last-opened.ts` does.
- [x] Call it in the `publish` step that `SessionProvider` in
      `packages/app/src/session/context.tsx` gives the session owner, before
      it sets the state.
- [x] Add a Node test for each session state and for throwing storage.

## Milestone 3: Site home redirect

Depends on: 1

- [x] Add `apps/site/src/components/signed-in-island.js`: a self-contained
      classic script that hides the root and replaces the address with
      `/dashboard` when the flag is `1`, the navigation type is `navigate`,
      and the referrer is empty or from another origin.
- [x] Emit it before the scheme island's source in the home's head script in
      `apps/site/src/layouts/Site.astro`. Other routes keep the scheme island
      alone.
- [x] Add a `node:vm` test, as `apps/site/tests/scheme_island.test.ts` does,
      for: flag and no referrer, flag and another origin, flag and the site
      origin, Back, Forward and reload, no flag, another value, and throwing
      storage.
- [x] Add a built-output test that only the home's head script holds the
      check.

## Milestone 4: Verification, commit, review, and pull request

Depends on: every other milestone

- [x] Run the targeted tests, `npm run site:build`, `npm run site:test`,
      `npm run site:browser`, the app tests, and the complete gate named in
      `AGENTS.md`. The local complete gate could not run: the Rust test
      build of the repository suite filled the disk, and the cloud suites
      need Postgres. The pull request CI runs the complete gate. Logs:
      `.context/signed-in-home-redirect/`.
- [x] Smoke-test in a browser on one origin: serve the built site preview, set
      the flag, open `/` from the address bar, and confirm the move to
      `/dashboard`; open `/` from a site link and confirm the home stays.
      Log: `.context/signed-in-home-redirect/smoke.log`.
- [x] Commit with Conventional Commits and push the branch.
- [x] Review the complete local diff against `origin/main` with the
      `implementation-review` skill after the push. Report the findings,
      then apply the fix rule: fix the `fix now` findings, record
      follow-up items under `plans/follow-ups/` for the rest, re-review
      once, and report. Two rounds: four findings fixed, two wider fixes
      split off to follow-up items. Findings file:
      `.context/reviews/calummoore/mokly-dashboard-for-logged-in-users-f68s/findings.md`.
- [ ] Delete this plan when the `plans` skill says, under "Deleting the
      plan".
- [ ] Open the pull request. Its description gives the decisions and the
      design calls of this plan with their dates, a permalink to this plan,
      and the follow-up items that the change adds.

## Post-merge follow-up (non-blocking)

- [ ] On `https://mokly.ai`, sign in, open the apex from the address bar and
      confirm the move to `/dashboard`. Sign out and confirm the home shows.
