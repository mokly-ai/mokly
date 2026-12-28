# mokly-login

`mokly-login` signs the Mokly CLI in to a receiver. It uses the receiver's
OAuth discovery document and keeps one login for each receiver origin.
The [CLI login protocol](../../docs/protocol/mokly-login.md) defines the
requests, the return paths, and the store.

## Responsibilities

- Check the receiver URL and advertised OAuth endpoints.
- Exchange the authorization code, refresh the login, and attempt revocation.
- Store credentials by receiver origin and share secrets with the redactor.

## What This Crate Does

The client waits for the browser callback after a successful launch. It
asks for a pasted code when the browser cannot open or the caller requests
the manual path. The token response can omit scopes and the access token
lifetime. The client uses the requested scopes on sign-in or the stored
scopes on refresh when the receiver omits them.
The CLI uses `refresh` before a build that publishes with a stored login.
It also uses `refresh` after an authorization refusal when the upload can
start a fresh Plan. A stop can cancel discovery or the wait for the store.
After the client sends a refresh, it waits for the result and saves the
rotated credentials on success.

## Quick Start

Run the login command with a receiver that serves OAuth discovery.

```bash
npx mokly login --endpoint https://api.mokly.ai
```

## Development

```bash
cargo nextest run -p mokly-login
cargo test --doc -p mokly-login
cargo clippy -p mokly-login --all-targets -- -D warnings
```

The integration tests serve local OAuth routes and use a private store for
each test.

### Key Code

- [`Receiver`](src/receiver.rs) resolves the receiver origin from an option,
  the environment, or the default. The same URL policy handles discovery.
  Publish shares the default receiver with login and logout.
- [`Client`](src/client.rs) discovers the OAuth endpoints, gets a code
  through its `Interaction`, and exchanges it. It saves a rotated pair
  before it returns from `refresh`. `RefreshCancellation` supplies the
  stop request, and the `RefreshProtection` that holds back a forced exit
  from the refresh request to the saved pair. Logout attempts revocation before it
  removes the local login.
- [`Store`](src/store.rs) keeps credentials in Keychain on macOS and
  Credential Manager on Windows. On Linux, or when the native store refuses
  a write, it replaces the configuration file atomically. An exclusive lock
  serializes updates, including refresh and revoke.
- [`Secrets`](src/credentials.rs) gives the CLI output redactor the
  credentials that a command reads. The CLI supplies browser and terminal
  input through the `Interaction` trait.

### Related Docs

- [Terminal errors](../../docs/protocol/mokly-terminal-errors.md#login-failures).
