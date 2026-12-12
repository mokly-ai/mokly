# mkc-github

The GitHub App HTTP implementation for Mokly Cloud. It implements the
`mkc-github-interface` traits over reqwest: App JWT signing, installation
token caching, webhook signature verification and the typed REST and OAuth
requests. Construct the adapters at a composition root and inject the trait
objects into the GitHub services in `mkc-api`; the crate implements the
`Checks` trait that the `mkc-publications` check adapter delivers check runs
through, and the services never depend on this crate.

## Responsibilities

Sign App JWTs, cache installation tokens, verify webhook signatures and execute
typed GitHub REST and OAuth requests through reqwest.

## What This Crate Does

`GitHub` is one struct that implements `Repositories`, `Checks`,
`PullRequests`, `UserPullRequests`, `UserTokens` and `Identities` from injected `Http`,
`Tokens` and `AppJwt` trait objects. `ReqwestFactory`, `RsaSignerFactory` and
`CachedTokensFactory` return those trait objects, and `SystemClock` and
`ThreadSleeper` are the native `Clock` and `Sleeper`. Methods are synchronous;
call them from a blocking worker. `SystemGitHubProviderFactory` in `mkc-api`
supplies the composition; its API and web origins are GitHub's own unless a
development deployment points them at
[`mkc-github-double`](../mkc-github-double/README.md).

The transport bounds a response to 8 MiB, a request to 30 seconds and
pagination to 100 pages, refuses paths outside the configured origins and
does not follow redirects. A response past 8 MiB is
`Error::ResponseTooLarge`. `Repositories::tree` checks that the commit is a
40- or 64-digit hexadecimal object ID, reads
`GET /repos/{owner}/{repo}/git/trees/{sha}?recursive=1` with the
installation token and keeps only the blob entries' paths and GitHub's
`truncated` flag. `RetryingHttp` honors a primary or secondary
rate-limit rejection by waiting once for a delay of at most 60 seconds, then
returns `Error::RateLimited`; an uncertain network failure is never replayed.
It passes every other answer through with its status and body, and each
caller classifies the status.
Installation tokens are reused until 60 seconds before expiry and refreshed
after one 401, and the refresh is serialized so that concurrent callers share
one fill. `Tokens::repository_read` mints a fresh single-repository
Contents-read token for each build attempt. It bypasses cache reads, writes
and refresh locking. PR references retain nullable repository IDs for fork
checks. Credentials have a redacted `Debug`.

Check recovery reads all Mokly runs for the configured App and head SHA,
paging up to 100 pages of 100 rows. It fails on an incomplete list instead of
returning partial input for a create. Check updates can replace the details URL.
Other client HTTP rejections retain their status, including 422; the publication
adapter applies the check retry contract.

The OAuth code exchange decodes the whole user grant: the access token, and
the refresh token and both lifetimes when the App issues expiring user tokens.
An empty refresh token counts as none. The `/user` read keeps the account's
optional display name.

`UserPullRequests` calls GitHub with a member's user token. A 401 to a user
token is final, because only the token's owner can renew it.

- `create` sends `POST /repos/{owner}/{repo}/pulls` and gives
  `CreateOutcome::Opened` with the new pull request. A 422 gives
  `CreateOutcome::Refused` with the branch that GitHub named. The `field` of
  each listed error names the branch, never the message. The head wins when
  GitHub names both branches. A 422 body that does not decode names neither
  branch, and a warning gives the kind and the position of the decode error,
  never the body.
- `list_by_head` sends
  `GET /repos/{owner}/{repo}/pulls?state=&head={owner}:{branch}[&base=]&per_page=100`.
  It reads one page, the newest 100.
- `ahead_by` sends `GET /repos/{owner}/{repo}/compare/{base}...{head}?per_page=1`
  and gives GitHub's `ahead_by` count.

Every read that puts a branch name in a URL, these two and
`Repositories::branch`, refuses an empty name before it calls GitHub and
escapes every byte of the name other than an ASCII letter or digit.
`Repositories::branch` answers `Error::NotFound` for the names `.` and `..`
before it calls GitHub, because URL resolution reads them as dot segments of
another path and no Git branch has them.

`UserTokens::scoped` sends `POST /applications/{client_id}/token/scoped` with
the member's user token, the installation account as `target_id`, the one
repository in `repository_ids`, and Contents write, Pull requests write and
Metadata read. `UserTokens::revoke` sends
`DELETE /applications/{client_id}/token`. Both send the App's client ID and client
secret as Basic credentials and no bearer token. A 404 is a refused user
token on the scoped call and a token that already ended on the revoke. An
empty token in a 200 counts as unavailable. The transport sends `DELETE`, and
it sends the request's one credential: a bearer token or Basic credentials.

`HmacVerifier` authenticates the original webhook bytes. API policy, durable
delivery storage, account linking and the delivery worker live in `mkc-api`;
this crate has no database dependency and returns the interface error contract
directly. An Enterprise installation owner decodes as typed account data, and
`mkc-api` decides which owner kinds may connect to a Mokly organization.

## Quick Start

