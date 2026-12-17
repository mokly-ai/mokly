# Site Delivery And Deployment

This page continues the [site README](../README.md). It gives the static
output of the site, its headers and CSP, the brand assets that every
deployment publishes, and the deployment.

## Static Output

Generated social cards, Astro output and search output are not committed.
`public/_headers` and the Astro preview configuration both add
`Access-Control-Allow-Origin: *`, so any origin, a sandboxed frame with an
opaque origin included, can read the public static files. The same file emits
the site CSP. The build moves every inline script, Astro's island
bootstraps and the scheme island included, into content-hashed, same-origin
assets and rejects inline executable scripts or scripts loaded from outside
the page's own origin. Astro preview serves the production CSP so the browser
suite exercises that boundary. The development server sends the same CSP but
keeps those scripts inline, so the browser blocks them there: under
`npm run dev` the scheme control and the hydrated islands do not run. Preview
a build to see them. The two hydrated islands, Copy and search, start in the
browser's first idle moment, and at the latest one second after the page
reaches them, because a busy page can give the browser no idle moment.

The build writes the Markdown twin of each docs page beside the page, such as
`docs/start/install.md`, and `docs.md` and `llms.txt` at the root. A file name
alone gives these files a type without a charset, so the site sets each type:
`public/_headers` on Pages, each endpoint under `npm run dev`, and the
`vite.preview` proxy entry of `astro.config.mjs` on every preview. That entry
proxies nothing. Its bypass sets the type before Vite serves the file, so
`npm run preview` with each `astro preview` option, its background server and
the browser suite's preview all send the same types.

## Brand Assets

Every deployment publishes transparent brand assets for external consumers:

| Artwork     | Light surface                           | Dark surface                           | PNG size |
| ----------- | --------------------------------------- | -------------------------------------- | -------- |
| Full lockup | `/brand/mokly-logo-light.svg` or `.png` | `/brand/mokly-logo-dark.svg` or `.png` | 768×256  |
| Icon        | `/brand/mokly-icon-light.svg` or `.png` | `/brand/mokly-icon-dark.svg` or `.png` | 512×512  |

Prefix these paths with `https://mokly.ai` for the production URLs. Prefer SVG
when the consumer accepts it. `/brand/mokly-logo.svg`,
`/brand/mokly-logo.png`, `/brand/mokly-icon.svg` and
`/brand/mokly-icon.png` are stable aliases of the light-surface variants. The
lockup SVGs contain outlined lettering and have no external font dependency.
After changing a canonical variant SVG, regenerate the derived PNGs and
aliases:

```sh
npm run brand:build --workspace @mokly-cloud/site
```

## Deployment

The site deploys `dist` to the direct-upload Cloudflare Pages project
`mokly-site`; a private workflow deploys `main` at `https://<MKC_DOMAIN>`. For a
same-repository PR, `.github/workflows/site.yml` builds `dist` with no secret,
and the trusted `.github/workflows/pr-previews.yml` deploys it to branch
`pr-<number>` at `https://pr-<number>.mokly-site.pages.dev`. App links are inert
on that alias; the sticky comment names
`https://pr-<number>.preview.<MKC_DOMAIN>/sign-in` for review. Fork and Release
Please PRs skip build, deployment and cleanup.

The deploy requires repository variables `MKC_DOMAIN` and
`CLOUDFLARE_ACCOUNT_ID`, plus secret `CLOUDFLARE_PAGES_API_TOKEN` or its
`CLOUDFLARE_API_TOKEN` fallback. When a PR closes, `site.yml` records the close
with no secret. The trusted workflow checks through the API that the PR is
closed, then runs the default branch's `apps/site/scripts/cleanup.sh`, which
removes every matching Pages deployment, and marks the sticky site comment
inactive.
Provider failures retain the preview and report the reason. Pages applies the
checked-in `_headers` file to the static responses, matching local preview
behavior. The maintainer steps that create the
Pages project and attach the domain are in the
deployment runbook (`docs/ops/deploy.md#public-site`).
