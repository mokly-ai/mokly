# Site Legal Documents

This contract defines the Terms, Privacy, Complaints and Security documents on
the public site. [Site](./site.md) owns their routes and shared navigation;
[Site design](./site-design.md) owns their presentation.

## Source And Rendering

- The four source documents are Markdown in this repository. JSX and MDX are
  not accepted as legal-document source.
- Frontmatter declares a nonempty `title` and an approved `effective` date.
  The rendered intro shows that date in `en-GB` form.
- Every document uses the shared readable column and ends with links to the
  other three. The shared footer reaches all four.
- Site-relative Markdown links connect the documents. External authority links
  may point to the ICO or Companies House where useful.
- Each document is substantive: it carries its complete numbered section
  inventory, names the confirmed operator where the operator is a party, and
  holds no placeholder copy.

## Operator And Scope

- Mokly is provided by Firna Ltd, company number 09018453,
  registered in England and Wales at 26 John Hogan V C Road, Manchester,
  England, M40 7QU.
- The service contact is `hello@mokly.ai` for general, privacy, complaint and
  vulnerability messages until a separately monitored address is established.
- Terms apply to the hosted Mokly Cloud service. The open-source Mokly CLI
  remains governed by its published MIT license.
- Customers keep ownership of their repository and publication content while
  granting only the rights needed to provide, secure, support and maintain the
  hosted service.
- England and Wales govern the service terms, subject to rights that applicable
  law does not permit the terms to limit.

## Data And Providers

- Production application records, PostgreSQL data, publication files and the
  attachments of agent sessions are hosted in Google Cloud's `us-central1`
  region in Iowa, United States.
- Cloudflare handles the public site, DNS, TLS and limited request metadata at
  its edge. GitHub processes authentication and repository-integration data;
  Google processes the authentication data of Google sign-in; Postmark
  processes service email.
- The Terms state the duty to protect each account that a person uses to sign
  in, and give provider purposes as examples. They hold no closed list of
  sign-in methods or providers, so they stay true when one is added. The
  Security page describes the current ways to sign in, and the Privacy Policy
  names the recipients.
