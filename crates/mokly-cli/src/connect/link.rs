//! Keep one link token across dials and order the normal close.

use std::sync::Arc;
use std::time::Duration;

use mokly_link::machine::{DialError, LinkCloser, Machine, StatusBoard};
use mokly_link::socket::{CloseCode, LinkEnd, Socket};
use mokly_link::wire::exchange::AcceptedExchange;
use tokio_util::sync::CancellationToken;

use crate::redaction::Message;

use super::backoff::{Backoff, Retry};
use super::handler::Handler;
use super::lines::Lines;
use super::runner::channel::ChannelSlot;
use super::serve::supervisor::ServeAddress;
use super::stop::Stop;

const DIAL_LIMIT: Duration = Duration::from_secs(30);

pub(super) struct Link<'a> {
    pub(super) machine: &'a dyn Machine,
    pub(super) board: &'a StatusBoard,
    pub(super) address: &'a ServeAddress,
    pub(super) lines: Lines<'a>,
    pub(super) stop: &'a Stop,
    pub(super) session_stop: &'a CancellationToken,
    pub(super) serve_done: &'a CancellationToken,
    pub(super) runner: Arc<ChannelSlot>,
}

impl Link<'_> {
    pub(super) async fn run(
        &self,
        answer: &AcceptedExchange,
        mut backoff: Backoff,
        retry: &Retry<'_>,
    ) {
        let stop = &self.stop.requested;
        while !stop.is_cancelled() {
            let dial = tokio::time::timeout(DIAL_LIMIT, self.machine.dial(&answer.target));
            let Some(dial) = stop.run_until_cancelled(dial).await else {
                break;
            };
            let retry_after = match dial {
                Ok(Ok(socket)) => {
                    backoff.reset();
                    self.lines.linked(answer.viewer_url.as_str());
                    let end = self.serve(socket).await;
                    self.runner.clear();
                    match end {
                        None => return,
                        Some(LinkEnd::PeerClosed(close))
                            if matches!(close.code, CloseCode::ENDED | CloseCode::REPLACED) =>
                        {
                            self.ended(Message::new().input(&close.reason));
                            return;
                        }
                        Some(_) => None,
                    }
                }
                Ok(Err(DialError::TokenRejected)) => {
                    self.ended(Message::from("token not accepted"));
                    return;
                }
                Ok(Err(DialError::Unavailable { retry_after, .. })) => retry_after,
                Err(_) => None,
            };
            if stop
                .run_until_cancelled(retry.wait(&mut backoff, retry_after))
                .await
                .is_none()
            {
                break;
            }
        }
        self.goodbye();
    }

    async fn serve(&self, socket: Box<dyn Socket>) -> Option<LinkEnd> {
        let closer = LinkCloser::new();
        let active = CancellationToken::new();
        let _socket_offers = active.clone().drop_guard();
        let handler = Arc::new(Handler::new(
            self.address.clone(),
            self.runner.clone(),
            active,
        ));
        let mut link = self
            .machine
            .serve(socket, handler, self.board.clone(), closer.clone());
        tokio::select! {
            biased;
            _ = self.stop.requested.cancelled() => self.goodbye(),
            end = &mut link => return Some(end),
        }
        tokio::select! {
            _ = self.serve_done.cancelled() => {
                closer.close();
                link.await;
            }
            _ = &mut link => {}
        }
        None
    }

    fn goodbye(&self) {
        self.board.goodbye();
        self.session_stop.cancel();
    }

    /// Print the end with its reason, input or a fixed cause, and end the session.
    fn ended(&self, reason: Message) {
        self.lines.ended(reason);
        self.session_stop.cancel();
    }
}
