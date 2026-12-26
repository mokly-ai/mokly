# Catalogue Upload Validation v3

Status: No receiver runs the catalogue content check yet. The receiver read-model validation item (`plans/follow-ups/receiver-read-model-validation.md`) adds it to Mokly Cloud.

This document supplements the
[Catalogue Upload Exchange](./mokly-upload-exchange.md) with rejection
categories, upload limits, and receiver validation.

## Rejections

Statuses map by value alone. A receiver may return
`{"error":{"code":"upload-invalid-bundle"}}` for other clients, but Mokly
does not read a rejection body. HTTP 426 stops the exchange without retry,
Blobs, Complete or downgrade. It reports:

```text
The catalogue service does not support this Mokly version. Update the service and try again.
```

| Rejection                                                                                                               | HTTP status            | CLI category                      |
| ----------------------------------------------------------------------------------------------------------------------- | ---------------------- | --------------------------------- |
| Unsupported envelope or present non-3 ownership `schemaVersion`                                                         | 426                    | `upload-unsupported-version`      |
| Invalid archive, missing marker version, malformed value/path, catalogue content that fails its check, or byte mismatch | 400 or 422             | `upload-invalid-bundle`           |
| Oversized or invalid gzip Blob, decoded mismatch, or other `Content-Encoding`                                           | 400                    | `upload-invalid-bundle`           |
| Any exceeded limit, including declared file size or path byte length                                                    | 413                    | `upload-too-large`                |
| Missing/invalid token or forbidden repository                                                                           | 401 or 403             | `upload-unauthorized`             |
| Blob digest outside the Plan, or unknown upload id                                                                      | 404                    | `upload-failed`                   |
| Complete while a listed digest is missing                                                                               | 409                    | one re-plan, then `upload-failed` |
| Expired upload, or locally reached `expiresAt`                                                                          | 410                    | one re-plan, then `upload-failed` |
| Retryable status after five attempts                                                                                    | 408, 429, 500, 502–504 | `upload-failed`                   |
| Other non-2xx or 2xx, redirect, or invalid response                                                                     | any other              | `upload-failed`                   |
| Command cancellation classified under Accounting And Output                                                             | local                  | cancellation `upload-failed`      |
| Any non-cancellation local error, including a build recovery failure                                                    | local                  | its own category and message      |

A stored login can retry a refusal under the
[one fresh Plan rule](./mokly-upload-exchange.md#retries-and-expiry).

Local validation uses the same categories. Other local typed failures keep
their categories, and no request follows a build failure. Unexpected
preparation is `upload-failed` with fixed product copy. The
[upload contract](./mokly-upload.md#cli) defines what a failed publication
retains.

## Export Files And Limits

The marker and verified blobs reconstruct every public artifact, including the
upload manifest, the shell stub, the catalogue index and entry details, static
assets and enabled comparisons. CLI and receiver enforce these binary-unit
v3 ceilings; receivers may impose lower quotas and return 413.

| Limit                                                    | Maximum           |
| -------------------------------------------------------- | ----------------- |
| Plan request body, compressed                            | 100 MiB           |
| Plan archive decompressed, including headers and padding | 512 MiB           |
| One regular file, Blob or ownership marker               | 64 MiB            |
| Regular files, including upload manifest and marker      | 60,000            |
| Upload manifest                                          | 16 KiB            |
| Relative path                                            | 1,024 UTF-8 bytes |
| Plan or Complete response body read by the CLI           | 16 MiB            |

## Receiver Validation

The [Plan listing rule](./mokly-upload-exchange.md#plan) defines when a
receiver lists `gzip` for an upload.

Authenticate before decompression. Enforce compressed, decompressed, entry
count and individual-entry limits before reporting version or structural
failures. Reject invalid gzip or tar, truncation, trailing non-padding data,
duplicate entries, unexpected Plan files, duplicate JSON keys and special
filesystem entries: symlinks, hard links, devices, FIFOs and sparse files are
all invalid. PAX metadata may specify only effective path and size plus ordinary
file metadata; it cannot authorize links or escapes. Extract into an empty
private staging directory and never trust stored ids, modes, timestamps or
paths as filesystem authority.

After bounded extraction and JSON decoding, version validation precedes the
versioned document's other fields. A missing ownership `schemaVersion` is
invalid (400/422). Any present ownership version other than the number `3`,
including string `"3"`, is unsupported (426), regardless of its `files` value.
For schema 3, apply the ownership document's shape, portability, collision,
digest and size rules. After required primitive types, check declared limits
before remaining entry grammar: an integer size over 64 MiB or a string path
over 1,024 UTF-8 bytes is too large (413). A negative, fractional or nonnumeric
size and every other path-grammar violation is malformed (400/422).

Require entries for `index.html`, `404.html`, `mokly-upload.json` and
`mokly-viewer/index.json`. The archived upload manifest and catalogue index
bytes match their entries. The index's `baseCommit` equals the manifest's
`baseSha`, and with a comparison its `base` equals `baseRef`, under the
[index format](./README.md#supported-formats). Current-only uploads contain no
comparison files.

Answer `missing` from every verified blob stored for the same project,
including a blob received for an unfinished or expired earlier upload. Never
expose another project's content membership. Verify every raw Blob digest and
size before storing it. For a gzip Blob, a `Content-Length` greater than the
declared file size is 400 before the body is read. Stream-decode the body and
stop after the declared size plus one byte. Return 400 and store nothing for
invalid gzip data, a decoded size other than the declared size, or a decoded
SHA-256 other than the URL digest. Return 400 for
any other `Content-Encoding`. Unless the identity is already published,
Complete only when every marker digest is stored; otherwise answer 409.
Authorize the repository and hosting policy before exposing a catalogue. Built
HTML and assets are consumer-authored content; the envelope is not a
sanitization or sandboxing boundary.

## Catalogue Content

Before it completes an upload, a receiver checks the catalogue index and every
entry detail of the upload, current and removed, with the core's index and
detail readers under the lenient rule of the
[serialization contract](./mokly-catalogue-serialization.md#versions). An
index or a detail that fails the check rejects the upload with 400 or 422,
which the CLI reports as `upload-invalid-bundle`. Decision: the receiver runs
these readers, not a second copy of their rules, because two copies drift,
and a viewer then cannot read a catalogue that the receiver accepted.
