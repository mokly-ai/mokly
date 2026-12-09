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
mounted file as `MKC_ANTHROPIC_API_KEY`, without its trailing line ends. The
API reads the key at startup. An absent or empty value configures no key, and
the API logs one info line. A Secret Manager version that holds only line ends
gives an empty value. Any other value that is not 1 to 4096 visible ASCII
characters does not stop the API. The API then starts with no Mokly key,
serves no Mokly credits, and logs the alert line `mokly key refused` with the
class `invalid`, so the alert of
[When The Alert Fires](#when-the-alert-fires) fires.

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
5. Make sure that
   [Milestone 49 of the agents panel plan](../../plans/agents-panel.md#milestone-49-credits-that-change-under-a-running-hold)
   is complete. Do not do the next step before it is. Until then, an answer
   that ends after a change of its workspace's credits, or after a delete of
   the workspace, does not charge the credits that its hold took, and Mokly
   pays for the rest.
6. Set `moklyCredits.enabled` to `true` in the same overlay.
7. Run [stable promotion](./deploy.md#promotion-and-infrastructure-ownership)
   to start the API pods with the mounted key.

An invalid key value does not stop the API pods. They start with no Mokly key,
and the alert fires, as [When The Alert Fires](#when-the-alert-fires) says.
When the start log of a pod has the info line of no key, check that the
version holds the key and not only line ends.

## Put A New Key In Place

Use these steps when Anthropic refuses the key, when the key leaks, or when
you replace an old key.

When the key leaks, first delete the leaked key in the Anthropic Console. Then
do steps 1 to 4. Step 4 still disables the old Secret Manager version. For a
leak, ignore the instruction of step 1 and of the paragraph after the steps to
keep the old key valid. Each turn on Mokly credits fails until step 3 ends. Until each pod
runs the new version, the alert fires with the class `unauthorized`, so expect
it. Anthropic also turns off a key that GitHub finds in a public repository.
So a key that [When The Alert Fires](#when-the-alert-fires) finds inactive can
be a leak.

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

   Then read the start log of the new pods. When a pod logs
   `mokly key refused` with the class `invalid`, the new version is not a
   valid key: add a correct version and restart again. Do not go on to the
   next step until the new pods start with no such entry.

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
marks nothing, and the login order does not change. The alert also fires when
an API pod starts with an invalid stored value. That pod has no Mokly key and
serves no Mokly credits.

1. Read the matching log entries. The API logs the error `mokly key refused`
   in the `api` container for each refusal. The entry's `refusal` field gives
   the cause: `unauthorized` is a refusal from Anthropic, and `invalid` is the
   API's own check of the stored value at start.
2. For `unauthorized`, open the organization that pays for Mokly credits in
   the Anthropic Console. Find the environment's key, and check whether it
   still exists and is active. For `invalid`, the stored version does not hold
   1 to 4096 visible ASCII characters.
3. Put a new key in place, as [Put A New Key In Place](#put-a-new-key-in-place)
   says.
4. Check that no new `mokly key refused` entry comes after the restart.

The alert notifies at most once in 5 minutes. It closes 30 minutes after the
last refusal.

## Billing Failures

A billing failure of Mokly's Anthropic account gets no Mokly alert.
Anthropic's billing emails reach the account owner, Cal. Until the account
pays again, each turn on Mokly credits fails. A new key does not help.
