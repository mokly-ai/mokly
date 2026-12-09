# Agent Credit Holds

Status: No turn runs on Mokly credits yet. The [turns milestone](../../../plans/agents-panel.md#milestone-11-turns) starts the turns, and stops a turn whose Mokly credits are spent. The follow-up items [Credit changes let held answers pass the credits](../../../plans/follow-ups/running-holds-leave-their-credits.md) and [A workspace delete drops its running holds](../../../plans/follow-ups/workspace-delete-drops-running-holds.md) decide how the bound holds when the credits change or the workspace is deleted while requests run.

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
- A hold keeps the whole largest cost of its request. A request starts only
  while the payer's other holds leave a Mokly credit. So the requests that
  run at once for one payer pass the payer's credits by less than the
  largest cost of one request, in any order of starts and ends.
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

- The usage record of a 2xx answer charges the payer that the hold names and
  ends the hold, as [The meter](./agent-usage.md#the-meter) says. So an answer
  that ends after its project was deleted is still charged.
- A failed answer, and a request that ends with no answer, end the hold and
  charge nothing.
- A hold that no answer ends stops counting 2 hours after its request starts.
  Reason: 2 hours covers the longest model answer, so a lost answer never
  keeps a payer's credits for good.
- Mokly keeps no text of a request.
