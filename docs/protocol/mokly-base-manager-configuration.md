# Base Manager Configuration

This page defines the configuration that each package manager reads in a
[base dependency install](./mokly-base-dependencies.md#installation-and-bundle-settings),
its credentials, its locked install command, and the settings that Mokly fixes.
[Base install processes](./mokly-base-install-processes.md) owns the
environment, the executables, the bounds, and the stops of each manager.

## Configuration And Credentials

Each manager reads the base project configuration and the user configuration,
with its credentials, as npm reads `.npmrc`: pnpm reads `.npmrc` and
`pnpm-workspace.yaml`, Yarn Classic reads `.yarnrc` and `.npmrc`, Yarn Berry
reads `.yarnrc.yml`, and Bun reads the project `.npmrc` and `bunfig.toml` and
the user `~/.npmrc` and `~/.bunfig.toml`. Yarn sends an unscoped token from
the user configuration, Berry `npmAuthToken` or Classic `_authToken`, to the
registry that the base configuration selects, and Berry sends a scope's token
to the registry that the base configuration sets for that scope. npm 9 and
later and pnpm send only tokens that the configuration scopes to a registry
address. Because each install starts from the
[allowed environment](./mokly-base-install-processes.md#environment), a
private registry whose token comes only from the environment, for example
`NODE_AUTH_TOKEN` or a user `.npmrc` that reads `${NPM_TOKEN}`, does not
authenticate in a base install, so that base uses the fallback tier with the
install-failed reason.

Yarn Classic needs rules that npm does not have, because its configuration
files can move folders that it creates: Mokly fixes its working folder, cache,
global, link, modules, and offline cache folders, its offline mirror, and its
lock file inside the private entry. A confined committed offline mirror stays
in use. The Classic self-update check stays off.

## Locked Install Policy

| Manager             | Locked install policy                                                                                                                                                                   |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| npm                 | `ci --ignore-scripts --no-audit --no-fund` by default; omit `--ignore-scripts` when enabled                                                                                             |
| pnpm 10 through 12  | `install --frozen-lockfile --ignore-scripts` by default; omit it when enabled; pnpm 10 and 11 add `--config.confirm-modules-purge=false`; disable pnpmfile hooks and manager switching  |
| Yarn Classic 1      | `install --frozen-lockfile --ignore-scripts --non-interactive` by default; omit it when enabled; fix its folders and mirror                                                             |
| Yarn Berry 4        | `install --immutable --mode=skip-build` by default; omit `--mode=skip-build` when enabled; disable telemetry and shared mirrors                                                         |
| Bun 1.2.0 and later | `install --frozen-lockfile --ignore-scripts --no-env-file --no-progress` by default; omit `--ignore-scripts` when enabled; keep the cache inside the private entry; use no global store |

All install caches, logs, stores, module directories, and installation state
stay inside the private entry. The retained entry keeps no temporary download
cache. When the copied base sources hold a tracked `node_modules` state that
the selected pnpm must recreate, the install recreates it inside the private
entry without a prompt. pnpm 12 does this on a plain install and gets no extra
setting. Decision: recreate without a prompt, so that local and CI runs get the
same tier. Rejected: a documented tier difference between local and CI runs.
Installed pnpm links continue to resolve inside their private
`node_modules` store. Yarn node modules use the
same selected-directory mapping as npm. Yarn path redirection is disabled.

Mokly passes Bun no linker option. The lockfile and `bunfig.toml` choose the
linker, as in the project's own install. A base `bunfig.toml` that sets `install.security.scanner` uses the
fallback tier with the `invalid dependency input` reason, because Bun runs
that scanner also while scripts are off.

Bun opens `bunfig.toml` and `.npmrc` of its root by name, so a file system that
ignores letter case also opens a file whose tracked name differs in case.
Before the first Bun command, each of these files in the private copy opens
with the bytes of its checked input, or does not open when no input has its
exact path. Any other file uses the fallback tier with the
`invalid dependency input` reason.

## Yarn Berry

Yarn Berry reads no project environment file: Mokly replaces Berry's
environment-file list with one optional path above the private entry, so an
`injectEnvironmentFiles` setting in a base `.yarnrc.yml` reads nothing and
sends nothing. Berry configurations with executable plugins, per-host network
overrides, or a `defaultProtocol` other than `npm:` use the fallback tier. A Yarn `exec:`
source that Mokly can read before the install uses the fallback tier: in a
manifest, a `patch:` source, or a `.yarnrc.yml` catalog or package extension,
because Berry runs its generator during resolution. A generator inside a
committed archive or a downloaded package can still run on Yarn Berry 4.0 to
4.13. Yarn 4.14 and later refuse generators while scripts are off, unless the
root manifest allows one with `dependenciesMeta.{name}.built`. Berry `catalog`, `catalogs`, and `packageExtensions`
ranges get the manifest path checks from their configuration folder.
