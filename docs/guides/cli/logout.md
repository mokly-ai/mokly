---
title: "logout"
description: "Revoke a CLI login and remove it from this computer."
section: "cli"
order: 6
---

## Sign out

```shell
npx mokly logout
```

Mokly revokes the login on the receiver and removes the saved login from
this computer. If you signed in to a different receiver, select the same
receiver with `--endpoint` or `MOKLY_ENDPOINT`. The default receiver is
`https://api.mokly.ai`.
Use the same [receiver URL rules](/docs/cli/login/#receiver-and-storage) as
for sign-in.

If the receiver cannot revoke the login, Mokly shows a warning and removes
the saved login from this computer.

Use [login](/docs/cli/login/) to sign in again.

## Options

| Option             | Meaning                                          |
| ------------------ | ------------------------------------------------ |
| `--endpoint {url}` | Select the receiver. Overrides `MOKLY_ENDPOINT`. |
