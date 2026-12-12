//! Bounded request data passed to the blocking dispatcher.

use std::collections::HashMap;
use std::result;

use crate::error::ApiError;
use crate::operation::Operation;
use crate::request_headers::InvalidBearer;

pub(crate) struct Request {
    pub(crate) operation: Operation,
    pub(crate) params: HashMap<String, String>,
    pub(crate) body: Vec<u8>,
    /// Agent operations report this failure after authentication and CSRF.
    pub(crate) body_error: Option<ApiError>,
    pub(crate) credential: Option<String>,
    /// The bearer parse result, checked after the operation's availability gate.
    pub(crate) authorization: result::Result<Option<String>, InvalidBearer>,
    pub(crate) csrf: Option<String>,
    pub(crate) origin: Option<String>,
    pub(crate) peer: String,
    pub(crate) query: String,
    pub(crate) mutating: bool,
    pub(crate) webhook: Option<WebhookHeaders>,
    pub(crate) billing_signature: Option<String>,
}

impl Request {
    /// Read the bearer after the dispatcher checks the credential headers.
    pub(crate) fn bearer(&self) -> Option<&str> {
        self.authorization.as_ref().ok()?.as_deref()
    }
}

pub(crate) struct WebhookHeaders {
    pub(crate) delivery_id: String,
    pub(crate) event: String,
    pub(crate) signature: String,
}
