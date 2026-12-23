# Preview Sign-In

Status: Sign in does not draw Google sign-in yet. The private plan Google sign-in (`plans/google-sign-in.md` of `mokly-ai/mokly-cloud`) adds it in Milestone 5 (`plans/google-sign-in.md#milestone-5-application`).

A PR preview signs in one shared account with one shared password, the
preview password. [Authentication](./auth-sessions.md#sessions) defines the
sessions that a sign-in issues. The preview account, the verifier and its
deploy are in Preview sign-in: server (`docs/protocol/cloud/preview-sign-in-server.md`).

## Password Exchange

`POST /v1/auth/preview` accepts `{password, returnTo}`, with `returnTo`
optional, and requires an admitted Origin; like the magic-link exchange, it
cannot require a session CSRF token. The shared optional-operation gate runs
first. Without the shared account's configuration the endpoint answers 503
`operation-unavailable`, as unconfigured GitHub operations do, even when the
Origin and the body are invalid. Once configured, it validates Origin and
the JSON body in that order.

A body without `password`, or with a password outside 1 to 1024 UTF-8 bytes,
fails with `validation-failed` and consumes no admission, because it cannot
match.
[REST transport](./rest-transport.md) refuses unknown fields, such as
`secret`. A persistent fixed
window allows at most 20 attempts per selected peer IP per 60 seconds. A
rejected admission answers 429 `rate-limited` with a positive `Retry-After`
in seconds.

The API checks the password as sent, without trimming. A wrong password, and
any password while the API has no verifier, answers `magic-link-invalid`, which already
covers a refused preview credential.

When the API is busy with other password checks, it answers 503
`unavailable` before admission.

On success the API signs in the shared account, revokes a supplied existing
session and issues a session exactly as the magic-link exchange does: the
same cookie, deadlines, CSRF token and `SessionIssued` response under
`Cache-Control: no-store`. Its `returnTo` is the request's `returnTo` after the
[redirect rules](./auth-sessions.md#csrf-origins-and-redirects), or
`/dashboard` when that value is absent or rejected. This is the only account
created without email verification; knowledge of the preview password
replaces it, and only under the capability. Its sessions follow the
ordinary lifetimes.

## Configuration Answer

The public [configuration answer](./rest-api-surface.md#configuration-answer)
carries `previewPassword`. When the API has the shared account and a
verifier, it is an object whose `account` is the configured email. Otherwise
it is `null`, so production and a preview whose deploy found no verifier
answer `null`. The field holds nothing secret.

## Sign-In Section

Sign in draws the password section only when the configuration answer names
an account. While the answer is read, Sign in draws its waiting form, which
has no section. When the read fails, Sign in draws email, GitHub and Google
sign-in only. Sign up and the desktop app's window never draw the section, because
the password signs in an account that already exists and the window signs in
through the browser. A build flag in the app build was rejected, because it
can disagree with the API.

The section sits under Continue with email: a second `or` rule, the
**Password** field and the `secondary` action **Continue as** with the
account's address, such as **Continue as preview@mokly.ai**. Continue with
email keeps the one `primary` action. The labels name the account and never
the environment.
[Product mockups: account](./product-mockups-account.md#account-and-onboarding)
lists the drawings.

The app removes leading and trailing white space from the password, as it
does from the email, and sends it with the page's `returnTo`. The action is
disabled while the trimmed password is empty, as Continue with email is
while the address is empty. A
`magic-link-invalid` refusal marks the field with "This password isn’t
valid." and keeps the action's label, because the same password would be
refused again. Every other refusal shows beside the action, as every write of
the page does, and the action reads **Try again**. Success adopts the
session, validates the answer's `returnTo` with the shared validator and
replaces the route.

In a preview, the desktop panel moves up once when the answer adds the
section after the wait, because the panel is centred. Production draws no
section, so its panel never moves. A wait that holds the section's place was
rejected, because every production Sign in would then move instead.
