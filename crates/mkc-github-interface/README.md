# mkc-github-interface

Typed GitHub App provider contracts for Mokly Cloud. The GitHub services in
`mkc-api` and the publication and build check workers in `mkc-publications`
depend on these traits. `mkc-github` implements every trait except `CheckRuns`
over HTTP, and `mkc-publications` implements `CheckRuns` over `Checks`. Depend
on this crate from a service that needs GitHub behavior and inject the traits,
so the service never depends on the HTTP implementation.

## Responsibilities

Own the App authentication, installation credential, repository, check, pull
request and user identity contracts, the HTTP and webhook-verification seams,
and the narrow idempotent check-run contract the publication and build check
workers deliver through.

## What This Crate Does

`AppJwt`, `Tokens`, `Repositories`, `Checks`, `PullRequests`,
`UserPullRequests`, `UserTokens` and `Identities` are synchronous, thread-safe behavior
contracts; call them on a blocking worker. `Clock`, `Sleeper`, `TokenCache`,
`TokenIssuer`, `Http` and `WebhookVerifier` are the replaceable seams an
adapter composes. Every trait has a unimock API.

`error::Error` exposes the handled outcomes `InvalidRequest`, `Unauthorized`,
`Forbidden`, `NotFound`, `InvalidCode`, `RateLimited { retry_after }`,
`Unavailable`, `Http { status }`, which keeps any other client HTTP status,
and `ResponseTooLarge`, a response past the client's size bound; unhandled
provider and transport failures keep their typed sources in `Internal`.
`Repositories::tree` returns the blob paths of a commit's recursive Git tree
and GitHub's truncation flag; the caller decides which paths it needs. `Secret` redacts `Debug` and has no serialization. Installation
IDs and provider record IDs are GitHub integers; product UUIDs belong to
`mkc-domain`. `Tokens::repository_read` and `TokenIssuer::issue_repository`
define uncached single-repository Contents-read credential minting for a build
attempt. An installation owner is a `User`, `Organization`, `Bot` or
`Enterprise` account, and which of them may connect to a Mokly organization is
the caller's policy.

`checks::Checks` lists a head's Mokly runs for one App, and creates, updates
and rerequests check runs. The list includes all runs so callers can reconcile
a lost create response; callers supply a stable external ID and own
reconciliation after an uncertain write. `check::CheckRuns::upsert` is the
boundary of the publication and build check workers: it accepts the project
ID, the lifecycle status and a conclusion exactly when completed, and
reconciles by repository, head SHA and stable external ID, so repeated calls
update the same check after a lost response or a worker crash.
`check::Error::is_permanent` separates validation failures and non-transient
client responses from timeouts, transport failures, 5xx, HTTP 408 and 429 and
provider-confirmed rate limits; only permanent errors consume the worker's
dead-letter budget.

`Identities::exchange` returns a `UserGrant`: the user access token and,
when the App issues expiring user tokens, the refresh token and the lifetimes
of both tokens; its `Debug` output redacts each token. An `Account` carries the
optional display `name` that GitHub gives as null when the account has none.

Pull request metadata includes the merged state and the nullable author login
from both detail and list responses; a missing provider user stays null, and
callers never invent an author. Head and base refs also carry nullable
repository IDs; a deleted repository stays absent. Reviews and review comments
are provider operations only; no product feature uses them.
`UserPullRequests` makes each call with a member's user token. GitHub then
names the member as the author and checks the member's access.

- `create` opens a `NewPullRequest` between two branches of one repository.
  It gives `CreateOutcome::Opened`, or `CreateOutcome::Refused` for GitHub's
  HTTP 422. The `CreateRefusal` says whether GitHub named the head, the base
  or neither branch. A refusal is an outcome, not an error.
- `list_by_head` reads the pull requests that a `HeadPullRequests` selects:
  a state, a head branch of the repository itself and an optional base. It
  gives one page, the newest 100.
- `ahead_by` gives the number of commits that a head branch has and a base
  branch lacks, from GitHub's compare.

Account linking and organization authorization belong to `mkc-api`, and
persistence to `mkc-store-interface`.

