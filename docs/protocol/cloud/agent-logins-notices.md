# Agent Logins: Notices

Status: The no-login notice of a Codex session still says "Keep going with your own Codex login", and the line over a draft names Claude, until Milestone 5 (`plans/codex-sessions.md#milestone-5-app`) of the Codex sessions plan of the private repository `mokly-ai/mokly-cloud`. No member can start a Codex session until Milestone 4 (`plans/codex-sessions.md#milestone-4-domain-and-api-contract`) and Milestone 10 (`plans/codex-sessions.md#milestone-10-private-model-list-favourites-and-start-routes`) of that plan make a start take the agent of its first message's model.

This is the sub-contract of [Agent logins](./agent-logins.md) for what the
agents panel shows of the logins: the line for a skipped login and the
no-login notice. In their words, {agent} is the session's agent, Claude or
Codex, and in a draft the agent of the draft's model. [Login Order](./agent-logins.md#login-order) says when a login is
skipped and when no login can run a turn.

## The Line For A Skipped Login

- While the starter's personal login of the session's agent is refused, the
  panel's line for a skipped login stands over its composer. It says "Your
  {agent} login stopped working". For a starter with no personal login of that
  agent, the line stands while the workspace's login of that agent is refused.
  It then says "This workspace’s {agent} login stopped working". The line has the look of the credit line, with the
  warning glyph in the warning ink.
- The line stands from the failed turn that marked the login, so that it also
  explains that failure. It goes with the mark, when that login is replaced or
  removed, as [Refused Logins](./agent-logins.md#refused-logins) says. When no login can run
  the next turn, the notice below takes the composer's place, with no line
  over it.
- Only the session's starter reads the line, as only the starter has the
  composer.
- The line also stands over the composer of each draft, for its reader, with
  the reader in the starter's place. A draft is the draft tab of the tab
  row's +, or the draft on a branch that Mokly did not make. There the line
  stands while the login is refused, because the draft has no failed turn.
  Reason: the draft's first message starts a turn that skips the refused
  login, so **Replace** helps before the send.
- [The Agent Tab](./viewer-chrome-agent.md#the-agent-tab) gives its place in
  the tab and the height of the sheet on a phone.
- **Replace** ends the line of the starter's personal login and opens the
  starter's Agents pane, because the starter can always replace their own
  login. The workspace login's line has no **Replace**, whatever the
  starter's role. Decision: no Replace there, rather than a Replace for owners
  and admins alone, because they replace that login in the workspace's Agents
  pane, which shows the mark.
- The line names no payer, because
  [product copy](./product-copy.md#minimum-necessary-copy) narrates no
  fallback.

## The No-Login Notice

- When no login can run the next turn, a notice takes the place of the
  panel's composer, with **Connect {agent}**, which opens the member's Agents
  pane. Its title is "Keep going with your own Claude login" in a Claude
  session, and "Codex runs on your own login" in a Codex session.
- Decision: the Codex title states the fact that the member acts on, rather
  than "Keep going with your own Codex login". Reason: Codex never runs on
  Mokly credits, so "Keep going" reads wrongly on the first message of a new
  Codex session. On Free, its line
  says "Your trial credit is used." when the member's trial credit is spent.
  While the workspace gets no new sandbox time, the spent notice of
  [Agent usage](./agent-usage-notices.md#the-spent-notice) takes the composer's
  place instead, because the minutes refusal comes first.
- On Team, its line says "This workspace is at its overage limit until
  {date}." when the Mokly credits and the overage limit are both spent. The
  date is the day on which the billing period renews, because a Team pool
  follows its billing period.
- In that Team notice, an owner also gets **Open billing** in the secondary
  tone beside **Connect {agent}**. It opens Billing at the agent pool, where
  the owner can raise the limit. Everyone else gets **Connect {agent}**
  alone.
  Decision: Open billing for owners only, rather than Connect alone, or Open
  billing with a further line for everyone else, because only an owner can
  raise the limit.
- The notice of a Codex session has no line and no **Open billing**, on every
  plan, because Mokly credits serve no Codex turn. It offers
  **Connect Codex** alone.
- The notice comes from the refusal of a send or a start. When the settings
  dialog closes over the Agent tab's notice, the composer comes back with the
  reader's message, and its field takes the focus. The next send asks Mokly
  again. A send that no login can run brings the notice back, with the
  message kept.
- Decision: the composer comes back when the settings dialog closes, rather
  than when a read says that a login can run the next turn, because no read
  says so, and the refusal at the send stays the check. The accepted cost:
  after the dialog closes with no change, the composer shows until the next
  send.
- [Drafts after a notice](./agent-usage-notices.md#drafts-after-a-notice)
  describes what the New branch dialog keeps when its notice opens Settings.
