//! Remote error replies retain their diagnostics.

use serde_json::json;
use serde_json::value::to_raw_value;
use unimock::{MockFn, Unimock, matching};

use crate::client::{Client, SidecarClient, TransportMock};
use crate::diagnostics::DefinitionCode;
use crate::error::{Error, RemoteCode, RequestCode};
use crate::methods::{Call, Describe, Empty};
use crate::wire::{Frame, MethodResult, RemoteError, Request, Response};

#[test]
fn bundle_render_and_definition_errors_allow_another_request() {
    for code in [
        RemoteCode::Request(RequestCode::BundleFailed),
        RemoteCode::Request(RequestCode::RenderFailed),
        RemoteCode::Definition(DefinitionCode::ArrayExport),
    ] {
        let mock = Unimock::new((
            TransportMock::send
                .next_call(matching!((request) if request.id == 0))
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
                .returns(Ok(Frame::Response(Response::Failure {
                    id: 1,
                    error: RemoteError {
                        postcss: None,
                        lookups: None,
                        folders: Vec::new(),
                        changed_layouts: Default::default(),
                        repository_loads: [("late.js".into(), "bytes".into())].into(),
                        code,
                        message: "source diagnostic".into(),
                    },
                }))),
            TransportMock::send
                .next_call(matching!((request) if request.id == 2))
                .returns(Ok(())),
            TransportMock::receive
                .next_call(matching!())
                .returns(Ok(Frame::Response(Response::Success {
                    id: 2,
                    result: to_raw_value(&json!(null)).unwrap(),
                }))),
        ));
        let mut client = Client::new(
            Box::new(mock.clone()),
            Box::new(mock),
            "fixture-version".into(),
        );
        client.handshake().unwrap();
        assert!(matches!(
            client.request(&Request {
                id: 1,
                quiet: false,
                call: Call::Describe(Describe {
                    generation: "g".into(),
                    storybook_entries: Default::default(),
                })
            }),
            Err(Error::Remote { repository_loads, .. })
                if repository_loads == [("late.js".into(), "bytes".into())].into()
        ));
        assert!(matches!(
            client
                .request(&Request {
                    id: 2,
                    quiet: false,
                    call: Call::Shutdown(Empty {})
                })
                .unwrap(),
            MethodResult::Empty
        ));
    }
}

#[test]
fn a_remote_protocol_failure_retains_its_code() {
    let mock = Unimock::new((
        TransportMock::send.next_call(matching!(_)).returns(Ok(())),
        TransportMock::receive
            .next_call(matching!())
            .returns(Ok(Frame::Response(Response::Success {
                id: 0,
                result: to_raw_value(&json!({"version":"fixture-version"})).unwrap(),
            }))),
        TransportMock::send.next_call(matching!(_)).returns(Ok(())),
        TransportMock::receive
            .next_call(matching!())
            .returns(Ok(Frame::Response(Response::Failure {
                id: 1,
                error: RemoteError {
                    postcss: None,
                    lookups: None,
                    folders: Vec::new(),
                    changed_layouts: Default::default(),
                    repository_loads: Default::default(),
                    code: RemoteCode::Request(RequestCode::SidecarProtocol),
                    message: "invalid request".into(),
                },
            }))),
    ));
    let mut client = Client::new(
        Box::new(mock.clone()),
        Box::new(mock),
        "fixture-version".into(),
    );
    client.handshake().unwrap();
    let request = Request {
        id: 1,
        quiet: false,
        call: Call::Shutdown(Empty {}),
    };
    assert!(matches!(
        client.request(&request),
        Err(Error::Remote {
            code: RemoteCode::Request(RequestCode::SidecarProtocol),
            ..
        })
    ));
}
