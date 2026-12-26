//! A rendered parse result that can report the same diagnostics on every use.

use std::borrow::Cow;

use mokly_model::catalogue::SourceLocation;
use mokly_model::message_text::MessageText;

use crate::diagnostic_code::Code;
use crate::error::{HtmlError, Result, invalid};
use crate::tree::Node;

pub(crate) struct ParsedBody {
    pub(crate) outcome: std::result::Result<Vec<Node>, ParseIssue>,
    pub(crate) repairs: Vec<ParseRepair>,
}

impl ParsedBody {
    /// Replay parser traces and give composition its own tree or authoring error.
    pub(crate) fn read(&self) -> Result<Vec<Node>> {
        for repair in &self.repairs {
            repair.trace();
        }
        Ok(self.outcome.clone()?)
    }
}

#[derive(Clone, Debug)]
pub(crate) struct ParseIssue {
    pub(crate) code: Code,
    pub(crate) message: MessageText,
    pub(crate) location: Option<SourceLocation>,
}

impl ParseIssue {
    pub(crate) fn new(code: Code, message: impl Into<MessageText>) -> Self {
        Self {
            code,
            message: message.into(),
            location: None,
        }
    }

    pub(crate) fn at(mut self, location: SourceLocation) -> Self {
        self.location = Some(location);
        self
    }
}

impl From<ParseIssue> for HtmlError {
    fn from(issue: ParseIssue) -> Self {
        let error = invalid(issue.code, issue.message);
        match issue.location {
            Some(location) => error.at(location),
            None => error,
        }
    }
}

pub(crate) struct ParseRepair {
    pub(crate) location: Option<SourceLocation>,
    pub(crate) message: Cow<'static, str>,
}

impl ParseRepair {
    fn trace(&self) {
        let message = &self.message;
        if let Some(location) = &self.location {
            tracing::trace!(
                target: "mokly_html::source_locations",
                path = location.path,
                line = location.line,
                column = location.column,
                %message,
                "HTML5 tree repair"
            );
        } else {
            tracing::trace!(target: "mokly_html::html_sink", %message, "HTML5 tree repair");
        }
    }
}
