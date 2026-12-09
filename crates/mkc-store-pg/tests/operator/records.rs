//! Record builders that several operator scenarios share: publications, builds, sessions,
//! subscriptions and blobs.

use chrono::{DateTime, Duration, Utc};
use mkc_domain::blob::{BlobHash, BlobKey};
use mkc_domain::ids::{BuildId, OrganizationId, ProjectId, PublicationId, RepositoryId, UserId};
use mkc_domain::values::SeatKind;
use mkc_store_interface::billing_state::SubscriptionStatus;
use mkc_store_interface::billing_subscription::{BillingSubscription, BillingSubscriptionItem};
use mkc_store_interface::blob::Blob;
use mkc_store_interface::build::NewBuild;
use mkc_store_interface::build_state::BuildTrigger;
use mkc_store_interface::error::Result;
use mkc_store_interface::publication::{
    Publication, PublicationFailure, PublicationMetadata, PublicationState,
};
use mkc_store_interface::publication_changes::Changes;
use mkc_store_interface::session::Session;
use mkc_store_interface::store::Queries;
use uuid::Uuid;

use super::support::time;

/// A publication of `project` admitted at `seconds`, with metadata naming pull request `id`.
pub(super) fn publication(
    project: ProjectId,
    id: u128,
    seconds: i64,
    state: PublicationState,
) -> Publication {
    Publication {
        id: PublicationId(Uuid::from_u128(id)),
        project_id: project,
        build_id: None,
        build_failure_event_id: None,
        metadata: Some(PublicationMetadata {
            branch: "main".into(),
            head_sha: format!("{id:040x}"),
            base_ref: None,
            base_sha: None,
            pull_request: Some(id as i64),
            config_path: "mokly.config.json".into(),
            exported_at: time(seconds),
        }),
        state,
        failure: (state == PublicationState::Failed).then_some(PublicationFailure::InvalidBundle),
        changes: matches!(state, PublicationState::Ready | PublicationState::Expired)
            .then_some(Changes::NoComparison),
        created_at: time(seconds),
        deadline: time(seconds) + Duration::minutes(15),
        expired_at: (state == PublicationState::Expired).then(|| time(seconds + 1)),
    }
}

/// A requested branch build of `project` scheduled at `seconds`.
pub(super) fn build(
    project: ProjectId,
    repository: RepositoryId,
    id: u128,
    branch: &str,
    seconds: i64,
) -> NewBuild {
    NewBuild {
        id: BuildId(Uuid::from_u128(id)),
        project_id: project,
        repository_id: repository,
        trigger: BuildTrigger::Request,
        branch: branch.into(),
        head_sha: format!("{id:040x}"),
        pull_request: None,
        base_ref: None,
        config_path: "mokly.config.json".into(),
        created_at: time(seconds),
    }
}

/// The stored hash of the session credential `token`.
pub(super) fn token(token: u8) -> String {
    format!("{token:064x}")
}

/// Insert a session of `user_id` whose last recorded activity is `last_seen_at`.
pub(super) fn session(
    q: &mut dyn Queries,
    token_number: u8,
    user_id: UserId,
    expires_at: DateTime<Utc>,
    last_seen_at: DateTime<Utc>,
) -> Result<()> {
    q.insert_session(&Session {
        token_hash: token(token_number),
        user_id,
        csrf_token: "csrf".into(),
        created_at: time(0),
        expires_at,
        last_seen_at,
    })
}

/// Give a workspace a subscription in `status` with one item for each seat quantity.
pub(super) fn subscription(
    q: &mut dyn Queries,
    workspace: OrganizationId,
    status: SubscriptionStatus,
    seats: &[(SeatKind, i32)],
) -> Result<()> {
    q.save_billing_subscription(&BillingSubscription {
        organization_id: workspace,
        provider_subscription_id: format!("sub_{}", workspace.0.simple()),
        status,
        current_period_end: None,
        trial_end: None,
        cancel_at_period_end: false,
        payment_failed_at: None,
        payment_updated_at: None,
        updated_at: time(0),
        seats_checked_at: None,
        version: 1,
    })?;
    for (seat_kind, quantity) in seats {
        let id = Uuid::now_v7();
        q.save_billing_subscription_item(&BillingSubscriptionItem {
            id,
            organization_id: workspace,
            seat_kind: *seat_kind,
            provider_item_id: format!("si_{}", id.simple()),
            price_id: "price_seat".into(),
            quantity: *quantity,
        })?;
    }
    Ok(())
}

/// Reserve an unreferenced blob of `project` that holds `bytes`.
pub(super) fn blob(q: &mut dyn Queries, project: ProjectId, bytes: &[u8]) -> Result<BlobKey> {
    let key = BlobKey {
        hash: BlobHash::digest(bytes),
        incarnation: Uuid::now_v7(),
    };
    q.reserve_blobs(&[Blob {
        project_id: project,
        key: key.clone(),
        size: bytes.len() as i64,
        content_type: "application/octet-stream".into(),
        ref_count: 0,
        deleting: false,
        unreferenced_at: Some(time(0)),
        stored_at: None,
    }])?;
    Ok(key)
}
