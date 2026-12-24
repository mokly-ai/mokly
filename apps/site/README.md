# Mokly Site

`@mokly-cloud/site` builds Mokly's public marketing, documentation, changelog,
gallery and legal website as static Astro output. Work here for public-site pages,
chrome and delivery. Product and account routes remain in `packages/app`.

## Responsibilities

- Build `/`, `/docs/…`, `/changelog/`, `/gallery/`, `/pricing/`, `/terms/`,
  `/privacy/`, `/complaints/`, `/security/`, the 404 page, feeds, sitemap,
  robots file, favicon, public logo assets, per-page social cards, the
  Markdown copy of each docs page with `/docs/llms.txt` and
  `/docs/llms-full.txt`, and the Markdown copies of the home and the
  pricing page.
- Draw every page in the Canvas look that
  [Site design](../../docs/protocol/cloud/site-design.md) defines, from the
  `@mokly-cloud/tokens` roles and self-hosted faces.
- Render CLI guides, reference documents, version and changelog from the exact
  installed `@mokly/mokly` package. Render each HTML sample fence of a guide
  at build time, as its code beside its sample.
- Render Mokly Cloud and Review documentation from this repository's Markdown.
- Draw the home page's spread and demos of a fictional demo app as static
  components at build time.
- Build the gallery from the one list `gallery/projects.json` and the
  committed pictures beside it. Each card links the relative app path
  `/{workspace}/{project}` of its project, as
  [Site gallery](../../docs/protocol/cloud/site-gallery.md) says.
- Link every page's shared header to the public Mokly GitHub repository.
  Link Get started in the header, the menu and the home hero, and the
  Pricing page's cloud plan actions, to the app's `/sign-up`.
- Produce a static site with no runtime API calls, cookies or third-party
  scripts. The footer's scheme control keeps the reader's choice in
  `localStorage`, and each page applies a kept choice before it first
  paints.
