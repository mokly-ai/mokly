//! A claim that outlives the hand-off still requeues its started attempt.

#![allow(clippy::expect_used)]

use std::sync::{Arc, Mutex};
use std::time::Duration;

use chrono::DateTime;
use futures_util::poll;
use mkc_auth::runtime::RuntimeMock;
use mkc_domain::ids::{BuildId, InstallationId, OrganizationId, ProjectId, RepositoryId};
use mkc_domain::values::{Plan, Visibility};
use mkc_publications::build_worker::service::{
    BuildShutdown, BuildWorkerConfig, BuildWorkerFactory, DatabaseBuildWorkerFactory,
};
use mkc_publications::transaction::{QueryWork, TransactionsMock};
use mkc_store_interface::build::{Build, BuildsMock};
use mkc_store_interface::build_grant::BuildUploadGrantsMock;
use mkc_store_interface::build_state::{BuildState, BuildTrigger};
use mkc_store_interface::github_installation::{GitHubInstallationsMock, Installation};
use mkc_store_interface::github_repository::{GitHubRepositoriesMock, Repository};
use mkc_store_interface::github_state::AccountKind;
use mkc_store_interface::organization::{Organization, OrganizationsMock};
use mkc_store_interface::project::{Project, ProjectsMock};
use tokio::sync::{Notify, oneshot};
use tokio::time::{advance, timeout};
use unimock::{Clause, MockFn, Unimock, matching};
use uuid::Uuid;

use crate::build_runtime::BuildWorkerLoop;
use crate::github_runtime::WorkerLoop;
use crate::worker_intervals::WorkerIntervals;

const BUILD: BuildId = BuildId(Uuid::from_u128(1));
const PROJECT: ProjectId = ProjectId(Uuid::from_u128(2));
const REPO: RepositoryId = RepositoryId(Uuid::from_u128(3));
const INSTALLATION: InstallationId = InstallationId(Uuid::from_u128(4));
const ORG: OrganizationId = OrganizationId(Uuid::from_u128(5));
const LEASE: Uuid = Uuid::from_u128(6);
const REPO_NAME: &str = "owner/repo";

#[tokio::test(start_paused = true)]
async fn a_claim_that_returns_after_shutdown_requeues_even_after_the_handoff_limit() {
    let entered = Arc::new(Notify::new());
    let claiming = entered.clone();
    let (commit, blocked) = oneshot::channel::<()>();
    let blocked = Mutex::new(Some(blocked));
    let applied = Arc::new(Notify::new());
    let requeue = applied.clone();
    let at = DateTime::UNIX_EPOCH;
    let queries = Unimock::new((
        eligible_repository(),
        BuildsMock::claim_build
            .some_call(matching!(_))
            .returns(Ok(Some(queued()))),
        BuildsMock::start_build
            .some_call(matching!(&BUILD, _))
            .answers(&|_, _, attempt| {
                Ok(Some(Build {
                    state: BuildState::Running,
                    attempt: 1,
                    attempt_operation_id: Some(attempt.operation_id),
                    lease_token: Some(attempt.lease_token),
                    lease_expires_at: Some(attempt.lease_expires_at),
                    deadline_at: Some(attempt.deadline_at),
                    started_at: Some(attempt.now),
                    ..queued()
                }))
            }),
        BuildUploadGrantsMock::mint_build_grant
            .some_call(matching!(_))
            .answers_arc(Arc::new(move |_, grant| {
                assert_eq!((grant.build_id, grant.attempt), (BUILD, 1));
                claiming.notify_one();
                let signal = blocked
                    .lock()
                    .expect("lock claim gate")
                    .take()
                    .expect("the claim reaches the gate once");
                assert_eq!(signal.blocking_recv(), Ok(()));
                Ok(true)
            })),
        BuildsMock::requeue_stopped_build
            .some_call(matching!(&BUILD, &LEASE, _))
            .answers_arc(Arc::new(move |_, _, _, clock| {
                assert_eq!(clock.now(), at);
                requeue.notify_one();
                Ok(true)
            })),
    ));
    let worker = DatabaseBuildWorkerFactory {
        transactions: Arc::new(Unimock::new(
            TransactionsMock::run
                .each_call(matching!(false, _))
                .answers_arc(Arc::new(move |_, _, work: &mut QueryWork<'_>| {
                    work(&mut queries.clone())
                })),
        )),
        runtime: Arc::new(Unimock::new((
            RuntimeMock::now.each_call(matching!()).returns(at),
            RuntimeMock::id.each_call(matching!()).returns(LEASE),
            RuntimeMock::secret
                .some_call(matching!())
                .returns(Ok("a".repeat(64))),
        ))),
        credentials: Arc::new(Unimock::new(())),
        runner: Arc::new(Unimock::new(())),
        clock: Arc::new(Unimock::new(())),
    }
    .create(BuildWorkerConfig {
        api_origin: "https://api.example.com".into(),
        per_process: 1,
    });
    let shutdown = BuildShutdown::default();
    let polling = BuildWorkerLoop {
        worker: Some(worker),
        clock: Arc::new(Unimock::new(())),
        interval: WorkerIntervals::default().build_claim,
        shutdown: shutdown.clone(),
    };
    let running = polling.run();
    tokio::pin!(running);
    tokio::select! {
        () = entered.notified() => {}
        () = &mut running => panic!("the claim should still be waiting to commit"),
    }
    shutdown.request();
    assert!(poll!(running.as_mut()).is_pending());
    advance(Duration::from_secs(15)).await;
    assert!(poll!(running.as_mut()).is_ready());

    assert_eq!(commit.send(()), Ok(()));
    assert_eq!(
        timeout(Duration::from_secs(10), applied.notified())
            .await
            .ok(),
        Some(())
    );
}

