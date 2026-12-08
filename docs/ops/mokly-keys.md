# Mokly Keys

A Mokly key is Mokly's own Anthropic API key. It pays for each turn on Mokly
credits: each Free trial credit and each Team pool. Only the API reads it. The
model gateway adds it to each model request of a turn on Mokly credits.
[Model gateway](../protocol/cloud/model-gateway.md) and
[Agent usage](../protocol/cloud/agent-usage.md) hold the requirements.

Each stable environment has one Mokly key in Secret Manager, in project
`mokly-508518`:

| Environment    | Secret Manager ID                    |
| -------------- | ------------------------------------ |
| `main-preview` | `mkc-main-preview-anthropic-api-key` |
| `production`   | `mkc-production-anthropic-api-key`   |

[Foundation](./foundation.md) creates both IDs. It grants each environment's
API Google account read access to its own ID. Secret versions stay
operator-owned. Pull request previews and local development have no Mokly key,
so they serve no Mokly credits.

The chart mounts the key into the API only while the Helm value
`moklyCredits.enabled` is true. The default and both stable overlays set it to
`false` until an operator provisions the key. The API entrypoint exports the
mounted file as `MKC_ANTHROPIC_API_KEY`. The API reads the key at startup. A
value that is not 1 to 4096 visible ASCII characters stops the API at startup.

Mokly credits also need the model gateway. The API serves the gateway only
while `agentLogins.enabled` is true, as
[Agent login encryption keys](./secrets.md#agent-login-encryption-keys) says.

## First Key

Do these steps once for each stable environment. Set `ENVIRONMENT` to
`main-preview` or `production`. Set `secret` to the ID of that environment
from the table.

1. In the Anthropic Console, open the organization that pays for Mokly
   credits. Create one API key for the environment. Do not use one key in two
   environments.
2. Save the key to a private file. Never put the key on the command line.
3. Add the key as the first version of the ID, then delete the private file:

   ```sh
   gcloud secrets versions add "$secret" --project=mokly-508518 \
     --data-file=/secure/anthropic-api-key
   ```

4. Make sure that `agentLogins.enabled` is already `true` in the environment's
   overlay under `infra/helm/mokly-cloud/environments/`. The chart refuses
   `moklyCredits.enabled` without `agentLogins.enabled`.
5. Set `moklyCredits.enabled` to `true` in the same overlay.
6. Run [stable promotion](./deploy.md#promotion-and-infrastructure-ownership)
   to start the API pods with the mounted key.

When the API pods do not start, read the log of a failed pod. An invalid key
value stops the API at startup.

## Put A New Key In Place

Use these steps when Anthropic refuses the key, when the key leaks, or when
you replace an old key.

1. In the Anthropic Console, create a new API key in the organization that
   pays for Mokly credits. Keep the old key valid for now.
2. Save the new key to a private file. Add it as a new version of the same ID,
   then delete the private file:

   ```sh
   gcloud secrets versions add "$secret" --project=mokly-508518 \
     --data-file=/secure/anthropic-api-key
   ```

3. Restart the API pods, and wait until each pod runs the new version:

   ```sh
   kubectl -n "mkc-$ENVIRONMENT" rollout restart deployment/api
   kubectl -n "mkc-$ENVIRONMENT" rollout status deployment/api --timeout=10m
   ```

4. Disable the old Secret Manager version. Find its number with the list
   command:

   ```sh
   gcloud secrets versions list "$secret" --project=mokly-508518
   gcloud secrets versions disable OLD_VERSION --secret="$secret" \
     --project=mokly-508518
   ```

5. Delete the old key in the Anthropic Console.

A running turn sends its next model request with the new key, because the
gateway reads the key at each model request. The restart can cut an answer
that streams through a restarting pod at that moment, as each API rollout can.
Keep the old key valid until each API pod runs the new version, because a pod
that has not restarted still sends the old key.

## When The Alert Fires

The alert `mkc-{environment}: Mokly key refused` fires when Anthropic answers
HTTP 401 to a model request with the environment's Mokly key. While Anthropic
refuses the key, each turn on Mokly credits in that environment fails. Mokly
marks nothing, and the login order does not change.

1. Read the matching log entries. The API logs the error `mokly key refused`
   in the `api` container for each refusal.
2. In the Anthropic Console, open the organization that pays for Mokly
   credits. Find the environment's key, and check whether it still exists and
   is active.
3. Put a new key in place, as [Put A New Key In Place](#put-a-new-key-in-place)
   says.
4. Check that no new `mokly key refused` entry comes after the restart.

The alert notifies at most once in 5 minutes. It closes 30 minutes after the
last refusal.

## Billing Failures

A billing failure of Mokly's Anthropic account gets no Mokly alert.
Anthropic's billing emails reach the account owner, Cal. Until the account
pays again, each turn on Mokly credits fails. A new key does not help.
