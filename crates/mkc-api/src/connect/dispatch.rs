//! Dispatch the public code exchange on the API's blocking pool.

use crate::dispatch::{ApiDispatcher, Request};
use crate::error::Result;
use crate::payload::{Payload, Reply};

impl ApiDispatcher {
    /// Exchange the request body from the selected peer for a link grant.
    pub(crate) fn exchange_connect_code(&self, request: &Request) -> Result<Reply> {
        let grant = self.connect.exchange(&request.body, &request.peer)?;
        Ok(Reply::ok(Payload::ConnectLinkGrant(grant)))
    }
}
