//! Handshake and diagnostic forwarding without real processes.

use std::sync::Arc;

use serde_json::json;
use serde_json::value::to_raw_value;
use unimock::{MockFn, Unimock, matching};

use crate::client::{Client, EventsMock, SidecarClient, TransportMock};
use crate::client_origins::Origins;
use crate::error::{Error, ProtocolError};
use crate::methods::{Call, Empty, Hello};
use crate::wire::{Event, Frame, MethodResult, Request, Response};

#[test]
fn hello_asks_for_marks_and_only_then_for_timings() {
    for enabled in [false, true] {
        let mock = Unimock::new((
            TransportMock::send
                .next_call(matching!(_))
                .answers_arc(Arc::new(move |_, request| {
                    let wire = serde_json::to_value(request).unwrap();
                    assert_eq!(
                        wire["params"],
                        if enabled {
                            json!({"marks":true,"timings":true})
                        } else {
                            json!({"marks":true})
                        }
                    );
                    Ok(())
                })),
            TransportMock::receive
                .next_call(matching!())
                .returns(Ok(Frame::Response(Response::Success {
                    id: 0,
                    result: to_raw_value(&json!({"version":"fixture"})).unwrap(),
                }))),
        ));
        let mut client: Box<dyn SidecarClient> = Box::new(
            Client::new(Box::new(mock.clone()), Box::new(mock), "fixture".into())
                .with_timings(enabled),
        );
        client.handshake().unwrap();
    }
    for value in [json!(null), json!("true"), json!(1)] {
        assert!(
            serde_json::from_value::<Request>(
                json!({"id":0,"method":"hello","params":{"timings":value}})
            )
            .is_err()
        );
    }
}

#[test]
fn client_requires_an_exact_version_hello_before_requests() {
    let mock = Unimock::new((
        TransportMock::send
            .next_call(
                matching!((request) if request.id == 0 && matches!(request.call, Call::Hello(_))),
            )
            .returns(Ok(())),
        TransportMock::receive
            .next_call(matching!())
            .returns(Ok(Frame::Response(Response::Success {
                id: 0,
                result: to_raw_value(&json!({"version":"fixture-version"})).unwrap(),
            }))),
        TransportMock::send
            .next_call(matching!((request) if request.id == 1))
            .returns(Ok(())),
        TransportMock::receive
            .next_call(matching!())
            .returns(Ok(Frame::Event(Event::Diagnostic {
                message: "consumer diagnostic".into(),
            }))),
        EventsMock::emit
            .next_call(
                matching!((Event::Diagnostic { message }) if message == "consumer diagnostic"),
            )
            .returns(()),
        TransportMock::receive
            .next_call(matching!())
            .returns(Ok(Frame::Response(Response::Success {
                id: 1,
                result: to_raw_value(&json!(null)).unwrap(),
            }))),
    ));
    let mut client: Box<dyn SidecarClient> = Box::new(Client::new(
        Box::new(mock.clone()),
        Box::new(mock),
        "fixture-version".into(),
    ));
    let shutdown = Request {
        id: 1,
        quiet: false,
        call: Call::Shutdown(Empty {}),
    };
    client.handshake().unwrap();
    assert!(matches!(
        client.request(&shutdown).unwrap(),
        MethodResult::Empty
    ));
}

#[test]
fn wrong_versions_and_first_events_fail() {
    for (frame, version_error) in [
        (
            Frame::Response(Response::Success {
                id: 0,
                result: to_raw_value(&json!({"version":"other-version"})).unwrap(),
            }),
            true,
        ),
        (
            Frame::Event(Event::Diagnostic {
                message: "early".into(),
            }),
            false,
        ),
    ] {
        let mock = Unimock::new((
            TransportMock::send.next_call(matching!(_)).returns(Ok(())),
            TransportMock::receive
                .next_call(matching!())
                .returns(Ok(frame)),
        ));
        let mut client = Client::new(
            Box::new(mock.clone()),
            Box::new(mock),
            "fixture-version".into(),
        );
        match (client.handshake(), version_error) {
            (Err(Error::Version { expected, actual }), true) => {
                assert_eq!(expected, "fixture-version");
                assert_eq!(actual, "other-version");
            }
            (Err(Error::Protocol(ProtocolError::Handshake)), false) => {}
            result => panic!("unexpected handshake result: {result:?}"),
        }
    }
}

#[test]
fn invalid_result_payload_fails_json_decoding() {
    let request = Request {
        id: 7,
        quiet: false,
        call: Call::Hello(Hello::default()),
    };
    let response = Response::Success {
        id: 7,
        result: to_raw_value(&json!({"invalid":"payload"})).unwrap(),
    };
    assert!(matches!(
        response.decode_result(&request, &Origins::default()),
        Err(Error::Protocol(ProtocolError::Json { .. }))
    ));
}
