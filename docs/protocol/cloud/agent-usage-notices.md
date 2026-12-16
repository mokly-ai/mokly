# Agent Usage: Notices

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
  Once the Mokly credits and the overage room are both used up, the line
  reads "Mokly credits are used up until {date}". These three lines take the
  warning ink.
- Decision: the used-up line names no cause, rather than the overage limit,
  because a trial and an overage price that Stripe cannot bill also leave no
  overage room.
- Decision: the used-up pool is a line over the composer, rather than the
  [no-login notice](./agent-logins-notices.md#the-no-login-notice) in the composer's place,
  because the session read cannot tell whether a login can run the next turn.
  A message that no login can run gets that notice from its refusal.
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

## The Credit Facts

- Every session answer of
  [Agent sessions: routes](./agent-sessions-routes.md) gives `credits`, which
  holds the facts of the credit line or is `null`.
- The session read and the session list give the facts when the reader is the
  session's starter and the session's newest turn runs on Mokly credits. Else
  they give `null`.
- The start answers of an agent branch and of a session always give `null`.
- The `session` of each busy branch in the data of `agent-sandbox-limit`
  always gives `null`. Reason: the busy rows list other running work.
- The newest turn is the turn of the session that started last on a login. A
  turn that fails at its start takes no login and does not count, such as a
  turn that fails with `login-required`, as
  [Login Order](./agent-logins.md#login-order) says. So the facts stay until a
  turn of the session runs on another login.
- Decision: the newest turn is the newest turn that started on a login, rather
  than the newest turn of any kind, so that a turn that failed at its start
  does not hide the line.
- `credits` holds a `kind`, which the API picks from the exact amounts of the
  workspace's pool by the rules that charge and refuse requests:
  - `pool`: a Team pool with any amount of its Mokly credits left. It holds
    `leftCents`, the pool's Mokly credits left, rounded down to whole cents,
    so it is 0 while less than one cent is left. It holds `resetsAt`, the time
    at which the pool renews. It holds `low`, which is true when the line
    turns low, as [The Credit Line](#the-credit-line) says.
  - `overage`: a Team pool whose Mokly credits are used up while
    [overage room](./agent-usage.md#terms) is left, so the turn runs on
    overage. It holds `spentCents`, the overage spent in the period, rounded
    up to whole cents. It holds `limitCents`, the
    [overage limit](./agent-usage.md#overage-limit) in cents.
  - `spent`: a Team pool whose Mokly credits and overage room are both used
    up. It holds `resetsAt`, `spentCents` and `limitCents`, as `pool` and
    `overage` define them. The default overage limit of zero, a trialing
    workspace and an overage price that Stripe cannot bill all give no overage
    room, as [Spent Pools](./agent-usage.md#spent-pools) says.
  - `trial`: a Free pool. It holds `leftCents`, the starter's own
    [trial credit](./agent-usage.md#pools) left, rounded down to whole cents.
- The amounts of `pool`, `overage` and `spent` are those that the
  [billing read](./billing-subscriptions.md#checkout-and-portal) gives for the
  workspace's agent pool at the same time.
- Decision: the API picks the case from the exact amounts by the rules that
  charge and refuse requests, rather than the panel from the rounded amounts.
  Reason: rounded amounts cannot tell less than one cent from none, or overage
  from spent.
- A starter of any role reads these facts of the workspace's pool while the
  newest turn of their own session runs on Mokly credits. The billing read
  stays for owners and admins, as [Billing](./billing.md#roles) says.
- Decision: the starter reads these facts, rather than only an owner or an
  admin, because the credit line shows them to that starter.
- Decision: the facts ride on the session read and the session list, rather
  than on a route of their own, the start answers, the events read or the
  billing read. Reason: the panel follows the session list on each notice and
  poll, and only owners and admins read billing.
- The facts are those of the read. A charge sends no notice, so the facts can
  lag a charge until the next read of the session.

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
  notice with its **Connect**, because a login brings back no sandbox time,
  and only an owner can raise the limit.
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
- The spent notice comes before the
  [no-login notice](./agent-logins-notices.md#the-no-login-notice), as the
  [minutes refusal](./agent-usage.md#the-minutes-refusal) comes first.
- When a Team workspace's Mokly credits and overage limit are both spent, a
  turn that no login of the member's own or of the workspace's can run gets
  the [no-login notice](./agent-logins-notices.md#the-no-login-notice).

## Drafts After A Notice

In the New branch dialog, each action on the
[no-login notice](./agent-logins-notices.md#the-no-login-notice) or the spent notice closes
the dialog. It keeps the message, the model and the start branch that the
reader picked while the viewer stays open under the settings dialog. The next
opening of the dialog shows them once. The dialog's own close drops them.