- Send a signed-in reader who arrives at the home from outside the site to
  the app's `/dashboard`, as
  [Marketing site](../../docs/protocol/cloud/marketing-site.md#signed-in-readers)
  says. The home reads the app's signed-in key in `localStorage` and never
  writes it.

## What This Package Does

Astro renders every public route from one route model. Package-owned and
repository-owned documentation pass through the same CommonMark pipeline,
frontmatter schema, navigation tree, sitemap, social-card generator and
search index. The package-root resolver verifies that the content source is
really `@mokly/mokly` before reading its `CHANGELOG.md`, `docs/guides/` and
allowlisted `docs/protocol/cloud/` files. Package guides keep their authored
Reference destinations; only published Reference documents have their links
rewritten.

Every page draws on the dot-grid canvas under one sticky tool bar: the brand,
the depicted file title, the navigation and Get started. Below
768px the bar holds the brand, Get started and a Menu control, which opens the
site's destinations in a modal sheet that drops in below the bar. Where that
one row cannot hold the wordmark at the reader's text size, the brand keeps
the mark alone and its name "Mokly home". A container query in `chrome.css`,
which the mockups' `chrome.css` repeats, decides it. At 200% text in a 320px
window no page scrolls sideways: labels, buttons and footer links wrap or
break a long word, and parts that sit side by side stack.

Each documentation page is a page of the design file. The Layers panel holds
the docs search and the section tree, the page is a frame on the canvas
labelled with its tracked source, and the Inspect panel holds the page's facts,
Edit on GitHub and On this page with the reading progress. Below 1280px On
this page, the facts and Edit on GitHub sit in a disclosure under the lead.
Below 1024px a sub-bar under the tool bar opens the tree as a modal sheet and
opens search. ⌘K, Ctrl K and `/` open search on every docs page. The Layers
tree keeps its scroll position across pages within a tab and reveals the
current page when a direct link, search result or pager opens a page outside
the visible tree, and a scroll spy marks the section in view.

Every page ends with the footer, the last frame on the canvas: the brand, the
open-source line and the Light and Dark scheme control beside the Product and
Legal links, with the design file's status bar under the frame. The scheme
island runs in the classic, blocking script that leads every page head. Before
the first paint it sets the root's `data-color-scheme` from this view's
`?scheme=`, else from the choice kept in `localStorage`, and with neither the
page follows the system scheme. It then runs the control: a choice applies at
once and is kept, and the parameter is never kept or added to a link. Without
script the control does not show.

The site consumes the private `@mokly-cloud/tokens` package from the npm workspace
directly and emits its responsive CSS scoped per color scheme; site styles use
only semantic `--mk-*` properties. There is no second published token
dependency or copied palette.

Every page reads fully without script. Each script, such as the scheme
control, the changelog filter, a scroll spy, a home demo or the controls of an
HTML sample fence, is a small same-origin island. The measurements island
writes the rendered size, font size or gap into each measured size tag, type
badge and redline value and follows resizing; without script those values do
not show. Every animation honours reduced motion and shows its finished state.
[Site delivery](../../docs/protocol/cloud/site-delivery.md) owns these rules.

The home draws a fictional demo app, the coffee shop `acme/storefront`, as
static components at build time: the hero's heading as a selected text
layer, the spread of the app's screens and component sets, and the depicted
product in the Browse, Review and Edit frames and the open foundation. The
home demos island plays each frame's demo once when it comes into view, and
marks the section in view in the Specs panel. A reader's pointer that moves
over the Browse frame's compared screens pauses its sweep, and a grab slides
the Swipe divider.
The built page draws each demo
in its finished state, so a reader without script or with reduced motion
sees that state.

[Site delivery and deployment](./docs/delivery.md) gives the static output,
its headers and CSP, and the brand assets that every deployment publishes.

## Quick Start

From the repository root with the pinned Node and npm versions:

```sh
npm ci
npm run build
npm run site:build
npm run site:check
```

Run the development server with:

```sh
npm run dev --workspace @mokly-cloud/site
```

It serves `http://localhost:4321`. Settings come only from the process
environment and are read once:

| Setting       | Local default           | Purpose                                                      |
| ------------- | ----------------------- | ------------------------------------------------------------ |
| `SITE_ORIGIN` | `http://localhost:4321` | Origin for canonical metadata, sitemap, feed and docs copies |

The origin must be an absolute HTTP(S) origin without credentials, path, query or
fragment. Explicit empty values fail the build. Get started in the header,
the menu and the home hero uses the app's relative path `/sign-up`, as do the
Pricing page's Create an account and Start a 7-day trial. Each gallery card
uses the app's relative path `/{workspace}/{project}` of its project. The link
check accepts these app paths. Docs in the home's open foundation and the Pricing
page's Open source plan uses the relative path `/docs/`, as the header's Docs
does.
[Marketing site](../../docs/protocol/cloud/marketing-site.md) names every link
from the site to the app.

## Development

The focused checks are:

| Command                                             | Coverage                                                        |
| --------------------------------------------------- | --------------------------------------------------------------- |
| `npm run brand:check --workspace @mokly-cloud/site` | Committed PNG matches the public SVG                            |
| `npm run site:build`                                | Cards, CSP-safe HTML, Markdown copies and the search index      |
| `npm run site:typecheck`                            | `astro check` and strict TypeScript                             |
| `npm run site:test`                                 | Content, settings, workflow, styles and built output            |
| `npm run site:links`                                | Built links, anchors, assets, CSS URLs, frames and search index |
| `npm run site:routes`                               | Regenerate the committed site-segment list in `mkc-domain`      |
| `npm run site:browser`                              | 320px route overflow, template checks and browser interactions  |
| `npm run site:lighthouse`                           | Report-only performance, accessibility, practices and SEO       |
| `npm run site:check`                                | Required checks above except Lighthouse                         |

Build before running `site:test`, links, browser or Lighthouse independently.
Browser checks serve `dist` on `MOKLY_SITE_PLAYWRIGHT_PORT` (default `4611`).
Use `@desktop` for 1440px and `@mobile` for 390px when one width covers the
test. Tests without a width tag run at both widths in light. Use `@scheme`
when a test reads scheme-dependent styles or behaviour. It adds a dark run
at the same width or widths. The `@narrow` tests in `pages.spec.ts` open
every route at 320px in light.
Lighthouse uses `MOKLY_SITE_LIGHTHOUSE_PORT` (default `4612`) and honors
`CHROME_PATH`; CI obtains the path from `scripts/chromium-path.mjs`. Install
Chromium once with:

```sh
npm exec --workspace @mokly-cloud/site -- playwright install chromium
```

The site reads the built workspace `@mokly/mokly` and `@mokly/viewer`
packages. Run `npm run build` from the repository root before direct site
build, check or development commands, and again after changing either package.

To add a public first segment or a root asset output, declare it in
`src/navigation.ts`. Run `npm run site:routes` to regenerate the committed
list `crates/mkc-domain/data/site-first-segments.json`, which the reserved
workspace names, the Worker and the app read. Then run
`npx tsx packages/desktop/scripts/site-segments.ts` to regenerate the desktop
shell's copy, and commit both files. The site build rejects undeclared outputs
and a stale list, and the desktop contract test rejects a stale copy.

Root Prettier includes this package, and its Astro plugin formats `.astro`
files. Root ESLint lints the TypeScript but does not parse `.astro` files;
`npm run site:typecheck` checks them with `astro check`.
`cargo xtask check` installs the single `package-lock.json`,
builds and verifies mockups, then runs the complete site gate. CI runs the
`cloud-site` suite as one job without a shard. The
[site shards](../../docs/protocol/cloud/repository-checks.md#mockup-and-site-shards)
say what each shard runs when you pass `--shard`, and the
[site checks](../../docs/protocol/cloud/site-delivery.md#checks) say which
suite runs each check. To run one shard, run
`cargo xtask check --suite cloud-site --shard 2/2` from the repository root. Lighthouse is a
separate visible CI job and does not block the required aggregate. Workflow
tests record reviewed immutable action pins, including the Electron download
cache used by the desktop job.
They also check the desktop release workflow's action pins and require its
secret references to stay in step environments.

### Content Boundaries

[Site content boundaries](./docs/content.md) gives the rules for the
documentation sections and the package guides, the fiction and the ahead
marks of the home and the pricing page, the gallery list, and the legal
documents.

### Deployment

[Deployment](./docs/delivery.md#deployment) gives the production deploy, the
pull request previews and their removal, and their settings.

### Key Code

See [site key code](./docs/key-code.md) for the build, page and test entry points.

### Related Docs

- [Architecture](../../docs/architecture/cloud-public-components.md)
- Repository setup (`docs/development/cloud.md#developer-get-started`) and the
  [TypeScript npm workspace](../README.md)
- [Public site](../../docs/protocol/cloud/site.md),
  [Site chrome](../../docs/protocol/cloud/site-chrome.md),
  [Site home copy](../../docs/protocol/cloud/site-copy.md),
  [Site pricing](../../docs/protocol/cloud/site-pricing.md),
  [Site changelog](../../docs/protocol/cloud/site-changelog.md),
  [Site docs](../../docs/protocol/cloud/site-docs.md),
  [Site docs layout](../../docs/protocol/cloud/site-docs-layout.md),
  [Site design](../../docs/protocol/cloud/site-design.md),
  [Site design components](../../docs/protocol/cloud/site-design-components.md),
  [Site design pages](../../docs/protocol/cloud/site-design-pages.md),
  [Site mockups](../../docs/protocol/cloud/site-mockups.md),
  [Site legal](../../docs/protocol/cloud/site-legal.md),
  [Site delivery](../../docs/protocol/cloud/site-delivery.md),
  [Site delivery islands](../../docs/protocol/cloud/site-delivery-islands.md),
  Site deployment (`docs/protocol/cloud/site-deployment.md`) and
  [Marketing site](../../docs/protocol/cloud/marketing-site.md)
- [Design tokens](../../docs/protocol/cloud/design-tokens.md) and the
  [viewer palette](../../docs/protocol/mokly-viewer-palette.md), which hold
  the Canvas values
- [Guides](../../docs/protocol/mokly-guides.md), which define the HTML sample
  fence
- [Billing](../../docs/protocol/cloud/billing.md) and
  [Agent usage](../../docs/protocol/cloud/agent-usage.md)
- Deployment runbook (`docs/ops/deploy.md#public-site`)
