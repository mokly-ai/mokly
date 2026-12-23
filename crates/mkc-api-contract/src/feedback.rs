//! The request that sends feedback by email, and its limits.

use std::fmt::{self, Debug, Formatter};

use serde::de::{Error, SeqAccess, Visitor};
use serde::{Deserialize, Deserializer};
use utoipa::ToSchema;

/// The most characters that a message can hold.
pub const MESSAGE_CHARACTERS: usize = 10_000;
/// The most characters that a page address can hold.
pub const PAGE_CHARACTERS: usize = 2_048;
/// The most files that one message can carry.
pub const ATTACHMENTS: usize = 20;
/// The most decoded bytes that the files of one message can hold together.
pub const ATTACHMENT_BYTES: usize = 7_000_000;

#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Clone, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
#[schema(as = SendFeedback)]
pub struct SendFeedback {
    /// The message, 1 to 10,000 characters after the server trims it.
    #[schema(min_length = 1)]
    pub message: String,
    /// Path and query of the page that the reader sent the message from.
    #[schema(pattern = "^/", max_length = 2_048)]
    pub page: String,
    /// The files of the message, in order, up to 7,000,000 decoded bytes together.
    #[serde(default, deserialize_with = "bounded")]
    #[schema(max_items = 20)]
    pub attachments: Vec<FeedbackAttachment>,
}

#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Clone, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
#[schema(as = FeedbackAttachment)]
pub struct FeedbackAttachment {
    /// File name with one of the extensions png, jpg, jpeg, gif, webp, txt, md or zip.
    #[schema(min_length = 1)]
    pub name: String,
    /// The bytes of the file in standard base64 with padding.
    #[schema(format = Byte, min_length = 1)]
    pub content: String,
}

/// Read at most [`ATTACHMENTS`] files, so a body of many tiny files cannot grow the list.
fn bounded<'de, D: Deserializer<'de>>(
    deserializer: D,
) -> Result<Vec<FeedbackAttachment>, D::Error> {
    struct Files;

    impl<'de> Visitor<'de> for Files {
        type Value = Vec<FeedbackAttachment>;

        fn expecting(&self, formatter: &mut Formatter<'_>) -> fmt::Result {
            write!(formatter, "at most {ATTACHMENTS} files")
        }

        fn visit_seq<A: SeqAccess<'de>>(self, mut files: A) -> Result<Self::Value, A::Error> {
            let mut read = Vec::new();
            while let Some(file) = files.next_element()? {
                if read.len() == ATTACHMENTS {
                    return Err(A::Error::invalid_length(ATTACHMENTS + 1, &self));
                }
                read.push(file);
            }
            Ok(read)
        }
    }

    deserializer.deserialize_seq(Files)
}

impl Debug for SendFeedback {
    fn fmt(&self, formatter: &mut Formatter<'_>) -> fmt::Result {
        formatter
            .debug_struct("SendFeedback")
            .field("attachments", &self.attachments.len())
            .finish_non_exhaustive()
    }
}

impl Debug for FeedbackAttachment {
    fn fmt(&self, formatter: &mut Formatter<'_>) -> fmt::Result {
        formatter
            .debug_struct("FeedbackAttachment")
            .finish_non_exhaustive()
    }
}
