# Protocol Docs

These docs hold the requirements and the decisions in force for Mokly Cloud:
the behavior that must stay aligned across the Rust services, the web app,
the mockups, and the open-source `@mokly/mokly` artifacts.

Each doc states observable behavior at a boundary and the decisions that
explain it. A doc is complete when a reader can tell, for every behavior at
its boundary, whether the code meets it; it does not say how the code meets
it. Code entry points live in the owning `README.md` under `### Key Code`.
Components and their boundaries live in the
[architecture doc](../../architecture/cloud-public-components.md).
Keep each doc near 250 lines. Split a longer doc when a change touches it.
Change a doc only when a requirement or a decision changes.
The private repository holds the other cloud protocol pages and their index
(`docs/protocol/cloud/private-index.md`).

## Index

- [Repository directories](./repository-directories.md) — directories, pinned
  toolchains and the verification entry of the public paths; the
  [Cargo workspace](./repository-cargo-workspace.md) owns crate naming, the
  public crates and their pinned dependencies, the
  [TypeScript layout](./repository-typescript.md) the npm packages, pins and
  tooling rules, the [checks](./repository-checks.md) the cloud suite rules
  that public code meets, the mockup and site shards and the CI jobs, and
  [generated files](./repository-generated-files.md) the ignore rules,
  untracked output trees and committed golden files.
- [Publication upload envelope](./publication-upload-envelope.md) — the
  exchange, envelope versions and errors; the [upload
  exchange](./publication-upload-exchange.md) owns the plan, blob and completion
  wire contract and [upload validation](./publication-plan-validation.md) the
  plan archive, ownership marker, hosting policy and comparison checks, with
  the [catalogue index](./publication-index-changes.md) versions, entry paths,
  Changes count and screens.
- [Mokly artifact compatibility](./mokly-artifact-compatibility.md) — workspace
  package boundary and drift checks; [fixture
  regeneration](./mokly-fixture-regeneration.md) defines fixture ownership,
  reproducible output, the moves and index corpus and the CLI failure codes.
- [Platform model](./platform-model.md) — entities, slugs, roles and project
  visibility, and [invitations and deletion](./platform-invitations-and-deletion.md)
  the invitation lifecycle and the deletion rules.
- [Billing](./billing.md) — plan catalogue, seat kinds, roles and product
  copy; [plan gates](./billing-plan-gates.md) owns the plan-gated writes and
  the downgrade, and [subscriptions](./billing-subscriptions.md) the plan
  derivation, trial, Stripe Checkout, Portal, the Stripe webhook route and
  configuration.
- [Authentication and sessions](./auth-sessions.md) — links, bearer
  credentials, cookies, rotation and CSRF. [Preview sign-in](./preview-sign-in.md)
  owns the password exchange, the configuration answer's password field and the
  sign-in section.
- [Operator switches](./operator-switches.md) — the notice, the switch of new
  accounts and the switch of agent messages that the operator sets while the
  service runs, their refusals and what the app shows.
- [OAuth server](./oauth-server.md) — known clients, discovery, codes, tokens,
  logins and revoke. [OAuth for outside apps](./oauth-outside-apps.md) owns the
  identity, the redirects, the scopes and the resource of an app that Mokly did
  not make. [OAuth pages](./oauth-pages.md) covers the approval and code pages.
- [MCP endpoint](./mcp-endpoint.md) — the server that outside AI agents call:
  credentials, transport, protocol versions and tools.
  [Threads](./mcp-endpoint-threads.md) covers the tool that creates a thread.
- [Scopes](./scopes.md) — the scope list, what each credential holds and the
  check point. [Route scopes](./scope-routes.md) lists the scope of each route.
- [API keys](./api-keys.md) — personal and project keys.
- [Authentication callbacks](./auth-callbacks.md) — provider-scoped browser
  landings, tab state, cleanup, recovery and resume behavior.
- [Email](./email.md) — the sign-in and invitation messages: typed content,
  copy, the delivered document and hosted delivery;
  [authoring](./email-authoring.md) owns the catalogue source, generation,
  committed templates and checks.
- [Feedback](./feedback.md) — the dialog that sends a message with files to
  the Mokly team, the files that it takes, the route and the daily limit.
- [GitHub App](./github-app.md) — provider contracts, installations,
  repository access and the webhook route; [requests](./github-app-requests.md)
  owns the commit author of agent branches and the pull request that
  **Open pull request** opens.
- [GitHub sign-in](./github-sign-in.md) — PKCE, verified identity linking and sessions.
- [REST API](./rest-api.md) — the Rust contract source and the reason
  catalogue; the [API surface](./rest-api-surface.md) owns the operations and
  their responses, [transport](./rest-transport.md) the request and response
  rules, limits, pagination, versions and the error envelope, and
  [config paths](./rest-api-config-paths.md) the
  config path read of an installed repository.
- [Live channel](./live-channel.md) — the WebSocket of each open project:
  authentication, access checks, messages, notices, client events, resync,
  limits, reconnect and close codes.
