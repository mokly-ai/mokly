# Render Cache Storage

Status: Mokly Cloud stores and collects no render cache pack yet. The [render cache receiver milestone](../../../plans/remote-render-cache.md#milestone-6-stage-2-the-render-cache-in-mokly-cloud) adds the storage, the bound, and the retention.

This sub-contract of [Render cache](./render-cache.md) defines where Mokly
Cloud stores the packs of the render cache, how long it keeps them, and how
it deletes them. Render cache owns the routes, the authorization, the scopes
and the checks of each request.

## Storage

The API stores packs in the publication bucket, under their own prefix, apart
from the publication files.
[Publication storage](./persistence-publication-storage.md#object-prefixes)
names the prefix. The receiver records each pack with its project, scope,
size, SHA-256, and written and used times. It records each key with its pack
and byte range.

Decision: the API stores packs in Google Cloud Storage and serves them itself.
Signed storage URLs and Cloudflare R2 were not chosen yet, because their gain
depends on the size of documents and on where builds run. The form of the
exchange lets a later move to them change only the receiver.

Decision: packs have their own tables and their own collector. Blob
references count only publication files, so a separate store keeps the
collection of publication blobs unchanged.

## Bound And Retention

The bound and the retention act on whole packs. The entries of a pack share
its written and used times. A read of any range of a pack updates the used
time of that pack.

- A pack goes 14 days after its write, also when builds still read it. A
  lookup never answers a pack that is 14 days old or older.
- The bound of each project is 20 GB, 20,000,000,000 bytes. It counts the
  committed packs and the declared sizes of the open uploads of the project.
- An upload request first evicts least-recently-used committed packs until
  its declared sizes fit. When they still do not fit, the request is
  `upload-unavailable`.
- In a project with a repository link, the scopes of a deleted branch and of
  a closed or merged pull request go. This holds for build scopes and for CI
  scopes.
- The shared CI scope and every scope of a project without a repository link
  get no branch or pull request events. They go only by age and by the bound.
- The daily maintenance command deletes the packs that are 14 days old or
  older, and the scopes of deleted branches and closed pull requests. No build
  reads the scope of a closed reference, so its deletion can wait for that
  run. The command also evicts packs above the bound.

Decision: a pack goes 14 days after its write, used or not, so a wrong entry
lives at most 14 days. Expiry 30 days after the last use was rejected,
because a wrong entry that builds keep reading would then never expire.

Decision: the bound is 20 GB for each project. Storage at that bound costs
little, so a bound of 8 GiB was rejected.
Decision: sizes are decimal: 1 GB is 10^9 bytes. The binary 20 GiB,
21,474,836,480 bytes, was rejected, because it is about 7 percent above the
chosen 20 GB.

## Deletion

Project and workspace deletion remove the cache rows of each deleted project
at once. The collector deletes the objects of expired, evicted and deleted
packs after its grace, as [Retention](./retention.md#render-cache-collection)
defines. The version rules of the bucket then apply.

The bucket keeps object versions, a 7-day soft delete and a rule that deletes
an old version 30 days after it stops being current. So each pack that the
collector deletes stays stored about 37 more days.

Decision: packs stay in the publication bucket, so its versions and its soft
delete apply to them. A bucket of their own without versions or soft delete
was rejected. It needs a Terraform change and a second file store binding.
