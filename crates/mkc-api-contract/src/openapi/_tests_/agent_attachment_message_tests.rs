//! Client messages of the attachment upload refusals.

#![allow(clippy::unwrap_used)]

use std::collections::{BTreeMap, BTreeSet};
use std::io::Error;

use mkc_domain::values::Plan;

use crate::error::ApiError;
use crate::error_data::PlanRequired;
use crate::operation::Operation;
use crate::test_support::response_validation::document;
use crate::upload_error::UploadError;

use super::agent_attachment_tests::UPLOAD_PATH;

#[test]
fn attachment_upload_gives_a_message_for_each_reason_without_publication_terms() {
    let declared: BTreeSet<_> = document()["paths"][UPLOAD_PATH]["post"]["x-reasons"]
        .as_array()
        .unwrap()
        .iter()
        .map(|reason| reason.as_str().unwrap().to_owned())
        .collect();
    let messages: BTreeMap<_, _> = [
        ApiError::CsrfRejected,
        ApiError::internal(Error::other("attachment storage failed")),
        ApiError::NotFound,
        ApiError::PayloadTooLarge,
        ApiError::PermissionDenied,
        ApiError::PlanRequired(PlanRequired {
            required_plan: Plan::Team,
            feature: "private-projects".to_owned(),
        }),
        ApiError::ScopeMissing,
        ApiError::SessionExpired,
        ApiError::Unauthenticated,
        ApiError::Upload(UploadError::Timeout),
        ApiError::Upload(UploadError::Unavailable),
        ApiError::ValidationFailed,
    ]
    .into_iter()
    .map(|error| {
        let error = Operation::UploadAgentAttachment.rpc_error(error);
        (error.reason().to_owned(), error.message().to_owned())
    })
    .collect();
    assert_eq!(messages.keys().cloned().collect::<BTreeSet<_>>(), declared);

    for (reason, message) in &messages {
        let lower = message.to_ascii_lowercase();
        assert!(
            !["publish", "publication", "catalogue"]
                .iter()
                .any(|word| lower.contains(word)),
            "{reason}: {message}"
        );
    }
    assert_eq!(
        messages["payload-too-large"],
        "Choose a file of 64 MB or less."
    );
    assert_eq!(messages["upload-timeout"], "Try the upload again.");
    assert_eq!(
        messages["upload-unavailable"],
        "Try the upload again shortly."
    );
}
