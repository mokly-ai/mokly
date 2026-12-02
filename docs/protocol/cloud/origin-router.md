# Origin Router

Status: The router still proxies app paths to the GKE `app` workload through its internal `app-origin` hosts. The [router switch item](../../../plans/follow-ups/app-router-switch-to-pages.md) serves them from the app's two Pages projects.

The Cloudflare Worker gives the marketing site and Mokly application one public
origin. `D` is the app/API zone apex (`mokly.ai` in production). The Worker
selects the site's Pages project or one of the app's two Pages projects:
`mokly-app` for production and `mokly-app-preview` for the previews. It
deploys none of them and renders no page. The
[architecture doc](../../architecture/cloud.md) places it in front of the
public origin only.

## Routes And Ownership

Wrangler binds exactly two routes:

| Route           | Ownership                                                   |
| --------------- | ----------------------------------------------------------- |
| `D/*`           | Production site pass-through or app proxy, selected by path |
| `*.preview.D/*` | Preview app proxy for every path                            |

`apps/worker` owns the script, the plain-text `DOMAIN` and app project
bindings, and both routes by app/API zone ID. The deploy workflow applies them
on configured pushes and manual dispatches from `main`. Terraform owns neither
edge resource. Foundation Terraform owns the
supporting `*.preview.D` and `*.preview.api.D` proxied A records on the shared
regional preview address and the shared Advanced Certificate Manager pack.
Stable environment records belong to their environment state.

Once cloud image publication is configured, the Worker account, token, domain
and zone are all required. A missing value stops promotion before the
main-preview Terraform plan, so DNS cannot move to Worker-dependent hosts while
the router is absent. Only a repository with cloud deployment wholly
unconfigured may accept the explicit Worker skip.

The Worker token is a Secret Manager version under the protected
`mkc-cloudflare-worker-token` ID. Only the GitHub deploy service account can
access it, after GCP verifies the repository IDs and `deploy.yml` workflow ref
on `refs/heads/main`. The token reaches only the Wrangler deployment and is
discarded when Wrangler finishes. No repository secret contains the token, so
selecting a different branch for `workflow_dispatch` cannot expose it by
changing that branch's workflow definition.

On production, the exact root, a path whose first segment belongs to the site,
and `/.well-known/acme-challenge/…` pass through unchanged to the site's Pages
project. Every other path goes to the app. The site, the Worker and the
reserved workspace names share one route inventory. A new site route must
land in that inventory before release so a workspace cannot claim it and
the Worker cannot send it to the app. Only the production apex is shared: a PR
site preview keeps its `pr-N.mokly-site.pages.dev` Pages alias and an app
preview is `<label>.preview.D`, because every same-repository pull request
gets a site preview while only a labelled one gets an app preview, so the two
cannot be assumed to exist together.

Every preview path goes to the app. Preview hosts have no site pass-through or
synthetic outside-app document. Unmatched app routes render the single-page
Mokly not-found state with one `/dashboard` recovery action and no product-data
read; the reserved `/_sitemap` address renders that same state. The Worker does
not duplicate the app's route table. A
matched workspace or project route whose resource is unknown or inaccessible uses the authorized recovery in
[Product navigation](./product-navigation.md). Production paths outside the
site segments use those same app rules; a missing path beneath a site segment
uses the site's own 404.

## Preview Labels And Branches

A preview host is exactly `<label>.preview.D`. Accepted labels are:

- `pr-N`, where `N` is a positive decimal of at most nine digits without a
  leading zero, mapping to the preview branch `pr-N` of `mokly-app-preview`.
- `br-<branch>`, where the whole DNS label is at most 63 characters and the
  branch part contains lowercase ASCII letters, digits and interior hyphens.
  `br-main` maps to `main-preview`, the production branch of
  `mokly-app-preview`. No other branch label has an app build.

Production maps `D` to `production`, the production branch of `mokly-app`.
Matching is case-sensitive after URL hostname normalization. Empty, extra,
Unicode or underscore labels and invalid numbers are rejected without a Pages
request. A valid label with no app build, or whose branch has no deployment,
receives the router's no-store 404. Neither an unprovisioned label nor a
rejected one falls through to the production site or to the build of another
branch.

| Public host         | Pages project       | Branch         | Pages address                      |
| ------------------- | ------------------- | -------------- | ---------------------------------- |
| `D`                 | `mokly-app`         | `production`   | `mokly-app.pages.dev`              |
| `br-main.preview.D` | `mokly-app-preview` | `main-preview` | `mokly-app-preview.pages.dev`      |
| `pr-N.preview.D`    | `mokly-app-preview` | `pr-N`         | `pr-N.mokly-app-preview.pages.dev` |

Each build also answers at its Pages address, which only the Worker and the
[deployment smoke checks](./deployment-smoke-checks.md) use. Nothing in the
site, app, API, email, provider registration or user-facing responses links
to a Pages address of either app project.

## Requests And Responses

The exact `/_router-health` path returns `200`, body `ok` as
`text/plain; charset=UTF-8`, `Cache-Control: no-store`, and no origin request.
On preview it also carries `X-Robots-Tag: noindex`.

Site pass-through preserves the complete request and Pages response. App
requests keep their method, path, query, headers and body and go to the
environment's branch. When the branch answers 404 for a path without a file
extension, the Worker answers with the branch's app document instead, so
every product route renders the app; a missing asset keeps its 404. The Worker
removes `Access-Control-Allow-Origin` and `Referrer-Policy`, which Pages adds
to every response, so an app response carries only the content headers that
describe the file and the security and caching headers that
[Web application](./web-app.md#hosting) defines. App subrequests disable
Cloudflare caching with a negative cache TTL for every status, so the build's
`Cache-Control` reaches the client untouched.
A zero TTL is rejected because it caches with an immediate expiry and rewrites
`Cache-Control` to the zone browser TTL, which strips `immutable` from hashed
assets and makes browsers hold the app document for hours. The Worker streams
status and bytes without parsing HTML.

Absolute or scheme-relative targets on a Pages address of either app project
in `Location`, `Content-Location` and each angle-bracket target in `Link` are
rewritten to `https` and the public request host, preserving path, query and
fragment. Relative and unrelated targets remain byte-for-byte unchanged. On
preview, the Worker replaces any `X-Robots-Tag` value with `noindex` on health,
app and error responses. It does not alter `Content-Security-Policy`,
`Cache-Control`, `Content-Type` or any other header that the build sets.

A deployed branch's HTTP response never becomes the router 404; only a label
with no app build, or whose branch has no deployment, does. Synthetic 404s
have an empty body, `text/plain; charset=UTF-8`, `Cache-Control: no-store`,
and preview `noindex` where applicable. See
[PR previews](./pr-preview-environments.md) for ownership and TLS.

The Worker holds no secret, sets no cookie, authenticates no reader and calls no
API. Its only runtime values are `D` and the names of the app's two Pages
projects; Wrangler also receives the zone ID while attaching routes. The
[deployment smoke checks](./deployment-smoke-checks.md) prove both origins,
whole-host preview routing and the preview indexing boundary after every
rollout.
