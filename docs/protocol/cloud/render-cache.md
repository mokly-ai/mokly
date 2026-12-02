# Render Cache

Status: Mokly Cloud has no render cache yet. The [render cache receiver milestone](../../../plans/remote-render-cache.md#milestone-6-stage-2-the-render-cache-in-mokly-cloud) builds it, and the [cloud build cache milestone](../../../plans/remote-render-cache.md#milestone-8-stage-2-cloud-builds-use-the-cache) gives its endpoint to cloud builds.

Mokly Cloud is a receiver of the open
[render cache exchange](../mokly-render-cache-exchange.md). Through the
exchange, `mokly publish` fetches the rendered documents that the cache of its
project holds before it renders. Later, it uploads the documents that the
cache lacks. The exchange owns the requests, the answers, the entry and pack
formats, the time limits of the CLI and the faults. This page holds the
choices of Mokly Cloud: its routes, authorization, scopes and checks.
[Render cache storage](./render-cache-storage.md) holds its storage, bound,
retention and deletion.

## Routes

The API serves the cache through five operations under
`/v1/projects/{projectId}/render-cache`:

| Operation                  | Method and path                                                        | Step                            |
| -------------------------- | ---------------------------------------------------------------------- | ------------------------------- |
| `lookupRenderCache`        | `POST /v1/projects/{projectId}/render-cache`                           | The lookup                      |
| `requestRenderCacheUpload` | `POST /v1/projects/{projectId}/render-cache/uploads`                   | The upload request              |
| `writeRenderCachePack`     | `PUT /v1/projects/{projectId}/render-cache/packs/{packId}`             | The pack write                  |
| `readRenderCachePack`      | `GET /v1/projects/{projectId}/render-cache/packs/{packId}`             | The pack read with a byte range |
| `commitRenderCacheUpload`  | `POST /v1/projects/{projectId}/render-cache/uploads/{uploadId}/commit` | The commit                      |

The cache endpoint of a project is its lookup route. Every URL that an answer
gives is a route of this table on the API origin. A lookup answers only the
keys that the read scopes of its caller hold. A commit records its keys only
in the write scope of its caller.

Pack IDs are UUID v7, as every entity ID. A pack read answers 206 with the
requested range and its `Content-Range`. A pack write answers 201, and 200
when it repeats a complete write. A commit answers 200, also when it repeats.
The receiver stores the pack version that the upload request names, and a
lookup answer gives it with each pack.

The URL of each pack in a lookup answer carries an expiring read capability.
The API signs and checks it as the catalogue capability of
[private access](./catalogue-hosting.md#private-access), with an audience of
its own. It binds the bearer identity, the project, the scope that the lookup
resolved, the pack, and the set of pack entries that the answer grants. It
expires no earlier than 300 seconds after the answer, the limit of the CLI for
the lookup and the fetches of one side, retries included.

A pack read checks the signature, the expiry, and the bearer of its
capability first. A read that fails one of these checks is `upload-forbidden`,
also for a pack that does not exist. It is never `not-found`, because the
exchange reads a 404 of a fetch as a miss. When these checks pass, a read of a
removed pack is `not-found` for any range. A read of a stored pack with a
range outside the granted entries is `upload-forbidden`.

Decision: the capability binds the granted entries as a set over the entries
of the pack. A list of byte ranges was rejected, because a pack of 16 MiB can
hold about a thousand entries. A check of the scope alone was rejected,
because a pack read names no branch or pull request, and every entry of the
pack would be open to the caller.
Decision: a removed pack is `not-found` for any range once the signature, the
expiry, and the bearer pass, so no range data outlives its pack. A 403 for an
ungranted range of a removed pack was rejected. The receiver would then keep
the byte ranges of each removed pack until its capabilities expire, and a
removed pack serves no byte.

The receiver has no route that lists keys or entries. Decision: a lookup must
name each key, and only a caller with the sources and the same Mokly build can
compute a key. So a cache read reveals nothing that the sources do not give.

The API serves pack ranges only to bearer requests, as
`application/octet-stream` with `X-Content-Type-Options: nosniff`. A session
cookie never authorizes a cache route. A pack is a compressed record for the
CLI, not a publication file. So the rule that the app and the API never serve
publication files still holds. Decision: the API serves packs. A cache route
on the catalogue server was rejected, because that server serves only ready
publications on their own hosts.

## Authorization

Each cache request carries one publishing bearer: a project token or the
`mkb_` token of a cloud build. The API checks the bearer before it reads a
body byte. It reads the bearer with the token grammar and the token lookup of
the [upload routes](./publication-ingest.md#http-boundary), but a build grant
follows the rule below, not their grant rule. A missing, unknown, malformed or
revoked bearer is `upload-unauthorized`. A bearer of another project is
`upload-forbidden`. The cache routes apply the
[plan gate](./billing-plan-gates.md#plan-gated-writes) of uploads: while the
project's `publishingAllowed` is false, a cache request is
`upload-plan-required`.

A project token authorizes the cache of its project while the token is
active.

A build grant authorizes the cache of its project while the grant is
unexpired. Its build must also be `running` on the grant's attempt with a live
lease. This holds also after the ready commit of the publication consumed the
grant, which the upload routes then refuse. When the grant has expired, or its
build does not run on that attempt with a live lease, the request is
`upload-unauthorized`. A request whose branch or pull request breaks the
envelope rule of
[build uploads](./publication-ingest-lifecycle.md#build-uploads) is
`upload-forbidden`. Cache requests record no build upload outcome, because a
cache fault never changes the publication result.

Decision: the cache routes accept a consumed grant, because the CLI uploads
cache entries after its Complete answer. The grant rule of the upload routes
would refuse every cache upload of a cloud build.

## Scopes

A scope is the part of a project's cache that one reference writes. Each key
that a commit records belongs to one scope.

- The **default scope** holds the documents of the cloud builds of the
  default branch.
- A **branch scope** holds the documents of the cloud builds of one other
  branch. A **pull request scope** holds those of one pull request.
- A **CI scope** holds the documents that project-token requests upload.
  Cloud builds never read a CI scope.
- The **shared CI scope** is one CI scope of each project. Only a
  [writer token](#writer-right) writes it, and every project-token request
  reads it.

The reference of a project-token request is the pull request that the request
names, or its branch when it names no pull request. Each reference has its
own CI scope. So a writer token never writes the shared CI scope from a pull
request.

| Caller                                                    | Reads, in order                                                    | Writes                           |
| --------------------------------------------------------- | ------------------------------------------------------------------ | -------------------------------- |
| A cloud build of the default branch                       | The default scope                                                  | The default scope                |
| A cloud build of another branch or of a pull request      | Its branch or pull request scope, then the default scope           | Its branch or pull request scope |
| A writer token whose reference is the branch of its right | The shared CI scope, then the default scope                        | The shared CI scope              |
| Every other project-token request                         | Its own CI scope, then the shared CI scope, then the default scope | Its own CI scope                 |

Each read order starts with the write scope of the caller. When two read
scopes hold a key, the lookup answers the entry of the earlier scope.

The scopes of a cloud build come from its build record. A `rerun` build uses
the scopes of the build that it repeats. So a pull request build never writes
a scope that a build of the default branch reads.

Decision: project-token requests use CI scopes, which cloud builds never read,
and only a writer token writes the shared CI scope. The server cannot check
the branch that a project token declares. Trusting the declared branch, as
publications do, was rejected. With it, any token holder could plant
documents that later uploads of the default branch publish.

## Writer Right

A project token can carry a writer right that names one branch. A writer token
is a project token with this right.
[Platform model](./platform-model.md#roles) says who sets the right. The API
stores the branch as the create request sends it. The right lets a token
write the shared CI scope only in a request whose reference is the branch of
the right. In every other request, a writer token acts as a token without the
right.

Decision: the right stays fixed after an admin creates the token. A fixed
right needs no edit flow, and a new token replaces a wrong one. The branch
keeps the honest runs of other branches out of the shared CI scope when an
admin gives one writer token to every job. An admin gives a writer token only
to the jobs of the default branch, such as through a secret that only those
jobs can read.

## Checks And Limits

A pack is at most 16 MiB, as the
[exchange](../mokly-render-cache-exchange.md#entries-and-packs) defines. The
upload request names the size and the SHA-256 of each pack, and a declared
pack above 16 MiB is `validation-failed`. The API receives each pack body
within 120 seconds, as it receives a blob. A slower body is `upload-timeout`.
The receiver checks the size and the SHA-256 of each pack body. A body that
differs from the upload request is `upload-blob-mismatch`.

An upload expires when no commit comes within 60 minutes of its upload
request, as a publication attempt expires. A pack write or a commit of an
expired upload is `upload-expired`.

At the commit, the receiver checks that each byte range lies inside its pack.
It also checks that no two ranges of a pack overlap. A commit that fails a
check is `validation-failed`. So is a commit that names a pack that was not
written in full, or a pack of another upload. A key that the write scope
already holds keeps its stored entry, so the first write wins. A key of an
evicted or expired pack no longer counts as held, also while the collector
still keeps the object of that pack.

The receiver parses no entry. Decision: a new Mokly entry format then needs no
cloud change. Entries of an earlier Mokly build never match a new key, and
they age out.

Each [JSON request](../mokly-render-cache-exchange-messages.md#common-rules)
carries at most 16 MiB of JSON, and a lookup and a commit each carry at most
100,000 keys. A body above its bound is `payload-too-large`. Decision: these
bounds hold the largest catalogue that the upload limits allow. The 16 KiB
limit of other JSON bodies was rejected for the upload request, because a
large first upload lists hundreds of packs.

Cache requests share the upload memory budget of the API process. A JSON
request charges its body size, and a pack write charges its pack size. A pack
read streams from storage and charges nothing. When the bytes of a request do
not fit, the receiver refuses it at once with `upload-unavailable`.

No billing plan sets a usage limit on the cache, because billing defines no
usage limit, as for builds. No route adds a rate limit for each project, as
the upload routes have none.
