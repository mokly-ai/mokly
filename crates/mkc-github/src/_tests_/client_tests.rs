//! Provider DTOs, request methods, payload encoding and pagination contracts.

use std::time::Duration;

use mkc_github_interface::credentials::Secret;
use mkc_github_interface::error::Error;
use mkc_github_interface::http::{Endpoint, HttpMock, Method};
use mkc_github_interface::identity::{Identities, MembershipRole, OAuthCode};
use mkc_github_interface::repositories::{AccountKind, Branch, Repositories};
use serde_json::{Value, json};
use unimock::{MockFn, Unimock, matching};

use super::fixtures::{api, app_jwt, client, installation_client, recorded, response};

#[test]
fn repositories_installations_and_slash_branches_use_correct_auth_and_paths() {
    let mut github = installation_client(recorded(vec![
        (
            Method::Get,
            api("/app/installations/1"),
            response("installation"),
        ),
        (
            Method::Get,
            api("/installation/repositories?per_page=100&page=1"),
            response("repositories"),
        ),
        (
            Method::Get,
            api("/repos/octocat/Hello-World/branches/feature%2Fcatalogue"),
            response("branch"),
        ),
    ]));
    github.jwt = app_jwt();
    assert_eq!(Repositories::installation(&github, 1).unwrap().app_id, 123);
    assert_eq!(
        Repositories::repositories(&github, 1).unwrap()[0].default_branch,
        "master"
    );
    let branch =
        Repositories::branch(&github, 1, "octocat/Hello-World", "feature/catalogue").unwrap();
    assert_eq!(branch.commit.sha, "a".repeat(40));
    assert_eq!(
        branch.commit.committed_at(),
        Some("2026-09-16T12:00:00Z".parse().unwrap())
    );
}

