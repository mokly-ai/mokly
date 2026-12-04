//! Bounded connect retention with real Postgres rows and foreign keys.

use std::time::Duration;

use chrono::{DateTime, TimeDelta, Utc};
use diesel::prelude::*;
use mkc_db::schema::connect::{connect_codes, connect_links, connect_replicas};
use mkc_domain::ids::ProjectId;
use mkc_domain::values::{Plan, Visibility};
use mkc_store_interface::auth_prune::PruneBatch;
use mkc_store_interface::connect_code::ConnectCode;
use mkc_store_interface::connect_link::{ConnectLink, ConnectPlatform};
use mkc_store_interface::error::Result;
use mkc_store_interface::organization::Organization;
use mkc_store_interface::project::Project;
use mkc_store_interface::store::{Callback, Queries};
use uuid::Uuid;

use super::fixtures::{Database, database};

const BATCH: PruneBatch = PruneBatch {
    limit: 1_000,
    timeout: Duration::from_secs(5),
};
const PROJECT: ProjectId = ProjectId(Uuid::from_u128(10));

#[test]
fn prunes_used_and_unused_codes_at_or_before_the_cutoff() {
    let Some(mut db) = database() else { return };
    seed_project(&db);
    seed_codes(
        &db,
        &[
            (1, -1, false),
            (2, -1, true),
            (3, 0, false),
            (4, 0, true),
            (5, 1, false),
            (6, 1, true),
        ],
    );

    let deleted = prune_batch(&db, |queries| queries.prune_connect_codes(cutoff(), BATCH));

    assert_eq!(deleted.unwrap(), 4);
    assert_eq!(remaining_codes(&mut db), [digest(5), digest(6)]);
}

#[test]
fn prunes_only_links_replaced_or_ended_at_or_before_the_cutoff() {
    let Some(mut db) = database() else { return };
    seed_project(&db);
    seed_links(&db, &[1, 2, 3, 4, 5, 6]);
    for (id, replaced, ended) in [
        (1, Some(0), None),
        (2, Some(1), None),
        (3, None, Some(0)),
        (4, None, Some(1)),
        (6, Some(1), Some(-1)),
    ] {
        diesel::update(connect_links::table.find(Uuid::from_u128(id)))
            .set((
                connect_links::replaced_at.eq(replaced.map(at_offset)),
                connect_links::ended_at.eq(ended.map(at_offset)),
            ))
            .execute(&mut db.connection)
            .unwrap();
    }

    let deleted = prune_batch(&db, |queries| queries.prune_connect_links(cutoff(), BATCH));

    assert_eq!(deleted.unwrap(), 3);
    let remaining = connect_links::table
        .select(connect_links::id)
        .order(connect_links::id)
        .load::<Uuid>(&mut db.connection)
        .unwrap();
    assert_eq!(remaining, [2, 4, 5].map(Uuid::from_u128));
}

#[test]
fn prunes_stale_replicas_with_no_link_and_keeps_named_or_fresh_replicas() {
    let Some(mut db) = database() else { return };
    seed_project(&db);
    seed_links(&db, &[1]);
    for (id, heartbeat_offset) in [(1, 0), (2, -1), (3, 1)] {
        diesel::insert_into(connect_replicas::table)
            .values((
                connect_replicas::id.eq(Uuid::from_u128(id)),
                connect_replicas::heartbeat_at.eq(at_offset(heartbeat_offset)),
            ))
            .execute(&mut db.connection)
            .unwrap();
    }
    diesel::update(connect_links::table.find(Uuid::from_u128(1)))
        .set((
            connect_links::online.eq(true),
            connect_links::replica_id.eq(Uuid::from_u128(2)),
        ))
        .execute(&mut db.connection)
        .unwrap();

    let deleted = prune_batch(&db, |queries| {
        queries.prune_connect_replicas(cutoff(), BATCH)
    });

    assert!(matches!(deleted, Ok(1)), "{deleted:?}");
    let remaining = connect_replicas::table
        .select(connect_replicas::id)
        .order(connect_replicas::id)
        .load::<Uuid>(&mut db.connection)
        .unwrap();
    assert_eq!(remaining, [2, 3].map(Uuid::from_u128));
}

