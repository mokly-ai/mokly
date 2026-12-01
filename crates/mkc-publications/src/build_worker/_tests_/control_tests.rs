//! The runner reads on only while the worker owns a live lease.

use mkc_build_interface::log::BuildStream;
use mkc_build_interface::runner::{BuildRunControl, PublishConflictAction};
use mkc_store_interface::build::BuildsMock;
use mkc_store_interface::build_state::BuildState;
use unimock::{MockFn, Unimock, matching};

use crate::error::Result;
use crate::tests::build_fixtures::{
    BUILD, LEASE, OPERATION, PROJECT, build, clock_runtime, now, transactions,
};

use super::AttemptSink;

#[tokio::test]
async fn an_offset_conflict_reads_on_only_for_the_live_lease() -> Result<()> {
    let owned = build(BuildState::Running);
    let runtime = clock_runtime();
    for (lease, comparison, expected) in [
        (LEASE, owned.lease_expires_at, PublishConflictAction::ReadOn),
        (
            OPERATION,
            owned.lease_expires_at,
            PublishConflictAction::Detach,
        ),
        (LEASE, Some(now()), PublishConflictAction::Detach),
    ] {
        let mut current = owned.clone();
        current.lease_token = Some(lease);
        current.lease_expires_at = comparison;
        let queries = transactions(Unimock::new(
            BuildsMock::build
                .some_call(matching!(&PROJECT, &BUILD))
                .returns(Ok(Some(current))),
        ));
        let control = AttemptSink::new(queries, runtime.clone(), &owned, true)?;
        assert_eq!(
            control
                .publish_offset_conflict(BuildStream::Stdout, 71)
                .await,
            expected
        );
    }
    Ok(())
}
