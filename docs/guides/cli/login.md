---
title: "login"
description: "Sign the CLI in to a receiver from the terminal."
section: "cli"
order: 5
---

## Sign in

```shell
npx mokly login
```

Mokly opens your browser. Sign in to your account and check the requested
scopes. A scope limits what the CLI can do with your account.
Select **Allow**, then return to the terminal.
To paste a code, stop the command and run it again with `--no-browser`.
On Unix, Ctrl+C stops the command and leaves the browser open.

The default scopes are `projects:read`, `publications:read`, and `publish`.
Use `--scope {scopes}` to add scopes. Separate multiple scopes with commas.

## Sign in with a code

Use this method when you run Mokly on a computer without a browser.
Mokly also uses it when it cannot open a browser.

```shell
npx mokly login --no-browser
```

1. Open the address from the terminal in a browser.
2. Sign in and select **Allow**.
3. Copy the code from the browser and paste it into the terminal prompt.
4. Press Enter.

The terminal hides the code as you paste it.

## Receiver and storage

Mokly uses `https://api.mokly.ai` by default. Set `MOKLY_ENDPOINT` or
pass `--endpoint {url}` to choose another receiver. The option takes
priority over the environment variable.
Use an HTTPS receiver URL. For local development, plain HTTP also works
with a loopback IP address or `localhost`.

Mokly saves one login for each receiver origin. It uses Keychain on macOS
and Credential Manager on Windows. If the system store refuses the login,
Mokly uses `mokly/credentials.json` in your user configuration directory.
On Linux, Mokly always uses this file. It has mode `0600` on Linux and macOS.

## Check your login

```shell
npx mokly login --status
```

The status shows the receiver and scopes. It also shows the account and
expiry when the receiver supplies them.

To revoke it, use [logout](/docs/cli/logout/).

## Options

| Option             | Meaning                                                      |
| ------------------ | ------------------------------------------------------------ |
| `--endpoint {url}` | Select the receiver. Overrides `MOKLY_ENDPOINT`.             |
| `--no-browser`     | Print the sign-in address and read a pasted code.            |
| `--scope {scopes}` | Add scopes to the defaults. Separate them with commas.       |
| `--status`         | Show the account, receiver, scopes, and expiry of the login. |