#[test]
fn a_branch_without_a_readable_commit_date_reads_with_no_date() {
    let sha = "a".repeat(40);
    for commit in [
        format!(r#"{{"sha":"{sha}"}}"#),
        format!(r#"{{"sha":"{sha}","commit":{{"committer":null}}}}"#),
        format!(r#"{{"sha":"{sha}","commit":{{"committer":{{"date":"yesterday"}}}}}}"#),
        format!(r#"{{"sha":"{sha}","commit":{{"committer":{{"date":[1]}},"message":"m"}}}}"#),
    ] {
        let body = format!(r#"{{"name":"main","commit":{commit},"protected":false}}"#);
        let branch: Branch = serde_json::from_str(&body).unwrap();
        assert_eq!(
            (branch.commit.committed_at(), branch.commit.sha),
            (None, sha.clone())
        );
    }
    let offset = format!(
        r#"{{"name":"main","commit":{{"sha":"{sha}","commit":{{"committer":{{"date":"2026-12-08T10:00:00+02:00"}}}}}}}}"#
    );
    let branch: Branch = serde_json::from_str(&offset).unwrap();
    assert_eq!(
        branch.commit.committed_at(),
        Some("2026-12-08T08:00:00Z".parse().unwrap())
    );
}

#[test]
fn oauth_exchange_sends_pkce_and_does_not_request_scopes() {
    let github = client(Unimock::new(HttpMock::send.some_call(matching!(_)).answers(&|_, request| {
        assert_eq!(request.endpoint, Endpoint::OAuthToken);
        assert!(request.credential.is_none());
        let body: Value = serde_json::from_str(request.body.as_ref().unwrap()).unwrap();
        assert_eq!(body, json!({"client_id":"Iv1.fixture","client_secret":"client-secret","code":"code","code_verifier":"verifier","redirect_uri":"https://app.example.com/auth/github/callback"}));
        Ok(response("oauth-token"))
    })));
    let grant = Identities::exchange(
        &github,
        &OAuthCode {
            code: "code".into(),
            verifier: "verifier".into(),
        },
    )
    .unwrap();
    assert_eq!(grant.access_token.expose(), "ghu_sanitized_user_fixture");
    assert_eq!(
        grant.refresh_token.as_ref().map(Secret::expose),
        Some("ghr_sanitized_refresh_fixture")
    );
    assert_eq!(grant.expires_in, Some(Duration::from_secs(28_800)));
    assert_eq!(
        grant.refresh_token_expires_in,
        Some(Duration::from_secs(15_897_600))
    );
    let debug = format!("{grant:?}");
    assert!(
        !debug.contains("ghu_") && !debug.contains("ghr_"),
        "{debug}"
    );
}

#[test]
fn an_exchange_without_expiring_tokens_gives_only_the_access_token() {
    let mut answer = response("oauth-token");
    let mut body: Value = serde_json::from_slice(&answer.body).unwrap();
    for field in ["expires_in", "refresh_token", "refresh_token_expires_in"] {
        body.as_object_mut().unwrap().remove(field);
    }
    answer.body = serde_json::to_vec(&body).unwrap();
    let github = client(recorded(vec![(Method::Post, Endpoint::OAuthToken, answer)]));
    let grant = Identities::exchange(
        &github,
        &OAuthCode {
            code: "code".into(),
            verifier: "verifier".into(),
        },
    )
    .unwrap();
    assert_eq!(grant.access_token.expose(), "ghu_sanitized_user_fixture");
    assert!(grant.refresh_token.is_none());
    assert_eq!(grant.expires_in, None);
    assert_eq!(grant.refresh_token_expires_in, None);
}

#[test]
fn identity_evidence_comes_from_user_authenticated_endpoints() {
    let github = client(recorded(vec![
        (Method::Get, api("/user"), response("user")),
        (
            Method::Get,
            api("/user/emails?per_page=100&page=1"),
            response("emails"),
        ),
        (
            Method::Get,
            api("/user/installations?per_page=100&page=1"),
            response("user-installations"),
        ),
        (
            Method::Get,
            api("/user/memberships/orgs/octo-org"),
            response("membership"),
        ),
    ]));
    let token = Secret::new("user-token".into());
    let user = Identities::user(&github, &token).unwrap();
    assert_eq!(user.id, 1);
    assert_eq!(user.name.as_deref(), Some("monalisa octocat"));
    let emails = Identities::emails(&github, &token).unwrap();
    assert!(emails[0].primary && emails[0].verified);
    assert_eq!(Identities::installations(&github, &token).unwrap()[0].id, 1);
    assert_eq!(
        Identities::membership(&github, &token, "octo-org")
            .unwrap()
            .role,
        MembershipRole::Admin
    );
}

#[test]
fn invalid_oauth_code_is_typed_even_on_http_200() {
    let github = client(recorded(vec![(
        Method::Post,
        Endpoint::OAuthToken,
        response("oauth-invalid"),
    )]));
    assert!(matches!(
        Identities::exchange(
            &github,
            &OAuthCode {
                code: "used".into(),
                verifier: "verifier".into()
            }
        ),
        Err(Error::InvalidCode)
    ));
}

#[test]
fn repository_pagination_and_unknown_response_fields_are_supported() {
    let mut first = response("repositories");
    let value: Value = serde_json::from_slice(&first.body).unwrap();
    first.body = serde_json::to_vec(&json!({"repositories":vec![value["repositories"][0].clone();100],"total_count":101,"future_field":true})).unwrap();
    let github = installation_client(recorded(vec![
        (
            Method::Get,
            api("/installation/repositories?per_page=100&page=1"),
            first,
        ),
        (
            Method::Get,
            api("/installation/repositories?per_page=100&page=2"),
            response("repositories"),
        ),
    ]));
    assert_eq!(Repositories::repositories(&github, 1).unwrap().len(), 101);
}

#[test]
fn enterprise_installation_owner_decodes_at_the_provider_boundary() {
    let mut response = response("installation");
    let mut body: Value = serde_json::from_slice(&response.body).unwrap();
    body["account"]["type"] = json!("Enterprise");
    body["account"]["login"] = json!("enterprise-owner");
    response.body = serde_json::to_vec(&body).unwrap();
    let mut github = client(recorded(vec![(
        Method::Get,
        api("/app/installations/1"),
        response,
    )]));
    github.jwt = app_jwt();
    let installation = Repositories::installation(&github, 1).unwrap();
    assert_eq!(installation.account.login, "enterprise-owner");
    assert_eq!(installation.account.kind, AccountKind::Enterprise);
}
