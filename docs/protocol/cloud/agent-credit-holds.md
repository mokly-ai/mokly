# Agent Credit Holds

Mokly holds the largest cost of each model request of a turn on Mokly credits
before the [model gateway](./model-gateway.md) forwards it. This page owns
the holds: what a hold takes, when the gateway refuses a request, and when a
hold ends. [Agent usage](./agent-usage.md) owns the pools, the meter and the
payer of a turn, and the agent-runner
[request hooks](https://github.com/Firna-AI/agent-runner/blob/e880eb4587c0498f5a0045af76ba01f549b31963/docs/request-hooks.md)
page owns the gateway's calls at the start and the end of each request.

## Terms

- **Hold:** an amount of a payer's Mokly credits that one running request
  takes, until its answer ends.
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
  inline data of its images. Each image adds a fixed number of tokens,
  whatever its data, and each request adds a fixed number of tokens for the
  prompts that the provider adds. Reason: each token of text takes at least
  one byte, and the provider gives one image at most a fixed number of
  tokens.
- On Team, a hold takes the workspace's Mokly credits and overage room. On
  Free, it takes the payer's trial credit, in each Free workspace of the
  payer.
- A hold takes at most the Mokly credits that are left after the payer's
  other holds. So the requests that run at once for one payer pass the
  payer's credits by at most one request.
- Decision: a hold before each request, rather than a check of the credits
  alone, because code in the sandbox can start many requests at once, and
  each of them would pass the check.

## Refusals

- When the payer's Mokly credits are spent, the gateway refuses each request
  of the turn, its token counts and its Git credential requests included, and
  the API stops the turn, as [Agent usage](./agent-usage.md#spent-pools)
  says. Such a request takes no hold.
- When the payer's other holds take each Mokly credit that is left, the
  gateway refuses the request as a request that must wait. The agent sends it
  again later, and the turn goes on. Decision: the request waits, rather than
  the turn stopping, because a held credit comes back when its request ends.
- On Mokly credits, the gateway refuses a request whose cost its body does not
  bound: a PDF, a document from a URL or a file, a tool that the provider
  runs, an MCP server that the provider calls, a container, and a body that is
  not a readable Claude message request. A personal or a workspace login
  serves such a request. Decision: a refusal, rather than a hold of the
  model's whole context, because the provider adds input or fees that no hold
  can bound, and the agent of a session uses none of them.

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
