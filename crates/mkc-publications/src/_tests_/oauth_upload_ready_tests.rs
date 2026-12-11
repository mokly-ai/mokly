//! Completion rejects a login revoked after its initial authorization.

use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};

use chrono::Duration;
use mkc_auth::oauth_access::AccessTokenDigest;
use mkc_auth::runtime::hash;
use mkc_auth::scopes::Scope;
use mkc_domain::blob::{BlobHash, BlobKey};
use mkc_mokly_contract::index::INDEX_PATH;
use mkc_store_interface::blob::{BlobsMock, PublicationFile};
use mkc_store_interface::oauth::{OAuthLogin, OAuthLoginsMock, OAuthTokenKind, OAuthTokenPair};
use mkc_store_interface::publication::{
    Publication, PublicationFailure, PublicationState, PublicationsMock,
};
use mkc_store_interface::publication_event::{EventKind, PublicationEventsMock};
use unimock::{Clause, MockFn, Unimock, matching};
use uuid::Uuid;

use crate::error::Error;
use crate::ingest::{Ingest, PublicationIngest};
use crate::policy::AccessPolicyMock;
use crate::stored_index::{StoredIndex, StoredIndexReaderMock};

use super::index_fixture;
use super::support::{
    PROJECT, PUBLICATION, USER, now, organization_query, project, publication, runtime,
    transactions,
};

const LOGIN: Uuid = Uuid::from_u128(44);

fn login(revoked: bool) -> OAuthLogin {
    OAuthLogin {
        id: LOGIN,
        user_id: USER,
        client_id: "mokly-cli".to_owned(),
        scopes: [Scope::Publish].into_iter().collect(),
        device_label: None,
        created_at: now(),
        last_used_at: Some(now()),
        refresh_expires_at: Some(now() + Duration::days(30)),
        expires_at: now() + Duration::days(365),
        revoked_at: revoked.then(now),
    }
}

fn credentials(bearer: &str, revoked: Arc<AtomicBool>) -> impl Clause {
    let digest = hash(bearer);
    let pair = OAuthTokenPair {
        access_hash: digest.clone(),
        refresh_hash: hash("refresh"),
        login_id: LOGIN,
        access_expires_at: now() + Duration::hours(1),
        refreshed_at: None,
    };
    (
        OAuthLoginsMock::oauth_token_pair
            .each_call(matching!(OAuthTokenKind::Access, _))
            .answers_arc(Arc::new(move |_, _, query_digest| {
                assert_eq!(query_digest, digest);
                Ok(Some(pair.clone()))
            })),
        OAuthLoginsMock::oauth_login
            .each_call(matching!(&LOGIN))
            .answers(&|_, _| Ok(Some(login(false)))),
        OAuthLoginsMock::lock_oauth_login
            .some_call(matching!(&LOGIN))
            .answers_arc(Arc::new(move |_, _| {
                Ok(Some(login(revoked.load(Ordering::SeqCst))))
            })),
    )
}

fn completing_upload() -> impl Clause {
    (
        PublicationsMock::publication
            .each_call(matching!(&PUBLICATION))
            .answers(&|_, _| {
                Ok(Some(Publication {
                    state: PublicationState::Validating,
                    changes: None,
                    ..publication()
                }))
            }),
        PublicationsMock::publication_by_identity
            .each_call(matching!(&PROJECT, _, _))
            .answers(&|_, _, _, _| Ok(None)),
        BlobsMock::pending_publication_blobs
            .each_call(matching!(&PUBLICATION))
            .answers(&|_, _| Ok(Vec::new())),
        BlobsMock::publication_file
            .some_call(matching!((&PUBLICATION, path) if *path == INDEX_PATH))
            .returns(Ok(Some(PublicationFile {
                publication_id: PUBLICATION,
                project_id: PROJECT,
                path: INDEX_PATH.into(),
                key: BlobKey {
                    hash: BlobHash::digest(b"index"),
                    incarnation: Uuid::from_u128(45),
                },
                content_type: "application/json".into(),
                size: 6,
            }))),
    )
}

#[test]
fn oauth_login_revoked_during_index_load_is_refused_at_the_ready_commit() {
    let bearer = format!("mka_{}", "a".repeat(64));
    let access = AccessTokenDigest::parse(&bearer).unwrap();
    let revoked = Arc::new(AtomicBool::new(false));
    let queries = Unimock::new((
        credentials(&bearer, revoked.clone()),
        organization_query(),
        completing_upload(),
        PublicationsMock::fail_publication
            .some_call(matching!(&PUBLICATION, PublicationFailure::Unauthorized))
            .returns(Ok(true)),
        BlobsMock::delete_publication_files
            .some_call(matching!(&PUBLICATION))
            .returns(Ok(())),
        PublicationEventsMock::insert_publication_event
            .some_call(matching!((event) if event.kind == EventKind::Failed
                && event.publication_id == PUBLICATION))
            .returns(Ok(())),
    ));
    let ingest = PublicationIngest {
        transactions: transactions(queries),
        runtime: runtime(),
        policy: Arc::new(Unimock::new(
            AccessPolicyMock::publish_as_user
                .each_call(matching!(_, &PROJECT, &USER))
                .answers(&|_, _, _, _| Ok(project())),
        )),
        validator: Arc::new(Unimock::new(())),
        writer: Arc::new(Unimock::new(())),
        files: Arc::new(Unimock::new(
            StoredIndexReaderMock::load
                .some_call(matching!(_))
                .answers_arc(Arc::new(move |_, _| {
                    revoked.store(true, Ordering::SeqCst);
                    let index =
                        serde_json::to_vec(&index_fixture::current_document("disabled")).unwrap();
                    Ok(StoredIndex::Loaded(Box::new(index_fixture::load(index))))
                })),
        )),
    };
    let authorization = ingest.authorize_oauth(PROJECT, &access).unwrap();
    assert!(matches!(
        ingest.complete(authorization, PUBLICATION),
        Err(Error::Unauthorized)
    ));
}
