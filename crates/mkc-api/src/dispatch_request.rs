//! Bounded request data passed to the blocking dispatcher.

use std::collections::HashMap;

use crate::error::ApiError;
use crate::operation::Operation;

pub(crate) struct Request {
    pub(crate) operation: Operation,
    pub(crate) params: HashMap<String, String>,
    pub(crate) body: Vec<u8>,
    /// Agent operations report this failure after authentication and CSRF.
    pub(crate) body_error: Option<ApiError>,
    pub(crate) credential: Option<String>,
    pub(crate) bearer: Option<String>,
    pub(crate) csrf: Option<String>,
    pub(crate) origin: Option<String>,
    pub(crate) peer: String,
    pub(crate) query: String,
    pub(crate) mutating: bool,
    pub(crate) webhook: Option<WebhookHeaders>,
    pub(crate) billing_signature: Option<String>,
}

pub(crate) struct WebhookHeaders {
    pub(crate) delivery_id: String,
    pub(crate) event: String,
    pub(crate) signature: String,
}
