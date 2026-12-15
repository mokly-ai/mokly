//! Exchange answer rules and credential redaction.

#![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

use serde_json::{Value, json};
use url::Url;

use super::request_tests::request;
use super::{AnswerError, EndpointError, ExchangeAnswer, ExchangeEndpoint, LinkToken};

const ANSWER: &str = concat!(
    r#"{"linkToken":"link_/token+1==","linkUrl":"wss://connect.example:8443/socket?key=id","#,
    r#""hostOrigin":"https://reader.example:7443","viewerUrl":"https://reader.example/screens","extra":42}"#
);

fn endpoint() -> ExchangeEndpoint {
    ExchangeEndpoint::new("https://connect.example:8443/exchange?item=1").unwrap()
}

#[test]
fn accepts_secure_and_loopback_endpoints_and_refuses_unsafe_urls() {
    for url in [
        "https://connect.example:8443/exchange?item=1",
        "http://localhost/exchange",
        "http://127.1.2.3/exchange",
        "http://[::1]/exchange",
    ] {
        assert_eq!(ExchangeEndpoint::new(url).unwrap().as_url().as_str(), url);
    }
    for (url, error) in [
        (
            "http://connect.example/exchange",
            EndpointError::RemotePlaintext,
        ),
        ("ftp://localhost/exchange", EndpointError::Scheme),
        ("/exchange", EndpointError::InvalidUrl),
        ("https:connect.example/exchange", EndpointError::InvalidUrl),
        (
            "https://user:pass@connect.example/exchange",
            EndpointError::UserInfo,
        ),
        ("https://@connect.example/exchange", EndpointError::UserInfo),
        (
            "https://connect.example/exchange#fragment",
            EndpointError::Fragment,
        ),
    ] {
        assert_eq!(ExchangeEndpoint::new(url), Err(error), "{url}");
    }
}

