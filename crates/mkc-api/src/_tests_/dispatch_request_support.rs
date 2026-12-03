//! Build synthetic dispatcher requests for the operation precedence tests.

use std::collections::HashMap;

use crate::dispatch::{Request, WebhookHeaders};
use crate::operation::Operation;

pub(super) fn request(
    operation: Operation,
    body: Vec<u8>,
    origin: Option<&str>,
    csrf: Option<&str>,
) -> Request {
    Request {
        operation,
        params: HashMap::new(),
        body,
        body_error: None,
        credential: Some("session".to_owned()),
        csrf: csrf.map(str::to_owned),
        origin: origin.map(str::to_owned),
        peer: "127.0.0.1".to_owned(),
        query: String::new(),
        mutating: true,
        webhook: Some(WebhookHeaders {
            delivery_id: "delivery".to_owned(),
            event: "push".to_owned(),
            signature: "sha256=signature".to_owned(),
        }),
        billing_signature: None,
    }
}
