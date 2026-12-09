//! Route the machine's HTTP/2 requests and hold its single-channel slots.

use std::sync::Arc;

use http::header::{CONTENT_TYPE, HeaderValue};
use http::{Method, Request, Response, StatusCode};
use http_body_util::BodyExt;
use hyper::body::Incoming;

use crate::channel::{empty_body, incoming_body};

use super::body::{ServerBody, server_body};
use super::runner::RunnerSlot;

use super::serve::MachineHandler;
use super::status::{StatusBoard, StatusSlot};

pub(super) struct Router {
    handler: Arc<dyn MachineHandler>,
    board: StatusBoard,
    runner: RunnerSlot,
    status: StatusSlot,
}

impl Router {
    pub(super) fn new(handler: Arc<dyn MachineHandler>, board: StatusBoard) -> Self {
        Self {
            handler,
            board,
            runner: RunnerSlot::default(),
            status: StatusSlot::default(),
        }
    }

    pub(super) async fn route(&self, request: Request<Incoming>) -> Response<ServerBody> {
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
            Channel::Serve => self
                .handler
                .screen(request.map(incoming_body))
                .await
                .map(server_body),
        }
    }

    pub(super) async fn close_status(&self) {
        self.board.goodbye();
        if let Some(queue) = self.status.current() {
            queue.drain().await;
        }
    }

    fn runner(&self, body: Incoming) -> Response<ServerBody> {
        let Some((channel, output)) = self.runner.open(body) else {
            return empty_response(StatusCode::CONFLICT);
        };
        self.handler.runner(channel);
        Response::new(server_body(output))
    }

    fn status(&self) -> Response<ServerBody> {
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

fn empty_response(status: StatusCode) -> Response<ServerBody> {
    let mut response = Response::new(server_body(empty_body()));
    *response.status_mut() = status;
    response
}
