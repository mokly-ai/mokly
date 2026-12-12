# Mokly Cloud Session Host

`mkc-session-host` supplies the services that the API and the catalogue
server use to serve live screens from branch sandboxes.

## Responsibilities

- Exchanges screen grants and checks each reader's project membership.
- Defines the allow list for requests that reach a connected machine.
- Sends each request to the API replica that holds the link to that machine.

## What This Crate Does

The API serves the internal screen route. The replica client sends a
request to that route and returns a streaming response. The crate shares
the request fields and wire format with the API.

The catalogue server uses the same store and signing key for its session
hosts. The screen access service consumes a grant and issues a signed
capability for one reader and branch. A verified cookie and current
project membership allow the service to look up the online route of the
branch's unpaused sandbox.

## Quick Start

```sh
cargo nextest run -p mkc-session-host
```

## Development

### Key Code

- [Access service](./src/access.rs) exchanges grants and authorizes requests through the store.
- [Capabilities](./src/capability.rs) signs and verifies claims under the screen payload prefix.
- [Screen request](./src/screen_request.rs) copies the fields that Serve reads and removes body trailers.
- [Replica client](./src/replica_client.rs) sends the request and reads the replica's response.
- [Wire format](./src/wire.rs) defines the shared internal route and request and response fields.

### Related Docs

- [Catalogue session host](../../docs/protocol/cloud/catalogue-session-host.md)
- [Connected machines](../../docs/protocol/cloud/connected-machines.md#replicas)
- [Cloud architecture](../../docs/architecture/cloud.md)
