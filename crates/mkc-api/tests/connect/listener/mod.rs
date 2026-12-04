//! Postgres-backed host and machine roles over loopback.

mod application_tests;
mod capacity_tests;
mod fixture;
mod lifecycle;
mod ownership;
mod replica_tests;
mod traffic;

use crate::fixture::Harness;

#[tokio::test]
async fn listener_hosts_a_machine_and_tracks_link_state_in_postgres() {
    let database = Harness::new().unwrap();
    traffic::check_traffic(&database).await;
    ownership::check_ownership(&database).await;
    lifecycle::check_lifecycle(&database).await;
}
