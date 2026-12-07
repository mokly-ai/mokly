# Preview Costs And Certificate Limits

This page belongs to the [pull request environments](./preview.md) runbook.
`C` is `MKC_CATALOGUE_BASE_DOMAIN` (`moklyusercontent.com`), as that runbook
defines.

| Cost                                                        | Shared or per PR                   | Ends when                                         |
| ----------------------------------------------------------- | ---------------------------------- | ------------------------------------------------- |
| Ingress controller, cert-manager, regional load balancer/IP | Shared                             | Platform is deliberately retired                  |
| API, catalogue, app and Postgres Autopilot requests         | Per PR                             | Namespace deletion finishes                       |
| Postgres persistent disk, 2 GiB                             | Per PR                             | PVC/disk deletion finishes                        |
| GCS bytes, requests and network transfer                    | Shared bucket, measured per prefix | Live deletion plus seven-day soft-delete window   |
| Artifact Registry storage                                   | Three images per PR revision       | Seven-day `preview-` cleanup; release tags remain |
| App/API advanced edge certificate pack                      | Shared existing pack               | Pack retired; no per-PR Cloudflare pack           |

These are cost drivers, not a quoted monthly price. Labelled PRs keep running
until closed or unlabelled; there is no stale-label reaper. Old registry images
may need rebuilding before a stopped preview can start again.

Let's Encrypt permits five certificates for an identical identifier set in a
rolling seven-day window (one replacement capacity refills about every 34
hours), and 50 new certificates per registered domain per seven days across
accounts. Other certificates under `C` share that domain allowance. Namespace
deletion discards the per-PR certificate; repeated relabelling can exhaust the
limit. Redeploy preserves it and cert-manager renews it. Honour the ACME
`Retry-After` on failure; do not recreate the namespace or ACME account to try
to bypass it. See [Let's Encrypt rate limits](https://letsencrypt.org/docs/rate-limits/).
