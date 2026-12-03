//! Real Postgres session admission and workspace visibility queries.

#![allow(clippy::expect_used, clippy::unwrap_used)]

use mkc_domain::values::{Plan, Role, SessionAgent, SessionEndCause, Visibility};
use mkc_store_interface::agent_sessions::{
    SessionActor, SessionEnd, SessionEventKind, SessionStart,
};
use mkc_store_interface::github_refs::PullRequest;
use mkc_store_interface::grant::Grant;
use mkc_store_interface::member::Member;
use mkc_store_interface::publication::PublicationState;
use mkc_store_interface::user::User;
use uuid::Uuid;

#[path = "viewer/support.rs"]
mod support;

use self::support::{run, time};

#[test]
fn start_uses_the_publication_branch_and_commit_and_the_associated_pull_fork_flag() {
    run(&mut |queries, fixture| {
        queries.link_github_project(fixture.project, fixture.repository.id)?;
        let mut pull = PullRequest {
            repository_id: fixture.repository.id,
            number: 7,
            title: "Review".into(),
            author: None,
            open: false,
            merged: true,
            head_ref: "review/head".into(),
            head_sha: "c".repeat(40),
            base_ref: "main".into(),
            base_sha: "b".repeat(40),
            head_repository_id: Some(2),
            base_repository_id: Some(fixture.repository.github_id),
            updated_at: time(100),
        };
        queries.save_github_pull_request(&pull)?;
        let publication = fixture.publication(60, "uploaded/branch", 1, PublicationState::Ready);
        queries.insert_publication(&publication)?;
        let start = queries
            .agent_session_publication(fixture.project, publication.id)?
            .unwrap();
        assert_eq!(start.state, PublicationState::Ready);
        assert_eq!(start.branch.as_deref(), Some("uploaded/branch"));
        assert_eq!(start.head_commit, Some(format!("{:040x}", 60)));
        assert!(start.fork);

        pull.head_repository_id = Some(fixture.repository.github_id);
        queries.save_github_pull_request(&pull)?;
        assert!(
            !queries
                .agent_session_publication(fixture.project, publication.id)?
                .unwrap()
                .fork
        );

        let mut ordinary = fixture.publication(61, "review/head", 2, PublicationState::Ready);
        ordinary.metadata.as_mut().unwrap().pull_request = None;
        queries.insert_publication(&ordinary)?;
        let plain = queries
            .agent_session_publication(fixture.project, ordinary.id)?
            .unwrap();
        assert_eq!(plain.branch.as_deref(), Some("review/head"));
        assert!(!plain.fork);
        assert!(
            queries
                .agent_session_publication(fixture.other, publication.id)?
                .is_none()
        );
        Ok(())
    });
}

#[test]
fn workspace_count_includes_unreadable_projects_and_excludes_ended_sessions() {
    run(&mut |queries, fixture| {
        let mut public = queries.project(fixture.other)?.unwrap();
        public.visibility = Visibility::Public;
        queries.save_project(&public)?;
        let workspace = public.organization_id;
        assert_eq!(
            queries.lock_agent_session_plan(workspace)?,
            Some(Plan::Free)
        );
        let reader = seeded_user("direct");
        let reviewer = seeded_user("reviewer");
        queries.insert_user(&reader)?;
        queries.insert_user(&reviewer)?;
        queries.insert_grant(&Grant {
            id: Uuid::now_v7().into(),
            project_id: fixture.project,
            user_id: reader.id,
            role: Role::Reviewer,
            version: 1,
        })?;
        queries.insert_member(&Member {
            id: Uuid::now_v7().into(),
            organization_id: workspace,
            user_id: Some(reviewer.id),
            email: reviewer.email,
            role: Role::Reviewer,
            version: 1,
            expires_at: None,
        })?;
        let starter = SessionActor {
            id: reader.id,
            name: reader.name,
        };
        let mut session = SessionStart {
            id: Uuid::from_u128(1),
            project_id: fixture.project,
            branch: "main".into(),
            start_commit: "a".repeat(40),
            start_publication_id: Uuid::from_u128(11).into(),
            agent: SessionAgent::Codex,
            starter: starter.clone(),
            created_at: time(1),
        };
        queries.insert_agent_session(&session)?;
        session.id = Uuid::from_u128(2);
        session.project_id = fixture.other;
        session.branch = "other".into();
        queries.insert_agent_session(&session)?;
        session.id = Uuid::from_u128(3);
        queries.insert_agent_session(&session)?;
        queries
            .lock_agent_session(fixture.other, session.id)?
            .unwrap();
        queries.finish_agent_session(
            session.id,
            &SessionEnd {
                at: time(2),
                cause: SessionEndCause::Member,
                actor: Some(starter.clone()),
            },
        )?;
        queries.append_agent_session_event(
            session.id,
            time(2),
            &SessionEventKind::End {
                actor: Some(starter.clone()),
                cause: SessionEndCause::Member,
            },
        )?;

        let direct = queries.running_agent_sessions(workspace, reader.id)?;
        assert_eq!(direct.count, 2);
        assert_eq!(direct.readable.len(), 1);
        let record = &direct.readable[0];
        assert_eq!(record.start.id, Uuid::from_u128(1));
        assert_eq!(record.start.project_id, fixture.project);
        assert_eq!(record.start.branch, "main");
        assert_eq!(record.start.agent, SessionAgent::Codex);
        assert_eq!(record.start.starter, starter);
        assert_eq!(record.end, None);
        assert_eq!(record.last_sequence, 0);
        let inherited = queries.running_agent_sessions(workspace, reviewer.id)?;
        assert_eq!(inherited.count, 2);
        assert_eq!(
            inherited
                .readable
                .iter()
                .map(|row| row.start.id)
                .collect::<Vec<_>>(),
            vec![Uuid::from_u128(2), Uuid::from_u128(1)]
        );
        Ok(())
    });
}

fn seeded_user(email_prefix: &str) -> User {
    User {
        id: Uuid::now_v7().into(),
        email: format!("{email_prefix}@example.com"),
        name: email_prefix.into(),
        created_at: time(0),
    }
}