#[test]
fn prunes_the_oldest_eligible_codes_in_batches_of_two() {
    let Some(mut db) = database() else { return };
    seed_project(&db);
    seed_codes(&db, &[(1, 0, false), (2, 0, false), (3, -1, false)]);
    let batch = PruneBatch { limit: 2, ..BATCH };

    for (count, remaining) in [(2, vec![digest(2)]), (1, vec![]), (0, vec![])] {
        let deleted = prune_batch(&db, |queries| queries.prune_connect_codes(cutoff(), batch));
        assert_eq!(deleted.unwrap(), count);
        assert_eq!(remaining_codes(&mut db), remaining);
    }
}

fn cutoff() -> DateTime<Utc> {
    "2026-12-04T12:00:00Z".parse().unwrap()
}

fn at_offset(seconds: i64) -> DateTime<Utc> {
    cutoff() + TimeDelta::seconds(seconds)
}

fn digest(id: u128) -> String {
    format!("{id:064x}")
}

fn seed_project(db: &Database) {
    let organization = Organization {
        id: Uuid::from_u128(11).into(),
        name: "Connect".into(),
        slug: "connect".parse().unwrap(),
        version: 1,
        created_at: at_offset(-120),
        plan: Plan::Free,
    };
    let project = Project {
        id: PROJECT,
        organization_id: organization.id,
        name: "Demo".into(),
        slug: "demo".parse().unwrap(),
        repository: "connect/demo".into(),
        config_path: "mokly.config.ts".into(),
        visibility: Visibility::Private,
        require_approval: false,
        automatic_builds: false,
        version: 1,
    };
    db.store
        .transaction(&mut Callback(&mut |queries| {
            queries.insert_organization(&organization)?;
            queries.insert_project(&project)
        }))
        .unwrap();
}

fn seed_codes(db: &Database, rows: &[(u128, i64, bool)]) {
    db.store
        .transaction(&mut Callback(&mut |queries| {
            for &(id, expires, used) in rows {
                queries.insert_connect_code(&ConnectCode {
                    code_hash: digest(id),
                    sandbox_id: Uuid::from_u128(id),
                    project_id: PROJECT,
                    branch: "main".into(),
                    created_at: at_offset(-60),
                    expires_at: at_offset(expires),
                    used_at: used.then(|| at_offset(-30)),
                })?;
            }
            Ok(())
        }))
        .unwrap();
}

fn seed_links(db: &Database, ids: &[u128]) {
    db.store
        .transaction(&mut Callback(&mut |queries| {
            for &id in ids {
                queries.insert_connect_link(&ConnectLink {
                    id: Uuid::from_u128(id),
                    sandbox_id: Uuid::from_u128(id),
                    project_id: PROJECT,
                    branch: "main".into(),
                    token_hash: digest(id),
                    link_version: 1,
                    mokly_version: "1.2.3".into(),
                    platform: ConnectPlatform::Linux,
                    machine_label: "sandbox".into(),
                    checkout_id: "0123456789abcdef".into(),
                    head_sha: "a".repeat(40),
                    checkout_branch: None,
                    created_at: at_offset(-60),
                })?;
            }
            Ok(())
        }))
        .unwrap();
}

fn prune_batch(
    db: &Database,
    mut prune: impl FnMut(&mut dyn Queries) -> Result<usize>,
) -> Result<usize> {
    let mut deleted = 0;
    db.store.transaction(&mut Callback(&mut |queries| {
        deleted = prune(queries)?;
        Ok(())
    }))?;
    Ok(deleted)
}

fn remaining_codes(db: &mut Database) -> Vec<String> {
    connect_codes::table
        .select(connect_codes::code_hash)
        .order(connect_codes::code_hash)
        .load(&mut db.connection)
        .unwrap()
}
