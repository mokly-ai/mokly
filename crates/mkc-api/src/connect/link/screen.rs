//! Route a screen request to a local socket or to its owning replica.

use axum::http::{Response, Uri};
use mkc_session_host::error::ScreenError;
use mkc_session_host::screen_request::ScreenRequest;
use mokly_link::channel::LinkBody;
use mokly_link::host::{ChannelError, HostLink};
use uuid::Uuid;

use super::State;

impl State {
    /// Use a local socket when present, even before its claim is stored.
    pub(super) async fn screen(
        &self,
        link_id: Uuid,
        request: ScreenRequest,
    ) -> Result<Response<LinkBody>, ScreenError> {
        if let Some(link) = self.registry.get(link_id) {
            return send_to_link(link.as_ref(), request).await;
        }
        let route = match self
            .query("find connect screen route", move |records| {
                records.route(link_id)
            })
            .await
        {
            Ok(route) => route.ok_or(ScreenError::Offline)?,
            Err(error) => {
                tracing::warn!(%link_id, ?error, "read connect screen route failed");
                return Err(ScreenError::Failed);
            }
        };
        if route.replica_id == self.replica_id {
            return Err(ScreenError::NotHeld);
        }
        let address = route.address.ok_or(ScreenError::Unreachable)?;
        self.replica_client.send(address, link_id, request).await
    }

    /// Use only the registry. Internal requests must never be routed again.
    pub(super) async fn screen_local(
        &self,
        link_id: Uuid,
        request: ScreenRequest,
    ) -> Result<Response<LinkBody>, ScreenError> {
        let link = self.registry.get(link_id).ok_or(ScreenError::NotHeld)?;
        send_to_link(link.as_ref(), request).await
    }
}

async fn send_to_link(
    link: &dyn HostLink,
    request: ScreenRequest,
) -> Result<Response<LinkBody>, ScreenError> {
    let target = Uri::from(request.path_and_query().clone());
    match link.screen(request.into_http(target)).await {
        Ok(response) => Ok(response),
        Err(ChannelError::Closed) => Err(ScreenError::Closed),
        Err(ChannelError::Refused { .. } | ChannelError::Http2) => Err(ScreenError::Failed),
    }
}

#[cfg(test)]
#[path = "_tests_/screen_tests.rs"]
mod tests;
