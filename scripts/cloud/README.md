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

The Rust API tests also run `smoke_preview_plan.py`, `smoke_api.py`,
`smoke_operators.py` and `smoke_viewer_reads.py`. Project inputs use repository-relative JSON config
paths. The desktop origin scripts check origin admission without a catalogue
format dependency.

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
- `smoke_operators.py` starts the API with an operator list. It checks that
  the session read gives `operator: true` to the listed account only, that
  only that account reads the operator overview, users and workspaces, that
  the overview counts the fresh schema exactly, that signing in records the
  account's last-active day, and that each operator read writes one log line
  with IDs and no email or search text.
- `dev-api.sh` and `dev-catalogue.sh` start local services with shared storage.
  `dev-api.sh` also names the preview account as the operator list, unless
  `MKC_OPERATOR_EMAILS` is already set.

### Related Docs

- [Publication smoke](../../docs/ops/publish-smoke.md)
- [Viewer read model](../../docs/protocol/cloud/viewer-read-model.md)
- [Capture recordings](../../infra/tests/fixtures/README.md#catalogue-capture-fixtures)
- [Infrastructure](../../infra/README.md)
