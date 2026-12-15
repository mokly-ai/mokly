# Publication Upload Envelope

This page gives the exchange that `mokly publish` runs against Mokly Cloud,
the upload envelope that it sends and the artifact versions that the receiver
accepts. Mokly Cloud adopts the public [upload v3 contract](../mokly-upload.md)
from the published `@mokly/mokly` package, and this page records the cloud
receiver's choices where it leaves room. Publication upload
(`docs/protocol/cloud/publication-upload.md`) gives the receiver's validation,
storage and idempotency.

## Exchange

`mokly publish` runs a three-request exchange, defined in
[Publication upload exchange](./publication-upload-exchange.md). The plan
request carries one gzip tar holding only the envelope, the ownership marker
and the catalogue index `mokly-viewer/index.json`. The server
validates the whole declared catalogue from those artifacts, stores them,
reserves every declared file and answers with the hashes this project has not
stored. The CLI then sends each missing file as one raw or Plan-approved gzip
Blob request and completes the upload with an empty request, which publishes
it.

## Envelope And Versions

`mokly-upload.json` has exactly these ten required fields.
Nullable fields must still be present.

| Field           | Type / constraint                                            |
| --------------- | ------------------------------------------------------------ |
| `schemaVersion` | integer `3`                                                  |
| `moklyVersion`  | exact SemVer string, at most 255 UTF-8 bytes                 |
| `repository`    | exactly `host`, `owner`, `name`, all strings                 |
| `branch`        | nonempty string, at most 255 UTF-8 bytes, no controls        |
| `headSha`       | 40 or 64 lowercase hexadecimal characters                    |
| `baseRef`       | null or a nonempty, control-free string of at most 255 bytes |
| `baseSha`       | null or a full lowercase Git SHA as above                    |
| `pullRequest`   | null or integer in `1..=9007199254740991`                    |
| `configPath`    | safe repository-relative path; config bytes are not uploaded |
| `exportedAt`    | real UTC date/time, exactly `YYYY-MM-DDTHH:mm:ss.sssZ`       |

The envelope has no comparison path. With a comparison,
`baseSha` is the pinned merge base and `baseRef` is the effective base ref.
Without one, both are null. The catalogue index names the comparison
generation, as [upload validation](./publication-plan-validation.md#comparison-validation)
defines.

Repository hosts are lowercase DNS names/IPv4, without ports or userinfo,
at most 253 bytes. DNS labels are 1–63 ASCII letters/digits/hyphens with
alphanumeric endpoints. Owner (possibly slash-separated groups) and name
are at most 255 bytes each; segments use ASCII letters/digits/`.`/`_`/`-`
and cannot be `.` or `..`. Repository identity is an authorization
assertion, never proof of ownership.

The receiver accepts upload envelope 3, ownership marker 3 and catalogue
index 11 only. It accepts any syntactically valid producer
SemVer, including prerelease/build metadata: schema validation governs
acceptance independently of producer version. This is not a promise that
future schemas are supported. Every versioned artifact probes its version
before decoding its typed body. Unsupported envelope, marker or index versions
use HTTP 426. The artifact kind and the received version appear
in the internal error and logs, never in the client response. Envelopes 1 and
2, markers 1 and 2 and indexes 8 and earlier are all refused with that outcome.
[Artifact compatibility](./mokly-artifact-compatibility.md#version-boundary)
records why the receiver has no producer version floor.

## Errors

Cloud chooses 400 from the producer's permitted 400/422 alternatives.
Never reflect raw parser/transport diagnostics or credentials in a client
response.
