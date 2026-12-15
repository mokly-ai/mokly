---
title: "API keys"
description: "Create a project or personal API key and use it to publish from CI."
section: "ci"
order: 3
---

## Choose an API key

- **Project API key.** A project admin creates it in **Project API keys**
  in the project's settings. It gives access to that project only.
- **Personal API key.** Create it in **Personal API keys** in your account
  settings. It acts with your project access. To limit it to specific
  projects, select them in **Project access**.

Existing project tokens continue to work as project API keys. They have the
`publish` scope and no expiry.

## Create the key

1. Enter a name for the key.
2. Give it the `publish` scope. In **Publications**, select **Publish**.
3. Choose 30, 90, or 365 days, or **Never**. The default is 90 days.
4. Select **Create key** and copy the key. Mokly shows the secret once.

## Use the key in CI

Save the key in your CI secret store. Set `MOKLY_TOKEN` in the job's
environment from that secret. When `CI` is set, Mokly skips the stored CLI
login. If you also pass `--token`, that value takes priority.

Mokly sends the key as a bearer credential only to the receiver's origin.
It keeps the key out of the output and the processes that render the
catalogue. See [Keep the token safe](/docs/cli/publish/#keep-the-token-safe).

## Replace a key

Create a new key with the scopes the job needs. Update the CI secret and run
the job with the new key. After a successful run, revoke the old key in
settings. A refused key fails with `publish-target-invalid` during lookup or
`upload-unauthorized` during upload.
