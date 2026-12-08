# Mokly Cloud Helm Chart

This chart deploys the API, isolated catalogue server and Expo app as release
`mokly-cloud` in `mkc-<environment>`. Use reviewed immutable images and derived
origins from the release renderer. Publication HTML is served only on the
independent catalogue domain.

`desktopClient` renders `MKC_DESKTOP_CLIENT` for the API and catalogue server.
The production and main-preview values enable it. PR preview values disable
it. The base value is `false`. This admits `mokly-app://desktop` beside the
public app origin for CORS, request Origin checks and catalogue framing.
The release renderer copies this exact environment value into reviewed
release values and smoke inputs. A missing or mismatched reviewed value
fails before rollout; no separate smoke environment map exists.

The chart implements both database modes: `cloudsql` for the stable
environments and `namespace` for PR previews. The complete preview contract is
[PR preview environments](../../../docs/protocol/cloud/pr-preview-environments.md);
the shared platform and lifecycle scripts are in `infra/scripts/`.

## Database Modes

| Setting / behavior | `cloudsql`                          | `namespace`                                                |
| ------------------ | ----------------------------------- | ---------------------------------------------------------- |
| Environments       | `production`, `main-preview`        | `preview-pr` plus `prNumber: N`                            |
| Database           | Stable Cloud SQL IAM / proxy        | `postgres:5432/mokly`, generated password                  |
| `MKC_DATABASE_URL` | IAM URL through localhost sidecar   | `postgres-credentials` key `url`                           |
| Migration          | Ordered pre-install/pre-upgrade Job | API `wait-for-postgres`, then `migrate` init               |
| Catalogue start    | After migration Job                 | `wait-for-api` init, exact revision and current migrations |
| Signing key        | Managed CSI                         | Namespace Secret `catalogue-signing-key`, same-named key   |
| Preview sign-in    | Not rendered                        | API-only optional Secret `preview-sign-in`, same-named key |
| Service accounts   | Google-account annotations          | Direct Kubernetes identities; no annotations               |
| Ingress            | GCE, global IP, Cloud Armor         | `ingressClassName: mkc-preview`, shared regional IP        |
| Replicas           | Stable autoscaling/PDB values       | One each, no HPA or PDB                                    |

`database.mode` defaults to `cloudsql`; each stable overlay states it explicitly.
`environments/preview-pr.yaml` selects `namespace`. Template validation rejects
PR/cloudsql and stable/namespace, malformed PR numbers, wrong namespaces,
missing digests, origin mismatches and PR GitHub App enablement.
Stable API renders set `MKC_SITE_ORIGIN=https://<domain>` for hosted email logo
URLs, including main-preview where `MKC_APP_ORIGIN` uses a preview host. PR API
renders use the log mailer and have no site-origin setting.

`billing` accepts exactly `enabled: <boolean>`. Stable releases with billing
enabled mount the Stripe credentials and set `MKC_BILLING=stripe`; the API
resolves both catalogue prices by lookup key. PR releases keep billing disabled.

