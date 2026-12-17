//! Check the exact JSON fields and null values of version 1.

use super::{HostLine, RequestError, ServeState};

#[test]
fn host_wire_encodes_each_line_as_documented() {
    let ready = ServeState::Ready {
        url: "http://127.0.0.1:43127".into(),
    };
    let crash = ServeState::Failed {
        retry_in_seconds: 2,
        message: Some("[mokly/config-invalid] bad configuration\ndetail".into()),
    };
    let stopped = ServeState::Stopped {
        retry_in_seconds: 1,
    };
    let killed = ServeState::Failed {
        retry_in_seconds: 1,
        message: None,
    };
    for (line, expected) in [
        (
            HostLine::Hello {
                host_version: 1,
                version: "1.2.3",
            },
            r#"{"type":"hello","hostVersion":1,"version":"1.2.3"}"#,
        ),
        (
            HostLine::Serve {
                state: &ServeState::Starting,
            },
            r#"{"type":"serve","state":"starting"}"#,
        ),
        (
            HostLine::Serve { state: &ready },
            r#"{"type":"serve","state":"ready","url":"http://127.0.0.1:43127"}"#,
        ),
        (
            HostLine::Serve { state: &crash },
            r#"{"type":"serve","state":"failed","retryInSeconds":2,"message":"[mokly/config-invalid] bad configuration\ndetail"}"#,
        ),
        (
            HostLine::Serve { state: &stopped },
            r#"{"type":"serve","state":"stopped","retryInSeconds":1}"#,
        ),
        (
            HostLine::Serve { state: &killed },
            r#"{"type":"serve","state":"failed","retryInSeconds":1,"message":null}"#,
        ),
        (
            HostLine::Branch {
                branch: Some("main"),
            },
            r#"{"type":"branch","branch":"main"}"#,
        ),
        (
            HostLine::Branch { branch: None },
            r#"{"type":"branch","branch":null}"#,
        ),
        (
            HostLine::Answer {
                id: "a",
                result: None,
                error: None,
            },
            r#"{"type":"answer","id":"a","result":null,"error":null}"#,
        ),
        (
            HostLine::Answer {
                id: "b",
                result: None,
                error: Some(RequestError::invalid()),
            },
            r#"{"type":"answer","id":"b","result":null,"error":{"code":"invalid-request","message":"The request could not be read."}}"#,
        ),
        (
            HostLine::Answer {
                id: "c",
                result: None,
                error: Some(RequestError::unknown()),
            },
            r#"{"type":"answer","id":"c","result":null,"error":{"code":"unknown-request","message":"The request type is not known."}}"#,
        ),
        (HostLine::Goodbye, r#"{"type":"goodbye"}"#),
    ] {
        assert_eq!(serde_json::to_string(&line).unwrap(), expected);
    }
}
