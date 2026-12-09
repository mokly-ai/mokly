//! Handshake policy for a runner on an authenticated link.

use async_trait::async_trait;
use runner_protocol::handshake::Hello;
use runner_protocol::sensitive::SensitiveString;
use runner_receiver::{Acceptance, WelcomeOptions};

pub(super) struct LinkAcceptance;

#[async_trait]
impl Acceptance for LinkAcceptance {
    async fn accept(&self, _: &Hello, _: Option<&SensitiveString>) -> Option<WelcomeOptions> {
        Some(WelcomeOptions::default())
    }
}
