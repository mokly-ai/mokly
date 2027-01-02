//! Explicit historical validation and runtime failure policy.

use std::error::Error as StdError;
use std::path::Path;

use mokly_catalogue::error::CatalogueError;
use mokly_compare::error::Error;
use mokly_css::error::CssError;
use mokly_graph::error::GraphError;
use mokly_html::error::HtmlError;
use mokly_model::fixed;
use mokly_model::fixed::Fixed;
use mokly_model::runtime_diagnostic::RuntimeCode;
use mokly_source_interface::error::SourceError;

use crate::codes::Code;

const VALIDATION: Fixed = fixed!("base validation failed");
pub(crate) const CHANGED: Fixed = fixed!("base file changed during the build");

pub(crate) fn unavailable(error: &Error) -> Option<Fixed> {
    match error {
        Error::Base { source, .. } => unavailable(source),
        Error::Git {
            source: mokly_git::error::Error::Conversion { .. },
        } => Some(fixed!("base resource unavailable")),
        Error::Catalogue { source } => match source {
            CatalogueError::Runtime { source, .. } => runtime(source.code),
            CatalogueError::Internal(source) => base_changed(source).map(|_| CHANGED),
            CatalogueError::Config(_)
            | CatalogueError::ConfigMissing { .. }
            | CatalogueError::Invalid { .. } => Some(VALIDATION),
        },
        Error::Graph { source } => graph(source),
        _ => None,
    }
}

fn runtime(code: RuntimeCode) -> Option<Fixed> {
    match code {
        RuntimeCode::Cancelled | RuntimeCode::Protocol => None,
        RuntimeCode::Timeout => Some(fixed!("base runtime timed out")),
        RuntimeCode::Unavailable => Some(fixed!("base runtime unavailable")),
        RuntimeCode::Version => Some(fixed!("base runtime version mismatch")),
        RuntimeCode::Configuration
        | RuntimeCode::Build
        | RuntimeCode::Bundle
        | RuntimeCode::Render => Some(VALIDATION),
    }
}

fn graph(error: &GraphError) -> Option<Fixed> {
    match error {
        GraphError::Runtime { source } => runtime(source.code),
        GraphError::Document { source, .. } => graph(source),
        GraphError::Attempt { failures, .. } => {
            if failures.is_empty() {
                return None;
            }
            let mut reason = VALIDATION;
            for failure in failures {
                let next = graph(failure)?;
                if next != VALIDATION {
                    reason = next;
                }
            }
            Some(reason)
        }
        GraphError::Internal(source) => base_changed(source).map(|_| CHANGED),
        GraphError::InputsChanged { .. } => None,
        GraphError::Html { source } => html(source),
        GraphError::Css { source } => css(source),
        GraphError::Invalid { .. } | GraphError::ResourceUnavailable { .. } => Some(VALIDATION),
    }
}

pub(crate) fn failure_code(error: &GraphError) -> Code {
    match error {
        GraphError::Runtime { .. }
        | GraphError::Css {
            source: CssError::Runtime { .. },
        } => Code::BuildInvalid,
        GraphError::Html { source } if source.runtime_diagnostic().is_some() => Code::BuildInvalid,
        GraphError::Document { source, .. } => failure_code(source),
        GraphError::Attempt { failures, .. } => failures
            .iter()
            .find(|failure| graph(failure).is_none())
            .map_or(Code::ReviewInvalid, failure_code),
        _ => Code::ReviewInvalid,
    }
}

/// The file of the base copy whose change caused an internal failure.
pub(crate) fn base_changed<'a>(error: &'a (dyn StdError + 'static)) -> Option<&'a Path> {
    let mut cause = Some(error);
    while let Some(error) = cause {
        if let Some(SourceError::BaseChanged { path }) = error.downcast_ref() {
            return Some(path);
        }
        cause = error.source();
    }
    None
}

fn css(error: &CssError) -> Option<Fixed> {
    match error {
        CssError::Repairable { source, .. } => css(source),
        CssError::Runtime { source } => runtime(source.code),
        CssError::Internal(source) => base_changed(source).map(|_| CHANGED),
        CssError::RootRoute { .. }
        | CssError::Import { .. }
        | CssError::WorkspaceImport { .. }
        | CssError::Asset { .. }
        | CssError::Transform { .. }
        | CssError::PostcssUnavailable { .. } => Some(VALIDATION),
    }
}

fn html(error: &HtmlError) -> Option<Fixed> {
    match error {
        HtmlError::Runtime { source } => runtime(source.code),
        HtmlError::Internal(source) => base_changed(source).map(|_| CHANGED),
        HtmlError::Route { source, .. }
        | HtmlError::Located { source, .. }
        | HtmlError::Attempt { source, .. } => html(source),
        HtmlError::Invalid { .. }
        | HtmlError::Props { .. }
        | HtmlError::FragmentUnavailable { .. } => Some(VALIDATION),
    }
}

#[cfg(test)]
#[path = "_tests_/changes_policy_tests.rs"]
mod changes_policy_tests;
