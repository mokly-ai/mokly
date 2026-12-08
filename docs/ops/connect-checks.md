# Connect Checks

The deploy checks of `mokly connect` reach the API at two layers. The
[deployment smoke checks](../protocol/cloud/deployment-smoke-checks.md#exact-checks)
send two public connect requests after every rollout: PR previews,
main-preview and production. The
[connect probe](../protocol/cloud/deployment-smoke-checks.md#connect-probe)
then checks the internal connect route of each API pod after the main-preview
smoke, before production planning starts. The protocol page holds the
requirements. This page holds the operator steps.

## Cluster Access

The `kubectl` commands below need the credentials of the cluster and the
namespace of the environment:

```sh
gcloud container clusters get-credentials mkc-autopilot \
  --region={region} --project=mokly-508518 --dns-endpoint
ns=mkc-main-preview
```

Replace `{region}` with the region of the cluster, `us-central1` by default.
Set `ns` to `mkc-production` or `mkc-preview-pr-N` for another environment.

## Read A Smoke Failure

The smoke job log prints one `PASS` or `FAIL` line for each check, such as
`FAIL connect-exchange` or `FAIL connect-link-upgrade`. The line
`Smoke attempt N failed:` on stderr gives the diagnostic. It names the
received status and reason and the expected answer. The report
`deployment-smoke.json` holds the same diagnostic. Its artifact is
`smoke-main-preview`, `smoke-production` or `preview-evidence-pr-N`.

Find the likely cause and the action for each answer:

- **404, or 502 or 503 with an HTML body:** the request did not reach the API
  connect route. In a stable environment, check the `/v1/connect/*` path of the
  GCE Ingress, the Service `api-connect` and its BackendConfig. In a PR
  preview, check the Ingress `mokly-cloud-connect`. Run
  `kubectl --namespace "$ns" describe ingress` and read its events.
- **404 in a PR preview whose branch predates `mokly connect`:** the API image
  of the pull request has no connect routes. The preview runs the smoke of
  `main`, so it fails until the branch merges `main`. Merge `main` into the
  pull request and rerun the Preview workflow.
- **400 `validation-failed` on the upgrade:** the API did not get an HTTP/1.1
  WebSocket upgrade with a bearer token. A proxy on the path changed the
  request, or the upgrade checks of the API no longer accept the smoke request.
  Check the Cloudflare settings and rules of the API host. Then check the
  `/v1/connect/*` path of the GCE Ingress and the BackendConfig `api-connect` in
  a stable environment, or the ingress-nginx Ingress `mokly-cloud-connect` in a
  PR preview. When the API changed its checks, update the upgrade of the smoke
  check in the same change.
- **400 `validation-failed` on the exchange:** the exchange grammar of the API
  no longer accepts the smoke body. Update the body of the smoke check in the
  same change as the grammar.
- **429 on the exchange:** the exchange rate window of the runner's address is
  full. Wait one minute, then rerun the failed jobs.
- **503 `unavailable` for the whole budget:** every API replica is at its link
  cap or is stopping. Check the API pods with
  `kubectl --namespace "$ns" get pods`, and rerun when the rollout has settled.

A smoke failure rolls back to the previous Helm revision when one exists, as
[Deployment](./deploy.md#images-migration-and-rollout) describes.

## Run The Probe By Hand

The Deploy run probes main-preview only. An operator can probe main-preview or
production by hand. Authenticate gcloud as an identity that may run
`kubectl exec` in the workloads of the cluster `mkc-autopilot`. The deploy
identity may. Then run the probe from the repository root:

```sh
MKC_REGION={region} python3 infra/scripts/connect-probe.py main-preview
MKC_REGION={region} python3 infra/scripts/connect-probe.py production
```

The probe selects the cluster and the namespace `mkc-{environment}` itself, in
a private temporary kubeconfig. It changes no kube context of the operator.

The probe prints one line for each request of its last attempt, for example:

```text
PASS catalogue to api-6f9d-x2: HTTP/1.1 421 Misdirected Request
PASS app to api-6f9d-x2: no answer
```

Each failed attempt prints `Connect probe attempt N failed:` on stderr. The
probe exits 0 when an attempt passes and 1 after the third failed attempt. It
exits 1 before any attempt, with `Connect probe failed:` and the cause on
stderr, when its input is invalid or `gcloud` cannot select the cluster.

## Read A Probe Failure

- **The catalogue pod gets no 421:** the API does not serve the internal route
  on its pod address, or a policy blocks the catalogue server. Check that
  `MKC_CONNECT_INTERNAL_ADDRESS` of the API pods holds the pod IP with the
  `containerPort` of the port named `connect`. Then check the NetworkPolicies
  `api-connect-ingress` and `api-connect-egress`.
- **The app pod gets an answer:** a NetworkPolicy admits too much. Read the
  NetworkPolicies of the namespace with
  `kubectl --namespace "$ns" get networkpolicy -o yaml`.
- **kubectl refuses the exec:** the identity may not run `kubectl exec`.
  Report it. Do not grant a role without review.
- **No ready pod:** a workload has no running and ready pod. Check the rollout
  with `kubectl --namespace "$ns" get pods`.

## After A Fix

Push the fix to `main`. When the cause was transient, rerun the failed jobs of
the Deploy run instead. A failed probe keeps the new main-preview release, so
main-preview keeps serving. Production waits until a probe passes.
