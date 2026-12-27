# Upload Identity And Manifest

Status: When Git gives a branch name that is not UTF-8, the error still asks for a checkout with a committed `HEAD`, and it does not name the branch or the broken rule. The non-UTF-8 branch item (`plans/follow-ups/non-utf8-branch-blames-missing-commit.md`) makes the error name them.

This is the identity and manifest sub-contract of
[Catalogue Upload v3](./mokly-upload.md): the repository and revision identity
that `publish` reads from the checkout, and the `mokly-upload.json` envelope
that carries it.

## Repository And Revision Identity

`--repository <host>/<owner>/<name>` overrides remote detection. Otherwise use
`origin`, or the sole remote if `origin` is absent; multiple other remotes are
ambiguous and fail. HTTPS, SSH URLs and scp-style Git remotes are supported.
Local paths are not repository identities. Remove one trailing `.git` suffix.
Host is lowercase DNS or IPv4 without a port. Owner may contain slash-separated
groups, such as GitLab subgroups; repository name is one segment. Segments
contain only ASCII letters, digits, `.`, `_`, and `-`, and cannot be `.` or
`..`. Credentials in remote URLs are discarded and never printed.

Branch is `GITHUB_HEAD_REF` in GitHub Actions pull-request runs, otherwise
`GITHUB_REF_NAME` for branch runs (`GITHUB_REF_TYPE=branch`), otherwise Git's
symbolic branch. Detached checkouts fall back to `HEAD`; `headSha` is always
the actual checked-out commit, never a substituted pull-request SHA.
`pullRequest` is the positive number in
`GITHUB_REF=refs/pull/<number>/merge` or `/head`, otherwise null. Read Actions
context only when `GITHUB_ACTIONS=true`. For pull-request-head semantics, check
out the head explicitly as in the action guide.

## Upload Manifest

`mokly-upload.json` is UTF-8 JSON at the output root with exactly these fields:

```ts
interface MoklyUploadV3 {
  schemaVersion: 3;
  moklyVersion: string;
  repository: { host: string; owner: string; name: string };
  branch: string;
  headSha: string;
  baseRef: string | null;
  baseSha: string | null;
  pullRequest: number | null;
  configPath: string;
  exportedAt: string;
}
```

Readers reject missing/extra upload-manifest fields and duplicate JSON keys.

- `moklyVersion` is the installed package's exact SemVer, including prerelease
  or build metadata, at most 255 UTF-8 bytes. `schemaVersion` versions this
  envelope independently of the catalogue index version.
- `repository` obeys the identity grammar above; it is an assertion to authorize,
  not proof of repository ownership. `host` is at most 253 bytes; owner and name
  are each at most 255 bytes.
- `branch` is nonempty, at most 255 UTF-8 bytes, with no Unicode category Cc
  character.
- `headSha` and non-null `baseSha` are full lowercase hexadecimal Git object
  ids, exactly 40 or 64 characters. Resolve HEAD before the build and reject a
  changed HEAD before Plan.
- With a ready comparison generation, `baseRef` is the effective ref. It is
  nonempty, at most 255 UTF-8 bytes, and has no category Cc character. `baseSha` is the pinned merge
  base, never the current tip of `baseRef`. `baseSha` equals the index's
  `baseCommit`, and `baseRef` equals the index's `base`, the effective ref of
  the pinned comparison. With disabled or unavailable Changes, `baseRef` and
  `baseSha` are both null and no comparison generation is present.
- `pullRequest` is null or a positive JavaScript-safe integer.
- `configPath` is the slash-separated path from the Git repository root to the
  resolved config and follows the ownership marker's portable-path grammar.
  The config is not included. Metadata uses the Git root even when a
  current-only catalogue is scoped to a subdirectory.
- `exportedAt` is UTC ISO 8601, exactly `YYYY-MM-DDTHH:mm:ss.sssZ`, recorded
  while finalizing the build. It is client-reported time, not authorization.

The manifest is written before ownership finalization. Publish declares it as
publication metadata, so it is excluded from the deployment identity while
remaining an owned file whose exact bytes are hashed in the ownership marker.
Changing only publication metadata therefore changes the marker without
changing `deploymentId`, the index, the deployment file, or any detail. The Plan
archive and every Blob request send the bytes that the build finalized. A
Blob reads its file back from the installed output and checks it under the
[publication snapshot rule](./mokly-publication.md#consistent-publication-snapshot).
Publish never walks the output directory to find files.

## Rejected Inputs

`publish` checks the branch and the configuration path before it renders. It
checks the base ref when it writes the manifest, because `baseRef` is null when
Changes is unavailable. The error names the input, the broken rule, the value,
and one recovery. An invalid branch uses `git-failed`:

```text
[mokly/git-failed] The branch name has more than 255 bytes: <branch>. Rename the branch, then publish again.
```

An invalid base ref or configuration path uses `export-invalid`, also when the
[publish-target lookup](./mokly-login.md#publish-target-lookup) reads the path:

```text
[mokly/export-invalid] The base ref has more than 255 bytes: <ref>. Set --base or review.base to another ref or to a commit.
[mokly/export-invalid] The configuration path has a colon: <path>. Rename that file or folder, then publish again.
[mokly/export-invalid] The configuration file is outside the Git repository: <path>. Move the configuration into the repository, then publish again.
```

The other rules read `has a control character`, `has a backslash`,
`has more than 1024 bytes`, and `has an empty, . or .. part`. A path over 1024
bytes has the recovery
`Move the configuration to a shorter path, then publish again.` In rich output,
the recovery is the hint of the error.
