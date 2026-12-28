//! Exact read receipts accompany policy decisions and parsed reference edges.

use mokly_catalogue::diagnostic::{Warning, WarningSubject};
use mokly_model::fixed;
use mokly_model::fixed::Fixed;
use mokly_model::material::digest;
use mokly_model::message_text::MessageText;
use mokly_source_interface::error::SourceError;

use crate::closure::{Closure, Walker};
use crate::closure_prefetch;
use crate::error::{GraphError, Result, invalid};
use crate::head_validation::{
    ValidationRead, ValidationRecorder, public_identity, resource_identity,
};
use crate::public_denial::PublicDenial;
use crate::reference_index::ReferenceEdge;

/// The heading of a list of invalid links and resources and the start of its
/// one item. The line feed is structural, so it stays fixed.
const LINKS_INVALID: Fixed = fixed!("document links and resources are invalid:\n- ");

pub(crate) fn read(
    walker: &Walker,
    route: &str,
    target: &str,
    reference: &str,
    recorder: &dyn ValidationRecorder,
    result: &mut Closure,
) -> Result<Option<Vec<ReferenceEdge>>> {
    let (kind, bytes) = if let Some(generated) = target.strip_prefix("static/mokly-generated/") {
        if let Some(edges) = walker.index.get_identified(target) {
            recorder.content(ValidationRead::GeneratedContent, target, edges.identity);
            return Ok(Some(edges.references));
        }
        if generated.starts_with("assets/") {
            if !walker.generated.contains_resource(generated)? {
                return Err(missing(route, reference));
            }
            return Ok(Some(Vec::new()));
        }
        (
            ValidationRead::GeneratedContent,
            walker
                .generated
                .resource(generated)?
                .ok_or_else(|| missing(route, reference))?,
        )
    } else {
        let path = target
            .strip_prefix("static/")
            .ok_or_else(|| missing(route, reference))?;
        let decision = walker.policy.check(path);
        recorder.content(
            ValidationRead::PublicTarget,
            target,
            public_identity(&decision),
        );
        let file = match decision {
            Ok(file) => file,
            Err(PublicDenial::Missing) => return Err(missing(route, reference)),
            Err(reason) => {
                return Err(invalid(
                    route,
                    MessageText::from(LINKS_INVALID)
                        .input(route)
                        .fixed(fixed!(": protected target "))
                        .input(reference)
                        .fixed(fixed!(": "))
                        .append(reason.reason()),
                ));
            }
        };
        result.files.insert(path.into());
        if let Some(edges) = walker.index.get_identified(target) {
            recorder.content(ValidationRead::StaticContent, target, edges.identity);
            return Ok(Some(edges.references));
        }
        if !target.ends_with(".css") && !target.ends_with(".html") && !target.ends_with(".htm") {
            let value = match walker.tree.digest(&file.absolute) {
                Ok(value) => value,
                Err(SourceError::Unavailable { message, .. }) => {
                    recorder.content(ValidationRead::StaticContent, target, None);
                    unavailable(result, path, target, message);
                    return Ok(None);
                }
                Err(_) => return Err(missing(route, reference)),
            };
            let identity = resource_identity(Some(&value));
            let edges = walker.index.parse_identified(target, &[], identity)?;
            recorder.content(ValidationRead::StaticContent, target, edges.identity);
            return Ok(Some(edges.references));
        }
        let bytes = match walker.tree.read_public(&file.absolute) {
            Ok(bytes) => bytes,
            Err(SourceError::Unavailable { message, .. }) => {
                recorder.content(ValidationRead::StaticContent, target, None);
                unavailable(result, path, target, message);
                return Ok(None);
            }
            Err(_) => return Err(missing(route, reference)),
        };
        (ValidationRead::StaticContent, bytes)
    };
    let identity = resource_identity(Some(&digest(&bytes)));
    let edges = walker.index.parse_identified(target, &bytes, identity)?;
    recorder.content(kind, target, edges.identity);
    closure_prefetch::edges(walker, target, &edges.references)?;
    Ok(Some(edges.references))
}

fn unavailable(result: &mut Closure, path: &str, target: &str, message: String) {
    result.files.remove(path);
    result.warnings.push(Warning {
        code: "base-conversion",
        subject: WarningSubject::Route(target.into()),
        message: MessageText::new().input(message),
    });
}

/// A link or resource whose target is absent: the route and the reference
/// are input.
fn missing(route: &str, reference: &str) -> GraphError {
    invalid(
        route,
        MessageText::from(LINKS_INVALID)
            .input(route)
            .fixed(fixed!(": missing target "))
            .input(reference),
    )
}

#[cfg(test)]
#[path = "_tests_/validation_receipt_tests.rs"]
mod validation_receipt_tests;
