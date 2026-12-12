# Branch Sandbox Template: Live Evidence

This page records the releases of the branch sandbox template, each candidate
that failed its check, and the checks before the first release.
[Branch sandbox template](./branch-template.md) gives the procedure and the
rules.

## Template Releases

- `mokly-branch-v1`, build reference
  `ttfpnx9r0n7u6q447tt1:64a7fbdf-41f9-4568-83e4-70e628381cc5` (template ID
  `ttfpnx9r0n7u6q447tt1`, build ID `64a7fbdf-41f9-4568-83e4-70e628381cc5`),
  E2B team `firna`. No environment uses it yet.
  - Built 2026-12-09T14:02:11Z in 1 min 34 s with `e2b@2.64.0` through
    `infra/e2b/build/build-template.mjs` of the release pin change, with
    `ROOT_FOLDERS` `/usr/local`, from the Dockerfile at `9ae7fe251`, which
    `e2ccebbb8` keeps, with 2 vCPU and 4096 MiB. The Git blob ID of that
    Dockerfile is `ad6721251`. A squash merge keeps the blob ID, but not the
    commits, so `git cat-file -p ad6721251` shows the Dockerfile.
  - Base
    `debian:trixie-20261123-slim@sha256:8aa5a7bf5a1955bddbe7d74fcdd0b91ab30e74362a8b73af672b0481b35b44a0`.
  - Node 24.21.0, checksum
    `fd8e59d5a511510f6a298afb548f18c7d2b1be404d8b4a27d94fbe49f56cb2d6`.
  - `gh` 2.106.1, checksum
    `1bbab1a7006c882dcfb729ea48dd592958b0a681b38da26692018f941955266d`.
  - Claude Code 2.1.318 and `@mokly/mokly` 0.27.0. The release embeds
    agent-runner `c853e2f`, the repository pins `ee58a2d`, and both set the
    Claude pin to 2.1.318. The global npm install held 39 packages, and npm's
    warning after the rebuild named `esbuild` alone.
  - Chromium, Chrome for Testing 159.0.8154.59, the Stable version that day,
    checksum `175781202ddace36fc99c5f7ea3d610bb43a6e0bebe318ac61fd4480b0d3f693`.
  - On 2026-12-09 the GitHub advisory database listed no advisory that
    affects Claude Code 2.1.318, its `linux-x64` package or `gh` 2.106.1.
  - The check passed at 2026-12-09T14:04:09Z. Its assertion named Git 2.47.3:

    ```text
    PASS branch template: pinned tools, Git 2.47.3, connect help, Chromium sandbox, user, PATH, credentials and sudo
    PASS live branch template: assertion completed and candidate destroyed
    ```

