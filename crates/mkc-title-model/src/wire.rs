//! The JSON of the Messages API that a title call sends and reads.

use serde::{Deserialize, Serialize};

use crate::model::{Answer, Error, Result};
use crate::text::{answer_title, prompt_text};

/// The model that names sessions.
const MODEL: &str = "claude-haiku-5-5";

/// The most tokens of a title answer.
const MAX_TOKENS: u32 = 64;

/// The fixed system text of every title call.
pub(crate) const SYSTEM: &str = "Name the task in the user's message in three to five plain \
words. Answer with the name only, with no quotes and no explanation.";

/// The body of one title call. It sets no sampling field.
#[derive(Serialize)]
pub(crate) struct Request<'a> {
    model: &'static str,
    max_tokens: u32,
    thinking: Thinking,
    output_config: OutputConfig,
    system: &'static str,
    messages: [Message<'a>; 1],
}

#[derive(Serialize)]
struct Thinking {
    #[serde(rename = "type")]
    kind: &'static str,
}

#[derive(Serialize)]
struct OutputConfig {
    effort: &'static str,
}

#[derive(Serialize)]
struct Message<'a> {
    role: &'static str,
    content: &'a str,
}

impl<'a> Request<'a> {
    /// The call that names a session from the first characters of its first message.
    pub(crate) fn new(message: &'a str) -> Self {
        Self {
            model: MODEL,
            max_tokens: MAX_TOKENS,
            thinking: Thinking { kind: "disabled" },
            output_config: OutputConfig { effort: "low" },
            system: SYSTEM,
            messages: [Message {
                role: "user",
                content: prompt_text(message),
            }],
        }
    }
}

/// The parts of a Messages API answer that a title reads.
#[derive(Deserialize)]
pub(crate) struct Reply {
    #[serde(default)]
    content: Vec<Block>,
    #[serde(default)]
    stop_reason: Option<StopReason>,
    #[serde(default)]
    stop_details: Option<StopDetails>,
}

#[derive(Deserialize)]
#[serde(tag = "type", rename_all = "snake_case")]
enum Block {
    Text {
        text: String,
    },
    #[serde(other)]
    Other,
}

#[derive(Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
enum StopReason {
    Refusal,
    #[serde(other)]
    Other,
}

#[derive(Deserialize)]
struct StopDetails {
    #[serde(default)]
    category: Option<String>,
}

impl Reply {
    /// A refusal, or the title in the text blocks joined in order. An answer with no line of
    /// text is a failed call that can try again.
    pub(crate) fn answer(self) -> Result<Answer> {
        if self.stop_reason == Some(StopReason::Refusal) {
            return Ok(Answer::Refusal(
                self.stop_details.and_then(|details| details.category),
            ));
        }
        let text: String = self
            .content
            .into_iter()
            .filter_map(|block| match block {
                Block::Text { text } => Some(text),
                Block::Other => None,
            })
            .collect();
        match answer_title(&text) {
            Some(title) => Ok(Answer::Title(title)),
            None => Err(Error::Empty),
        }
    }
}
