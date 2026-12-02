# Render Cache Exchange Messages

Status: `mokly publish` sends no render cache message yet. The [stage 2 cache exchange milestone](../../plans/remote-render-cache.md#milestone-5-stage-2-the-cache-exchange-in-mokly-publish) adds the messages.

Continuation of [Render Cache Exchange](./mokly-render-cache-exchange.md),
which owns the order of the requests, the credentials, the time limits, and
the faults. This page gives the wire form of each request and answer. The
[exchange fixture](./fixtures/render-cache-exchange-v1.json) holds examples.

## Common Rules

A store key and a SHA-256 digest are each exactly 64 lowercase hexadecimal
characters. A byte range is an `offset` and a `length` in bytes. `offset` is a
safe integer of 0 or more, and `length` is a safe integer of 1 or more. A
range ends at most 16 MiB (16,777,216 bytes) after the start of its pack.

The JSON requests are the lookup, the upload request, and the commit. The JSON
answers are the answers to the lookup and to the upload request. The
[commit](#commit) has its own success rule. A JSON request has this form:

```http
POST <url>
Authorization: Bearer TOKEN
Content-Type: application/json
Accept: application/json
Content-Length: <bytes>
```

Every request of the exchange, a fetch and a pack write included, carries
`Authorization` only when its URL is on the origin of the cache endpoint. The
body of a JSON request is one UTF-8 JSON object of at most 16 MiB. The object
holds `schemaVersion`, the number `1`, and the `branch` and the `pullRequest`
of the [upload manifest](./mokly-upload.md#upload-manifest), beside the fields
of its step.

A JSON answer succeeds only with status 200 and
`Content-Type: application/json`, optionally with media-type parameters. Its
`schemaVersion` is the number `1`. The CLI reads at most 16 MiB of it, and it
ignores unknown fields. A missing or invalid field, another 2xx status, invalid
JSON, a non-JSON content type, or a longer body makes the answer invalid.

## Lookup

The lookup goes to the exact cache endpoint. Its body:

```json
{
  "schemaVersion": 1,
  "branch": "feature/menu",
  "pullRequest": 42,
  "keys": ["<store key>", "<store key>", "<store key>"]
}
```

- `keys` holds the store keys of one side, strictly ascending in JavaScript
  string order and unique.
- It holds 1 to 100,000 keys. A side with more keys lists the first 100,000 of
  that order. A side without a store key sends no lookup.

The answer:

```json
{
  "schemaVersion": 1,
  "packs": [
    {
      "url": "https://api.example.com/v1/projects/p-123/render-cache/packs/pack-1",
      "packVersion": 1,
      "entries": [
        { "key": "<store key>", "offset": 0, "length": 15360 },
        { "key": "<store key>", "offset": 15360, "length": 20480 }
      ]
    }
  ],
  "uploadUrl": "https://api.example.com/v1/projects/p-123/render-cache/uploads"
}
```

- `packs` may be empty. Each item has its own `url` and at least one entry.
- `packVersion` is the format version of that pack, the version that its
  upload request named. It is the number `1`. Another value makes the answer
  invalid, so the CLI fetches no range of it.
- Each entry names a key of the request. No key appears twice in the answer.
  The ranges of one pack do not overlap.
- `uploadUrl` is the URL of the upload request. The CLI uses the `uploadUrl` of
  the first lookup answer of the command.

## Fetch

```http
GET <url of the pack>
Authorization: Bearer TOKEN
Range: bytes=<first>-<last>
```

A fetch reads one range of one pack. `<first>` and `<last>` are the first and
the last byte of that range. The CLI joins the key ranges of one pack that
touch each other into one fetch, and it requests no other byte.

A fetch succeeds only with status 206, a `Content-Range` that names the
requested range, and a body of exactly that many bytes. A 404 answer is a miss
for each key in the requested range, because a receiver can remove a pack
after its lookup answer. Every other answer, 200 included, is a fetch fault.

## Upload Request

The upload request goes to the `uploadUrl` of the lookup answer. Its body:

```json
{
  "schemaVersion": 1,
  "branch": "feature/menu",
  "pullRequest": 42,
  "packVersion": 1,
  "packs": [{ "size": 18432, "sha256": "<digest of the pack>" }]
}
```

- `packVersion` is the number `1`.
- `packs` lists each pack of the upload once, with its size in bytes and the
  SHA-256 digest of its bytes. A size is from 1 to 16,777,216. The list holds
  at least one pack.

The answer:

```json
{
  "schemaVersion": 1,
  "packs": [
    {
      "url": "https://api.example.com/v1/projects/p-123/render-cache/packs/pack-2",
      "headers": { "Content-Type": "application/octet-stream" }
    }
  ],
  "commitUrl": "https://api.example.com/v1/projects/p-123/render-cache/uploads/u-1/commit"
}
```

- `packs` has one item for each pack of the request, in the same order.
- `headers` maps header names to string values, and it may be empty. Each name
  is an HTTP token, and each value is a valid header value.
- No header name is `Authorization`, `Content-Length`, `Host`, or
  `Transfer-Encoding`, in any letter case, because the CLI sets these itself.
- `commitUrl` is the URL of the commit.

## Pack Write

```http
PUT <url of the pack>
Authorization: Bearer TOKEN
Content-Length: <size>
```

The CLI adds each header that the answer gives for that pack. The body is the
exact bytes of the pack. Every attempt of one pack write sends the same headers
and body. Any 2xx status means that the receiver stored the pack.

## Commit

The commit goes to the `commitUrl` of the upload answer. Its body:

```json
{
  "schemaVersion": 1,
  "branch": "feature/menu",
  "pullRequest": 42,
  "packs": [
    {
      "sha256": "<digest of the pack>",
      "entries": [{ "key": "<store key>", "offset": 0, "length": 18432 }]
    }
  ]
}
```

- `packs` names each pack of the upload request once, by its digest, in the
  order of the upload request.
- The entries of a pack follow each other with no gap, and together they cover
  the pack.
- Each uploaded key appears once in the commit. The commit holds at most
  100,000 keys.

Any 2xx status means that the receiver committed the upload. The CLI reads no
body of that answer. A repeated commit of one upload gets the same status, and
the receiver records its keys once. When the receiver already holds a key
where the commit writes, it keeps the stored entry, so the first write wins.
A receiver keeps an upload open for at least the 300 seconds that the CLI
allows. Mokly Cloud keeps it open for 60 minutes.

## Statuses

Statuses map by value and step alone. The CLI reads no error body.

| Status                       | Meaning                                                      | CLI                              |
| ---------------------------- | ------------------------------------------------------------ | -------------------------------- |
| 200                          | A JSON answer                                                | Reads the answer                 |
| 206                          | A fetch has its range                                        | Checks each entry of the range   |
| Any 2xx                      | A pack write or a commit succeeded                           | Continues                        |
| 408, 429, 500, 502, 503, 504 | A temporary failure                                          | Retries under the upload retries |
| 400                          | An invalid body, or a pack body that differs from its upload | Fault                            |
| 401 or 403                   | The bearer may not make this request                         | Fault                            |
| 404 to a fetch               | A pack that the receiver removed after the lookup            | A miss for each key in the range |
| 404 to another request       | An unknown endpoint, pack, or upload                         | Fault                            |
| 410                          | An expired upload                                            | Fault                            |
| 413                          | A body or a count of keys above its bound                    | Fault                            |
| Any other status             | An unexpected answer, a redirect included                    | Fault                            |

A fault in the lookup or a fetch is a fetch fault. A fault in the upload
request, a pack write, or the commit is an upload fault. The
[upload retries](./mokly-upload-exchange.md#retries-and-expiry) give the
attempts and the waits.

## Bounds

| Bound                          | Maximum |
| ------------------------------ | ------- |
| Keys in a lookup or a commit   | 100,000 |
| Body of a JSON request         | 16 MiB  |
| JSON answer that the CLI reads | 16 MiB  |
| One pack                       | 16 MiB  |

A receiver may impose lower bounds and answer 413 above them.

## Fixture

The [exchange fixture](./fixtures/render-cache-exchange-v1.json) has the root
fields `schemaVersion`, the number `1`, `endpoint`, `storedPacks`, and `cases`.
`storedPacks` lists the packs that the receiver holds at the lookup. A
stored pack has the `url` that a lookup answer gives for it, `packVersion`,
`body`, and `entries` that cover the pack with no gap.

Each case is an independent example with a unique `name`, a `step`, `valid`, a
`request`, and an `answer`. The step is `lookup`, `fetch`, `upload`, `write`,
or `commit`. `valid` is `true` when the answer is a success of its step. A case
whose answer is a miss, not a fault, also has `miss`, the boolean `true`. A
request has `method`, `url`, `headers`, and a JSON `document` or a `body`. An
answer has `status`, and optionally `contentType`, `headers`, and a `document`
or a `body`. A `body` holds its bytes in standard base64.

Each size, digest, range, and `Content-Range` comes from these bytes. Fixture
packs are opaque bytes, not remote entries, because a receiver parses no entry.
The cases whose names end in `-at-mokly-cloud` give the answers of Mokly Cloud.

Decision: the messages follow the upload exchange, with JSON bodies, version
numbers, lowercase hexadecimal keys, and `Range` fetches. Shapes only in the
shared Mokly types were rejected, because a receiver would then have no
reviewed contract, and Mokly Cloud would wait for the CLI. One fixture gives
the CLI and Mokly Cloud the same examples, so the two sides do not drift.
Decision: a repeated commit gets the same status, so the CLI can retry a commit
whose answer it lost.
