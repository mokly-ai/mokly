# Agent Usage: Notices

Status: No turn runs on Mokly credits yet. The [credit line milestone](../../../plans/agents-panel.md#milestone-62-agent-branches-in-the-selector-and-the-credit-line) adds the credit line.

This is the sub-contract of [Agent usage](./agent-usage.md) for what readers
see of the pools: the Billing pane, the credit line over the panel's composer,
and the spent notices.

## The Billing Pane

- Owners and admins see the pool and the overage in the Billing pane, as
  [Billing](./billing.md#copy) gives their copy. Mokly sends no usage email.

## The Credit Line

- While a turn runs on Mokly credits, one line over the panel's composer says
  what is left of the period: "On Mokly credits · {amount} left until
  {date}". Low credits read "Mokly credits are low · {amount} left until
  {date}", and overage reads "On overage · {spent} of your {limit} limit".
  Both take the warning ink.
- The credit line stays under a finished turn that ran on Mokly credits,
  until a turn of the session runs on another login. Reason: the line then
  does not move the composer at each turn.
- Only the session's starter reads the credit line, because only the starter
  has the composer and the line for a skipped login.
- On Team, each line that names the period of the pool, Billing's Overage
  fact included, names it by the day on which the billing period renews, as
  {date} does above, and never by a calendar month. Reason: a Team pool
  follows its billing period, which can span two calendar months.
- The line turns low when a tenth or less of the pool's Mokly credits is
  left. Decision: a tenth of the pool, rather than a fixed 5 US dollars or the
  cost of three typical turns, so that the warning grows with the pool, which
  grows with each Editor seat.
- On Free, the line names the member's own trial credit:
  "On your trial credit · {amount} left".
- A turn on a personal or a workspace login draws no credit line.

## The Spent Notice

- When a Free workspace's minutes are spent, a notice takes the composer's
  place until the pool resets: "Sessions resume on {date}" and "This workspace
  used its {minutes} session minutes for {month}.". An owner gets
  **Upgrade to Team**. A starter who is not an owner reads "Ask an owner to
  upgrade to Team." in its place.
- When a Team workspace gets no new sandbox time, its notice takes the
  composer's place until sandbox time comes back: "Sessions resume on
  {date}", with the day on which the billing period renews, and "This
  workspace used its {minutes} session minutes.". An owner gets
  **Open billing**, which opens Billing at the
  [address of the agent pool](./settings-dialog.md#url-grammar), where the
  owner can raise the overage limit. A starter who is not an owner reads "Ask
  an owner to raise the overage limit." in its place.
- Decision: Team gets a spent notice of its own, rather than the no-login
  notice with **Connect Claude**, because a login brings back no sandbox
  time, and only an owner can raise the limit.
- A reader who can start sees the spent notice before a send, from the
  [spent fact](./agent-usage.md#the-minutes-refusal) of the project read: in
  the Agent tab, in a draft tab of the tab row's +, and in the New branch
  dialog. A refused start or message shows the same notice from the
  refusal's data, until a newer project read says otherwise.
- While a spent notice shows in a visible tab, the app reads the project
  again when the window gets focus, when the tab shows again, and once a
  minute, and the composer comes back once the read gives no spent fact.
  Reason: an owner can raise the limit in another window, and a pool resets
  with no write that sends a notice.
- The spent notice comes before the no-login notice of
  [Agent logins](./agent-logins.md#login-order), as the
  [minutes refusal](./agent-usage.md#the-minutes-refusal) comes first.
- When a Team workspace's Mokly credits and overage limit are both spent, a
  turn that no login of the member's own or of the workspace's can run gets
  the notice of [Agent logins](./agent-logins.md#login-order).
