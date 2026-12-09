# Branch Sandbox Template

Provision the branch sandboxes of agent branches for `main-preview` or
`production`. Each environment needs the E2B team key of builds, a checked
released template and an exclusive deployment ID. PR previews never enable
branch sandboxes. The contract is
[Agent sessions: branch sandboxes](../protocol/cloud/agent-sessions-sandbox.md).

## What The Template Holds

`infra/e2b/branch/e2b.toml` is the release definition. It declares
`mokly-branch-v<N>`, 2 vCPU and 4096 MiB.
[Agent usage](../protocol/cloud/agent-usage.md#pools) prices the overage
minute at this size, so a size change is also a price change. The definition
has no provider ID. The first build writes an operator-local `e2b.toml` with
the real ID.

`infra/e2b/branch/e2b.Dockerfile` installs these tools, and it pins each of
them except the Debian packages:

- The Debian base image and the Node release of the
  [build template](./build-template.md), with the same tag, digest, version
  and checksum. `cargo xtask toolchain-pins` checks the base rule and the
  `.nvmrc` release for both templates. The local template test requires the
  same base and Node lines in both Dockerfiles, so change them together.
- The Debian packages of the build template, Git among them, so that a
  dependency install in the sandbox can build native addons as a build does.
  The base image holds no Git. Each release takes the Git that Debian has
  when the release is built, so each release fixes its own Git. The
  [check](#check-a-candidate) requires Git 2.43 or newer and reports the
  version.
- `gh` at `GH_VERSION`, from GitHub's release tarball, with `GH_SHA256`. Take
  the checksum from the release's `gh_<version>_checksums.txt`, and compare it
  with the asset digest on the release page.
- Claude Code, `@anthropic-ai/claude-code` at `CLAUDE_CODE_VERSION`. The value
  must equal `runner_agents::CLAUDE_VERSION` at the agent-runner revision of
  the root `Cargo.toml`. The runner offers Claude only when the first word of
  `claude --version` equals that pin, and `toolchain-pins` reads the pin
  through `cargo metadata`. A runner pin change therefore needs a template
  release.
- `@mokly/mokly` at `MOKLY_VERSION`, one exact release that contains
  `mokly connect`. The template build fails while that release is not on npm.
  The runner that checks the Claude Code version is compiled into `mokly`. So
  pin a Mokly release that was built with the agent-runner pin of the
  repository, and move both pins in the same change.

npm resolves the dependency ranges of Mokly at build time, as apt does for the
Debian packages, so a later release of the same Dockerfile can hold newer
dependencies. npm installs Claude Code and Mokly globally as root. The Node
and `gh` archives are unpacked with `--no-same-owner`, because their files
belong to UID 1001 in the archive. So root owns `node`, `npm`, `npx`, `mokly`,
`claude` and `gh` in `/usr/local/bin` and `git` in `/usr/bin`, and the
workload user cannot replace them. The Dockerfile fails the build when `claude`, `mokly` or
`gh` reports another version. Claude Code is the only agent program.

A pin change keeps each source. Do not install Claude Code with Anthropic's
native installer: it puts `claude` in one user's home and updates it, so the
version changes without a template release and the workload user can replace
the file. Do not install `gh` from an apt package: GitHub's package needs
GitHub's apt source and its signing key in the image, and Debian's own package
takes Debian's release, not `GH_VERSION`. The release archive pins the bytes
with `GH_SHA256`, as `NODE_SHA256` pins the Node archive.

npm runs install scripts only for the packages that `--allow-scripts` names:
`@anthropic-ai/claude-code` and `esbuild`. When a pin change brings another
package that needs its install script, add that package to the list.

The workload `user` owns `/workspace`, and `HOME` is `/home/user`. The image
holds no credential file. It sets no `PATH` and no `LD_` or `DYLD_` variable,
so the default `PATH` is Debian's, with absolute folders only. The API starts
`mokly connect` with the fixed `PATH` `/usr/local/bin:/usr/bin:/bin`, and each
tool is in one of these folders.

The release script sets the same start command as for the build template: it
turns on a swap file of half the memory, 2 GiB here, removes the three `sudo`
grants of `user` and remounts `/` with `nosuid`. See the
[template contract](../protocol/cloud/cloud-build-template.md#workload-user-and-environment).

The template sets no lifetime. The API creates each sandbox with a lifetime
that pauses it when idle, pauses and resumes it, and renews its provider
timeout, as the contract's
[pause and resume](../protocol/cloud/agent-sessions-sandbox.md#pause-and-resume)
rules say.

## Build And Publish A Candidate

Use the shell, the SDK and the key file of the build template's
[release prerequisites](./build-template.md#release-prerequisites). For a new
release, increment `template_name` in `infra/e2b/branch/e2b.toml`. Run from the
repository root:

```sh
set -eu
umask 077
TEMPLATE_RELEASE=$(sed -n 's/^template_name = "\(.*\)"$/\1/p' infra/e2b/branch/e2b.toml)
TEMPLATE_DIRECTORY=".context/e2b/$TEMPLATE_RELEASE"
test ! -e "$TEMPLATE_DIRECTORY/e2b.toml"
install -d -m 0700 "$TEMPLATE_DIRECTORY"
cp infra/e2b/branch/e2b.Dockerfile "$TEMPLATE_DIRECTORY/"
npm install --prefix "$TEMPLATE_DIRECTORY/sdk" --no-save --ignore-scripts e2b@2.64.0
export E2B_API_KEY="$(cat /secure/e2b-api-key)"
node infra/e2b/build/build-template.mjs "$TEMPLATE_DIRECTORY/sdk" \
  "$TEMPLATE_DIRECTORY" "$TEMPLATE_RELEASE" \
  "$(sed -n 's/^cpu_count = //p' infra/e2b/branch/e2b.toml)" \
  "$(sed -n 's/^memory_mb = //p' infra/e2b/branch/e2b.toml)"
unset E2B_API_KEY
```

The command must exit zero and report the candidate ready with its build
reference. The generated `$TEMPLATE_DIRECTORY/e2b.toml` is the receipt. Read
`build_reference`, `TEMPLATE_ID:BUILD_ID`, from it. Record the release name,
build reference, E2B team, source commit, base digest, the Node, `gh`, Claude
Code and Mokly versions with the two checksums, the Git version that the
[check](#check-a-candidate) reports, CPU, memory and UTC time under
[Live Evidence](#live-evidence).

## Check A Candidate

Check each candidate before an environment uses it:

```sh
set -eu
CANDIDATE_REFERENCE=$(sed -n 's/^build_reference = "\(.*\)"$/\1/p' "$TEMPLATE_DIRECTORY/e2b.toml")
export E2B_API_KEY="$(cat /secure/e2b-api-key)"
node infra/e2b/branch/check-template.mjs "$TEMPLATE_DIRECTORY/sdk" "$CANDIDATE_REFERENCE"
unset E2B_API_KEY
```

Require `PASS live branch template: assertion completed and candidate destroyed`
and exit code zero. The script refuses a bare template ID and a tag. Like the release
script, it sends the key only to `https://api.e2b.dev`. It starts one sandbox of the reference with a
6-minute lifetime, writes `infra/e2b/tests/assert_branch_template.py` to
`/workspace`, runs it as `user` through `/bin/sh` and destroys the sandbox. It
passes the versions of the checked-in Dockerfile. The assertion requires:

- the Node, `gh`, Claude Code and Mokly releases of the pins, Git 2.43 or
  newer, and a `mokly connect --help` that prints the usage of `connect`
- each tool in `/usr/local/bin:/usr/bin:/bin`, owned by root up to `/` and not
  writable by `user`, and no `codex` program
- only absolute folders in `PATH`, and no `LD_` or `DYLD_` variable
- `HOME=/home/user`, the account `user`, a `/workspace` of `user`, and no
  credential file
- the 2 GiB swap file, `sudo` that fails for `user`, and `/` mounted `nosuid`

The assertion's `PASS branch template` line names the Git version of the
candidate. Add that version to the record of the release, because the
Dockerfile does not pin Git.

For a recheck, take the environment's `branchSandboxes.template`. For a
production promotion, take the reference that passed in main-preview. For a
rollback, take a reference from [Live Evidence](#live-evidence) that still
meets the current contract. The local regressions use a stub SDK and fake
tools. They do not prove that a candidate starts in E2B.

## Pin And Enable One Environment

Branch sandboxes use `mkc-<environment>-e2b-api-key`, the key that builds use.
Provision it and its version as the build template's
[environment steps](./build-template.md#provision-and-enable-one-environment)
say. The environment also needs its complete `github` member.

Update `MKC_MAIN_PREVIEW_APP_CONFIG` or `MKC_PRODUCTION_APP_CONFIG` beside its
other members. Use the checked build reference:

```json
{
  "branchSandboxes": {
    "enabled": true,
    "template": "RELEASED_TEMPLATE_ID:RELEASED_BUILD_ID",
    "deploymentId": "main-preview-branches",
    "perProcess": 4
  }
}
```

The deployment ID must differ from the build `deploymentId` and from the IDs
of other environments. The [settings](./environment.md#branch-sandbox-settings)
give the rules. A Deploy run reads the variables when GitHub creates it, so
start a new Deploy run after the change. Check that its plan job renders the
new reference.

After the rollout, check that `GET /v1/configuration` on the API origin
reports `branchSandboxes: true`. Start an agent session on a branch of the
build smoke repository `mokly-ai/mokly-build-smoke`, and require that the branch read reports the sandbox
`running`. Record the revision, the reference, the times and the result.

## Rotate, Roll Back And Disable

For a template rotation, publish and check `mokly-branch-v<N+1>`, change only
`branchSandboxes.template`, and start a new Deploy run. Keep the deployment ID,
so that the new worker reconciles the sandboxes of the previous one. The
reference applies to new sandboxes only. A paused sandbox resumes from its own
snapshot of the earlier build, until it is lost or replaced.

For a rollback, set a previous reference that meets the current contract, and
start a new Deploy run. When no recorded release qualifies, disable branch
sandboxes. Key rotation follows the build template's
[key rotation](./build-template.md#rotate-roll-back-and-disable); check one
branch sandbox start with the new key as well.

To disable branch sandboxes, set `branchSandboxes` to exactly
`{ "enabled": false }` and roll the API. The chart removes the branch settings,
and also the E2B mount when builds are disabled. The API then reports
`branchSandboxes: false` and refuses session starts and messages with
`operation-unavailable`. No worker renews the remaining sandboxes, so the
provider pauses each one when its timeout ends.

## Live Evidence

### Template Releases

No release exists yet. `mokly-branch-v1` waits for the npm release of
`@mokly/mokly` 0.27.0, the first release with `mokly connect`.
