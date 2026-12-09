//! The projects of a workspace and its newest builds and publications across them.

use chrono::Duration;
use mkc_domain::ids::{BuildId, ProjectId, PublicationId, RepositoryId};
use mkc_domain::values::Visibility;
use mkc_store_interface::build::NewBuild;
use mkc_store_interface::build_state::{BuildState, BuildTrigger};
use mkc_store_interface::operator::{WorkspaceBuild, WorkspaceProject, WorkspacePublication};
use mkc_store_interface::publication::{
    Publication, PublicationFailure, PublicationMetadata, PublicationState,
};
use mkc_store_interface::publication_changes::Changes;
use uuid::Uuid;

use super::support::{project, repository, run, time, workspace};

#[test]
fn projects_carry_the_time_of_their_newest_ready_publication() {
    run(&mut |q| {
        let team = workspace(q, "Team", "team", 1)?;
        let other = workspace(q, "Other", "other", 2)?;
        let published = project(q, team.id, "published")?;
        let unpublished = project(q, team.id, "unpublished")?;
        let foreign = project(q, other.id, "foreign")?;
        for (project, id, seconds, state) in [
            (published, 1, 10, PublicationState::Ready),
            (published, 2, 30, PublicationState::Ready),
            (published, 3, 50, PublicationState::Failed),
            (published, 4, 60, PublicationState::Expired),
            (unpublished, 5, 70, PublicationState::Failed),
            (foreign, 6, 80, PublicationState::Ready),
        ] {
            q.insert_publication(&publication(project, id, seconds, state))?;
        }
        assert_eq!(
            q.operator_projects(team.id)?,
            [
                WorkspaceProject {
                    id: published,
                    name: "published".into(),
                    repository: "mokly-ai/published".into(),
                    visibility: Visibility::Public,
                    last_published_at: Some(time(30)),
                },
                WorkspaceProject {
                    id: unpublished,
                    name: "unpublished".into(),
                    repository: "mokly-ai/unpublished".into(),
                    visibility: Visibility::Public,
                    last_published_at: None,
                },
            ]
        );
        Ok(())
    });
}

#[test]
fn publications_are_the_newest_in_any_state_across_the_workspace_projects() {
    run(&mut |q| {
        let team = workspace(q, "Team", "team", 1)?;
        let other = workspace(q, "Other", "other", 2)?;
        let busy = project(q, team.id, "busy")?;
        let quiet = project(q, team.id, "quiet")?;
        let foreign = project(q, other.id, "foreign")?;
        for (project, id, seconds, state) in [
            (quiet, 1, 1, PublicationState::Ready),
            (quiet, 2, 2, PublicationState::Failed),
            (busy, 3, 10, PublicationState::Ready),
            (busy, 4, 11, PublicationState::Expired),
            (busy, 5, 12, PublicationState::Ready),
            (foreign, 6, 20, PublicationState::Ready),
        ] {
            q.insert_publication(&publication(project, id, seconds, state))?;
        }
        let mut attempt = publication(busy, 7, 13, PublicationState::Uploading);
        attempt.metadata = None;
        q.insert_publication(&attempt)?;
        let rows = q.operator_publications(team.id, 4)?;
        assert_eq!(
            rows.iter().map(|row| row.id).collect::<Vec<_>>(),
            [7, 5, 4, 3].map(|id| PublicationId(Uuid::from_u128(id)))
        );
        assert_eq!(
            rows[0],
            WorkspacePublication {
                id: attempt.id,
                project: busy,
                branch: None,
                pull_request: None,
                head_sha: None,
                state: PublicationState::Uploading,
                created_at: time(13),
            }
        );
        assert_eq!(
            rows[1],
            WorkspacePublication {
                id: PublicationId(Uuid::from_u128(5)),
                project: busy,
                branch: Some("main".into()),
                pull_request: Some(5),
                head_sha: Some(format!("{:040x}", 5)),
                state: PublicationState::Ready,
                created_at: time(12),
            }
        );
        Ok(())
    });
}

#[test]
fn builds_are_the_newest_across_the_workspace_projects() {
    run(&mut |q| {
        let team = workspace(q, "Team", "team", 1)?;
        let other = workspace(q, "Other", "other", 2)?;
        let busy = project(q, team.id, "busy")?;
        let quiet = project(q, team.id, "quiet")?;
        let foreign = project(q, other.id, "foreign")?;
        let repository = repository(q)?;
        for (project, id, branch, seconds) in [
            (quiet, 1, "quiet", 1),
            (busy, 2, "main", 10),
            (busy, 3, "feature", 11),
            (busy, 4, "main", 12),
            (foreign, 5, "main", 20),
        ] {
            q.schedule_build(&build(project, repository, id, branch, seconds))?;
        }
        let rows = q.operator_builds(team.id, 3)?;
        assert_eq!(
            rows.iter().map(|row| row.id).collect::<Vec<_>>(),
            [4, 3, 2].map(|id| BuildId(Uuid::from_u128(id)))
        );
        assert_eq!(
            rows[2],
            WorkspaceBuild {
                id: BuildId(Uuid::from_u128(2)),
                project: busy,
                branch: "main".into(),
                pull_request: None,
                head_sha: format!("{:040x}", 2),
                state: BuildState::Superseded,
                created_at: time(10),
            }
        );
        assert_eq!(rows[0].state, BuildState::Queued);
        Ok(())
    });
}

/// A publication of `project` admitted at `seconds`, with metadata naming pull request `id`.
fn publication(project: ProjectId, id: u128, seconds: i64, state: PublicationState) -> Publication {
    Publication {
        id: PublicationId(Uuid::from_u128(id)),
        project_id: project,
        build_id: None,
        build_failure_event_id: None,
        metadata: Some(PublicationMetadata {
            branch: "main".into(),
            head_sha: format!("{id:040x}"),
            base_ref: None,
            base_sha: None,
            pull_request: Some(id as i64),
            config_path: "mokly.config.json".into(),
            exported_at: time(seconds),
        }),
        state,
        failure: (state == PublicationState::Failed).then_some(PublicationFailure::InvalidBundle),
        changes: matches!(state, PublicationState::Ready | PublicationState::Expired)
            .then_some(Changes::NoComparison),
        created_at: time(seconds),
        deadline: time(seconds) + Duration::minutes(15),
        expired_at: (state == PublicationState::Expired).then(|| time(seconds + 1)),
    }
}

/// A requested branch build of `project` scheduled at `seconds`.
fn build(
    project: ProjectId,
    repository: RepositoryId,
    id: u128,
    branch: &str,
    seconds: i64,
) -> NewBuild {
    NewBuild {
        id: BuildId(Uuid::from_u128(id)),
        project_id: project,
        repository_id: repository,
        trigger: BuildTrigger::Request,
        branch: branch.into(),
        head_sha: format!("{id:040x}"),
        pull_request: None,
        base_ref: None,
        config_path: "mokly.config.json".into(),
        created_at: time(seconds),
    }
}
