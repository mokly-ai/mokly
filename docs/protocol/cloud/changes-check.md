# Changes Check

The Changes check is the GitHub check run that Mokly Cloud posts for each
ready publication. This page gives its name, its link, its text and its
conclusion. Changes check: delivery
(`docs/protocol/cloud/changes-check-delivery.md`) gives how the server
delivers it and how it answers a Re-run.

## Result

Use the name `Mokly`, the publication head SHA and a stable external ID derived
from its publication ID (`mokly-publication:<publication id>`). Link to the
publication's reference at its head SHA in the Changes view:
`<app-origin>/<workspace-slug>/<project-slug>/pull-requests/<number>?commit=<SHA>&view=changes`
for a pull request, and
`<app-origin>/<workspace-slug>/<project-slug>/branches/<branch>?commit=<SHA>&view=changes`
otherwise, as [Viewer paths](./viewer-paths.md) gives them.
The link never names the publication.
The current slugs are read when the link is minted. Retired claims keep
previously posted check links resolving after either subject is renamed.
The check text is plain product language. Escape Markdown metacharacters and
URL-encode entry paths before constructing links from producer-authored titles.

| Publication outcome                                        | Check conclusion             |
| ---------------------------------------------------------- | ---------------------------- |
| Valid comparison, any number of changes                    | success                      |
| Valid publication without a comparison                     | neutral                      |
| Invalid ingest with an authorized parsed envelope identity | failure                      |
| Storage/network/database outage                            | no failure conclusion; retry |
| Unparseable upload without a trusted head identity         | no GitHub check              |
| Authorization, deadline or superseded attempt              | no failure check             |

A publication has a comparison when its envelope names a base, as
[upload validation](./publication-plan-validation.md#comparison-validation)
defines. A current-only upload has none. An upload whose index reports its
Changes as `unavailable`, because the base sources fail validation, also has
none and gets the neutral result.

Only an invalid bundle, an unsupported version and
a too-large upload produce a failure check. Internal outages, superseded
retries, authorization failures and expired attempts never produce a red check.

Differences are information, never a reason to fail CI. Summary text reports
changed, added and removed counts. Count the records of the stored catalogue
index under the [Changes count](./publication-index-changes.md#changes-count), each
exactly once. Kind `added` is added, kind `removed` is removed,
and every other counted record is changed, including a paired pure move.
The total is the number of counted records.
Separately count the counted current records with `previousPath` as moved;
this is a subset, not another addition to the total.
For `m > 0`, the exact initial summary string is
`"{c} changed, {a} added, {r} removed.\n{m} moved.\n\n[View Changes]({url})"`.
For `m == 0`, keep
`"{c} changed, {a} added, {r} removed.\n\n[View Changes]({url})"`.
Count its newline and UTF-8 bytes in the existing 60,000-byte budget before
appending entry links. Never drop that line to fit another link; an initial
summary over budget is a delivery error.
Screens, pages, documents, use cases, components and variants each count as
their own entry. Affected consumers and per-viewport render
states do not add changes.
The check reports the same counts as the viewer.

Include links for the first twenty counted records in the index's canonical
entry order. That order takes the current records kind by kind,
components, documents, pages, screens and then use cases, each kind in its
index order, and then the removed records in their index order.
A current record links with its current path, and a removed record with its
base path. Labels use the recorded title, capped at 160 Unicode
characters including an ellipsis
before Markdown escaping. The assembled summary is capped at 60,000 UTF-8
bytes (therefore fewer than GitHub's 65,535 characters). Stop appending link
lines at the first line that would exceed the budget, dropping it and all
trailing links; always retain the totals line and View Changes link.
These are presentation limits; accepted producer titles are unchanged.
Every link targets the reference at that publication's head SHA in the Changes view and names its
screen or entry as [Viewer paths](./viewer-paths.md) gives it, matching canonical sharing and the
address that the app reads and writes back. Include the total and a Changes link even when
there are more than twenty entries. Never infer membership from rendered views.
A check without a comparison says
`Catalogue published.` with a viewer link and no made-up comparison counts.

A failure check requires a parsed upload-v3 envelope whose repository and
config were authorized with an active upload credential.
An unparseable envelope or an error before it is read produces no check.
Unauthorized repository/config claims produce no check.

## Build Checks

Build checks (`docs/protocol/cloud/changes-check-builds.md`) defines the check of each cloud
build, its states, its outbox delivery and its Re-run.