#[test]
fn validates_answer_rules_and_ignores_additional_fields() {
    let endpoint = endpoint();
    let answer = ExchangeAnswer::parse(ANSWER.as_bytes(), &endpoint).unwrap();
    assert_eq!(answer.target.link_token().expose(), "link_/token+1==");
    assert_eq!(
        answer.target.link_url().as_str(),
        "wss://connect.example:8443/socket?key=id"
    );
    assert_eq!(answer.host_origin.as_str(), "https://reader.example:7443");
    assert_eq!(answer.viewer_url.as_str(), "https://reader.example/screens");

    let mut body: Value = serde_json::from_str(ANSWER).unwrap();
    body["hostOrigin"] = json!("HTTPS://Reader.Example:443");
    let answer = ExchangeAnswer::parse(body.to_string().as_bytes(), &endpoint).unwrap();
    assert_eq!(answer.host_origin.as_str(), "https://reader.example");

    for (field, value, error) in [
        ("linkToken", json!(""), AnswerError::LinkToken),
        ("linkToken", json!("a".repeat(513)), AnswerError::LinkToken),
        ("linkToken", json!("aa=b"), AnswerError::LinkToken),
        ("linkToken", json!("aa b"), AnswerError::LinkToken),
        ("linkUrl", json!("/socket"), AnswerError::LinkUrl),
        (
            "linkUrl",
            json!("ws://connect.example:8443/socket"),
            AnswerError::LinkScheme,
        ),
        (
            "linkUrl",
            json!("wss://other.example:8443/socket"),
            AnswerError::LinkHost,
        ),
        (
            "linkUrl",
            json!("wss://connect.example/socket"),
            AnswerError::LinkPort,
        ),
        (
            "linkUrl",
            json!("wss://user:password@connect.example:8443/socket"),
            AnswerError::LinkCredentials,
        ),
        (
            "hostOrigin",
            json!("https://reader.example/"),
            AnswerError::HostOrigin,
        ),
        (
            "hostOrigin",
            json!("https://reader.example?x"),
            AnswerError::HostOrigin,
        ),
        (
            "hostOrigin",
            json!("https://reader.example#x"),
            AnswerError::HostOrigin,
        ),
        (
            "hostOrigin",
            json!("https://user@reader.example"),
            AnswerError::HostOrigin,
        ),
        (
            "hostOrigin",
            json!("https://:7443"),
            AnswerError::HostOrigin,
        ),
        (
            "hostOrigin",
            json!("reader.example"),
            AnswerError::HostOrigin,
        ),
        (
            "hostOrigin",
            json!("https://reader.example:"),
            AnswerError::HostOrigin,
        ),
        (
            "hostOrigin",
            json!("https://re\tader.example"),
            AnswerError::HostOrigin,
        ),
        (
            "hostOrigin",
            json!("https://reader.example\\a"),
            AnswerError::HostOrigin,
        ),
        ("hostOrigin", json!("file://host"), AnswerError::HostOrigin),
        ("hostOrigin", json!("https://*"), AnswerError::HostOrigin),
        ("hostOrigin", json!("https://%2A"), AnswerError::HostOrigin),
        (
            "hostOrigin",
            json!("https://a.example%3Bb"),
            AnswerError::HostOrigin,
        ),
        (
            "hostOrigin",
            json!("https://a.example,b"),
            AnswerError::HostOrigin,
        ),
        ("viewerUrl", json!("/screens"), AnswerError::ViewerUrl),
        (
            "viewerUrl",
            json!("ftp://localhost/screens"),
            AnswerError::ViewerScheme,
        ),
        (
            "viewerUrl",
            json!("http://reader.example/screens"),
            AnswerError::ViewerHost,
        ),
    ] {
        let mut body: Value = serde_json::from_str(ANSWER).unwrap();
        body[field] = value.clone();
        assert_eq!(
            ExchangeAnswer::parse(body.to_string().as_bytes(), &endpoint),
            Err(error),
            "{field} {value}"
        );
    }

    for viewer in [
        "http://localhost/screen",
        "http://127.1.2.3/screen",
        "http://[::1]/screen",
    ] {
        let mut body: Value = serde_json::from_str(ANSWER).unwrap();
        body["viewerUrl"] = json!(viewer);
        body["linkUrl"] = json!("ws://localhost/socket");
        let http = ExchangeEndpoint::new("http://localhost/exchange").unwrap();
        assert_eq!(
            ExchangeAnswer::parse(body.to_string().as_bytes(), &http)
                .unwrap()
                .viewer_url
                .as_str(),
            viewer
        );
    }
}

#[test]
fn host_writes_the_four_answer_fields() {
    let answer = ExchangeAnswer {
        link_token: LinkToken::new("host_link-secret").unwrap(),
        link_url: Url::parse("wss://connect.example:8443/socket").unwrap(),
        host_origin: "https://reader.example:7443".parse().unwrap(),
        viewer_url: Url::parse("https://reader.example/screens").unwrap(),
    };
    assert!(!format!("{answer:?}").contains("host_link-secret"));
    assert_eq!(
        serde_json::to_value(answer).unwrap(),
        json!({
            "linkToken": "host_link-secret",
            "linkUrl": "wss://connect.example:8443/socket",
            "hostOrigin": "https://reader.example:7443",
            "viewerUrl": "https://reader.example/screens"
        })
    );
}

#[test]
fn debug_output_redacts_credentials_at_every_level() {
    let request = request();
    let answer = ExchangeAnswer::parse(ANSWER.as_bytes(), &endpoint()).unwrap();
    assert_eq!(format!("{:?}", request.code), "ConnectCode([redacted])");
    assert_eq!(
        format!("{:?}", answer.target.link_token()),
        "LinkToken([redacted])"
    );
    assert!(!format!("{request:?}").contains("code_12-A"));
    assert!(!format!("{answer:?}").contains("link_/token+1=="));
    assert!(!format!("{:?}", answer.target).contains("link_/token+1=="));
    assert_eq!(LinkToken::new("=="), Err(AnswerError::LinkToken));
}
