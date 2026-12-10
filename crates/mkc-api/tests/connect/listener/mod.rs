//! Postgres-backed host and machine roles over loopback.

mod application_tests;
mod file_diff_fixture;
mod file_diff_tests;
mod fixture;
mod lifecycle;
mod ownership;
mod replica_tests;
mod runner_application_tests;
mod runner_fixture;
mod runner_journal;
mod runner_replica_fixture;
mod runner_restart_tests;
mod runner_turns;
mod traffic;
mod turn_projection_fixture;
mod turn_projection_tests;
mod turn_projection_warning_tests;

use crate::fixture::Harness;

#[tokio::test]
async fn listener_hosts_a_machine_and_tracks_link_state_in_postgres() {
    let database = Harness::new().unwrap();
    traffic::check_traffic(&database).await;
    ownership::check_ownership(&database).await;
    lifecycle::check_lifecycle(&database).await;
}
