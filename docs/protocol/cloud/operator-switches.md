# Operator Switches

The operator of a Mokly Cloud deployment can change three things while the
service runs: a short notice to every signed-in person, whether new accounts
can be made, and whether people can send messages to agents. This page gives
the public contract of the three: the fields of the
[configuration answer](./rest-api-surface.md#configuration-answer), the
refusals of the API, and what the app shows. How the operator sets them is
not part of the public contract.

## Configuration Fields

`GET /v1/configuration` has three more required fields:

| Field           | Type                       | Meaning                                                  |
| --------------- | -------------------------- | -------------------------------------------------------- |
| `signUps`       | boolean                    | True when a person without an account can make one       |
| `agentMessages` | boolean                    | True when people can send messages to agents             |
| `notice`        | `OperatorNotice` or `null` | The operator's notice to every signed-in person, or none |

`OperatorNotice` has four required fields:

| Field         | Type    | Meaning                                                             |
| ------------- | ------- | ------------------------------------------------------------------- |
| `id`          | string  | Changes with each new text, not with the color or `dismissible`     |
| `text`        | string  | Plain text of 1 to 280 characters. The app never renders it as HTML |
| `color`       | string  | `neutral`, `blue`, `green`, `amber` or `red`                        |
| `dismissible` | boolean | True when a reader can close the notice                             |

Decision: the operator chooses one of five named colors. Rejected: a free
color value, because its text could be hard to read in one scheme, and a kind
of notice, such as an incident, because it does not let the operator choose
the color.

Only an explicit `false` closes new accounts or pauses agent messages, and
only a `notice` object shows a notice. An answer from an older API without
these fields, as during a deploy or after a rollback, changes nothing in
the app. A notice without `color`, or with a color that the app does not know,
is neutral. Only an explicit `dismissible: false` removes Close.

## Refusals

| Reason                  | HTTP | Operations                                                                                        |
| ----------------------- | ---- | ------------------------------------------------------------------------------------------------- |
| `sign-ups-closed`       | 400  | `verifyMagicLink`, `verifyGitHubSignIn` and `verifyGoogleSignIn`, for a person without an account |
| `agent-messages-paused` | 400  | `createAgentBranch`, `createAgentBranchSession` and `sendAgentSessionMessage`                     |

Both reasons have the code `failed-precondition` and no `data`, as their
nearest neighbours in the [reason catalogue](./rest-api.md#reason-catalogue),
such as `agent-login-required` and `magic-link-expired`, do.

A person who has an account can always sign in. `sendMagicLink` does not
refuse while new accounts are closed: it follows the same path for every
address and never says whether an address has an account, as
[Magic links](./auth-sessions.md#magic-links) requires. The exchange of the
link and the GitHub and Google callbacks refuse a person without an account.
Only the person who holds the mailbox or the provider account reads that
answer. Decision: the refusal comes at the exchange. Rejected: a refusal of
`sendMagicLink`, because its answer would tell a stranger whether an address
has an account.

`agent-messages-paused` refuses each write that sends a message to an agent
or starts a session with one. A turn that already runs finishes. Stop, the
reads of sessions and their events, and the view sandboxes stay available.

## The App

The app reads the configuration answer once per page load, and an open tab
reads it again: every 5 minutes while the tab is visible, and at once when
the tab becomes visible after its last read is 5 minutes old. A read again
never turns a settled answer back into a pending one. A failed read changes
nothing. While the answer is read, and after a failed first read, new
accounts stay open, agent messages stay on and no notice shows, so the
refusal of the API is the only word on a switch that the page could not read.

- **Notice.** A bar at the top of every page of a signed-in person, above
  everything, as `app/viewer/branch/notice` draws it: the warning glyph, the
  text and Close. The ink of a neutral bar is inverted: the text color of the
  scheme is its surface. Each other color is a solid fill with its own ink,
  the same in both schemes, as the
  [notice colors](./design-tokens-color.md#colors) give them. Decision: the
  fill does not follow the scheme, so every reader sees the color that the
  operator chose. On a desktop it is 36px high with its text centred. On a phone its
  text starts at the left and wraps, and the bar is at least 44px high, the
  touch target of Close. In the Mac window the bar keeps clear of the native
  window buttons at either edge. The bar takes its own room and pushes the
  page down. The viewer takes the
  bar's height off its own. Close keeps the notice's `id` in the browser's
  local storage, so the notice stays closed in that browser until a notice
  with another `id` comes. A notice that is not dismissible has no Close, and
  it shows also in a browser that closed it before. On a phone its bar is as
  high as its text.
- **New accounts closed.** Sign up keeps its title and shows "New accounts
  are closed for now." in the place of its form, with "Already have an
  account? Sign in" under the panel, as `app/account/sign-up/closed` draws
  it. It shows no email form and neither provider button. A sign-up page
  that was open when the switch changed shows the same once it reads the
  answer again, and the typed address stays. An email or provider landing
  that the API refuses with `sign-ups-closed` says "New
  accounts are closed for now", with Back to sign in.
- **Agent messages paused.** The quiet warning line over the reader's
  composer says "Agent messages are paused for now", with no action, and
  Send is off, as `app/viewer/branch/agent/messages-paused` draws it. The
  first message of the New branch dialog shows the same line, and Create is
  off. Enter sends nothing while its button is off. A send that the API
  refuses with `agent-messages-paused` keeps the draft and reads the answer
  again. That refusal is newer than the answer that the page holds, so the
  line shows and both buttons are off at once, in both places. They stay so
  until a read that started after the refusal succeeds, and its answer then
  decides.

Related: [REST API](./rest-api.md),
[Authentication and sessions](./auth-sessions.md),
[Agent sessions: routes](./agent-sessions-routes.md).
