//! Route the machine's HTTP/2 requests and hold its single-channel slots.

use std::pin::Pin;
use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};
use std::task::{Context, Poll};

use bytes::Bytes;
use http::header::{CONTENT_TYPE, HeaderValue};
use http::{Method, Request, Response, StatusCode};
use http_body::{Body, Frame};
use http_body_util::BodyExt;
use hyper::body::Incoming;

use crate::channel::{BodyError, LinkBody, RunnerChannel, empty_body, incoming_body, runner_body};

use super::serve::MachineHandler;
use super::status::{StatusBoard, StatusSlot};

pub(super) struct Router {
    handler: Arc<dyn MachineHandler>,
    board: StatusBoard,
    runner: Arc<AtomicBool>,
    status: StatusSlot,
}

impl Router {
    pub(super) fn new(handler: Arc<dyn MachineHandler>, board: StatusBoard) -> Self {
        Self {
            handler,
            board,
            runner: Arc::default(),
            status: StatusSlot::default(),
        }
    }

    pub(super) async fn route(&self, request: Request<Incoming>) -> Response<LinkBody> {
        let authority = request
            .uri()
            .authority()
            .map(|authority| authority.as_str());
        let Some(channel) = authority.and_then(Channel::parse) else {
            return empty_response(StatusCode::MISDIRECTED_REQUEST);
        };
        if request.method() == Method::CONNECT {
            return empty_response(StatusCode::METHOD_NOT_ALLOWED);
        }
        match channel {
            Channel::Runner => self.runner(request.into_body()),
            Channel::Status => self.status(),
            Channel::Serve => self.handler.screen(request.map(incoming_body)).await,
        }
    }

    pub(super) async fn drain_status(&self) {
        if let Some(queue) = self.status.current() {
            queue.drain().await;
        }
    }

    fn runner(&self, body: Incoming) -> Response<LinkBody> {
        let Some(lease) = RunnerLease::acquire(&self.runner) else {
            return empty_response(StatusCode::CONFLICT);
        };
        let (writer, output) = runner_body();
        let channel = RunnerChannel::new(incoming_body(body), writer);
        self.handler.runner(channel);
        Response::new(
            RunnerBody {
                output,
                lease: Some(lease),
            }
            .boxed_unsync(),
        )
    }

    fn status(&self) -> Response<LinkBody> {
        let Some(body) = self.status.open(&self.board) else {
            return empty_response(StatusCode::CONFLICT);
        };
        let mut response = Response::new(body.boxed_unsync());
        response.headers_mut().insert(
            CONTENT_TYPE,
            HeaderValue::from_static("application/x-ndjson"),
        );
        response
    }
}

enum Channel {
    Runner,
    Status,
    Serve,
}

impl Channel {
    fn parse(authority: &str) -> Option<Self> {
        if authority.eq_ignore_ascii_case("runner") {
            Some(Self::Runner)
        } else if authority.eq_ignore_ascii_case("status") {
            Some(Self::Status)
        } else if authority.eq_ignore_ascii_case("serve") {
            Some(Self::Serve)
        } else {
            None
        }
    }
}

fn empty_response(status: StatusCode) -> Response<LinkBody> {
    let mut response = Response::new(empty_body());
    *response.status_mut() = status;
    response
}

struct RunnerLease(Arc<AtomicBool>);

impl RunnerLease {
    fn acquire(slot: &Arc<AtomicBool>) -> Option<Self> {
        if slot.swap(true, Ordering::AcqRel) {
            return None;
        }
        Some(Self(slot.clone()))
    }
}

impl Drop for RunnerLease {
    fn drop(&mut self) {
        self.0.store(false, Ordering::Release);
    }
}

struct RunnerBody {
    output: LinkBody,
    lease: Option<RunnerLease>,
}

impl Body for RunnerBody {
    type Data = Bytes;
    type Error = BodyError;

    fn poll_frame(
        mut self: Pin<&mut Self>,
        cx: &mut Context<'_>,
    ) -> Poll<Option<Result<Frame<Bytes>, BodyError>>> {
        let frame = Pin::new(&mut self.output).poll_frame(cx);
        if matches!(frame, Poll::Ready(None | Some(Err(_)))) {
            self.lease = None;
        }
        frame
    }
}
