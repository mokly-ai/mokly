# Deployment Build Readiness

This is the cloud build sub-contract of
[Deployment smoke checks](./deployment-smoke-checks.md): what a release with
cloud builds needs, and what the smoke checks do not claim about builds.

## Cloud Build Readiness

Build-enabled stable releases require at least two ready API replicas and an
API HPA minimum of two or greater. Their complete GitHub and build groups must
be present, and only the API mounts `e2b-api-key`. Migration, maintenance,
catalogue and app mount no E2B key. The prune workload receives
`MKC_BUILD_RETENTION_SECONDS` even when builds are disabled.

The public health response and automated smoke remain provider-independent.
They do not claim E2B readiness. A configured project reports build
availability from configuration and repository access; a provider outage does
not change that predicate. First enablement and template/key rotations require
the credentialed proof in [Build template](../../ops/build-template.md): the
candidate assertion through `stream_process` with one added environment entry,
then a real build reaching a ready publication, completed check and sandbox
cleanup. Record that evidence separately from deployment-smoke JSON.

Unprovisioned stable releases and every PR preview omit all API build values
and the E2B mount. The API schedules nothing and runs no build worker. A member
read of an installation-linked project reports `buildsAvailable: false`; a
build request receives `builds-unavailable`. CI publication remains available.
Helm and renderer tests prove PR enablement fails before deployment.
