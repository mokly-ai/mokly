//! The grant that a GitHub sign-in keeps, with mocked collaborators.

use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};

use chrono::TimeDelta;
use mkc_github_interface::identity::{Email, IdentitiesMock, OAuthCode, UserGrant};
use mkc_store_interface::github_identity::GitHubIdentitiesMock;
use mkc_store_interface::github_token::{GitHubTokenWrite, GitHubTokensMock, StoredGitHubToken};
use mkc_store_interface::integration::IntegrationsMock;
use mkc_store_interface::session::SessionsMock;
use mkc_store_interface::user::UsersMock;
use mokly_test_support::capture::Trace;
use tracing::Level;
use unimock::{MockFn, Unimock, matching};
use uuid::Uuid;

use crate::github::input::Callback;
use crate::github::service::{GitHubIntegration, GitHubService};
use crate::github_grant;
use crate::secret_sealing::KeyRing;

use super::support::{USER, flow, github_user, moving_runtime, now, service, user, user_grant};

/// The ID that the runtime gives the kept grant.
const KEPT: Uuid = Uuid::from_u128(20);

fn input() -> Callback {
    Callback {
        code: "code".into(),
        state: "a".repeat(64),
        code_verifier: "b".repeat(64),
    }
}

fn key_ring() -> Arc<KeyRing> {
    Arc::new(
        KeyRing::new([("grant-key".into(), [5; 32])])
            .unwrap()
            .unwrap(),
    )
}

/// A sign-in service of a returning member whose grant writes go to `writes`.
///
/// Its clock moves one minute when GitHub answers the code exchange.
fn signing_in(
    grant: UserGrant,
    writes: Option<Arc<Mutex<Vec<StoredGitHubToken>>>>,
) -> GitHubService {
    let sign_in = (
        GitHubIdentitiesMock::github_oauth_flow
            .some_call(matching!(_))
            .returns(Ok(Some(flow()))),
        GitHubIdentitiesMock::save_github_oauth_flow
            .some_call(matching!(_))
            .returns(Ok(())),
        GitHubIdentitiesMock::github_identity
            .some_call(matching!(1))
            .returns(Ok(None)),
        UsersMock::find_user
            .some_call(matching!("octocat@example.com"))
            .returns(Ok(Some(user()))),
        GitHubIdentitiesMock::user_github_identity
            .some_call(matching!(&USER))
            .returns(Ok(None)),
        GitHubIdentitiesMock::save_github_identity
            .some_call(matching!(_))
            .returns(Ok(())),
        IntegrationsMock::save_integration
            .some_call(matching!(_, _, _))
            .returns(Ok(())),
        SessionsMock::insert_session
            .some_call(matching!(_))
            .returns(Ok(())),
    );
    let queries = match writes {
        Some(writes) => Unimock::new((
            sign_in,
            GitHubTokensMock::save_github_token
                .some_call(matching!(_))
                .answers_arc(Arc::new(move |_, write: &GitHubTokenWrite| {
                    writes.lock().unwrap().push(StoredGitHubToken {
                        id: write.id,
                        user_id: write.user_id,
                        github_user_id: write.github_user_id,
                        secret_key_id: write.secret_key_id.clone(),
                        secret: write.secret.clone(),
                        refused: false,
                        lease_holder: None,
                    });
                    assert_eq!(write.at, now());
                    Ok(())
                })),
        )),
        None => Unimock::new(sign_in),
    };
    let mut service = service(queries);
    let moved = Arc::new(AtomicBool::new(false));
    service.runtime = moving_runtime(moved.clone());
    service.identities = Arc::new(Unimock::new((
        IdentitiesMock::exchange
            .some_call(matching!(_))
            .answers_arc(Arc::new(move |_, _: &OAuthCode| {
                moved.store(true, Ordering::SeqCst);
                Ok(grant.clone())
            })),
        IdentitiesMock::user
            .some_call(matching!(_))
            .returns(Ok(github_user())),
        IdentitiesMock::emails
            .some_call(matching!(_))
            .returns(Ok(vec![Email {
                email: "octocat@example.com".into(),
                primary: true,
                verified: true,
            }])),
    )));
    service
}

#[test]
fn a_sign_in_keeps_the_exchanged_tokens_sealed_for_the_member_and_the_account() {
    let writes = Arc::new(Mutex::new(Vec::new()));
    let mut service = signing_in(user_grant(), Some(writes.clone()));
    let keys = key_ring();
    service.keys = Some(keys.clone());

    let signed_in = service.callback(None, input(), None, None).unwrap();

    assert_eq!(signed_in.session.identity.user.id, USER);
    let writes = writes.lock().unwrap();
    let [kept] = writes.as_slice() else {
        panic!("one grant write, not {}", writes.len());
    };
    assert_eq!(
        (kept.id, kept.user_id, kept.github_user_id),
        (KEPT, USER, 1)
    );
    let tokens = github_grant::open(&keys, kept).unwrap();
    assert_eq!(
        (
            tokens.access_token.expose(),
            tokens.refresh_token.expose(),
            tokens.expires_at.as_millis(),
        ),
        (
            "ghu_exchanged_user_token",
            "ghr_exchanged_refresh_token",
            (now() + TimeDelta::hours(8)).timestamp_millis(),
        )
    );
    let sealed = String::from_utf8_lossy(&kept.secret);
    assert!(
        !sealed.contains("ghu_") && !sealed.contains("ghr_"),
        "the sealed bytes"
    );
}

#[test]
fn a_sign_in_that_cannot_keep_a_grant_succeeds_and_warns_without_token_detail() {
    let no_refresh = UserGrant {
        refresh_token: None,
        ..user_grant()
    };
    let no_expiry = UserGrant {
        expires_in: None,
        ..user_grant()
    };
    let cases = [
        (
            "no key ring",
            user_grant(),
            None,
            "GitHub grant not kept: no key seals stored secrets",
        ),
        (
            "no refresh token",
            no_refresh,
            Some(key_ring()),
            "GitHub grant not kept: GitHub gave no refresh token or expiry",
        ),
        (
            "no expiry",
            no_expiry,
            Some(key_ring()),
            "GitHub grant not kept: GitHub gave no refresh token or expiry",
        ),
    ];
    for (case, grant, keys, warning) in cases {
        let mut service = signing_in(grant, None);
        service.keys = keys;
        let trace = Trace::default();

        let signed_in = trace.in_scope(|| service.callback(None, input(), None, None));

        assert_eq!(signed_in.unwrap().session.identity.user.id, USER, "{case}");
        let warnings: Vec<_> = trace
            .events()
            .into_iter()
            .filter(|event| event.level == Level::WARN)
            .map(|event| event.fields)
            .collect();
        assert_eq!(
            warnings,
            [vec![("message".to_owned(), warning.to_owned())]],
            "{case}"
        );
    }
}
