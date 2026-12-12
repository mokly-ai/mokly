# GitHub App Webhooks

This is the webhook delivery sub-contract of [GitHub App](./github-app.md).
The App subscribes to the events that its
[registration](./github-app.md#registration-and-permissions) names.

## Delivery Acceptance And Recovery

`POST /v1/github/webhooks` is session-independent. Require one delivery UUID,
one `X-GitHub-Event` and one `X-Hub-Signature-256: sha256=<64 hex digits>`.
Read at most 2 MiB and validate HMAC-SHA256 over the original bytes with a
constant-time verifier before decoding or writing anything. Invalid signatures
return `webhook-signature-invalid`; malformed headers return `validation-failed`.
Use the configured secret; never trust source-IP or payload identity as a signature.

Commit the original body, delivery ID, event name and receive time before 202.
Deliveries are durable: duplicate IDs with identical bytes/event return 202
without duplicate effects; mismatched reuse returns `validation-failed`.
Unknown events and actions are stored and acknowledged, then marked ignored.
Malformed known events are retained and marked failed, not acknowledged as handled.
No webhook body, credential or provider response is written to diagnostics.

A worker in the API process applies committed deliveries. One worker at a time
applies a delivery; a delivery that a stopped worker left in progress becomes
available again within five minutes, and the stopped worker can no longer
complete it. A delivery's domain effects and its completion commit together.
Repository name/visibility refresh commits before provider reads and can
persist across handler retries. Handlers reconcile current provider state
outside the transaction, preventing delayed deliveries from resurrecting
uninstalled installations or replacing current branch/PR state with stale payloads.
An event for an unknown installation or repository retries until its selection
event is processed, within the normal attempt limit. A known inactive repository
is ignored. Metadata may reconcile before local linking; publication operations
must independently require the project workspace's active, connected installation.

Retry transient/provider/internal failures up to eight attempts with delays
`5, 10, 20, 40, 80, 160, 320` seconds, honoring longer provider retry delays.
Final failures stay inspectable by delivery ID with attempts and a typed
failure category. An unrepresentably long provider delay never schedules an
earlier retry. Signed redelivery of an exhausted delivery requeues it;
successful and ignored deliveries stay idempotent. Operators inspect only
restricted database records and use GitHub's redelivery UI for recovery.

## Event Handlers

| Event                     | Durable effect                                                                                                                    |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| installation              | Reconcile current installation, suspension/deletion and repository access; invalidate token                                       |
| installation_repositories | Reconcile the complete current installed repository set                                                                           |
| repository                | Reconcile the complete current installation snapshot on edited, renamed, transferred, privatized, publicized, deleted or archived |
| repository (created)      | Reconcile the current snapshot, including new repositories selected by an all-repositories installation                           |
| repository (unarchived)   | Reconcile the current snapshot after restoring an archived repository                                                             |
| pull_request              | Reconcile PR number, state, title, base/head branch, SHA and repository IDs; schedule eligible automatic builds                   |
| push                      | Reconcile the named branch tip, including deletion; schedule eligible default-branch builds; ignore tag refs                      |
| check_suite               | Mark existing Mokly checks on the suite head for rerun on requested/rerequested                                                   |
| check_run                 | Mark the exact known Mokly check for rerun on rerequested                                                                         |

`Checks` lists a head's `Mokly` runs for the
[check delivery loop](./changes-check.md#provider-delivery), using the App ID,
check name and `filter=all` to recover uncertain creates.
[Cloud builds](./cloud-builds.md#triggers) schedule in the `push` and
`pull_request` durable-effect transaction after reconciliation. The scheduler
reads the reference stored by that transaction, never payload head data. A
stored `push` or `pull_request` can change the read of an
[agent branch](./agent-sessions.md#open-pull-request): whether the branch is
on GitHub, and its pull request.
`repository` `edited` reconciles the current installation snapshot, including
a changed default branch. PR reads retain nullable head and base repository
IDs; a deleted head repository stays null and fails the fork rule.

Repository-bearing deliveries carry the stable repository ID, `full_name` and
`private`. Before a branch, PR or check lookup, refresh changed name/visibility
fields in a transaction scoped to that installation and repository ID, without
an extra provider request. Preserve selection, local binding and project history.
A renamed push therefore uses its new owner/name immediately. Tag pushes and
ignored actions of repository-bearing event families also refresh metadata.
Repository lifecycle events fetch the current installation snapshot so delayed
creation/rename/transfer/visibility/deletion/archive/restore events reconcile
current selection rather than restoring an old payload. Archived repositories
keep access when GitHub still includes them in that selection.

Only events naming this App's installation and repository can affect that
repository. Check events must name this App ID; unknown check IDs are ignored.
A check record identifies its project, repository, head SHA, provider check ID
and external ID, and carries its rerun request. Webhook handlers only mark
rerun requests and never fabricate a check; [Changes check](./changes-check.md)
creates or recovers check records, consumes rerun requests and publishes
summaries. The API check loop runs publication and build delivery and
rerequest batches every five seconds, each bounded to 100 rows, only with
GitHub configuration. Provider requests run outside store transactions. Pull
request and branch query records support publication association. Check create
uses a caller-supplied stable external ID for recovery/reconciliation; GitHub
does not promise exactly-once creation after an ambiguous network failure.

Viewer reads keep PR author logins from `user.login`; an author login may be
null until reconciled. See [Viewer read model](./viewer-read-model.md).