- The public site sets no cookies and runs no analytics. It keeps three items in
  browser storage and sends none to Mokly: the scheme choice and the
  [zoom](./site-chrome.md#zoom-control) of
  [Site chrome](./site-chrome.md#scheme-control), and the tree position of
  [Site docs layout](./site-docs-layout.md#tree-scroll).
- The application uses the session, catalogue-access and browser-storage
  mechanisms defined by [Authentication](./auth-sessions.md),
  [Callbacks](./auth-callbacks.md), [Desktop sign-in](./desktop-sign-in.md),
  Catalogue hosting (`docs/protocol/cloud/catalogue-hosting.md`) and the signed-in key of
  [Signed-in readers](./marketing-site.md#signed-in-readers). It also keeps two
  preferences on the device, the [Theme](./viewer-chrome-account.md#theme)
  choice and the [single-key switch](./viewer-host.md#host-keys) of the
  viewer. The Privacy Policy names each of these items and the `SameSite` value
  of the session cookie. It says that the desktop app keeps its sign-in in
  encrypted storage when the computer offers it or in memory until the app
  quits.
- For each item that the site keeps and for each preference, the Privacy Policy
  gives the purpose, says that the item stays in the browser, and says how to
  remove it.
- The documents name API keys and signed-in apps, with their sign-in tokens,
  among the credentials that a person protects. The Security page says that
  API keys and sign-in tokens hold 256 random bits, and that Mokly stores only
  a SHA-256 digest of each.
- Provider and international-transfer statements distinguish the UK operator
  from US hosting and other provider processing. They do not claim UK hosting.
- The controller/processor distinction names Firna Ltd as
  controller for service operation and the customer as the normal controller
  for personal data included in customer-authored publication content.

## Retention And Complaints

- Authentication periods match the deployed schedule: magic-link records are
  normally pruned seven days after their 15-minute expiry; sign-in codes of
  the CLI and the desktop app, stored as hashes, expire after five minutes and
  are normally pruned seven days after expiry; a signed-in app ends at its
  revoke, after 30 days without use, or 12 months after **Allow**, whichever
  comes first, and its record is normally pruned seven days after that end;
  expired sessions
  and rate-limit records are normally pruned after one day; sessions have a
  30-day absolute and seven-day idle lifetime.
- Days of use: the service records each UTC day on which a person used Mokly in
  a browser or a signed-in app, and nothing about what the person did. Each
  request with a browser session or an app login counts, so a page or an app that
  stays open can count without the person. The use of an API key does not. A day is
  normally pruned after 60 days, except the most recent day of each person,
  which stays until the account is deleted. The Privacy Policy names the
  record, its purpose, which is to count the people who use Mokly and to see
  when an account was last used, its lawful basis and its periods. It says that
  the application runs no other product analytics.
- Publication wording states that successful publications remain until their
  project or workspace is deleted, whatever their age, branch or pull request
  state. Failed-attempt records become eligible for removal 30 days after the
  attempt starts; the wording promises no exact deletion day. Daily cleanup
  removes eligible attempt records, recovers abandoned uploads and removes
  expired access grants. The wording explains the 24-hour unreferenced-object
  grace, deletion retry and provider soft-delete boundary.
- Expired GitHub OAuth-flow hashes are retained for one day. Terminal raw
  webhook deliveries are retained for 30 days; active queue records are not
  deleted by age.
- Google OAuth flows expire after ten minutes, and their hashes are retained
  for one day after expiry, as the [Google sign-in](#google-sign-in) section
  says.
- Backup wording matches seven daily Cloud SQL backups, seven days of
  point-in-time recovery, versioned file storage for publication files and
  attached files, a seven-day provider soft-delete window and 30-day
  noncurrent-version eligibility.
- Privacy and other data-protection complaints are acknowledged within 30
  days. Other complaints are acknowledged promptly; no unsupported final
  response deadline is invented.
- Privacy rights name the ICO and remain qualified where security, legal or
  controller obligations apply.
- The Terms direct workspace deletion to `hello@mokly.ai` until a reviewed
  self-service settings flow exists; they do not imply that the current app
  exposes that control.

## Claim Boundary

The documents describe shipped service behavior and current infrastructure.
They do not claim a certification, independent audit, support SLA, restore
test, analytics system, paid plan, bug bounty, anonymization, scheduled
cleanup or security control that this repository does not establish. Legal
prose does not reuse the MIT license as service terms. Any provider, region,
retention, identity, control or browser storage change must update this
contract and the affected Markdown in the same change.

## Agent Features

- The Privacy Policy and the Security page state each fact of this section
  with the condition of the switch that starts it: "where Mokly offers agent
  sessions"; for the kept GitHub user token, which the key that seals agent
  logins starts, "where Mokly offers agent sessions or agent logins"; or the
  act of the person that starts the processing, such as saving an agent login,
  uploading a file or starting a turn. Decision: one conditional text, rather than a text that
  names an environment, because the site publishes one text for every
  environment from `main`, so the text must be true where agent sessions are
  on, where they are off, and where only agent logins are on.
- Each fact below is on at least one page: the Privacy Policy states each topic,
  and the Security page the kept token, the token of a turn and the saved
  logins.
- Kept GitHub user token (`docs/protocol/cloud/github-sign-in-server.md#web-flow`): where Mokly offers
  agent sessions or agent logins, a GitHub sign-in or connection can keep the
  member's user access token, refresh token and expiry, encrypted; Mokly
  refreshes an expiring token before use and uses it to have GitHub make the
  token of a turn and to open the pull requests that the member asks for; a
  later sign-in or connection that keeps one replaces it, a GitHub disconnect or
  an account deletion deletes it, and a token that GitHub refuses to refresh
  stays until then; the installation flow keeps no token, and every other
  provider credential is discarded after the callback.
- Token of a turn (`docs/protocol/cloud/github-app-requests-server.md#the-github-token-of-a-turn`): Mokly
  makes one only when a turn needs GitHub access and Mokly holds a usable user
  token of its starter, and the agent can push and open a pull request with it;
  it covers only the repository of the agent branch, with its stated
  permissions, where both the App and the member can write; the user token
  never enters a sandbox; Mokly keeps it, encrypted, until its turn ends or a
  new token replaces it, and then until Mokly has revoked it or it has expired,
  also after a project or workspace deletion; Mokly retries a failed
  revocation.
- [Saved agent logins](./agent-logins.md): a member's Claude subscription token,
  Anthropic API key or own endpoint, and a workspace's API key or own endpoint,
  saved by an owner or an admin; an own endpoint is stored as its address and
  its key; Mokly encrypts these logins and both GitHub tokens with AES-256-GCM
  beside the provider's encryption at rest, and only the API receives the keys;
  a read never returns the key, the token or the address; Mokly sends no login
  into a sandbox and adds it to each model request outside it; a login stays
  until it is replaced or removed, or its account or workspace is deleted.
- Recipients of a turn: Anthropic (`docs/protocol/cloud/model-gateway.md`) is a provider and a
  recipient; a turn uses the starter's login, the workspace login, then Mokly
  credits; Anthropic serves turns on a subscription, an API key or credits, a
  saved subscription or key under the Anthropic account of its member or
  workspace, and an own endpoint sends the turn to its service; a turn's model
  requests carry the session's messages and the content that the agent reads or
  writes in its sandbox; [GitHub](./github-app-requests.md#agent-branches)
  receives the pushes and pull requests; each commit's author and committer is
  the display name of the starter's GitHub account, or its GitHub login when
  the account has no usable display name, with the account's no-reply address.
- [Session titles](./agent-sessions-names-and-tabs.md#session-titles): where
  Mokly names sessions with Anthropic's model, which needs a title key, Mokly
  sends Anthropic at most the first 4,000 characters of the first message and
  nothing else, with its own key, never a saved login, and a request that fails
  or that Anthropic refuses gives the first-line title; where Mokly does not
  name sessions with the model, the title is the first line, and no part of the
  message goes to Anthropic for the title.
- [Agent session data](./agent-sessions.md): a data category, the purposes of
  sessions and of the kept user token with the lawful basis of contract, and
  retention (`docs/protocol/cloud/persistence-boundaries.md`) of branches and sessions, with their
  messages, logs and turns, until their project or workspace is deleted.
- [Attachments](./agent-sessions-attachments.md#retention): with the act of
  upload as their condition, the Privacy Policy states that Mokly collects
  each file that a member uploads to attach to a message, with its name, type
  and size, and that Mokly stores it and attaches it to the message that names
  it; an upload that no message names expires 24 hours after the upload, and
  Mokly then deletes it. This wording promises no exact deletion time, because
  the cleanup comes after the expiry. Mokly keeps a sent attachment until its
  project or workspace is deleted. A file that the agent reads reaches
  Anthropic, or the service of an own endpoint, in the model requests of the
  turn. Decision: the upload facts have no agent session condition, because
  the upload route takes a file in every deployment.
- Both pages state the storage recovery facts once for the file store, which
  holds publication files and attached files: the provider soft-delete window
  and the noncurrent versions apply to every object of the store, with no
  feature condition. Decision: one statement for the store, rather than one
  for each feature, because the store, not a feature switch, starts this
  processing.
- [Screen cookie](./catalogue-session-host.md#screen-grants): section 9 of the
  Privacy Policy names the screen cookie of the session host, which lets a
  member view an agent branch's live screens, and says that it is partitioned,
  Secure and HttpOnly and lasts five minutes.

## Google Sign-In

- The Privacy Policy and the Security page state each fact of
  [Google sign-in](./google-sign-in.md) with the act that starts it: "when
  you sign in with Google". Decision: the act condition, rather than a text
  that names an environment, because the site publishes one text for every
  environment, and Google sign-in is off in PR previews and wherever no Google
  client is configured.
- The Privacy Policy names Google as a source and a recipient of
  authentication data. Mokly sends Google the sign-in request. Google sends
  Mokly the Google account identifier, the email address, whether Google has
  verified that address and, for an account of a Google organization, its
  domain. Google also sends a short-lived access token, which Mokly does not
  use.
- The Privacy Policy says that Mokly keeps the Google account identifier,
  linked to the Mokly account, while that account exists. It says that the
  verified address signs in to the Mokly account with that email, or creates
  that account. It says that Mokly keeps no Google token and no other Google
  profile data, and that a changed Google address does not change the Mokly
  email.
- The Privacy Policy gives the purpose, sign-in, with the lawful basis of
  contract. It says that Mokly uses Google user data only to sign the person
  in, because Google's brand verification requires the policy to disclose how
  the app accesses, uses, stores and shares Google user data.
- Both pages state the retention of the flow: it expires after ten minutes,
  and Mokly stores its state and verifier only as digests, whose records are
  normally removed one day after expiry.
- The Security page says that Google sign-in uses OAuth state, an S256
  challenge and an exact redirect address, and that Mokly accepts only an
  address that Google marks as verified.
