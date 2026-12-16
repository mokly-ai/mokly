//! Verify the exchange's HTTP and JSON boundaries on a loopback host.

use std::time::Duration;

use http::Method;
use http::header::{AUTHORIZATION, CONTENT_TYPE};
use mokly_cli::connect::exchange::{AttemptError, Exchange, ExchangeFailure, HttpExchange};
use mokly_cli::output::{Mode, Style};
use mokly_cli::redaction::Redactor;
use mokly_link::wire::exchange::ExchangeRequest;
use serde_json::{Value, json};

use super::doubles::prepared;
use super::host::{CODE, ExchangeReply, TOKEN, TestHost};
use super::http::guarded;

#[tokio::test]
async fn connect_exchange_posts_only_the_exact_wire_fields_to_the_endpoint() {
    guarded(async {
        let mut host = TestHost::start(vec![ExchangeReply::Accept], vec![]).await;
        let client: &dyn Exchange = &HttpExchange::new(Duration::from_secs(10)).unwrap();
        let input = prepared(&host.endpoint);
        let answer = client
            .attempt(&input.settings.endpoint, &request(&host.endpoint))
            .await
            .unwrap();
        assert_eq!(answer.target.link_token().expose(), TOKEN);
        assert_eq!(answer.host_origin.as_str(), "https://host.example");

        let captured = host.requests.recv().await.unwrap();
        assert_eq!(captured.method, Method::POST);
        assert_eq!(
            captured.uri.path_and_query().unwrap().as_str(),
            "/exchange%2Fpath?key=a=b"
        );
        assert_eq!(captured.headers[CONTENT_TYPE], "application/json");
        assert_eq!(captured.headers.get(AUTHORIZATION), None);
        let body: Value = serde_json::from_slice(&captured.body).unwrap();
        assert_eq!(
            body,
            json!({
                "code": CODE, "linkVersion": 1, "moklyVersion": "1.2.3",
                "platform": "linux", "machineLabel": "build-box", "checkoutId": "0123456789abcdef",
                "repository": {"host": "git.example", "owner": "test/group", "name": "site"},
                "configPath": "tools/mokly.config.json", "branch": "main",
                "headSha": "0123456789abcdef0123456789abcdef01234567",
            })
        );
    })
    .await;
}

#[tokio::test]
async fn connect_exchange_rejects_a_large_success_body_and_refuses_a_body_timeout() {
    guarded(async {
        let mut host = TestHost::start(
            vec![ExchangeReply::Oversized, ExchangeReply::HangingBody],
            vec![],
        )
        .await;
        let input = prepared(&host.endpoint);
        let request = request(&host.endpoint);
        let client: &dyn Exchange = &HttpExchange::new(Duration::from_secs(10)).unwrap();
        assert_eq!(
            client
                .attempt(&input.settings.endpoint, &request)
                .await
                .unwrap_err(),
            AttemptError::Refused(ExchangeFailure::InvalidAnswer)
        );
        let client: &dyn Exchange = &HttpExchange::new(Duration::from_millis(100)).unwrap();
        assert_eq!(
            client
                .attempt(&input.settings.endpoint, &request)
                .await
                .unwrap_err(),
            AttemptError::Refused(ExchangeFailure::AnswerTimedOut)
        );
        assert_eq!(
            ExchangeFailure::AnswerTimedOut.diagnostic(
                &Style {
                    mode: Mode::Plain,
                    color: false,
                    ascii: false,
                    columns: 80,
                },
                &Redactor::default(),
            ),
            "[mokly/connect-refused] The host's exchange answer did not finish in time.\n"
        );
        assert_eq!(host.requests.recv().await.unwrap().method, Method::POST);
        assert_eq!(host.requests.recv().await.unwrap().method, Method::POST);
    })
    .await;
}

fn request(endpoint: &str) -> ExchangeRequest {
    let input = prepared(endpoint);
    ExchangeRequest {
        code: input.settings.code,
        link_version: 1,
        mokly_version: input.bundled.version,
        platform: input.platform,
        machine_label: input.settings.label,
        checkout_id: input.checkout_id,
        repository: input.checkout.repository,
        config_path: input.checkout.config_path,
        branch: input.checkout.local.branch.wire(),
        head_sha: input.checkout.head_sha,
    }
}
