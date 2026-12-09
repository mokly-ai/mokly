//! Code expiry while the exchange waits for a Postgres row lock.

use std::sync::{Arc, Mutex};
use std::thread;
use std::time::{Duration, Instant};

use chrono::TimeDelta;
use diesel::prelude::*;
use diesel::sql_types::{Bool, Integer};
use mkc_api::connect::error::Error;
use mkc_api::connect::service::ConnectApi;
use mkc_auth::runtime::hash;
use mkc_db::schema::connect::connect_codes;

use super::fixture::{Harness, PEER, SANDBOX, body};

#[test]
fn exchange_refuses_a_code_that_expires_while_waiting_for_its_lock() {
    let db = Harness::new().unwrap();
    let issued = db.start(SANDBOX, 1);
    let wire_body = serde_json::to_vec(&body(&issued.code)).unwrap();
    let clock = Arc::new(Mutex::new(issued.expires_at - TimeDelta::seconds(1)));
    let exchange_clock = clock.clone();
    let service =
        db.service_with_clock(2, "02".repeat(32), move || *exchange_clock.lock().unwrap());

    let outcome = thread::scope(|scope| {
        let (worker, waiting) = {
            let mut blocker = db.connection();
            blocker
                .transaction::<_, diesel::result::Error, _>(|blocker| {
                    connect_codes::table
                        .find(hash(&issued.code))
                        .select(connect_codes::code_hash)
                        .for_update()
                        .first::<String>(blocker)?;
                    let pid = diesel::sql_query("SELECT pg_backend_pid() AS pid")
                        .get_result::<Backend>(blocker)?
                        .pid;
                    let worker = scope.spawn(|| service.exchange(&wire_body, PEER));
                    let waiting = waits_for_lock(&mut db.connection(), pid)?;
                    *clock.lock().unwrap() = issued.expires_at + TimeDelta::seconds(1);
                    Ok((worker, waiting))
                })
                .unwrap()
        };
        assert!(waiting, "exchange did not wait for the locked code row");
        worker.join().unwrap()
    });

    assert!(
        matches!(outcome, Err(Error::CodeRefused)),
        "expected a code refusal after the lock wait, got {:?}",
        outcome.as_ref().map(|grant| &grant.link_url)
    );
    assert_eq!(db.stored_links(), []);
}

#[derive(QueryableByName)]
struct Backend {
    #[diesel(sql_type = Integer)]
    pid: i32,
}

#[derive(QueryableByName)]
struct Waiting {
    #[diesel(sql_type = Bool)]
    waiting: bool,
}

fn waits_for_lock(connection: &mut PgConnection, blocking_pid: i32) -> QueryResult<bool> {
    let deadline = Instant::now() + Duration::from_secs(10);
    while Instant::now() < deadline {
        let waiting = diesel::sql_query(
            "SELECT EXISTS (SELECT 1 FROM pg_stat_activity
             WHERE $1 = ANY(pg_blocking_pids(pid))) AS waiting",
        )
        .bind::<Integer, _>(blocking_pid)
        .get_result::<Waiting>(connection)?;
        if waiting.waiting {
            return Ok(true);
        }
        thread::yield_now();
    }
    Ok(false)
}
