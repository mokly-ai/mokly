//! The branch sandbox worker of a served API: it runs a job with the injected provider and the
//! API's connect codes, and the shutdown gives back the job's claim.

use std::sync::{Arc, Mutex};
use std::time::Duration;

use mkc_auth::runtime::hash;
use mkc_branch_sandbox::outcome::{InstallOutcome, ResumeOutcome};
use mkc_branch_sandbox::provider::{BranchSandboxProvider, BranchSandboxProviderMock};
use mkc_branch_sandbox::request::ConnectRequest;
use mkc_config::branch_sandboxes::BranchSandboxSettings;
use mkc_config::github::GitHubSettings;
use mkc_config::mokly_keys::MoklyKey;
use mkc_config::title_key::TitleKey;
use mkc_domain::values::SessionAgent;
use mkc_store_interface::agent_sandboxes::{
    BranchSandbox, BranchSandboxSetup, BranchSandboxState, NewBranchSandbox, SandboxJob,
    SandboxJobKind,
};
use mkc_store_interface::agent_sessions::{AgentBranch, SessionActor, SessionStart};
use mkc_store_interface::store::{Callback, Queries, Store};
use mkc_store_pg::connection::{PgStoreFactory, StoreFactory};
use mkc_store_pg::runtime::SystemRuntime;
use mkc_test_pg::scratch_schema::ScratchSchema;
use sandbox_interface::ProviderRef;
use tokio::net::TcpListener;
use tokio::sync::{Notify, oneshot};
use tokio::time::{Instant, sleep, timeout};
use unimock::{MockFn, Unimock, matching};
use uuid::Uuid;

use crate::application::{Application, ConfiguredApplicationFactory};
use crate::branch_providers::BranchProviderFactory;
use crate::error::Result;

use super::fixture_records::now;
use super::pull_request_doubles::{DoubleProviders, Doubles};
use super::runtime::test_runtime;
use super::seed::seed;
use super::settings::settings;
use super::support::{PROJECT, Reader};

const BRANCH: Uuid = Uuid::from_u128(901);
const SESSION: Uuid = Uuid::from_u128(902);
const SANDBOX: Uuid = Uuid::from_u128(903);
const JOB: Uuid = Uuid::from_u128(905);

/// The longest wait for each state of the served worker, a hang guard only.
const GUARD: Duration = Duration::from_secs(60);

/// The provider of the test: one provider double for each create.
struct RecordedProvider(Unimock);

impl BranchProviderFactory for RecordedProvider {
    fn create(&self, _: &BranchSandboxSettings) -> Result<Arc<dyn BranchSandboxProvider>> {
        Ok(Arc::new(self.0.clone()))
    }
}

fn github() -> GitHubSettings {
    GitHubSettings {
        app_id: 123,
        client_id: "Iv1.fixture".into(),
        client_secret: "fixture-client-secret".into(),
        app_slug: "mokly-test".into(),
        private_key: "unused-private-key".into(),
        webhook_secret: "unused-webhook-secret".into(),
        api_origin: "https://api.github.com".into(),
        web_origin: "https://github.com".into(),
    }
}

/// A branch of the project whose sandbox record waits at `starting-screens`, as after a create
/// job that a stopped replica left there.
fn seed_record(store: &dyn Store) {
    let starter = SessionActor {
        id: Reader::Owner.id(),
        name: Reader::Owner.name().into(),
    };
    let mut work = |queries: &mut dyn Queries| {
        seed(queries)?;
        assert!(queries.insert_agent_branch(&AgentBranch {
            id: BRANCH,
            project_id: PROJECT,
            name: "agents/wired".into(),
            start_branch: "main".into(),
            creator: starter.clone(),
            created_at: now(),
        })?);
        queries.insert_agent_session(&SessionStart {
            id: SESSION,
            project_id: PROJECT,
            agent_branch_id: BRANCH,
            agent: SessionAgent::Claude,
            starter: starter.clone(),
            created_at: now(),
        })?;
        assert!(queries.insert_agent_branch_sandbox(&NewBranchSandbox {
            id: SANDBOX,
            project_id: PROJECT,
            agent_branch_id: BRANCH,
            restart: false,
            trigger_session_id: SESSION,
            operation_id: Uuid::from_u128(904),
            job_id: JOB,
            interval_id: Uuid::from_u128(906),
            at: now(),
        })?);
        assert!(queries.set_agent_sandbox_provider_ref(SANDBOX, JOB, "sbx-wired")?);
        let screens = BranchSandboxSetup::StartingScreens;
        assert!(queries.set_agent_sandbox_setup(SANDBOX, JOB, screens)?);
        Ok(())
    };
    store.transaction(&mut Callback(&mut work)).unwrap();
}

