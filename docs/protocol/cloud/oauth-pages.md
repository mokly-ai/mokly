# OAuth Pages

This is the screen sub-contract of [OAuth server](./oauth-server.md): the
approval page `/oauth/authorize` and the code page `/oauth/code`. Both are
account-shell pages on the public app origin.
[Product mockups: account](./product-mockups-account.md#oauth-pages) lists
their drawings, and copy follows [Product copy](./product-copy.md).

## Approval Page

`/oauth/authorize` asks the reader to let one client act as them. This section
gives the page of a known client, and [Outside apps](#outside-apps) gives the
differences for every other app. It
checks the request first, under the
[request rules](./oauth-server.md#authorization-request), against the shared
list of [known clients](./oauth-server.md#known-clients). A request from an
unknown client, or with a redirect that the client does not own, shows the
invalid state and sends nothing. The page sends every other request error
back to the redirect of the client.

A browser with no session replaces the page with `/sign-in`, with the page's
complete address as `returnTo`, so the reader signs in with any method and
comes back. The header names the reader, as on every signed-in account
screen.

| State           | Title                       | Line                                           | Actions                                             |
| --------------- | --------------------------- | ---------------------------------------------- | --------------------------------------------------- |
| Confirmation    | `Sign in to the {client}`   | `Signed in as {email}`                         | **Allow**, **Use another account**, then **Cancel** |
| Session loading | `Sign in to the {client}`   | `Loading your account…`                        | The same three actions, disabled                    |
| Invalid request | `This link isn’t valid`     | `Start again from the app that sent you here.` | None                                                |
| Done            | `Continue in the Mokly app` | None                                           | **Open Mokly**                                      |

`{client}` is the client's name of [known clients](./oauth-server.md#known-clients):
`Mokly CLI` or `Mokly app`. Under the line, the **Access** fact names what
the client asks for. It gives one line for each area that the scopes reach,
in the words of [Words on screens](./scopes.md#words-on-screens). A request
for every scope reads `Everything you can do in Mokly`. While the session
read runs, the request is known from the address, so the page draws the
confirmation's layout with its controls disabled.

The page shows the account, the client and the scopes, and no device label.
Decision: the page shows only facts that the server knows. Reason: a client
chooses its device label, so a phishing link could show the reader's own
computer name where the reader decides.

**Allow** is primary. The page asks for a code only after that press, never
on load, so the reader sees which account the client receives before it
receives it. While the request runs, the control reads `Allowing…`, refuses a
second press, and screen readers hear `Allowing the {client}`. On success the
page opens the redirect with the code. A refused request is reported beside
the control through the [write failure](./folio-chrome.md#compositions)
fragment with its reference, and the control reads **Try again**.

**Use another account** is secondary. It signs the browser out and replaces
the page with `/sign-in`, with the page's complete address as `returnTo`.

**Cancel** is quiet. It opens the redirect with the error `access_denied`.

The controls are package Buttons, which render no anchor, so no `href` shows
the code on hover or offers to copy it. The page renders no part of the code
as text.

## Outside Apps

An [outside app](./oauth-outside-apps.md) gives its own name, so the name
proves nothing. The page first reads the session, and then what the
[server says about the app](./oauth-outside-apps.md#what-the-server-says-about-an-app).

| State                      | Title                   | Line                                               | Actions                                             |
| -------------------------- | ----------------------- | -------------------------------------------------- | --------------------------------------------------- |
| Confirmation               | `Connect {name}`        | `Signed in as {email}`                             | **Allow**, **Use another account**, then **Cancel** |
| Loading                    | `Connect an app`        | `Loading your account…`, until the app is read too | The same three actions, disabled                    |
| Done, for a private scheme | `Continue in {name}`    | None                                               | None                                                |
| No answer can be sent      | `This link isn’t valid` | `Start again from the app that sent you here.`     | None                                                |
| The app could not be read  | `Connect an app`        | `This app couldn’t load`, with its reference       | **Try again**                                       |

No answer can be sent when the server does not know the app or the redirect.
The same state shows when the request breaks a rule and the app is a website
that Mokly has not checked. The page sends the error of every other app back at
once, as for a known client. Decision by Cal on 2026-12-24: the page opens an
unchecked website only after **Allow** or **Cancel**. Reason: any person can register a website, so a
link to Mokly could otherwise send a reader straight to it. A website has no
process that waits, as a CLI has.

The confirmation shows these facts:

| Fact                | Value                                                                                                              |
| ------------------- | ------------------------------------------------------------------------------------------------------------------ |
| **App**             | The name with a **Not verified** badge. An app that Mokly has checked has no such fact, because the title names it |
| **Sends access to** | The host that receives the code, or `An app on this computer`                                                      |
| **Access**          | What the app gets, in the words of [Words on screens](./scopes.md#words-on-screens)                                |

Decision: the title holds the app's name, and a badge marks a name that Mokly
has not checked. Rejected: a title with the host and a notice of the risk, and
an **Allow** that waits for a confirmation of where the reader started.

**Allow** and **Cancel** open the redirect. For a web or loopback redirect they
draw as for the CLI. For a private scheme, which opens an app and leaves the
browser on the page, both carry the external glyph. After **Allow**, the page
then shows `Continue in {name}`, with no line and no action. After **Cancel**, it
keeps the confirmation, as for the Mokly app. Decision: a done state without a
button, because the page has no address of the app to open again. Rejected: no
done state, because an answered page would still ask.

While the request runs, screen readers hear `Allowing {name}`. A redirect that
the [redirect rules](./oauth-outside-apps.md#redirects) refuse is never opened,
also when the server gave it.

**Allow** sends the name that the page shows. When the app has changed its name
since, the server refuses. **Try again** first reads the app again. When the app
is unchanged, the same press asks for the code. When it has changed, the page
shows the new facts and waits for **Allow**. Decision: the reader approves the
name on the screen, so a new name never gets access unseen.

## Clients

For `mokly-cli`, **Allow** and **Cancel** carry no glyph. After either press
the browser leaves the app for the CLI's loopback listener, which answers with
a page of its own. The app draws no done state for the CLI. A CLI that reads
a pasted code names the code page as its redirect, so **Allow** opens the code
page.

For `mokly-desktop`, **Allow** and **Cancel** carry the external glyph,
because each hands its answer to the desktop app and leaves the browser. The
browser keeps the page after each answer. When the page sends a request error
back to the app, it then shows its invalid state. After **Allow**, the page
shows the done state. Its **Open Mokly** opens the same `mokly://` address
again, so the app takes a second look at the same code. After **Cancel**, the
page keeps the approval screen, and a later **Allow** still issues a code and
shows the done state. Decision: the invalid state shows only for a request
that cannot succeed. Rejected: the invalid state after **Cancel**, and a new
state for a refusal.
[Desktop sign-in](./desktop-sign-in.md#sign-in-handoff) defines what the
shell does with the address.

## Code Page

`/oauth/code` shows the one-use code from its address, so that the reader can
paste it into the terminal that waits for it. The page takes the code off its
address before its router starts, as the
[sign-in landings](./auth-callbacks.md#address-cleanup) do, so no later
address or history entry holds it. The page reads nothing, so its header
names nobody.

| State   | Title                                | Line                                     | Actions                      |
| ------- | ------------------------------------ | ---------------------------------------- | ---------------------------- |
| Default | `Paste this code into your terminal` | `Use it only where you ran mokly login.` | The code, then **Copy code** |
| Invalid | `This link isn’t valid`              | `Run mokly login again.`                 | None                         |

The line names `mokly login` as code. An address without a code shows the
invalid state, an error return included. **Copy code** is primary and copies
the code. A browser that refuses the copy keeps the code on screen and the
control's label. The cause beside the control has no reference, because
nothing was sent:

```text
Copying didn’t work here. Select the code above and copy it.
```
