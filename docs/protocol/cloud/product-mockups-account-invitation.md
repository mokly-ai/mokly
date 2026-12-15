# Product Mockups: Invitation Acceptance

This inventory is part of [Product mockups: account](./product-mockups-account.md).
It lists the drawings of the signed-in invitation handoff.
Its paths match the current source and generated catalogue.

## Invitation Acceptance

`product/account/invitation-accept` shows the signed-in invitation handoff.
Canonical shows the acceptance request in progress. Empty asks
the reader to use the invited address. Error offers a retry after a temporary
acceptance failure. The sibling `expired` screen asks for a new invitation.
The sibling `open-error` screen shows a successful acceptance when the
workspace read fails. Its retry opens the workspace without sending
another acceptance request. The Loading variant keeps the "Invitation accepted"
heading and shows "Opening your workspace" while that read is pending.
The acceptance error uses the outcome heading, one retry button, and an error
announcement without another visible title. Success opens the workspace's
current slug route immediately.
