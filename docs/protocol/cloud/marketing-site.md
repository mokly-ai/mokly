# Marketing Site

The public website and documentation live in this repository as the static
Astro npm workspace `apps/site`. Marketing lives here, not in `packages/app`,
because the site documents the cloud from the cloud protocol docs and consumes
the cloud design tokens, while the product app serves the application and its
account routes. The site and app share one
public origin; the site's explicit first segments take precedence over
workspace slugs. This document fixes route ownership and links.
[Product navigation](./product-navigation.md#signed-out-readers) owns who can
read each application route.
[Site](./site.md), [Site design](./site-design.md),
[Site docs](./site-docs.md) and [Site delivery](./site-delivery.md) own the
implementation contract.

## Ownership

| Public surface                | Owner          | Routes                                                                                                 |
| ----------------------------- | -------------- | ------------------------------------------------------------------------------------------------------ |
| Shared app/site origin        | `apps/site`    | `/`, `/docs/…`, `/changelog`, `/gallery`, `/pricing`, `/terms`, `/privacy`, `/complaints`, `/security` |
| Shared app/site origin        | `packages/app` | `/dashboard`, `/sign-in`, `/sign-up`, `/auth/…`, `/:workspace/:project`                                |
| Catalogue publication origins | Rust workload  | per-publication sandbox subdomains, see [Viewer](./viewer.md)                                          |

The site is static, makes no API calls and sets no cookies. The app serves no
marketing content and no documentation; `packages/app` has no static marketing
export.

The site declares its routes and top-level asset outputs once. The domain
crate holds the one committed site-segment inventory, which the site generates
from that declaration. The Worker, the app, the desktop shell and the reserved
workspace names read that inventory, so a public section is declared before a
workspace can claim its address. The inventory lives in a public crate, so the
reserved names and the TypeScript readers share one list. Rejected: a copy in
the app or the site, a list that each reader computes at build time, and a
site module, because the reserved names then keep a hand-kept copy of the
list. Drift between the declaration, the inventory, the desktop shell's copy
and the built output fails the checks.

## Links From The Site To The App

The site links two kinds of application route. **Get started** in the
header, the menu and the home hero, and **Create an account** and **Start a
7-day trial** on the pricing page open `/sign-up`. Each card of the
[gallery](./site-gallery.md) opens `/:workspace/:project` of one listed public
project, which a reader with no account can read. The site has no **Sign in**
link. [Site](./site.md#get-started) owns these rules, and
[Site delivery](./site-delivery.md#checks) owns the link check's exception for
application routes.

## Signed-In Readers

A signed-in reader who arrives at the home from outside the site goes to
`/dashboard`, the product, instead of the marketing home. Neither the site nor
the origin router (`docs/protocol/cloud/origin-router.md`) can see the session cookie, so the app
leaves a signal on the shared origin:

- The app keeps the `localStorage` key `mokly.signed-in` with the value `1`
  while its session state is signed in, and removes the key when the state
  becomes signed out. A loading or failed session read keeps the key as it
  is. The key holds no secret and no identity.
- The home's blocking head script reads the key before the first paint. When
  the value is `1`, the navigation is a new one, not Back, Forward or reload,
  and the referrer is empty or from another origin, it hides the page and
  replaces the address with `/dashboard`. Any other value, or storage that
  throws, shows the home.
- A link inside the site, the site's brand included, shows the home, so the
  app's links to the site keep their meaning. Only `/` moves the reader. A
  page that sends no referrer, such as an app landing with a `no-referrer`
  policy, counts as an arrival from outside.
- A key that outlives its session costs one step: `/dashboard` reads the
  session, sends the reader to sign-in and removes the key.

Decision: the site reads a key that the app writes, because the site stays
free of cookies and API calls. A flag cookie that the Worker reads and an API
call from the home were rejected, because each adds a cookie or a request to
every visit. Redirecting every visit was rejected, because a signed-in reader
could then never reach the home. The signal works only where the site and the
app share an origin: production, not a PR site preview or local development.

## Public Repository Link

The shared site header links **GitHub** directly to the public Mokly repository
at `https://github.com/mokly-ai/mokly`. The link is present on mobile and
desktop so the open-source CLI is reachable from every public page.

## Links From The App To The Site

Account entry carries two outbound links in its footer — **Terms** and
**Privacy** — plus the wordmark, which links to the site's home from the
logged-out screens. It carries no Docs or Changelog link: those belong to the
site's own chrome, and a sign-in page whose only job is one field cannot afford
the chrome (see [Folio chrome: account entry](./folio-chrome-account.md)). The one
exception across the nine primary account/onboarding screens is Project
created, which offers **Publish from CI**, the CI setup guide at
`/docs/ci/publish-from-ci/`, as the link under its panel, because setting up
publishing can be the reader's next task and the guide lives on the site. The
page leads with Open project whether or not the project's default branch is
publishing, as
[Viewer build navigation](./viewer-build-navigation.md#project-setting-and-onboarding)
defines. No other account screen or state adds a contextual site link. Its
catalogue path is `app/account/project-created`.

The signed-in account menu, and **More** on compact widths, link **Docs** at
`/docs/` and **Changelog** at `/changelog/`, as
[Viewer chrome: account menu](./viewer-chrome-account.md#docs-and-changelog)
defines. Decision: these rows are a signed-in reader's fixed path to the site,
in a browser and in the desktop app alike, because inside the product the Mokly
mark is not a link and the desktop app has no address bar. A mark that links
the site was rejected, because a stray press would leave the viewer. Home is
not a row, because the site's own header leads to Home from Docs and
Changelog. The Billing pane links **Pricing** at `/pricing` when it cannot
show a verified price, and contextual help inside the product links
documentation pages by their site path. Those paths are recorded in
[Product navigation](./product-navigation.md) when added.
[Outbound links](./web-product-shell.md#outbound-links) defines the origin
for these links on web, native surfaces and the desktop shell.

## Same-Origin Security

Sharing an origin does not relax the site's static boundary. Every site page
loads scripts only from its own origin, sets no cookie and makes no API call.
The home reads the signed-in key of [Signed-in readers](#signed-in-readers)
and never writes it.
Cloudflare Pages emits the `Content-Security-Policy` defined in
[Site delivery](./site-delivery.md) from the checked-in `_headers` file, and a
page that loads a script from another origin fails the site build.

## Shared Design

The site and the app share one look and one brand. The site consumes this
repository's private `@mokly-cloud/tokens` npm workspace directly; the site and
mockups declare no token and keep no copied palette. The site's look is in
[Site design](./site-design.md), canonical values in
[Design tokens](./design-tokens.md), and copy on both origins follows
[Product copy](./product-copy.md).

## Written Ahead Of Release

The site describes the product direction (browse, review, edit, open
foundation) and documents cloud behavior from this repository's protocol docs
before the cloud ships. [Site](./site.md#ahead-of-release-pages) owns the
`status: ahead` convention and the alignment pass that runs before the apex
domain goes live. The [source rule](./site.md#boundary) lets the site draw a
fictional demo app and the people of the design file, also after go-live.
Until go-live it also lets the site depict features that the product does not
have yet. The site source and the site mockups mark each such drawing. The
alignment pass checks every marked drawing, and it changes the mockups before
the site.

## Mockups

The home, docs, changelog, gallery, pricing, download, Terms, Privacy,
Complaints and Security screens live in the dogfood catalogue's
`Marketing site` folder with stable `marketing-site/*` paths. A ten-step site
tour reuses those owning screen components. Each screen renders mobile/desktop
and light/dark, and the site and the mockups share selectors as
[Site mockups](./site-mockups.md#mockups) requires. Sign-in and sign-up remain product screens under the
`Product › Account` folder, and the pricing screen's plan actions link the
sign-up screen; see [Product mockups](./product-mockups.md). Each card of the
gallery screen links the viewer's drawing of a signed-out reader,
`app/viewer/branch/signed-out`.
