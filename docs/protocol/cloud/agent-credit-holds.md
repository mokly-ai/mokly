# Agent Credit Holds

Status: No turn runs on Mokly credits yet. The [turns milestone](../../../plans/agents-panel.md#milestone-11-turns) starts the turns, and stops a turn whose Mokly credits are spent.

Mokly holds the largest cost of each model request of a turn on Mokly credits
before the [model gateway](./model-gateway.md) forwards it. This page owns
the holds: what a hold takes, when the gateway refuses a request, and when a
hold ends. [Agent usage](./agent-usage.md) owns the pools, the meter and the
payer of a turn, and the agent-runner
[request hooks](https://github.com/Firna-AI/agent-runner/blob/ee58a2d042b150a5a563afc177205a4cb9d68d62/docs/request-hooks.md)
page owns the gateway's calls at the start and the end of each request.

## Terms

- **Hold:** the largest cost of one running request, kept aside on its
  payer's Mokly credits until its answer ends.
- **Largest cost:** the most that one request can cost at the provider's list
  price.

## Holds

- Before the gateway forwards a Claude message request of a turn on Mokly
  credits, Mokly holds the largest cost of the request for the turn's payer.
- The largest cost is the list price of the body's model for `max_tokens` of
  output and for each input token at the highest price of an input token. It
  takes fast mode and US-only inference when the body asks for them. A model
  with no known price costs the highest price of the Claude models.
- The input of the largest cost is the size of the body in bytes, without the
  whitespace between its JSON values and without the inline data of its
  images. Each image adds a fixed number of tokens, whatever its data, and
  each request adds a fixed number of tokens for the prompts that the
  provider adds. Reason: each token of text takes at least one byte, and the
  provider gives one image at most a fixed number of tokens.
- The input is at most the context of the body's model. When the body holds
  an input whose tokens it does not bound, such as a PDF, a document from a
  URL or a file, or content of a type that the gateway does not know, the
  input is the whole context of the model. A model with no known context
  takes the largest context of the Claude models. Reason: the provider
  refuses an input larger than the context.
- Decision: a hold of the whole context for an input that the body does not
  bound, rather than a refusal, because a session whose conversation holds a
  PDF then goes on, and the context bounds its cost. The cost of the
  decision: while such a request runs, the payer's other requests wait more
  often.
- On Team, a hold takes the workspace's Mokly credits and overage room. On
  Free, it takes the payer's trial credit, in each Free workspace of the
  payer.
- A hold records the credits that it takes: the payer's trial credit, or the
  pool and the overage room of the Team period in which its request starts,
  with the pool's credits for the Editor seats and the overage limit of that
  moment.
- A hold keeps the whole largest cost of its request. A request starts only
  while the payer's other holds leave a Mokly credit. So the requests that
  run at once for one payer pass the payer's credits by less than the
  largest cost of one request, in any order of starts and ends. The bound
  holds also when the plan, the period, the Editor seats or the overage
  limit change while the requests run, because each answer charges the
  credits that its hold took, as [The end of a hold](#the-end-of-a-hold)
  says.
- Decision: a hold of the whole largest cost, rather than a hold of only the
  credits that are left, because such a smaller hold gives room back when
  another hold ends early, and a second request could then start past the
  credits.
- Decision: a hold before each request, rather than a check of the credits
  alone, because code in the sandbox can start many requests at once, and
  each of them would pass the check.

## Refusals

- When the payer's Mokly credits are spent, the gateway refuses each request
  of the turn, its token counts included, the API's Git credential route
  refuses its Git credential requests with the same answer, and the API stops
  the turn, as [Agent usage](./agent-usage.md#spent-pools) says. Such a
  request takes no hold.
- When the payer's other holds leave no Mokly credit, the gateway refuses the
  request as a request that must wait. The agent sends it
  again later, and the turn goes on. Decision: the request waits, rather than
  the turn stopping, because a held credit comes back when its request ends.
- On Mokly credits, the gateway refuses a request that starts paid work at
  the provider: a tool that the provider runs, an MCP server that the
  provider calls, a container or a file for one, and a context edit that
  makes the provider run a pass of its own, such as a compaction. Reason: the
  provider adds input or fees after it reads the body, so no hold bounds them.
- It also refuses a body above 32 MiB, which the provider does not take
  either, and a body that is not a readable Claude message request. A body
  with a top-level field or a message field that the gateway does not know
  is not readable. Reason: such a field can change what the provider bills,
  for example a conversation that the provider keeps, or a second model that
  answers the same request.
- A personal or a workspace login serves each refused request.

## The End Of A Hold

- The usage record of a 2xx answer ends the hold and charges the answer at
  the list price, as [The meter](./agent-usage.md#the-meter) says, to the
  credits that the hold took, at the time of its request's start:
  - A trial hold's answer spends the payer's trial credit, also when the
    workspace is on Team by then.
  - A pool hold's answer takes the pool and the overage room of the Team
    period in which its request started, also after that period ended or
    the workspace returned to Free. It takes at least the pool's credits and
    the overage limit that its hold counted, so fewer Editor seats or a lower
    limit do not take back what a running request counted. Editor seats
    added since also pay, and so does a higher limit while the period is
    still the subscription's current one. The overage stop of a workspace
    delete ends its overage room, as it ends all new overage.
- Decision: an answer charges the credits that its hold took, rather than the
  credits of the moment when it ends. Reason: the holds bound the requests
  that run at once only when each answer charges what its hold counted. A
  plan change, a period end, a lower limit or a removed seat would otherwise
  move an answer to other credits, and Mokly would absorb the rest. Cost:
  the overage of an answer that ends after the send cutoff of its period's
  invoice misses that invoice, and Mokly absorbs it, as
  [Billing the overage](./agent-usage.md#billing-the-overage) says.
- A delete of the project or of the workspace keeps the hold, so that the
  usage record of a late answer still finds it. After a delete of the
  project, the answer is charged as above. After a delete of the workspace,
  a trial hold keeps counting against the payer's trial credit, and its
  answer spends that credit with no entry in the usage ledger, because the
  delete removed the workspace's ledger. Mokly absorbs the answer of a pool
  hold. Reason: a trial credit pays in each Free workspace of the payer, so a
  delete must not free it while the payer's requests run.
- A failed answer, and a request that ends with no answer, end the hold and
  charge nothing.
- A hold that no answer ends stops counting 2 hours after its request starts.
  Reason: 2 hours covers the longest model answer, so a lost answer never
  keeps a payer's credits for good.
- Mokly keeps no text of a request.