fn queued() -> Build {
    let at = DateTime::UNIX_EPOCH;
    Build {
        id: BUILD,
        project_id: PROJECT,
        repository_id: REPO,
        trigger: BuildTrigger::Request,
        branch: "main".into(),
        head_sha: "a".repeat(40),
        pull_request: None,
        base_ref: None,
        config_path: "mokly.config.json".into(),
        state: BuildState::Queued,
        step: None,
        attempt: 0,
        next_attempt_at: at,
        attempt_operation_id: None,
        lease_token: None,
        lease_expires_at: None,
        deadline_at: None,
        sandbox_provider_ref: None,
        publish_stdout_offset: None,
        publish_stderr_offset: None,
        failure_cause: None,
        exit_code: None,
        publication_id: None,
        superseded_by: None,
        log_bytes: 0,
        log_head_sequence: 0,
        log_sequence: 0,
        log_elided_bytes: 0,
        log_complete: false,
        created_at: at,
        started_at: None,
        finished_at: None,
    }
}

fn eligible_repository() -> impl Clause {
    (
        ProjectsMock::project
            .some_call(matching!(&PROJECT))
            .returns(Ok(Some(Project {
                id: PROJECT,
                organization_id: ORG,
                name: "Project".into(),
                slug: "project".parse().expect("valid project slug"),
                repository: REPO_NAME.into(),
                config_path: "mokly.config.json".into(),
                visibility: Visibility::Public,
                require_approval: false,
                automatic_builds: true,
                version: 1,
            }))),
        GitHubRepositoriesMock::github_project_repository
            .some_call(matching!(&PROJECT))
            .returns(Ok(Some(Repository {
                id: REPO,
                installation_id: INSTALLATION,
                github_id: 1,
                full_name: REPO_NAME.into(),
                default_branch: "main".into(),
                private: false,
                active: true,
            }))),
        GitHubInstallationsMock::github_installation
            .some_call(matching!(&INSTALLATION))
            .returns(Ok(Some(Installation {
                id: INSTALLATION,
                github_id: 1,
                app_id: 1,
                organization_id: Some(ORG),
                account_id: 1,
                account_name: "owner".into(),
                account_kind: AccountKind::Organization,
                manage_url: "https://github.com/settings/installations/1".into(),
                active: true,
                connected: true,
                updated_at: DateTime::UNIX_EPOCH,
            }))),
        OrganizationsMock::organization
            .some_call(matching!(&ORG))
            .returns(Ok(Some(Organization {
                id: ORG,
                name: "Organization".into(),
                slug: "organization".parse().expect("valid organization slug"),
                version: 1,
                created_at: DateTime::UNIX_EPOCH,
                plan: Plan::Free,
            }))),
    )
}
