//! The current link of the current sandbox record in an agent branch's read, over Postgres.

use std::net::{Ipv4Addr, SocketAddr};

use mkc_domain::ids::ProjectId;
use mkc_domain::values::SessionAgent;
use mkc_store_interface::agent_branch_list::BranchSandboxLink;
use mkc_store_interface::agent_sandboxes::{NewBranchSandbox, SandboxEndCause};
use mkc_store_interface::agent_sessions::{AgentBranch, SessionActor, SessionStart};
use mkc_store_interface::connect_link::{ConnectLink, ConnectPlatform};
use mkc_store_interface::store::Queries;
use uuid::Uuid;

use super::support::{run, time};

const NAME: &str = "starter/lisbon-7k2q";
const BRANCH: Uuid = Uuid::from_u128(2);
const SESSION: Uuid = Uuid::from_u128(3);
const RECORD: Uuid = Uuid::from_u128(4);

fn link(id: u128, project: ProjectId) -> ConnectLink {
    ConnectLink {
        id: Uuid::from_u128(id),
        sandbox_id: RECORD,
        project_id: project,
        branch: NAME.into(),
        token_hash: format!("{id:064x}"),
        link_version: 1,
        mokly_version: "0.27.0".into(),
        platform: ConnectPlatform::Linux,
        machine_label: RECORD.to_string(),
        checkout_id: format!("checkout-{id}"),
        head_sha: "a".repeat(40),
        checkout_branch: Some(NAME.into()),
        created_at: time(1),
    }
}

fn shown(id: u128, online: bool) -> Option<BranchSandboxLink> {
    Some(BranchSandboxLink {
        id: Uuid::from_u128(id),
        online,
        serve: None,
    })
}

#[test]
fn the_branch_read_shows_the_current_link_of_the_current_sandbox_record() {
    run(&mut |queries, fixture| {
        let starter = SessionActor {
            id: Uuid::from_u128(1).into(),
            name: "Starter".into(),
        };
        queries.insert_agent_branch(&AgentBranch {
            id: BRANCH,
            project_id: fixture.project,
            name: NAME.into(),
            start_branch: "main".into(),
            creator: starter.clone(),
            created_at: time(0),
        })?;
        queries.insert_agent_session(&SessionStart {
            id: SESSION,
            project_id: fixture.project,
            agent_branch_id: BRANCH,
            agent: SessionAgent::Claude,
            starter,
            created_at: time(0),
        })?;
        let read = |queries: &mut dyn Queries| {
            queries
                .agent_branch_read(fixture.project, BRANCH)
                .unwrap()
                .unwrap()
                .sandbox_link
        };
        assert!(queries.insert_agent_branch_sandbox(&NewBranchSandbox {
            id: RECORD,
            project_id: fixture.project,
            agent_branch_id: BRANCH,
            restart: false,
            trigger_session_id: SESSION,
            operation_id: Uuid::from_u128(5),
            job_id: Uuid::from_u128(6),
            interval_id: Uuid::from_u128(7),
            at: time(1),
        })?);
        assert_eq!(read(queries), None, "no link");

        queries.insert_connect_link(&link(10, fixture.project))?;
        assert_eq!(read(queries), shown(10, false), "inserted");
        let replica = Uuid::from_u128(20);
        let address = SocketAddr::from((Ipv4Addr::LOCALHOST, 8090));
        let claim = queries.claim_connect_socket(Uuid::from_u128(10), replica, address, time(2))?;
        assert!(claim.is_some());
        assert_eq!(read(queries), shown(10, true), "claimed");

        assert!(queries.replace_connect_link(RECORD, time(3))?);
        queries.insert_connect_link(&link(11, fixture.project))?;
        assert_eq!(read(queries), shown(11, false), "replaced");

        let lost = SandboxEndCause::Lost;
        assert!(queries.end_agent_branch_sandbox(RECORD, time(4), lost, Uuid::from_u128(8))?);
        assert_eq!(read(queries), None, "ended record");
        Ok(())
    });
}