```rust
use std::sync::Arc;

use mkc_github::client::{GitHub, OAuthSettings};
use mkc_github::runtime::{SystemClock, ThreadSleeper};
use mkc_github::signing::{RsaSignerFactory, SignerFactory};
use mkc_github::tokens::{
    CachedTokensFactory, InstallationTokenIssuer, MemoryTokenCache, TokensFactory,
};
use mkc_github::transport::{HttpFactory, ReqwestFactory, RetryingHttp};
use mkc_github_interface::credentials::{Clock, Secret};
use mkc_github_interface::error::Result;
use mkc_github_interface::http::Http;

/// Compose one `GitHub` adapter; it implements every provider trait.
fn github(
    client_id: String,
    client_secret: String,
    private_key_pem: &str,
    redirect_uri: String,
) -> Result<Arc<GitHub>> {
    let clock: Arc<dyn Clock> = Arc::new(SystemClock);
    let http: Arc<dyn Http> = Arc::new(RetryingHttp {
        http: ReqwestFactory.build("https://api.github.com", "https://github.com")?,
        clock: clock.clone(),
        sleeper: Arc::new(ThreadSleeper),
    });
    let jwt = RsaSignerFactory.build(client_id.clone(), private_key_pem, clock.clone())?;
    let tokens = CachedTokensFactory.build(
        Arc::new(MemoryTokenCache::default()),
        Arc::new(InstallationTokenIssuer {
            jwt: jwt.clone(),
            http: http.clone(),
        }),
        clock,
    );
    Ok(Arc::new(GitHub {
        http,
        tokens,
        jwt,
        oauth: OAuthSettings {
            client_id,
            client_secret: Secret::new(client_secret),
            redirect_uri,
        },
    }))
}
```

The returned `GitHub` serves as `Arc<dyn Repositories>`, `Arc<dyn Checks>`,
`Arc<dyn PullRequests>`, `Arc<dyn UserPullRequests>`, `Arc<dyn UserTokens>` and
`Arc<dyn Identities>`;
pair it with `HmacVerifier { secret }` for webhook acceptance. Register the App
and its callback as the [manual smoke](../../docs/ops/github-app-smoke.md)
describes.

## Development

```sh
cargo test -p mkc-github
cargo clippy -p mkc-github --all-targets -- -D warnings
MKC_TEST_DATABASE_URL=postgres://postgres:postgres@localhost/mkc_test \
  cargo test -p mkc-api --test github_tests -- --nocapture
```

Unit tests script the `Http` trait with the sanitized response records under
`fixtures/`; their [provenance](./fixtures/README.md) distinguishes fixtures
from live captures. The `transport_tests` integration target checks the
8 MiB response bound against a loopback server that answers once. The end-to-end GitHub scenarios run in `mkc-api` against
[`mkc-github-double`](../mkc-github-double/README.md), which replays those same
records over loopback HTTP.

### Key Code

- [client.rs](./src/client.rs) — `GitHub` and `OAuthSettings`, the composed adapter and the authenticated request path that retries once with a fresh installation token after a 401, and the user-token request path, where a 401 is final. `user_exchange` gives a user-token answer with its status unclassified, so that the create can read the body of a 422. `branch_name` and `branch_segment` give the escaped branch name of each branch read, with its refusals.
- [checks.rs](./src/checks.rs) — the `GitHub` implementation of `Checks`: the App-filtered recovery list of a head's Mokly runs and the check mutations.
- [repositories.rs](./src/repositories.rs), [pull_requests.rs](./src/pull_requests.rs) and [identity.rs](./src/identity.rs) — the `GitHub` implementations of `Repositories`, including the blob-only commit tree read, `PullRequests`, `UserPullRequests` and `Identities`; `identity.rs` decodes the user grant of the code exchange, and `pull_requests.rs` reads GitHub's 422 to a create into a `CreateRefusal`.
- [user_tokens.rs](./src/user_tokens.rs) — the `GitHub` implementation of `UserTokens`: the App's scoped-token and revoke calls with Basic client credentials, and the map of their answers to the typed outcomes.
- [tokens.rs](./src/tokens.rs) — `CachedTokensFactory`, `MemoryTokenCache` and `InstallationTokenIssuer`: the installation token cache with one refresh lock, reuse until 60 seconds before expiry, and invalidation on uninstall, suspension, disconnect or a 401, and the uncached single-repository token a build attempt mints.
- [transport.rs](./src/transport.rs) — `ReqwestFactory`, the bounded transport, which sends the one credential of a request, a bearer token or the App's Basic credentials, and reports a response past 8 MiB as `ResponseTooLarge`, and `RetryingHttp`, which waits once for a rate-limit delay of at most 60 seconds and passes every other answer through unclassified.
- [signing.rs](./src/signing.rs) — `RsaSignerFactory`, the RS256 App JWT signer with injected time.
- [security.rs](./src/security.rs) — `HmacVerifier`, the raw-body HMAC check, and `pkce_challenge`, the S256 encoding.
- [runtime.rs](./src/runtime.rs) — `SystemClock` and `ThreadSleeper`, the native clock and blocking sleeper.
- [response.rs](./src/response.rs) — the status classification into the interface errors and the typed JSON decoding.

### Related Docs

- [GitHub App](../../docs/protocol/cloud/github-app.md) and
  [GitHub App requests](../../docs/protocol/cloud/github-app-requests.md),
  which owns the provider requests and the installation token cache
- [GitHub sign-in](../../docs/protocol/cloud/github-sign-in.md)
- [Changes check](../../docs/protocol/cloud/changes-check.md)
- [GitHub App manual smoke](../../docs/ops/github-app-smoke.md)
- [Architecture](../../docs/architecture/cloud.md) — the components, their boundaries, and the data flows this crate takes part in.