- [Live presence](./live-presence.md) — open projects, participant lists, live events,
  cursors, Go to, Follow and selections.
- [Product copy](./product-copy.md) — user-facing text rules for the product,
  marketing site, and mockups.
- [Mockup catalogue](./mockups.md) — public package boundary, registration,
  hierarchy and rendering;
  [links and flows](./mockup-links-and-flows.md) owns mock links, slug
  fixtures and use-case flows;
  [tooling](./mockup-tooling.md) owns configuration, commands and build output;
  [comparison base](./mockup-baselines.md) owns base selection and rendering,
  base dependencies, cache limits and trust;
  [verification](./mockup-verification.md) owns policy and browser checks;
  [source policy](./mockup-source-policy.md) owns the deterministic source
  rules.
- [Design tokens](./design-tokens.md) — shared light/dark visual values and
  accessibility constraints; [colors](./design-tokens-color.md) owns the color
  tables, the accent family and the surface families.
- [Shared controls](./shared-controls.md) — Firna package/peer pins, token
  mapping and ownership;
  [registrations](./shared-control-registrations.md) owns wrapper props and density;
  [rendering](./shared-control-rendering.md) owns the static document, link
  adaptation and module resolution;
  [overlays](./shared-control-overlays.md) owns static frames and viewer slots.