fn record(store: &dyn Store) -> Option<BranchSandbox> {
    let mut record = None;
    store
        .read(&mut Callback(&mut |queries| {
            record = queries.agent_branch_sandbox(SANDBOX)?;
            Ok(())
        }))
        .unwrap();
    record
}

#[tokio::test]
async fn a_served_api_runs_sandbox_jobs_with_its_provider_and_gives_back_claims_at_shutdown() {
    let Some(schema) = ScratchSchema::create("agent_sandbox_worker_api") else {
        return;
    };
    let files = tempfile::tempdir().unwrap();
    let sent = Arc::new(Mutex::new(None));
    let installed = Arc::new(Notify::new());
    let (request, done) = (sent.clone(), installed.clone());
    let provider = Unimock::new((
        BranchSandboxProviderMock::inventory
            .each_call(matching!())
            .answers(&|_| Ok(Vec::new())),
        BranchSandboxProviderMock::resume
            .some_call(matching!((sandbox) if sandbox.as_str() == "sbx-wired"))
            .returns(Ok(ResumeOutcome::Running)),
        BranchSandboxProviderMock::start_connect
            .some_call(matching!((sandbox, _) if sandbox.as_str() == "sbx-wired"))
            .answers_arc(Arc::new(
                move |_, _: ProviderRef, connect: ConnectRequest| {
                    *request.lock().unwrap() = Some(connect);
                    Ok(())
                },
            )),
        BranchSandboxProviderMock::install
            .some_call(matching!((sandbox, _) if sandbox.as_str() == "sbx-wired"))
            .answers_arc(Arc::new(move |_, _, _| {
                done.notify_one();
                Ok(InstallOutcome::Installed)
            })),
    ));
    let factory = ConfiguredApplicationFactory {
        runtime: Arc::new(test_runtime(false).no_verify_in_drop()),
        github: Arc::new(DoubleProviders(Arc::new(Doubles::default()))),
        branch_sandboxes: Arc::new(RecordedProvider(provider.clone())),
        ..Default::default()
    };
    let api_settings = settings(
        schema.scoped_url(),
        files.path(),
        Some(github()),
        Vec::new(),
        false,
        TitleKey::Off,
        MoklyKey::Off,
    );
    let app = factory.compose(api_settings).unwrap();
    let store = PgStoreFactory {
        runtime: Arc::new(SystemRuntime),
    }
    .connect(schema.scoped_url())
    .unwrap();
    seed_record(store.as_ref());

    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let (stop, stopped) = oneshot::channel::<()>();
    let serving = tokio::spawn(async move {
        let signal = Box::pin(async move {
            let _ = stopped.await;
        });
        app.serve_on_until(listener, signal).await
    });
    timeout(GUARD, installed.notified())
        .await
        .expect("the worker installs the dependencies");
    let deadline = Instant::now() + GUARD;
    while record(store.as_ref()).map(|record| record.setup) != Some(BranchSandboxSetup::Done) {
        assert!(Instant::now() < deadline, "the setup reaches done");
        sleep(Duration::from_millis(20)).await;
    }
    let _ = stop.send(());
    serving.await.unwrap().unwrap();

    let waiting = record(store.as_ref()).map(|record| (record.state, record.job));
    let job = SandboxJob {
        kind: SandboxJobKind::Create,
        id: JOB,
        claimed_until: None,
        attempts: 0,
    };
    assert_eq!(
        waiting,
        Some((BranchSandboxState::Starting, Some(job))),
        "the shutdown gives back the claim and its attempt"
    );
    let connect = sent.lock().unwrap().take().unwrap();
    assert_eq!(
        (
            connect.record_id,
            connect.config_path.as_str(),
            connect.endpoint.as_str()
        ),
        (
            SANDBOX,
            "product.json",
            "https://api.mokly.example/v1/connect/exchange"
        )
    );
    let mut code = None;
    store
        .transaction(&mut Callback(&mut |queries| {
            code = queries.connect_code(&hash(connect.code.expose()))?;
            Ok(())
        }))
        .unwrap();
    assert_eq!(
        code.map(|code| (code.sandbox_id, code.project_id, code.branch)),
        Some((SANDBOX, PROJECT, "agents/wired".to_owned()))
    );
}
