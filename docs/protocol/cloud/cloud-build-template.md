# Cloud Build Template

This sub-contract of [Cloud build runner](./cloud-build-runner.md) defines the
E2B template in which every build attempt runs: its base image, its swap file,
its tools, its workload user and environment, and the candidate assertion that
checks each release. The [build template runbook](../../ops/build-template.md)
gives the release procedure and the live probe, and it records each release.

## Base Image

The template, `mokly-build-v<N>`, has 4 vCPU and 8 GiB of memory.

Decision: this size lets a large catalogue build inside the
[attempt deadline](./cloud-build-lifecycle.md#claims-leases-and-retries)
(decided 2026-11-28). Rejected: 2 vCPU and 4 GiB, because the out-of-memory
killer stopped the build of a large catalogue when its native process held
3.4 GB. Rejected: 8 vCPU and 8 GiB, because the same build took longer and
used more memory there than on 4 vCPU. Rejected for now: 16 GiB, because the
E2B team limit is 8 GiB.

`infra/e2b/build/e2b.Dockerfile` pins its base image as
`debian:<tag>@sha256:<64 lowercase hex>`. The digest fixes the image, so a new
tag cannot change the base of a template release. The tag records the source of
the digest.
The [build toolchain checks](./repository-layout.md#build-toolchain-checks)
reject any other base.

Decision: the base is a plain Debian image. Rejected: `e2bdev/base`, because a
base that brings its own Node, npm or Python can mix two releases of one tool.

The template runs Linux x64 with glibc 2.28 or newer, because the CLI is a
native binary with no musl build and no JavaScript fallback.

## Swap

Each sandbox of the template starts with a 4 GiB swap file at `/swapfile`
turned on. The start command of the template turns it on. E2B runs the start
command once, when it builds the template. Then E2B takes a snapshot of the
memory and the disk of the running machine, and each sandbox starts from that
snapshot. A failed swap setup fails the template build.

Decision: the start command of the template turns on swap (decided
2026-11-30). Rejected: a swap setup by the runner in each build, because it
adds four processes and their log lines to every build, and it needs
passwordless `sudo` for build code. Rejected: a Dockerfile step, because an
image layer can store the swap file as a sparse file, and `swapon` rejects a
file with holes.

Decision: the swap file is on the root file system. Rejected: a file under
`/tmp`, because `/tmp` is a 2 GB tmpfs, which cannot hold it. Rejected: zram,
because the E2B kernel does not include it.

Swap does not change Mokly's
[sidecar memory admission](../mokly-sidecar-memory.md#memory-estimate), which
never counts swap as free memory.

## Tools

The template supplies `/bin/sh`, coreutils, Python 3, curl and CA certificates.

It supplies an exact Node release with npm and corepack on the process `PATH`.
That release is the repository's pin in `.nvmrc`, which `toolchain-pins`
compares with the template definition, so the template satisfies the CLI's
engines.

It supplies Git 2.43 or newer, which supports Perl-compatible patterns in
`git grep -P`. The CLI reads a comparison base with
`git cat-file --batch --filters -Z`, which Git 2.42 added. The floor is 2.43,
the oldest release with a recorded working comparison.

It supplies a C compiler, a C++ compiler, `ar`, `ld`, `make`, `pkgconf`, which
provides the `pkg-config` command, and `libtool`. With these tools, a
consumer's install can build a native addon from source.

The process `PATH` holds exactly one real file each for `node`, `npm`, `npx`,
`corepack`, `python3` and `git`. Two paths to one file count as one file.

## Workload User And Environment

The template has the non-root workload `user`, which owns `/workspace`. It sets
`HOME=/home/user`. It contains no file at `/home/user/.mokly-git-credentials`,
so the runner's [credential write](./cloud-build-runner.md#steps) creates a new
0600 file rather than keeping a pre-existing mode.

The workload user has no `sudo` grant. E2B's template build gives it three
`sudo` grants: a `NOPASSWD` rule in `/etc/sudoers`, membership of the `sudo`
group, and an empty password. The start command removes the rule and the group
membership, and it locks the password. It also remounts the root file system
`/` with `nosuid`. The kernel then ignores the set-user-ID bit of each program
on `/`, so no program, such as `sudo`, gets more rights than the user that
starts it. A start command step that exits nonzero fails the template build.
The removal of the `NOPASSWD` rule matches the exact line that E2B writes, so it
also exits zero when the line has another form. The candidate assertion proves
the `nosuid` mount and that `sudo` fails for the workload user. It cannot read
the `sudo` rules, because `nosuid` stops `sudo` before `sudo` reads them.

Root inside the sandbox is not a security boundary. E2B's template build leaves
files that root runs, such as E2B's agent, writable by every user, so build code
can change them. The template does not close these routes. The boundaries of a
build are the E2B virtual machine, the egress rules of the
[build profile](./cloud-build-sandbox.md), the one-shot lifetime of the
sandbox, and the scope of the two tokens of the build. Build code can already
read both tokens as the workload user, and root gives it nothing outside its
own sandbox.

Decision: root inside the one-shot sandbox is not a security boundary (decided
2026-11-30). The removal of the `sudo` grants and the `nosuid` remount stay,
because they cost nothing in a build. Rejected: a start command that removes
write access from every path on `/` outside a short list, with a check in the
candidate assertion, because it needs a release gate and blocks global tool
installs, and it protects nothing that build code cannot already reach.

Decision: the start command removes all three grants and remounts `/` with
`nosuid` (decided 2026-11-30). Rejected: a removal of only the `NOPASSWD` rule,
with or without a check of `sudo -n`, because the `sudo` group and the empty
password still give root through `sudo -S`. Rejected: a purge of the `sudo`
package, because the other set-user-ID programs stay, and E2B's own tools can
expect `sudo`. Rejected: the removal of the grants without the remount, because
each other set-user-ID program then stays a route to root. Rejected: the kernel
flag `no_new_privs`, which the runner would set on each build process, because
it changes how the runner starts every process, and it needs `setpriv` in the
template.

E2B sets the process `PATH`. A build command gets the template environment with
its own entries added, not replaced.

## Candidate Assertion

The candidate assertion runs as the workload user in a fresh sandbox of the
template build under test, with one added environment entry. It checks the
added entry, `HOME` and the tools on `PATH`, not the exact `PATH` (decided
2026-11-24), because E2B sets its own `PATH` order. It also checks:

- the glibc floor
- the Git floor, and that `git cat-file --batch --filters -Z` runs
- that `node`, `npm`, `npx`, `corepack`, `python3` and `git` each have one real
  file on `PATH`
- that `pkg-config` and `libtool` run
- a native build: it builds and runs a small program from one C file and one
  C++ file, offline, through `make`'s default rules, with the `cc`, `g++`, `ar`
  and `ld` that node-gyp uses
- that `/proc/swaps` lists `/swapfile` with 4194300 KiB, which is 4 GiB less
  the one 4 KiB page of the swap header
- that `sudo -n true` and `sudo -S true` with empty input both fail; a template
  without `sudo` passes this check
- that `/` is mounted `nosuid`

Decision: the native build uses the assertion's own sources. Rejected: a forced
source build of a published addon, because it needs the network.

Decision: the candidate assertion checks swap, `sudo` and `nosuid` once for each
release (decided 2026-11-30). Rejected: a check in each build, because every
sandbox starts from the same snapshot, so the assertion proves the same state
before any build runs.