- [Folio chrome](./folio-chrome.md) — the product compositions: section,
  record row, form, state, wait, write in progress, write failure and
  selection;
  [viewer compositions](./folio-viewer.md) owns the depth, stage, top bar,
  publication pill, panels, publication rows, build card, dialog and layer,
  [account menu](./viewer-chrome-account.md#composition) and [check
  slot](./viewer-chrome-check.md#composition) own their compositions, and
  [account entry](./folio-chrome-account.md) the one account panel.
- [Public site](./site.md) — public routes, actions, the source rule,
  accessibility and ahead-of-release pages; [chrome](./site-chrome.md) owns
  the header, menu, footer and scheme control,
  [pricing](./site-pricing.md) the pricing page,
  [gallery](./site-gallery.md) the gallery's list, cards and copy, and
  [changelog](./site-changelog.md) the changelog sources and its version
  history.
- [Site home copy](./site-copy.md) — approved hero, demo spread, Specs panel,
  features and open foundation.
- [Site legal](./site-legal.md) — legal-document sources, operator facts,
  providers, retention, complaints and claim boundaries.
- [Site design](./site-design.md) — Canvas roles, type, layout and brand;
  [components](./site-design-components.md) owns the Canvas parts, buttons,
  header, menu, footer, document pages and code panel, and
  [pages](./site-design-pages.md) the look of the home, the changelog, the
  gallery and the pricing page.
- [Site mockups](./site-mockups.md) — site screen paths, tour and parity checks.
- [Site docs](./site-docs.md) — package/cloud content ownership, merged page
  model, navigation and verification; [layout](./site-docs-layout.md) owns the
  Layers and Inspect panels, the page frame, narrow widths, code blocks,
  search and the HTML sample band.
- [Site delivery](./site-delivery.md) — static build, checks and direct-upload
  Cloudflare Pages workflow; [islands](./site-delivery-islands.md) owns the
  script islands and the build-time rendering of HTML samples.
- [Marketing boundary](./marketing-site.md) — route ownership and
  cross-origin links between `apps/site` and `packages/app`.

- [Product navigation](./product-navigation.md) — routes, resolution and
  fallbacks, and the navigation shell;
  [accounts and roles](./product-accounts-and-roles.md) owns account entry,
  onboarding, roles, slugs and screen states.
- [Web application](./web-app.md) — the Expo app: pins, document and
  styling, routes and accessibility; the [API client](./web-api-client.md)
  owns the session, requests and the generated client.
- [Web product shell](./web-product-shell.md) — settings history, viewer host
  composition and outbound links.
- [Desktop distribution and verification](./desktop-distribution.md) — packaging,
  updates and the Electron smoke contract.
- [Desktop application](./desktop-app.md) — the Electron shell: the bundled
  export and its origin, API and catalogue admission, navigation, browser
  sign-in and its scheme handoff, web setup, distribution, updates and the
  deferred local mode; [bundle and origin](./desktop-bundle.md) owns the
  privileged scheme, the desktop origin, the renderer settings and the window
  lifecycle, and [sign-in](./desktop-sign-in.md) owns the window's entry
  screen, the browser step, the scheme handoff and the tokens in the shell.
- [Settings dialog](./settings-dialog.md) — settings panes over the working page, URL grammar, mobile routes;
  [states](./settings-dialog-states.md) owns pane loading, writes, failures and address editing;
  [GitHub accounts](./settings-dialog-github.md) owns the workspace account pane;
  [Agents panes](./settings-dialog-agents.md) owns the two panes of agent logins.
- [Settings mockups](./settings-mockups.md) — pane paths, states and modal/layer drawings.
- [Viewer](./viewer.md) — the viewer as the application, the private artifact
  limit and catalogue isolation; [Viewer host](./viewer-host.md) owns the
  `@mokly/viewer` host boundary and the version failure.
- [Viewer catalogue](./viewer-catalogue.md) — index and entry detail fetch,
  version gate, the package-owned read model and snapshot selection.
- [Viewer chrome](./viewer-chrome.md) — slots, the bar's actions, overlays,
  publication context and mockups; [account menu](./viewer-chrome-account.md)
  owns the avatar trigger, the account menu with Theme, Settings, Docs,
  Changelog and Sign out, and More's account rows,
  [cloud machine](./viewer-chrome-cloud.md) owns the cloud in the bar, the status
  that it opens and the setup steps of a start, [check
  slot](./viewer-chrome-check.md) owns the check in the Changes section,
  [command palette](./viewer-chrome-palette.md) owns the search, its tabs and its
  keys, [threads](./viewer-chrome-threads.md) the Threads panel, a thread's menu,
  address and pill, with the [New thread box](./viewer-chrome-new-thread.md), and
  [agents panel](./viewer-chrome-agent.md) the Agent tab of the right panel with its [diffs](./viewer-chrome-agent-diffs.md), its [replies](./viewer-chrome-agent-replies.md) and the [live stage](./viewer-chrome-live-stage.md).
- [Viewer address state](./viewer-address-state.md) — controlled selection,
  query grammar, alias round trips, panels and browser history.
  [Viewer paths](./viewer-paths.md) gives the branch and the screen in the path.
- [Viewer read model](./viewer-read-model.md) — visibility, branch/PR/history reads,
  comparison-backed screen projection and canonical sharing.
  [Viewer history](./viewer-history.md) gives the commit list of each
  reference, `listHistory` and the History tab.
- [Threads](./threads.md) — the named pieces of work of a project: their
  branches, titles, routes and notices.
- [Screen comments](./screen-comments.md) — comment threads on a screen or a part: anchors, places, scope, read-only threads, access, deletes and retention.
  Its [routes](./screen-comments-routes.md) give the API contract, its
  [notices](./screen-comments-notices.md) the live notices and the reads that
  follow them, and its [viewer](./screen-comments-viewer.md) page what the app
  shows.
- [Approvals](./approvals.md) — review-phase draft: identity, staleness, optional gate and audit.
- [Product mockups](./product-mockups.md) — complete screen/state inventory and journeys.
- Product inventories: [account](./product-mockups-account.md) with its
  [desktop app](./product-mockups-account-desktop.md) drawings,
  [install steps](./product-mockups-account-steps.md) and
  [invitations](./product-mockups-account-invitation.md),
  [settings](./product-mockups-settings.md),
  [Checkout landings](./product-mockups-checkout-landings.md),
  [viewer](./product-mockups-viewer.md)
  with its [builds](./product-mockups-viewer-builds.md), its
  [agents panel](./product-mockups-viewer-agent.md), its
  [presence](./product-mockups-viewer-presence.md) and its
  [comments](./product-mockups-viewer-comments.md), and
  [Mac app](./product-mockups-mac-app.md).
- [Product recovery](./product-mockups-recovery.md) — the screen for an
  unmatched product path. [Mockup flows](./product-mockups-flows.md) lists the
  screens in each product journey.
- [Product API](../../api/README.md) — the OpenAPI document generated from the
  Rust contract, and its conventions.

- [Catalogue access](./catalogue-access.md) — the grant route, the grant
  exchange at the publication host and the catalogue cookie; the
  [session host](./catalogue-session-host.md) serves the live screens of agent
  branches.
- [Changes check](./changes-check.md) — the name, link, text and conclusion of
  the check run of each ready publication, and of each cloud build.
- [Cloud builds](./cloud-builds.md) — availability, triggers, the build record
  and supersession, with the [runner](./cloud-build-runner.md), the
  [build API](./cloud-build-api.md), [viewer cards and output](./viewer-builds.md)
  and [viewer build navigation](./viewer-build-navigation.md).
- [Agent sessions](./agent-sessions.md) — branches, sessions, roles and Open
  pull request; its [turns](./agent-sessions-turns.md), [routes](./agent-sessions-routes.md) with the [pull request route](./agent-sessions-pull-request-route.md), [diffs](./agent-sessions-diffs.md), [context](./agent-sessions-context.md),
  the sandbox lifecycle in [sandboxes](./agent-sessions-sandbox.md)
  and [ends](./agent-sessions-sandbox-ends.md), [names and tabs](./agent-sessions-names-and-tabs.md)
  and [notices](./agent-sessions-notices.md);
  [agent logins](./agent-logins.md) the model credentials, their routes and the
  login order, and [agent usage](./agent-usage.md) the pools, the overage and
  its [notices](./agent-usage-notices.md).
- [Connected machines: routes and notices](./connected-machines-routes.md) —
  the host side of `mokly connect`: the exchange, the link upgrade and the
  notices of a link.

## Boundary With The Open-Source Protocol

[Boundary with the open-source protocol](./open-source-protocol-boundary.md)
says which contracts the Mokly protocol docs own and how docs here use them.
