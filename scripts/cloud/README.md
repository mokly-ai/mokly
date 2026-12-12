# Development And Publication Scripts

These scripts run local services and test the API with real processes,
Postgres and local file storage. The publication smoke chooses between the built workspace
CLI and the newest npm release as [Live smoke](../../docs/protocol/cloud/mokly-fixture-regeneration.md#live-smoke) says.
[Artifact compatibility](../../docs/protocol/cloud/mokly-artifact-compatibility.md#version-boundary)
gives the envelope, ownership marker and index versions that the publication
boundary accepts.

Run the publication integration and its Python tests from the repository root:

```sh
npm run build
MKC_TEST_DATABASE_URL=postgres://postgres:postgres@127.0.0.1:5432/mkc_test \
  cargo test -p mkc-catalogue-server --test publish_tests
python3 -m unittest discover -s scripts/cloud/_tests_ -p '*_tests.py' -v
```

The Rust API tests also run `smoke_preview_plan.py`, `smoke_api.py` and
`smoke_viewer_reads.py`. Project inputs use repository-relative JSON config
paths. The desktop origin scripts check origin admission without a catalogue
format dependency.

The `Api` helper of `smoke_support.py` waits up to the
[start allowance](../../docs/protocol/ci-test-timing.md#assertion-rule) in
`MKC_TEST_START_ALLOWANCE_SECONDS` for each server start, and up to 15 seconds
for each later log event. The Rust test of each smoke sets that variable from
`mkc-test-support`, so a smoke runs through its Rust test.

### Key Code

- `smoke_catalogue_origins.py` checks framing, CORS and both rollout admission
  mismatch errors against the real catalogue server with the desktop flag on and off.
  The `desktop_origin_tests` integration test runs this script with Postgres and `psql`.
- `smoke_connect_routes.py` runs the connect checks of the deployment smoke
  against the real API, so `smoke_api.py` fails when the API refuses a smoke request.
- `smoke_publications.py` runs the publication scenarios against real services.
- `publication_exchange.py` builds three-file Plans and runs Blob and Complete.
  It also converts test uploads to current-only indexes and envelopes.
- `publication_artifact_versions.py` reads the envelope, ownership marker and
  index versions that the receiver accepts from the Plan fixture `plan.tar.gz`
  of the [fixture guide](../../crates/mkc-mokly-contract/fixtures/README.md).
  Capture and smoke code reads each accepted version from this module. It
  builds from the module each refused version that a version raise changes,
  such as the next version or the accepted version as a string, as the marker
  and index rejection cases do. A fixed refused version that stays refused
  after every raise needs no change.
- `publication_smoke_support.py` reads the committed fixture's producer version
  from `checksums.json`. Fixture consumers use that metadata, not a release pin.
- `publication_smoke_fixture.py` strictly validates two source-only revisions
  of the [frozen fixture](./fixtures/publication-smoke-v0.19/README.md).
- `publication_smoke_consumer.py` installs npm `latest` in an isolated prefix
  with dependencies published at least an hour before the run, or before that
  release when it is newer. It rejects linked or escaped package paths and
  records the installed version. The capture recorder uses that installation.
- `publication_smoke_cli.py` selects the workspace executable while the cloud
  build runner's CLI floor is 0.25.0. After the floor advances, it uses the
  isolated installation when npm `latest` meets the floor. It publishes with
  the selected executable,
  compares every served file with a strict build of the same checkout and
  base, except the frame probe path, which serves the catalogue's own probe, checks replay, and compares the real dirty refusal with its recording.
- `build_upload_fixture.py` adapts the released contract export for build
  integration tests. The required index stays in every current-only Plan.
- `smoke_viewer_reads.py` checks the viewer API, retained observations and Share.
  `viewer_index_smoke.py` adds moved paths, four view axes, original case
  evidence and the index path limit.
- `dev-api.sh` and `dev-catalogue.sh` start local services with shared storage.
  The development API creates `.context/secret-keys` once with mode 0600
  and reuses it when `MKC_SECRET_KEYS` is unset.

### Related Docs

- [Publication smoke](../../docs/ops/publish-smoke.md)
- [Viewer read model](../../docs/protocol/cloud/viewer-read-model.md)
- [Capture recordings](../../infra/tests/fixtures/README.md#catalogue-capture-fixtures)
- [Infrastructure](../../infra/README.md)