`UserTokens` holds the App's two calls on a member's user token, both with
the App's client ID and client secret. `scoped` asks GitHub for a token of
one repository, named by a `TokenScope` of the installation's account and the
repository, with Contents write, Pull requests write and Metadata read. Its
`ScopedToken` carries GitHub's optional expiry, and its `Debug` output hides
the token. `revoke` ends a token: `Revocation::Revoked` when GitHub revoked
it, and `Revocation::Gone` when GitHub no longer knew it. The calls have their
own `user_tokens::Error`, because a 404 means a refused user token on one call
and an ended token on the other. A `Request` carries one optional
`Credential`: `Credential::Bearer` with a token, or `Credential::Basic` with
the `BasicAuth` of the App's client ID and secret, which has no `Debug`. So
the type rules out a request with two credentials.

## Quick Start

```rust
use mkc_github_interface::checks::{Checks, Create};
use mkc_github_interface::error::Result;

fn publish(checks: &dyn Checks, installation: i64, input: &Create) -> Result<i64> {
    Ok(checks.create(installation, "owner/repository", input)?.id)
}
```

## Development

```sh
cargo test -p mkc-github-interface
cargo clippy -p mkc-github-interface --all-targets -- -D warnings
```

Test a service against the exported unimock APIs; only `mkc-github` reaches
live GitHub.

### Key Code

- [credentials.rs](./src/credentials.rs) — `Secret`, `InstallationToken` and the `Clock`, `Sleeper`, `AppJwt`, `TokenIssuer`, `TokenCache` and `Tokens` seams, including the uncached single-repository `Tokens::repository_read` a build attempt uses.
- [check.rs](./src/check.rs) — `CheckRuns::upsert`, the idempotent check-run boundary of the publication and build check workers, with its `CheckRun`, `Conclusion` and `Error::is_permanent`.
- [checks.rs](./src/checks.rs) — `Checks`, the provider list, create, update and rerequest contract, and its `Create`, `Update`, `Output`, `Status` and `Conclusion` values.
- [repositories.rs](./src/repositories.rs) — `Repositories`, the installation, repository list, branch and commit tree reads, and the `Installation`, `Account` (with its optional display name), `AccountKind` and `Tree` values. A branch read's `Commit` gives the head's `committed_at()`, the committer date, or `None` when GitHub gives no readable date, so the read never fails on it.
- [pull_requests.rs](./src/pull_requests.rs) — `PullRequests`, the detail and list reads and the review and comment operations, and `PullRequest` with its nullable author. `UserPullRequests` opens a `NewPullRequest` and reads pull requests by head and the compare of two branches with a member's user token. `CreateOutcome` and `CreateRefusal` give GitHub's answer to a create, and `HeadPullRequests` selects a read by head.
- [identity.rs](./src/identity.rs) — `Identities`, the OAuth code exchange and its `UserGrant`, and the user, email, installation and membership evidence read during a callback.
- [user_tokens.rs](./src/user_tokens.rs) — `UserTokens`, the App's scoped-token and revoke calls on a member's user token, with `TokenScope`, `ScopedToken`, `Revocation` and their own `Error`.
- [http.rs](./src/http.rs) — `Http`, `Request`, `Response`, `Method` and `Endpoint`, the recorded HTTP boundary that keeps consumers independent of reqwest, and `Credential` with `BasicAuth`, the one optional credential of a request.
- [webhooks.rs](./src/webhooks.rs) — `WebhookVerifier`, the raw-body signature check.
- [error.rs](./src/error.rs) — `Error`, the shared provider outcomes, and `Result`.

### Related Docs

- [GitHub App](../../docs/protocol/cloud/github-app.md)
- [GitHub App requests](../../docs/protocol/cloud/github-app-requests.md#the-github-token-of-a-turn) — the GitHub token of a turn.
- [GitHub sign-in](../../docs/protocol/cloud/github-sign-in.md)
- [Changes check](../../docs/protocol/cloud/changes-check.md)
- [Architecture](../../docs/architecture/cloud.md) — the components, their boundaries, and the data flows this crate takes part in.
