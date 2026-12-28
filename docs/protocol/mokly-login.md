# CLI Login

`mokly login` signs the CLI in to a receiver through the OAuth 2.1
authorization server of that receiver. The CLI is a public native client, as
[RFC 8252](https://www.rfc-editor.org/rfc/rfc8252) defines: it holds no
secret, and PKCE proves each of its codes. The CLI keeps the login of each
receiver, and [`publish`](./mokly-upload.md#cli) uses it. This contract names
no hosted service. Any receiver whose authorization server serves the
discovery document below can sign the CLI in.

Decision: the CLI is a standard OAuth client of the receiver. Rejected: a
project token on each computer, because only admins could sign in and the
token outlives its owner. Rejected: a login of the CLI's own design, because a
standard server serves more clients. Rejected: a browser approval for each
publish, because scripts cannot use it.

## Commands

```bash
npx mokly login
npx mokly login --endpoint https://mokly.example.com --no-browser
npx mokly login --status
npx mokly logout
```

| Option         | Commands          | Value                                                      |
| -------------- | ----------------- | ---------------------------------------------------------- |
| `--endpoint`   | `login`, `logout` | The receiver; overrides `MOKLY_ENDPOINT`                   |
| `--scope`      | `login`           | More scopes to ask for, separated by commas                |
| `--no-browser` | `login`           | Print the authorization address and read a pasted code     |
| `--status`     | `login`           | Print the stored login of the receiver, and change nothing |

`login` always asks for `projects:read`, `publications:read` and `publish`.
`--scope` adds the scopes that it names, separated by commas, such as
`--scope builds:read,builds:write`. Decision: `--scope` adds to the default
scopes. Rejected: scopes that replace the defaults, because a person who asks
for more still wants to publish. Value options follow the
[value rules of publish](./mokly-upload.md#cli).
[Terminal help](./mokly-terminal-help.md) gives the exact help of each
command.

## Receiver

The receiver is the origin of `--endpoint`, else the origin of
`MOKLY_ENDPOINT`, else `https://api.mokly.ai`. A full Plan URL names its
origin. [`publish`](./mokly-upload.md#cli) has its own Plan URL rules.
Decision: with no endpoint, the CLI uses the API origin of Mokly Cloud.
Rejected: a required endpoint, and a receiver field in `mokly.config.json`.

The receiver and each advertised OAuth endpoint must be absolute URLs without
credentials or fragments. They use HTTPS. Plain HTTP is allowed only for
loopback IP addresses and the host `localhost`. The CLI checks the host
without a DNS lookup. It connects directly to loopback HTTP endpoints and
uses loopback IP addresses for `localhost`.

The CLI finds the authorization, token and revocation endpoints in the
metadata of [RFC 8414](https://www.rfc-editor.org/rfc/rfc8414) at
`/.well-known/oauth-authorization-server` on the receiver origin: the
`authorization_endpoint`, `token_endpoint` and `revocation_endpoint` fields.
The document's `issuer` must match the receiver origin, as RFC 8414 requires.
The CLI checks all three advertised endpoints before opening the browser or
printing the authorization address.

## Sign-In

`mokly login` creates a PKCE code verifier and its `S256` challenge, as
[RFC 7636](https://www.rfc-editor.org/rfc/rfc7636) defines. It opens the
browser at the authorization endpoint with `response_type=code`,
`client_id=mokly-cli`, its redirect, the scopes, the challenge and
`code_challenge_method=S256`. It also sends the host name of the computer as
its device label, in the extra parameter `device_label`, which a receiver
without device labels ignores. A receiver shows the label in lists only, and
the label proves nothing.

The redirect is the loopback address of RFC 8252,
`http://127.0.0.1:{port}/callback`, on a port that the operating system picks.
The CLI listens on that address until one return arrives. A return carries a
`code`, or an `error` such as `access_denied` after **Cancel** on the
approval page. The listener answers the browser with a page of its own, which
sends the person back to the terminal and holds no secret. The listener then
stops. After an `error`, the CLI stops at once and names the error.

Decision: the listener answers with its own page after **Allow** and after
**Cancel**. Rejected: a redirect from the listener back to the app of the
receiver, and a discovery field of one receiver, because each ties the CLI to
one receiver.

After the browser opener succeeds or has run for one second, the CLI prints
`Waiting for browser approval. To paste a code, rerun with --no-browser.`
It waits for the browser return without reading terminal input. On Unix,
Ctrl+C in the terminal interrupts the CLI and leaves the browser open.

With `--no-browser`, if the listener cannot start, or if the browser cannot
open, the CLI prints the authorization address with the redirect
`/oauth/code` on the origin of the authorization endpoint. The page at that
address shows the code. The person pastes the code into the terminal, and
the CLI reads it without echo. An empty Enter leaves the prompt active.
A stop signal at the prompt restores the terminal, and sign-in then fails with
`Sign-in was cancelled.`

Decision: the loopback redirect, plus a pasted code for a computer without a
browser. Rejected: the loopback redirect only, because a remote computer then
gets no login. Rejected: the device grant of
[RFC 8628](https://www.rfc-editor.org/rfc/rfc8628), because a phishing link
can make a person approve the CLI of an attacker.

## Tokens

The CLI exchanges the code at the token endpoint. The form-encoded request
holds `grant_type=authorization_code`, the code, the redirect, `client_id`
and the code verifier, as RFC 6749 and RFC 7636 define. The answer holds a
bearer access token and a refresh token. If the answer omits `scope`, the CLI
uses the requested scopes. The answer may include `expires_in`. The CLI
stores the token pair, the scopes, and any account or login expiry details.
Optional `account` names the account. Optional `login_expires_at` gives the
end of the login as an RFC 3339 time.

A refresh sends `grant_type=refresh_token`, the refresh token and `client_id`.
If the refresh answer omits `scope`, the CLI uses the stored scopes.
The receiver rotates the refresh token on each refresh, so the CLI stores the
new pair before it uses the new access token. After the receiver refuses a
refresh, the stored login is no longer usable.

Discovery can run while another command holds the login store. A stop request
cancels discovery and any wait for the store. If the CLI already sent the
refresh request, it waits for the result. It saves a successful rotation.
The [forced exit](./mokly-terminal-errors.md) of `publish` also waits until
then, because the receiver can already have replaced the saved refresh token.
A failed refresh still reports `login-failed` after a stop or a forced exit.

`mokly logout` sends the refresh token to the revocation endpoint, with
`token_type_hint=refresh_token` and `client_id`, as
[RFC 7009](https://www.rfc-editor.org/rfc/rfc7009) defines. It then deletes
the login from the store. When the revoke fails, `logout` warns and still
deletes the login from the store.

`mokly login --status` prints the receiver and the scopes of the stored login,
and the account and the end of the login when the token answer held them. It
never prints a secret. [Terminal errors](./mokly-terminal-errors.md#login-failures)
gives the failure codes of `login`, `logout` and the lookup.

## Store

The CLI keeps one entry for each receiver origin. On macOS the entry is in the
Keychain, and on Windows it is in the Credential Manager. On Linux, and when
the store of the operating system refuses the entry, the CLI keeps the entry
in the file `mokly/credentials.json` in the configuration folder of the user.
On Linux that folder is `$XDG_CONFIG_HOME`, or `~/.config` when the variable
is not set. On Unix the file has mode `0600`. The CLI writes the file
atomically, so a reader never sees half of it.

Decision: the store of the operating system, and the file on Linux. Rejected:
the file on every platform, and a helper process that keeps the login in
memory. Linux does not use its secret service, because the secret service
needs a D-Bus library beyond the
[native runtime floors](./npm-release.md#native-runtime-floors).

## Publish Credentials

`publish` takes its credential from `--token`, then from `MOKLY_TOKEN`, then
from the stored login of its receiver. It ignores the stored login when the
`CI` environment variable is set. Decision: no command prints a token for CI.
A token in `MOKLY_TOKEN` always wins, and CI sets an API key there. Rejected:
`mokly login --print-token`.

`publish` refreshes a stored login before the build. If Plan, Blob, or Complete
returns HTTP 401 or 403 and the command has a fresh Plan available, `publish`
refreshes the login once and restarts the exchange at Plan. This uses the
[one fresh Plan](./mokly-upload-exchange.md#retries-and-expiry) for the command.
If the receiver refuses authorization again, `publish` reports
`upload-unauthorized` and tells the user to run `mokly login`.
With no credential, `publish` fails with `cli-invalid` before the build and
names `mokly login`. `publish` never opens a browser by itself.

With a loopback receiver, lookup and upload connect directly and bypass
environment proxies for every credential: `--token`, `MOKLY_TOKEN` and the stored
login. For `localhost`, they use only the IPv4 and IPv6 loopback addresses. A
remote receiver follows the environment proxies and `NO_PROXY`.
Decision: a proxy never carries the lookup or the upload to a loopback receiver,
because a proxy on another computer cannot reach that receiver. Such a proxy
could also read the credential of a plain HTTP request.
Rejected: the proxy route for an explicit key, which only a proxy on the same
computer can complete.

Mokly redacts each token that it reads from the store, under the
[token exposure rule](./mokly-upload.md#token-exposure). No child process
receives a stored token.

## Publish-Target Lookup

When no endpoint is set, or the endpoint names only the receiver origin,
`publish` finds its Plan route before the build. It sends
`GET /v1/publish-targets` to the receiver origin, with the credential as a
bearer. The query holds `repository`, the repository identity of the checkout
as `host/owner/name`, and `configPath`, the config path of the checkout. The
[upload manifest](./mokly-upload-manifest.md) defines both values. The answer
lists the projects that the credential may publish to:

```ts
interface PublishTargets {
  targets: { workspaceSlug: string; projectSlug: string; planUrl: string }[];
}
```

When `--project` is set, it must identify one target. It accepts
`{workspace}/{project}` or a project slug that is unique in the answer.
When `--project` is absent, `publish` uses the only target. If the lookup
cannot identify one target, `publish` fails before the build. The selected
Plan URL must be absolute, use the receiver's origin, and have no credentials
or fragment. The lookup needs a credential that holds `publish`.

An exact Plan URL in `--endpoint` or `MOKLY_ENDPOINT` skips the lookup. If the
user passes `--project` with that URL, `publish` warns and uses the URL.