- `mokly-branch-v2`, build reference
  `xt5mmgve0zc1m8zy5um2:d0e25022-0c92-498e-a24a-553f220952f7` (template ID
  `xt5mmgve0zc1m8zy5um2`, build ID `d0e25022-0c92-498e-a24a-553f220952f7`),
  E2B team `firna`. No environment uses it yet.
  - Built 2026-12-12T13:44:17Z in 1 min 24 s with `e2b@2.64.0` through
    `infra/e2b/build/build-template.mjs`, with `ROOT_FOLDERS` `/usr/local`,
    from the Dockerfile at `4d61dd18e`, with 2 vCPU and 4096 MiB. The Git
    blob ID of that Dockerfile is `c6314c945`, which
    `git cat-file -p c6314c945` shows.
  - Base
    `debian:trixie-20261123-slim@sha256:8aa5a7bf5a1955bddbe7d74fcdd0b91ab30e74362a8b73af672b0481b35b44a0`.
  - Node 24.21.0, checksum
    `fd8e59d5a511510f6a298afb548f18c7d2b1be404d8b4a27d94fbe49f56cb2d6`.
  - `gh` 2.106.1, checksum
    `1bbab1a7006c882dcfb729ea48dd592958b0a681b38da26692018f941955266d`.
  - Claude Code 2.1.318 and `@mokly/mokly` 0.29.0, the first release with
    `mokly mcp` and the `gh` wrapper of `mokly connect`. The release embeds
    agent-runner `ee58a2d`, the pin of the repository, which sets the Claude
    pin to 2.1.318. The global npm install held 39 packages, and npm's
    warning after the rebuild named `esbuild` alone.
  - Chromium, Chrome for Testing 159.0.8154.59, the Stable version that day,
    checksum `175781202ddace36fc99c5f7ea3d610bb43a6e0bebe318ac61fd4480b0d3f693`.
  - On 2026-12-12 the GitHub advisory database listed no advisory that
    affects Claude Code 2.1.318, its `linux-x64` package or `gh` 2.106.1.
  - The check passed at 2026-12-12T13:44:49Z. Its assertion named Git 2.47.3:

    ```text
    PASS branch template: pinned tools, Git 2.47.3, connect help, Chromium sandbox, user, PATH, credentials and sudo
    PASS live branch template: assertion completed and candidate destroyed
    ```

  - The check runs no `mokly mcp` and no `gh` call. So a separate run on
    2026-12-12, in a fresh sandbox of the candidate as `user`, ran them by
    hand:
    - `mokly mcp --help` printed `Usage: mokly mcp [OPTIONS]`. An MCP
      `initialize` answered protocol `2025-06-18` and server `mokly`
      0.29.0, and `tools/list` gave `list_entries`, `render_entry` and
      `build_errors`.
    - A `gh` wrapper with the same command as the one that `mokly connect`
      writes was first on `PATH`. Without the runner socket, `gh auth status`
      and `gh pr list --repo mokly-ai/mokly-build-smoke --limit 1` failed with
      GitHub's 401, `Bad credentials`, as a call outside a turn must. The
      call with the token of a turn needs a live turn.

## Failed Candidates

- `ttfpnx9r0n7u6q447tt1:e30c9315-6237-4bb0-817c-e5b8b5bf882c`, the first build
  under the name `mokly-branch-v1`, from the same Dockerfile at
  2026-12-09T13:56:30Z, without `ROOT_FOLDERS`. Its check printed
  `FAIL branch template: node must belong to root: /usr/local`. In a sandbox
  of it, `/usr/local`, `/usr/local/bin`, `node`, `npm`, `gh`, `claude` and
  `mokly` had mode 777, and `/opt/chrome-headless-shell` and `/usr/bin/git` had 755. It is not a release, and only the full reference of the release starts
  the release.

## Checks Before The First Release

- User namespaces, 2026-12-09: in a fresh sandbox of `mokly-build-v11`, with
  kernel 6.1.189+, the `nosuid` root and `user` without `sudo`,
  `/proc/sys/user/max_user_namespaces` was 31804, and
  `unshare --user --map-root-user --pid --net --mount --fork` ran as `user`.
- Chromium's sandbox, 2026-12-09: the proof candidate
  `mokly-branch-chromium-proof`, reference
  `qo56aygfs9r5hcjh9j1r:ee42a852-bfd6-46a3-a777-39c5617f823a`, E2B team
  `firna`, was built in 1 min 41 s with `e2b@2.64.0` through
  `infra/e2b/build/build-template.mjs`, 2 vCPU and 4096 MiB, from this
  Dockerfile with Chrome for Testing 159.0.8154.59 and `@mokly/mokly` 0.26.0,
  before the install with scripts off. In a fresh sandbox of it, with kernel
  6.1.190+, `chrome-headless-shell` loaded a page and took a picture as
  `user` with its sandbox. Its renderer ran with `Seccomp: 2` in its own user,
  PID and network namespaces, and `fc-match` gave DejaVu Sans for
  `sans-serif` and Noto Color Emoji for emoji. The proof candidate was
  deleted the same day. It is not a release.
