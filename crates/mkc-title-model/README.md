# mkc-title-model

The session title model of Mokly Cloud. The crate holds the `TitleModel`
contract, its adapter on Anthropic's Messages API, and the text rules of a
session title. The title worker of `mkc-api` depends on it: the worker asks the
model once for each try, and it writes the fallback title when the model fails
or refuses, or when no title key is set. Build the model at the API composition
root from the `MKC_TITLE_KEY` setting, and give it to the worker as
`Arc<dyn TitleModel>`. No other part of Mokly Cloud calls this crate.

## Responsibilities

Send one title call for a session's first message, turn the answer into a title
or a refusal, say whether a failed call can try again, and apply the two title
rules: the cleanup of a model's answer and the fallback title from the first
message.

## What This Crate Does

`AnthropicFactory` builds the blocking `reqwest` adapter. Each call sends
`POST /v1/messages` with the headers `x-api-key`,
`anthropic-version: 2026-10-21` and `content-type: application/json`. The body
asks `claude-haiku-5-5` for at most 64 tokens, with thinking off and low effort,
and holds a fixed system text and the first 4,000 Unicode scalar values of the
first message. It sets no sampling field. Each try has one time limit, from the
connection to the end of the answer. The adapter follows no redirect, and it
never tries again by itself.

An answer joins its `text` blocks in order and skips the other blocks.
`stop_reason: "refusal"` gives `Answer::Refusal` with the category of
`stop_details`. Else the title is the first line with text of the answer
(`answer_title`), and an answer with no such line is `Error::Empty`.
`Error::can_retry` is true for a timeout, a failed connection, an empty answer,
and HTTP 408, 409, 429 and 500 to 599. `Error::retry_after` gives the seconds of
a `retry-after` header that holds a number. Every other failure ends the tries.

`fallback_title` gives the first line with text of the first message. Both
rules make each run of white space one space, trim the line, and cut it to 60
Unicode scalar values with no ellipsis. A control character that is not white
space becomes U+FFFD, because a Postgres text value holds no NUL.

The key goes only into the `x-api-key` header, which is marked sensitive, so no
`Debug` output shows it. No error holds the key or the text of the first
message.

## Quick Start

```rust
use std::sync::Arc;

use mkc_title_model::anthropic::{
    ANTHROPIC_ORIGIN, AnthropicFactory, TRY_LIMIT, TitleModelFactory,
};
use mkc_title_model::model::{Answer, Result, TitleModel};
use mkc_title_model::text::fallback_title;

/// One try for a session's title, with the first line of the message as the fallback.
fn one_try(key: &str, first_message: &str) -> Result<Option<String>> {
    let model: Arc<dyn TitleModel> = AnthropicFactory.build(ANTHROPIC_ORIGIN, key, TRY_LIMIT)?;
    Ok(match model.title(first_message) {
        Ok(Answer::Title(title)) => Some(title),
        Ok(Answer::Refusal(_)) | Err(_) => fallback_title(first_message),
    })
}
```

## Development

```sh
cargo nextest run -p mkc-title-model
cargo clippy -p mkc-title-model --all-targets -- -D warnings
```

The adapter tests drive the real transport against a loopback `tiny_http`
server, so the suite needs no Anthropic account and no network.

### Key Code

- [model.rs](./src/model.rs) — `TitleModel`, the answer type `Answer`, and `Error` with `can_retry` and `retry_after`.
- [anthropic.rs](./src/anthropic.rs) — `TitleModelFactory`, `AnthropicFactory`, `ANTHROPIC_ORIGIN`, `TRY_LIMIT`, and the blocking HTTP adapter.
- [wire.rs](./src/wire.rs) — the request body of a title call, and the parts of an answer that a title reads.
- [text.rs](./src/text.rs) — `answer_title`, `fallback_title` and `TITLE_LIMIT`.

### Related Docs

- [Agent sessions: names and tabs](../../docs/protocol/cloud/agent-sessions-names-and-tabs.md#session-titles) — the title rules, the fallback, and who pays for a title.
- [Environments](../../docs/ops/environment.md) — the `MKC_TITLE_KEY` setting.
- [Architecture](../../docs/architecture/cloud.md) — the components, their boundaries, and the data flows this crate takes part in.
