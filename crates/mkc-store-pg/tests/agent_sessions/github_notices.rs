//! Agent branch notices from the stored GitHub branch tips and pull requests.

#![allow(clippy::expect_used, clippy::panic, clippy::unwrap_used)]

use std::sync::Arc;

use diesel::prelude::*;
use mkc_db::migration::{DieselMigrations, MigrationRunner};
use mkc_domain::ids::ProjectId;
use mkc_live_interface::messages::Notice;
use mkc_live_interface::relay::LiveRelay;
use mkc_live_pg::relay::PostgresRelay;
use mkc_store_interface::github_refs::PullRequest;
use mkc_store_interface::store::Decision::{Commit, Rollback};
use mkc_store_pg::connection::{PgStoreFactory, StoreFactory};
use mkc_store_pg::runtime::SystemRuntime;
use mkc_test_pg::scratch_schema::ScratchSchema;
use tokio::runtime::Builder;
use uuid::Uuid;

use super::github_notice_cases::{
    Case, LINKED, Records, SECOND, SHARED, UNLINKED, assert_cases, collect, pull, record, tip,
    write,
};
use super::notice_cases::{send_fence, time};

/// A pull request case: its name, its change and the notices it expects.
type PullCase = (&'static str, fn(&mut PullRequest), Vec<(ProjectId, Notice)>);

#[test]
fn github_ref_writes_notify_the_agent_branches_whose_read_they_change() {
    let runtime = Builder::new_multi_thread()
        .worker_threads(2)
        .enable_all()
        .build()
        .unwrap();
    runtime.block_on(async {
        let Some(schema) = ScratchSchema::create("agent_github_notices") else {
            return;
        };
        DieselMigrations.migrate(schema.scoped_url()).unwrap();
        let relay = PostgresRelay::start(schema.scoped_url());
        relay.readiness().wait_for(|ready| *ready).await.unwrap();
        let records = Records::new();
        let fence = Uuid::now_v7();
        let collector = tokio::spawn(collect(relay.subscribe(), records.projects(), fence));
        let store = PgStoreFactory {
            runtime: Arc::new(SystemRuntime),
        }
        .connect(schema.scoped_url())
        .unwrap();
        let store = store.as_ref();
        let mut connection = PgConnection::establish(schema.scoped_url()).unwrap();
        let mut cases = Vec::<Case>::new();
        let [a, b, c, d] = [0, 1, 2, 3].map(|index| records.notice(index));
        let mut case = |name, expected| {
            record(&mut connection, records.linked, name, expected, &mut cases);
        };

        write(store, Commit, &mut |queries| records.seed(queries));
        case(
            "the new agent branches",
            vec![a.clone(), b.clone(), c.clone(), d.clone()],
        );

        let tips = [
            (
                "a first tip with a commit",
                tip(LINKED, SHARED, Some("a"), 1),
                vec![a.clone(), c.clone()],
            ),
            (
                "a tip of a repository with no link",
                tip(UNLINKED, SHARED, Some("a"), 1),
                vec![],
            ),
            (
                "a new commit of the tip",
                tip(LINKED, SHARED, Some("b"), 2),
                vec![],
            ),
            ("a stale deletion", tip(LINKED, SHARED, None, 1), vec![]),
            (
                "a deletion",
                tip(LINKED, SHARED, None, 3),
                vec![a.clone(), c.clone()],
            ),
            ("a second deletion", tip(LINKED, SHARED, None, 4), vec![]),
            (
                "a push after a deletion",
                tip(LINKED, SHARED, Some("c"), 5),
                vec![a.clone(), c.clone()],
            ),
            (
                "a deletion of a name with no tip",
                tip(LINKED, SECOND, None, 5),
                vec![],
            ),
            (
                "a tip of a name with no agent branch",
                tip(LINKED, "feature/x", Some("a"), 5),
                vec![],
            ),
        ];
        for (name, tip, expected) in tips {
            write(store, Commit, &mut |queries| {
                queries.save_github_branch(&tip)
            });
            case(name, expected);
        }
        let pushed = tip(LINKED, SECOND, Some("a"), 6);
        write(store, Rollback, &mut |queries| {
            queries.save_github_branch(&pushed)
        });
        case("a rolled-back tip", vec![]);

        let both = || vec![a.clone(), c.clone()];
        let pulls: [PullCase; 8] = [
            ("a new pull request", |_| {}, both()),
            (
                "new fields that the read does not use",
                |pull| {
                    pull.title = "Renamed".into();
                    pull.author = Some("octocat".into());
                    pull.head_sha = "c".repeat(40);
                    pull.base_sha = "d".repeat(40);
                },
                vec![],
            ),
            ("a closed pull request", |pull| pull.open = false, both()),
            ("a merge", |pull| pull.merged = true, both()),
            (
                "a new base",
                |pull| pull.base_ref = "release".into(),
                both(),
            ),
            (
                "a new head repository",
                |pull| pull.head_repository_id = Some(45),
                both(),
            ),
            (
                "a new base repository",
                |pull| pull.base_repository_id = None,
                both(),
            ),
            (
                "a moved head",
                |pull| pull.head_ref = SECOND.into(),
                vec![a.clone(), b.clone(), c.clone()],
            ),
        ];
        let mut current = pull(LINKED, 10);
        for (at, (name, change, expected)) in (10..).zip(pulls) {
            change(&mut current);
            current.updated_at = time(at);
            write(store, Commit, &mut |queries| {
                queries.save_github_pull_request(&current)
            });
            case(name, expected);
        }
        let unlinked = pull(UNLINKED, 30);
        write(store, Commit, &mut |queries| {
            queries.save_github_pull_request(&unlinked)
        });
        case("a pull request of a repository with no link", vec![]);

        send_fence(&mut connection, records.linked, fence);
        let actual = collector.await.unwrap().unwrap();
        assert_cases(&actual, &cases);
    });
}
