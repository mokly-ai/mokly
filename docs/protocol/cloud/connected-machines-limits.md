# Connected Machines: Retention And Limits

This is a sub-page of [Connected machines](./connected-machines.md). It owns
the retention of the connect records and the cap on the link sockets of each
API process.

## Retention

`mkc-api prune` deletes connect records after the retention window of magic
links, `MKC_AUTH_LINK_RETENTION_SECONDS`. A record becomes eligible for
deletion at these times:

- A code: the window after its expiry, also when the code was used.
- A link record: the window after its replacement or after the end of its
  sandbox record, whichever comes first.
- The heartbeat record of a replica: the window after its last heartbeat. The
  record stays while a link record names the replica.

The command deletes eligible records in bounded batches within a time budget,
as [Authentication retention](./persistence-transactions.md#authentication-retention)
says.

## Limits

Each API process has a cap on its link sockets, as a deployment setting. The
default cap is 14. Each link socket uses one slot of the cap. Its slot starts
when its upgrade passes the cap check, before the 101. The slot ends when the
replica has finished with the closed socket, which includes the release of
its claim. A replica at its cap refuses an upgrade with 503 `unavailable`, and
`mokly connect` retries after its delay. Decision: the slot starts at the cap
check, before the 101, not when the socket opens, so that two upgrades for the
last slot cannot both get the 101.

The default of the cap comes from a measurement of one busy link, which costs
the API process about 36 MiB, with one runner message of the largest size in
each direction, a full 16 MiB connection window and its 1 MiB stream windows.
The memory request of the API container covers the busy links at the default
cap and the peaks of uploads and index reads. Decision: the request equals the
limit, because the cluster reserves only the request. A lower cap and a memory
refusal were rejected, because they hold fewer sandboxes or add a failure.

Decision: a cap for each process and the exchange rate window. No cap for
each user account applies to branch sandboxes, because a workspace has at
most two unpaused branch sandboxes, which bounds its links. A cap for each workspace that grows
with its seats was rejected, because free seats are unlimited. One budget for
every long-lived connection of the API was rejected, because it reaches into
the live channel.

Related: [Connected machines](./connected-machines.md) and the
[cloud architecture](../../architecture/cloud.md).