`sessionTitles` accepts `enabled`, a boolean. The default and every
overlay set it to false. When it is true, a stable release mounts the
`title-key` CSI entry into the API only, and the entrypoint exports it as
`MKC_TITLE_KEY`. PR releases never mount it, also when the flag is true. Add a
secret version before you set the flag, because the CSI mount fails while the
secret has no version. See
[Session title key](../../../docs/ops/secrets.md#session-title-key).

`builds` defaults to `enabled: false`. Stable app-config JSON can enable it
with `template` and `deploymentId`, plus optional `perProcess` (1–16, default 4) and `deniedDestinations` (up to 32 IPs or CIDRs). An empty list renders no
deny variable. Enabled builds require GitHub and `scaling.minReplicas >= 2`.
Partial groups, settings beside a disabled group and PR enablement fail render.
Only API receives build settings and the `e2b-api-key` CSI entry. Prune gets
`maintenance.buildRetentionSeconds` (0–31536000, default 2592000) in every
environment without a secret mount. See
[Build template](../../../docs/ops/build-template.md) before enabling builds.

Namespace mode renders StatefulSet/Service `postgres` with the pinned
`postgres.image` digest, `postgres.storageSize: 2Gi`,
`postgres.storageClassName: standard-rwo`, and PVC `data-postgres-0`. The
[database contract](../../../docs/protocol/cloud/pr-preview-environments.md#chart-values-and-runtime)
specifies its user and lifetime. The PVC/Secrets persist across pushes and
disappear on namespace deletion. Helm does not generate credentials: the
trusted deploy script creates them once before installation. Never replace a
password beside an existing database. No PR proxy, CSI class, GCE
BackendConfig or migration hook renders. The scheduled maintenance CronJobs
use only the URL Secret.

Postgres runs under the chart's restricted security context as the image's
user and group 999 with `fsGroup: 999`; `PGDATA` is a child of the PVC mount,
and the socket and temporary directories are writable `emptyDir`s, so the
entrypoint needs neither root nor a recursive chown.

## Live Channel Routing

In stable environments, the GCE Ingress sends `/v1/live/*` on the API host to
the `api-live` Service. This Service targets the API pods on their `http`
port. Its BackendConfig sets a 3,600-second timeout. The `api` Service uses
a 30-second timeout for REST requests.

In PR previews, the `mokly-cloud-live` Ingress sends `/v1/live/` requests on
the API host to the `api` Service. It uses the `mkc-preview` ingress class and
sets the read and send timeouts to 3,600 seconds.

## Model Gateway Routing

In stable environments, the GCE Ingress sends `/gateway/*` on the API host to
the `api-gateway` Service. This Service targets the API pods on their `http`
port. Its BackendConfig sets a 3,600-second timeout, so that a long model
answer can stream to its end.

In PR previews, the `mokly-cloud-gateway` Ingress sends `/gateway/` requests
on the API host to the `api-gateway` Service. It uses the `mkc-preview`
ingress class and sets the read and send timeouts to 3,600 seconds. It sets
the body limit to `100m` and turns off request and response buffering.

The chart renders these routes with the API's other routes. The API serves
the gateway only while it has `MKC_SECRET_KEYS`, as
[Agent login encryption keys](../../../docs/ops/secrets.md#agent-login-encryption-keys)
says.

`moklyCredits.enabled` defaults to `false`. When it is true, the chart mounts
`anthropic-api-key`, the Mokly key that pays for Mokly credits, into the API
alone through CSI. Both stable overlays keep it false until an operator
provisions the key. PR previews have no Mokly key. The render fails with
"Mokly credits are not enabled in PR environments" when a PR release sets the
value, and with "Mokly credits require agentLogins.enabled" when a release
sets it without `agentLogins.enabled`. See
[Mokly keys](../../../docs/ops/mokly-keys.md).

## Preview Values And Origins

`render-values.py preview-pr-N` supplies `environment: preview-pr`, integer
`prNumber`, `database.mode: namespace`, `domain`, `catalogueBaseDomain`,
`region`, `revision`, all three workload images,
`preview.blobsBucket: mokly-508518-preview-blobs` from
`MKC_PREVIEW_BLOBS_BUCKET`, and `ingressAddress` from
`MKC_PREVIEW_INGRESS_IP`. The stable ingress map never selects a PR address.

Both Rust services use `MKC_FILE_STORE=gcs`, that bucket and
`MKC_GCS_PREFIX=pr-N`. They share `MKC_APP_ORIGIN=https://pr-N.preview.D`
and `MKC_CATALOGUE_ORIGIN=https://pr-N.preview.C`. The API log mailer requires
`MKC_ENV=preview`. The prefix and namespace database have one lifetime: preview
cleanup removes both, while the shared bucket has no live-object age rule. The
API's projected read-only secret volume combines the catalogue signing key with
the API-only optional `preview-sign-in`, which holds the preview password's
verifier. The entrypoint exports it as `MKC_PREVIEW_SIGN_IN_VERIFIER` when
it starts with `$scrypt$`. The chart sets
`MKC_PREVIEW_SIGN_IN_EMAIL=preview@mokly.ai` and `MKC_PREVIEW_SIGN_IN_PLAN=team`.
The chart applies `preview.signInRolloutMarker` to the API pod template so the
Helm upgrade replaces the pod when data in Secret `preview-sign-in` changes.
The default `none` omits the annotation.
Stable renders include none of these settings. The plan is fixed by namespace
mode, not a configurable chart value. It makes new workspaces created by
the configured account start on Team. Projects default to private and private
uploads are allowed. It creates no subscription, leaves seat counting unchanged
and leaves the unconfigured Billing pane at “Billing opens soon”. Existing
workspaces keep their plan. Runtime validation accepts `free` (the absent
default) or `team` only with the sign-in email and capability; see
[Preview sign-in](../../../docs/protocol/cloud/preview-sign-in.md).
The app image is baked with the exact public app and API origins; runtime
settings assert them and cannot retarget it.

Ingress hosts are `app-origin-pr-N.preview.D`, `pr-N.preview.api.D` and
`*.pr-N.preview.C`, routed only to their respective Services. The sole per-PR
TLS entry uses `Secret/catalogue-tls`; the chart's `Certificate/catalogue-tls`
uses `ClusterIssuer/mkc-preview-letsencrypt` for that catalogue wildcard.
App/API use the shared controller default Origin CA certificate. The chart
never installs ingress-nginx, cert-manager or the ClusterIssuer. Their exact
values/pins belong to [Preview platform](../../../docs/protocol/cloud/preview-platform.md).

`api.trustedProxyHops: 2` and `api.trustedProxyCidrs: [10.24.0.0/14]`
implement the nginx path. The helper appends `cloudflare.trustedProxyCidrs`,
the shared list in `values.yaml`, to either environment's proxy ranges. Stable values
remain three hops with GFE/Cloudflare/reserved-IP trust. Default-deny policies
admit controller traffic, narrowly scoped database/init traffic, DNS,
workload-identity metadata and HTTPS as defined in the parent contract.
Namespace Services expose their workload ports; the API requires
`api.port: 8080` and `api.healthPath: /v1/health` for the catalogue startup gate.

Only PR releases render the suspended CronJob `preview-seed`, the template of
the [preview seed Job](../../../docs/protocol/cloud/preview-seed-job.md). It never
runs on its schedule. For each workflow run attempt, the trusted release script
`preview-seed-job.py` creates one Job from it and adds `--run <run>` to the
arguments. The template pod has one `api` container with the API image,
`args: [preview-seed]`, the API's environment and a read-only catalogue signing
key. The pod uses the `api` service account. Its `maintenance` label gives it
the network access of the maintenance pods.

## Publication Runtime Tuning

| Chart value               | Workload  | Default     | Accepted values            |
| ------------------------- | --------- | ----------- | -------------------------- |
| `api.ingestWorkers`       | API       | `8`         | Integer 1–32               |
| `api.uploadMemoryBytes`   | API       | `536870912` | Integer 1–9007199254740991 |
| `api.uploadBlobGzip`      | API       | `true`      | Boolean                    |
| `catalogue.hotCacheBytes` | Catalogue | `134217728` | Integer 0–9007199254740991 |

The chart renders these values as exact quoted decimal environment variables
in every environment. `catalogue.hotCacheBytes: 0` disables the hot cache.
Invalid types and ranges fail schema validation before a workload is rendered.

The API Deployment has a 1.5 GiB (`1536Mi`) memory limit and a 512 MiB memory
request. The process-wide upload budget is 512 MiB. The API and preview-seed
containers set `MALLOC_ARENA_MAX` to `"2"` to limit glibc allocator arenas.
API jobs and the migration init container use `api.jobResources`, with a 1 GiB
memory limit.
Raw Blob buffers remain charged through storage writes. Gzip Blob requests
charge both encoded and decoded sizes until the encoded body is decoded, then
keep the decoded reservation through storage. The remaining headroom is a
sizing estimate from measured workloads, not a bound, for compressed requests,
index parsing, provider responses, database clients and runtime overhead.
The catalogue's 1 GiB limit pairs with the 128
MiB cache budget, leaving 896 MiB for streams, compression and runtime
overhead. See [Environment](../../../docs/ops/environment.md#runtime-settings)
for the complete sizing contract.

Autopilot bills the CPU and memory that each pod requests, not what it uses.
Set requests from measured usage, and keep the memory limits as burst room.
The pods set no CPU limit, so they can use more CPU than they request.
The HPA scales at 70% of the CPU request, so a lower request scales earlier.
The table gives the requests that six weeks of Cloud Monitoring data
support, from 21 October to 2 December 2026.

| Container                     | CPU / memory request | Highest measured CPU / memory |
| ----------------------------- | -------------------- | ----------------------------- |
| `api`                         | 100m / 512Mi         | 125m / 99 MiB                 |
| `catalogue`                   | 50m / 256Mi          | 5m / 69 MiB                   |
| `app` and `wait-for-api`      | 50m / 128Mi          | 7m / 81 MiB                   |
| `cloud-sql-proxy`             | 25m / 64Mi           | 87m / 31 MiB                  |
| `api.jobResources` containers | 50m / 128Mi          | 2m / 5 MiB                    |
| PR `postgres` and its users   | 100m / 256Mi         | 62m / 104 MiB                 |

The API keeps a 512 MiB request, because one upload can buffer 512 MiB.
The catalogue request covers its 128 MiB hot cache. CPU values are
5-minute averages. Before you change a request, query the
`kubernetes.io/container/cpu/core_usage_time` and
`kubernetes.io/container/memory/used_bytes` metrics for the namespace.

The shared defaults live in `values.yaml`. Put an intentional environment
override in the matching checked-in `environments/*.yaml` file.
`render-values.py` does not accept these operational settings: it derives
release identity, images, origins and storage assertions, while chart values
remain the reviewable source for tuning.

## Operation And Checks

Deploy through the trusted scripts after the operator establishes the shared
platform and supplies its credentials:

```sh
bash infra/scripts/preview-deploy.sh preview-pr-123
bash infra/scripts/preview-destroy.sh preview-pr-123
```

Set the required inputs in [Script interfaces](../../../docs/protocol/cloud/preview-scripts.md)
first. Stable rollout continues through `rollout.sh ENVIRONMENT`. Direct Helm
calls do not substitute for readiness, credential creation, DNS/IAM and smoke.

Stable API and catalogue Deployments count a new pod as available after
35 seconds of continuous readiness. This gives the previous outgoing pod
time to finish its 30-second termination grace period before the next rollout
step. Evictions and autoscaler changes can add outgoing pods during this
wait.

For a stable release, `RESET_RELEASE=true` deletes the current `mokly` database
contents through the dedicated reset identity, reapplies migrations and
catalogue grants, then starts and smokes fresh workloads. The Cloud SQL instance,
blob bucket, secrets and other infrastructure remain. False or unset preserves
the database and performs a normal rollout.

## Development

```sh
cargo xtask check --suite cloud-helm
cargo xtask check --suite cloud-infrastructure
python3 infra/helm/tests/check.py --update
```

The Helm check validates goldens, rejected inputs, runtime-setting documentation
parity and the union of network permissions, using the locked YAML parser
installed by `npm ci`. Use `--update` only for an intentional
template change, review every generated diff, then rerun the checks.

### Key Code

- `values.yaml` and `values.schema.json` — the shared defaults, the one Cloudflare CIDR list `cloudflare.trustedProxyCidrs`, and the schema that rejects invalid runtime settings before a workload renders.
- `environments/production.yaml`, `environments/main-preview.yaml` and `environments/preview-pr.yaml` — the per-environment overlays; the PR overlay selects `database.mode: namespace`.
- `templates/_helpers.tpl` — `mkc.environment`, `mkc.host`, `mkc.publicAppOrigin`, `mkc.catalogueDomain` and `mkc.validate`, the mode, PR number, digest and origin checks that fail a render.
- `templates/_validation.tpl` — `mkc.validateRuntimeEnv`, which rejects runtime assertions that differ from the release origins and storage.
- `templates/_runtime.tpl` — the workload environment, security context and secret volumes, including `mkc.trustedProxyCidrs`, which appends the Cloudflare list to the mode-specific proxy ranges.
- `templates/_builds.tpl` — `mkc.validateBuilds`, which fails a render that enables builds in a PR preview, without GitHub, with fewer than two API replicas or with a malformed denied destination, and `mkc.buildEnv`, the API's cloud build settings.
- `templates/_init.tpl` and `files/wait-for-api.mjs` — the namespace-mode init containers: `wait-for-postgres` and `migrate` for the API, and the catalogue's `wait-for-api` gate that polls the API health for the intended revision.
- `templates/postgres.yaml` — the namespace Postgres Service and StatefulSet, whose PVC `data-postgres-0` is retained on deletion and scale-down.
- `templates/workloads.yaml` — the three Deployments; the namespace-mode API uses `Recreate`.
- `templates/migration.yaml`, `templates/database-reset.yaml` and `templates/bootstrap.yaml` — the stable migration Job, the reset hook, and the service accounts and CSI classes.
- `templates/ingress.yaml` and `templates/certificate.yaml` — the GCE paths, the PR Ingresses for regular, live and model gateway requests, and `Certificate/catalogue-tls`.
- `templates/network-policy.yaml`, `templates/network-preview.yaml` and `templates/_network.tpl` — the default-deny policies and their preview egress rules.
- `templates/services.yaml` — the Services and BackendConfigs, including `api-live` in stable environments and `api-gateway` in both database modes.
- `templates/scaling.yaml` and `templates/maintenance.yaml` — the stable autoscalers and disruption budgets, and the maintenance CronJobs.
- `templates/preview-seed.yaml` — the suspended PR-only CronJob `preview-seed`, which uses the API's image, environment and catalogue signing key. `infra/scripts/preview-seed-job.py` creates each seed Job from it.
- `../tests/check.py` — the Helm lint, golden renders and rejected-input cases.
- `../tests/api_secrets_contract.py` — the API-only CSI entries `secret-keys` and `anthropic-api-key`, which `agentLogins.enabled` and `moklyCredits.enabled` turn on in stable releases, and the two refused `moklyCredits.enabled` renders: in a PR release and without `agentLogins.enabled`.
- `../tests/build_contract.py` — the build settings, the API-only `e2b-api-key` entry and the rejected build configurations.
- `../tests/title_key_contract.py` — the check of the optional `title-key` mount: the stable API only, only with the flag, and never in a PR preview.

### Related Docs

- [PR preview environments](../../../docs/protocol/cloud/pr-preview-environments.md)
- [Preview platform](../../../docs/protocol/cloud/preview-platform.md)
- [Preview script interfaces](../../../docs/protocol/cloud/preview-scripts.md)
- [Preview seed Job](../../../docs/protocol/cloud/preview-seed-job.md)
- [Infrastructure promotion](../../../docs/protocol/cloud/infrastructure-promotion.md)
- [Deployment smoke checks](../../../docs/protocol/cloud/deployment-smoke-checks.md)
- [Cloud build runner](../../../docs/protocol/cloud/cloud-build-runner.md)
- [Desktop application](../../../docs/protocol/cloud/desktop-app.md)
- [Build template](../../../docs/ops/build-template.md)
- [Environments](../../../docs/ops/environment.md)
- [Architecture](../../../docs/architecture/cloud.md)
